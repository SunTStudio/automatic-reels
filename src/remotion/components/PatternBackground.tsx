import React from "react";
import { ReelTheme } from "../../types/reel";

export const PatternBackground: React.FC<{ theme: ReelTheme }> = ({ theme }) => {
  const { bgColor, primaryColor, accentColor, bgPattern } = theme;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundColor: bgColor,
        overflow: "hidden",
      }}
    >
      {bgPattern === "circuit" && (
        <svg
          width="100%"
          height="100%"
          style={{ position: "absolute", inset: 0, opacity: 0.14 }}
        >
          <defs>
            <pattern
              id="circuit-pattern"
              width="120"
              height="120"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 20 0 L 20 40 L 50 70 L 50 120 M 80 0 L 80 30 L 110 60 L 110 120 M 0 60 L 30 60 L 60 30 L 120 30"
                fill="none"
                stroke={primaryColor}
                strokeWidth="2.5"
              />
              <circle cx="20" cy="40" r="4.5" fill={primaryColor} />
              <circle cx="80" cy="30" r="4.5" fill={accentColor} />
              <circle cx="50" cy="70" r="4.5" fill={primaryColor} />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#circuit-pattern)" />
        </svg>
      )}

      {bgPattern === "dots" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            opacity: 0.16,
            backgroundImage: `radial-gradient(${primaryColor} 2.5px, transparent 2.5px)`,
            backgroundSize: "36px 36px",
          }}
        />
      )}

      {bgPattern === "grid" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            opacity: 0.14,
            backgroundImage: `linear-gradient(to right, ${primaryColor} 1.5px, transparent 1.5px), linear-gradient(to bottom, ${primaryColor} 1.5px, transparent 1.5px)`,
            backgroundSize: "64px 64px",
          }}
        />
      )}

      {/* Top-left decorative geometric accent */}
      <div
        style={{
          position: "absolute",
          top: -80,
          left: -80,
          width: 340,
          height: 340,
          borderRadius: 48,
          transform: "rotate(22deg)",
          background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})`,
          opacity: 0.88,
        }}
      />

      {/* Bottom-right decorative geometric accent */}
      <div
        style={{
          position: "absolute",
          bottom: -100,
          right: -100,
          width: 360,
          height: 360,
          borderRadius: 56,
          transform: "rotate(-18deg)",
          background: `linear-gradient(135deg, ${accentColor}, ${primaryColor})`,
          opacity: 0.85,
        }}
      />
    </div>
  );
};

