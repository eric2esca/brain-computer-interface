import { Neurosity } from '@neurosity/sdk';
import { env } from './env.js';
import type {
  RawEpochMessage,
  PowerByBandMessage,
  StatusMessage,
  CommandMessage,
} from './types.js';
import type { RealtimeServer } from './ws.js';
import { KNNClassifier } from './classifier/knn.js';
import { extractFeatures } from './classifier/features.js';
import { loadTrainingData } from './classifier/store.js';

const CONFIDENCE_THRESHOLD = 0.6;
const COMMAND_DEBOUNCE_MS = 750; // don't re-emit same command faster than this

// Drift detection: if rolling average confidence drops below this, warn
const DRIFT_WINDOW = 20;       // look at last N predictions
const DRIFT_WARN_THRESHOLD = 0.52; // avg confidence below this = likely drift
const DRIFT_WARN_INTERVAL_MS = 30_000; // don't spam the warning more than once per 30s

export async function startNeurosity(server: RealtimeServer) {
  const neurosity = new Neurosity({ deviceId: env.NEUROSITY_DEVICE_ID });

  // Load any saved training data — classifier silently skips prediction until ready
  const classifier = new KNNClassifier(7);
  const loaded = loadTrainingData(classifier);
  if (loaded) {
    console.log(`[neurosity] classifier loaded, ready=${classifier.isReady()}`);
  }

  let lastCommandTime = 0;
  let lastCommandLabel = '';

  // Drift detection state
  const confidenceWindow: number[] = [];
  let lastDriftWarnTime = 0;

  server.broadcast({
    type: 'status',
    status: 'starting',
    message: 'Connecting to Neurosity...',
  } satisfies StatusMessage);

  await neurosity.login({
    email: env.NEUROSITY_EMAIL,
    password: env.NEUROSITY_PASSWORD,
  });

  console.log('[neurosity] logged in');

  server.broadcast({
    type: 'status',
    status: 'connected',
    message: 'Logged in to Neurosity',
  } satisfies StatusMessage);

  const rawSub = neurosity.brainwaves('raw').subscribe({
    next: (epoch: any) => {
      const msg: RawEpochMessage = {
        type: 'raw',
        timestamp: epoch.info?.startTime ?? Date.now(),
        samplingRate: epoch.info?.samplingRate ?? 256,
        channelNames: epoch.info?.channelNames ?? [],
        data: epoch.data ?? [],
      };

      console.log(
        `[raw] ${msg.channelNames.length} channels x ${msg.data[0]?.length ?? 0} samples`,
      );

      server.broadcast(msg);
    },
    error: (error: unknown) => {
      console.error('[raw] stream error', error);
      server.broadcast({
        type: 'status',
        status: 'error',
        message: 'Raw stream error',
      });
    },
  });

  const pbbSub = neurosity.brainwaves('powerByBand').subscribe({
    next: (pbb: any) => {
      // SDK v7: band data is nested under pbb.data, not top-level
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

      console.log(
        `[pbb] alpha[0]=${msg.alpha[0]?.toFixed(4) ?? 'n/a'} beta[0]=${msg.beta[0]?.toFixed(4) ?? 'n/a'} channels=${msg.channelNames.length}`,
      );

      server.broadcast(msg);

      // Run classifier if we have training data
      const features = extractFeatures(msg);
      const prediction = classifier.predict(features);

      if (prediction) {
        // Rolling confidence window for drift detection
        confidenceWindow.push(prediction.confidence);
        if (confidenceWindow.length > DRIFT_WINDOW) confidenceWindow.shift();

        if (confidenceWindow.length === DRIFT_WINDOW) {
          const avg = confidenceWindow.reduce((a, b) => a + b, 0) / DRIFT_WINDOW;
          const now = Date.now();
          if (avg < DRIFT_WARN_THRESHOLD && now - lastDriftWarnTime > DRIFT_WARN_INTERVAL_MS) {
            lastDriftWarnTime = now;
            console.warn(`[drift] ⚠ Rolling confidence avg=${(avg * 100).toFixed(0)}% — signal may have drifted. Run "npm run train" and press [r] to quick-recalibrate.`);
            server.broadcast({ type: 'status', status: 'error', message: `Signal drift detected (avg confidence ${(avg * 100).toFixed(0)}%). Recalibration recommended.` });
          }
        }

        // Always log prediction so you can see what's happening (even below threshold)
        const pct = (prediction.confidence * 100).toFixed(0);
        const thresholdMark = prediction.confidence >= CONFIDENCE_THRESHOLD ? '>>>' : '   ';
        console.log(`[predict] ${thresholdMark} ${prediction.label.padEnd(8)} ${pct}% | features=${features.length}`);

        if (prediction.confidence >= CONFIDENCE_THRESHOLD) {
          const now = Date.now();
          const timeSinceLast = now - lastCommandTime;
          const sameAsLast = prediction.label === lastCommandLabel;

          if (timeSinceLast >= COMMAND_DEBOUNCE_MS || !sameAsLast) {
            lastCommandTime = now;
            lastCommandLabel = prediction.label;

            const cmd: CommandMessage = {
              type: 'command',
              command: prediction.label,
              confidence: prediction.confidence,
              timestamp: now,
            };
            console.log(`[cmd] *** ${cmd.command.toUpperCase()} (${pct}%) ***`);
            server.broadcast(cmd);
          }
        }
      } else {
        console.log(`[predict] not ready — features=${features.length}`);
      }
    },
    error: (error: unknown) => {
      console.error('[powerByBand] stream error', error);
      server.broadcast({
        type: 'status',
        status: 'error',
        message: 'PowerByBand stream error',
      });
    },
  });

  return () => {
    rawSub.unsubscribe();
    pbbSub.unsubscribe();
  };
}
