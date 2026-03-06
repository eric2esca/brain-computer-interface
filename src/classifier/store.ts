import * as fs from 'fs';
import * as path from 'path';
import type { KNNClassifier } from './knn.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const TRAINING_FILE = path.join(DATA_DIR, 'training.json');

export function saveTrainingData(classifier: KNNClassifier): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(TRAINING_FILE, JSON.stringify(classifier.toJSON(), null, 2));
  console.log(`[store] saved ${classifier.sampleCount} samples → ${TRAINING_FILE}`);
}

export function loadTrainingData(classifier: KNNClassifier): boolean {
  if (!fs.existsSync(TRAINING_FILE)) return false;
  try {
    const raw = JSON.parse(fs.readFileSync(TRAINING_FILE, 'utf-8'));
    classifier.loadJSON(raw);
    console.log(`[store] loaded ${classifier.sampleCount} samples from disk`);
    return true;
  } catch {
    console.error('[store] failed to load training data — starting fresh');
    return false;
  }
}
