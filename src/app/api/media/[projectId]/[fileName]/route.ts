import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getMediaRoot } from "@/lib/mediaRoot";

const MIME_TYPES: Record<string, string> = {
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".m4v": "video/x-m4v",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ projectId: string; fileName: string }> }
) {
  try {
    const { projectId, fileName } = await context.params;
    const safeProject = path.basename(decodeURIComponent(projectId));
    const safeFile = path.basename(decodeURIComponent(fileName));

    const filePath = path.join(getMediaRoot(), safeProject, safeFile);
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;
    const ext = path.extname(safeFile).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";

    const range = req.headers.get("range");
    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = Math.max(0, parseInt(parts[0], 10) || 0);
      const rawEnd = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const end = Math.min(fileSize - 1, Number.isNaN(rawEnd) ? fileSize - 1 : rawEnd);
      const chunkSize = Math.max(0, end - start + 1);

      const stream = fs.createReadStream(filePath, { start, end });
      let closed = false;
      const webStream = new ReadableStream({
        start(controller) {
          stream.on("data", (chunk) => {
            if (!closed) {
              try {
                controller.enqueue(chunk);
              } catch {
                closed = true;
                stream.destroy();
              }
            }
          });
          stream.on("end", () => {
            if (!closed) {
              closed = true;
              controller.close();
            }
          });
          stream.on("error", (err) => {
            if (!closed) {
              closed = true;
              controller.error(err);
            }
          });
        },
        cancel() {
          closed = true;
          stream.destroy();
        },
      });

      return new NextResponse(webStream, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Content-Type": contentType,
        },
      });
    }

    const stream = fs.createReadStream(filePath);
    let closed = false;
    const webStream = new ReadableStream({
      start(controller) {
        stream.on("data", (chunk) => {
          if (!closed) {
            try {
              controller.enqueue(chunk);
            } catch {
              closed = true;
              stream.destroy();
            }
          }
        });
        stream.on("end", () => {
          if (!closed) {
            closed = true;
            controller.close();
          }
        });
        stream.on("error", (err) => {
          if (!closed) {
            closed = true;
            controller.error(err);
          }
        });
      },
      cancel() {
        closed = true;
        stream.destroy();
      },
    });

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Length": String(fileSize),
        "Accept-Ranges": "bytes",
        "Content-Type": contentType,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to stream media" },
      { status: 500 }
    );
  }
}

