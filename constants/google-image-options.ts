import type { ImageOptions } from "../types";

// Source: https://ai.google.dev/gemini-api/docs/models/gemini-nano-banana-2.1
export const NANO_BANANA_IMAGE_OPTIONS: ImageOptions = {
  sizes: [],
  aspectRatios: [
    "1:1",
    "1:4",
    "1:8",
    "2:3",
    "3:2",
    "3:4",
    "4:1",
    "4:3",
    "4:5",
    "5:4",
    "8:1",
    "9:16",
    "16:9",
    "21:9",
  ],
  qualities: null,
  styles: null,
  supportsSeed: false,
  providerParamKey: "google",
};
