import type { AIProvider } from './provider.js';

/**
 * Ollama provider — runs local models (llama3, mistral, phi3, etc.) on your machine.
 * Install Ollama: https://ollama.ai
 * Then: ollama pull llama3
 *
 * No API key needed, fully free, works offline.
 */
export class OllamaProvider implements AIProvider {
  readonly name = 'ollama';
  private baseUrl: string;
  private model: string;

  constructor(baseUrl = 'http://localhost:11434', model = 'llama3') {
    this.baseUrl = baseUrl;
    this.model = model;
  }

  async complete(prompt: string, systemPrompt?: string): Promise<string> {
    const body = {
      model: this.model,
      prompt,
      system: systemPrompt,
      stream: false,
    };

    const res = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new Error(`Ollama error: ${res.status} ${res.statusText}. Is Ollama running? Try: ollama serve`);
    }

    const data = (await res.json()) as { response: string };
    return data.response;
  }
}
