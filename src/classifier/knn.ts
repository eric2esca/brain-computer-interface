import { normalize, computeStats, type FeatureVector } from './features.js';

export type Label = 'neutral' | 'left' | 'right' | 'up' | 'down' | 'click';
export const LABELS: Label[] = ['neutral', 'left', 'right', 'up', 'down', 'click'];

/** Minimum samples per label before we'll make predictions */
export const MIN_SAMPLES_TO_PREDICT = 5;

export interface TrainingSample {
  label: Label;
  features: FeatureVector;
  timestamp: number;
}

export interface Prediction {
  label: Label;
  confidence: number; // 0–1, fraction of k neighbors that agreed
}

export class KNNClassifier {
  private samples: TrainingSample[] = [];
  private mean: FeatureVector = [];
  private std: FeatureVector = [];
  readonly k: number;

  constructor(k = 7) {
    this.k = k;
  }

  get sampleCount() {
    return this.samples.length;
  }

  samplesPerLabel(): Record<Label, number> {
    const counts = Object.fromEntries(LABELS.map(l => [l, 0])) as Record<Label, number>;
    for (const s of this.samples) counts[s.label]++;
    return counts;
  }

  isReady(): boolean {
    const counts = this.samplesPerLabel();
    return LABELS.every(l => counts[l] >= MIN_SAMPLES_TO_PREDICT);
  }

  addSample(label: Label, features: FeatureVector): void {
    this.samples.push({ label, features, timestamp: Date.now() });
    this.recomputeStats();
  }

  predict(features: FeatureVector): Prediction | null {
    if (!this.isReady()) return null;

    // Guard against feature size mismatch (e.g. training data saved before asymmetry features were added)
    const storedSize = this.samples[0]?.features.length ?? 0;
    if (storedSize !== features.length) {
      console.warn(`[knn] Feature size mismatch: training=${storedSize} vs current=${features.length}. Wipe and retrain with [w] in npm run train.`);
      return null;
    }

    const normInput = normalize(features, this.mean, this.std);
    const ranked = this.samples
      .map(s => ({
        label: s.label,
        dist: euclidean(normInput, normalize(s.features, this.mean, this.std)),
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, this.k);

    const votes = Object.fromEntries(LABELS.map(l => [l, 0])) as Record<Label, number>;
    for (const { label } of ranked) votes[label]++;

    const topLabel = LABELS.reduce((a, b) => (votes[a] >= votes[b] ? a : b));
    return { label: topLabel, confidence: votes[topLabel] / this.k };
  }

  /** Remove all samples for a specific label (useful for retraining one command) */
  clearLabel(label: Label): void {
    this.samples = this.samples.filter(s => s.label !== label);
    this.recomputeStats();
  }

  toJSON() {
    return { samples: this.samples, k: this.k };
  }

  loadJSON(data: { samples: TrainingSample[]; k?: number }): void {
    this.samples = data.samples ?? [];
    this.recomputeStats();
  }

  private recomputeStats(): void {
    const { mean, std } = computeStats(this.samples.map(s => s.features));
    this.mean = mean;
    this.std = std;
  }
}

function euclidean(a: FeatureVector, b: FeatureVector): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}
