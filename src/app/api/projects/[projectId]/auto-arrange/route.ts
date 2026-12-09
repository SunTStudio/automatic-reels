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
  introTitle?: string;
  introTitleSize?: number;
  introSubtitle?: string;
  introTagline?: string;
  introBgFileName?: string;
  introBgStartSec?: number;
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
2. Filter Kualitas & Hook:
   - Pilih klip dengan visual paling ekspresif, dinamis, dan tajam sebagai KLIP PERTAMA (Hook 2-3 detik awal) untuk menahan perhatian penonton.
   - Hindari memilih "startSec" pada frame yang blur, terlalu gelap, goyang parah, atau belum fokus. Jika sebuah klip seluruhnya buram/tidak layak, lewati klip tersebut.
3. Urutkan klip menjadi alur Reel yang menarik: Hook/Pembukaan/Sambutan -> Aktivitas/Suasana/B-Roll -> Inti/Materi/Lomba -> Pengumuman/Highlight -> Penutup.
4. Pacing Dinamis: Pilih "startSec" terbaik (berdasarkan timestamp frame yang paling jelas/stabil) dan "durationSec" yang bervariasi agar tidak monoton:
   - B-roll / suasana cepat: 1.5 - 2.5 detik.
   - Momen penting / sambutan / penjelasan / penyerahan penghargaan: 3.0 - 4.5 detik.
   - Pastikan startSec + durationSec <= durasi video.
5. Tentukan "transition" yang soft & menarik sesuai konteks:
   - "light-bloom": transisi cahaya hangat/glow lembut (sangat cocok untuk vlog, suasana cerah, atau antar momen santai).
   - "glass-wipe": sapuan panel kaca blur modern (cocok untuk pergantian segmen besar: pembukaan -> inti -> penutup).
   - "fade": perpindahan lembut/tenang dalam segmen yang sama.
   - "zoom-in": menonjolkan momen penting, ekspresi, atau detail utama.
   - "slide-left" atau "wipe": variasi dinamis untuk aktivitas/lomba.
   - "cut": B-roll cepat berurutan.
6. Tentukan "overlayType" berdasarkan NAMA FILE + VISUAL FRAME:
   - File kamera acak tanpa keterangan khusus (contoh: "VID_20261118_075749.mp4", "IMG_1023.mp4") -> ini adalah footage/B-roll biasa: WAJIB gunakan "none" (title: "", subtitle: "") dengan durasi cepat (~2 detik), kecuali jika di catatan acara atau visual ada penyerahan piala/sambutan yang jelas.
   - File sambutan / pembicara (contoh: "sambutan kepala desa ngemplak bapak syamsul anan S.Pd.mp4" atau dari catatan sambutan) -> gunakan "lower-third", isi "eyebrow": "Sambutan", "title": "Bapak Syamsul Anan S.Pd" (Nama), dan "subtitle": "Kepala Desa Ngemplak" (Jabatan). Taruh di segmen awal.
   - File kegiatan / lomba dengan nama deskriptif (contoh: "perlombaan robot tingkat sd.mp4") -> gunakan "lower-third" dengan "title": "Perlombaan Robot Tingkat SD" dan "subtitle" singkat sesuai visual (atau kosong "").
   - File juara / penghargaan (contoh: "juara 1 ..."): gunakan "award-caption" dengan "title" (Kategori) dan "subtitle" (Juara/Sekolah).
   - File penutup / foto bersama (contoh: "penutup ...", "foto bersama ..."): gunakan "title-banner" dengan "title" (Judul Acara) dan "subtitle" (Tagline). Taruh di paling akhir.
7. Review & sarankan Intro agar menarik di layar 9:16:
   - "introTitle": Judul utama singkat & menarik (2-5 kata, maksimal ~28 karakter agar pas 1-2 baris besar). Jika judul acara masih berupa kode seperti "Reel 17966..." atau terlalu panjang, buat/ringkas menjadi judul yang jelas sesuai isi video & catatan.
   - "introTitleSize": Ukuran font judul intro dalam px (antara 88 sampai 130; judul pendek 2-3 kata gunakan 110-128, judul agak panjang 4-5 kata gunakan 92-108 agar rapi jadi 2 baris).
   - "introSubtitle": Label atas singkat (2-4 kata, misal "Pelatihan STEM" atau "Kegiatan Sekolah").
   - "introTagline": Tagline penutup singkat (2-4 kata, misal "Vlog moment" atau "Belajar Lebih Seru").
   - "introBgFileName": Pilih nama file video yang visualnya paling menarik/dinamis/estetik untuk dijadikan background intro overlay. PENTING: JANGAN pilih klip pertama (clips[0]) agar video intro tidak langsung muncul lagi tepat setelah intro selesai — pilih dari klip lain di tengah/akhir.
   - "introBgStartSec": Detik mulai terbaik pada video background intro tersebut.

Kembalikan HANYA JSON valid tanpa markdown dengan struktur:
{
  "introTitle": "Judul Singkat Menarik",
  "introTitleSize": 112,
  "introSubtitle": "Subjudul singkat acara",
  "introTagline": "Tagline singkat 2-4 kata",
  "introBgFileName": "nama_file_untuk_bg_intro.mp4",
  "introBgStartSec": 0,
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

    const introTitle = Array.isArray(parsedOutput)
      ? undefined
      : parsedOutput.introTitle;
    const rawTitleSize = Array.isArray(parsedOutput)
      ? undefined
      : Number(parsedOutput.introTitleSize);
    const introTitleSize =
      rawTitleSize && Number.isFinite(rawTitleSize)
        ? Math.max(84, Math.min(136, Math.round(rawTitleSize)))
        : undefined;
    const introSubtitle = Array.isArray(parsedOutput)
      ? undefined
      : parsedOutput.introSubtitle;
    const introTagline = Array.isArray(parsedOutput)
      ? undefined
      : parsedOutput.introTagline;
    const introBgFileName = Array.isArray(parsedOutput)
      ? undefined
      : parsedOutput.introBgFileName;
    const introBgStartSec = Array.isArray(parsedOutput)
      ? undefined
      : Number(parsedOutput.introBgStartSec) || 0;

    const videoMap = new Map(scanned.videos.map((v) => [v.fileName, v.src]));
    const validTransitions = new Set<TransitionType>([
      "cut",
      "fade",
      "slide-left",
      "zoom-in",
      "wipe",
      "light-bloom",
      "glass-wipe",
    ]);
    const validOverlays = new Set<OverlayType>([
      "none",
      "lower-third",
      "award-caption",
      "title-banner",
    ]);

    const seenFiles = new Set<string>();
    const clips: ReelClip[] = suggestions
      .filter((s) => {
        if (!videoMap.has(s.fileName) || seenFiles.has(s.fileName)) return false;
        seenFiles.add(s.fileName);
        return true;
      })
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

    let introBgSrc = introBgFileName ? videoMap.get(introBgFileName) : undefined;
    if (clips.length > 1 && (!introBgSrc || introBgSrc === clips[0].src)) {
      const midClip = clips[Math.floor(clips.length / 2)];
      introBgSrc = midClip.src;
    }

    return NextResponse.json({
      ok: true,
      mode: "ai",
      provider,
      usedVision: hasVisionFrames,
      introTitle,
      introTitleSize,
      introSubtitle,
      introTagline,
      introBgSrc,
      introBgStartSec: introBgSrc ? Math.max(0, Number((introBgStartSec ?? 0).toFixed(1))) : undefined,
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
