import type { AIProvider } from './provider.js';

/**
 * OpenAI provider stub — swap in when you want to test GPT-4o etc.
 * Install 'openai' package and uncomment the implementation.
 *
 * npm install openai
 */
export class OpenAIProvider implements AIProvider {
  readonly name = 'openai';

  constructor(_apiKey: string, _model = 'gpt-4o') {
    // TODO: const this.client = new OpenAI({ apiKey })
    console.warn('[ai] OpenAI provider is a stub — responses will be empty');
  }

  async complete(_prompt: string, _systemPrompt?: string): Promise<string> {
    throw new Error('OpenAI provider not yet implemented. Install "openai" package and fill in openai.ts');
  }
}
