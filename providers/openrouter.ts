import { URL } from "../constants";
import {
  CatalogModelSchema,
  type CatalogModel,
  type Modality,
  type ReasoningEffortLevel,
} from "../types";
import { cleanDisplayName } from "../utils/format";
import { getImageOptionsForOrigin } from "../utils/image-options";
import { getTtsOptionsForOrigin } from "../utils/tts-options";
import { getVideoOptionsForOrigin } from "../utils/video-options";

// types -------------------------------------
// Source: https://openrouter.ai/docs/api-reference/models/get-models
export interface OpenRouterRawArchitecture {
  modality?: string | null;
  input_modalities?: string[] | null;
  output_modalities?: string[] | null;
  tokenizer?: string | null;
  instruct_type?: string | null;
}

export interface OpenRouterRawTopProvider {
  context_length?: number | null;
  max_completion_tokens?: number | null;
  is_moderated?: boolean | null;
}

export interface OpenRouterRawPerRequestLimits {
  prompt_tokens?: number | null;
  completion_tokens?: number | null;
}

export interface OpenRouterRawReasoning {
  mandatory?: boolean | null;
  default_enabled?: boolean | null;
  supported_efforts?: string[] | null;
  default_effort?: string | null;
}

export interface OpenRouterRawEndpoint {
  input_modalities?: Array<string | { type?: string | null }> | null;
  output_modalities?: Array<string | { type?: string | null }> | null;
  provider_slug?: string | null;
}

export interface OpenRouterRawPricing {
  prompt?: string | null;
  completion?: string | null;
  web_search?: string | number | null;
  [key: string]: unknown;
}

/**
 * Shape of a raw model object returned by OpenRouter's `/api/v1/models` endpoint.
 * Documentation: https://openrouter.ai/docs/api-reference/models/get-models
 */
export type OpenRouterRawModel = {
  id: string;
  name?: string | null;
  description?: string | null;
  context_length?: number | null;
  architecture?: OpenRouterRawArchitecture | null;
  top_provider?: OpenRouterRawTopProvider | null;
  per_request_limits?: OpenRouterRawPerRequestLimits | null;
  pricing?: OpenRouterRawPricing | null;
  supported_parameters?: string[] | null;
  supported_voices?: string[] | null;
  expiration_date?: string | null;
  endpoints?: OpenRouterRawEndpoint[] | string[] | null;
  reasoning?: OpenRouterRawReasoning | null;
};

export type OpenRouterModelsResponse = {
  data: OpenRouterRawModel[];
};

// constants ---------------------------------
const KNOWN_MODALITIES: Set<string> = new Set([
  "text",
  "image",
  "audio",
  "video",
  "file",
  "embedding",
]);

const KNOWN_EFFORT_LEVELS: Set<string> = new Set([
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
]);

// utils -------------------------------------
export function isKnownModality(mod: string): mod is Modality {
  return KNOWN_MODALITIES.has(mod);
}

export function isKnownEffortLevel(
  level: string,
): level is ReasoningEffortLevel {
  return KNOWN_EFFORT_LEVELS.has(level);
}

// functions ---------------------------------
export async function fetchOpenRouterModels(): Promise<OpenRouterRawModel[]> {
  const urls = [
    URL.OPENROUTER_MODELS,
    URL.OPENROUTER_IMAGE_MODELS,
    URL.OPENROUTER_VIDEO_MODELS,
    URL.OPENROUTER_AUDIO_MODELS,
    URL.OPENROUTER_TTS_MODELS,
  ];

  const lists = await Promise.all(
    urls.map(async (url) => {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `Failed to fetch models from OpenRouter API (${response.status}): ${errorText}`,
        );
      }

      const json = (await response.json()) as OpenRouterModelsResponse;
      const rawModels = json.data || [];

      if (url === URL.OPENROUTER_TTS_MODELS) {
        return rawModels.map((model) => {
          if (model.architecture) return model;

          const endpoints = Array.isArray(model.endpoints)
            ? model.endpoints.filter(
                (endpoint): endpoint is OpenRouterRawEndpoint =>
                  typeof endpoint === "object" && endpoint !== null,
              )
            : [];

          const modalityTypes = (modalities: unknown): string[] =>
            modalities && Array.isArray(modalities)
              ? modalities.map((modality) =>
                  typeof modality === "string"
                    ? modality
                    : typeof modality === "object" &&
                        modality !== null &&
                        "type" in modality &&
                        typeof modality.type === "string"
                      ? modality.type
                      : "",
                )
              : [];

          const inputs = new Set<string>();
          const outputs = new Set<string>();
          for (const endpoint of endpoints) {
            for (const type of modalityTypes(endpoint.input_modalities)) {
              if (type) inputs.add(type);
            }
            for (const type of modalityTypes(endpoint.output_modalities)) {
              if (type === "speech") outputs.add("audio");
              else if (type) outputs.add(type);
            }
          }

          if (outputs.size === 0) outputs.add("audio");
          if (inputs.size === 0) inputs.add("text");

          return {
            ...model,
            architecture: {
              modality: `${Array.from(inputs).join("+")}->${Array.from(outputs).join("+")}`,
              input_modalities: Array.from(inputs),
              output_modalities: Array.from(outputs),
            },
          };
        });
      }

      return rawModels;
    }),
  );

  const byId = new Map<string, OpenRouterRawModel>();
  for (const list of lists) {
    for (const model of list) {
      if (!byId.has(model.id)) {
        byId.set(model.id, model);
      }
    }
  }

  return Array.from(byId.values());
}

/**
 * Main generator that fetches OpenRouter models and transforms them into
 * fully typed CatalogModel entries directly from the OpenRouter API metadata.
 */
export async function getOpenRouterCatalog(): Promise<CatalogModel[]> {
  const rawModels = await fetchOpenRouterModels();
  const catalogModels: CatalogModel[] = [];

  for (const raw of rawModels) {
    const modelId = raw.id;

    // Resolve inputs and outputs from architecture metadata
    const rawInputs = raw.architecture?.input_modalities || ["text"];
    const rawOutputs = raw.architecture?.output_modalities || ["text"];

    const inputs: Modality[] = rawInputs.filter(isKnownModality);
    const outputs: Modality[] = rawOutputs.filter(isKnownModality);

    if (inputs.length === 0) inputs.push("text");
    if (outputs.length === 0) outputs.push("text");

    const isImage = outputs.includes("image");
    const isVideo = outputs.includes("video");
    const isAudioOutput = outputs.includes("audio");
    const isAudioInput = inputs.includes("audio");
    const isVision = inputs.includes("image");
    const isVideoReasoning = inputs.includes("video");
    const hasFileInput = inputs.includes("file");

    const hasTools = Boolean(raw.supported_parameters?.includes("tools"));
    const hasWebSearchPricing =
      raw.pricing?.web_search !== undefined &&
      raw.pricing?.web_search !== null &&
      Number(raw.pricing.web_search) > 0;
    const webSearch = Boolean(
      raw.supported_parameters?.includes("web_search_options") ||
        hasWebSearchPricing,
    );

    // Resolve reasoning configuration
    const rawEfforts = raw.reasoning?.supported_efforts;
    const hasReasonParam = Boolean(
      raw.supported_parameters?.some((p) => p.includes("reason")),
    );
    const isReasoning = Boolean(raw.reasoning || hasReasonParam);

    let reasoningType: "effort" | "budget" | "toggle" | "fixed" | null = null;
    let effortLevels: ReasoningEffortLevel[] | null = null;

    if (isReasoning) {
      if (rawEfforts && rawEfforts.length > 0) {
        reasoningType = "effort";
        effortLevels = rawEfforts.filter(isKnownEffortLevel);
      } else if (raw.reasoning?.mandatory) {
        reasoningType = "fixed";
      } else {
        reasoningType = "toggle";
      }
    }

    const canToggleOff = isReasoning ? !raw.reasoning?.mandatory : true;
    const defaultState = isReasoning
      ? raw.reasoning?.default_enabled
        ? "enabled"
        : raw.reasoning?.mandatory
          ? "enabled"
          : "disabled"
      : "disabled";

    const isMusic = modelId.toLowerCase().includes("lyria");
    const isTts = isAudioOutput && !isMusic;

    // Tags
    const tags: string[] = [];
    if (isVision) tags.push("vision");
    if (isReasoning) tags.push("reasoning");
    if (hasTools) tags.push("tools");
    if (isImage) tags.push("image");
    if (isVideo) tags.push("video");
    if (isAudioOutput) tags.push("audio");
    if (isTts) tags.push("tts");
    if (isAudioInput) tags.push("audio", "stt");
    if (webSearch) tags.push("search");
    if (!isImage && !isVideo && !isAudioOutput) tags.push("chat");

    const originProvider = modelId.split("/")[0] || "openrouter";

    const imageOptions = isImage
      ? getImageOptionsForOrigin(originProvider)
      : null;

    let ttsOptions = isTts ? await getTtsOptionsForOrigin(originProvider) : null;
    if (isTts && raw.supported_voices && raw.supported_voices.length > 0) {
      const voices = raw.supported_voices.map((voice) => ({
        id: voice,
        label: cleanDisplayName(voice),
        gender: null,
      }));
      ttsOptions = {
        voices,
        formats: ttsOptions?.formats ?? ["mp3", "wav"],
        speeds: ttsOptions?.speeds ?? null,
      };
    }

    const videoOptions = isVideo
      ? getVideoOptionsForOrigin(originProvider)
      : null;

    const catalogModel: CatalogModel = {
      providerId: "openrouter",
      id: modelId,
      canonicalId: `openrouter/${modelId}`,
      name: raw.name?.trim() || cleanDisplayName(modelId),
      originProvider: originProvider,
      inputs,
      outputs,
      capabilities: {
        vision: isVision,
        functionCalling: hasTools,
        webSearch,
        codeExecution: false,
        realtime: false,
        videoReasoning: isVideoReasoning,
        fileInput: hasFileInput,
        supportsStreaming: !isImage && !isVideo,
        supportsSystemPrompt: true,
        reasoning: {
          supported: isReasoning,
          type: reasoningType,
          effortLevels: effortLevels,
          budgetTokens: null,
          canToggleOff: canToggleOff,
          defaultState: defaultState,
        },
      },
      imageOptions,
      ttsOptions,
      videoOptions,
      contextLength:
        raw.context_length ?? raw.top_provider?.context_length ?? null,
      maxOutputTokens:
        raw.top_provider?.max_completion_tokens ??
        raw.per_request_limits?.completion_tokens ??
        null,
      description: raw.description ?? null,
      tags,
      isDeprecated: raw.expiration_date
        ? new Date(raw.expiration_date) <= new Date()
        : false,
    };

    const validated = CatalogModelSchema.parse(catalogModel);
    catalogModels.push(validated);
  }

  return catalogModels;
}
