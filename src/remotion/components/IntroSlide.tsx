import React from "react";
import { interpolate, OffthreadVideo, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ReelIntro, ReelTheme } from "../../types/reel";
import { PatternBackground } from "./PatternBackground";

function splitBalancedTitleLines(raw: string): string[] {
  const cleaned = raw.trim();
  if (!cleaned) return [""];
  if (cleaned.includes("\n")) {
    return cleaned
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 2);
  }
  const words = cleaned.split(/\s+/);
  if (words.length <= 1) return [cleaned];
  if (words.length === 2 && cleaned.length <= 12) return [cleaned];

  let bestIdx = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const left = words.slice(0, i).join(" ");
    const right = words.slice(i).join(" ");
    const diff = Math.abs(left.length - right.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return [words.slice(0, bestIdx).join(" "), words.slice(bestIdx).join(" ")];
}

function fitLineFontSize(line: string, targetWidthPx: number): number {
  const len = Math.max(3, line.length);
  // Baloo 2 bold average glyph width ~0.56em
  const estimated = Math.round(targetWidthPx / (len * 0.56));
  return Math.max(64, Math.min(240, estimated));
}

export const IntroSlide: React.FC<{
  intro: ReelIntro;
  theme: ReelTheme;
  logoSrc?: string;
}> = ({ intro, theme, logoSrc }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  if (intro.mode === "video" && intro.videoSrc) {
    return (
      <div style={{ width: "100%", height: "100%", backgroundColor: "#000" }}>
        <OffthreadVideo
          src={intro.videoSrc}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </div>
    );
  }

  if (theme.templateStyle === "vlog-overlay") {
    const enterSpring = spring({
      frame: frame - 4,
      fps,
      config: { damping: 14, stiffness: 110, mass: 0.9 },
    });
    const fadeOutStart = Math.max(10, durationInFrames - 12);
    const exitOpacity = interpolate(frame, [fadeOutStart, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const flareOpacity = interpolate(frame, [0, 12, durationInFrames], [0.15, 0.55, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    const sparklePulse = interpolate(frame % 24, [0, 12, 24], [0.7, 1.15, 0.7]);
    const textScale = interpolate(enterSpring, [0, 1], [0.82, 1]);
    const textY = interpolate(enterSpring, [0, 1], [28, 0]);
    const eyebrowText = (intro.badgeText || intro.subtitle || "Nama Kegiatan").trim();
    const taglineText = (intro.tagline || "Vlog moment").trim();
    const titleLines = splitBalancedTitleLines(intro.title || "");
    const targetTitleWidth =
      theme.titleSize && theme.titleSize !== 74
        ? Math.max(640, Math.min(860, Math.round(theme.titleSize * 7)))
        : 760;
    const subSize = Math.max(44, Math.round((theme.subtitleSize || 38) * 1.18));
    const mainTitleColor = theme.primaryColor || "#006FB8";

    return (
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "120px 64px",
          textAlign: "center",
          fontFamily: `"${theme.fontFamily}", "Baloo 2", "Fredoka", sans-serif`,
          opacity: exitOpacity,
          pointerEvents: "none",
        }}
      >
        {/* Warm sun flare / light-leak */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 82% 16%, rgba(253, 224, 71, 0.42) 0%, rgba(251, 146, 60, 0.22) 28%, rgba(0, 0, 0, 0.28) 72%, rgba(0, 0, 0, 0.42) 100%)",
            opacity: flareOpacity + 0.45,
          }}
        />

        <div
          style={{
            position: "relative",
            zIndex: 2,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 10,
            transform: `translateY(${textY}px) scale(${textScale})`,
            opacity: enterSpring,
          }}
        >
          {eyebrowText && (
            <div
              style={{
                fontSize: subSize,
                fontWeight: 700,
                fontStyle: "italic",
                color: "#ffffff",
                letterSpacing: "0.01em",
                WebkitTextStroke: "4px rgba(15, 23, 42, 0.55)",
                paintOrder: "stroke fill",
                textShadow: "0 4px 14px rgba(0,0,0,0.45)",
              }}
            >
              {eyebrowText}
            </div>
          )}

          <div style={{ position: "relative", display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            {titleLines.map((line, idx) => {
              const lineSize = fitLineFontSize(line, targetTitleWidth);
              const strokeW = Math.max(11, Math.round(lineSize * 0.13));
              return (
                <div
                  key={`vlog-title-line-${idx}`}
                  style={{
                    fontSize: lineSize,
                    fontWeight: 800,
                    lineHeight: 0.98,
                    color: mainTitleColor,
                    WebkitTextStroke: `${strokeW}px #ffffff`,
                    paintOrder: "stroke fill",
                    filter: "drop-shadow(0 8px 20px rgba(0,0,0,0.48))",
                    whiteSpace: "nowrap",
                  }}
                >
                  {line}
                </div>
              );
            })}

            {/* Corner sparkle */}
            <svg
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="#ffffff"
              style={{
                position: "absolute",
                right: -18,
                bottom: 8,
                transform: `scale(${sparklePulse})`,
                filter: "drop-shadow(0 0 10px rgba(253,224,71,0.95))",
              }}
            >
              <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
            </svg>
          </div>

          {taglineText && (
            <div
              style={{
                marginTop: 6,
                fontSize: subSize,
                fontWeight: 700,
                fontStyle: "italic",
                color: "#ffffff",
                WebkitTextStroke: "4px rgba(15, 23, 42, 0.55)",
                paintOrder: "stroke fill",
                textShadow: "0 4px 14px rgba(0,0,0,0.45)",
              }}
            >
              {taglineText}
            </div>
          )}
        </div>
      </div>
    );
  }

  const topBarSpring = spring({
    frame: frame - 2,
    fps,
    config: { damping: 16, stiffness: 120 },
  });

  const titleSpring = spring({
    frame: frame - 8,
    fps,
    config: { damping: 12, stiffness: 130 },
  });

  const centerSpring = spring({
    frame: frame - 18,
    fps,
    config: { damping: 11, stiffness: 120 },
  });

  const taglineSpring = spring({
    frame: frame - 28,
    fps,
    config: { damping: 14, stiffness: 130 },
  });

  const titleScale = interpolate(titleSpring, [0, 1], [0.75, 1]);
  const centerScale = interpolate(centerSpring, [0, 1], [0.5, 1]);
  const centerRotate = interpolate(centerSpring, [0, 1], [-18, 0]);
  const taglineY = interpolate(taglineSpring, [0, 1], [50, 0]);
  const topLogosY = interpolate(topBarSpring, [0, 1], [-40, 0]);

  const topLogos =
    intro.topLogos && intro.topLogos.length > 0
      ? intro.topLogos
      : logoSrc
      ? [logoSrc]
      : [];

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "160px 56px 140px",
        textAlign: "center",
        fontFamily: `"${theme.fontFamily}", sans-serif`,
      }}
    >
      <PatternBackground theme={theme} />

      {intro.bgImageSrc && (
        <img
          src={intro.bgImageSrc}
          alt="Intro Background"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            objectFit: "cover",
            zIndex: 1,
          }}
        />
      )}

      {intro.bottomLeftImageSrc && (
        <img
          src={intro.bottomLeftImageSrc}
          alt="Bottom Left"
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            maxWidth: 360,
            maxHeight: 380,
            objectFit: "contain",
            zIndex: 15,
            transform: `translateY(${taglineY}px)`,
            opacity: taglineSpring,
          }}
        />
      )}

      {intro.bottomRightImageSrc && (
        <img
          src={intro.bottomRightImageSrc}
          alt="Bottom Right"
          style={{
            position: "absolute",
            bottom: 0,
            right: 0,
            maxWidth: 360,
            maxHeight: 380,
            objectFit: "contain",
            zIndex: 15,
            transform: `translateY(${taglineY}px)`,
            opacity: taglineSpring,
          }}
        />
      )}

      {/* Top-Right Partner / PT / Dinas Logos */}
      {topLogos.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: 44,
            right: 44,
            zIndex: 20,
            display: "flex",
            alignItems: "center",
            gap: 18,
            transform: `translateY(${topLogosY}px)`,
            opacity: topBarSpring,
          }}
        >
          {topLogos.map((src, idx) => (
            <img
              key={`${src}-${idx}`}
              src={src}
              alt={`Partner Logo ${idx + 1}`}
              style={{
                height: 122,
                maxWidth: 280,
                objectFit: "contain",
              }}
            />
          ))}
        </div>
      )}

      {/* Main Centered Content */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 44,
          maxWidth: 940,
          width: "100%",
        }}
      >
        {/* Optional Badge */}
        {intro.badgeText && (
          <div
            style={{
              backgroundColor: theme.accentColor,
              color: "#ffffff",
              padding: "10px 28px",
              borderRadius: 999,
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: 2,
              textTransform: "uppercase",
              opacity: titleSpring,
            }}
          >
            {intro.badgeText}
          </div>
        )}

        {/* Event Title with colorful splash accent */}
        <div
          style={{
            position: "relative",
            transform: `scale(${titleScale})`,
            opacity: titleSpring,
          }}
        >
          {/* Decorative 3-drop splash like Festival STEM */}
          <svg
            width="64"
            height="64"
            viewBox="0 0 64 64"
            style={{ position: "absolute", top: -38, right: -36 }}
          >
            <ellipse cx="18" cy="30" rx="6" ry="14" transform="rotate(-15 18 30)" fill="#dc2626" />
            <ellipse cx="34" cy="24" rx="5" ry="13" transform="rotate(18 34 24)" fill="#facc15" />
            <ellipse cx="44" cy="40" rx="6" ry="14" transform="rotate(52 44 40)" fill="#22c55e" />
          </svg>
          <h1
            style={{
              margin: 0,
              fontSize: theme.titleSize + 6,
              fontWeight: 800,
              lineHeight: 1.15,
              color: theme.primaryColor,
              whiteSpace: "pre-line",
            }}
          >
            {intro.title}
          </h1>
        </div>

        {/* Center Emblem / Uploaded Logo */}
        <div
          style={{
            transform: `scale(${centerScale}) rotate(${centerRotate}deg)`,
            opacity: centerSpring,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 340,
          }}
        >
          {intro.centerLogoSrc ? (
            <img
              src={intro.centerLogoSrc}
              alt="Center Logo"
              style={{
                maxWidth: 640,
                maxHeight: 520,
                objectFit: "contain",
                filter: "drop-shadow(0 16px 30px rgba(0,0,0,0.12))",
              }}
            />
          ) : (
            <div
              style={{
                position: "relative",
                width: 560,
                height: 560,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {/* Animated Gear Emblem */}
              <svg
                width="560"
                height="560"
                viewBox="0 0 200 200"
                style={{
                  position: "absolute",
                  inset: 0,
                  filter: "drop-shadow(0 14px 28px rgba(0,0,0,0.12))",
                }}
              >
                <g transform="translate(100,100)">
                  {Array.from({ length: 12 }).map((_, i) => (
                    <rect
                      key={i}
                      x="-12"
                      y="-94"
                      width="24"
                      height="24"
                      rx="4"
                      fill={theme.accentColor}
                      transform={`rotate(${i * 30})`}
                    />
                  ))}
                  <circle r="78" fill={theme.accentColor} />
                  <circle r="64" fill={theme.bgColor} />
                </g>
              </svg>
              <div
                style={{
                  position: "relative",
                  zIndex: 2,
                  maxWidth: 320,
                  fontSize: theme.subtitleSize + 8,
                  fontWeight: 800,
                  color: theme.primaryColor,
                  lineHeight: 1.2,
                }}
              >
                {intro.subtitle || "Karya Inovasi"}
              </div>
            </div>
          )}
        </div>

        {/* Tagline Pill */}
        {intro.tagline && (
          <div
            style={{
              backgroundColor: "#991b1b",
              border: `5px solid ${theme.accentColor}`,
              color: "#ffffff",
              padding: "16px 46px",
              borderRadius: 999,
              fontSize: theme.subtitleSize,
              fontWeight: 700,
              boxShadow: "0 14px 30px rgba(0,0,0,0.18)",
              transform: `translateY(${taglineY}px)`,
              opacity: taglineSpring,
            }}
          >
            {intro.tagline}
          </div>
        )}
      </div>
    </div>
  );
};
