import * as readline from 'readline';
import { Neurosity } from '@neurosity/sdk';
import { env } from './env.js';
import { KNNClassifier, LABELS, MIN_SAMPLES_TO_PREDICT, type Label } from './classifier/knn.js';
import { extractFeatures, BANDS } from './classifier/features.js';
import { saveTrainingData, loadTrainingData } from './classifier/store.js';
import { createAIProvider } from './ai/index.js';
import type { PowerByBandMessage } from './types.js';

const RECORD_DURATION_MS = 3000;
const PREP_DURATION_MS = 2000;
const CONFIDENCE_THRESHOLD = 0.6;
const QUICK_RECAL_DURATION_MS = 2000; // shorter window for quick recal
const DRIFT_CHECK_DURATION_MS = 5000; // how long to sample EEG on startup drift check

const KEY_MAP: Record<string, Label> = {
  '1': 'neutral',
  '2': 'left',
  '3': 'right',
  '4': 'up',
  '5': 'down',
  '6': 'click',
};

const classifier = new KNNClassifier(7);
loadTrainingData(classifier);

let latestPBB: PowerByBandMessage | null = null;
let isRecording = false;
let recordBuffer: PowerByBandMessage[] = [];

function printStatus() {
  const counts = classifier.samplesPerLabel();
  const ready = classifier.isReady();
  console.log('\n─────────────────────────────────────────');
  console.log(' Crown BCI Trainer');
  console.log('─────────────────────────────────────────');
  console.log(' Record:  [1] neutral  [2] left  [3] right');
  console.log('          [4] up       [5] down  [6] click');
  console.log(' Actions: [r] quick recal  [c] clear label  [w] wipe all  [a] AI analyze  [q] quit');
  console.log('─────────────────────────────────────────');
  console.log(' Samples (need', MIN_SAMPLES_TO_PREDICT, 'each to classify):');
  for (const label of LABELS) {
    const n = counts[label];
    const bar = '█'.repeat(Math.min(n, 30)) + (n > 30 ? '…' : '');
    const status = n >= MIN_SAMPLES_TO_PREDICT ? '✓' : ' ';
    console.log(`  ${status} ${label.padEnd(8)} ${String(n).padStart(3)}  ${bar}`);
  }
  console.log('─────────────────────────────────────────');
  console.log(ready
    ? ' Classifier READY — run main app to start predicting'
    : ` Need more samples to classify (${LABELS.filter(l => counts[l] < MIN_SAMPLES_TO_PREDICT).join(', ')})`
  );
  console.log('');
}

async function recordLabel(label: Label): Promise<void> {
  if (!latestPBB) {
    console.log('[trainer] No EEG data yet — is the Crown connected and streaming?');
    return;
  }

  console.log(`\n[trainer] PREPARE: Think about "${label.toUpperCase()}" in ${PREP_DURATION_MS / 1000}s...`);
  await sleep(PREP_DURATION_MS);

  console.log(`[trainer] RECORDING "${label.toUpperCase()}" for ${RECORD_DURATION_MS / 1000}s — focus now!`);
  isRecording = true;
  recordBuffer = [];

  await sleep(RECORD_DURATION_MS);

  isRecording = false;
  const collected = recordBuffer.length;

  if (collected === 0) {
    console.log('[trainer] No samples collected — check that powerByBand is streaming');
    return;
  }

  for (const pbb of recordBuffer) {
    classifier.addSample(label, extractFeatures(pbb));
  }

  saveTrainingData(classifier);
  console.log(`[trainer] Collected ${collected} samples for "${label}". Total: ${classifier.samplesPerLabel()[label]}`);
  printStatus();
}

async function clearLabel(): Promise<void> {
  process.stdout.write('\nWhich label to clear? (1=neutral 2=left 3=right 4=up 5=down 6=click): ');
  const key = await waitForKey();
  const label = KEY_MAP[key];
  if (!label) { console.log('\nCancelled.'); return; }
  classifier.clearLabel(label);
  saveTrainingData(classifier);
  console.log(`\n[trainer] Cleared all samples for "${label}"`);
  printStatus();
}

/**
 * Quick recalibration — records a short burst (2s) for every label in sequence.
 * Appends to existing data rather than replacing it, so old training is preserved.
 * Total time: ~25 seconds for all 6 labels.
 */
async function quickRecal(): Promise<void> {
  if (!latestPBB) {
    console.log('[trainer] No EEG data yet — is the Crown connected and streaming?');
    return;
  }

  console.log('\n[trainer] ── QUICK RECALIBRATION ──');
  console.log('[trainer] Will record 2s per command to anchor today\'s signal.');
  console.log('[trainer] Press any key to start, or Escape to cancel...');
  const key = await waitForKey();
  if (key === '\u001b') { console.log('Cancelled.'); return; }

  const prevDuration = RECORD_DURATION_MS;
  // Temporarily use shorter duration by patching the buffer logic inline
  for (const label of LABELS) {
    const action = LABEL_HINTS[label];
    console.log(`\n[recal] PREPARE: ${action} in ${PREP_DURATION_MS / 1000}s...`);
    await sleep(PREP_DURATION_MS);

    console.log(`[recal] RECORDING "${label.toUpperCase()}" for ${QUICK_RECAL_DURATION_MS / 1000}s — do it now!`);
    isRecording = true;
    recordBuffer = [];
    await sleep(QUICK_RECAL_DURATION_MS);
    isRecording = false;

    if (recordBuffer.length === 0) {
      console.log(`[recal] No samples for ${label} — skipping`);
      continue;
    }

    for (const pbb of recordBuffer) {
      classifier.addSample(label, extractFeatures(pbb));
    }
    console.log(`[recal] +${recordBuffer.length} samples for ${label}`);
  }

  saveTrainingData(classifier);
  console.log('\n[recal] Done! Classifier updated with today\'s signal.');
  printStatus();
}

/** Short labels shown during quick recal to remind you what action to do */
const LABEL_HINTS: Record<Label, string> = {
  neutral: 'Relax completely, stay still',
  left:    'Squeeze LEFT hand',
  right:   'Squeeze RIGHT hand',
  up:      'Clench toes UPWARD',
  down:    'Press feet DOWN into floor',
  click:   'Press TONGUE to roof of mouth',
};

/**
 * Startup drift check — collects 5s of resting EEG and compares it
 * to stored neutral training samples. Warns if distribution has shifted.
 */
async function checkDriftOnStartup(): Promise<void> {
  const neutralCount = classifier.samplesPerLabel()['neutral'];
  if (neutralCount < 5) return; // not enough training data to compare

  console.log(`\n[drift] Collecting ${DRIFT_CHECK_DURATION_MS / 1000}s of resting EEG to check for signal drift...`);
  console.log('[drift] Please sit still and relax (neutral state).');

  isRecording = true;
  recordBuffer = [];
  await sleep(DRIFT_CHECK_DURATION_MS);
  isRecording = false;

  if (recordBuffer.length === 0) {
    console.log('[drift] No samples collected — skipping drift check');
    return;
  }

  // Compare current EEG features to stored neutral samples
  const currentFeatures = recordBuffer.map(pbb => extractFeatures(pbb));
  const currentMean = averageFeatures(currentFeatures);

  // Get stored neutral features
  const storedSamples = (classifier as any).samples as { label: Label; features: number[] }[];
  const neutralFeatures = storedSamples.filter(s => s.label === 'neutral').map(s => s.features);
  const neutralMean = averageFeatures(neutralFeatures);

  if (currentMean.length === 0 || neutralMean.length === 0) return;

  // Euclidean distance between current and stored neutral means
  const distance = Math.sqrt(
    currentMean.reduce((sum, v, i) => sum + (v - neutralMean[i]) ** 2, 0)
  );

  // Normalize by feature count so it's comparable regardless of dimensions
  const normalizedDist = distance / Math.sqrt(currentMean.length);

  const LOW = 0.3;
  const HIGH = 0.7;

  if (normalizedDist < LOW) {
    console.log(`[drift] ✓ Signal looks stable (drift score: ${normalizedDist.toFixed(3)}). Good to go!`);
  } else if (normalizedDist < HIGH) {
    console.log(`[drift] ⚠ Moderate drift detected (score: ${normalizedDist.toFixed(3)}). Consider pressing [r] for a quick recal before testing.`);
  } else {
    console.log(`[drift] ✗ High drift detected (score: ${normalizedDist.toFixed(3)}). Press [r] to recalibrate — accuracy will likely be poor without it.`);
  }
}

async function wipeAllData(): Promise<void> {
  process.stdout.write('\nWipe ALL training data and start fresh? (y/n): ');
  const key = await waitForKey();
  if (key !== 'y') { console.log('\nCancelled.'); return; }
  for (const label of LABELS) classifier.clearLabel(label);
  saveTrainingData(classifier);
  console.log('\n[trainer] All training data wiped. Starting fresh.');
  printStatus();
}

async function analyzeWithAI(): Promise<void> {
  const ai = createAIProvider(env.AI_PROVIDER, {
    apiKey: env.ANTHROPIC_API_KEY ?? env.GEMINI_API_KEY ?? env.OPENAI_API_KEY,
    model: env.AI_MODEL,
  });

  if (ai.name === 'none') {
    console.log('[trainer] No AI provider configured. Set AI_PROVIDER in .env');
    return;
  }

  console.log(`\n[trainer] Analyzing with ${ai.name} (${env.AI_MODEL ?? 'default model'})...`);

  const counts = classifier.samplesPerLabel();
  const total = classifier.sampleCount;

  // Build per-label band power summaries from stored samples
  const data = (classifier as any).samples as { label: Label; features: number[]; timestamp: number }[];
  const summaries: Record<string, string> = {};
  for (const label of LABELS) {
    const labelSamples = data.filter(s => s.label === label);
    if (labelSamples.length === 0) { summaries[label] = 'no data'; continue; }
    const avg = averageFeatures(labelSamples.map(s => s.features));
    // Group by band (40 features = 5 bands × 8 channels)
    const bandLines: string[] = [];
    BANDS.forEach((band, bi) => {
      const vals = avg.slice(bi * 8, bi * 8 + 8).map(v => v.toFixed(3));
      bandLines.push(`    ${band}: [${vals.join(', ')}]`);
    });
    summaries[label] = bandLines.join('\n');
  }

  const prompt = `I'm training a brain-computer interface (BCI) with a Neurosity Crown EEG headset.
I'm collecting training data to classify 6 mental commands: neutral, left, right, up, down, click.
I'll use a KNN classifier on band power features (delta/theta/alpha/beta/gamma) from 8 EEG channels.

Training data summary:
- Total samples: ${total}
- Samples per command: ${LABELS.map(l => `${l}=${counts[l]}`).join(', ')}
- Minimum needed per command: ${MIN_SAMPLES_TO_PREDICT}
- Confidence threshold for triggering: ${CONFIDENCE_THRESHOLD}

Average band power per command (8 channels each):
${LABELS.map(l => `${l.toUpperCase()}:\n${summaries[l]}`).join('\n\n')}

Please analyze:
1. Which commands appear to have the most distinct EEG signatures based on the band power values?
2. Which commands might be hard to distinguish from each other (similar patterns)?
3. What mental strategies should I try for commands that look similar or inconsistent?
4. Any recommendations for improving my training data or classifier settings?
5. Do I have enough samples, or should I record more?`;

  try {
    const response = await ai.complete(prompt,
      'You are an EEG/BCI expert. Be concise and actionable. Format your response clearly with numbered sections.'
    );
    console.log('\n══════════ AI Analysis ══════════');
    console.log(response);
    console.log('═════════════════════════════════\n');
  } catch (e: any) {
    console.error('[trainer] AI error:', e.message);
  }
}

function averageFeatures(samples: number[][]): number[] {
  if (samples.length === 0) return [];
  const n = samples[0].length;
  const avg = new Array<number>(n).fill(0);
  for (const s of samples) for (let i = 0; i < n; i++) avg[i] += s[i];
  return avg.map(v => v / samples.length);
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function waitForKey(): Promise<string> {
  return new Promise(resolve => {
    process.stdin.once('data', chunk => resolve(chunk.toString().trim()));
  });
}

async function main() {
  const neurosity = new Neurosity({ deviceId: env.NEUROSITY_DEVICE_ID });
  console.log('[trainer] Logging in to Neurosity...');
  await neurosity.login({ email: env.NEUROSITY_EMAIL, password: env.NEUROSITY_PASSWORD });
  console.log('[trainer] Connected.');

  const pbbSub = neurosity.brainwaves('powerByBand').subscribe({
    next: (pbb: any) => {
      const bands = pbb.data ?? pbb;
      const msg: PowerByBandMessage = {
        type: 'powerByBand',
        timestamp: pbb.info?.startTime ?? Date.now(),
        channelNames: pbb.info?.channelNames ?? [],
        delta: bands.delta ?? [],
        theta: bands.theta ?? [],
        alpha: bands.alpha ?? [],
        beta: bands.beta ?? [],
        gamma: bands.gamma ?? [],
      };
      latestPBB = msg;
      if (isRecording) recordBuffer.push(msg);
    },
    error: (e: unknown) => console.error('[trainer] stream error', e),
  });

  // Set up raw keypress mode
  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.isTTY) process.stdin.setRawMode(true);

  printStatus();

  // Wait briefly for EEG stream to warm up, then run drift check
  console.log('[trainer] Waiting for EEG stream...');
  await sleep(2000);
  await checkDriftOnStartup();

  console.log('\nWaiting for keypress...\n');

  process.stdin.on('keypress', async (_str: string, key: readline.Key) => {
    if (isRecording) return; // ignore input while recording

    const ch = key.sequence ?? '';

    if (key.ctrl && key.name === 'c') {
      cleanup();
      process.exit(0);
    }

    if (ch === 'q') {
      console.log('\n[trainer] Saving and quitting...');
      saveTrainingData(classifier);
      cleanup();
      process.exit(0);
    }

    if (ch === 'a') {
      await analyzeWithAI();
      return;
    }

    if (ch === 'c') {
      await clearLabel();
      return;
    }

    if (ch === 'r') {
      await quickRecal();
      return;
    }

    if (ch === 'w') {
      await wipeAllData();
      return;
    }

    if (ch === 's') {
      printStatus();
      return;
    }

    const label = KEY_MAP[ch];
    if (label) {
      await recordLabel(label);
    }
  });

  function cleanup() {
    pbbSub.unsubscribe();
    if (process.stdin.isTTY) process.stdin.setRawMode(false);
  }

  process.on('SIGINT', () => { cleanup(); process.exit(0); });
  process.on('SIGTERM', () => { cleanup(); process.exit(0); });
}

main().catch(e => { console.error('[trainer] fatal:', e); process.exit(1); });
