import { NextRequest, NextResponse } from "next/server";
import path from "path";
import { scanProjectFolder } from "@/lib/scanner";
import { getMediaRoot } from "@/lib/mediaRoot";
import { ensureH264Compatible } from "@/lib/videoTranscode";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const scanned = scanProjectFolder(projectId);
    if (!scanned) {
      return NextResponse.json(
        { error: "Folder proyek tidak ditemukan." },
        { status: 404 }
      );
    }

    const projectDir = path.join(getMediaRoot(), projectId);
    const convertedFiles: string[] = [];

    for (const v of scanned.videos) {
      const fullPath = path.join(projectDir, v.fileName);
      const res = await ensureH264Compatible(fullPath);
      if (res.converted) {
        convertedFiles.push(path.basename(res.finalPath));
      }
    }

    const updatedScan = scanProjectFolder(projectId);
    return NextResponse.json({
      ok: true,
      convertedCount: convertedFiles.length,
      convertedFiles,
      scanned: updatedScan,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Gagal konversi video HEVC",
      },
      { status: 500 }
    );
  }
}

