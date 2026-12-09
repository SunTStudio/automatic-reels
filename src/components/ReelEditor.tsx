"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Player, PlayerRef } from "@remotion/player";
import Link from "next/link";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Download,
  Film,
  FolderOpen,
  Loader2,
  Music,
  Palette,
  Play,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Video as VideoIcon,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { FolderManagerModal } from "@/components/FolderManagerModal";
import { ReelComposition } from "@/remotion/ReelComposition";
import {
  BgPattern,
  ColorFilterPreset,
  FitMode,
  FontOption,
  OverlayType,
  ReelClip,
  ReelProjectConfig,
  ScannedProject,
  TemplateStyle,
  TransitionType,
} from "@/types/reel";
import {
  calculateTotalFrames,
  FONT_OPTIONS,
  getClipDurationFrames,
  getTransitionOverlapFrames,
  TEMPLATE_PRESETS,
} from "@/lib/defaultConfig";
import {
  ExtractedVideoInfo,
  extractVideoFramesAndMeta,
} from "@/lib/extractFrames";

type EditorTab = "theme" | "clips" | "branding";

export function ReelEditor({ initialProjectId = "" }: { initialProjectId?: string }) {
  const playerRef = useRef<PlayerRef>(null);
  const [mediaRoot, setMediaRoot] = useState<string>("public/video");
  const [projects, setProjects] = useState<ScannedProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(initialProjectId);
  const [scanned, setScanned] = useState<ScannedProject | null>(null);
  const [config, setConfig] = useState<ReelProjectConfig | null>(null);
  const [activeTab, setActiveTab] = useState<EditorTab>("theme");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [renderMessage, setRenderMessage] = useState<string | null>(null);
  const [renderResultUrl, setRenderResultUrl] = useState<string | null>(null);
  const [renderSavedPath, setRenderSavedPath] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [clipSearch, setClipSearch] = useState("");
  const [autoArranging, setAutoArranging] = useState<"local" | "ai" | null>(null);
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [aiNotes, setAiNotes] = useState("");
  const [aiProvider, setAiProvider] = useState<
    "helipod" | "openrouter" | "groq" | "gemini"
  >("helipod");
  const [helipodModel, setHelipodModel] = useState("gemini-3-flash");
  const [aiProgress, setAiProgress] = useState<string | null>(null);
  const [uploadingClips, setUploadingClips] = useState(false);
  const [fixingCodecs, setFixingCodecs] = useState(false);
  const [stabilizing, setStabilizing] = useState<string | null>(null);
  const [stabilizeMessage, setStabilizeMessage] = useState<string | null>(null);
  const [bgmLibrary, setBgmLibrary] = useState<{ fileName: string; src: string }[]>([]);
  const [uploadingBgm, setUploadingBgm] = useState(false);
  const [templateVideos, setTemplateVideos] = useState<{ fileName: string; src: string }[]>([]);
  const [elementAssets, setElementAssets] = useState<{ fileName: string; src: string }[]>([]);
  const [templatePresets, setTemplatePresets] = useState<{
    intro: { id: string; name: string; data: ReelProjectConfig["intro"] }[];
    outro: { id: string; name: string; data: ReelProjectConfig["outro"] }[];
  }>({ intro: [], outro: [] });
  const [profiles, setProfiles] = useState<
    {
      id: string;
      name: string;
      theme: ReelProjectConfig["theme"];
      intro: ReelProjectConfig["intro"];
      outro: ReelProjectConfig["outro"];
      watermark: ReelProjectConfig["watermark"];
      audio: ReelProjectConfig["audio"];
    }[]
  >([]);
  const [defaultProfileId, setDefaultProfileId] = useState<string | null>(null);
  const [newProfileName, setNewProfileName] = useState("");
  const [geminiKeyInput, setGeminiKeyInput] = useState("");
  const [hasGeminiKey, setHasGeminiKey] = useState(false);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal scan folder");
      const list: ScannedProject[] = data.projects || [];
      if (data.mediaRoot) setMediaRoot(data.mediaRoot);
      setProjects(list);
      if (list.length > 0 && (!selectedProjectId || !list.some((p) => p.projectId === selectedProjectId))) {
        setSelectedProjectId(list[0].projectId);
      } else if (list.length === 0) {
        setSelectedProjectId("");
        setScanned(null);
        setConfig(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error loading projects");
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  const loadProjectDetail = useCallback(async (projectId: string) => {
    if (!projectId) return;
    setLoading(true);
    setErrorMsg(null);
    setRenderResultUrl(null);
    setRenderSavedPath(null);
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat project");
      setScanned(data.scanned);
      setConfig(data.config);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error loading project");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.aiProvider) setAiProvider(d.aiProvider);
        if (typeof d.hasGeminiKey === "boolean") setHasGeminiKey(d.hasGeminiKey);
      })
      .catch(() => {});
    fetch("/api/bgm")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.audios)) setBgmLibrary(d.audios);
      })
      .catch(() => {});
    fetch("/api/templates")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.videos)) setTemplateVideos(d.videos);
        if (d.presets) setTemplatePresets(d.presets);
      })
      .catch(() => {});
    fetch("/api/elements")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.elements)) setElementAssets(d.elements);
      })
      .catch(() => {});
    fetch("/api/profiles")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.profiles)) setProfiles(d.profiles);
        setDefaultProfileId(d.defaultProfileId ?? null);
      })
      .catch(() => {});
  }, [loadProjects]);

  useEffect(() => {
    if (selectedProjectId) {
      loadProjectDetail(selectedProjectId);
    }
  }, [selectedProjectId, loadProjectDetail]);

  const totalFrames = useMemo(
    () => (config ? calculateTotalFrames(config) : 90),
    [config]
  );

  const totalSeconds = useMemo(
    () => (config ? (totalFrames / (config.fps || 30)).toFixed(1) : "0"),
    [config, totalFrames]
  );

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(config.projectId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(config),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan konfigurasi");
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  };

  const handleRender = async () => {
    if (!config) return;
    setRendering(true);
    setRenderProgress(2);
    setRenderMessage("Memulai render...");
    setErrorMsg(null);
    setRenderResultUrl(null);
    setRenderSavedPath(null);
    try {
      const res = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });

      if (!res.body) {
        const data = await res.json();
        throw new Error(data.error || "Render gagal");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const evt = JSON.parse(line) as {
            status: string;
            progress?: number;
            message?: string;
            url?: string;
            fileName?: string;
            savedLocalPath?: string;
            error?: string;
          };
          if (typeof evt.progress === "number") {
            setRenderProgress(evt.progress);
          }
          if (evt.message) {
            setRenderMessage(evt.message);
          }
          if (evt.status === "error") {
            throw new Error(evt.error || "Render gagal");
          }
          if (evt.status === "done" && evt.url) {
            setRenderResultUrl(evt.url);
            if (evt.savedLocalPath) setRenderSavedPath(evt.savedLocalPath);
            // Trigger automatic browser download
            const link = document.createElement("a");
            link.href = evt.url;
            link.download = evt.fileName || "reel.mp4";
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
          }
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Render gagal");
    } finally {
      setRendering(false);
    }
  };

  const applyPreset = (style: TemplateStyle) => {
    if (!config) return;
    const p = TEMPLATE_PRESETS[style];
    setConfig({
      ...config,
      theme: {
        ...config.theme,
        templateStyle: style,
        primaryColor: p.primaryColor,
        accentColor: p.accentColor,
        bgColor: p.bgColor,
        textColor: p.textColor,
        fontFamily: p.fontFamily,
        bgPattern: p.bgPattern,
      },
    });
  };

  const updateClip = (index: number, patch: Partial<ReelClip>) => {
    if (!config) return;
    const next = [...config.clips];
    next[index] = { ...next[index], ...patch };
    setConfig({ ...config, clips: next });
  };

  const moveClip = (index: number, dir: -1 | 1) => {
    if (!config) return;
    const target = index + dir;
    if (target < 0 || target >= config.clips.length) return;
    const next = [...config.clips];
    [next[index], next[target]] = [next[target], next[index]];
    setConfig({ ...config, clips: next });
  };

  const removeClip = (index: number) => {
    if (!config) return;
    const next = config.clips.filter((_, i) => i !== index);
    setConfig({ ...config, clips: next });
  };

  const addVideoClip = (fileName: string, src: string) => {
    if (!config) return;
    const newClip: ReelClip = {
      id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      fileName,
      src,
      startSec: 0,
      durationSec: 3,
      transition: "slide-left",
      muted: true,
      volume: 0,
      fitMode: "cover",
      overlay: { type: "none", title: "", subtitle: "" },
    };
    setConfig({ ...config, clips: [...config.clips, newClip] });
  };

  const jumpToClip = (clipIndex: number) => {
    if (!config || !playerRef.current) return;
    const fps = config.fps || 30;
    let currentFrame = config.intro.enabled
      ? Math.max(fps, Math.round(config.intro.durationSec * fps))
      : 0;
    let targetStart = currentFrame;

    for (let i = 0; i <= clipIndex; i++) {
      const c = config.clips[i];
      if (!c) break;
      const dur = getClipDurationFrames(c.durationSec, fps);
      const overlap =
        i > 0 || config.intro.enabled
          ? getTransitionOverlapFrames(c.transition, dur)
          : 0;
      const start = Math.max(0, currentFrame - overlap);
      if (i === clipIndex) {
        targetStart = start;
      }
      currentFrame = start + dur;
    }

    playerRef.current.seekTo(targetStart);
    playerRef.current.play();
  };

  const applyPacingPreset = (sec: number) => {
    if (!config) return;
    setConfig({
      ...config,
      clips: config.clips.map((c) => ({ ...c, durationSec: sec })),
    });
  };

  const handleDirectUploadInEditor = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !config) return;
    setUploadingClips(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append("files", f));
      const res = await fetch(
        `/api/projects/${encodeURIComponent(config.projectId)}/files`,
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal upload file");
      await loadProjects();
      await loadProjectDetail(config.projectId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload gagal");
    } finally {
      setUploadingClips(false);
      e.target.value = "";
    }
  };

  const handleUploadIntroLogos = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "center" | "top"
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !config) return;
    setUploadingClips(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append("files", f));
      const res = await fetch(
        `/api/projects/${encodeURIComponent(config.projectId)}/files`,
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal upload logo");

      const updatedScanned: ScannedProject | undefined = data.scanned;
      if (updatedScanned) setScanned(updatedScanned);

      const uploadedNames: string[] = data.uploaded || [];
      const newSrcs = uploadedNames.map(
        (name) =>
          `/api/media/${encodeURIComponent(config.projectId)}/${encodeURIComponent(name)}`
      );

      if (target === "center" && newSrcs[0]) {
        setConfig({
          ...config,
          intro: { ...config.intro, centerLogoSrc: newSrcs[0] },
        });
      } else if (target === "top" && newSrcs.length > 0) {
        const existing = config.intro.topLogos || [];
        setConfig({
          ...config,
          intro: { ...config.intro, topLogos: [...existing, ...newSrcs] },
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload logo gagal");
    } finally {
      setUploadingClips(false);
      e.target.value = "";
    }
  };

  const handleUploadCustomIntroOutroVideo = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "intro" | "outro"
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !config) return;
    setUploadingClips(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append("files", files[0]);
      const res = await fetch(
        `/api/projects/${encodeURIComponent(config.projectId)}/files`,
        {
          method: "POST",
          body: formData,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal upload video");
      if (data.scanned) setScanned(data.scanned);

      const fileName = data.uploaded?.[0];
      if (fileName) {
        const videoSrc = `/api/media/${encodeURIComponent(
          config.projectId
        )}/${encodeURIComponent(fileName)}`;
        if (target === "intro") {
          setConfig({
            ...config,
            intro: { ...config.intro, mode: "video", videoSrc },
          });
        } else {
          setConfig({
            ...config,
            outro: { ...config.outro, mode: "video", videoSrc },
          });
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload video gagal");
    } finally {
      setUploadingClips(false);
      e.target.value = "";
    }
  };

  const handleUploadBgmLibrary = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingBgm(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append("files", f));
      const res = await fetch("/api/bgm", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal upload ke library BGM");
      if (Array.isArray(data.audios)) setBgmLibrary(data.audios);
      if (config && data.uploaded?.[0]) {
        const addedSrc = `/bgm/${encodeURIComponent(data.uploaded[0])}`;
        setConfig({ ...config, audio: { ...config.audio, src: addedSrc } });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal upload BGM");
    } finally {
      setUploadingBgm(false);
      e.target.value = "";
    }
  };

  const handleDeleteBgmLibrary = async (fileName: string) => {
    try {
      const res = await fetch("/api/bgm", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName }),
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.audios)) {
        setBgmLibrary(data.audios);
      }
    } catch {
      // ignore
    }
  };

  const handleUploadTemplateVideo = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "intro" | "outro"
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !config) return;
    setUploadingClips(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append("files", f));
      const res = await fetch("/api/templates", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal upload ke library template");
      if (Array.isArray(data.videos)) setTemplateVideos(data.videos);
      if (data.uploaded?.[0]) {
        const videoSrc = `/templates/videos/${encodeURIComponent(data.uploaded[0])}`;
        if (target === "intro") {
          setConfig({
            ...config,
            intro: { ...config.intro, mode: "video", videoSrc },
          });
        } else {
          setConfig({
            ...config,
            outro: { ...config.outro, mode: "video", videoSrc },
          });
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload gagal");
    } finally {
      setUploadingClips(false);
      e.target.value = "";
    }
  };

  const handleSaveTemplatePreset = async (kind: "intro" | "outro") => {
    if (!config) return;
    const defaultName =
      kind === "intro"
        ? config.intro.title || "Template Intro"
        : config.outro.brandName || "Template Outro";
    const name = window.prompt(
      `Simpan preset ${kind.toUpperCase()} ke Library dengan nama:`,
      defaultName
    );
    if (!name || !name.trim()) return;
    try {
      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          name: name.trim(),
          data: kind === "intro" ? config.intro : config.outro,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan preset");
      if (data.presets) setTemplatePresets(data.presets);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal simpan preset");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config || !newProfileName.trim()) return;
    setErrorMsg(null);
    try {
      const res = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newProfileName.trim(),
          theme: config.theme,
          intro: config.intro,
          outro: config.outro,
          watermark: config.watermark,
          audio: config.audio,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan profile");
      setProfiles(data.profiles || []);
      setDefaultProfileId(data.defaultProfileId ?? null);
      setNewProfileName("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan profile");
    }
  };

  const handleSetDefaultProfile = async (id: string) => {
    try {
      const res = await fetch("/api/profiles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ defaultProfileId: id }),
      });
      const data = await res.json();
      if (res.ok) {
        setDefaultProfileId(data.defaultProfileId ?? null);
      }
    } catch {
      // ignore
    }
  };

  const handleDeleteProfile = async (id: string) => {
    if (!window.confirm("Hapus profile ini?")) return;
    try {
      const res = await fetch("/api/profiles", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (res.ok) {
        setProfiles(data.profiles || []);
        setDefaultProfileId(data.defaultProfileId ?? null);
      }
    } catch {
      // ignore
    }
  };

  const handleApplyProfile = (profileId: string) => {
    if (!config) return;
    const p = profiles.find((item) => item.id === profileId);
    if (!p) return;
    setConfig({
      ...config,
      theme: { ...p.theme },
      intro: { ...p.intro, title: config.intro.title },
      outro: { ...p.outro },
      watermark: { ...p.watermark },
      audio: { ...p.audio },
    });
  };

  const handleFixCodecs = async () => {
    if (!config) return;
    setFixingCodecs(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(config.projectId)}/fix-codecs`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal konversi codec video");
      await loadProjects();
      await loadProjectDetail(config.projectId);
      if (data.convertedCount > 0) {
        setErrorMsg(
          `Berhasil konversi ${data.convertedCount} video HEVC/MOV ke H.264 MP4 (${data.convertedFiles.join(", ")}).`
        );
      } else {
        setErrorMsg("Semua video di folder ini sudah kompatibel (H.264).");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal konversi HEVC");
    } finally {
      setFixingCodecs(false);
    }
  };

  const handleStabilize = async (fileName?: string) => {
    if (!config) return;
    setStabilizing(fileName || "all");
    setStabilizeMessage(
      fileName
        ? `Menstabilkan ${fileName}...`
        : "Memulai stabilisasi semua video..."
    );
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/projects/${encodeURIComponent(config.projectId)}/stabilize`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(fileName ? { fileName } : {}),
        }
      );

      if (!res.body) {
        const data = await res.json();
        throw new Error(data.error || "Gagal menstabilkan video");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const evt = JSON.parse(line) as {
            status: string;
            message?: string;
            error?: string;
          };
          if (evt.message) setStabilizeMessage(evt.message);
          if (evt.status === "error") {
            throw new Error(evt.error || "Gagal menstabilkan video");
          }
        }
      }

      await loadProjects();
      await loadProjectDetail(config.projectId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Stabilisasi gagal");
    } finally {
      setStabilizing(null);
      setTimeout(() => setStabilizeMessage(null), 4000);
    }
  };

  const handleAutoArrange = async (mode: "local" | "ai") => {
    if (!config) return;
    setAutoArranging(mode);
    setErrorMsg(null);
    setAiProgress(null);
    try {
      if (mode === "ai") {
        await fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            aiProvider,
            ...(geminiKeyInput.trim() ? { aiApiKey: geminiKeyInput.trim() } : {}),
          }),
        });
        if (geminiKeyInput.trim()) {
          setHasGeminiKey(true);
          setGeminiKeyInput("");
        }
      }

      let videosMeta: ExtractedVideoInfo[] | undefined;
      if (mode === "ai" && aiProvider !== "groq" && scanned?.videos.length) {
        videosMeta = [];
        for (let i = 0; i < scanned.videos.length; i++) {
          const v = scanned.videos[i];
          setAiProgress(
            `Mengambil frame video ${i + 1}/${scanned.videos.length} (${v.fileName})...`
          );
          const meta = await extractVideoFramesAndMeta(v.src, v.fileName);
          videosMeta.push(meta);
        }
        setAiProgress(`Menganalisa ${videosMeta.length} video dengan ${helipodModel}...`);
      }

      const res = await fetch(
        `/api/projects/${encodeURIComponent(config.projectId)}/auto-arrange`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            provider: aiProvider,
            model: aiProvider === "helipod" ? helipodModel : undefined,
            eventTitle: config.intro.title,
            notes: aiNotes,
            videosMeta,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menjalankan Auto-Tata");

      const isAutoTitle = /^Reel\s+\d+$/i.test((config.intro.title || "").trim());
      const updatedConfig: ReelProjectConfig = {
        ...config,
        clips: data.clips,
        theme: {
          ...config.theme,
          titleSize: data.introTitleSize || config.theme.titleSize,
        },
        intro: {
          ...config.intro,
          title: isAutoTitle && data.introTitle ? data.introTitle : config.intro.title,
          subtitle: data.introSubtitle || config.intro.subtitle,
          tagline: data.introTagline || config.intro.tagline,
          bgClipSrc: data.introBgSrc || config.intro.bgClipSrc,
          bgClipStartSec: data.introBgStartSec ?? config.intro.bgClipStartSec,
        },
      };

      setConfig(updatedConfig);

      // Auto-save config after auto-arrange
      await fetch(`/api/projects/${encodeURIComponent(config.projectId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedConfig),
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);

      if (data.warning) {
        setErrorMsg(data.warning);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Auto-Tata gagal");
    } finally {
      setAutoArranging(null);
      setAiProgress(null);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-zinc-950 text-zinc-100">
      {/* Top Header */}
      <header className="shrink-0 h-16 border-b border-zinc-800 bg-zinc-900/70 backdrop-blur px-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 border border-zinc-700 transition"
            title="Kembali ke Halaman Depan"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Beranda
          </Link>
          <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/20">
            <Film className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight">Reel Studio 9:16</h1>
            <p className="text-xs text-zinc-400">
              Sumber: <code className="text-blue-400">{mediaRoot}</code>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2 bg-zinc-800/80 border border-zinc-700 rounded-lg px-2.5 py-1.5">
            <FolderOpen className="w-4 h-4 text-zinc-400" />
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="bg-transparent text-sm font-medium focus:outline-none text-zinc-100"
            >
              {projects.map((p) => (
                <option key={p.projectId} value={p.projectId} className="bg-zinc-900">
                  {p.projectId} ({p.videoCount} video)
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => setFolderModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium border border-zinc-700 transition"
            title="Buat, cari, rename, hapus folder & upload file"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            Kelola Folder & Upload
          </button>

          <button
            onClick={() => selectedProjectId && loadProjectDetail(selectedProjectId)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium border border-zinc-700 transition"
            title="Scan ulang folder"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Scan Ulang
          </button>

          <button
            onClick={handleSave}
            disabled={!config || saving}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold border border-zinc-700 transition disabled:opacity-50"
          >
            {savedNotice ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Tersimpan
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" />
                {saving ? "Menyimpan..." : "Simpan Config"}
              </>
            )}
          </button>

          <button
            onClick={handleRender}
            disabled={!config || rendering}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white shadow-lg shadow-blue-600/20 transition disabled:opacity-50"
          >
            {rendering ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Rendering {renderProgress}%
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Render MP4
              </>
            )}
          </button>
        </div>
      </header>

      {rendering && (
        <div className="bg-blue-950/50 border-b border-blue-800/70 px-5 py-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-blue-200">
            <span className="font-medium">
              {renderMessage || "Merender video MP4..."}
            </span>
            <span className="font-mono font-bold text-blue-300">
              {renderProgress}%
            </span>
          </div>
          <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-all duration-300"
              style={{ width: `${renderProgress}%` }}
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-950/60 border-b border-red-800 px-5 py-2.5 text-xs text-red-200 flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="underline">
            Tutup
          </button>
        </div>
      )}

      {renderResultUrl && (
        <div className="bg-emerald-950/60 border-b border-emerald-800 px-5 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-3 flex-wrap">
          <span>
            Video berhasil di-render!{" "}
            {renderSavedPath && (
              <>
                Tersimpan di:{" "}
                <code className="text-emerald-300 font-mono">
                  {renderSavedPath}
                </code>
              </>
            )}
          </span>
          <a
            href={renderResultUrl}
            download
            className="flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            Download MP4
          </a>
        </div>
      )}

      {/* Main Workspace */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center text-zinc-400 text-sm gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Memuat folder proyek...
        </div>
      ) : !config ? (
        <div className="flex-1 flex flex-col items-center justify-center text-zinc-400 text-sm gap-3 p-6 text-center">
          <p>
            Belum ada subfolder proyek di <code className="text-blue-400">{mediaRoot}</code>.
          </p>
          <button
            onClick={() => setFolderModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white"
          >
            <Upload className="w-4 h-4" />
            Buat Folder / Atur Path Sumber (misal D:/reel/bahan)
          </button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Editor Panel */}
          <div className="lg:col-span-7 xl:col-span-8 border-r border-zinc-800 flex flex-col min-h-0 overflow-hidden">
            {/* Tabs */}
            <div className="flex border-b border-zinc-800 bg-zinc-900/40 px-4 pt-2 gap-2">
              <button
                onClick={() => setActiveTab("theme")}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
                  activeTab === "theme"
                    ? "border-blue-500 text-blue-400"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Palette className="w-4 h-4" />
                Gaya, Warna & Font
              </button>
              <button
                onClick={() => setActiveTab("clips")}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
                  activeTab === "clips"
                    ? "border-blue-500 text-blue-400"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <VideoIcon className="w-4 h-4" />
                Klip Video ({config.clips.length})
              </button>
              <button
                onClick={() => setActiveTab("branding")}
                className={`flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition ${
                  activeTab === "branding"
                    ? "border-blue-500 text-blue-400"
                    : "border-transparent text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Type className="w-4 h-4" />
                Intro, Outro & Musik
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {activeTab === "theme" && (
                <>
                  {/* Profile Management (Otomatisasi n8n & Preset Lengkap) */}
                  <section className="space-y-3 bg-zinc-900/60 border border-zinc-800 rounded-xl p-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-200">
                          Profile Otomatisasi (Theme + Intro + Outro + BGM)
                        </h2>
                        <p className="text-[11px] text-zinc-400">
                          Profile bertanda <span className="text-amber-300 font-semibold">Default ★</span> otomatis dipakai saat render dari Telegram/n8n.
                        </p>
                      </div>
                      <form onSubmit={handleSaveProfile} className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="Nama profile baru (misal: Event Sekolah)"
                          value={newProfileName}
                          onChange={(e) => setNewProfileName(e.target.value)}
                          className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs w-56 focus:outline-none focus:border-blue-500"
                        />
                        <button
                          type="submit"
                          disabled={!newProfileName.trim()}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white disabled:opacity-40"
                        >
                          + Simpan Profile
                        </button>
                      </form>
                    </div>

                    {profiles.length === 0 ? (
                      <div className="text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-lg p-3 text-center">
                        Belum ada profile tersimpan. Atur Font, Intro, Outro, & BGM sesuai keinginan lalu klik <strong>+ Simpan Profile</strong>.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {profiles.map((p) => {
                          const isDefault = p.id === defaultProfileId;
                          return (
                            <div
                              key={p.id}
                              className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                                isDefault
                                  ? "bg-amber-950/20 border-amber-600/60"
                                  : "bg-zinc-950/60 border-zinc-800"
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold truncate">
                                    {p.name}
                                  </span>
                                  {isDefault && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                                      Default ★
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-zinc-400 truncate">
                                  Font: {p.theme.fontFamily} · BGM:{" "}
                                  {p.audio.src ? decodeURIComponent(p.audio.src.split("/").pop() || "") : "Tanpa BGM"}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleApplyProfile(p.id)}
                                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-semibold text-zinc-200"
                                >
                                  Pakai
                                </button>
                                {!isDefault && (
                                  <button
                                    type="button"
                                    onClick={() => handleSetDefaultProfile(p.id)}
                                    className="px-2 py-1 rounded bg-amber-600/20 hover:bg-amber-600/35 text-[10px] font-semibold text-amber-300"
                                  >
                                    Set Default
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProfile(p.id)}
                                  className="p-1 rounded hover:bg-red-950 text-zinc-500 hover:text-red-400"
                                  title="Hapus profile"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Template Presets */}
                  <section className="space-y-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      1. Pilih Preset Template
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {(Object.keys(TEMPLATE_PRESETS) as TemplateStyle[]).map((key) => {
                        const preset = TEMPLATE_PRESETS[key];
                        const active = config.theme.templateStyle === key;
                        return (
                          <button
                            key={key}
                            onClick={() => applyPreset(key)}
                            className={`text-left p-3.5 rounded-xl border transition ${
                              active
                                ? "border-blue-500 bg-blue-950/30"
                                : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-xs font-bold text-zinc-100">
                                {preset.label}
                              </span>
                              <div className="flex gap-1">
                                <span
                                  className="w-3 h-3 rounded-full"
                                  style={{ backgroundColor: preset.primaryColor }}
                                />
                                <span
                                  className="w-3 h-3 rounded-full"
                                  style={{ backgroundColor: preset.accentColor }}
                                />
                              </div>
                            </div>
                            <p className="text-[11px] text-zinc-400 leading-relaxed">
                              {preset.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Font & Typography */}
                  <section className="space-y-3 bg-zinc-900/50 border border-zinc-800 rounded-xl p-4">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      2. Penyesuaian Font & Ukuran Teks
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1.5">
                          Font Intro & Outro (Bisa Nyentrik / Display)
                        </label>
                        <select
                          value={config.theme.fontFamily}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              theme: {
                                ...config.theme,
                                fontFamily: e.target.value as FontOption,
                              },
                            })
                          }
                          className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs"
                        >
                          {FONT_OPTIONS.map((f) => (
                            <option key={f.value} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-zinc-400 mb-1.5">
                          Font Teks di Dalam Video (Formal / Lower-Third)
                        </label>
                        <select
                          value={config.theme.clipFontFamily || "Plus Jakarta Sans"}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              theme: {
                                ...config.theme,
                                clipFontFamily: e.target.value as FontOption,
                              },
                            })
                          }
                          className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs"
                        >
                          {FONT_OPTIONS.map((f) => (
                            <option key={`clip-${f.value}`} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-zinc-400 mb-1.5">
                          Ukuran Judul ({config.theme.titleSize}px)
                        </label>
                        <input
                          type="range"
                          min={44}
                          max={110}
                          value={config.theme.titleSize}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              theme: {
                                ...config.theme,
                                titleSize: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-blue-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs text-zinc-400 mb-1.5">
                          Ukuran Subjudul / Caption ({config.theme.subtitleSize}px)
                        </label>
                        <input
                          type="range"
                          min={24}
                          max={56}
                          value={config.theme.subtitleSize}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              theme: {
                                ...config.theme,
                                subtitleSize: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full accent-blue-500"
                        />
                      </div>
                    </div>
                  </section>

                  {/* Colors, Pattern & Optional Color Filter */}
                  <section className="space-y-3 bg-zinc-900/50 border border-zinc-800 rounded-xl p-4">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      3. Warna, Pola Background & Filter Video
                    </h2>
                    <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                      {[
                        { label: "Warna Utama", key: "primaryColor" as const },
                        { label: "Warna Aksen", key: "accentColor" as const },
                        { label: "Background", key: "bgColor" as const },
                        { label: "Warna Teks", key: "textColor" as const },
                      ].map((item) => (
                        <div key={item.key}>
                          <label className="block text-xs text-zinc-400 mb-1.5">
                            {item.label}
                          </label>
                          <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5">
                            <input
                              type="color"
                              value={config.theme[item.key]}
                              onChange={(e) =>
                                setConfig({
                                  ...config,
                                  theme: {
                                    ...config.theme,
                                    [item.key]: e.target.value,
                                  },
                                })
                              }
                              className="w-6 h-6 rounded bg-transparent cursor-pointer"
                            />
                            <span className="text-[11px] font-mono text-zinc-300">
                              {config.theme[item.key]}
                            </span>
                          </div>
                        </div>
                      ))}

                      <div>
                        <label className="block text-xs text-zinc-400 mb-1.5">
                          Pola Latar
                        </label>
                        <select
                          value={config.theme.bgPattern}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              theme: {
                                ...config.theme,
                                bgPattern: e.target.value as BgPattern,
                              },
                            })
                          }
                          className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-2 text-xs"
                        >
                          <option value="circuit">Circuit (STEM)</option>
                          <option value="dots">Dots</option>
                          <option value="grid">Grid</option>
                          <option value="solid">Polos</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-zinc-400 mb-1.5">
                          Filter Warna (Opsional)
                        </label>
                        <select
                          value={config.theme.colorFilter || "none"}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              theme: {
                                ...config.theme,
                                colorFilter: e.target.value as ColorFilterPreset,
                              },
                            })
                          }
                          className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-2 text-xs"
                        >
                          <option value="none">Asli (Tanpa Filter)</option>
                          <option value="bright">Cerah / Bright</option>
                          <option value="warm">Warm Event</option>
                          <option value="cool">Cool Tech</option>
                          <option value="cinematic">Cinematic</option>
                        </select>
                      </div>
                    </div>
                  </section>
                </>
              )}

              {activeTab === "clips" && (
                <div className="space-y-4">
                  {/* Direct Upload Bar */}
                  <div className="bg-zinc-900/50 border border-dashed border-zinc-700 rounded-xl p-3.5 flex items-center justify-between gap-3 flex-wrap">
                    <div className="text-xs text-zinc-300">
                      <span className="font-semibold">Upload File Langsung</span>{" "}
                      <span className="text-zinc-400">
                        ke folder <code>{config.projectId}</code> (video, musik, atau logo)
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={() => handleStabilize()}
                        disabled={stabilizing !== null || !scanned?.videos.length}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-medium text-cyan-300 disabled:opacity-50 transition"
                        title="Redam guncangan kamera (2-pass vidstab) pada semua video di folder"
                      >
                        {stabilizing === "all" ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        {stabilizing === "all"
                          ? "Menstabilkan..."
                          : "Stabilkan Semua"}
                      </button>

                      <button
                        onClick={handleFixCodecs}
                        disabled={fixingCodecs || !scanned?.videos.length}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-medium text-amber-300 disabled:opacity-50 transition"
                        title="Konversi video HEVC (H.265) / MOV agar tampil lancar di browser"
                      >
                        {fixingCodecs ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        {fixingCodecs ? "Mengonversi HEVC..." : "Fix Video HEVC"}
                      </button>

                      <label className="cursor-pointer flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-xs font-semibold text-white transition">
                        {uploadingClips ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        {uploadingClips ? "Mengupload..." : "+ Pilih / Upload Video"}
                        <input
                          type="file"
                          multiple
                          accept="video/*,audio/*,image/*"
                          onChange={handleDirectUploadInEditor}
                          className="hidden"
                          disabled={uploadingClips}
                        />
                      </label>
                    </div>
                  </div>

                  {stabilizeMessage && (
                    <div className="bg-cyan-950/50 border border-cyan-800/70 rounded-xl px-4 py-2 text-xs text-cyan-200 flex items-center gap-2">
                      {stabilizing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{stabilizeMessage}</span>
                    </div>
                  )}

                  {/* Auto-Arrange Bar (Local & Gemini AI) */}
                  <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div>
                        <h3 className="text-xs font-bold text-zinc-200">
                          Auto-Tata Klip & Tulisan Otomatis
                        </h3>
                        <p className="text-[11px] text-zinc-400">
                          Format nama opsional: <code>01_sambutan_Nama - Jabatan.mp4</code>,{" "}
                          <code>juara_Kategori - Pemenang.mp4</code>, atau acak untuk B-roll.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded-lg p-1 mr-1">
                          <span className="text-[10px] text-zinc-400 px-1.5">Pacing:</span>
                          {[
                            { label: "Cepat 1.5s", sec: 1.5 },
                            { label: "Normal 2.5s", sec: 2.5 },
                            { label: "Santai 3.5s", sec: 3.5 },
                          ].map((p) => (
                            <button
                              key={p.sec}
                              type="button"
                              onClick={() => applyPacingPreset(p.sec)}
                              disabled={!config.clips.length}
                              className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-semibold text-zinc-200 disabled:opacity-40"
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                        <button
                          onClick={() => handleAutoArrange("local")}
                          disabled={autoArranging !== null || !scanned?.videos.length}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white disabled:opacity-50 transition"
                        >
                          {autoArranging === "local" ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          Auto-Tata Lokal (Gratis)
                        </button>
                        <button
                          onClick={() => setShowAiPanel((v) => !v)}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                            showAiPanel
                              ? "bg-blue-600 border-blue-500 text-white"
                              : "bg-zinc-800 hover:bg-zinc-700 border-zinc-700 text-zinc-200"
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5 text-blue-300" />
                          Opsi AI (Gemini API)
                        </button>
                      </div>
                    </div>

                    {showAiPanel && (
                      <div className="pt-3 border-t border-zinc-800 space-y-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] text-zinc-400 mb-1">
                              Catatan / Daftar Nama Pembicara & Juara (opsional, atau taruh <code>catatan.txt</code> di folder)
                            </label>
                            <textarea
                              rows={3}
                              placeholder="Misal: Sambutan oleh Bapak Mustadi (Kepala Dinas). Juara 1 SD: SDN Cebongan."
                              value={aiNotes}
                              onChange={(e) => setAiNotes(e.target.value)}
                              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                            />
                          </div>
                          <div className="space-y-2">
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[11px] text-zinc-400 mb-1">
                                  Provider AI
                                </label>
                                <select
                                  value={aiProvider}
                                  onChange={(e) =>
                                    setAiProvider(
                                      e.target.value as
                                        | "helipod"
                                        | "openrouter"
                                        | "groq"
                                        | "gemini"
                                    )
                                  }
                                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-2 text-xs"
                                >
                                  <option value="helipod">
                                    Helipod.io (QRIS / Rupiah)
                                  </option>
                                  <option value="openrouter">
                                    OpenRouter (Hemat Rp 20rb)
                                  </option>
                                  <option value="groq">Groq (Gratis & Cepat)</option>
                                  <option value="gemini">Google Gemini (AI Studio)</option>
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] text-zinc-400 mb-1">
                                  API Key{" "}
                                  {hasGeminiKey ? (
                                    <span className="text-emerald-400 font-semibold">
                                      (Tersimpan ✓)
                                    </span>
                                  ) : (
                                    <span className="text-amber-400">(Belum diisi)</span>
                                  )}
                                </label>
                                <input
                                  type="password"
                                  placeholder={
                                    hasGeminiKey
                                      ? "Tersimpan (isi untuk ganti)"
                                      : "Tempel API Key (hel_ai_...)"
                                  }
                                  value={geminiKeyInput}
                                  onChange={(e) => setGeminiKeyInput(e.target.value)}
                                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-blue-500"
                                />
                              </div>
                            </div>
                            {aiProvider === "helipod" && (
                              <div>
                                <label className="block text-[11px] text-zinc-400 mb-1">
                                  Nama Model Helipod (cek di dashboard Helipod)
                                </label>
                                <input
                                  type="text"
                                  value={helipodModel}
                                  onChange={(e) => setHelipodModel(e.target.value)}
                                  placeholder="gemini-3.8-flash"
                                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-mono"
                                />
                              </div>
                            )}
                            <button
                              onClick={() => handleAutoArrange("ai")}
                              disabled={autoArranging !== null || !scanned?.videos.length}
                              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              {autoArranging === "ai" ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  {aiProgress || "Menyusun dengan AI Vision..."}
                                </>
                              ) : (
                                <>
                                  <Sparkles className="w-3.5 h-3.5" />
                                  Analisa Video & Tata Otomatis (Vision AI)
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Available videos in folder */}
                  {scanned && scanned.videos.length > 0 && (
                    <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="text-xs font-semibold text-zinc-300">
                          File di folder <code>public/video/{scanned.projectId}/</code> (klik untuk tambah):
                        </div>
                        <div className="relative w-48">
                          <Search className="w-3 h-3 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Cari file video..."
                            value={clipSearch}
                            onChange={(e) => setClipSearch(e.target.value)}
                            className="w-full bg-zinc-950 border border-zinc-700 rounded-md pl-7 pr-2 py-1 text-[11px]"
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {scanned.videos
                          .filter((v) =>
                            v.fileName
                              .toLowerCase()
                              .includes(clipSearch.trim().toLowerCase())
                          )
                          .map((v) => (
                            <button
                              key={v.fileName}
                              onClick={() => addVideoClip(v.fileName, v.src)}
                              className="px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-zinc-700 text-[11px] border border-zinc-700 transition"
                            >
                              + {v.fileName}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}

                  {config.clips.length === 0 ? (
                    <div className="text-center py-12 border border-dashed border-zinc-800 rounded-xl text-zinc-400 text-xs space-y-3">
                      <p>
                        Belum ada klip video di folder{" "}
                        <code className="text-blue-400">
                          public/video/{config.projectId}/
                        </code>
                      </p>
                      <button
                        onClick={() => setFolderModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Video atau Pilih / Buat Folder Lain
                      </button>
                    </div>
                  ) : (
                    config.clips.map((clip, idx) => (
                      <div
                        key={clip.id}
                        className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="px-2 py-0.5 rounded bg-blue-600/20 text-blue-400 text-[11px] font-bold">
                              #{idx + 1}
                            </span>
                            <span className="text-xs font-semibold truncate">
                              {clip.fileName}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => jumpToClip(idx)}
                              className="flex items-center gap-1 px-2 py-1 rounded bg-blue-600/20 hover:bg-blue-600/35 text-[10px] font-semibold text-blue-300 mr-1"
                              title="Lompat Live Preview ke klip ini"
                            >
                              <Play className="w-2.5 h-2.5" />
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateClip(idx, {
                                  muted: !clip.muted,
                                  volume: clip.muted ? 1 : 0,
                                })
                              }
                              className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium mr-1 ${
                                clip.muted
                                  ? "bg-zinc-800 text-zinc-400 hover:text-zinc-200"
                                  : "bg-emerald-600/20 text-emerald-300 border border-emerald-700/50"
                              }`}
                              title="Nyalakan suara klip (BGM otomatis mengecil saat klip ini diputar)"
                            >
                              {clip.muted ? (
                                <>
                                  <VolumeX className="w-3 h-3" />
                                  Mute
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3 h-3" />
                                  Suara ON
                                </>
                              )}
                            </button>
                            <button
                              onClick={() => handleStabilize(clip.fileName)}
                              disabled={stabilizing !== null}
                              className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-medium text-cyan-300 disabled:opacity-40 mr-1"
                              title="Stabilkan klip ini (vidstab 2-pass)"
                            >
                              {stabilizing === clip.fileName
                                ? "Menstabilkan..."
                                : "Stabilkan"}
                            </button>
                            <button
                              onClick={() => moveClip(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded hover:bg-zinc-800 disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => moveClip(idx, 1)}
                              disabled={idx === config.clips.length - 1}
                              className="p-1.5 rounded hover:bg-zinc-800 disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => removeClip(idx)}
                              className="p-1.5 rounded hover:bg-red-950 text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          <div>
                            <label className="block text-[11px] text-zinc-400 mb-1">
                              Mulai Detik (Trim)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={0.5}
                              value={clip.startSec}
                              onChange={(e) =>
                                updateClip(idx, {
                                  startSec: Math.max(0, Number(e.target.value)),
                                })
                              }
                              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-zinc-400 mb-1">
                              Durasi Tampil (dtk)
                            </label>
                            <input
                              type="number"
                              min={0.5}
                              step={0.5}
                              value={clip.durationSec}
                              onChange={(e) =>
                                updateClip(idx, {
                                  durationSec: Math.max(0.5, Number(e.target.value)),
                                })
                              }
                              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-zinc-400 mb-1">
                              Transisi Masuk
                            </label>
                            <select
                              value={clip.transition}
                              onChange={(e) =>
                                updateClip(idx, {
                                  transition: e.target.value as TransitionType,
                                })
                              }
                              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                            >
                              <option value="cut">Cut Langsung</option>
                              <option value="fade">Fade</option>
                              <option value="slide-left">Slide (Whip-Pan Blur)</option>
                              <option value="zoom-in">Zoom In</option>
                              <option value="wipe">Wipe</option>
                              <option value="flash">Flash Cahaya</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] text-zinc-400 mb-1">
                              Rasio / Fit Video
                            </label>
                            <select
                              value={clip.fitMode}
                              onChange={(e) =>
                                updateClip(idx, {
                                  fitMode: e.target.value as FitMode,
                                })
                              }
                              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                            >
                              <option value="cover">Full Cover 9:16</option>
                              <option value="contain-blur">
                                Fit + Blur BG (untuk 16:9)
                              </option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-1 border-t border-zinc-800/80">
                          <div>
                            <label className="block text-[11px] text-zinc-400 mb-1">
                              Tipe Teks Overlay
                            </label>
                            <select
                              value={clip.overlay.type}
                              onChange={(e) =>
                                updateClip(idx, {
                                  overlay: {
                                    ...clip.overlay,
                                    type: e.target.value as OverlayType,
                                  },
                                })
                              }
                              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                            >
                              <option value="none">Tanpa Teks</option>
                              <option value="lower-third">
                                Lower-Third (Nama & Jabatan)
                              </option>
                              <option value="award-caption">
                                Caption Juara (Bawah Tengah)
                              </option>
                              <option value="title-banner">
                                Title Banner (Penutup / Judul)
                              </option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] text-zinc-400 mb-1">
                              Label Atas (Opsional)
                            </label>
                            <input
                              type="text"
                              placeholder="Misal: Sambutan / Kategori"
                              value={clip.overlay.eyebrow || ""}
                              onChange={(e) =>
                                updateClip(idx, {
                                  overlay: { ...clip.overlay, eyebrow: e.target.value },
                                })
                              }
                              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-zinc-400 mb-1">
                              Judul / Nama
                            </label>
                            <input
                              type="text"
                              placeholder="Misal: Bapak Mustadi / Kategori SD"
                              value={clip.overlay.title}
                              onChange={(e) =>
                                updateClip(idx, {
                                  overlay: { ...clip.overlay, title: e.target.value },
                                })
                              }
                              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-zinc-400 mb-1">
                              Subjudul / Jabatan / Juara
                            </label>
                            <input
                              type="text"
                              placeholder="Misal: Kepala Dinas / Juara 1"
                              value={clip.overlay.subtitle}
                              onChange={(e) =>
                                updateClip(idx, {
                                  overlay: {
                                    ...clip.overlay,
                                    subtitle: e.target.value,
                                  },
                                })
                              }
                              className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === "branding" && (
                <div className="space-y-5">
                  {/* Intro */}
                  <section className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                        Intro Slide
                      </h3>
                      <div className="flex items-center gap-3">
                        <select
                          value={config.intro.mode || "template"}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              intro: {
                                ...config.intro,
                                mode: e.target.value as "template" | "video",
                              },
                            })
                          }
                          className="bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1 text-xs"
                        >
                          <option value="template">Pakai Template</option>
                          <option value="video">Upload Video Sendiri</option>
                        </select>
                        <label className="flex items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            checked={config.intro.enabled}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                intro: { ...config.intro, enabled: e.target.checked },
                              })
                            }
                          />
                          Aktifkan Intro
                        </label>
                      </div>
                    </div>

                    {/* Library Preset Bar for Intro */}
                    <div className="flex items-center justify-between gap-2 flex-wrap bg-zinc-950/70 border border-zinc-800 rounded-lg px-3 py-2">
                      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                        <span className="text-[11px] text-zinc-400 shrink-0">
                          Library Intro:
                        </span>
                        <select
                          value=""
                          onChange={(e) => {
                            const found = templatePresets.intro.find(
                              (p) => p.id === e.target.value
                            );
                            if (found) {
                              setConfig({ ...config, intro: { ...found.data } });
                            }
                          }}
                          className="flex-1 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[11px]"
                        >
                          <option value="">
                            -- Pilih Preset Tersimpan ({templatePresets.intro.length}) --
                          </option>
                          {templatePresets.intro.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveTemplatePreset("intro")}
                        className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-semibold text-blue-300"
                      >
                        + Simpan Intro ke Library
                      </button>
                    </div>

                    {config.intro.mode === "video" ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                        <div className="md:col-span-2 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <label className="text-[11px] text-zinc-400">
                              Pilih atau Upload Video Intro (.mp4)
                            </label>
                            <div className="flex items-center gap-1.5">
                              <label className="cursor-pointer px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-semibold text-emerald-300">
                                + Upload ke Folder
                                <input
                                  type="file"
                                  accept="video/*"
                                  onChange={(e) => handleUploadCustomIntroOutroVideo(e, "intro")}
                                  className="hidden"
                                />
                              </label>
                              <label className="cursor-pointer px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-semibold text-purple-300">
                                + Nabung ke Library
                                <input
                                  type="file"
                                  accept="video/*"
                                  onChange={(e) => handleUploadTemplateVideo(e, "intro")}
                                  className="hidden"
                                />
                              </label>
                            </div>
                          </div>
                          <select
                            value={config.intro.videoSrc || ""}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                intro: { ...config.intro, videoSrc: e.target.value },
                              })
                            }
                            className="w-full bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                          >
                            <option value="">-- Pilih Video Intro --</option>
                            {scanned && scanned.videos.length > 0 && (
                              <optgroup label="Folder Proyek Ini">
                                {scanned.videos.map((v) => (
                                  <option key={`fi-${v.fileName}`} value={v.src}>
                                    [Folder] {v.fileName}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {templateVideos.length > 0 && (
                              <optgroup label="Library Video Intro/Outro">
                                {templateVideos.map((v) => (
                                  <option key={`li-${v.fileName}`} value={v.src}>
                                    [Library] {v.fileName}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-zinc-400 mb-1">
                            Durasi Intro (dtk)
                          </label>
                          <input
                            type="number"
                            min={1}
                            step={0.5}
                            value={config.intro.durationSec}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                intro: {
                                  ...config.intro,
                                  durationSec: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                          />
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          Nama Event / Judul (bisa Enter untuk 2 baris)
                        </label>
                        <textarea
                          rows={2}
                          placeholder="Festival STEM&#10;Kabupaten Sleman 2026"
                          value={config.intro.title}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              intro: { ...config.intro, title: e.target.value },
                            })
                          }
                          className="w-full bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[11px] text-zinc-400 mb-1">
                            Subjudul (tampil jika tanpa Logo Tengah)
                          </label>
                          <input
                            type="text"
                            placeholder="Karya Inovasi STEM"
                            value={config.intro.subtitle}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                intro: { ...config.intro, subtitle: e.target.value },
                              })
                            }
                            className="w-full bg-zinc-950 border border-zinc-700 rounded px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Tagline (misal: Cipta Karya, Sleman Berdaya)"
                            value={config.intro.tagline}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                intro: { ...config.intro, tagline: e.target.value },
                              })
                            }
                            className="flex-1 bg-zinc-950 border border-zinc-700 rounded px-3 py-1.5 text-xs"
                          />
                          <input
                            type="number"
                            min={1}
                            step={0.5}
                            value={config.intro.durationSec}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                intro: {
                                  ...config.intro,
                                  durationSec: Number(e.target.value),
                                },
                              })
                            }
                            className="w-20 bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5 text-xs"
                            title="Durasi Intro (detik)"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Logo Tengah & Logo Kanan Atas (PT / Dinas) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-zinc-800">
                      {/* Center Logo */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-zinc-300">
                            Logo Tengah Intro (contoh: Gear Karya Inovasi)
                          </label>
                          <label className="cursor-pointer px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-semibold text-emerald-300">
                            + Upload Logo Tengah
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleUploadIntroLogos(e, "center")}
                              className="hidden"
                            />
                          </label>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={config.intro.centerLogoSrc || ""}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                intro: {
                                  ...config.intro,
                                  centerLogoSrc: e.target.value,
                                },
                              })
                            }
                            className="flex-1 bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Pakai Teks Subjudul Default</option>
                            {scanned && scanned.images.length > 0 && (
                              <optgroup label="Folder Proyek Ini">
                                {scanned.images.map((img) => (
                                  <option key={img.fileName} value={img.src}>
                                    [Folder] {img.fileName}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {elementAssets.length > 0 && (
                              <optgroup label="Element Design (public/Element Design)">
                                {elementAssets.map((el) => (
                                  <option key={`el-c-${el.fileName}`} value={el.src}>
                                    [Element] {el.fileName}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                          {config.intro.centerLogoSrc && (
                            <img
                              src={config.intro.centerLogoSrc}
                              alt="Center"
                              className="h-8 w-8 object-contain rounded bg-white/90 p-0.5"
                            />
                          )}
                        </div>
                      </div>

                      {/* Top-Right Partner / PT / Dinas Logos */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-semibold text-zinc-300">
                            Logo Kanan Atas (PT / Dinas / Sponsor)
                          </label>
                          <label className="cursor-pointer px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-semibold text-blue-300">
                            + Upload Logo PT/Dinas
                            <input
                              type="file"
                              multiple
                              accept="image/*"
                              onChange={(e) => handleUploadIntroLogos(e, "top")}
                              className="hidden"
                            />
                          </label>
                        </div>
                        {elementAssets.length > 0 && (
                          <select
                            value=""
                            onChange={(e) => {
                              if (!e.target.value) return;
                              const existing = config.intro.topLogos || [];
                              setConfig({
                                ...config,
                                intro: {
                                  ...config.intro,
                                  topLogos: [...existing, e.target.value],
                                },
                              });
                            }}
                            className="w-full bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1 text-[11px]"
                          >
                            <option value="">+ Tambah dari Element Design ({elementAssets.length} file)...</option>
                            {elementAssets.map((el) => (
                              <option key={`el-t-${el.fileName}`} value={el.src}>
                                {el.fileName}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="flex flex-wrap gap-2">
                          {(config.intro.topLogos || []).length === 0 ? (
                            <span className="text-[11px] text-zinc-500">
                              Belum ada logo kanan atas. Upload atau tambah dari folder.
                            </span>
                          ) : (
                            (config.intro.topLogos || []).map((logoUrl, lIdx) => (
                              <div
                                key={`${logoUrl}-${lIdx}`}
                                className="flex items-center gap-1.5 bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1"
                              >
                                <img
                                  src={logoUrl}
                                  alt={`Logo ${lIdx + 1}`}
                                  className="h-6 w-6 object-contain bg-white rounded p-0.5"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfig({
                                      ...config,
                                      intro: {
                                        ...config.intro,
                                        topLogos: (config.intro.topLogos || []).filter(
                                          (_, i) => i !== lIdx
                                        ),
                                      },
                                    })
                                  }
                                  className="text-zinc-400 hover:text-red-400"
                                  title="Hapus logo ini"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Ilustrasi Bawah Kiri, Bawah Kanan & Background Element Design */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-zinc-800">
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          Background Intro (Opsional)
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={config.intro.bgImageSrc || ""}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                intro: { ...config.intro, bgImageSrc: e.target.value },
                              })
                            }
                            className="flex-1 min-w-0 bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Pola Default</option>
                            {elementAssets.map((el) => (
                              <option key={`bg-${el.fileName}`} value={el.src}>
                                [Element] {el.fileName}
                              </option>
                            ))}
                          </select>
                          {config.intro.bgImageSrc && (
                            <img
                              src={config.intro.bgImageSrc}
                              alt="BG Preview"
                              className="h-9 w-9 object-cover rounded bg-white/90 border border-zinc-700 shrink-0"
                            />
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          Ilustrasi Pojok Kiri Bawah
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={config.intro.bottomLeftImageSrc || ""}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                intro: {
                                  ...config.intro,
                                  bottomLeftImageSrc: e.target.value,
                                },
                              })
                            }
                            className="flex-1 min-w-0 bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Tidak Ada</option>
                            {elementAssets.map((el) => (
                              <option key={`bl-${el.fileName}`} value={el.src}>
                                [Element] {el.fileName}
                              </option>
                            ))}
                          </select>
                          {config.intro.bottomLeftImageSrc && (
                            <img
                              src={config.intro.bottomLeftImageSrc}
                              alt="Kiri Bawah"
                              className="h-9 w-9 object-contain rounded bg-white/90 p-0.5 border border-zinc-700 shrink-0"
                            />
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          Ilustrasi Pojok Kanan Bawah
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={config.intro.bottomRightImageSrc || ""}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                intro: {
                                  ...config.intro,
                                  bottomRightImageSrc: e.target.value,
                                },
                              })
                            }
                            className="flex-1 min-w-0 bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1.5 text-xs"
                          >
                            <option value="">Tidak Ada</option>
                            {elementAssets.map((el) => (
                              <option key={`br-${el.fileName}`} value={el.src}>
                                [Element] {el.fileName}
                              </option>
                            ))}
                          </select>
                          {config.intro.bottomRightImageSrc && (
                            <img
                              src={config.intro.bottomRightImageSrc}
                              alt="Kanan Bawah"
                              className="h-9 w-9 object-contain rounded bg-white/90 p-0.5 border border-zinc-700 shrink-0"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                      </>
                    )}
                  </section>

                  {/* Watermark & Audio */}
                  <section className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      Watermark & Musik Latar
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          Teks Watermark
                        </label>
                        <input
                          type="text"
                          value={config.watermark.text}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              watermark: { ...config.watermark, text: e.target.value },
                            })
                          }
                          className="w-full bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          Logo (dari folder proyek)
                        </label>
                        <div className="flex items-center gap-2">
                          <select
                            value={config.watermark.logoSrc}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                watermark: { ...config.watermark, logoSrc: e.target.value },
                              })
                            }
                            className="flex-1 min-w-0 bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                          >
                            <option value="">Tanpa Logo Gambar</option>
                            {scanned?.images.map((img) => (
                              <option key={img.fileName} value={img.src}>
                                {img.fileName}
                              </option>
                            ))}
                          </select>
                          {config.watermark.logoSrc && (
                            <img
                              src={config.watermark.logoSrc}
                              alt="Watermark Preview"
                              className="h-9 w-9 object-contain rounded bg-white/90 p-0.5 border border-zinc-700 shrink-0"
                            />
                          )}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1 text-[11px] text-zinc-400">
                            <Music className="w-3 h-3" /> Musik Latar (Folder / Library BGM)
                          </label>
                          <label className="cursor-pointer px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-semibold text-purple-300">
                            {uploadingBgm ? "Mengupload..." : "+ Tambah BGM ke Library"}
                            <input
                              type="file"
                              multiple
                              accept="audio/*"
                              onChange={handleUploadBgmLibrary}
                              className="hidden"
                              disabled={uploadingBgm}
                            />
                          </label>
                        </div>
                        <select
                          value={config.audio.src}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              audio: { ...config.audio, src: e.target.value },
                            })
                          }
                          className="w-full bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                        >
                          <option value="">Tanpa Musik</option>
                          {scanned && scanned.audios.length > 0 && (
                            <optgroup label="Folder Proyek Ini (di samping video)">
                              {scanned.audios.map((aud) => (
                                <option key={`proj-${aud.fileName}`} value={aud.src}>
                                  [Folder] {aud.fileName}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          {bgmLibrary.length > 0 && (
                            <optgroup label="Library BGM Tersimpan (Semua Proyek)">
                              {bgmLibrary.map((aud) => (
                                <option key={`lib-${aud.fileName}`} value={aud.src}>
                                  [Library] {aud.fileName}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                        {config.audio.src && (
                          <audio
                            controls
                            src={config.audio.src}
                            className="w-full h-8 mt-1"
                          />
                        )}
                      </div>
                      <div className="space-y-2">
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          Volume Musik ({Math.round(config.audio.volume * 100)}%)
                        </label>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={config.audio.volume}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              audio: { ...config.audio, volume: Number(e.target.value) },
                            })
                          }
                          className="w-full accent-blue-500 mt-1"
                        />
                        {bgmLibrary.length > 0 && (
                          <div className="pt-2">
                            <div className="text-[11px] text-zinc-400 mb-1.5">
                              Koleksi Library BGM ({bgmLibrary.length}):
                            </div>
                            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                              {bgmLibrary.map((aud) => (
                                <span
                                  key={aud.fileName}
                                  className="inline-flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded-md px-2 py-0.5 text-[10px] text-zinc-300"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfig({
                                        ...config,
                                        audio: { ...config.audio, src: aud.src },
                                      })
                                    }
                                    className="hover:text-purple-300 truncate max-w-[140px]"
                                    title="Pakai BGM ini"
                                  >
                                    {aud.fileName}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteBgmLibrary(aud.fileName)}
                                    className="text-zinc-500 hover:text-red-400"
                                    title="Hapus dari library"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* Outro */}
                  <section className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                        Outro Slide
                      </h3>
                      <div className="flex items-center gap-3">
                        <select
                          value={config.outro.mode || "template"}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              outro: {
                                ...config.outro,
                                mode: e.target.value as "template" | "video",
                              },
                            })
                          }
                          className="bg-zinc-950 border border-zinc-700 rounded px-2.5 py-1 text-xs"
                        >
                          <option value="template">Pakai Template</option>
                          <option value="video">Upload Video Sendiri</option>
                        </select>
                        <label className="flex items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            checked={config.outro.enabled}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                outro: { ...config.outro, enabled: e.target.checked },
                              })
                            }
                          />
                          Aktifkan Outro
                        </label>
                      </div>
                    </div>

                    {/* Library Preset Bar for Outro */}
                    <div className="flex items-center justify-between gap-2 flex-wrap bg-zinc-950/70 border border-zinc-800 rounded-lg px-3 py-2">
                      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                        <span className="text-[11px] text-zinc-400 shrink-0">
                          Library Outro:
                        </span>
                        <select
                          value=""
                          onChange={(e) => {
                            const found = templatePresets.outro.find(
                              (p) => p.id === e.target.value
                            );
                            if (found) {
                              setConfig({ ...config, outro: { ...found.data } });
                            }
                          }}
                          className="flex-1 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[11px]"
                        >
                          <option value="">
                            -- Pilih Preset Tersimpan ({templatePresets.outro.length}) --
                          </option>
                          {templatePresets.outro.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSaveTemplatePreset("outro")}
                        className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-semibold text-blue-300"
                      >
                        + Simpan Outro ke Library
                      </button>
                    </div>

                    {config.outro.mode === "video" ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                        <div className="md:col-span-2 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <label className="text-[11px] text-zinc-400">
                              Pilih atau Upload Video Outro (.mp4)
                            </label>
                            <div className="flex items-center gap-1.5">
                              <label className="cursor-pointer px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-semibold text-emerald-300">
                                + Upload ke Folder
                                <input
                                  type="file"
                                  accept="video/*"
                                  onChange={(e) => handleUploadCustomIntroOutroVideo(e, "outro")}
                                  className="hidden"
                                />
                              </label>
                              <label className="cursor-pointer px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[11px] font-semibold text-purple-300">
                                + Nabung ke Library
                                <input
                                  type="file"
                                  accept="video/*"
                                  onChange={(e) => handleUploadTemplateVideo(e, "outro")}
                                  className="hidden"
                                />
                              </label>
                            </div>
                          </div>
                          <select
                            value={config.outro.videoSrc || ""}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                outro: { ...config.outro, videoSrc: e.target.value },
                              })
                            }
                            className="w-full bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                          >
                            <option value="">-- Pilih Video Outro --</option>
                            {scanned && scanned.videos.length > 0 && (
                              <optgroup label="Folder Proyek Ini">
                                {scanned.videos.map((v) => (
                                  <option key={`fo-${v.fileName}`} value={v.src}>
                                    [Folder] {v.fileName}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {templateVideos.length > 0 && (
                              <optgroup label="Library Video Intro/Outro">
                                {templateVideos.map((v) => (
                                  <option key={`lo-${v.fileName}`} value={v.src}>
                                    [Library] {v.fileName}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-zinc-400 mb-1">
                            Durasi Outro (dtk)
                          </label>
                          <input
                            type="number"
                            min={1}
                            step={0.5}
                            value={config.outro.durationSec}
                            onChange={(e) =>
                              setConfig({
                                ...config,
                                outro: {
                                  ...config.outro,
                                  durationSec: Number(e.target.value),
                                },
                              })
                            }
                            className="w-full bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <input
                          type="text"
                          placeholder="Nama Brand / Instansi"
                          value={config.outro.brandName}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              outro: { ...config.outro, brandName: e.target.value },
                            })
                          }
                          className="bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Tagline Outro"
                          value={config.outro.tagline}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              outro: { ...config.outro, tagline: e.target.value },
                            })
                          }
                          className="bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Website"
                          value={config.outro.website}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              outro: { ...config.outro, website: e.target.value },
                            })
                          }
                          className="bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Instagram"
                          value={config.outro.instagram}
                          onChange={(e) =>
                            setConfig({
                              ...config,
                              outro: { ...config.outro, instagram: e.target.value },
                            })
                          }
                          className="bg-zinc-950 border border-zinc-700 rounded px-3 py-2 text-xs"
                        />
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          </div>

          {/* Right Live Preview Pane (Fixed / Sticky at Top) */}
          <div className="lg:col-span-5 xl:col-span-4 bg-zinc-950 p-5 flex flex-col items-center justify-start gap-3 overflow-y-auto">
            <div className="w-full max-w-[330px] flex items-center justify-between text-xs text-zinc-400">
              <span>Live Preview (9:16)</span>
              <span>
                {totalSeconds}s · {config.fps}fps · 1080×1920
              </span>
            </div>

            <div className="w-full max-w-[330px] max-h-[calc(100vh-140px)] aspect-[9/16] rounded-2xl overflow-hidden border border-zinc-800 shadow-2xl bg-black">
              <Player
                ref={playerRef}
                component={ReelComposition}
                inputProps={{ config }}
                durationInFrames={totalFrames}
                fps={config.fps || 30}
                compositionWidth={1080}
                compositionHeight={1920}
                style={{ width: "100%", height: "100%" }}
                controls
                loop
              />
            </div>
          </div>
        </div>
      )}

      <FolderManagerModal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        mediaRoot={mediaRoot}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={(id) => {
          setSelectedProjectId(id);
        }}
        onRefreshProjects={loadProjects}
        onRefreshActiveProject={loadProjectDetail}
      />
    </div>
  );
}

