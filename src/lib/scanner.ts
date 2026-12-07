import fs from "fs";
import path from "path";
import { ScannedProject } from "@/types/reel";
import { getMediaRoot } from "@/lib/mediaRoot";

const VIDEO_EXTS = new Set([".mp4", ".mov", ".webm", ".mkv", ".m4v"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg"]);
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);

export function scanProjectFolder(projectId: string): ScannedProject | null {
  const baseDir = path.join(getMediaRoot(), projectId);
  if (!fs.existsSync(baseDir) || !fs.statSync(baseDir).isDirectory()) {
    return null;
  }

  const entries = fs.readdirSync(baseDir, { withFileTypes: true });
  const videos: ScannedProject["videos"] = [];
  const audios: ScannedProject["audios"] = [];
  const images: ScannedProject["images"] = [];
  let hasSavedConfig = false;

  for (const entry of entries) {
    if (entry.isDirectory()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    const fullPath = path.join(baseDir, entry.name);
    const encodedName = encodeURIComponent(entry.name);
    const mediaSrc = `/api/media/${encodeURIComponent(projectId)}/${encodedName}`;

    if (entry.name === "reel-config.json") {
      hasSavedConfig = true;
      continue;
    }

    if (VIDEO_EXTS.has(ext)) {
      const stat = fs.statSync(fullPath);
      videos.push({
        fileName: entry.name,
        src: mediaSrc,
        sizeBytes: stat.size,
      });
    } else if (AUDIO_EXTS.has(ext)) {
      audios.push({
        fileName: entry.name,
        src: mediaSrc,
      });
    } else if (IMAGE_EXTS.has(ext)) {
      images.push({
        fileName: entry.name,
        src: mediaSrc,
      });
    }
  }

  videos.sort((a, b) =>
    a.fileName.localeCompare(b.fileName, undefined, { numeric: true })
  );

  const dirStat = fs.statSync(baseDir);

  return {
    projectId,
    videoCount: videos.length,
    videos,
    audios,
    images,
    hasSavedConfig,
    updatedAt: dirStat.mtime.toISOString(),
  };
}
