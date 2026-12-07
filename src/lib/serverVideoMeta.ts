import { execFile } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { findFfmpegPath } from "@/lib/videoTranscode";
import type { ExtractedVideoInfo } from "@/lib/extractFrames";

function probeVideoInfo(
  ffmpegPath: string,
  filePath: string
): Promise<{ durationSec: number; width: number; height: number }> {
  return new Promise((resolve) => {
    execFile(ffmpegPath, ["-i", filePath], { timeout: 15000 }, (_err, stdout, stderr) => {
      const out = `${stdout || ""}\n${stderr || ""}`;
      let durationSec = 5;
      const durMatch = out.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i);
      if (durMatch) {
        durationSec =
          parseInt(durMatch[1], 10) * 3600 +
          parseInt(durMatch[2], 10) * 60 +
          parseFloat(durMatch[3]);
      }

      let width = 1080;
      let height = 1920;
      const resMatch = out.match(/Video:.*?,\s*(\d{2,5})x(\d{2,5})/i);
      if (resMatch) {
        width = parseInt(resMatch[1], 10);
        height = parseInt(resMatch[2], 10);
      }

      resolve({
        durationSec: Number.isFinite(durationSec) && durationSec > 0 ? Number(durationSec.toFixed(2)) : 5,
        width,
        height,
      });
    });
  });
}

function captureFrameToDataUrl(
  ffmpegPath: string,
  filePath: string,
  timeSec: number,
  tmpImgPath: string
): Promise<string> {
  return new Promise((resolve) => {
    execFile(
      ffmpegPath,
      [
        "-y",
        "-ss",
        String(Math.max(0, timeSec)),
        "-i",
        filePath,
        "-frames:v",
        "1",
        "-vf",
        "scale='min(360,iw)':-2",
        "-q:v",
        "6",
        tmpImgPath,
      ],
      { timeout: 15000 },
      (err) => {
        if (!err && fs.existsSync(tmpImgPath)) {
          try {
            const b64 = fs.readFileSync(tmpImgPath).toString("base64");
            fs.unlinkSync(tmpImgPath);
            resolve(`data:image/jpeg;base64,${b64}`);
            return;
          } catch {
            // ignore
          }
        }
        if (fs.existsSync(tmpImgPath)) {
          try {
            fs.unlinkSync(tmpImgPath);
          } catch {
            // ignore
          }
        }
        resolve("");
      }
    );
  });
}

export async function extractServerVideoFrames(
  filePath: string,
  src: string,
  fileName: string
): Promise<ExtractedVideoInfo> {
  const ffmpegPath = findFfmpegPath();
  if (!ffmpegPath) {
    return {
      fileName,
      src,
      durationSec: 5,
      width: 1080,
      height: 1920,
      isLandscape: false,
      frames: [],
    };
  }

  const info = await probeVideoInfo(ffmpegPath, filePath);
  const ratios = info.durationSec >= 3 ? [0.15, 0.5, 0.8] : [0.2, 0.7];
  const frames: { timestampSec: number; dataUrl: string }[] = [];

  for (let i = 0; i < ratios.length; i++) {
    const ts = Number((info.durationSec * ratios[i]).toFixed(2));
    const tmpImg = path.join(
      os.tmpdir(),
      `reel-frame-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}.jpg`
    );
    const dataUrl = await captureFrameToDataUrl(ffmpegPath, filePath, ts, tmpImg);
    if (dataUrl) {
      frames.push({ timestampSec: ts, dataUrl });
    }
  }

  return {
    fileName,
    src,
    durationSec: info.durationSec,
    width: info.width,
    height: info.height,
    isLandscape: info.width > info.height,
    frames,
  };
}
