import { NextRequest, NextResponse } from "next/server";
import {
  readProfilesStore,
  ReelProfile,
  slugifyProfileId,
  writeProfilesStore,
} from "@/lib/profiles";
import {
  ReelAudio,
  ReelIntro,
  ReelOutro,
  ReelTheme,
  ReelWatermark,
} from "@/types/reel";

export async function GET() {
  try {
    return NextResponse.json(readProfilesStore());
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal memuat profile" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      id?: string;
      name: string;
      theme: ReelTheme;
      intro: ReelIntro;
      outro: ReelOutro;
      watermark: ReelWatermark;
      audio: ReelAudio;
      setAsDefault?: boolean;
    };

    if (!body.name?.trim()) {
      return NextResponse.json(
        { error: "Nama profile wajib diisi." },
        { status: 400 }
      );
    }

    const store = readProfilesStore();
    const id = body.id?.trim() || slugifyProfileId(body.name);
    const profile: ReelProfile = {
      id,
      name: body.name.trim(),
      theme: body.theme,
      intro: body.intro,
      outro: body.outro,
      watermark: body.watermark,
      audio: body.audio,
      updatedAt: new Date().toISOString(),
    };

    const existingIdx = store.profiles.findIndex((p) => p.id === id);
    if (existingIdx >= 0) {
      store.profiles[existingIdx] = profile;
    } else {
      store.profiles.push(profile);
    }

    if (body.setAsDefault || !store.defaultProfileId) {
      store.defaultProfileId = id;
    }

    writeProfilesStore(store);
    return NextResponse.json({ ok: true, profile, ...store }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menyimpan profile" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as { defaultProfileId: string | null };
    const store = readProfilesStore();
    store.defaultProfileId = body.defaultProfileId;
    writeProfilesStore(store);
    return NextResponse.json({ ok: true, ...store });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal mengubah default profile" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body = (await req.json()) as { id: string };
    const store = readProfilesStore();
    store.profiles = store.profiles.filter((p) => p.id !== body.id);
    if (store.defaultProfileId === body.id) {
      store.defaultProfileId = store.profiles[0]?.id ?? null;
    }
    writeProfilesStore(store);
    return NextResponse.json({ ok: true, ...store });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Gagal menghapus profile" },
      { status: 500 }
    );
  }
}

