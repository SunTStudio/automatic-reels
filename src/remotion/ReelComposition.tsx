import React from "react";
import { Audio, interpolate, Sequence } from "remotion";
import { ReelProjectConfig } from "../types/reel";
import {
  FONT_OPTIONS,
  getClipDurationFrames,
  getTransitionOverlapFrames,
} from "../lib/defaultConfig";
import { IntroSlide } from "./components/IntroSlide";
import { OutroSlide } from "./components/OutroSlide";
import { ClipSegment } from "./components/ClipSegment";

export const ReelComposition: React.FC<{ config: ReelProjectConfig }> = ({
  config,
}) => {
  const fps = config.fps || 30;
  const introFontMeta = FONT_OPTIONS.find(
    (f) => f.value === config.theme.fontFamily
  );
  const clipFontName = config.theme.clipFontFamily || "Plus Jakarta Sans";
  const clipFontMeta = FONT_OPTIONS.find((f) => f.value === clipFontName);

  const fontQueries = Array.from(
    new Set([
      introFontMeta?.googleFont ?? "Fredoka:wght@500;600;700",
      clipFontMeta?.googleFont ?? "Plus+Jakarta+Sans:wght@400;600;700;800",
    ])
  );

  const isOverlayIntro =
    config.intro.enabled &&
    config.intro.mode !== "video" &&
    config.theme.templateStyle === "vlog-overlay" &&
    config.clips.length > 0;

  let currentFrame = 0;

  const introFrames = config.intro.enabled
    ? Math.max(fps, Math.round(config.intro.durationSec * fps))
    : 0;
  const introStart = currentFrame;
  currentFrame += introFrames;

  const clipSequences = config.clips.map((clip, idx) => {
    const dur = getClipDurationFrames(clip.durationSec, fps);
    const overlap =
      idx > 0 || config.intro.enabled
        ? getTransitionOverlapFrames(clip.transition, dur)
        : 0;
    const start = Math.max(0, currentFrame - overlap);
    currentFrame = start + dur;
    return { clip, start, dur };
  });

  const outroFrames = config.outro.enabled
    ? Math.max(fps, Math.round(config.outro.durationSec * fps))
    : 0;
  const outroStart = currentFrame;
  const totalCompFrames = Math.max(fps * 2, outroStart + outroFrames);
  const premountFrames = Math.round(fps * 0.75);

  const getBgmVolume = (frame: number): number => {
    const baseVol = config.audio.volume ?? 0.7;
    if (baseVol <= 0) return 0;

    // 1. Fade-out during the last 2 seconds
    const fadeFrames = Math.min(fps * 2, Math.floor(totalCompFrames / 3));
    const fadeStart = Math.max(0, totalCompFrames - fadeFrames);
    const fadeMult =
      fadeFrames > 0
        ? interpolate(frame, [fadeStart, totalCompFrames], [1, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })
        : 1;

    // 2. Auto-ducking when any unmuted clip OR VO segment is active
    let duckMult = 1;
    const ramp = Math.min(8, Math.floor(fps * 0.3));
    const applyDuckWindow = (winStart: number, winEnd: number) => {
      if (frame >= winStart - ramp && frame <= winEnd + ramp) {
        if (frame < winStart) {
          duckMult = Math.min(
            duckMult,
            interpolate(frame, [winStart - ramp, winStart], [1, 0.22], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            })
          );
        } else if (frame > winEnd) {
          duckMult = Math.min(
            duckMult,
            interpolate(frame, [winEnd, winEnd + ramp], [0.22, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            })
          );
        } else {
          duckMult = Math.min(duckMult, 0.22);
        }
      }
    };
    for (const seq of clipSequences) {
      if (!seq.clip.muted && (seq.clip.volume ?? 1) > 0) {
        applyDuckWindow(seq.start, seq.start + seq.dur);
      }
    }
    for (const vo of config.voSegments || []) {
      const voStart = Math.round(vo.startSec * fps);
      const voEnd = voStart + Math.max(1, Math.round(vo.durationSec * fps));
      applyDuckWindow(voStart, voEnd);
    }

    return baseVol * fadeMult * duckMult;
  };

  const watermarkPosStyle: React.CSSProperties =
    config.watermark.position === "top-left"
      ? { top: 44, left: 44 }
      : config.watermark.position === "bottom-right"
      ? { bottom: 44, right: 44 }
      : { top: 44, right: 44 };

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        backgroundColor: "#000",
        fontFamily: `"${config.theme.fontFamily}", sans-serif`,
      }}
    >
      {/* Load selected Google Fonts (Intro/Outro + Clip Overlay) */}
      <style>
        {fontQueries
          .map((q) => `@import url('https://fonts.googleapis.com/css2?family=${q}&display=swap');`)
          .join("\n")}
      </style>

      {/* Background Music with Auto Fade-Out & Auto-Ducking */}
      {config.audio.src && (
        <Audio src={config.audio.src} volume={getBgmVolume} />
      )}

      {/* Intro (slide mode renders before clips; vlog-overlay renders on top of opening footage) */}
      {config.intro.enabled && !isOverlayIntro && (
        <Sequence from={introStart} durationInFrames={introFrames}>
          <IntroSlide
            intro={config.intro}
            theme={config.theme}
            logoSrc={config.watermark.logoSrc || undefined}
          />
        </Sequence>
      )}

      {/* Video Clips */}
      {clipSequences.map(({ clip, start, dur }) => (
        <Sequence
          key={clip.id}
          from={start}
          durationInFrames={dur}
          premountFor={premountFrames}
        >
          <ClipSegment
            clip={clip}
            theme={config.theme}
            durationInFrames={dur}
          />
        </Sequence>
      ))}

      {/* Vlog Overlay Intro (uses AI-chosen intro background clip or clips[0], then replays full clips with overlays after intro) */}
      {config.intro.enabled && isOverlayIntro && (
        <>
          <Sequence from={0} durationInFrames={introFrames} premountFor={premountFrames}>
            <ClipSegment
              clip={
                config.intro.bgClipSrc
                  ? {
                      ...(config.clips.find((c) => c.src === config.intro.bgClipSrc) || config.clips[0]),
                      src: config.intro.bgClipSrc,
                      startSec: config.intro.bgClipStartSec ?? 0,
                      transition: "fade",
                    }
                  : config.clips[0]
              }
              theme={config.theme}
              durationInFrames={introFrames}
              hideOverlay
            />
          </Sequence>
          <Sequence from={0} durationInFrames={introFrames} style={{ zIndex: 40, pointerEvents: "none" }}>
            <IntroSlide
              intro={config.intro}
              theme={config.theme}
              logoSrc={config.watermark.logoSrc || undefined}
            />
          </Sequence>
        </>
      )}

      {/* Persistent Watermark during clips (only when logo or text is present) */}
      {config.watermark.enabled &&
        clipSequences.length > 0 &&
        ((config.intro.topLogos && config.intro.topLogos.length > 0) ||
          Boolean(config.watermark.logoSrc) ||
          Boolean(config.watermark.text?.trim())) && (
        <Sequence
          from={introFrames}
          durationInFrames={Math.max(1, outroStart - introFrames)}
        >
          <div
            style={{
              position: "absolute",
              ...watermarkPosStyle,
              zIndex: 50,
              display: "flex",
              alignItems: "center",
              gap: 18,
              backgroundColor:
                config.intro.topLogos && config.intro.topLogos.length > 0
                  ? "transparent"
                  : "rgba(255,255,255,0.88)",
              backdropFilter:
                config.intro.topLogos && config.intro.topLogos.length > 0
                  ? undefined
                  : "blur(8px)",
              padding:
                config.intro.topLogos && config.intro.topLogos.length > 0
                  ? 0
                  : "10px 18px",
              borderRadius: 16,
              boxShadow:
                config.intro.topLogos && config.intro.topLogos.length > 0
                  ? "none"
                  : "0 6px 20px rgba(0,0,0,0.2)",
            }}
          >
            {config.intro.topLogos && config.intro.topLogos.length > 0 ? (
              config.intro.topLogos.map((src, idx) => (
                <img
                  key={`wm-${src}-${idx}`}
                  src={src}
                  alt={`Logo ${idx + 1}`}
                  style={{
                    height: 122,
                    maxWidth: 280,
                    objectFit: "contain",
                    filter: "drop-shadow(0 2px 8px rgba(0,0,0,0.45))",
                  }}
                />
              ))
            ) : (
              <>
                {config.watermark.logoSrc && (
                  <img
                    src={config.watermark.logoSrc}
                    alt="Watermark"
                    style={{ height: 42, objectFit: "contain" }}
                  />
                )}
                {config.watermark.text && (
                  <span
                    style={{
                      fontSize: 24,
                      fontWeight: 800,
                      color: config.theme.primaryColor,
                      fontFamily: `"${config.theme.fontFamily}", sans-serif`,
                    }}
                  >
                    {config.watermark.text}
                  </span>
                )}
              </>
            )}
          </div>
        </Sequence>
      )}

      {/* Synced Voiceover (VO) + Subtitles from caption.txt (strictly between intro and outro) */}
      {(config.voSegments || []).map((vo) => {
        const minStart = config.intro.enabled ? introFrames : 0;
        const maxEnd = config.outro.enabled ? outroStart : totalCompFrames;
        const voStart = Math.max(minStart, Math.round(vo.startSec * fps));
        if (voStart >= maxEnd) return null;
        const voDur = Math.min(
          Math.max(1, Math.round(vo.durationSec * fps)),
          maxEnd - voStart
        );
        return (
          <Sequence
            key={vo.id}
            from={voStart}
            durationInFrames={voDur}
            style={{ zIndex: 45, pointerEvents: "none" }}
          >
            {vo.audioSrc && <Audio src={vo.audioSrc} volume={1} />}
            {vo.text && (
              <div
                style={{
                  position: "absolute",
                  bottom: 110,
                  left: 64,
                  right: 64,
                  display: "flex",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <div
                  style={{
                    backgroundColor: "rgba(15, 23, 42, 0.78)",
                    backdropFilter: "blur(8px)",
                    color: "#ffffff",
                    fontFamily: `"${clipFontName}", "Plus Jakarta Sans", sans-serif`,
                    fontSize: 34,
                    fontWeight: 700,
                    lineHeight: 1.3,
                    textAlign: "center",
                    padding: "12px 24px",
                    borderRadius: 18,
                    boxShadow: "0 8px 24px rgba(0,0,0,0.35)",
                    maxWidth: 920,
                  }}
                >
                  {vo.text}
                </div>
              </div>
            )}
          </Sequence>
        );
      })}

      {/* Outro */}
      {config.outro.enabled && (
        <Sequence from={outroStart} durationInFrames={outroFrames}>
          <OutroSlide
            outro={config.outro}
            theme={config.theme}
            logoSrc={config.watermark.logoSrc || undefined}
          />
        </Sequence>
      )}
    </div>
  );
};

