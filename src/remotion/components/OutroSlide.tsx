import React from "react";
import { interpolate, OffthreadVideo, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { ReelOutro, ReelTheme } from "../../types/reel";
import { PatternBackground } from "./PatternBackground";

export const OutroSlide: React.FC<{
  outro: ReelOutro;
  theme: ReelTheme;
  logoSrc?: string;
}> = ({ outro, theme, logoSrc }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (outro.mode === "video" && outro.videoSrc) {
    return (
      <div style={{ width: "100%", height: "100%", backgroundColor: "#000" }}>
        <OffthreadVideo
          src={outro.videoSrc}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </div>
    );
  }

  const appear = spring({
    frame: frame - 4,
    fps,
    config: { damping: 14, stiffness: 100 },
  });

  const scale = interpolate(appear, [0, 1], [0.9, 1]);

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
        padding: "80px 64px",
        textAlign: "center",
        fontFamily: `"${theme.fontFamily}", sans-serif`,
      }}
    >
      <PatternBackground theme={theme} />

      <div
        style={{
          position: "relative",
          zIndex: 10,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 28,
          transform: `scale(${scale})`,
          opacity: appear,
        }}
      >
        {logoSrc && (
          <img
            src={logoSrc}
            alt="Brand Logo"
            style={{
              height: 150,
              objectFit: "contain",
              marginBottom: 8,
            }}
          />
        )}

        <h2
          style={{
            margin: 0,
            fontSize: theme.titleSize,
            fontWeight: 800,
            color: theme.primaryColor,
            lineHeight: 1.15,
          }}
        >
          {outro.brandName}
        </h2>

        {outro.tagline && (
          <p
            style={{
              margin: 0,
              fontSize: theme.subtitleSize + 4,
              fontWeight: 600,
              color: theme.textColor,
              opacity: 0.9,
            }}
          >
            {outro.tagline}
          </p>
        )}

        <div
          style={{
            marginTop: 24,
            display: "flex",
            flexDirection: "column",
            gap: 16,
            alignItems: "center",
          }}
        >
          {outro.website && (
            <div
              style={{
                backgroundColor: theme.primaryColor,
                color: "#ffffff",
                padding: "14px 36px",
                borderRadius: 999,
                fontSize: 30,
                fontWeight: 700,
              }}
            >
              {outro.website}
            </div>
          )}

          <div
            style={{
              display: "flex",
              gap: 28,
              fontSize: 28,
              fontWeight: 600,
              color: theme.textColor,
              marginTop: 8,
            }}
          >
            {outro.instagram && <span>IG: {outro.instagram}</span>}
            {outro.youtube && <span>YT: {outro.youtube}</span>}
          </div>
        </div>
      </div>
    </div>
  );
};

