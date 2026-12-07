import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { ScannedProject } from "@/types/reel";
import { scanProjectFolder } from "@/lib/scanner";
import { getMediaRoot } from "@/lib/mediaRoot";

function sanitizeFolderName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function GET(req: NextRequest) {
  try {
    const q = (req.nextUrl.searchParams.get("q") || "").trim().toLowerCase();
    const videoRoot = getMediaRoot();
    if (!fs.existsSync(videoRoot)) {
      fs.mkdirSync(videoRoot, { recursive: true });
    }

    const dirs = fs
      .readdirSync(videoRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .filter((name) => !q || name.toLowerCase().includes(q));

    const projects: ScannedProject[] = [];
    for (const dirName of dirs) {
      const scanned = scanProjectFolder(dirName);
      if (scanned) projects.push(scanned);
    }

    projects.sort((a, b) =>
      (b.updatedAt || "").localeCompare(a.updatedAt || "")
    );

    return NextResponse.json({ projects, mediaRoot: videoRoot });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to scan projects" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { projectId?: string };
    const folderName = sanitizeFolderName(body.projectId || "");
    if (!folderName) {
      return NextResponse.json(
        { error: "Nama folder tidak valid. Gunakan huruf, angka, atau strip (-)." },
        { status: 400 }
      );
    }

    const videoRoot = getMediaRoot();
    if (!fs.existsSync(videoRoot)) {
      fs.mkdirSync(videoRoot, { recursive: true });
    }

    const targetDir = path.join(videoRoot, folderName);
    if (fs.existsSync(targetDir)) {
      return NextResponse.json(
        { error: `Folder "${folderName}" sudah ada.` },
        { status: 409 }
      );
    }

    fs.mkdirSync(targetDir, { recursive: true });
    const scanned = scanProjectFolder(folderName);
    return NextResponse.json({ ok: true, project: scanned }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal membuat folder" },
      { status: 500 }
    );
  }
}
