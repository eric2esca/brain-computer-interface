import type { AIProvider, AIProviderName } from './provider.js';

export type { AIProvider, AIProviderName };

export function createAIProvider(
  providerName: AIProviderName = 'none',
  options: { apiKey?: string; model?: string; ollamaUrl?: string } = {},
): AIProvider {
  switch (providerName) {
    case 'anthropic': {
      if (!options.apiKey) throw new Error('ANTHROPIC_API_KEY is required for AI_PROVIDER=anthropic');
      const { AnthropicProvider } = require('./anthropic.js');
      return new AnthropicProvider(options.apiKey, options.model);
    }
    case 'openai': {
      if (!options.apiKey) throw new Error('OPENAI_API_KEY is required for AI_PROVIDER=openai');
      const { OpenAIProvider } = require('./openai.js');
      return new OpenAIProvider(options.apiKey, options.model);
    }
    case 'gemini': {
      if (!options.apiKey) throw new Error('GEMINI_API_KEY is required for AI_PROVIDER=gemini');
      const { GeminiProvider } = require('./gemini.js');
      return new GeminiProvider(options.apiKey, options.model);
    }
    case 'ollama': {
      const { OllamaProvider } = require('./ollama.js');
      return new OllamaProvider(options.ollamaUrl, options.model);
    }
    case 'none':
    default: {
      const { NoneProvider } = require('./none.js');
      return new NoneProvider();
    }
  }
}
