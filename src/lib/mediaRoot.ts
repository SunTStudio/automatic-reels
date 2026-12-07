import fs from "fs";
import path from "path";

const SETTINGS_FILE = path.join(process.cwd(), "reel-studio-settings.json");

export type AiProvider = "gemini" | "openrouter" | "groq" | "helipod";

export interface StudioSettings {
  mediaRoot: string;
  geminiApiKey?: string;
  aiProvider?: AiProvider;
  aiApiKey?: string;
}

function readSettingsFile(): Partial<StudioSettings> {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const raw = fs.readFileSync(SETTINGS_FILE, "utf-8");
      return JSON.parse(raw) as Partial<StudioSettings>;
    }
  } catch {
    // ignore
  }
  return {};
}

export function getDefaultMediaRoot(): string {
  return process.env.REEL_ASSETS_DIR
    ? path.resolve(process.env.REEL_ASSETS_DIR)
    : path.join(process.cwd(), "public", "video");
}

export function getMediaRoot(): string {
  const parsed = readSettingsFile();
  if (parsed.mediaRoot && parsed.mediaRoot.trim()) {
    return path.resolve(parsed.mediaRoot.trim());
  }
  return getDefaultMediaRoot();
}

const VIDEO_EXTS = new Set([".mp4", ".mov", ".webm", ".mkv", ".m4v"]);

export function setMediaRoot(newPath: string): {
  mediaRoot: string;
  detectedProjectId?: string;
} {
  const resolved = path.resolve(newPath.trim());
  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  const stat = fs.statSync(resolved);
  if (!stat.isDirectory()) {
    throw new Error("Path yang dimasukkan bukan folder.");
  }

  // If user pasted a folder that directly contains video files (e.g. D:\reel\bahan\festival-stem)
  // and has no subdirectories, treat its parent as mediaRoot and its name as detectedProjectId.
  const entries = fs.readdirSync(resolved, { withFileTypes: true });
  const hasSubdirs = entries.some((e) => e.isDirectory());
  const hasVideosDirectly = entries.some(
    (e) => e.isFile() && VIDEO_EXTS.has(path.extname(e.name).toLowerCase())
  );

  let finalRoot = resolved;
  let detectedProjectId: string | undefined;

  if (!hasSubdirs && hasVideosDirectly) {
    const parentDir = path.dirname(resolved);
    if (parentDir && parentDir !== resolved) {
      finalRoot = parentDir;
      detectedProjectId = path.basename(resolved);
    }
  }

  const current = readSettingsFile();
  fs.writeFileSync(
    SETTINGS_FILE,
    JSON.stringify({ ...current, mediaRoot: finalRoot }, null, 2),
    "utf-8"
  );
  return { mediaRoot: finalRoot, detectedProjectId };
}

export function getAiConfig(): { provider: AiProvider; apiKey: string } {
  const parsed = readSettingsFile();
  const provider: AiProvider = parsed.aiProvider || "openrouter";
  const apiKey = (
    parsed.aiApiKey ||
    parsed.geminiApiKey ||
    process.env.OPENROUTER_API_KEY ||
    process.env.GROQ_API_KEY ||
    process.env.GEMINI_API_KEY ||
    ""
  ).trim();
  return { provider, apiKey };
}

export function setAiConfig(provider?: AiProvider, apiKey?: string): void {
  const current = readSettingsFile();
  const next: Partial<StudioSettings> = {
    ...current,
    mediaRoot: current.mediaRoot || getDefaultMediaRoot(),
  };
  if (provider) next.aiProvider = provider;
  if (apiKey !== undefined) {
    next.aiApiKey = apiKey.trim() || undefined;
  }
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), "utf-8");
}
