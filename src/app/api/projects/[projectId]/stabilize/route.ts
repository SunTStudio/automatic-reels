import { NextRequest } from "next/server";
import path from "path";
import { scanProjectFolder } from "@/lib/scanner";
import { getMediaRoot } from "@/lib/mediaRoot";
import { stabilizeVideo2Pass } from "@/lib/videoTranscode";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(JSON.stringify(payload) + "\n"));
      };

      try {
        const { projectId } = await context.params;
        const body = (await req.json().catch(() => ({}))) as {
          fileName?: string;
        };

        const scanned = scanProjectFolder(projectId);
        if (!scanned) {
          send({ status: "error", error: "Folder proyek tidak ditemukan." });
          controller.close();
          return;
        }

        const targets = body.fileName
          ? scanned.videos.filter((v) => v.fileName === body.fileName)
          : scanned.videos;

        if (targets.length === 0) {
          send({ status: "error", error: "Tidak ada video untuk distabilkan." });
          controller.close();
          return;
        }

        const projectDir = path.join(getMediaRoot(), projectId);

        for (let i = 0; i < targets.length; i++) {
          const v = targets[i];
          const pct = Math.round((i / targets.length) * 100);
          send({
            status: "progress",
            progress: pct,
            message: `Menstabilkan video ${i + 1}/${targets.length}: ${v.fileName}...`,
          });
          await stabilizeVideo2Pass(path.join(projectDir, v.fileName));
        }

        const updatedScan = scanProjectFolder(projectId);
        send({
          status: "done",
          progress: 100,
          message: `Berhasil menstabilkan ${targets.length} video!`,
          scanned: updatedScan,
        });
      } catch (err) {
        send({
          status: "error",
          error:
            err instanceof Error
              ? err.message
              : "Gagal menstabilkan video. Pastikan FFmpeg full build sudah terinstall.",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson",
      "Cache-Control": "no-cache",
    },
  });
}

