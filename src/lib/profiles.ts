import fs from "fs";
import path from "path";
import {
  ReelAudio,
  ReelIntro,
  ReelOutro,
  ReelTheme,
  ReelWatermark,
} from "@/types/reel";

export interface ReelProfile {
  id: string;
  name: string;
  theme: ReelTheme;
  intro: ReelIntro;
  outro: ReelOutro;
  watermark: ReelWatermark;
  audio: ReelAudio;
  updatedAt: string;
}

export interface ProfilesStore {
  defaultProfileId: string | null;
  profiles: ReelProfile[];
}

function getProfilesFile(): string {
  const dir = path.join(process.cwd(), "public", "templates");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, "profiles.json");
}

const BUILTIN_EVENT_PROFILE: ReelProfile = {
  id: "tema-1",
  name: "Tema 1 - Acara / Event",
  theme: {
    templateStyle: "event-recap",
    fontFamily: "Fredoka",
    clipFontFamily: "Plus Jakarta Sans",
    titleSize: 74,
    subtitleSize: 38,
    primaryColor: "#1d4ed8",
    accentColor: "#f59e0b",
    bgColor: "#f8fafc",
    textColor: "#0f172a",
    bgPattern: "circuit",
    colorFilter: "none",
  },
  intro: {
    enabled: true,
    mode: "template",
    videoSrc: "",
    durationSec: 3,
    title: "Festival STEM\nKabupaten Sleman 2026",
    subtitle: "Karya Inovasi STEM",
    tagline: "Cipta Karya, Sleman Berdaya",
    badgeText: "",
    centerLogoSrc: "",
    topLogos: [],
  },
  outro: {
    enabled: true,
    mode: "template",
    videoSrc: "",
    durationSec: 3,
    brandName: "ArTec Indonesia",
    tagline: "Makes Learning Fun!",
    website: "www.stemsolusiedukasi.com",
    instagram: "@artec.idn",
    youtube: "Artec Indonesia",
  },
  watermark: {
    enabled: true,
    text: "",
    logoSrc: "",
    position: "top-right",
  },
  audio: {
    src: "",
    volume: 0.7,
  },
  updatedAt: "2026-12-05T00:00:00.000Z",
};

const BUILTIN_EDU_PROFILE: ReelProfile = {
  id: "tema-2",
  name: "Tema 2 - Edukasi / Tutorial",
  theme: {
    templateStyle: "clean-minimal",
    fontFamily: "Poppins",
    clipFontFamily: "Plus Jakarta Sans",
    titleSize: 70,
    subtitleSize: 36,
    primaryColor: "#2563eb",
    accentColor: "#facc15",
    bgColor: "#ffffff",
    textColor: "#0f172a",
    bgPattern: "dots",
    colorFilter: "bright",
  },
  intro: {
    enabled: true,
    mode: "template",
    videoSrc: "",
    durationSec: 2.5,
    title: "Tutorial & Edukasi",
    subtitle: "Belajar Koding & Robotik",
    tagline: "#MakesLearningFun",
    badgeText: "EDUKASI",
    centerLogoSrc: "",
    topLogos: [],
  },
  outro: {
    enabled: true,
    mode: "template",
    videoSrc: "",
    durationSec: 2.5,
    brandName: "ArTec Indonesia",
    tagline: "Makes Learning Fun!",
    website: "www.stemsolusiedukasi.com",
    instagram: "@artec.idn",
    youtube: "Artec Indonesia",
  },
  watermark: {
    enabled: true,
    text: "",
    logoSrc: "",
    position: "top-right",
  },
    audio: {
      src: "",
      volume: 0.65,
    },
    updatedAt: "2026-12-05T00:00:00.000Z",
  };

const BUILTIN_VLOG_PROFILE: ReelProfile = {
  id: "tema-3",
  name: "Tema 3 - Vlog Overlay",
  theme: {
    templateStyle: "vlog-overlay",
    fontFamily: "Baloo 2",
    clipFontFamily: "Plus Jakarta Sans",
    titleSize: 112,
    subtitleSize: 44,
    primaryColor: "#006FB8",
    accentColor: "#38bdf8",
    bgColor: "#0f172a",
    textColor: "#ffffff",
    bgPattern: "solid",
    colorFilter: "none",
  },
  intro: {
    enabled: true,
    mode: "template",
    videoSrc: "",
    durationSec: 3,
    title: "Momen Seru Kegiatan",
    subtitle: "Nama Kegiatan",
    tagline: "Vlog moment",
    badgeText: "",
    centerLogoSrc: "",
    topLogos: [],
  },
  outro: {
    enabled: true,
    mode: "template",
    videoSrc: "",
    durationSec: 3,
    brandName: "ArTec Indonesia",
    tagline: "Makes Learning Fun!",
    website: "www.stemsolusiedukasi.com",
    instagram: "@artec.idn",
    youtube: "Artec Indonesia",
  },
  watermark: {
    enabled: true,
    text: "",
    logoSrc: "",
    position: "top-right",
  },
  audio: {
    src: "",
    volume: 0.7,
  },
  updatedAt: "2026-12-07T00:00:00.000Z",
};

export function readProfilesStore(): ProfilesStore {
  const file = getProfilesFile();
  let store: ProfilesStore = { defaultProfileId: null, profiles: [] };
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, "utf-8")) as Partial<ProfilesStore>;
      store = {
        defaultProfileId: parsed.defaultProfileId ?? null,
        profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      };
    }
  } catch {
    // ignore
  }

  // Ensure built-in Tema 1 (Acara) & Tema 2 (Edukasi) are always available
  if (!store.profiles.some((p) => p.id === "tema-1")) {
    store.profiles.unshift(BUILTIN_EVENT_PROFILE);
  }
  if (!store.profiles.some((p) => p.id === "tema-2")) {
    store.profiles.push(BUILTIN_EDU_PROFILE);
  }
  if (!store.profiles.some((p) => p.id === "tema-3")) {
    store.profiles.push(BUILTIN_VLOG_PROFILE);
  }
  if (!store.defaultProfileId) {
    store.defaultProfileId = "tema-1";
  }
  return store;
}

export function writeProfilesStore(store: ProfilesStore): void {
  fs.writeFileSync(getProfilesFile(), JSON.stringify(store, null, 2), "utf-8");
}

export function slugifyProfileId(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || `profile-${Date.now()}`
  );
}

export function resolveProfileForN8n(requestedId?: string): ReelProfile | null {
  const store = readProfilesStore();
  if (requestedId) {
    const q = requestedId.trim().toLowerCase();
    const byId = store.profiles.find(
      (p) => p.id.toLowerCase() === q || p.name.toLowerCase() === q
    );
    if (byId) return byId;
  }
  if (store.defaultProfileId) {
    const def = store.profiles.find((p) => p.id === store.defaultProfileId);
    if (def) return def;
  }
  return null;
}

