import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { scanProjectFolder } from "@/lib/scanner";
import { createDefaultConfig } from "@/lib/defaultConfig";
import { autoArrangeLocal } from "@/lib/autoArrange";
import { AiProvider, getMediaRoot } from "@/lib/mediaRoot";
import { stabilizeVideo2Pass } from "@/lib/videoTranscode";
import { extractServerVideoFrames } from "@/lib/serverVideoMeta";
import { renderReelToMp4 } from "@/lib/renderReel";
import { resolveProfileForN8n } from "@/lib/profiles";
import { generateVoSegmentsFromCaption } from "@/lib/ttsVo";
import { ReelProjectConfig } from "@/types/reel";

interface N8nGenerateBody {
  projectId: string;
  title?: string;
  profileId?: string;
  mode?: "local" | "ai";
  provider?: AiProvider;
  model?: string;
  notes?: string;
  bgm?: string; // filename in folder or public/bgm/
  introPresetId?: string;
  outroPresetId?: string;
  stabilize?: boolean;
  webhookUrl?: string;
  meta?: Record<string, unknown>;
}

async function runFullGenerationPipeline(
  body: N8nGenerateBody,
  origin: string
) {
  const { projectId } = body;
  const scanned = scanProjectFolder(projectId);
  if (!scanned) {
    throw new Error(`Folder proyek "${projectId}" tidak ditemukan.`);
  }
  if (scanned.videos.length === 0) {
    throw new Error(`Belum ada file video di folder "${projectId}".`);
  }

  const projectDir = path.join(getMediaRoot(), projectId);

  // 1. Optional stabilization (via body.stabilize or keyword in Telegram caption)
  const wantsStabilize =
    Boolean(body.stabilize) ||
    /\b(?:stabil|stabilize|stabilizer|stabilkan)\b/i.test(
      `${body.title || ""}\n${body.notes || ""}`
    );
  if (wantsStabilize) {
    for (const v of scanned.videos) {
      await stabilizeVideo2Pass(path.join(projectDir, v.fileName));
    }
  }

  const latestScan = scanProjectFolder(projectId) || scanned;

  // 2. Load or create base config, then apply Profile (explicit or Default)
  const configPath = path.join(projectDir, "reel-config.json");
  let config: ReelProjectConfig = fs.existsSync(configPath)
    ? (JSON.parse(fs.readFileSync(configPath, "utf-8")) as ReelProjectConfig)
    : createDefaultConfig(latestScan);

  let folderNotes = "";
  const catatanPath = path.join(projectDir, "catatan.txt");
  if (fs.existsSync(catatanPath)) {
    folderNotes = fs.readFileSync(catatanPath, "utf-8");
  }
  const combinedHintText = `${body.title || ""}\n${body.notes || ""}\n${folderNotes}`;

  const profileMatch = combinedHintText.match(
    /(?:profile:\s*|#|tema[\s_-]*)([a-zA-Z0-9-_]+)/i
  );
  let requestedProfile = body.profileId || profileMatch?.[1];
  if (/\b(?:tema[\s_-]*3|vlog[\s_-]*overlay|intro[\s_-]*vlog|vlog)\b/i.test(combinedHintText)) {
    requestedProfile = "tema-3";
  } else if (/\b(?:tema[\s_-]*2|edukasi|tutorial)\b/i.test(combinedHintText)) {
    requestedProfile = "tema-2";
  } else if (
    requestedProfile === "1" ||
    requestedProfile?.toLowerCase() === "acara" ||
    requestedProfile?.toLowerCase() === "event"
  ) {
    requestedProfile = "tema-1";
  } else if (requestedProfile === "2") {
    requestedProfile = "tema-2";
  } else if (requestedProfile === "3") {
    requestedProfile = "tema-3";
  }
  const activeProfile = resolveProfileForN8n(requestedProfile);

  if (activeProfile) {
    config.theme = { ...activeProfile.theme };
    config.intro = { ...activeProfile.intro };
    config.outro = { ...activeProfile.outro };
    config.watermark = { ...activeProfile.watermark };
    config.audio = { ...activeProfile.audio };
  }

  const isThemeKeywordOnly = (val?: string) =>
    /^(?:tema[\s_-]*[123]|acara|event|edukasi|tutorial|vlog|vlog[\s_-]*overlay|intro[\s_-]*vlog)$/i.test(
      (val || "").trim()
    );

  if (body.title?.trim() && !isThemeKeywordOnly(body.title)) {
    config.intro.title = body.title.trim();
    config.outro.brandName = body.title.trim();
  } else if (body.notes?.trim()) {
    const firstNoteLine = body.notes
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !isThemeKeywordOnly(l));
    if (firstNoteLine) {
      config.intro.title = firstNoteLine;
    }
  }

  // 2b. Auto-detect logo images in project/Drive folder -> topLogos (kanan atas) & centerLogoSrc
  if (latestScan.images.length > 0) {
    const detectedTop: string[] = [];
    for (const img of latestScan.images) {
      if (/(?:^tengah|^center|^gear|^utama|logo[\s_-]*intro)/i.test(img.fileName)) {
        config.intro.centerLogoSrc = img.src;
      } else {
        detectedTop.push(img.src);
      }
    }
    if (detectedTop.length > 0) {
      const isCenterLogo = (u: string) =>
        /(?:^|\/)(?:tengah|center|gear|utama|logo[\s_%20_-]*intro)/i.test(u);
      const existingTop = (config.intro.topLogos || []).filter(
        (u) => !isCenterLogo(u)
      );
      config.intro.topLogos = Array.from(new Set([...existingTop, ...detectedTop]));
    }
  }

  // 3. Optional Intro / Outro presets from Library
  const presetsFile = path.join(process.cwd(), "public", "templates", "presets.json");
  if (fs.existsSync(presetsFile) && (body.introPresetId || body.outroPresetId)) {
    try {
      const store = JSON.parse(fs.readFileSync(presetsFile, "utf-8")) as {
        intro?: { id: string; data: ReelProjectConfig["intro"] }[];
        outro?: { id: string; data: ReelProjectConfig["outro"] }[];
      };
      if (body.introPresetId) {
        const found = store.intro?.find((p) => p.id === body.introPresetId);
        if (found) config.intro = { ...found.data, ...(body.title ? { title: body.title.trim() } : {}) };
      }
      if (body.outroPresetId) {
        const found = store.outro?.find((p) => p.id === body.outroPresetId);
        if (found) config.outro = { ...found.data };
      }
    } catch {
      // ignore preset parse error
    }
  }

  // 4. Auto-BGM Priority:
  //    (1) Audio file inside project/Drive folder > (2) explicit body.bgm > (3) Profile BGM > (4) first file in public/bgm/
  if (latestScan.audios.length > 0) {
    config.audio.src = latestScan.audios[0].src;
  } else if (body.bgm?.trim()) {
    const reqBgm = body.bgm.trim();
    const bgmPath = path.join(process.cwd(), "public", "bgm", reqBgm);
    if (fs.existsSync(bgmPath)) {
      config.audio.src = `/bgm/${encodeURIComponent(reqBgm)}`;
    }
  } else if (!config.audio?.src) {
    const bgmDir = path.join(process.cwd(), "public", "bgm");
    if (fs.existsSync(bgmDir)) {
      const firstBgm = fs
        .readdirSync(bgmDir)
        .find((f) => /\.(mp3|wav|m4a|aac|ogg)$/i.test(f));
      if (firstBgm) {
        config.audio.src = `/bgm/${encodeURIComponent(firstBgm)}`;
      }
    }
  }

  // 5. Auto-arrange clips (Local or AI with server-side frame extraction)
  const mode = body.mode || "local";
  if (mode === "ai") {
    const videosMeta = [];
    for (const v of latestScan.videos) {
      const meta = await extractServerVideoFrames(
        path.join(projectDir, v.fileName),
        v.src,
        v.fileName
      );
      videosMeta.push(meta);
    }

    const arrangeRes = await fetch(
      `${origin}/api/projects/${encodeURIComponent(projectId)}/auto-arrange`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "ai",
          provider: body.provider,
          model: body.model,
          eventTitle: config.intro.title,
          notes: body.notes,
          videosMeta,
        }),
      }
    );
    const arrangeData = await arrangeRes.json();
    if (!arrangeRes.ok) {
      throw new Error(arrangeData.error || "Auto-arrange AI gagal");
    }
    config.clips = arrangeData.clips;
    if (
      arrangeData.introTitle &&
      (!body.title?.trim() ||
        isThemeKeywordOnly(body.title) ||
        /^Reel\s+\d+$/i.test(config.intro.title.trim()))
    ) {
      config.intro.title = arrangeData.introTitle;
    }
    if (arrangeData.introTitleSize) {
      config.theme.titleSize = arrangeData.introTitleSize;
    }
    if (arrangeData.introSubtitle) config.intro.subtitle = arrangeData.introSubtitle;
    if (arrangeData.introTagline) config.intro.tagline = arrangeData.introTagline;
    if (arrangeData.introBgSrc) {
      config.intro.bgClipSrc = arrangeData.introBgSrc;
      config.intro.bgClipStartSec = arrangeData.introBgStartSec ?? 0;
    }
  } else {
    config.clips = autoArrangeLocal(latestScan, config.intro.title);
  }

  // 5b. Generate synced Voiceover (VO) + Subtitles if caption.txt exists
  const introOffsetSec = config.intro.enabled ? config.intro.durationSec || 3 : 0;
  const voSegments = await generateVoSegmentsFromCaption(projectId, introOffsetSec);
  if (voSegments.length > 0) {
    config.voSegments = voSegments;
  }

  // 6. Save updated config
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), "utf-8");

  // 7. Render MP4
  const renderResult = await renderReelToMp4(config, origin);

  return {
    ok: true,
    projectId,
    mode,
    fileName: renderResult.fileName,
    url: renderResult.url,
    downloadUrl: `${origin}${renderResult.url}`,
    savedLocalPath: renderResult.savedLocalPath,
    meta: body.meta,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as N8nGenerateBody;
    if (!body.projectId?.trim()) {
      return NextResponse.json(
        { error: "projectId wajib diisi." },
        { status: 400 }
      );
    }

    const origin = req.nextUrl.origin;

    // Async mode: trigger render in background and POST result to n8n webhookUrl
    if (body.webhookUrl?.trim()) {
      const webhookUrl = body.webhookUrl.trim();
      void runFullGenerationPipeline(body, origin)
        .then(async (result) => {
          await fetch(webhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(result),
          });
        })
        .catch(async (err) => {
          await fetch(webhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ok: false,
              projectId: body.projectId,
              meta: body.meta,
              error: err instanceof Error ? err.message : "Generate gagal",
            }),
          }).catch(() => {});
        });

      return NextResponse.json(
        {
          ok: true,
          status: "processing",
          projectId: body.projectId,
          message: "Proses generate dimulai. Hasil akan dikirim ke webhookUrl.",
        },
        { status: 202 }
      );
    }

    // Sync mode: wait for MP4 and return single clean JSON for n8n
    const result = await runFullGenerationPipeline(body, origin);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Gagal generate video",
      },
      { status: 500 }
    );
  }
}

