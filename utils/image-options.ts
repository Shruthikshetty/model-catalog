import { NANO_BANANA_IMAGE_OPTIONS } from "../constants/google-image-options";
import { ALIBABA_IMAGE_OPTIONS } from "../providers/alibaba";
import { OPENAI_IMAGE_OPTIONS } from "../providers/openai";
import { XAI_IMAGE_OPTIONS } from "../providers/xai";
import type { ImageOptions } from "../types";

// Source: https://ai-sdk.dev/providers/ai-sdk-providers/black-forest-labs
export const BFL_IMAGE_OPTIONS: ImageOptions = {
  sizes: [],
  aspectRatios: [
    "1:1",
    "16:9",
    "9:16",
    "4:3",
    "3:4",
    "3:2",
    "2:3",
    "21:9",
    "2:1",
  ],
  qualities: ["768sq", "1k", "1.5k", "2k", "4k"],
  styles: null,
  supportsSeed: true,
  providerParamKey: "blackForestLabs",
};

// Source: https://ai-sdk.dev/providers/ai-sdk-providers/bytedance
export const BYTEDANCE_IMAGE_OPTIONS: ImageOptions = {
  sizes: [],
  aspectRatios: ["1:1", "16:9", "9:16", "4:3", "3:4", "21:9"],
  qualities: ["2K", "3K", "4K"],
  styles: null,
  supportsSeed: true,
  providerParamKey: "bytedance",
};

/**
 * Resolves `ImageOptions` for an upstream `originProvider` when an aggregator
 * (e.g. Vercel AI Gateway) does not return image parameters in its `/models` API.
 * @TODO add remaining origins (recraft, meta, microsoft, minimax, quiverai, topaz)
 */
export function getImageOptionsForOrigin(
  originProvider: string,
): ImageOptions | null {
  switch (originProvider.toLowerCase()) {
    case "openai":
      return OPENAI_IMAGE_OPTIONS;
    case "google":
      return NANO_BANANA_IMAGE_OPTIONS;
    case "spacexai":
    case "xai":
    case "x-ai":
      return XAI_IMAGE_OPTIONS;
    case "bfl":
    case "black-forest-labs":
      return BFL_IMAGE_OPTIONS;
    case "bytedance":
    case "bytedance-seed":
      return BYTEDANCE_IMAGE_OPTIONS;
    case "alibaba":
    case "qwen":
      return ALIBABA_IMAGE_OPTIONS;
    default:
      return null;
  }
}
