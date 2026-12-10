import { OPENAI_TTS_OPTIONS } from "../providers/openai";
import { GOOGLE_TTS_OPTIONS } from "../providers/google";
import {
  ELEVENLABS_TTS_FORMATS,
  ELEVENLABS_TTS_SPEEDS,
  fetchElevenLabsVoices,
} from "../providers/elevenlabs";
import {
  XAI_TTS_FORMATS,
  fetchXAiVoices,
} from "../providers/xai";
import {
  MISTRAL_TTS_FORMATS,
  fetchMistralVoices,
} from "../providers/mistral";
import type { TtsOptions } from "../types";

/**
 * Resolves `TtsOptions` for an upstream `originProvider` when an aggregator
 * (e.g. Vercel AI Gateway) does not return voice lists in its `/models` API.
 * @TODO this list is not complete
 */
export async function getTtsOptionsForOrigin(
  originProvider: string,
): Promise<TtsOptions | null> {
  switch (originProvider.toLowerCase()) {
    case "openai":
      return OPENAI_TTS_OPTIONS;
    case "google":
      return GOOGLE_TTS_OPTIONS;
    case "spacexai":
    case "xai":
    case "x-ai": {
      const voices = await fetchXAiVoices();
      return {
        voices,
        formats: XAI_TTS_FORMATS,
        speeds: null,
      };
    }
    case "elevenlabs": {
      const voices = await fetchElevenLabsVoices();
      return {
        voices,
        formats: ELEVENLABS_TTS_FORMATS,
        speeds: ELEVENLABS_TTS_SPEEDS,
      };
    }
    case "mistral":
    case "mistralai": {
      const voices = await fetchMistralVoices();
      return {
        voices,
        formats: MISTRAL_TTS_FORMATS,
        speeds: null,
      };
    }
    default:
      return null;
  }
}
