"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Film,
  Folder,
  FolderPlus,
  Loader2,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ScannedProject } from "@/types/reel";
import { createDefaultConfig } from "@/lib/defaultConfig";

function toSlug(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ProjectDashboard() {
  const router = useRouter();
  const [mediaRoot, setMediaRoot] = useState("");
  const [folderLocation, setFolderLocation] = useState("");
  const [title, setTitle] = useState("");
  const [subFolder, setSubFolder] = useState("");
  const [subFolderEdited, setSubFolderEdited] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [createStatus, setCreateStatus] = useState<string | null>(null);

  const [projects, setProjects] = useState<ScannedProject[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat daftar project");
      setProjects(data.projects || []);
      if (data.mediaRoot) {
        setMediaRoot(data.mediaRoot);
        setFolderLocation(data.mediaRoot);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error loading projects");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!subFolderEdited) {
      setSubFolder(toSlug(val));
    }
  };

  const handleCreateAndEnter = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSlug = toSlug(subFolder || title);
    if (!title.trim() || !targetSlug) {
      setError("Isi judul project terlebih dahulu.");
      return;
    }

    setCreating(true);
    setError(null);
    try {
      // 1. Update mediaRoot if user specified a different folder location
      if (folderLocation.trim() && folderLocation.trim() !== mediaRoot) {
        const setRes = await fetch("/api/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mediaRoot: folderLocation.trim() }),
        });
        const setData = await setRes.json();
        if (!setRes.ok) throw new Error(setData.error || "Lokasi folder tidak valid");
      }

      // 2. Create project folder (or open if already exists)
      setCreateStatus("Membuat folder project...");
      const createRes = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: targetSlug }),
      });

      if (createRes.status === 201) {
        // created new
      } else if (createRes.status !== 409) {
        const errData = await createRes.json();
        throw new Error(errData.error || "Gagal membuat project");
      }

      // 3. Upload selected files directly if any
      let latestScanned: ScannedProject | null = null;
      if (selectedFiles.length > 0) {
        setCreateStatus(`Mengupload ${selectedFiles.length} file ke folder...`);
        const formData = new FormData();
        selectedFiles.forEach((f) => formData.append("files", f));
        const upRes = await fetch(
          `/api/projects/${encodeURIComponent(targetSlug)}/files`,
          {
            method: "POST",
            body: formData,
          }
        );
        const upData = await upRes.json();
        if (!upRes.ok) throw new Error(upData.error || "Gagal upload file");
        latestScanned = upData.scanned || null;
      }

      // 4. Save initial config with event title + uploaded clips
      if (createRes.status === 201 || latestScanned) {
        const projRes = await fetch(
          `/api/projects/${encodeURIComponent(targetSlug)}`
        );
        const projData = await projRes.json();
        const scanned: ScannedProject = latestScanned || projData.scanned;
        const initialConfig = createDefaultConfig(scanned);
        initialConfig.intro.title = title.trim();
        initialConfig.outro.brandName = title.trim();
        initialConfig.watermark.text = title.trim();

        await fetch(`/api/projects/${encodeURIComponent(targetSlug)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(initialConfig),
        });
      }

      // 5. Navigate to editor
      router.push(`/editor/${encodeURIComponent(targetSlug)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membuat project");
      setCreating(false);
      setCreateStatus(null);
    }
  };

  const handleApplyLocationOnly = async () => {
    if (!folderLocation.trim()) return;
    setError(null);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mediaRoot: folderLocation.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lokasi folder tidak valid");
      if (data.mediaRoot) setFolderLocation(data.mediaRoot);
      if (data.detectedProjectId) {
        setSubFolder(data.detectedProjectId);
        setSubFolderEdited(true);
      }
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah lokasi folder");
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!window.confirm(`Hapus project "${projectId}" beserta isinya?`)) return;
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Gagal menghapus project");
      }
      await loadProjects();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus");
    }
  };

  const filtered = projects.filter((p) =>
    p.projectId.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-zinc-800 bg-zinc-900/60 backdrop-blur px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/20">
            <Film className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight">Reel Studio 9:16</h1>
            <p className="text-xs text-zinc-400">
              Buat & edit video Reel otomatis dari folder dokumentasi
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Create New Project Form */}
        <section className="lg:col-span-5 space-y-5">
          <div className="bg-zinc-900/70 border border-zinc-800 rounded-2xl p-6 space-y-5 shadow-xl">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600/20 text-blue-400 flex items-center justify-center">
                <FolderPlus className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold">Buat Project Baru</h2>
                <p className="text-xs text-zinc-400">
                  Isi judul & lokasi folder bahan sebelum masuk ke editor
                </p>
              </div>
            </div>

            {error && (
              <div className="bg-red-950/60 border border-red-800 rounded-lg px-3.5 py-2.5 text-xs text-red-200">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateAndEnter} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Judul Project / Acara
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Festival STEM Sleman 2026"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Lokasi Folder Sumber (Root Path)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Contoh: D:/reel/bahan"
                    value={folderLocation}
                    onChange={(e) => setFolderLocation(e.target.value)}
                    className="flex-1 bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 py-2.5 text-xs font-mono text-blue-300 focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={handleApplyLocationOnly}
                    className="px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium border border-zinc-700 shrink-0"
                    title="Scan folder di lokasi ini"
                  >
                    Scan
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500 mt-1.5">
                  Bisa pakai folder lokal seperti <code>D:/reel/bahan</code> atau{" "}
                  <code>public/video</code>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Nama Subfolder Project
                </label>
                <input
                  type="text"
                  required
                  placeholder="festival-stem-sleman-2026"
                  value={subFolder}
                  onChange={(e) => {
                    setSubFolderEdited(true);
                    setSubFolder(e.target.value);
                  }}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-xl px-3.5 py-2.5 text-xs font-mono focus:outline-none focus:border-blue-500"
                />
                <p className="text-[11px] text-zinc-500 mt-1">
                  Path lengkap:{" "}
                  <code className="text-zinc-300">
                    {folderLocation || "..."}/{toSlug(subFolder || title) || "..."}
                  </code>
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1.5">
                  Upload Video / Musik / Logo Langsung (Opsional)
                </label>
                <label className="flex flex-col items-center justify-center gap-1.5 border border-dashed border-zinc-700 hover:border-blue-500 bg-zinc-950/60 rounded-xl p-4 cursor-pointer transition text-center">
                  <Upload className="w-5 h-5 text-blue-400" />
                  <span className="text-xs font-medium text-zinc-200">
                    Klik untuk pilih file video (`.mp4`, `.mov`), musik (`.mp3`), atau logo
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    Bisa pilih banyak file sekaligus
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="video/*,audio/*,image/*"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length > 0) {
                        setSelectedFiles((prev) => [...prev, ...files]);
                      }
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                </label>
                {selectedFiles.length > 0 && (
                  <div className="mt-2 space-y-1 max-h-28 overflow-y-auto">
                    {selectedFiles.map((f, idx) => (
                      <div
                        key={`${f.name}-${idx}`}
                        className="flex items-center justify-between bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1 text-[11px]"
                      >
                        <span className="truncate text-zinc-300">{f.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedFiles((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-zinc-500 hover:text-red-400 ml-2"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition disabled:opacity-50"
              >
                {creating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {createStatus || "Menyiapkan Project..."}
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    {selectedFiles.length > 0
                      ? `Buat, Upload (${selectedFiles.length} File) & Masuk Editor`
                      : "Buat & Masuk ke Editor"}
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </section>

        {/* Right: Existing Projects List */}
        <section className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <h2 className="text-sm font-bold">Project yang Tersedia</h2>
              <p className="text-xs text-zinc-400">
                Folder di <code className="text-blue-400">{mediaRoot || "..."}</code>
              </p>
            </div>
            <div className="relative w-60">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari project..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-8 pr-3 py-2 text-xs focus:outline-none focus:border-zinc-600"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-16 flex items-center justify-center text-zinc-400 text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Memindai folder...
            </div>
          ) : filtered.length === 0 ? (
            <div className="border border-dashed border-zinc-800 rounded-2xl p-10 text-center text-xs text-zinc-500">
              Belum ada folder project di lokasi ini. Buat project baru di form sebelah kiri.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filtered.map((p) => (
                <div
                  key={p.projectId}
                  className="bg-zinc-900/60 border border-zinc-800 hover:border-zinc-700 rounded-2xl p-4 flex flex-col justify-between gap-4 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-zinc-800 flex items-center justify-center shrink-0">
                        <Folder className="w-4 h-4 text-blue-400" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold truncate">{p.projectId}</h3>
                        <p className="text-[11px] text-zinc-400">
                          {p.videoCount} video · {p.audios.length} audio ·{" "}
                          {p.images.length} logo
                        </p>
                        {p.updatedAt && (
                          <p className="text-[10px] text-zinc-500 mt-0.5">
                            {new Date(p.updatedAt).toLocaleString("id-ID", {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteProject(p.projectId)}
                      className="p-1.5 rounded-lg hover:bg-red-950 text-zinc-500 hover:text-red-400 transition"
                      title="Hapus project"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/70">
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                        p.hasSavedConfig
                          ? "bg-emerald-950/70 text-emerald-400 border border-emerald-800/50"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {p.hasSavedConfig ? "Config Tersimpan" : "Siap Diedit"}
                    </span>
                    <button
                      onClick={() =>
                        router.push(`/editor/${encodeURIComponent(p.projectId)}`)
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-blue-600 text-xs font-semibold text-zinc-100 transition"
                    >
                      Buka Editor
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

