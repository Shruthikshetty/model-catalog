import { URL as API_URL } from "../constants";
import { type CatalogModel, type Modality } from "../types";
import { cleanDisplayName } from "../utils/format";

// types ------------------------
type HuggingFaceProviderMapping = {
  provider?: string;
  status: string;
  task: string;
};

type HuggingFaceModelCard = {
  model_name?: string;
  description?: string;
  base_model_relation?: string;
};

type HuggingFaceRawModel = {
  id: string;
  tags?: string[];
  cardData?: HuggingFaceModelCard;
  inferenceProviderMapping?:
    | HuggingFaceProviderMapping[]
    | Record<string, HuggingFaceProviderMapping>
    | null;
};

type HuggingFaceRouterProvider = {
  provider: string;
  status: string;
  context_length?: number;
  supports_tools?: boolean;
};

type HuggingFaceRouterModel = {
  id: string;
  owned_by?: string;
  architecture?: {
    input_modalities?: string[];
    output_modalities?: string[];
  };
  providers?: HuggingFaceRouterProvider[];
};

type HuggingFaceRouterResponse = {
  data: HuggingFaceRouterModel[];
};

type TaskMetadata = {
  inputs: Modality[];
  outputs: Modality[];
  tags: string[];
};


// Based on the supplied provider matrix. Hugging Face's provider page and model
// mappings use different slugs for some providers, so both documented aliases
// are accepted (for example, fireworks/fireworks-ai).
// Sources: https://huggingface.co/docs/inference-providers/en/providers
// https://huggingface.co/docs/inference-providers/en/hub-api
const KNOWN_INFERENCE_PROVIDERS = new Set([
  "baseten",
  "cerebras",
  "cohere",
  "deepinfra",
  "fal-ai",
  "featherless-ai",
  "featherless",
  "fireworks-ai",
  "fireworks",
  "groq",
  "hf-inference",
  "novita",
  "nscale",
  "ovhcloud",
  "publicai",
  "replicate",
  "scaleway",
  "together",
  "wavespeed",
  "z-ai",
]);

// Hugging Face does not certify model owners as "official" in the model-list
// response. This is a manually curated namespace allowlist; review an owner's
// Hub page (https://huggingface.co/<owner>) before adding it.
const OFFICIAL_MODEL_OWNERS = new Set(
  [
    "01-ai",
    "AI21Labs",
    "allenai",
    "amazon",
    "BAAI",
    "black-forest-labs",
    "ByteDance-Seed",
    "CohereForAI",
    "deepseek-ai",
    "google",
    "google-bert",
    "HuggingFaceTB",
    "ibm-granite",
    "intfloat",
    "jinaai",
    "Kwai-Kolors",
    "meta-llama",
    "microsoft",
    "MiniMaxAI",
    "mistralai",
    "moonshotai",
    "nvidia",
    "openai",
    "OpenBMB",
    "OpenGVLab",
    "Qwen",
    "Salesforce",
    "Snowflake",
    "stabilityai",
    "Tencent-Hunyuan",
    "tiiuae",
    "THUDM",
    "tencent",
    "thenlper",
    "Wan-AI",
    "zai-org",
  ].map((owner) => owner.toLowerCase()),
);

const TASK_METADATA: Record<string, TaskMetadata> = {
  // Map HF tasks to catalog modalities and tags.
  // https://huggingface.co/docs/inference-providers/en/tasks/index
  // Unsupported tasks are skipped.
  "text-generation": { inputs: ["text"], outputs: ["text"], tags: ["chat"] },
  "text2text-generation": { inputs: ["text"], outputs: ["text"], tags: ["chat"] },
  conversational: { inputs: ["text"], outputs: ["text"], tags: ["chat"] },
  "image-text-to-text": {
    inputs: ["text", "image"],
    outputs: ["text"],
    tags: ["chat", "vision"],
  },
  "visual-question-answering": {
    inputs: ["text", "image"],
    outputs: ["text"],
    tags: ["chat", "vision"],
  },
  "feature-extraction": {
    inputs: ["text"],
    outputs: ["embedding"],
    tags: ["embedding"],
  },
  "text-to-image": {
    inputs: ["text"],
    outputs: ["image"],
    tags: ["image-generation"],
  },
  "image-to-image": {
    inputs: ["image"],
    outputs: ["image"],
    tags: ["image-generation"],
  },
  "text-to-video": {
    inputs: ["text"],
    outputs: ["video"],
    tags: ["video-generation"],
  },
  "automatic-speech-recognition": {
    inputs: ["audio"],
    outputs: ["text"],
    tags: ["stt"],
  },
  "text-to-speech": {
    inputs: ["text"],
    outputs: ["audio"],
    tags: ["tts"],
  },
};

// These are common derivative markers, not an exhaustive taxonomy; the
// publisher allowlist is the primary guard against community uploads.
const DERIVATIVE_TAG_PATTERN =
  /^(?:gguf|gptq|awq|exl2|lora|adapter|peft|merged|merge|quantized|int4|int8)(?:$|[-_:])/i;
const DERIVATIVE_MODEL_ID_PATTERN =
  /(?:^|[-_.])(?:gguf|gptq|awq|exl2|lora|adapter|merged|merge|quantized|int4|int8)(?:$|[-_.])/i;


// Utility functions -------------------
function getNextPageUrl(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  return linkHeader.match(/<([^>]+)>;\s*rel="?next"?/)?.[1] ?? null;
}

function getProviderMappings(
  model: HuggingFaceRawModel,
): HuggingFaceProviderMapping[] {
  const mappings = model.inferenceProviderMapping;
  if (!mappings) return [];
  if (Array.isArray(mappings)) return mappings;

  return Object.entries(mappings).map(([provider, mapping]) => ({
    ...mapping,
    provider: mapping.provider ?? provider,
  }));
}

function isOfficialPublisherModel(model: HuggingFaceRawModel): boolean {
  const owner = model.id.split("/")[0]?.toLowerCase();
  return Boolean(owner && OFFICIAL_MODEL_OWNERS.has(owner));
}

function isExcludedDerivative(model: HuggingFaceRawModel): boolean {
  const tags = model.tags ?? [];
  const relation = model.cardData?.base_model_relation?.toLowerCase();

  if (relation && ["adapter", "merged", "merge", "quantized"].includes(relation)) {
    return true;
  }

  return (
    DERIVATIVE_MODEL_ID_PATTERN.test(model.id) ||
    tags.some(
      (tag) =>
        DERIVATIVE_TAG_PATTERN.test(tag) ||
        /^base_model:(?:adapter|quantized):/i.test(tag),
    )
  );
}

function isModality(value: string): value is Modality {
  return [
    "text",
    "image",
    "audio",
    "video",
    "file",
    "embedding",
  ].includes(value);
}

function toCatalogModel(
  raw: HuggingFaceRawModel,
  mappings: HuggingFaceProviderMapping[],
): CatalogModel | null {
  const inputs = new Set<Modality>();
  const outputs = new Set<Modality>();
  const tags = new Set<string>();

  for (const mapping of mappings) {
    const metadata = TASK_METADATA[mapping.task];
    if (!metadata) continue;
    metadata.inputs.forEach((modality) => inputs.add(modality));
    metadata.outputs.forEach((modality) => outputs.add(modality));
    metadata.tags.forEach((tag) => tags.add(tag));
  }

  if (inputs.size === 0 || outputs.size === 0) return null;

  const modelInputs = [...inputs];
  const modelOutputs = [...outputs];
  const modelTags = [...tags];
  const isVision = modelInputs.includes("image");
  const isChat = modelTags.includes("chat");
  const owner = raw.id.split("/")[0]?.toLowerCase() || "huggingface";

  return {
    providerId: "huggingface",
    id: raw.id,
    canonicalId: `huggingface/${raw.id}`,
    name: raw.cardData?.model_name || cleanDisplayName(raw.id),
    originProvider: owner,
    inputs: modelInputs,
    outputs: modelOutputs,
    capabilities: {
      vision: isVision,
      functionCalling: false,
      webSearch: false,
      codeExecution: false,
      realtime: false,
      videoReasoning: isVision && modelInputs.includes("video"),
      fileInput: modelInputs.includes("file"),
      supportsStreaming: isChat,
      supportsSystemPrompt: isChat,
      reasoning: {
        supported: false,
        type: null,
        effortLevels: null,
        budgetTokens: null,
        canToggleOff: true,
        defaultState: "disabled",
      },
    },
    imageOptions: null,
    ttsOptions: null,
    videoOptions: null,
    contextLength: null,
    maxOutputTokens: null,
    description: raw.cardData?.description ?? null,
    tags: modelTags,
    isDeprecated: false,
  };
}

function toRouterCatalogModel(
  raw: HuggingFaceRouterModel,
): CatalogModel | null {
  const liveProviders = (raw.providers ?? []).filter(
    (provider) =>
      provider.status === "live" &&
      KNOWN_INFERENCE_PROVIDERS.has(provider.provider),
  );
  if (liveProviders.length === 0) return null;

  const inputs = (raw.architecture?.input_modalities ?? []).filter(isModality);
  const outputs = (raw.architecture?.output_modalities ?? []).filter(isModality);
  if (inputs.length === 0 || outputs.length === 0) return null;

  const tags = new Set<string>();
  if (outputs.includes("text")) tags.add("chat");
  if (inputs.includes("image")) tags.add("vision");
  if (outputs.includes("image")) tags.add("image-generation");
  if (outputs.includes("video")) tags.add("video-generation");
  if (outputs.includes("audio")) tags.add("tts");
  if (inputs.includes("audio") && outputs.includes("text")) tags.add("stt");
  if (outputs.includes("embedding")) tags.add("embedding");

  const contextLengths = liveProviders
    .map((provider) => provider.context_length)
    .filter(
      (length): length is number =>
        typeof length === "number" &&
        Number.isInteger(length) &&
        length > 0,
    );

  return {
    providerId: "huggingface",
    id: raw.id,
    canonicalId: `huggingface/${raw.id}`,
    name: cleanDisplayName(raw.id),
    originProvider: raw.id.split("/")[0]?.toLowerCase() || "huggingface",
    inputs,
    outputs,
    capabilities: {
      vision: inputs.includes("image"),
      functionCalling: liveProviders.some((provider) => provider.supports_tools),
      webSearch: false,
      codeExecution: false,
      realtime: false,
      videoReasoning: inputs.includes("video"),
      fileInput: inputs.includes("file"),
      supportsStreaming: outputs.includes("text"),
      supportsSystemPrompt: outputs.includes("text"),
      reasoning: {
        supported: false,
        type: null,
        effortLevels: null,
        budgetTokens: null,
        canToggleOff: true,
        defaultState: "disabled",
      },
    },
    imageOptions: null,
    ttsOptions: null,
    videoOptions: null,
    contextLength:
      contextLengths.length > 0 ? Math.min(...contextLengths) : null,
    maxOutputTokens: null,
    description: null,
    tags: [...tags],
    isDeprecated: false,
  };
}

function mergeCatalogModels(
  first: CatalogModel,
  second: CatalogModel,
): CatalogModel {
  const inputs = [...new Set([...first.inputs, ...second.inputs])];
  const outputs = [...new Set([...first.outputs, ...second.outputs])];

  return {
    ...first,
    inputs,
    outputs,
    capabilities: {
      ...first.capabilities,
      ...second.capabilities,
      vision: first.capabilities.vision || second.capabilities.vision,
      functionCalling:
        first.capabilities.functionCalling ||
        second.capabilities.functionCalling,
      videoReasoning:
        first.capabilities.videoReasoning ||
        second.capabilities.videoReasoning,
      fileInput: first.capabilities.fileInput || second.capabilities.fileInput,
      supportsStreaming:
        first.capabilities.supportsStreaming ||
        second.capabilities.supportsStreaming,
      supportsSystemPrompt:
        first.capabilities.supportsSystemPrompt ||
        second.capabilities.supportsSystemPrompt,
    },
    contextLength:
      first.contextLength === null
        ? second.contextLength
        : second.contextLength === null
          ? first.contextLength
          : Math.min(first.contextLength, second.contextLength),
    maxOutputTokens:
      first.maxOutputTokens ?? second.maxOutputTokens,
    description: first.description ?? second.description,
    tags: [...new Set([...first.tags, ...second.tags])],
  };
}

// Kept for future task-specific catalog support; not included in the active catalog.
async function fetchTaskModels(): Promise<Map<string, CatalogModel>> {
  const firstPageUrl = new URL(API_URL.HUGGINGFACE_MODELS);
  firstPageUrl.searchParams.set("inference_provider", "all");
  firstPageUrl.searchParams.set("sort", "downloads");
  firstPageUrl.searchParams.set("direction", "-1");
  firstPageUrl.searchParams.set("limit", "1000");
  for (const field of [
    "inferenceProviderMapping",
    "pipeline_tag",
    "tags",
    "cardData",
  ]) {
    firstPageUrl.searchParams.append("expand[]", field);
  }

  const catalogModels = new Map<string, CatalogModel>();
  let nextPageUrl: string | null = firstPageUrl.toString();

  while (nextPageUrl) {
    const response = await fetch(nextPageUrl);
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Failed to fetch task models from Hugging Face (${response.status}): ${errorText}`,
      );
    }

    const rawModels = (await response.json()) as HuggingFaceRawModel[];
    if (!Array.isArray(rawModels)) {
      throw new Error("Hugging Face models API returned an invalid response.");
    }

    for (const raw of rawModels) {
      if (!raw.id || !isOfficialPublisherModel(raw) || isExcludedDerivative(raw)) {
        continue;
      }

      const liveMappings = getProviderMappings(raw).filter(
        (mapping) =>
          mapping.status === "live" &&
          mapping.provider !== undefined &&
          KNOWN_INFERENCE_PROVIDERS.has(mapping.provider),
      );
      if (liveMappings.length === 0) continue;

      const model = toCatalogModel(raw, liveMappings);
      if (!model) continue;

      const existing = catalogModels.get(raw.id);
      catalogModels.set(
        raw.id,
        existing ? mergeCatalogModels(existing, model) : model,
      );
    }

    nextPageUrl = getNextPageUrl(response.headers.get("link"));
  }

  return catalogModels;
}

async function fetchRouterModels(): Promise<HuggingFaceRouterModel[]> {
  const response = await fetch(API_URL.HUGGINGFACE_ROUTER_MODELS);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to fetch chat models from Hugging Face router (${response.status}): ${errorText}`,
    );
  }

  const json = (await response.json()) as HuggingFaceRouterResponse;
  if (!Array.isArray(json.data)) {
    throw new Error("Hugging Face router returned an invalid model list.");
  }
  return json.data;
}

/**
 * Fetches live OpenAI-compatible models from Hugging Face Inference Providers,
 * keeping official upstream publishers from the curated provider list.
 */
export async function getHuggingFaceCatalog(): Promise<CatalogModel[]> {
  const routerModels = await fetchRouterModels();
  const catalogModels = new Map<string, CatalogModel>();

  for (const raw of routerModels) {
    if (!isOfficialPublisherModel(raw) || isExcludedDerivative(raw)) continue;

    const model = toRouterCatalogModel(raw);
    if (!model) continue;

    catalogModels.set(raw.id, model);
  }

  return [...catalogModels.values()];
}
