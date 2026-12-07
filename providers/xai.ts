import env from "../env";
import { URL } from "../constants";
import { getLiteLlmModelDetails } from "../utils/litellm";
import { cleanDisplayName } from "../utils/format";
import {
  CatalogModelSchema,
  TtsVoiceSchema,
  type CatalogModel,
  type ImageOptions,
  type Modality,
  type ReasoningEffortLevel,
  type TtsOptions,
  type TtsVoice,
  type VideoOptions,
} from "../types";

// types -------------------------------------
export type XAiRawModel = {
  id: string;
  context_length?: number;
  object?: string;
  owned_by?: string;
  capabilities?: {
    reasoning_effort?: string[];
    default_reasoning_effort?: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

type XAiModelsResponse = {
  data: XAiRawModel[];
};

// constants ---------------------------------
// Source: https://docs.grok.com/developers/model-capabilities/images/generation
export const XAI_IMAGE_OPTIONS: ImageOptions = {
  sizes: [],
  aspectRatios: [
    "1:1",
    "3:4",
    "4:3",
    "9:16",
    "16:9",
    "2:3",
    "3:2",
    "9:19.5",
    "19.5:9",
    "9:20",
    "20:9",
    "1:2",
    "2:1",
    "21:9",
    "5:2",
    "auto",
  ],
  qualities: ["low", "medium", "auto"],
  styles: null,
  supportsSeed: true,
  providerParamKey: "xai",
};

// Source: https://docs.x.ai/docs/guides/video-generation
export const XAI_VIDEO_OPTIONS: VideoOptions = {
  durations: [5, 10],
  aspectRatios: ["16:9", "9:16", "1:1"],
  resolutions: ["720p", "1080p"],
  defaultDuration: 5,
  defaultAspectRatio: "16:9",
  defaultResolution: "720p",
};

// Source: https://docs.x.ai/docs/guides/audio/text-to-speech
export const XAI_TTS_FORMATS = ["mp3", "wav", "pcm"];

export const XAI_DEFAULT_TTS_VOICES: TtsVoice[] = [
  { id: "eve", label: "Eve", gender: "female" },
  { id: "ara", label: "Ara", gender: "female" },
  { id: "rex", label: "Rex", gender: "male" },
  { id: "sal", label: "Sal", gender: "neutral" },
  { id: "leo", label: "Leo", gender: "male" },
];

export const XAI_TTS_OPTIONS: TtsOptions = {
  voices: XAI_DEFAULT_TTS_VOICES,
  formats: XAI_TTS_FORMATS,
  speeds: null,
};

// Audio/voice models not always returned by xAI `/v1/models`
export const XAI_AUDIO_MODELS: XAiRawModel[] = [
  { id: "grok-tts", object: "model", owned_by: "xai" },
  { id: "grok-voice-latest", object: "model", owned_by: "xai" },
];

type XAiRawVoice = {
  voice_id?: string;
  id?: string;
  name?: string;
  label?: string;
  gender?: string;
};

let voicesPromise: Promise<TtsVoice[]> | null = null;

/**
 * Fetches built-in TTS voices from xAI `/v1/tts/voices` (cached per build),
 * falling back to `XAI_DEFAULT_TTS_VOICES` if unavailable.
 */
export async function fetchXAiVoices(): Promise<TtsVoice[]> {
  if (voicesPromise) {
    return voicesPromise;
  }

  voicesPromise = (async () => {
    try {
      const response = await fetch(URL.XAI_TTS_VOICES, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${env.XAI_API_KEY}`,
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        return XAI_DEFAULT_TTS_VOICES;
      }

      const json = (await response.json()) as
        | XAiRawVoice[]
        | { voices?: XAiRawVoice[]; data?: XAiRawVoice[] };
      const rawVoices = Array.isArray(json)
        ? json
        : json.voices ?? json.data ?? [];

      if (rawVoices.length === 0) {
        return XAI_DEFAULT_TTS_VOICES;
      }

      return TtsVoiceSchema.array().parse(
        rawVoices
          .map((v) => {
            const id = v.voice_id ?? v.id;
            if (!id) return null;
            const g = v.gender?.toLowerCase();
            const gender =
              g === "female" || g === "male" || g === "neutral" ? g : null;
            return {
              id,
              label: v.label ?? v.name ?? cleanDisplayName(id),
              gender,
            };
          })
          .filter((v): v is NonNullable<typeof v> => v !== null),
      );
    } catch {
      return XAI_DEFAULT_TTS_VOICES;
    }
  })();

  return voicesPromise;
}

// functions ---------------------------------
export async function fetchXAiModels(): Promise<XAiRawModel[]> {
  const response = await fetch(URL.XAI_MODELS, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${env.XAI_API_KEY}`,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to fetch models from xAI API (${response.status}): ${errorText}`,
    );
  }

  const json = (await response.json()) as XAiModelsResponse;
  return json.data || [];
}

/**
 * Main generator that fetches xAI models and hydrates them with LiteLLM data
 * to produce fully typed CatalogModel entries.
 */
export async function getXAiCatalog(): Promise<CatalogModel[]> {
  const [fetchedModels, voices] = await Promise.all([
    fetchXAiModels(),
    fetchXAiVoices(),
  ]);
  const seenIds = new Set(fetchedModels.map((m) => m.id));
  const rawModels = [
    ...fetchedModels,
    ...XAI_AUDIO_MODELS.filter((m) => !seenIds.has(m.id)),
  ];
  const xaiTtsOptions: TtsOptions = {
    voices,
    formats: XAI_TTS_FORMATS,
    speeds: null,
  };
  const catalogModels: CatalogModel[] = [];

  for (const raw of rawModels) {
    const modelId = raw.id;
    const lite = await getLiteLlmModelDetails(modelId, "xai");

    // Purely metadata-driven modality categorization
    const mode =
      lite?.mode ??
      (modelId.includes("video")
        ? "video_generation"
        : modelId.includes("image")
          ? "image_generation"
          : modelId.includes("tts")
            ? "audio_speech"
            : modelId.includes("voice")
              ? "realtime"
              : "chat");
    const isImage = mode === "image_generation";
    const isVideo = mode === "video_generation";
    const isTts = mode === "audio_speech";
    const isRealtime = mode === "realtime";
    const isAudio = mode === "audio_transcription";

    const isVision = Boolean(
      lite?.supports_vision ?? modelId.includes("vision"),
    );
    const isExplicitlyNonReasoning = modelId.includes("non-reasoning");
    const rawEfforts = raw.capabilities?.reasoning_effort;
    const isReasoning =
      !isExplicitlyNonReasoning &&
      Boolean(
        (rawEfforts && rawEfforts.length > 0) || lite?.supports_reasoning,
      );
    const hasTools = Boolean(
      lite?.supports_function_calling ?? (!isImage && !isVideo && !isTts),
    );

    // Build inputs and outputs directly from metadata
    const inputs: Modality[] = ["text"];
    const outputs: Modality[] = ["text"];

    if (isVision) inputs.push("image");
    if (lite?.supports_pdf_input) inputs.push("file");

    if (isImage) {
      outputs.length = 0;
      outputs.push("image");
    } else if (isVideo) {
      outputs.length = 0;
      outputs.push("video");
    } else if (isTts) {
      outputs.length = 0;
      outputs.push("audio");
    } else if (isRealtime) {
      inputs.push("audio");
      outputs.push("audio");
    } else if (isAudio) {
      inputs.length = 0;
      inputs.push("audio");
    }

    // Determine reasoning effort levels strictly when reasoning is supported
    const effortLevels: ReasoningEffortLevel[] | null =
      isReasoning && rawEfforts
        ? rawEfforts.filter((e): e is ReasoningEffortLevel =>
            ["none", "low", "medium", "high", "xhigh"].includes(e),
          )
        : null;

    // Build descriptive tags
    const tags: string[] = [];
    if (isImage) tags.push("image");
    if (isVideo) tags.push("video");
    if (isTts) tags.push("tts", "audio");
    if (isRealtime) tags.push("realtime");
    if (isReasoning) tags.push("reasoning");
    if (isVision) tags.push("vision");
    if (!isImage && !isVideo && !isTts && !isAudio) tags.push("chat");

    const catalogModel: CatalogModel = {
      providerId: "xai",
      id: modelId,
      canonicalId: `xai/${modelId}`,
      name: cleanDisplayName(modelId),
      originProvider: "xai",
      inputs,
      outputs,
      capabilities: {
        vision: isVision,
        functionCalling: hasTools,
        webSearch: false,
        codeExecution: false,
        realtime: isRealtime,
        videoReasoning: false,
        fileInput: Boolean(lite?.supports_pdf_input),
        supportsStreaming: !isImage && !isVideo,
        supportsSystemPrompt: lite?.supports_system_messages ?? !isTts,
        reasoning: {
          supported: isReasoning,
          type: isReasoning ? "effort" : null,
          effortLevels: effortLevels,
          budgetTokens: null,
          canToggleOff: true,
          defaultState: isReasoning ? "enabled" : "disabled",
        },
      },
      imageOptions: isImage ? XAI_IMAGE_OPTIONS : null,
      ttsOptions: isTts ? xaiTtsOptions : null,
      videoOptions: isVideo ? XAI_VIDEO_OPTIONS : null,
      contextLength:
        raw.context_length ??
        lite?.max_input_tokens ??
        lite?.max_tokens ??
        null,
      maxOutputTokens: lite?.max_output_tokens ?? null,
      description: null,
      tags,
      isDeprecated: lite?.deprecation_date
        ? new Date(lite.deprecation_date) <= new Date()
        : false,
    };

    // Validate against our schema
    const validated = CatalogModelSchema.parse(catalogModel);
    catalogModels.push(validated);
  }

  return catalogModels;
}
