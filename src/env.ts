import 'dotenv/config';
import { z } from 'zod';

const EnvSchema = z.object({
  NEUROSITY_DEVICE_ID: z.string().min(1),
  NEUROSITY_EMAIL: z.string().min(1),
  NEUROSITY_PASSWORD: z.string().min(1),
  PORT: z.coerce.number().default(8787),
  // AI provider: 'anthropic' | 'gemini' | 'ollama' | 'openai' | 'none'
  AI_PROVIDER: z.enum(['anthropic', 'openai', 'gemini', 'ollama', 'none']).default('none'),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  // Gemini: free API key from https://aistudio.google.com/app/apikey
  GEMINI_API_KEY: z.string().optional(),
  // Ollama: local models, no key needed — just point at your Ollama server
  OLLAMA_URL: z.string().optional(),
  // Override the model (e.g. 'gemini-2.0-flash' or 'llama3')
  AI_MODEL: z.string().optional(),
});

export const env = EnvSchema.parse(process.env);
