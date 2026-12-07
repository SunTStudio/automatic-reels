import React from "react";
import { Composition } from "remotion";
import { ReelComposition } from "./ReelComposition";
import { ReelProjectConfig } from "../types/reel";
import { calculateTotalFrames, createDefaultConfig } from "../lib/defaultConfig";

const fallbackConfig: ReelProjectConfig = createDefaultConfig({
  projectId: "festival-stem",
  videoCount: 0,
  videos: [],
  audios: [],
  images: [],
  hasSavedConfig: false,
});

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ReelComposition"
      component={ReelComposition}
      durationInFrames={calculateTotalFrames(fallbackConfig)}
      fps={30}
      width={1080}
      height={1920}
      defaultProps={{ config: fallbackConfig }}
    />
  );
};

