import { GoogleGenAI } from '@google/genai';
import type { AIProvider } from './provider.js';

export class GeminiProvider implements AIProvider {
  readonly name = 'gemini';
  private client: GoogleGenAI;
  private model: string;

  constructor(apiKey: string, model = 'gemini-2.0-flash-lite') {
    this.client = new GoogleGenAI({ apiKey });
    this.model = model;
  }

  async complete(prompt: string, systemPrompt?: string): Promise<string> {
    const fullPrompt = systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt;
    const response = await this.client.models.generateContent({
      model: this.model,
      contents: fullPrompt,
    });
    return response.text ?? '';
  }
}
