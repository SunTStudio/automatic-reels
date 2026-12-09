import { FontOption, ReelProjectConfig, ScannedProject, TemplateStyle } from "@/types/reel";

export const FONT_OPTIONS: {
  label: string;
  value: FontOption;
  googleFont: string;
  category: string;
}[] = [
  {
    label: "Plus Jakarta Sans (Modern Clean)",
    value: "Plus Jakarta Sans",
    googleFont: "Plus+Jakarta+Sans:wght@400;600;700;800",
    category: "Sans-Serif",
  },
  {
    label: "Poppins (Friendly & Event)",
    value: "Poppins",
    googleFont: "Poppins:wght@400;600;700;800",
    category: "Geometric",
  },
  {
    label: "Fredoka (Playful / Pendidikan)",
    value: "Fredoka",
    googleFont: "Fredoka:wght@500;600;700",
    category: "Rounded",
  },
  {
    label: "Baloo 2 (Vlog Rounded + Italic)",
    value: "Baloo 2",
    googleFont: "Baloo+2:ital,wght@0,600;0,700;0,800;1,600;1,700",
    category: "Rounded",
  },
  {
    label: "Montserrat (Bold Editorial)",
    value: "Montserrat",
    googleFont: "Montserrat:wght@500;700;800;900",
    category: "Display",
  },
  {
    label: "Space Grotesk (Tech / STEM)",
    value: "Space Grotesk",
    googleFont: "Space+Grotesk:wght@500;700",
    category: "Tech",
  },
  {
    label: "Outfit (Sleek Startup)",
    value: "Outfit",
    googleFont: "Outfit:wght@400;600;700;800",
    category: "Modern",
  },
  {
    label: "Inter (Minimalist UI)",
    value: "Inter",
    googleFont: "Inter:wght@400;600;700;800",
    category: "Minimal",
  },
  {
    label: "Bebas Neue (Impact / Headline)",
    value: "Bebas Neue",
    googleFont: "Bebas+Neue:wght@400",
    category: "Condensed",
  },
];

export const TEMPLATE_PRESETS: Record<
  TemplateStyle,
  {
    label: string;
    description: string;
    primaryColor: string;
    accentColor: string;
    bgColor: string;
    textColor: string;
    fontFamily: FontOption;
    bgPattern: "circuit" | "dots" | "grid" | "solid";
  }
> = {
  "event-recap": {
    label: "Event Recap (STEM / Sekolah)",
    description: "Latar terang berpola, aksen biru-emas, lower-third resmi & ceria.",
    primaryColor: "#1d4ed8",
    accentColor: "#f59e0b",
    bgColor: "#f8fafc",
    textColor: "#0f172a",
    fontFamily: "Fredoka",
    bgPattern: "circuit",
  },
  "bold-modern": {
    label: "Bold Modern (Tech / Komunitas)",
    description: "Kontras tinggi, tipografi tegas, transisi cepat & dinamis.",
    primaryColor: "#7c3aed",
    accentColor: "#22d3ee",
    bgColor: "#09090b",
    textColor: "#f8fafc",
    fontFamily: "Space Grotesk",
    bgPattern: "grid",
  },
  "clean-minimal": {
    label: "Clean Minimal (Dokumentasi Rapi)",
    description: "Simpel, elegan, fokus ke video dengan teks bersih.",
    primaryColor: "#0f172a",
    accentColor: "#10b981",
    bgColor: "#ffffff",
    textColor: "#18181b",
    fontFamily: "Plus Jakarta Sans",
    bgPattern: "dots",
  },
  "vlog-overlay": {
    label: "Vlog Overlay (Intro di Atas Video)",
    description: "Judul 3-baris playful langsung di atas klip pembuka dengan warm light-leak.",
    primaryColor: "#006FB8",
    accentColor: "#38bdf8",
    bgColor: "#0f172a",
    textColor: "#ffffff",
    fontFamily: "Baloo 2",
    bgPattern: "solid",
  },
};

export function createDefaultConfig(scanned: ScannedProject): ReelProjectConfig {
  const prettyTitle = scanned.projectId
    .split(/[-_]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  return {
    projectId: scanned.projectId,
    fps: 30,
    width: 1080,
    height: 1920,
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
      title: prettyTitle || "Festival STEM 2026",
      subtitle: "Karya Inovasi & Dokumentasi",
      tagline: "Cipta Karya, Berdaya Bersama",
      badgeText: "",
      centerLogoSrc:
        scanned.images.find((img) =>
          /(?:^tengah|^center|^gear|^utama|logo[\s_-]*intro)/i.test(img.fileName)
        )?.src || "",
      topLogos: scanned.images
        .filter(
          (img) =>
            !/(?:^tengah|^center|^gear|^utama|logo[\s_-]*intro)/i.test(img.fileName)
        )
        .map((img) => img.src),
    },
    outro: {
      enabled: true,
      mode: "template",
      videoSrc: "",
      durationSec: 3,
      brandName: prettyTitle || "Dokumentasi Event",
      tagline: "Makes Learning & Creating Fun!",
      website: "www.example.com",
      instagram: "@event.id",
      youtube: "Event Channel",
    },
    watermark: {
      enabled: true,
      text: "",
      logoSrc: scanned.images[0]?.src ?? "",
      position: "top-right",
    },
    audio: {
      src: scanned.audios[0]?.src ?? "",
      volume: 0.7,
    },
    clips: scanned.videos.map((v, idx) => ({
      id: `clip-${idx + 1}-${Date.now()}`,
      fileName: v.fileName,
      src: v.src,
      startSec: 0,
      durationSec: 3,
      transition: idx === 0 ? "fade" : "slide-left",
      muted: true,
      volume: 0,
      fitMode: "cover",
      overlay: {
        type: idx === 0 ? "lower-third" : "none",
        title: idx === 0 ? "Pembukaan Acara" : "",
        subtitle: idx === 0 ? prettyTitle : "",
      },
    })),
  };
}

export function getClipDurationFrames(durationSec: number, fps: number): number {
  return Math.max(Math.round(fps * 0.5), Math.round(durationSec * fps));
}

export function getTransitionOverlapFrames(
  transition: string,
  clipDurationFrames: number
): number {
  if (transition === "cut") return 0;
  return Math.min(10, Math.floor(clipDurationFrames / 3));
}

export function calculateTotalFrames(config: ReelProjectConfig): number {
  const fps = config.fps || 30;
  let totalFrames = 0;

  if (config.intro.enabled) {
    totalFrames += Math.max(fps, Math.round(config.intro.durationSec * fps));
  }

  config.clips.forEach((clip, idx) => {
    const dur = getClipDurationFrames(clip.durationSec, fps);
    const overlap =
      idx > 0 || config.intro.enabled
        ? getTransitionOverlapFrames(clip.transition, dur)
        : 0;
    totalFrames = Math.max(0, totalFrames - overlap) + dur;
  });

  if (config.outro.enabled) {
    totalFrames += Math.max(fps, Math.round(config.outro.durationSec * fps));
  }

  return Math.max(fps * 2, totalFrames);
}

