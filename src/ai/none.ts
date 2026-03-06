import type { AIProvider } from './provider.js';

/** No-op provider — useful for offline testing or when you have no API key */
export class NoneProvider implements AIProvider {
  readonly name = 'none';

  async complete(prompt: string): Promise<string> {
    console.log('[ai:none] prompt (no AI configured):', prompt.slice(0, 80) + '...');
    return 'AI analysis disabled (AI_PROVIDER=none)';
  }
}
