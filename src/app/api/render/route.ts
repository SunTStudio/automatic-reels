import { NextRequest, NextResponse } from "next/server";
import { ReelProjectConfig } from "@/types/reel";
import { renderReelToMp4 } from "@/lib/renderReel";

export async function POST(req: NextRequest) {
  let rawConfig: ReelProjectConfig;
  try {
    rawConfig = (await req.json()) as ReelProjectConfig;
    if (!rawConfig || !rawConfig.projectId) {
      return NextResponse.json(
        { error: "Invalid project config" },
        { status: 400 }
      );
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const origin = req.nextUrl.origin;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(JSON.stringify(payload) + "\n"));
      };

      try {
        const result = await renderReelToMp4(rawConfig, origin, {
          onProgress: (info) => send(info),
        });

        send({
          status: "done",
          progress: 100,
          url: result.url,
          fileName: result.fileName,
          savedLocalPath: result.savedLocalPath,
          message: "Render MP4 selesai!",
        });
      } catch (error) {
        console.error("Render error:", error);
        send({
          status: "error",
          error:
            error instanceof Error
              ? error.message
              : "Render failed. Make sure Chrome/Chromium or Remotion browser is available.",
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
