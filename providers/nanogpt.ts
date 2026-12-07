import { URL } from "../constants";
import {
  type CatalogModel,
  type ImageOptions,
  type Modality,
  type ReasoningEffortLevel,
  type TtsOptions,
  type TtsVoice,
  TtsVoiceSchema,
  type VideoOptions,
} from "../types";
import { cleanDisplayName } from "../utils/format";
import { getImageOptionsForOrigin } from "../utils/image-options";
import { getTtsOptionsForOrigin } from "../utils/tts-options";

// types -------------------------------------

/**
 * Shape of a raw model object from NanoGPT API.
 * Endpoint: https://nano-gpt.com/api/v1/models?detailed=true
 */
export type NanoGptRawModel = {
  id: string;
  name?: string;
  object?: string;
  created?: number;
  owned_by?: string;
  description?: string;
  context_length?: number | null;
  max_output_tokens?: number | null;
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  capabilities?: {
    vision?: boolean;
    video_input?: boolean;
    audio_input?: boolean;
    reasoning?: boolean;
    tool_calling?: boolean;
    parallel_tool_calls?: boolean;
    structured_output?: boolean;
    pdf_upload?: boolean;
    batch_api?: boolean;
    image_generation?: boolean;
    image_to_image?: boolean;
    video_generation?: boolean;
    audio_generation?: boolean;
    tts?: boolean;
    stt?: boolean;
    [key: string]: unknown;
  };
  supported_parameters?: {
    resolutions?: string[];
    resolution?: string[];
    aspect_ratios?: string[];
    aspect_ratio?: string[];
    qualities?: string[];
    quality?: string[];
    styles?: string[];
    style?: string[];
    durations?: Array<number | string>;
    duration?: Array<number | string>;
    voices?: Array<
      | string
      | {
          id?: string;
          name?: string;
          gender?: string | null;
        }
    >;
    formats?: string[];
    response_formats?: string[];
    speed?: { min?: number; max?: number } | boolean;
    seed?: boolean;
    [key: string]: unknown;
  };
  type?: string;
  reasoning_efforts?: string[];
  open_weights?: boolean;
  pricing?: {
    prompt?: number;
    completion?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

type NanoGptModelsResponse = {
  object?: string;
  data: NanoGptRawModel[];
};

type NanoGptEndpointKind = "text" | "image" | "video" | "audio";

const DEFAULT_NANOGPT_IMAGE_OPTIONS: ImageOptions = {
  sizes: ["1024x1024", "1344x768", "768x1344"],
  aspectRatios: ["1:1", "16:9", "9:16", "4:3", "3:4"],
  qualities: null,
  styles: null,
  supportsSeed: true,
  providerParamKey: "nanogpt",
};

const DEFAULT_NANOGPT_TTS_FORMATS = ["mp3", "wav", "opus", "aac", "flac", "pcm"];

// utils -------------------------------------

function toStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((v) => (typeof v === "string" ? v.trim() : String(v ?? "").trim()))
    .filter(Boolean);
}

function toNumberArray(val: unknown): number[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((v) => {
      if (typeof v === "number" && Number.isFinite(v)) return v;
      if (typeof v === "string") {
        const parsed = Number.parseFloat(v.replace(/s$/i, "").trim());
        return Number.isFinite(parsed) ? parsed : null;
      }
      return null;
    })
    .filter((n): n is number => n !== null && n > 0);
}

function normalizeNanoGptVoice(
  raw: string | { id?: string; name?: string; gender?: string | null },
): TtsVoice | null {
  if (typeof raw === "string") {
    const id = raw.trim();
    if (!id) return null;
    return { id, label: id, gender: null };
  }
  const id = (raw.id ?? raw.name ?? "").trim();
  if (!id) return null;
  const g = raw.gender?.toLowerCase();
  const gender =
    g === "female" || g === "male" || g === "neutral" ? g : null;
  return {
    id,
    label: (raw.name ?? id).trim(),
    gender,
  };
}

function buildNanoGptImageOptions(
  raw: NanoGptRawModel,
  originProvider: string,
): ImageOptions {
  const params = raw.supported_parameters;
  const rawSizes = toStringArray(params?.resolutions ?? params?.resolution);
  const rawAspectRatios = toStringArray(
    params?.aspect_ratios ?? params?.aspect_ratio,
  );
  const rawQualities = toStringArray(params?.qualities ?? params?.quality);
  const rawStyles = toStringArray(params?.styles ?? params?.style);

  if (
    rawSizes.length > 0 ||
    rawAspectRatios.length > 0 ||
    rawQualities.length > 0 ||
    rawStyles.length > 0
  ) {
    return {
      sizes: rawSizes,
      aspectRatios: rawAspectRatios.length > 0 ? rawAspectRatios : null,
      qualities: rawQualities.length > 0 ? rawQualities : null,
      styles: rawStyles.length > 0 ? rawStyles : null,
      supportsSeed: params?.seed !== false,
      providerParamKey: "nanogpt",
    };
  }

  return getImageOptionsForOrigin(originProvider) ?? DEFAULT_NANOGPT_IMAGE_OPTIONS;
}

function buildNanoGptVideoOptions(raw: NanoGptRawModel): VideoOptions {
  const params = raw.supported_parameters;
  const parsedDurations = toNumberArray(params?.durations ?? params?.duration);
  const parsedAspectRatios = toStringArray(
    params?.aspect_ratios ?? params?.aspect_ratio,
  );
  const parsedResolutions = toStringArray(
    params?.resolutions ?? params?.resolution,
  );

  const durations = parsedDurations.length > 0 ? parsedDurations : [5, 10];
  const aspectRatios =
    parsedAspectRatios.length > 0 ? parsedAspectRatios : ["16:9", "9:16", "1:1"];
  const resolutions =
    parsedResolutions.length > 0 ? parsedResolutions : ["720p", "1080p"];

  return {
    durations,
    aspectRatios,
    resolutions,
    defaultDuration: durations[0] ?? 5,
    defaultAspectRatio: aspectRatios.includes("16:9")
      ? "16:9"
      : (aspectRatios[0] ?? "16:9"),
    defaultResolution: resolutions.includes("720p")
      ? "720p"
      : (resolutions[0] ?? "720p"),
  };
}

async function buildNanoGptTtsOptions(
  raw: NanoGptRawModel,
  originProvider: string,
): Promise<TtsOptions | null> {
  const params = raw.supported_parameters;
  const rawVoices = Array.isArray(params?.voices) ? params.voices : [];
  const voices = TtsVoiceSchema.array().parse(
    rawVoices
      .map(normalizeNanoGptVoice)
      .filter((v): v is TtsVoice => v !== null),
  );

  const rawFormats = toStringArray(params?.formats ?? params?.response_formats);
  const formats =
    rawFormats.length > 0 ? rawFormats : DEFAULT_NANOGPT_TTS_FORMATS;

  const speedConfig = params?.speed;
  const speeds =
    typeof speedConfig === "object" && speedConfig !== null
      ? {
          min: speedConfig.min ?? 0.25,
          max: speedConfig.max ?? 4.0,
        }
      : speedConfig === false
        ? null
        : { min: 0.25, max: 4.0 };

  if (voices.length > 0) {
    return {
      voices,
      formats,
      speeds,
    };
  }

  return getTtsOptionsForOrigin(originProvider);
}

/**
 * Extracts origin provider family slug from model ID or owned_by.
 */
function extractOriginProvider(id: string, ownedBy?: string): string {
  if (id.includes("/")) {
    const origin = id.split("/")[0]?.toLowerCase().trim();
    if (origin === "nanogpt") return "nano-gpt";
    return origin || "nano-gpt";
  }
  if (ownedBy) {
    const normalizedOwnedBy = ownedBy.toLowerCase().trim();
    if (
      normalizedOwnedBy &&
      normalizedOwnedBy !== "other" &&
      normalizedOwnedBy !== "nanogpt" &&
      normalizedOwnedBy !== "nano-gpt"
    ) {
      return normalizedOwnedBy;
    }
  }
  return "nano-gpt";
}

// functions ---------------------------------

/**
 * Fetches a model list from a NanoGPT catalog endpoint.
 */
async function fetchNanoGptEndpoint(
  endpointUrl: string,
  required = false,
): Promise<NanoGptRawModel[]> {
  try {
    const response = await fetch(endpointUrl, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      if (!required) return [];
      const errorText = await response.text();
      throw new Error(
        `Failed to fetch models from NanoGPT API (${response.status}): ${errorText}`,
      );
    }

    const json = (await response.json()) as
      | NanoGptModelsResponse
      | NanoGptRawModel[];
    if (Array.isArray(json)) return json;
    return json.data || [];
  } catch (err) {
    if (required) throw err;
    return [];
  }
}

/**
 * Fetches the public text model catalog from NanoGPT API.
 */
export async function fetchNanoGptModels(): Promise<NanoGptRawModel[]> {
  return fetchNanoGptEndpoint(URL.NANOGPT_MODELS, true);
}

/**
 * Main generator that fetches NanoGPT text, image, video, and audio models,
 * standardizes capabilities and limits, and returns typed CatalogModel entries.
 */
export async function getNanoGptCatalog(): Promise<CatalogModel[]> {
  const [textModels, imageModels, videoModels, audioModels] = await Promise.all([
    fetchNanoGptEndpoint(URL.NANOGPT_MODELS, true),
    fetchNanoGptEndpoint(URL.NANOGPT_IMAGE_MODELS),
    fetchNanoGptEndpoint(URL.NANOGPT_VIDEO_MODELS),
    fetchNanoGptEndpoint(URL.NANOGPT_AUDIO_MODELS),
  ]);

  const taggedModels: Array<{ raw: NanoGptRawModel; kind: NanoGptEndpointKind }> =
    [
      ...textModels.map((raw) => ({ raw, kind: "text" as const })),
      ...imageModels.map((raw) => ({ raw, kind: "image" as const })),
      ...videoModels.map((raw) => ({ raw, kind: "video" as const })),
      ...audioModels.map((raw) => ({ raw, kind: "audio" as const })),
    ];

  const seenIds = new Set<string>();
  const catalogModels: CatalogModel[] = [];

  for (const { raw, kind } of taggedModels) {
    const modelId = raw.id;
    if (!modelId || seenIds.has(modelId)) {
      continue;
    }
    seenIds.add(modelId);

    const originProvider = extractOriginProvider(modelId, raw.owned_by);
    const defaultOutput: Modality =
      kind === "image"
        ? "image"
        : kind === "video"
          ? "video"
          : kind === "audio"
            ? "audio"
            : "text";

    const rawInputs = raw.architecture?.input_modalities || ["text"];
    const rawOutputs = raw.architecture?.output_modalities || [defaultOutput];

    const inputs: Modality[] = [];
    for (const inp of rawInputs) {
      if (inp === "text" && !inputs.includes("text")) inputs.push("text");
      else if (inp === "image" && !inputs.includes("image")) inputs.push("image");
      else if (inp === "audio" && !inputs.includes("audio")) inputs.push("audio");
      else if (inp === "video" && !inputs.includes("video")) inputs.push("video");
      else if (inp === "file" && !inputs.includes("file")) inputs.push("file");
    }
    if (raw.capabilities?.pdf_upload && !inputs.includes("file")) inputs.push("file");
    if (raw.capabilities?.vision && !inputs.includes("image")) inputs.push("image");
    if (raw.capabilities?.video_input && !inputs.includes("video")) inputs.push("video");
    if (raw.capabilities?.audio_input && !inputs.includes("audio")) inputs.push("audio");
    if (inputs.length === 0) inputs.push("text");

    const outputs: Modality[] = [];
    for (const out of rawOutputs) {
      if (out === "text" && !outputs.includes("text")) outputs.push("text");
      else if (out === "image" && !outputs.includes("image")) outputs.push("image");
      else if (out === "audio" && !outputs.includes("audio")) outputs.push("audio");
      else if (out === "video" && !outputs.includes("video")) outputs.push("video");
      else if (out === "embedding" && !outputs.includes("embedding")) outputs.push("embedding");
    }
    if (outputs.length === 0) outputs.push(defaultOutput);

    const isStt =
      kind === "audio" &&
      (raw.capabilities?.stt === true ||
        raw.type === "stt" ||
        raw.type === "transcription" ||
        modelId.toLowerCase().includes("whisper")) &&
      !raw.capabilities?.tts &&
      !raw.capabilities?.audio_generation;

    if (isStt) {
      if (!inputs.includes("audio")) inputs.push("audio");
      outputs.length = 0;
      outputs.push("text");
    }

    const isImage = outputs.includes("image");
    const isVideo = outputs.includes("video");
    const isTts = outputs.includes("audio");
    const isVision = inputs.includes("image") || Boolean(raw.capabilities?.vision);
    const hasTools = Boolean(raw.capabilities?.tool_calling);
    const isReasoning = Boolean(raw.capabilities?.reasoning);
    const hasEfforts = Boolean(raw.reasoning_efforts && raw.reasoning_efforts.length > 0);

    const tags: string[] = [];
    if (outputs.includes("text") && !isStt) tags.push("chat");
    if (isVision) tags.push("vision");
    if (isReasoning) tags.push("reasoning");
    if (hasTools && outputs.includes("text")) tags.push("tools");
    if (isImage) tags.push("image-generation");
    if (isVideo) tags.push("video-generation");
    if (isTts) tags.push("tts");
    if (isStt) tags.push("stt", "audio");
    if (outputs.includes("embedding")) tags.push("embedding");
    if (tags.length === 0) tags.push("chat");

    const effortLevels: ReasoningEffortLevel[] = [];
    if (raw.reasoning_efforts) {
      for (const eff of raw.reasoning_efforts) {
        if (eff === "none") effortLevels.push("none");
        else if (eff === "minimal") effortLevels.push("minimal");
        else if (eff === "low") effortLevels.push("low");
        else if (eff === "medium") effortLevels.push("medium");
        else if (eff === "high") effortLevels.push("high");
        else if (eff === "xhigh") effortLevels.push("xhigh");
        else if (eff === "max") effortLevels.push("max");
      }
    }

    const imageOptions = isImage
      ? buildNanoGptImageOptions(raw, originProvider)
      : null;
    const ttsOptions = isTts
      ? await buildNanoGptTtsOptions(raw, originProvider)
      : null;
    const videoOptions = isVideo ? buildNanoGptVideoOptions(raw) : null;

    const catalogModel: CatalogModel = {
      providerId: "nano-gpt",
      id: modelId,
      canonicalId: `nano-gpt/${modelId}`,
      name: raw.name || cleanDisplayName(modelId),
      originProvider,
      inputs,
      outputs,
      capabilities: {
        vision: isVision,
        functionCalling: hasTools,
        webSearch: false,
        codeExecution: false,
        realtime: false,
        videoReasoning: isVision && inputs.includes("video"),
        fileInput: inputs.includes("file"),
        supportsStreaming: !isImage && !isVideo && !isTts && !isStt,
        supportsSystemPrompt: !isImage && !isVideo && !isTts && !isStt,
        reasoning: {
          supported: isReasoning,
          type: isReasoning ? (hasEfforts ? "effort" : "toggle") : null,
          effortLevels: effortLevels.length > 0 ? effortLevels : null,
          budgetTokens: null,
          canToggleOff: true,
          defaultState: isReasoning ? "enabled" : "disabled",
        },
      },
      imageOptions,
      ttsOptions,
      videoOptions,
      contextLength: raw.context_length ?? null,
      maxOutputTokens: raw.max_output_tokens ?? null,
      description: raw.description || null,
      tags,
      isDeprecated: false,
    };

    catalogModels.push(catalogModel);
  }

  return catalogModels;
}
