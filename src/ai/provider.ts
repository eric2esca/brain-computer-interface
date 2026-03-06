/**
 * AI provider interface — swap out the implementation via AI_PROVIDER env var.
 * Supported: 'anthropic' (default), 'openai' (stub), 'none'
 */
export interface AIProvider {
  /** Send a prompt, get a text response back */
  complete(prompt: string, systemPrompt?: string): Promise<string>;
  readonly name: string;
}

export type AIProviderName = 'anthropic' | 'openai' | 'gemini' | 'ollama' | 'none';
