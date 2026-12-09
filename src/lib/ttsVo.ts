// Prevent ws optional native bufferutil bundling error in Next.js
process.env.WS_NO_BUFFER_UTIL = "1";
process.env.WS_NO_UTF_8_VALIDATE = "1";

import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { getMediaRoot } from "@/lib/mediaRoot";
import { findFfmpegPath } from "@/lib/videoTranscode";
import { VoSegment } from "@/types/reel";

function probeAudioDurationSec(ffmpegPath: string, filePath: string): Promise<number> {
  return new Promise((resolve) => {
    execFile(ffmpegPath, ["-i", filePath], { timeout: 10000 }, (_err, stdout, stderr) => {
      const output = `${stdout || ""}\n${stderr || ""}`;
      const match = output.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i);
      if (match) {
        const hrs = Number(match[1]) || 0;
        const mins = Number(match[2]) || 0;
        const secs = Number(match[3]) || 0;
        const total = hrs * 3600 + mins * 60 + secs;
        if (total > 0) {
          resolve(Number(total.toFixed(2)));
          return;
        }
      }
      resolve(2.5);
    });
  });
}

/**
 * Generates per-line Indonesian TTS audio from `caption.txt` inside the project folder
 * and returns synced VoSegment[] with exact measured durations.
 */
export async function generateVoSegmentsFromCaption(
  projectId: string,
  introOffsetSec: number,
  voiceName = "id-ID-GadisNeural"
): Promise<VoSegment[]> {
  const projectDir = path.join(getMediaRoot(), projectId);
  const captionPath = path.join(projectDir, "caption.txt");
  if (!fs.existsSync(captionPath)) {
    return [];
  }

  const rawText = fs.readFileSync(captionPath, "utf-8");
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return [];
  }

  const tts = new MsEdgeTTS();
  await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

  const ffmpegPath = findFfmpegPath() || "ffmpeg";
  const segments: VoSegment[] = [];
  let cursorSec = Math.max(0.2, introOffsetSec + 0.25);

  for (let i = 0; i < lines.length; i++) {
    const text = lines[i];
    const fileName = `vo-${i + 1}.mp3`;
    const outPath = path.join(projectDir, fileName);

    const { audioStream } = tts.toStream(text, { rate: "-4%" });
    await new Promise<void>((resolve, reject) => {
      const writeStream = fs.createWriteStream(outPath);
      audioStream.pipe(writeStream);
      writeStream.on("finish", () => resolve());
      writeStream.on("error", reject);
      audioStream.on("error", reject);
    });

    const exactDur = await probeAudioDurationSec(ffmpegPath, outPath);
    segments.push({
      id: `vo-${i + 1}-${Date.now()}`,
      text,
      audioSrc: `/api/media/${encodeURIComponent(projectId)}/${encodeURIComponent(fileName)}`,
      startSec: Number(cursorSec.toFixed(2)),
      durationSec: exactDur,
    });

    // Natural 0.3s pause between sentences so VO & captions never rush
    cursorSec += exactDur + 0.3;
  }

  return segments;
}

