import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { scanProjectFolder } from "@/lib/scanner";
import { autoArrangeLocal } from "@/lib/autoArrange";
import { AiProvider, getAiConfig, getMediaRoot } from "@/lib/mediaRoot";
import { OverlayType, ReelClip, TransitionType } from "@/types/reel";
import type { ExtractedVideoInfo } from "@/lib/extractFrames";

interface AiClipSuggestion {
  fileName: string;
  startSec?: number;
  durationSec?: number;
  transition?: TransitionType;
  overlayType?: OverlayType;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
}

interface AiDirectorResponse {
  introSubtitle?: string;
  introTagline?: string;
  clips?: AiClipSuggestion[];
}

type OpenAiContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

async function callOpenAiCompatibleMultimodal(
  endpoint: string,
  apiKey: string,
  model: string,
  parts: OpenAiContentPart[],
  extraHeaders?: Record<string, string>
): Promise<string> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      messages: [
        {
          role: "system",
          content:
            "You are a professional 9:16 event Reel video editor. Analyze the video frames and metadata carefully, then return ONLY valid JSON.",
        },
        { role: "user", content: parts },
      ],
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || `HTTP ${res.status}`);
  }
  return data?.choices?.[0]?.message?.content || "{}";
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const scanned = scanProjectFolder(projectId);
    if (!scanned) {
      return NextResponse.json(
        { error: "Folder proyek tidak ditemukan." },
        { status: 404 }
      );
    }
    if (scanned.videos.length === 0) {
      return NextResponse.json(
        { error: "Belum ada file video di folder proyek ini." },
        { status: 400 }
      );
    }

    const body = (await req.json()) as {
      mode?: "local" | "ai";
      provider?: AiProvider;
      model?: string;
      eventTitle?: string;
      notes?: string;
      apiKey?: string;
      videosMeta?: ExtractedVideoInfo[];
    };

    const mode = body.mode || "local";

    if (mode === "local") {
      const clips = autoArrangeLocal(scanned, body.eventTitle);
      return NextResponse.json({ ok: true, mode: "local", clips });
    }

    const savedAi = getAiConfig();
    const provider: AiProvider = body.provider || savedAi.provider || "helipod";
    const apiKey = (body.apiKey || savedAi.apiKey).trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "API Key belum diatur. Tempel API Key Helipod / OpenRouter / Gemini di panel AI, atau gunakan Auto-Tata Lokal (Gratis).",
        },
        { status: 400 }
      );
    }

    let folderNotes = "";
    const catatanPath = path.join(getMediaRoot(), projectId, "catatan.txt");
    if (fs.existsSync(catatanPath)) {
      folderNotes = fs.readFileSync(catatanPath, "utf-8");
    }

    const combinedNotes = [body.notes?.trim(), folderNotes.trim()]
      .filter(Boolean)
      .join("\n\n");

    const videosMeta = body.videosMeta || [];
    const metaMap = new Map(videosMeta.map((m) => [m.fileName, m]));
    const hasVisionFrames =
      provider !== "groq" &&
      videosMeta.some((v) => v.frames && v.frames.length > 0);

    const introPrompt = `Kamu adalah video director & editor Reel 9:16 untuk acara "${body.eventTitle || projectId}".
${combinedNotes ? `Catatan / Rundown Acara:\n${combinedNotes}\n` : ""}
Tugasmu:
1. Analisa setiap klip video (dari nama file + frame gambar visual yang dilampirkan).
2. Urutkan klip menjadi alur Reel yang menarik: Pembukaan/Sambutan -> Aktivitas/Suasana/B-Roll -> Penilaian/Lomba -> Pengumuman Juara -> Penutup.
3. Pilih "startSec" terbaik (berdasarkan timestamp frame yang paling jelas/stabil dan tidak melewati durasi video) dan "durationSec" (antara 1.5 sampai 4.0 detik, pastikan startSec + durationSec <= durasi video).
4. Tentukan "transition": "cut", "fade", "slide-left", "zoom-in", atau "wipe".
5. Tentukan "overlayType" berdasarkan NAMA FILE + VISUAL FRAME:
   - File kamera acak tanpa keterangan khusus (contoh: "VID_20261118_075749.mp4", "IMG_1023.mp4") -> ini adalah footage/B-roll biasa: WAJIB gunakan "none" (title: "", subtitle: "") dengan durasi cepat (~2 detik), kecuali jika di catatan acara atau visual ada penyerahan piala/sambutan yang jelas.
   - File sambutan / pembicara (contoh: "sambutan kepala desa ngemplak bapak syamsul anan S.Pd.mp4" atau dari catatan sambutan) -> gunakan "lower-third", isi "eyebrow": "Sambutan", "title": "Bapak Syamsul Anan S.Pd" (Nama), dan "subtitle": "Kepala Desa Ngemplak" (Jabatan). Taruh di segmen awal.
   - File kegiatan / lomba dengan nama deskriptif (contoh: "perlombaan robot tingkat sd.mp4") -> gunakan "lower-third" dengan "title": "Perlombaan Robot Tingkat SD" dan "subtitle" singkat sesuai visual (atau kosong "").
   - File juara / penghargaan (contoh: "juara 1 ..."): gunakan "award-caption" dengan "title" (Kategori) dan "subtitle" (Juara/Sekolah).
   - File penutup / foto bersama (contoh: "penutup ...", "foto bersama ..."): gunakan "title-banner" dengan "title" (Judul Acara) dan "subtitle" (Tagline). Taruh di paling akhir.
6. Sarankan juga "introSubtitle" dan "introTagline" singkat yang cocok dengan isi video.

Kembalikan HANYA JSON valid tanpa markdown dengan struktur:
{
  "introSubtitle": "Subjudul singkat acara",
  "introTagline": "Tagline singkat 3-5 kata",
  "clips": [
    {
      "fileName": "nama_file.mp4",
      "startSec": 0,
      "durationSec": 2.5,
      "transition": "slide-left",
      "overlayType": "none",
      "eyebrow": "",
      "title": "",
      "subtitle": ""
    }
  ]
}`;

    // Build multimodal parts
    const openAiParts: OpenAiContentPart[] = [{ type: "text", text: introPrompt }];

    for (const v of scanned.videos) {
      const m = metaMap.get(v.fileName);
      const desc = m
        ? `\n--- Video: "${v.fileName}" | Durasi: ${m.durationSec}s | Resolusi: ${m.width}x${m.height} (${m.isLandscape ? "Landscape 16:9" : "Portrait 9:16"}) ---`
        : `\n--- Video: "${v.fileName}" | Ukuran: ${(v.sizeBytes / (1024 * 1024)).toFixed(2)} MB ---`;

      openAiParts.push({ type: "text", text: desc });

      if (hasVisionFrames && m?.frames?.length) {
        for (const f of m.frames) {
          openAiParts.push({
            type: "text",
            text: `Frame pada detik ${f.timestampSec}s:`,
          });
          openAiParts.push({
            type: "image_url",
            image_url: { url: f.dataUrl },
          });
        }
      }
    }

    let rawText = "{}";

    if (provider === "helipod") {
      rawText = await callOpenAiCompatibleMultimodal(
        "https://ai.helipod.io/v1/chat/completions",
        apiKey,
        body.model?.trim() || "gemini-3-flash",
        openAiParts
      );
    } else if (provider === "openrouter") {
      rawText = await callOpenAiCompatibleMultimodal(
        "https://openrouter.ai/api/v1/chat/completions",
        apiKey,
        "google/gemini-2.5-flash",
        openAiParts,
        { "X-Title": "Reel Studio 9:16" }
      );
    } else if (provider === "groq") {
      // Groq text-only fallback
      const textOnly = openAiParts
        .filter((p): p is { type: "text"; text: string } => p.type === "text")
        .map((p) => p.text)
        .join("\n");
      rawText = await callOpenAiCompatibleMultimodal(
        "https://api.groq.com/openai/v1/chat/completions",
        apiKey,
        "llama-3.3-70b-versatile",
        [{ type: "text", text: textOnly }]
      );
    } else {
      // Native Google Gemini API
      const geminiParts: Array<
        { text: string } | { inline_data: { mime_type: string; data: string } }
      > = [];
      for (const p of openAiParts) {
        if (p.type === "text") {
          geminiParts.push({ text: p.text });
        } else {
          const match = p.image_url.url.match(/^data:(image\/\w+);base64,(.+)$/);
          if (match) {
            geminiParts.push({
              inline_data: { mime_type: match[1], data: match[2] },
            });
          }
        }
      }

      const modelsToTry = ["gemini-3.8-flash", "gemini-3.8-flash-lite"];
      let geminiData: {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        error?: { message?: string };
      } | null = null;
      let lastAiError = "";

      for (const modelName of modelsToTry) {
        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(
            apiKey
          )}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: geminiParts }],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.3,
              },
            }),
          }
        );

        const parsed = await geminiRes.json();
        if (geminiRes.ok) {
          geminiData = parsed;
          break;
        }
        lastAiError = parsed?.error?.message || `HTTP ${geminiRes.status}`;
        if (geminiRes.status !== 503 && geminiRes.status !== 429) {
          throw new Error(lastAiError);
        }
      }

      if (!geminiData) {
        const fallback = autoArrangeLocal(scanned, body.eventTitle);
        return NextResponse.json({
          ok: true,
          mode: "local-fallback",
          warning: `Server Gemini sedang sibuk (${lastAiError}). Klip sementara disusun otomatis pakai Auto-Tata Lokal.`,
          clips: fallback,
        });
      }

      rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    }

    const cleanedJson = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    const parsedOutput = JSON.parse(cleanedJson) as
      | AiDirectorResponse
      | AiClipSuggestion[];

    const suggestions: AiClipSuggestion[] = Array.isArray(parsedOutput)
      ? parsedOutput
      : parsedOutput.clips || [];

    const introSubtitle = Array.isArray(parsedOutput)
      ? undefined
      : parsedOutput.introSubtitle;
    const introTagline = Array.isArray(parsedOutput)
      ? undefined
      : parsedOutput.introTagline;

    const videoMap = new Map(scanned.videos.map((v) => [v.fileName, v.src]));
    const validTransitions = new Set<TransitionType>([
      "cut",
      "fade",
      "slide-left",
      "zoom-in",
      "wipe",
    ]);
    const validOverlays = new Set<OverlayType>([
      "none",
      "lower-third",
      "award-caption",
      "title-banner",
    ]);

    const clips: ReelClip[] = suggestions
      .filter((s) => videoMap.has(s.fileName))
      .map((s, idx) => {
        const meta = metaMap.get(s.fileName);
        const rawMaxDur = meta?.durationSec || 10;
        // Leave a 0.5s safety margin from EOF so OffthreadVideo never seeks past the last frame
        const safeMaxDur = Math.max(1.2, rawMaxDur - 0.5);
        const rawStart = Math.max(0, Number(s.startSec) || 0);
        const safeStart = Math.min(rawStart, Math.max(0, safeMaxDur - 1));
        const rawDur = Math.max(1, Math.min(6, Number(s.durationSec) || 2.5));
        const safeDur = Math.min(
          rawDur,
          Math.max(1, Number((safeMaxDur - safeStart).toFixed(1)))
        );

        return {
          id: `clip-ai-${idx + 1}-${Date.now()}`,
          fileName: s.fileName,
          src: videoMap.get(s.fileName)!,
          startSec: Number(safeStart.toFixed(1)),
          durationSec: Number(safeDur.toFixed(1)),
          transition: validTransitions.has(s.transition as TransitionType)
            ? (s.transition as TransitionType)
            : "slide-left",
          muted: true,
          volume: 0,
          fitMode: meta?.isLandscape ? "contain-blur" : "cover",
          overlay: {
            type: validOverlays.has(s.overlayType as OverlayType)
              ? (s.overlayType as OverlayType)
              : "none",
            eyebrow: s.eyebrow || "",
            title: s.title || "",
            subtitle: s.subtitle || "",
          },
        };
      });

    if (clips.length === 0) {
      const fallback = autoArrangeLocal(scanned, body.eventTitle);
      return NextResponse.json({ ok: true, mode: "local-fallback", clips: fallback });
    }

    return NextResponse.json({
      ok: true,
      mode: "ai",
      provider,
      usedVision: hasVisionFrames,
      introSubtitle,
      introTagline,
      clips,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Gagal menjalankan Auto-Tata",
      },
      { status: 500 }
    );
  }
}
