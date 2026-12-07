import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { ReelIntro, ReelOutro } from "@/types/reel";
import { ensureH264Compatible } from "@/lib/videoTranscode";

const VIDEO_EXTS = new Set([".mp4", ".mov", ".webm", ".mkv", ".m4v"]);

export interface IntroPreset {
  id: string;
  name: string;
  data: ReelIntro;
}

export interface OutroPreset {
  id: string;
  name: string;
  data: ReelOutro;
}

interface PresetsStore {
  intro: IntroPreset[];
  outro: OutroPreset[];
}

function getTemplatesDir(): string {
  const dir = path.join(process.cwd(), "public", "templates");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getTemplateVideosDir(): string {
  const dir = path.join(getTemplatesDir(), "videos");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getPresetsFile(): string {
  return path.join(getTemplatesDir(), "presets.json");
}

function readPresets(): PresetsStore {
  const file = getPresetsFile();
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, "utf-8")) as Partial<PresetsStore>;
      return {
        intro: Array.isArray(parsed.intro) ? parsed.intro : [],
        outro: Array.isArray(parsed.outro) ? parsed.outro : [],
      };
    }
  } catch {
    // ignore
  }
  return { intro: [], outro: [] };
}

function writePresets(store: PresetsStore): void {
  fs.writeFileSync(getPresetsFile(), JSON.stringify(store, null, 2), "utf-8");
}

function listTemplateVideos() {
  const dir = getTemplateVideosDir();
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && VIDEO_EXTS.has(path.extname(e.name).toLowerCase()))
    .map((e) => ({
      fileName: e.name,
      src: `/templates/videos/${encodeURIComponent(e.name)}`,
    }))
    .sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }));
}

export async function GET() {
  try {
    return NextResponse.json({
      videos: listTemplateVideos(),
      presets: readPresets(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal memuat library template" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const dir = getTemplateVideosDir();
      const formData = await req.formData();
      const files = formData.getAll("files") as File[];
      if (!files || files.length === 0) {
        return NextResponse.json({ error: "Tidak ada file video." }, { status: 400 });
      }

      const uploaded: string[] = [];
      for (const file of files) {
        const safeName = path.basename(file.name).replace(/[<>:"/\\|?*]+/g, "_");
        const targetPath = path.join(dir, safeName);
        const buf = Buffer.from(await file.arrayBuffer());
        fs.writeFileSync(targetPath, buf);

        let finalName = safeName;
        try {
          const res = await ensureH264Compatible(targetPath);
          finalName = path.basename(res.finalPath);
        } catch {
          // keep original if transcode fails
        }
        uploaded.push(finalName);
      }

      return NextResponse.json(
        { ok: true, uploaded, videos: listTemplateVideos(), presets: readPresets() },
        { status: 201 }
      );
    }

    const body = (await req.json()) as {
      kind: "intro" | "outro";
      name: string;
      data: ReelIntro | ReelOutro;
    };

    if (!body.name?.trim() || (body.kind !== "intro" && body.kind !== "outro")) {
      return NextResponse.json({ error: "Data preset tidak valid." }, { status: 400 });
    }

    const store = readPresets();
    const id = `${body.kind}-${Date.now()}`;
    if (body.kind === "intro") {
      store.intro.push({ id, name: body.name.trim(), data: body.data as ReelIntro });
    } else {
      store.outro.push({ id, name: body.name.trim(), data: body.data as ReelOutro });
    }
    writePresets(store);

    return NextResponse.json(
      { ok: true, id, videos: listTemplateVideos(), presets: store },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menyimpan ke library" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      kind: "video" | "intro" | "outro";
      idOrFileName: string;
    };

    if (body.kind === "video") {
      const safeName = path.basename(body.idOrFileName || "");
      const target = path.join(getTemplateVideosDir(), safeName);
      if (fs.existsSync(target)) fs.unlinkSync(target);
    } else if (body.kind === "intro" || body.kind === "outro") {
      const store = readPresets();
      if (body.kind === "intro") {
        store.intro = store.intro.filter((p) => p.id !== body.idOrFileName);
      } else {
        store.outro = store.outro.filter((p) => p.id !== body.idOrFileName);
      }
      writePresets(store);
    }

    return NextResponse.json({
      ok: true,
      videos: listTemplateVideos(),
      presets: readPresets(),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menghapus dari library" },
      { status: 500 }
    );
  }
}

