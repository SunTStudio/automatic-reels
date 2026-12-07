import { NextRequest, NextResponse } from "next/server";
import {
  AiProvider,
  getAiConfig,
  getMediaRoot,
  setAiConfig,
  setMediaRoot,
} from "@/lib/mediaRoot";

export async function GET() {
  const ai = getAiConfig();
  return NextResponse.json({
    mediaRoot: getMediaRoot(),
    aiProvider: ai.provider,
    hasGeminiKey: Boolean(ai.apiKey),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      mediaRoot?: string;
      geminiApiKey?: string;
      aiProvider?: AiProvider;
      aiApiKey?: string;
    };

    let detectedProjectId: string | undefined;
    if (body.mediaRoot !== undefined) {
      if (!body.mediaRoot.trim()) {
        return NextResponse.json(
          { error: "Path folder tidak boleh kosong." },
          { status: 400 }
        );
      }
      const res = setMediaRoot(body.mediaRoot);
      detectedProjectId = res.detectedProjectId;
    }

    if (body.aiProvider !== undefined || body.aiApiKey !== undefined || body.geminiApiKey !== undefined) {
      setAiConfig(body.aiProvider, body.aiApiKey ?? body.geminiApiKey);
    }

    const ai = getAiConfig();
    return NextResponse.json({
      ok: true,
      mediaRoot: getMediaRoot(),
      detectedProjectId,
      aiProvider: ai.provider,
      hasGeminiKey: Boolean(ai.apiKey),
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Gagal menyimpan pengaturan",
      },
      { status: 400 }
    );
  }
}
