// Two deliberately separate analysis modules, as the brief requires:
//   analyseRaga() — pitch histogram -> tonic candidates -> scale matching
//   analyseTala() — onset envelope -> pulse + cycle -> beat-count matching
// Both are heuristics. They output confidence, never certainty, and the UI labels them so.
import type { Raga, Tala } from '../types';
import { analysePitch } from './pitch';

export const NOTE_NAMES = ['S', 'R1', 'R2', 'G2', 'G3', 'M1', 'M2', 'P', 'D1', 'D2', 'N2', 'N3'];
export const WESTERN = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export interface RagaCandidate {
  raga: Raga;
  score: number;
  matched: number[];
  missing: number[];
  extra: number[];
}

export interface RagaAnalysis {
  tonicPc: number;
  tonicName: string;
  histogram: number[];
  voicedFrames: number;
  seconds: number;
  candidates: RagaCandidate[];
  notes: { pc: number; swara: string; weight: number }[];
  confidence: 'low' | 'medium' | 'high';
  caveats: string[];
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;

export function pitchHistogram(frames: { frequency: number; clarity: number }[]): { histogram: number[]; voiced: number } {
  const hist = new Array(12).fill(0);
  for (const f of frames) {
    if (!f.frequency) continue;
    const midi = 69 + 12 * Math.log2(f.frequency / 440);
    const pc = mod12(Math.round(midi));
    // weight by clarity and favour the middle register (melody, not drones)
    const register = midi > 45 && midi < 90 ? 1 : 0.5;
    hist[pc] += f.clarity * f.clarity * register;
  }
  return { histogram: hist, voiced: frames.length };
}

function scoreScale(hist: number[], scale: number[], tonic: number): { score: number; matched: number[]; missing: number[]; extra: number[] } {
  const total = hist.reduce((a, b) => a + b, 0) || 1;
  const inScale = new Set(scale.map((s) => mod12(s + tonic)));
  let inside = 0, outside = 0;
  const matched: number[] = [];
  const missing: number[] = [];
  const extra: number[] = [];
  for (let pc = 0; pc < 12; pc++) {
    const w = hist[pc] / total;
    if (inScale.has(pc)) {
      inside += w;
      if (w > 0.02) matched.push(pc);
    } else {
      outside += w;
      if (w > 0.06) extra.push(pc);
    }
  }
  for (const s of scale) {
    const pc = mod12(s + tonic);
    if (hist[pc] / total < 0.02) missing.push(pc);
  }
  // reward coverage of the scale, punish energy on notes outside it
  const coverage = matched.length / Math.max(1, scale.length);
  const score = Math.max(0, inside - outside * 0.85 - (1 - coverage) * 0.18);
  return { score, matched, missing, extra };
}

export function analyseRaga(samples: Float32Array, sampleRate: number, ragas: Raga[], durationSeconds: number): RagaAnalysis {
  const frames = analysePitch(samples, sampleRate);
  const { histogram, voiced } = pitchHistogram(frames);
  const total = histogram.reduce((a, b) => a + b, 0) || 1;
  const normalised = histogram.map((v) => v / total);

  const pool = ragas.filter((r) => r.arohana.length >= 4 && (!r.tradition || r.tradition === 'Carnatic'));
  let best = { tonic: 0, score: -1, candidates: [] as RagaCandidate[] };

  for (let tonic = 0; tonic < 12; tonic++) {
    const scored: RagaCandidate[] = pool.map((raga) => {
      const { score, matched, missing, extra } = scoreScale(histogram, raga.arohana, tonic);
      return { raga, score, matched, missing, extra };
    }).sort((a, b) => b.score - a.score);
    // prefer the tonic that also carries real energy (Sa is usually sounded)
    const tonicWeight = normalised[tonic] * 0.12;
    const top = scored.slice(0, 6);
    const aggregate = (top[0]?.score ?? 0) + tonicWeight + (top[1]?.score ?? 0) * 0.15;
    if (aggregate > best.score) best = { tonic, score: aggregate, candidates: top };
  }

  const topScore = best.candidates[0]?.score ?? 0;
  const confidence: RagaAnalysis['confidence'] = voiced < 40 || topScore < 0.32 ? 'low' : topScore > 0.6 && voiced > 120 ? 'high' : 'medium';

  const caveats = [
    'Estimated from a short microphone clip: melody, drone and percussion all land in the same histogram.',
    'Tonic (Sa) is guessed from the clip, so every swara name here is relative to that guess.',
    'A raga is identified by phrases and gamaka, not only by its scale — treat this as a starting point, not a verdict.',
  ];
  if (voiced < 40) caveats.unshift('Very little pitched sound was detected — the result is close to meaningless.');
  if (durationSeconds < 8) caveats.push('Clips under 8 seconds rarely contain enough phrases to separate similar scales.');

  return {
    tonicPc: best.tonic,
    tonicName: WESTERN[best.tonic],
    histogram: normalised,
    voicedFrames: voiced,
    seconds: durationSeconds,
    candidates: best.candidates,
    notes: normalised.map((w, pc) => ({ pc, swara: NOTE_NAMES[mod12(pc - best.tonic)], weight: w })),
    confidence,
    caveats,
  };
}

/* --------------------------------------------------------------------- tala */

export interface TalaAnalysis {
  pulseBpm: number;
  pulsePeriod: number;
  cycleSeconds: number;
  beatsPerCycle: number;
  regularity: number;
  candidates: { tala: Tala; score: number }[];
  onsetCount: number;
  confidence: 'low' | 'medium' | 'high';
  caveats: string[];
}

function onsetEnvelope(samples: Float32Array, sampleRate: number): { env: Float32Array; hop: number } {
  const hop = Math.round(sampleRate * 0.01); // 10 ms
  const frames = Math.floor(samples.length / hop);
  const env = new Float32Array(frames);
  let prev = 0;
  for (let i = 0; i < frames; i++) {
    let energy = 0;
    const start = i * hop;
    for (let k = 0; k < hop; k += 2) energy += samples[start + k] * samples[start + k];
    const rms = Math.sqrt(energy / (hop / 2));
    const flux = Math.max(0, rms - prev);
    env[i] = flux;
    prev = rms * 0.7 + prev * 0.3;
  }
  // light smoothing
  const smooth = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    smooth[i] = (env[Math.max(0, i - 1)] + env[i] * 2 + env[Math.min(frames - 1, i + 1)]) / 4;
  }
  return { env: smooth, hop };
}

function autocorr(env: Float32Array, lagMin: number, lagMax: number): { lag: number; strength: number } {
  let bestLag = lagMin, best = -Infinity;
  const mean = env.reduce((a, b) => a + b, 0) / (env.length || 1);
  for (let lag = lagMin; lag <= lagMax && lag < env.length; lag++) {
    let num = 0, d1 = 0, d2 = 0;
    for (let i = 0; i + lag < env.length; i++) {
      const a = env[i] - mean, b = env[i + lag] - mean;
      num += a * b; d1 += a * a; d2 += b * b;
    }
    const r = num / Math.sqrt((d1 || 1) * (d2 || 1));
    if (r > best) { best = r; bestLag = lag; }
  }
  return { lag: bestLag, strength: Math.max(0, best) };
}

export function analyseTala(samples: Float32Array, sampleRate: number, talas: Tala[]): TalaAnalysis {
  const { env, hop } = onsetEnvelope(samples, sampleRate);
  const frameRate = sampleRate / hop;

  // pulse: 40–200 BPM
  const pulse = autocorr(env, Math.round(frameRate * 60 / 200), Math.round(frameRate * 60 / 40));
  const pulsePeriod = pulse.lag / frameRate;
  const pulseBpm = 60 / pulsePeriod;

  // cycle: 1.2–10 s
  const cycle = autocorr(env, Math.round(frameRate * 1.2), Math.min(Math.round(frameRate * 10), Math.floor(env.length * 0.8)));
  const cycleSeconds = cycle.lag / frameRate;

  const rawBeats = cycleSeconds / pulsePeriod;
  const beatsPerCycle = Math.max(3, Math.min(29, Math.round(rawBeats)));
  const beatError = Math.abs(rawBeats - beatsPerCycle) / Math.max(1, beatsPerCycle);

  const onsetThreshold = env.reduce((a, b) => a + b, 0) / (env.length || 1) * 1.8;
  let onsetCount = 0;
  for (let i = 1; i < env.length - 1; i++) if (env[i] > onsetThreshold && env[i] >= env[i - 1] && env[i] > env[i + 1]) onsetCount++;

  const candidates = talas
    .map((tala) => {
      const beatMatch = tala.beats === beatsPerCycle ? 1 : 1 / (1 + Math.abs(tala.beats - beatsPerCycle));
      const score = beatMatch * 0.65 + cycle.strength * 0.25 + pulse.strength * 0.1 - beatError * 0.2;
      return { tala, score: Math.max(0, Math.min(1, score)) };
    })
    .filter((c) => Math.abs(c.tala.beats - beatsPerCycle) <= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const confidence: TalaAnalysis['confidence'] =
    cycle.strength < 0.22 || pulse.strength < 0.18 ? 'low' : cycle.strength > 0.5 && beatError < 0.12 ? 'medium' : 'low';

  return {
    pulseBpm,
    pulsePeriod,
    cycleSeconds,
    beatsPerCycle,
    regularity: cycle.strength,
    candidates,
    onsetCount,
    confidence,
    caveats: [
      'The beat and the cycle are inferred from onset strength, so rubato, silence and heavy percussion confuse it.',
      'Carnatic tala is counted in aksharas with anga structure; a matching beat count does not prove the tala.',
      'Only a musician following the cycle can confirm a tala with certainty.',
    ],
  };
}
