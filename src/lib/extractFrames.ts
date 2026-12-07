export interface ExtractedVideoInfo {
  fileName: string;
  src: string;
  durationSec: number;
  width: number;
  height: number;
  isLandscape: boolean;
  frames: {
    timestampSec: number;
    dataUrl: string;
  }[];
}

function captureFrame(
  video: HTMLVideoElement,
  timeSec: number,
  maxWidth = 360
): Promise<string> {
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      const scale = Math.min(1, maxWidth / Math.max(1, video.videoWidth));
      const w = Math.max(1, Math.round(video.videoWidth * scale));
      const h = Math.max(1, Math.round(video.videoHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      } else {
        resolve("");
      }
    };

    video.addEventListener("seeked", onSeeked, { once: true });
    video.currentTime = Math.max(0, timeSec);
  });
}

export async function extractVideoFramesAndMeta(
  src: string,
  fileName: string
): Promise<ExtractedVideoInfo> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.crossOrigin = "anonymous";
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";

    const cleanup = () => {
      video.removeAttribute("src");
      video.load();
    };

    const timeout = setTimeout(() => {
      cleanup();
      resolve({
        fileName,
        src,
        durationSec: 5,
        width: 1080,
        height: 1920,
        isLandscape: false,
        frames: [],
      });
    }, 15000);

    video.onloadedmetadata = async () => {
      try {
        const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 5;
        const w = video.videoWidth || 1080;
        const h = video.videoHeight || 1920;

        // Capture 3 representative frames (15%, 50%, 80%)
        const ratios = dur >= 3 ? [0.15, 0.5, 0.8] : [0.2, 0.7];
        const frames: { timestampSec: number; dataUrl: string }[] = [];

        for (const r of ratios) {
          const ts = Number((dur * r).toFixed(2));
          const dataUrl = await captureFrame(video, ts);
          if (dataUrl) {
            frames.push({ timestampSec: ts, dataUrl });
          }
        }

        clearTimeout(timeout);
        cleanup();
        resolve({
          fileName,
          src,
          durationSec: Number(dur.toFixed(2)),
          width: w,
          height: h,
          isLandscape: w > h,
          frames,
        });
      } catch {
        clearTimeout(timeout);
        cleanup();
        resolve({
          fileName,
          src,
          durationSec: 5,
          width: 1080,
          height: 1920,
          isLandscape: false,
          frames: [],
        });
      }
    };

    video.onerror = () => {
      clearTimeout(timeout);
      cleanup();
      resolve({
        fileName,
        src,
        durationSec: 5,
        width: 1080,
        height: 1920,
        isLandscape: false,
        frames: [],
      });
    };

    video.src = src;
  });
}

