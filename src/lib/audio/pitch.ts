// YIN pitch detection (de Cheveigné & Kawahara, 2002), plus a frame-level melody scan.
// This is plain DSP — no model, no network — so it runs on the device and can be inspected.

export interface PitchFrame {
  time: number;
  frequency: number;
  clarity: number;
}

export function yinFrequency(frame: Float32Array, sampleRate: number, threshold = 0.14, minHz = 70, maxHz = 1400): { frequency: number; clarity: number } {
  const half = Math.floor(frame.length / 2);
  const minLag = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxLag = Math.min(half - 1, Math.floor(sampleRate / minHz));
  if (maxLag <= minLag) return { frequency: 0, clarity: 0 };

  const diff = new Float32Array(maxLag + 1);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i < half; i++) {
      const d = frame[i] - frame[i + lag];
      sum += d * d;
    }
    diff[lag] = sum;
  }

  // cumulative mean normalised difference
  const cmnd = new Float32Array(maxLag + 1);
  let running = 0;
  cmnd[0] = 1;
  for (let lag = 1; lag <= maxLag; lag++) {
    running += diff[lag];
    cmnd[lag] = running === 0 ? 1 : (diff[lag] * (lag - minLag + 1)) / running;
  }

  let bestLag = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (cmnd[lag] < threshold) {
      while (lag + 1 <= maxLag && cmnd[lag + 1] < cmnd[lag]) lag++;
      bestLag = lag;
      break;
    }
  }
  if (bestLag < 0) {
    let min = Infinity;
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (cmnd[lag] < min) { min = cmnd[lag]; bestLag = lag; }
    }
    if (!Number.isFinite(min) || min > 0.42) return { frequency: 0, clarity: 0 };
  }

  // parabolic interpolation around the chosen lag
  let lagEstimate = bestLag;
  if (bestLag > minLag && bestLag < maxLag) {
    const a = cmnd[bestLag - 1], b = cmnd[bestLag], c = cmnd[bestLag + 1];
    const denom = 2 * (2 * b - a - c);
    if (denom !== 0) lagEstimate = bestLag + (c - a) / denom;
  }

  const clarity = Math.max(0, Math.min(1, 1 - cmnd[bestLag]));
  return { frequency: sampleRate / lagEstimate, clarity };
}

export function analysePitch(samples: Float32Array, sampleRate: number, frameSize = 2048, hop = 512): PitchFrame[] {
  const frames: PitchFrame[] = [];
  for (let i = 0; i + frameSize < samples.length; i += hop) {
    const frame = samples.subarray(i, i + frameSize);
    // skip near-silent frames
    let energy = 0;
    for (let k = 0; k < frame.length; k += 4) energy += frame[k] * frame[k];
    if (energy / (frame.length / 4) < 1e-5) continue;
    const { frequency, clarity } = yinFrequency(frame, sampleRate);
    if (frequency > 0 && clarity > 0.55) {
      frames.push({ time: i / sampleRate, frequency, clarity });
    }
  }
  return frames;
}
