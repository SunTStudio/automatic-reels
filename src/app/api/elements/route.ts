import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);

export async function GET() {
  try {
    const dir = path.join(process.cwd(), "public", "Element Design");
    if (!fs.existsSync(dir)) {
      return NextResponse.json({ elements: [] });
    }

    const elements = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isFile() && IMAGE_EXTS.has(path.extname(e.name).toLowerCase()))
      .map((e) => ({
        fileName: e.name,
        src: `/Element%20Design/${encodeURIComponent(e.name)}`,
      }))
      .sort((a, b) => a.fileName.localeCompare(b.fileName, undefined, { numeric: true }));

    return NextResponse.json({ elements });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal memuat Element Design" },
      { status: 500 }
    );
  }
}

