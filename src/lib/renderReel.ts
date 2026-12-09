import path from "path";
import fs from "fs";
import { ReelProjectConfig } from "@/types/reel";
import { calculateTotalFrames } from "@/lib/defaultConfig";
import { getMediaRoot } from "@/lib/mediaRoot";

export function findSystemBrowserExecutable(): string | undefined {
  if (
    process.env.REMOTION_BROWSER_EXECUTABLE &&
    fs.existsSync(process.env.REMOTION_BROWSER_EXECUTABLE)
  ) {
    return process.env.REMOTION_BROWSER_EXECUTABLE;
  }
  const candidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

export function resolveMediaUrls(
  config: ReelProjectConfig,
  origin: string,
  useBundleMount = false
): ReelProjectConfig {
  const fixUrl = (url: string) => {
    if (!url || !url.startsWith("/api/media/")) return url;
    if (useBundleMount) {
      return url.replace(/^\/api\/media\//, "/_media/");
    }
    return `${origin}${url}`;
  };

  return {
    ...config,
    audio: {
      ...config.audio,
      src: fixUrl(config.audio.src),
    },
    watermark: {
      ...config.watermark,
      logoSrc: fixUrl(config.watermark.logoSrc),
    },
    intro: {
      ...config.intro,
      videoSrc: config.intro.videoSrc ? fixUrl(config.intro.videoSrc) : "",
      bgClipSrc: config.intro.bgClipSrc ? fixUrl(config.intro.bgClipSrc) : "",
      bgImageSrc: config.intro.bgImageSrc ? fixUrl(config.intro.bgImageSrc) : "",
      centerLogoSrc: config.intro.centerLogoSrc
        ? fixUrl(config.intro.centerLogoSrc)
        : "",
      topLogos: (config.intro.topLogos || []).map(fixUrl),
    },
    outro: {
      ...config.outro,
      videoSrc: config.outro.videoSrc ? fixUrl(config.outro.videoSrc) : "",
    },
    clips: config.clips.map((c) => ({
      ...c,
      src: fixUrl(c.src),
    })),
    voSegments: (config.voSegments || []).map((v) => ({
      ...v,
      audioSrc: fixUrl(v.audioSrc),
    })),
  };
}

export interface RenderReelCallbacks {
  onProgress?: (info: {
    status: string;
    progress: number;
    message: string;
  }) => void;
}

export interface RenderReelResult {
  url: string;
  fileName: string;
  savedLocalPath: string;
}

export async function renderReelToMp4(
  rawConfig: ReelProjectConfig,
  origin: string,
  callbacks?: RenderReelCallbacks
): Promise<RenderReelResult> {
  const notify = callbacks?.onProgress;

  notify?.({
    status: "bundling",
    progress: 5,
    message: "Menyiapkan bundler Remotion...",
  });

  const { bundle } = await import("@remotion/bundler");
  const { renderMedia, selectComposition } = await import("@remotion/renderer");

  const entryPoint = path.join(process.cwd(), "src", "remotion", "index.ts");
  const bundleLocation = await bundle({
    entryPoint,
    publicDir: path.join(process.cwd(), "public"),
    onProgress: (bundlePct) => {
      const mapped = 5 + Math.round((bundlePct / 100) * 13);
      notify?.({
        status: "bundling",
        progress: mapped,
        message: `Menyiapkan komposisi (${bundlePct}%)...`,
      });
    },
    webpackOverride: (currentConfiguration) => ({
      ...currentConfiguration,
      resolve: {
        ...currentConfiguration.resolve,
        alias: {
          ...(currentConfiguration.resolve?.alias ?? {}),
          "@": path.join(process.cwd(), "src"),
        },
      },
    }),
  });

  let useBundleMount = false;
  try {
    const mediaMountPath = path.join(bundleLocation, "_media");
    if (!fs.existsSync(mediaMountPath)) {
      fs.symlinkSync(getMediaRoot(), mediaMountPath, "junction");
    }
    useBundleMount = true;
  } catch (err) {
    console.warn("Junction mount fallback to HTTP:", err);
  }

  // Ensure public/bgm, public/Element Design, and public/templates are always accessible in bundleLocation
  for (const subFolder of ["bgm", "Element Design", "templates"]) {
    try {
      const srcDir = path.join(process.cwd(), "public", subFolder);
      const dstDir = path.join(bundleLocation, subFolder);
      if (fs.existsSync(srcDir) && !fs.existsSync(dstDir)) {
        fs.symlinkSync(srcDir, dstDir, "junction");
      }
    } catch {
      // ignore if already exists
    }
  }

  const config = resolveMediaUrls(rawConfig, origin, useBundleMount);

  notify?.({
    status: "preparing",
    progress: 20,
    message: "Memuat metadata video & audio...",
  });

  const browserExecutable = findSystemBrowserExecutable();
  const totalFrames = calculateTotalFrames(config);
  const composition = await selectComposition({
    serveUrl: bundleLocation,
    id: "ReelComposition",
    inputProps: { config },
    timeoutInMilliseconds: 120000,
    ...(browserExecutable ? { browserExecutable } : {}),
  });

  composition.durationInFrames = totalFrames;
  composition.fps = config.fps || 30;
  composition.width = config.width || 1080;
  composition.height = config.height || 1920;

  const rendersDir = path.join(process.cwd(), "public", "renders");
  if (!fs.existsSync(rendersDir)) {
    fs.mkdirSync(rendersDir, { recursive: true });
  }

  const outFileName = `${config.projectId}-reel-${Date.now()}.mp4`;
  const outputLocation = path.join(rendersDir, outFileName);

  let lastSentPct = 20;
  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: "h264",
    outputLocation,
    inputProps: { config },
    concurrency: 1,
    offthreadVideoCacheSizeInBytes: 512 * 1024 * 1024,
    timeoutInMilliseconds: 180000,
    ...(browserExecutable ? { browserExecutable } : {}),
    onProgress: ({ progress, renderedFrames, encodedFrames }) => {
      const pct = Math.min(99, 20 + Math.round(progress * 79));
      if (pct > lastSentPct) {
        lastSentPct = pct;
        notify?.({
          status: "rendering",
          progress: pct,
          message: `Merender frame ${renderedFrames}/${totalFrames} (encode ${encodedFrames})...`,
        });
      }
    },
  });

  const projectRenderDir = path.join(
    getMediaRoot(),
    config.projectId,
    "render"
  );
  if (!fs.existsSync(projectRenderDir)) {
    fs.mkdirSync(projectRenderDir, { recursive: true });
  }
  const projectRenderPath = path.join(projectRenderDir, outFileName);
  fs.copyFileSync(outputLocation, projectRenderPath);

  return {
    url: `/renders/${outFileName}`,
    fileName: outFileName,
    savedLocalPath: projectRenderPath,
  };
}

