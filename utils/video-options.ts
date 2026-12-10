import { XAI_VIDEO_OPTIONS } from "../providers/xai";
import type { VideoOptions } from "../types";

// Source: https://ai-sdk.dev/providers/ai-sdk-providers/black-forest-labs
export const BFL_VIDEO_OPTIONS: VideoOptions = {
  durations: [5, 8, 10, 15, 20],
  aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
  resolutions: ["hd", "fhd"],
  defaultDuration: 5,
  defaultAspectRatio: "16:9",
  defaultResolution: "hd",
};

// Source: https://ai-sdk.dev/providers/ai-sdk-providers/bytedance
export const BYTEDANCE_VIDEO_OPTIONS: VideoOptions = {
  durations: [4, 5, 10, 12],
  aspectRatios: ["16:9", "9:16", "1:1", "4:3", "3:4", "21:9"],
  resolutions: ["720p", "1080p"],
  defaultDuration: 5,
  defaultAspectRatio: "16:9",
  defaultResolution: "720p",
};

// Source: https://ai.google.dev/gemini-api/docs/video
export const GOOGLE_VEO_VIDEO_OPTIONS: VideoOptions = {
  durations: [4, 6, 8],
  aspectRatios: ["16:9", "9:16"],
  resolutions: ["720p", "1080p"],
  defaultDuration: 8,
  defaultAspectRatio: "16:9",
  defaultResolution: "720p",
};

const STANDARD_VIDEO_OPTIONS: VideoOptions = {
  durations: [5, 10],
  aspectRatios: ["16:9", "9:16", "1:1"],
  resolutions: ["720p", "1080p"],
  defaultDuration: 5,
  defaultAspectRatio: "16:9",
  defaultResolution: "720p",
};

export const MINIMAX_VIDEO_OPTIONS: VideoOptions = {
  durations: [6, 10],
  aspectRatios: ["16:9", "9:16", "1:1"],
  resolutions: ["768p", "1080p"],
  defaultDuration: 6,
  defaultAspectRatio: "16:9",
  defaultResolution: "768p",
};

/**
 * Resolves `VideoOptions` for an upstream `originProvider` when an aggregator
 * (e.g. Vercel AI Gateway) does not return video parameters in its `/models` API.
 * @TODO add remaining origins (heygen, topaz)
 */
export function getVideoOptionsForOrigin(
  originProvider: string,
): VideoOptions | null {
  switch (originProvider.toLowerCase()) {
    case "bfl":
    case "black-forest-labs":
      return BFL_VIDEO_OPTIONS;
    case "bytedance":
    case "bytedance-seed":
      return BYTEDANCE_VIDEO_OPTIONS;
    case "google":
      return GOOGLE_VEO_VIDEO_OPTIONS;
    case "spacexai":
    case "xai":
    case "x-ai":
      return XAI_VIDEO_OPTIONS;
    case "alibaba":
    case "qwen":
    case "klingai":
      return STANDARD_VIDEO_OPTIONS;
    case "minimax":
      return MINIMAX_VIDEO_OPTIONS;
    default:
      return null;
  }
}
