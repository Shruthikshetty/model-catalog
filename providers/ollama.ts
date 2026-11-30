import { URL } from "../constants";
import { type CatalogModel, type Modality } from "../types";
import { cleanDisplayName } from "../utils/format";

type OllamaRawModel = {
  name?: string;
  model?: string;
  capabilities?: string[];
};

type OllamaModelsResponse = {
  models: OllamaRawModel[];
};

export async function fetchOllamaModels(): Promise<OllamaRawModel[]> {
  const response = await fetch(URL.OLLAMA_MODELS);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(
      `Failed to fetch models from Ollama Cloud (${response.status}): ${errorText}`,
    );
  }

  const json = (await response.json()) as OllamaModelsResponse;
  if (!Array.isArray(json.models)) {
    throw new Error("Ollama Cloud returned an invalid model list.");
  }
  return json.models;
}

export async function getOllamaCatalog(): Promise<CatalogModel[]> {
  const rawModels = await fetchOllamaModels();
  const catalogModels: CatalogModel[] = [];

  for (const raw of rawModels) {
    const modelId = raw.model || raw.name;
    if (!modelId || !raw.capabilities?.includes("completion")) continue;

    const isVision = raw.capabilities.includes("vision");
    const hasTools = raw.capabilities.includes("tools");
    const isReasoning = raw.capabilities.includes("thinking");
    const inputs: Modality[] = isVision ? ["text", "image"] : ["text"];
    const tags = ["chat"];

    if (isVision) tags.push("vision");
    if (hasTools) tags.push("tools");
    if (isReasoning) tags.push("reasoning");

    catalogModels.push({
      providerId: "ollama",
      id: modelId,
      canonicalId: `ollama/${modelId}`,
      name: cleanDisplayName(modelId),
      originProvider: "ollama",
      inputs,
      outputs: ["text"],
      capabilities: {
        vision: isVision,
        functionCalling: hasTools,
        webSearch: false,
        codeExecution: false,
        realtime: false,
        videoReasoning: false,
        fileInput: false,
        supportsStreaming: true,
        supportsSystemPrompt: true,
        reasoning: {
          supported: isReasoning,
          type: isReasoning ? "toggle" : null,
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
      description: null,
      tags,
      isDeprecated: false,
    });
  }

  return catalogModels;
}
