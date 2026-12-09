export type FontOption =
  | "Plus Jakarta Sans"
  | "Poppins"
  | "Montserrat"
  | "Fredoka"
  | "Baloo 2"
  | "Space Grotesk"
  | "Outfit"
  | "Inter"
  | "Bebas Neue";

export type TemplateStyle = "event-recap" | "bold-modern" | "clean-minimal" | "vlog-overlay";

export type BgPattern = "circuit" | "dots" | "grid" | "solid";

export type ColorFilterPreset = "none" | "bright" | "warm" | "cool" | "cinematic";

export type TransitionType =
  | "cut"
  | "fade"
  | "slide-left"
  | "zoom-in"
  | "wipe"
  | "flash"
  | "light-bloom"
  | "glass-wipe";

export type OverlayType = "none" | "lower-third" | "award-caption" | "title-banner";

export type FitMode = "cover" | "contain-blur";

export interface ClipOverlay {
  type: OverlayType;
  eyebrow?: string;
  title: string;
  subtitle: string;
}

export interface ReelClip {
  id: string;
  fileName: string;
  src: string;
  startSec: number;
  durationSec: number;
  transition: TransitionType;
  muted: boolean;
  volume: number;
  fitMode: FitMode;
  overlay: ClipOverlay;
}

export interface ReelTheme {
  templateStyle: TemplateStyle;
  fontFamily: FontOption; // Font untuk Intro & Outro
  clipFontFamily?: FontOption; // Font formal untuk teks di dalam video
  titleSize: number; // px relative to 1080x1920 canvas
  subtitleSize: number;
  primaryColor: string;
  accentColor: string;
  bgColor: string;
  textColor: string;
  bgPattern: BgPattern;
  colorFilter?: ColorFilterPreset;
}

export interface ReelIntro {
  enabled: boolean;
  mode?: "template" | "video";
  videoSrc?: string;
  bgClipSrc?: string;
  bgClipStartSec?: number;
  durationSec: number;
  title: string;
  subtitle: string;
  tagline: string;
  badgeText: string;
  centerLogoSrc?: string;
  topLogos?: string[];
  bgImageSrc?: string;
  bottomLeftImageSrc?: string;
  bottomRightImageSrc?: string;
}

export interface ReelOutro {
  enabled: boolean;
  mode?: "template" | "video";
  videoSrc?: string;
  bgClipSrc?: string;
  bgClipStartSec?: number;
  durationSec: number;
  brandName: string;
  tagline: string;
  website: string;
  instagram: string;
  youtube: string;
}

export interface ReelWatermark {
  enabled: boolean;
  text: string;
  logoSrc: string;
  position: "top-right" | "top-left" | "bottom-right";
}

export interface ReelAudio {
  src: string;
  volume: number;
}

export interface VoSegment {
  id: string;
  text: string;
  audioSrc: string;
  startSec: number;
  durationSec: number;
}

export interface ReelProjectConfig {
  projectId: string;
  fps: number;
  width: number;
  height: number;
  theme: ReelTheme;
  intro: ReelIntro;
  outro: ReelOutro;
  watermark: ReelWatermark;
  audio: ReelAudio;
  voSegments?: VoSegment[];
  clips: ReelClip[];
}

export interface ScannedProject {
  projectId: string;
  videoCount: number;
  videos: {
    fileName: string;
    src: string;
    sizeBytes: number;
  }[];
  audios: {
    fileName: string;
    src: string;
  }[];
  images: {
    fileName: string;
    src: string;
  }[];
  hasSavedConfig: boolean;
  updatedAt?: string;
}

