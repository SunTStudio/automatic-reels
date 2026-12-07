import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { scanProjectFolder } from "@/lib/scanner";
import { getMediaRoot } from "@/lib/mediaRoot";
import { ensureH264Compatible } from "@/lib/videoTranscode";

const VIDEO_EXTS = new Set([".mp4", ".mov", ".webm", ".mkv", ".m4v"]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const projectDir = path.join(getMediaRoot(), projectId);
    if (!fs.existsSync(projectDir)) {
      return NextResponse.json({ error: "Folder proyek tidak ditemukan." }, { status: 404 });
    }

    const formData = await req.formData();
    const files = formData.getAll("files") as File[];
    const note = (formData.get("note") as string | null)?.trim();

    if ((!files || files.length === 0) && !note) {
      return NextResponse.json({ error: "Tidak ada file yang diupload." }, { status: 400 });
    }

    if (note) {
      const catatanPath = path.join(projectDir, "catatan.txt");
      fs.appendFileSync(catatanPath, `${note}\n`, "utf-8");
    }

    const uploaded: string[] = [];
    const converted: string[] = [];
    for (const file of files) {
      const safeName = path.basename(file.name).replace(/[<>:"/\\|?*]+/g, "_");
      const targetFilePath = path.join(projectDir, safeName);
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      fs.writeFileSync(targetFilePath, buffer);

      const ext = path.extname(safeName).toLowerCase();
      let finalName = safeName;
      if (VIDEO_EXTS.has(ext)) {
        try {
          const res = await ensureH264Compatible(targetFilePath);
          finalName = path.basename(res.finalPath);
          if (res.converted) converted.push(finalName);
        } catch (err) {
          console.error("Transcode warning:", err);
        }
      }
      uploaded.push(finalName);
    }

    const scanned = scanProjectFolder(projectId);
    return NextResponse.json({ ok: true, uploaded, converted, scanned }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal upload file" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const body = (await req.json()) as { fileName?: string };
    const safeName = path.basename(body.fileName || "");
    if (!safeName) {
      return NextResponse.json({ error: "Nama file tidak valid." }, { status: 400 });
    }

    const targetPath = path.join(getMediaRoot(), projectId, safeName);
    if (!fs.existsSync(targetPath)) {
      return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
    }

    fs.unlinkSync(targetPath);
    const scanned = scanProjectFolder(projectId);
    return NextResponse.json({ ok: true, scanned });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menghapus file" },
      { status: 500 }
    );
  }
}

