import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('Set GEMINI_API_KEY in your .env file first');
  process.exit(1);
}

const ai = new GoogleGenAI({ apiKey });

async function main() {
  const pager = await (ai.models as any).list();

  // SDK returns a pager — collect all pages
  const models: any[] = [];
  for await (const model of pager) {
    models.push(model);
  }

  const chatModels = models
    .filter((m) => (m.supportedActions as string[] ?? []).includes('generateContent'))
    .map((m) => (m.name as string).replace('models/', ''));

  console.log('\nModels available on your API key (generateContent):\n');
  chatModels.forEach((name: string) => console.log(' ', name));
  console.log('\nRecommended for this project:');
  console.log('  gemini-2.0-flash-lite  — fastest + cheapest, great for real-time EEG analysis');
  console.log('  gemini-2.5-flash       — smarter with thinking, good for pattern insights');
  console.log('  gemini-2.5-pro         — best quality, use for deep training analysis');
}

main().catch((e) => { console.error(e.message); process.exit(1); });
