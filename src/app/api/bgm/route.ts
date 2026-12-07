import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".aac", ".ogg"]);

function getBgmDir(): string {
  const dir = path.join(process.cwd(), "public", "bgm");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function listBgmFiles() {
  const dir = getBgmDir();
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && AUDIO_EXTS.has(path.extname(e.name).toLowerCase()))
    .map((e) => ({
      fileName: e.name,
      src: `/bgm/${encodeURIComponent(e.name)}`,
    }))
    .sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }));
}

export async function GET() {
  try {
    return NextResponse.json({ audios: listBgmFiles() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal memuat library BGM" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const dir = getBgmDir();
    const formData = await req.formData();
    const files = formData.getAll("files") as File[];
    if (!files || files.length === 0) {
      return NextResponse.json({ error: "Tidak ada file audio yang dipilih." }, { status: 400 });
    }

    const uploaded: string[] = [];
    for (const file of files) {
      const safeName = path.basename(file.name).replace(/[<>:"/\\|?*]+/g, "_");
      const ext = path.extname(safeName).toLowerCase();
      if (!AUDIO_EXTS.has(ext)) continue;

      const arrayBuffer = await file.arrayBuffer();
      fs.writeFileSync(path.join(dir, safeName), Buffer.from(arrayBuffer));
      uploaded.push(safeName);
    }

    return NextResponse.json(
      { ok: true, uploaded, audios: listBgmFiles() },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal upload BGM" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = (await req.json()) as { fileName?: string };
    const safeName = path.basename(body.fileName || "");
    if (!safeName) {
      return NextResponse.json({ error: "Nama file tidak valid." }, { status: 400 });
    }
    const targetPath = path.join(getBgmDir(), safeName);
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    return NextResponse.json({ ok: true, audios: listBgmFiles() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menghapus BGM" },
      { status: 500 }
    );
  }
}

