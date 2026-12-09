import { execFile } from "child_process";
import fs from "fs";
import path from "path";

export function findFfmpegPath(): string | null {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }

  // Check Remotion's bundled compositor ffmpeg
  const remotionDir = path.join(process.cwd(), "node_modules", "@remotion");
  if (fs.existsSync(remotionDir)) {
    const entries = fs.readdirSync(remotionDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name.startsWith("compositor-")) {
        const exeName = process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg";
        const candidate = path.join(remotionDir, entry.name, exeName);
        if (fs.existsSync(candidate)) {
          return candidate;
        }
      }
    }
  }

  return "ffmpeg";
}

function probeCodec(ffmpegPath: string, filePath: string): Promise<string> {
  return new Promise((resolve) => {
    execFile(ffmpegPath, ["-i", filePath], { timeout: 15000 }, (_err, stdout, stderr) => {
      const output = `${stdout || ""}\n${stderr || ""}`;
      const match = output.match(/Video:\s*([a-zA-Z0-9_]+)/i);
      resolve(match ? match[1].toLowerCase() : "unknown");
    });
  });
}

function transcodeToH264(
  ffmpegPath: string,
  inputPath: string,
  outputPath: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      ffmpegPath,
      [
        "-y",
        "-i",
        inputPath,
        "-vf",
        "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
        "-c:v",
        "libx264",
        "-threads",
        "4",
        "-preset",
        "fast",
        "-crf",
        "22",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        outputPath,
      ],
      { timeout: 300000 },
      (err, _stdout, stderr) => {
        if (err) {
          reject(new Error(stderr || err.message));
        } else {
          resolve();
        }
      }
    );
  });
}

export function findFullFfmpegPath(): string | null {
  if (process.env.FFMPEG_FULL_PATH && fs.existsSync(process.env.FFMPEG_FULL_PATH)) {
    return process.env.FFMPEG_FULL_PATH;
  }

  // Check WinGet Gyan.FFmpeg install path directly so it works without restarting terminal
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const wingetPkgDir = path.join(localAppData, "Microsoft", "WinGet", "Packages");
    if (fs.existsSync(wingetPkgDir)) {
      const dirs = fs.readdirSync(wingetPkgDir, { withFileTypes: true });
      for (const d of dirs) {
        if (d.isDirectory() && d.name.startsWith("Gyan.FFmpeg")) {
          const pkgRoot = path.join(wingetPkgDir, d.name);
          const subEntries = fs.readdirSync(pkgRoot, { withFileTypes: true });
          for (const sub of subEntries) {
            if (sub.isDirectory()) {
              const candidate = path.join(pkgRoot, sub.name, "bin", "ffmpeg.exe");
              if (fs.existsSync(candidate)) return candidate;
            }
          }
        }
      }
    }
    const wingetLinks = path.join(localAppData, "Microsoft", "WinGet", "Links", "ffmpeg.exe");
    if (fs.existsSync(wingetLinks)) return wingetLinks;
  }

  return "ffmpeg";
}

function runFfmpeg(
  ffmpegPath: string,
  args: string[],
  cwd?: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(
      ffmpegPath,
      args,
      { cwd, timeout: 600000, maxBuffer: 10 * 1024 * 1024 },
      (err, _stdout, stderr) => {
        if (err) {
          reject(new Error(stderr || err.message));
        } else {
          resolve();
        }
      }
    );
  });
}

export async function stabilizeVideo2Pass(filePath: string): Promise<{
  stabilized: boolean;
  finalPath: string;
}> {
  const ffmpegPath = findFullFfmpegPath();
  if (!ffmpegPath) {
    throw new Error(
      "FFmpeg full build belum ditemukan. Pastikan Gyan.FFmpeg sudah terinstall."
    );
  }

  const dir = path.dirname(filePath);
  const ext = path.extname(filePath);
  const baseName = path.basename(filePath, ext);
  const inputName = path.basename(filePath);
  const trfName = `${baseName}.__stab__.trf`;
  const tempOutputName = `${baseName}.__stab_tmp__.mp4`;
  const targetMp4 = path.join(dir, `${baseName}.mp4`);
  const trfFull = path.join(dir, trfName);
  const tempOutputFull = path.join(dir, tempOutputName);

  try {
    // Pass 1: Analyze camera shake
    await runFfmpeg(
      ffmpegPath,
      [
        "-y",
        "-i",
        inputName,
        "-vf",
        `vidstabdetect=shakiness=7:accuracy=15:result=${trfName}`,
        "-f",
        "null",
        "-",
      ],
      dir
    );

    // Pass 2: Apply smooth stabilization + gentle unsharp
    await runFfmpeg(
      ffmpegPath,
      [
        "-y",
        "-i",
        inputName,
        "-vf",
        `vidstabtransform=input=${trfName}:smoothing=20:zoom=4,unsharp=5:5:0.8:3:3:0.4`,
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "20",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        tempOutputName,
      ],
      dir
    );

    if (fs.existsSync(tempOutputFull)) {
      if (filePath !== targetMp4 && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      if (fs.existsSync(targetMp4)) {
        fs.unlinkSync(targetMp4);
      }
      fs.renameSync(tempOutputFull, targetMp4);
      return { stabilized: true, finalPath: targetMp4 };
    }
  } finally {
    if (fs.existsSync(trfFull)) fs.unlinkSync(trfFull);
    if (fs.existsSync(tempOutputFull)) fs.unlinkSync(tempOutputFull);
  }

  return { stabilized: false, finalPath: filePath };
}

export async function ensureH264Compatible(
  filePath: string
): Promise<{ converted: boolean; codec: string; finalPath: string }> {
  const ffmpegPath = findFfmpegPath();
  if (!ffmpegPath) {
    return { converted: false, codec: "unknown", finalPath: filePath };
  }

  const ext = path.extname(filePath).toLowerCase();
  const codec = await probeCodec(ffmpegPath, filePath);
  const needsTranscode =
    codec === "hevc" ||
    codec === "h265" ||
    ext === ".mov" ||
    ext === ".mkv";

  if (!needsTranscode) {
    return { converted: false, codec, finalPath: filePath };
  }

  const dir = path.dirname(filePath);
  const baseName = path.basename(filePath, ext);
  const targetMp4 = path.join(dir, `${baseName}.mp4`);
  const tempOutput = path.join(dir, `${baseName}.__h264_tmp__.mp4`);

  try {
    await transcodeToH264(ffmpegPath, filePath, tempOutput);
    if (fs.existsSync(tempOutput)) {
      if (filePath !== targetMp4 && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      if (fs.existsSync(targetMp4)) {
        fs.unlinkSync(targetMp4);
      }
      fs.renameSync(tempOutput, targetMp4);
      return { converted: true, codec, finalPath: targetMp4 };
    }
  } catch (err) {
    if (fs.existsSync(tempOutput)) {
      fs.unlinkSync(tempOutput);
    }
    throw err;
  }

  return { converted: false, codec, finalPath: filePath };
}

