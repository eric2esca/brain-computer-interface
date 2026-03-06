# Crown AR Control

Brain-computer interface for AR glasses using the Neurosity Crown EEG headset.
Streams real-time brainwave data, classifies mental commands via a custom KNN classifier,
and broadcasts commands over WebSocket for an AR heads-up display.

## Commands

Physical motor actions produce much stronger, more distinct EEG signals than pure mental imagery.
Start with these physical anchors — once classification is working well, you can gradually shift
to just imagining the movement.

| Command | Physical Action | Why It Works |
|---------|----------------|--------------|
| `neutral` | Completely still, relax everything | Establishes a clean baseline — most important class |
| `left` | Flex / squeeze left hand | Activates right motor cortex (C4 channel) |
| `right` | Flex / squeeze right hand | Activates left motor cortex (C3 channel) |
| `up` | Clench both toes upward | Activates leg/foot motor area (top of motor strip) |
| `down` | Press feet into the floor | Distinct foot pressure pattern from toe clench |
| `click` | Press tongue to roof of mouth | Unique oral motor pattern, very repeatable |

---

## Requirements

- [Neurosity Crown](https://neurosity.co) headset
- Node.js 18+
- Neurosity account + device ID

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create your `.env` file

```bash
cp .env.example .env   # or create it manually
```

Fill in:

```env
# Neurosity credentials (required)
NEUROSITY_DEVICE_ID=your_device_id
NEUROSITY_EMAIL=your@email.com
NEUROSITY_PASSWORD=yourpassword
PORT=8787

# AI provider (optional — enhances training analysis)
# Options: anthropic | gemini | ollama | none
AI_PROVIDER=gemini
GEMINI_API_KEY=AIza...
AI_MODEL=gemini-2.5-flash
```

> **Finding your Device ID:** Log into [console.neurosity.co](https://console.neurosity.co), go to your device settings.

> **Free Gemini API key:** [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey) — no credit card needed.

---

## Usage

### Step 1 — Train your commands

Put on the Crown and run the training CLI:

```bash
npm run train
```

**Trainer controls:**

| Key | Action |
|-----|--------|
| `1` | Record **neutral** (rest state) |
| `2` | Record **left** |
| `3` | Record **right** |
| `4` | Record **up** |
| `5` | Record **down** |
| `6` | Record **click** |
| `c` | Clear all samples for one label (redo a command) |
| `a` | AI analysis of your EEG patterns |
| `s` | Show current sample counts |
| `q` | Save and quit |

**Recording flow:**
1. Press a number key
2. A 2-second **prepare** window starts — begin mentally rehearsing the action
3. A 3-second **record** window collects your EEG
4. Samples are auto-saved to `data/training.json`

**Recommended training:**
- Record each command **15–25 times**
- Take short breaks between recording sessions (fatigue affects EEG)
- Try different mental strategies if one isn't working
- Use `[a]` AI analysis after each round to get feedback on your patterns

### Step 2 — Run the server

```bash
npm run dev
```

The server starts on `ws://localhost:8787`. It will:
- Stream raw EEG and band power data
- Auto-load your training data
- Classify your mental state on each EEG sample
- Broadcast commands when confidence ≥ 60%

**Console output:**
```
[ws] listening on ws://localhost:8787
[store] loaded 120 samples from disk
[neurosity] classifier loaded, ready=true
[pbb] alpha[0]=0.4231 beta[0]=0.1823 channels=8
[cmd] left (85%)
[cmd] left (71%)
[cmd] neutral (100%)
```

---

## WebSocket Protocol

AR glasses (or any client) connect to `ws://localhost:8787` and receive JSON messages:

### Status message
```json
{ "type": "status", "status": "connected", "message": "Logged in to Neurosity" }
```

### Command message (the main one for AR UI)
```json
{ "type": "command", "command": "left", "confidence": 0.85, "timestamp": 1234567890 }
```
Commands: `neutral` | `left` | `right` | `up` | `down` | `click`

### Band power message (raw data for analysis)
```json
{
  "type": "powerByBand",
  "timestamp": 1234567890,
  "channelNames": ["CP3","C3","F5","PO3","PO4","F6","C4","CP4"],
  "delta": [0.1, 0.2, ...],
  "theta": [0.3, 0.1, ...],
  "alpha": [0.4, 0.5, ...],
  "beta":  [0.2, 0.1, ...],
  "gamma": [0.05, 0.03, ...]
}
```

### Raw EEG message (256Hz signal)
```json
{
  "type": "raw",
  "timestamp": 1234567890,
  "samplingRate": 256,
  "channelNames": ["CP3","C3","F5","PO3","PO4","F6","C4","CP4"],
  "data": [[...16 samples per channel...]]
}
```

---

## AI Analysis

With an AI provider configured, press `a` in the trainer to get:
- Which of your commands have the most distinct EEG signatures
- Which commands might be hard to distinguish
- Personalized mental strategy recommendations
- Suggestions for improving your training data

**Recommended models by use case:**
| Model | Use for |
|-------|---------|
| `gemini-2.0-flash-lite` | Quick checks during training (very cheap) |
| `gemini-2.5-flash` | Default — good balance of quality and cost |
| `gemini-2.5-pro` | Deep one-time analysis of your full dataset |

---

## Project Structure

```
src/
  index.ts          — app entry point
  neurosity.ts      — Neurosity connection + live classification
  ws.ts             — WebSocket broadcast server
  env.ts            — environment variable validation
  types.ts          — shared message types
  trainer.ts        — interactive training CLI
  classifier/
    features.ts     — EEG feature extraction (band power → vector)
    knn.ts          — KNN classifier (train + predict)
    store.ts        — save/load training data
  ai/
    index.ts        — AI provider factory
    provider.ts     — AIProvider interface
    anthropic.ts    — Claude (Anthropic)
    gemini.ts       — Gemini (Google)
    openai.ts       — OpenAI (stub, ready to implement)
    ollama.ts       — Ollama (local models, free)
    none.ts         — no-op provider

data/
  training.json     — your saved training data (auto-created)
```

---

## Swapping AI Providers

Change `AI_PROVIDER` in `.env` — no code changes needed:

```env
# Free (local, no internet required)
AI_PROVIDER=ollama
AI_MODEL=llama3          # after: ollama pull llama3

# Free tier (Google)
AI_PROVIDER=gemini
GEMINI_API_KEY=AIza...
AI_MODEL=gemini-2.5-flash

# Paid (Anthropic)
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
AI_MODEL=claude-sonnet-4-6

# Disable AI entirely
AI_PROVIDER=none
```

---

## Tips for Better Classification

1. **Start with physical actions** — use the physical anchors in the Commands table above. Real muscle movement produces much stronger, cleaner EEG signals than pure mental imagery. Once classification is reliable, you can gradually shift to just imagining the movement.
2. **Neutral is the most important class** — record it in your natural resting state, fully relaxed, eyes open, not doing any of the other actions.
3. **Consistency beats intensity** — a small but repeatable physical action beats a forceful inconsistent one. Same squeeze pressure every time.
4. **Interleave commands** — don't record all 20 "left" samples back to back. Do 5 of each command per round, then loop. This prevents mental fatigue carrying over between labels.
5. **If accuracy is low** — press `c` in the trainer to clear a problematic label and re-record it with a more distinct physical action.
6. **If two commands look similar** — press `a` for AI analysis, it will tell you which channels/bands are overlapping and suggest adjustments.
7. **More data helps** — 20–30 samples per command is better than 5–10.
8. **Same conditions** — train in similar lighting/noise conditions to when you'll use it. EEG is sensitive to environment.

---

## Troubleshooting

**`alpha[0]=n/a`** — Crown is streaming but band power data structure is unexpected. Check that the headset has good electrode contact (green status in Neurosity app).

**Classifier not predicting** — Need at least 5 samples per command. Run `npm run train` and record more data.

**Low confidence scores** — Try more training samples or use AI analysis (`a` in trainer) to identify which commands look similar in your EEG.

**WebSocket not connecting** — Check `PORT` in `.env` matches what your AR client expects (default: 8787).
