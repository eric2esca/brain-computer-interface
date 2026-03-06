import type { PowerByBandMessage } from '../types.js';

export type FeatureVector = number[];

export const BANDS = ['delta', 'theta', 'alpha', 'beta', 'gamma'] as const;
export type Band = typeof BANDS[number];

/**
 * Crown channel layout (indices 0-7):
 * 0=CP3  1=C3  2=F5  3=PO3  4=PO4  5=F6  6=C4  7=CP4
 *
 * Asymmetry pairs (left channel, right channel):
 * - Motor cortex:   C3(1) vs C4(6)
 * - Parietal:      CP3(0) vs CP4(7)
 * - Frontal:       F5(2)  vs F6(5)
 * - Occipital:     PO3(3) vs PO4(4)
 *
 * Asymmetry index = (right - left) / (right + left)
 * Positive = more right activity, Negative = more left activity
 */
const ASYMMETRY_PAIRS: [number, number][] = [
  [1, 6], // C3  vs C4  — primary motor cortex (most important for hand L/R)
  [0, 7], // CP3 vs CP4 — sensorimotor
  [2, 5], // F5  vs F6  — frontal/premotor
  [3, 4], // PO3 vs PO4 — occipital/visual
];

/**
 * Extract feature vector from a powerByBand message.
 *
 * Features (for 8-channel Crown):
 *   - 40 absolute band power values (5 bands × 8 channels)
 *   - 20 lateral asymmetry indices (5 bands × 4 channel pairs)
 * Total: 60 features
 *
 * The asymmetry features are critical for separating left vs right commands
 * since contralateral motor cortex desynchronizes during movement.
 */
export function extractFeatures(msg: PowerByBandMessage): FeatureVector {
  const features: number[] = [];

  // Part 1: absolute band power (40 features)
  for (const band of BANDS) {
    for (const val of msg[band]) {
      features.push(Number.isFinite(val) ? val : 0);
    }
  }

  // Part 2: lateral asymmetry indices (20 features)
  for (const band of BANDS) {
    const vals = msg[band];
    if (vals.length < 7) {
      // Not enough channels — pad with zeros so vector stays consistent
      for (let i = 0; i < ASYMMETRY_PAIRS.length; i++) features.push(0);
      continue;
    }
    for (const [leftIdx, rightIdx] of ASYMMETRY_PAIRS) {
      const l = Number.isFinite(vals[leftIdx]) ? vals[leftIdx] : 0;
      const r = Number.isFinite(vals[rightIdx]) ? vals[rightIdx] : 0;
      const sum = l + r;
      features.push(sum > 1e-10 ? (r - l) / sum : 0);
    }
  }

  return features;
}

export function computeStats(samples: FeatureVector[]): { mean: FeatureVector; std: FeatureVector } {
  if (samples.length === 0) return { mean: [], std: [] };
  const n = samples[0].length;

  const mean = new Array<number>(n).fill(0);
  for (const s of samples) for (let i = 0; i < n; i++) mean[i] += s[i];
  for (let i = 0; i < n; i++) mean[i] /= samples.length;

  const variance = new Array<number>(n).fill(0);
  for (const s of samples) for (let i = 0; i < n; i++) variance[i] += (s[i] - mean[i]) ** 2;
  const std = variance.map(v => Math.sqrt(v / samples.length));

  return { mean, std };
}

export function normalize(features: FeatureVector, mean: FeatureVector, std: FeatureVector): FeatureVector {
  return features.map((v, i) => (std[i] > 1e-10 ? (v - mean[i]) / std[i] : 0));
}
