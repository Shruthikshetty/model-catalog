/**
 * Central constants for API endpoints, registry URLs, and shared configurations.
 */

export const URL = {
  OPENAI_MODELS: "https://api.openai.com/v1/models",
  XAI_MODELS: "https://api.x.ai/v1/models",
  XAI_TTS_VOICES: "https://api.x.ai/v1/tts/voices",
  LITELLM_MODELS:
    "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json",
  OPENROUTER_MODELS: "https://openrouter.ai/api/v1/models",
  OPENROUTER_IMAGE_MODELS:
    "https://openrouter.ai/api/v1/models?output_modalities=image",
  OPENROUTER_VIDEO_MODELS:
    "https://openrouter.ai/api/v1/models?output_modalities=video",
  OPENROUTER_AUDIO_MODELS:
    "https://openrouter.ai/api/v1/models?output_modalities=audio",
  OPENROUTER_TTS_MODELS:
    "https://openrouter.ai/api/v1/audio/speech/models",
  GOOGLE_MODELS: "https://generativelanguage.googleapis.com/v1beta/models",
  VERCEL_MODELS: "https://ai-gateway.vercel.sh/v1/models",
  GROQ_MODELS: "https://api.groq.com/openai/v1/models",
  TOGETHER_MODELS: "https://api.together.ai/v1/models",
  TOGETHER_VOICES: "https://api.together.ai/v1/voices",
  FIREWORKS_MODELS: "https://api.fireworks.ai/inference/v1/models",
  POE_MODELS: "https://api.poe.com/v1/models",
  MISTRAL_MODELS: "https://api.mistral.ai/v1/models",
  MISTRAL_VOICES: "https://api.mistral.ai/v1/audio/voices",
  CEREBRAS_MODELS: "https://api.cerebras.ai/v1/models",
  ELEVENLABS_MODELS: "https://api.elevenlabs.io/v1/models",
  ELEVENLABS_VOICES: "https://api.elevenlabs.io/v1/voices",
  NVIDIA_MODELS: "https://integrate.api.nvidia.com/v1/models",
  COHERE_MODELS: "https://api.cohere.com/v1/models",
  ALIBABA_MODELS: "https://dashscope-intl.aliyuncs.com/api/v1/models",
  NINJACHAT_MODELS: "https://www.ninjachat.ai/api/v1/models",
  OPENCODE_MODELS: "https://opencode.ai/zen/v1/models",
  ANTHROPIC_MODELS: "https://api.anthropic.com/v1/models",
  NOKEEP_MODELS: "https://nokeep.ai/v1/models",
  NANOGPT_MODELS: "https://nano-gpt.com/api/v1/models?detailed=true",
  NANOGPT_IMAGE_MODELS: "https://nano-gpt.com/api/v1/image-models?detailed=true",
  NANOGPT_VIDEO_MODELS: "https://nano-gpt.com/api/v1/video-models?detailed=true",
  NANOGPT_AUDIO_MODELS: "https://nano-gpt.com/api/v1/audio-models?detailed=true",
  // Provider/task model list: https://huggingface.co/docs/inference-providers/en/hub-api#list-models
  HUGGINGFACE_MODELS: "https://huggingface.co/api/models",
  // Chat/VLM model list: https://huggingface.co/docs/inference-providers/en/hub-api#list-openai-compatible-models
  HUGGINGFACE_ROUTER_MODELS: "https://router.huggingface.co/v1/models",
  // Cloud-hosted model list: https://docs.ollama.com/cloud/models
  OLLAMA_MODELS: "https://ollama.com/api/tags",
} as const;
