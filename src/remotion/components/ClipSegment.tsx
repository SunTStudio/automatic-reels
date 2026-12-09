import React from "react";
import {
  Easing,
  interpolate,
  OffthreadVideo,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { ReelClip, ReelTheme } from "../../types/reel";

export const ClipSegment: React.FC<{
  clip: ReelClip;
  theme: ReelTheme;
  durationInFrames: number;
  hideOverlay?: boolean;
}> = ({ clip, theme, durationInFrames, hideOverlay }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const transFrames = Math.min(18, Math.floor(durationInFrames / 3));

  // Transition animations (soft & smooth easing)
  let opacity = 1;
  let translateX = 0;
  let scale = 1;
  let clipPath = "inset(0% 0% 0% 0%)";
  let motionBlurPx = 0;
  let flashOpacity = 0;
  let lightBloomOpacity = 0;
  let glassWipePct = -1;

  if (clip.transition === "fade") {
    opacity = interpolate(frame, [0, transFrames], [0, 1], {
      easing: Easing.inOut(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  } else if (clip.transition === "slide-left") {
    const progress = spring({
      frame,
      fps,
      config: { damping: 24, stiffness: 90, mass: 1.1 },
    });
    translateX = interpolate(progress, [0, 1], [1080, 0]);
    opacity = interpolate(progress, [0, 0.25], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    motionBlurPx = interpolate(progress, [0, 0.65, 1], [4, 1.5, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  } else if (clip.transition === "zoom-in") {
    const progress = interpolate(frame, [0, transFrames], [0, 1], {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    scale = interpolate(progress, [0, 1], [1.08, 1]);
    opacity = interpolate(frame, [0, Math.max(1, Math.round(transFrames * 0.75))], [0, 1], {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  } else if (clip.transition === "wipe") {
    const wipeFrames = Math.min(16, transFrames);
    const pct = interpolate(frame, [0, wipeFrames], [100, 0], {
      easing: Easing.inOut(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    clipPath = `inset(0% ${pct}% 0% 0%)`;
    opacity = interpolate(frame, [0, Math.max(1, Math.round(wipeFrames * 0.6))], [0.2, 1], {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  } else if (clip.transition === "flash") {
    flashOpacity = interpolate(frame, [0, 4, transFrames], [0.55, 0.4, 0], {
      easing: Easing.out(Easing.quad),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  } else if (clip.transition === "light-bloom") {
    opacity = interpolate(frame, [0, Math.max(1, Math.round(transFrames * 0.65))], [0.15, 1], {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    scale = interpolate(frame, [0, transFrames], [1.04, 1], {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    lightBloomOpacity = interpolate(frame, [0, 5, transFrames], [0.85, 0.65, 0], {
      easing: Easing.out(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  } else if (clip.transition === "glass-wipe") {
    const wipeFrames = Math.min(18, transFrames);
    const pct = interpolate(frame, [0, wipeFrames], [100, 0], {
      easing: Easing.inOut(Easing.cubic),
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    clipPath = `inset(0% ${pct}% 0% 0%)`;
    glassWipePct = frame <= wipeFrames ? 100 - pct : -1;
  }

  // Overlay animation
  const overlaySpring = spring({
    frame: frame - 6,
    fps,
    config: { damping: 16, stiffness: 140 },
  });
  const overlayY = interpolate(overlaySpring, [0, 1], [50, 0]);

  const startFromFrame = Math.max(0, Math.round(clip.startSec * fps));

  const colorFilterCss =
    theme.colorFilter === "bright"
      ? "brightness(1.07) contrast(1.06) saturate(1.1)"
      : theme.colorFilter === "warm"
      ? "brightness(1.04) contrast(1.05) sepia(0.12) saturate(1.15)"
      : theme.colorFilter === "cool"
      ? "brightness(1.03) contrast(1.07) hue-rotate(-6deg) saturate(1.08)"
      : theme.colorFilter === "cinematic"
      ? "contrast(1.12) saturate(0.94) brightness(0.98)"
      : undefined;

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        backgroundColor: "transparent",
        opacity,
        transform: `translateX(${translateX}px) scale(${scale})`,
        clipPath,
        filter: motionBlurPx > 0.2 ? `blur(${motionBlurPx.toFixed(1)}px)` : undefined,
        fontFamily: `"${theme.clipFontFamily || "Plus Jakarta Sans"}", sans-serif`,
      }}
    >
      {clip.fitMode === "contain-blur" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: `radial-gradient(circle at center, ${theme.primaryColor}44 0%, #09090b 80%)`,
          }}
        />
      )}

      <OffthreadVideo
        src={clip.src}
        startFrom={startFromFrame}
        muted={clip.muted}
        volume={clip.muted ? 0 : (clip.volume || 1)}
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          objectFit: clip.fitMode === "contain-blur" ? "contain" : "cover",
          filter: colorFilterCss,
        }}
      />

      {/* Flash / Light Leak Overlay */}
      {flashOpacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at center, rgba(255,250,220,1) 0%, rgba(255,255,255,0.95) 100%)",
            opacity: flashOpacity,
            pointerEvents: "none",
            zIndex: 40,
          }}
        />
      )}

      {lightBloomOpacity > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 25% 25%, rgba(255, 255, 255, 0.92) 0%, rgba(254, 240, 138, 0.72) 40%, rgba(251, 146, 60, 0.35) 100%)",
            opacity: lightBloomOpacity,
            mixBlendMode: "screen",
            pointerEvents: "none",
            zIndex: 40,
          }}
        />
      )}

      {glassWipePct >= 0 && (
        <div
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `${Math.max(-18, glassWipePct - 18)}%`,
            width: "22%",
            background:
              "linear-gradient(90deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.38) 50%, rgba(255,255,255,0.12) 100%)",
            backdropFilter: "blur(14px)",
            borderRight: "2px solid rgba(255,255,255,0.55)",
            pointerEvents: "none",
            zIndex: 40,
          }}
        />
      )}

      {/* Lower-third (Label opsional, Nama & Jabatan pembicara) */}
      {!hideOverlay &&
        clip.overlay.type === "lower-third" &&
        (clip.overlay.eyebrow || clip.overlay.title || clip.overlay.subtitle) && (
          <div
            style={{
              position: "absolute",
              bottom: 330,
              left: 48,
              right: 80,
              display: "flex",
              alignItems: "stretch",
              transform: `translateY(${overlayY}px)`,
              opacity: overlaySpring,
            }}
          >
            <div
              style={{
                width: 14,
                backgroundColor: theme.primaryColor,
                borderRadius: "8px 0 0 8px",
              }}
            />
            <div
              style={{
                backgroundColor: "rgba(255, 255, 255, 0.92)",
                backdropFilter: "blur(10px)",
                padding: "20px 32px",
                borderRadius: "0 16px 16px 0",
                boxShadow: "0 10px 30px rgba(0,0,0,0.28)",
                flex: 1,
              }}
            >
              {clip.overlay.eyebrow && (
                <div
                  style={{
                    fontSize: Math.max(18, theme.subtitleSize - 14),
                    fontWeight: 700,
                    color: theme.primaryColor,
                    textTransform: "uppercase",
                    letterSpacing: 1.2,
                    marginBottom: 4,
                  }}
                >
                  {clip.overlay.eyebrow}
                </div>
              )}
              {clip.overlay.title && (
                <div
                  style={{
                    fontSize: theme.subtitleSize + 2,
                    fontWeight: 800,
                    color: "#0f172a",
                    lineHeight: 1.2,
                  }}
                >
                  {clip.overlay.title}
                </div>
              )}
              {clip.overlay.subtitle && (
                <div
                  style={{
                    marginTop: 6,
                    fontSize: Math.max(22, theme.subtitleSize - 10),
                    fontWeight: 600,
                    color: "#334155",
                    lineHeight: 1.3,
                  }}
                >
                  {clip.overlay.subtitle}
                </div>
              )}
            </div>
          </div>
        )}

      {/* Award Caption (Kategori & Juara di bawah tengah) */}
      {!hideOverlay &&
        clip.overlay.type === "award-caption" &&
        (clip.overlay.eyebrow || clip.overlay.title || clip.overlay.subtitle) && (
          <div
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              right: 0,
              padding: "140px 48px 250px",
              background:
                "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.45) 60%, transparent 100%)",
              textAlign: "center",
              transform: `translateY(${overlayY}px)`,
              opacity: overlaySpring,
            }}
          >
            {clip.overlay.eyebrow && (
              <div
                style={{
                  fontSize: Math.max(20, theme.subtitleSize - 12),
                  fontWeight: 700,
                  color: "#e2e8f0",
                  textTransform: "uppercase",
                  letterSpacing: 1.5,
                  marginBottom: 4,
                  textShadow: "0 2px 8px rgba(0,0,0,0.8)",
                }}
              >
                {clip.overlay.eyebrow}
              </div>
            )}
            {clip.overlay.title && (
              <div
                style={{
                  fontSize: Math.max(26, theme.subtitleSize - 6),
                  fontWeight: 700,
                  color: theme.accentColor,
                  textShadow: "0 2px 10px rgba(0,0,0,0.8)",
                }}
              >
                {clip.overlay.title}
              </div>
            )}
            {clip.overlay.subtitle && (
              <div
                style={{
                  marginTop: 8,
                  fontSize: theme.subtitleSize + 4,
                  fontWeight: 800,
                  color: "#ffffff",
                  textShadow: "0 3px 14px rgba(0,0,0,0.9)",
                }}
              >
                {clip.overlay.subtitle}
              </div>
            )}
          </div>
        )}

      {/* Title Banner (Judul acara & tagline, cocok untuk penutup) */}
      {!hideOverlay &&
        clip.overlay.type === "title-banner" &&
        (clip.overlay.title || clip.overlay.subtitle) && (
          <>
            {clip.overlay.title && (
              <div
                style={{
                  position: "absolute",
                  top: 210,
                  left: 48,
                  right: 48,
                  textAlign: "center",
                  fontSize: theme.titleSize - 12,
                  fontWeight: 800,
                  color: "#ffffff",
                  textShadow: "0 4px 20px rgba(0,0,0,0.85)",
                  opacity: overlaySpring,
                }}
              >
                {clip.overlay.title}
              </div>
            )}
            {clip.overlay.subtitle && (
              <div
                style={{
                  position: "absolute",
                  bottom: 240,
                  left: "50%",
                  transform: `translate(-50%, ${overlayY}px)`,
                  backgroundColor: theme.primaryColor,
                  color: "#ffffff",
                  padding: "16px 40px",
                  borderRadius: 18,
                  fontSize: theme.subtitleSize,
                  fontWeight: 700,
                  whiteSpace: "nowrap",
                  boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
                  opacity: overlaySpring,
                }}
              >
                {clip.overlay.subtitle}
              </div>
            )}
          </>
        )}
    </div>
  );
};

