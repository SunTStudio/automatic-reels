import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { scanProjectFolder } from "@/lib/scanner";
import { createDefaultConfig } from "@/lib/defaultConfig";
import { getMediaRoot } from "@/lib/mediaRoot";
import { ReelProjectConfig } from "@/types/reel";

function sanitizeFolderName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const scanned = scanProjectFolder(projectId);
    if (!scanned) {
      return NextResponse.json({ error: "Project folder not found" }, { status: 404 });
    }

    const configPath = path.join(getMediaRoot(), projectId, "reel-config.json");

    let config: ReelProjectConfig;
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, "utf-8");
      config = JSON.parse(raw) as ReelProjectConfig;
    } else {
      config = createDefaultConfig(scanned);
    }

    return NextResponse.json({ scanned, config });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load project" },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const projectDir = path.join(getMediaRoot(), projectId);
    if (!fs.existsSync(projectDir)) {
      return NextResponse.json({ error: "Project folder not found" }, { status: 404 });
    }

    const body = (await req.json()) as ReelProjectConfig;
    const configPath = path.join(projectDir, "reel-config.json");
    fs.writeFileSync(configPath, JSON.stringify(body, null, 2), "utf-8");

    return NextResponse.json({
      ok: true,
      configPath,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save config" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const body = (await req.json()) as { newProjectId?: string };
    const nextId = sanitizeFolderName(body.newProjectId || "");
    if (!nextId) {
      return NextResponse.json({ error: "Nama folder baru tidak valid." }, { status: 400 });
    }

    const videoRoot = getMediaRoot();
    const oldDir = path.join(videoRoot, projectId);
    const newDir = path.join(videoRoot, nextId);

    if (!fs.existsSync(oldDir)) {
      return NextResponse.json({ error: "Folder asal tidak ditemukan." }, { status: 404 });
    }
    if (oldDir !== newDir && fs.existsSync(newDir)) {
      return NextResponse.json(
        { error: `Folder "${nextId}" sudah ada.` },
        { status: 409 }
      );
    }

    fs.renameSync(oldDir, newDir);

    const configPath = path.join(newDir, "reel-config.json");
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, "utf-8");
      const cfg = JSON.parse(raw) as ReelProjectConfig;
      const oldPrefix = `/api/media/${encodeURIComponent(projectId)}/`;
      const newPrefix = `/api/media/${encodeURIComponent(nextId)}/`;
      cfg.projectId = nextId;
      if (cfg.audio?.src?.startsWith(oldPrefix)) {
        cfg.audio.src = newPrefix + cfg.audio.src.slice(oldPrefix.length);
      }
      if (cfg.watermark?.logoSrc?.startsWith(oldPrefix)) {
        cfg.watermark.logoSrc = newPrefix + cfg.watermark.logoSrc.slice(oldPrefix.length);
      }
      if (cfg.intro?.videoSrc?.startsWith(oldPrefix)) {
        cfg.intro.videoSrc = newPrefix + cfg.intro.videoSrc.slice(oldPrefix.length);
      }
      if (cfg.outro?.videoSrc?.startsWith(oldPrefix)) {
        cfg.outro.videoSrc = newPrefix + cfg.outro.videoSrc.slice(oldPrefix.length);
      }
      if (Array.isArray(cfg.intro?.topLogos)) {
        cfg.intro.topLogos = cfg.intro.topLogos.map((u) =>
          u.startsWith(oldPrefix) ? newPrefix + u.slice(oldPrefix.length) : u
        );
      }
      cfg.clips = cfg.clips.map((c) => ({
        ...c,
        src: c.src.startsWith(oldPrefix) ? newPrefix + c.src.slice(oldPrefix.length) : c.src,
      }));
      fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2), "utf-8");
    }

    return NextResponse.json({ ok: true, projectId: nextId });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal mengganti nama folder" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const targetDir = path.join(getMediaRoot(), projectId);
    if (!fs.existsSync(targetDir)) {
      return NextResponse.json({ error: "Folder tidak ditemukan." }, { status: 404 });
    }

    fs.rmSync(targetDir, { recursive: true, force: true });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menghapus folder" },
      { status: 500 }
    );
  }
}
