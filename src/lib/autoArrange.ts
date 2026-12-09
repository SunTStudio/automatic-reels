import {
  OverlayType,
  ReelClip,
  ScannedProject,
  TransitionType,
} from "@/types/reel";

interface ParsedFileInfo {
  fileName: string;
  src: string;
  orderNum: number | null;
  category: "opening" | "broll" | "award" | "closing";
  overlayType: OverlayType;
  title: string;
  subtitle: string;
  durationSec: number;
}

const TRANSITIONS: TransitionType[] = ["light-bloom", "glass-wipe", "fade", "zoom-in", "slide-left"];

const UPPER_WORDS = new Set(["sd", "smp", "sma", "smk", "stem", "tk", "paud", "mc"]);

function stripExtension(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, "");
}

function smartTitleCase(raw: string): string {
  return raw
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((word) => {
      const lower = word.toLowerCase();
      if (UPPER_WORDS.has(lower)) return word.toUpperCase();
      // Preserve academic titles like S.Pd, M.Pd, S.E., M.M.
      if (word.includes(".")) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function isRawCameraFile(base: string): boolean {
  return /^(?:vid|img|pxl|dsc|mov|mvi|dcim|whatsapp\s*video|screen[_\s-]*recording|recording|clip|video|untitled)[_\s-]*\d*/i.test(
    base.trim()
  ) || /^\d+$/.test(base.trim());
}

export function parseVideoFileName(fileName: string, src: string): ParsedFileInfo {
  const base = stripExtension(fileName).trim();

  // Detect leading order number like "01_...", "1 ...", "02-..."
  const orderMatch = base.match(/^(\d{1,3})[\s_-]+(.*)$/);
  const orderNum = orderMatch ? parseInt(orderMatch[1], 10) : null;
  const rest = (orderMatch ? orderMatch[2] : base).trim();

  // If raw camera filename (e.g., VID_20261118_075749) -> pure B-roll footage without text
  if (isRawCameraFile(base) || isRawCameraFile(rest)) {
    return {
      fileName,
      src,
      orderNum,
      category: "broll",
      overlayType: "none",
      title: "",
      subtitle: "",
      durationSec: 2,
    };
  }

  let category: ParsedFileInfo["category"] = "broll";
  let overlayType: OverlayType = "none";
  let durationSec = 2.5;
  let title = "";
  let subtitle = "";

  const openingMatch = rest.match(/^(?:sambutan|pembukaan|opening|pidato)[\s_-]+(.*)$/i);
  const awardMatch = rest.match(/^(?:juara|award|pemenang|hadiah|penghargaan)[\s_-]*(.*)$/i);
  const closingMatch = rest.match(/^(?:penutup|closing|outro|akhir|foto\s*bersama)[\s_-]*(.*)$/i);
  const eventMatch = rest.match(
    /^(?:acara|sesi|kegiatan|perlombaan|lomba|pameran|workshop|seminar|final)[\s_-]+(.*)$/i
  );

  if (openingMatch) {
    category = "opening";
    overlayType = "lower-third";
    durationSec = 3.5;
    const textPart = openingMatch[1].trim();

    if (/\s+-\s+|\s*\|\s*/.test(textPart)) {
      const parts = textPart.split(/\s+-\s+|\s*\|\s*/);
      title = smartTitleCase(parts[0] || "");
      subtitle = smartTitleCase(parts.slice(1).join(" - "));
    } else {
      // Natural language: e.g. "kepala desa ngemplak bapak syamsul anan S.Pd"
      const personSplit = textPart.match(/^(.*?)\b(bapak|ibu|pak|bu|dr\.|drs\.|prof\.)\s+(.+)$/i);
      if (personSplit) {
        const rolePart = personSplit[1].trim();
        const personPart = `${personSplit[2]} ${personSplit[3]}`.trim();
        title = smartTitleCase(personPart);
        subtitle = smartTitleCase(rolePart || "Sambutan");
      } else {
        title = smartTitleCase(textPart);
        subtitle = "Sambutan";
      }
    }
  } else if (awardMatch) {
    category = "award";
    overlayType = "award-caption";
    durationSec = 3;
    const textPart = awardMatch[1].trim();
    if (/\s+-\s+|\s*\|\s*/.test(textPart)) {
      const parts = textPart.split(/\s+-\s+|\s*\|\s*/);
      title = smartTitleCase(parts[0] || "");
      subtitle = smartTitleCase(parts.slice(1).join(" - "));
    } else {
      title = "Penghargaan";
      subtitle = smartTitleCase(textPart || "Pemenang Lomba");
    }
  } else if (closingMatch) {
    category = "closing";
    overlayType = "title-banner";
    durationSec = 3.5;
    const textPart = closingMatch[1].trim();
    if (/\s+-\s+|\s*\|\s*/.test(textPart)) {
      const parts = textPart.split(/\s+-\s+|\s*\|\s*/);
      title = smartTitleCase(parts[0] || "");
      subtitle = smartTitleCase(parts.slice(1).join(" - "));
    } else {
      title = smartTitleCase(textPart);
    }
  } else if (eventMatch) {
    // e.g. "perlombaan robot tingkat sd" -> keep full phrase as readable title
    category = "broll";
    overlayType = "lower-third";
    durationSec = 3;
    title = smartTitleCase(rest);
  } else {
    // Any other descriptive custom filename (e.g. "demo roket air")
    category = "broll";
    overlayType = "lower-third";
    durationSec = 3;
    if (/\s+-\s+|\s*\|\s*/.test(rest)) {
      const parts = rest.split(/\s+-\s+|\s*\|\s*/);
      title = smartTitleCase(parts[0] || "");
      subtitle = smartTitleCase(parts.slice(1).join(" - "));
    } else {
      title = smartTitleCase(rest);
    }
  }

  return {
    fileName,
    src,
    orderNum,
    category,
    overlayType,
    title,
    subtitle,
    durationSec,
  };
}

export function autoArrangeLocal(
  scanned: ScannedProject,
  eventTitle?: string
): ReelClip[] {
  const parsed = scanned.videos.map((v) => parseVideoFileName(v.fileName, v.src));

  const numbered = parsed
    .filter((p) => p.orderNum !== null)
    .sort((a, b) => (a.orderNum ?? 0) - (b.orderNum ?? 0));

  const unnumbered = parsed.filter((p) => p.orderNum === null);

  let ordered: ParsedFileInfo[] = [];

  if (numbered.length > 0 && unnumbered.length === 0) {
    ordered = numbered;
  } else {
    const openings = parsed.filter((p) => p.category === "opening");
    const brolls = parsed.filter((p) => p.category === "broll");
    const awards = parsed.filter((p) => p.category === "award");
    const closings = parsed.filter((p) => p.category === "closing");

    ordered = [...openings, ...brolls, ...awards, ...closings];
  }

  return ordered.map((item, idx) => {
    const isClosingBanner = item.overlayType === "title-banner";
    const resolvedTitle =
      isClosingBanner && !item.title && eventTitle ? eventTitle : item.title;

    return {
      id: `clip-${idx + 1}-${Date.now()}`,
      fileName: item.fileName,
      src: item.src,
      startSec: 0,
      durationSec: item.durationSec,
      transition: idx === 0 ? "fade" : TRANSITIONS[idx % TRANSITIONS.length],
      muted: true,
      volume: 0,
      fitMode: "cover",
      overlay: {
        type: item.overlayType,
        title: resolvedTitle,
        subtitle: item.subtitle,
      },
    };
  });
}
