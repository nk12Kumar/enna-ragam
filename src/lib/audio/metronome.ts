// A small tala metronome: one click per akshara, accented at the start of each anga.
// Lets a listener feel why Adi is 4+2+2 rather than just reading it.
import type { Tala } from '../types';

let ctx: AudioContext | null = null;
const getCtx = () => {
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AudioCtx();
  }
  return ctx;
};

function click(at: number, accent: boolean, division = false) {
  const c = getCtx();
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = accent ? 'triangle' : 'sine';
  osc.frequency.setValueAtTime(accent ? 880 : division ? 520 : 660, at);
  const peak = accent ? 0.28 : division ? 0.1 : 0.16;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + (accent ? 0.16 : 0.1));
  osc.connect(gain).connect(c.destination);
  osc.start(at);
  osc.stop(at + 0.2);
}

export interface MetronomeHandle {
  stop: () => void;
  isPlaying: () => boolean;
}

export function playTala(tala: Tala, bpm = 72, loops = 4, onBeat?: (index: number, loop: number) => void): MetronomeHandle {
  const c = getCtx();
  if (c.state === 'suspended') c.resume();
  const beatDur = 60 / bpm;
  const starts = new Set<number>();
  let acc = 0;
  for (const anga of tala.angas) { starts.add(acc); acc += anga; }

  const t0 = c.currentTime + 0.12;
  let beatIndex = 0;
  const total = tala.beats * loops;

  for (let i = 0; i < total; i++) {
    const beat = i % tala.beats;
    const loop = Math.floor(i / tala.beats);
    const at = t0 + i * beatDur;
    click(at, starts.has(beat), angaStart(tala, beat));
    const delay = Math.max(0, (at - c.currentTime) * 1000);
    setTimeout(() => onBeat?.(beat, loop), delay);
    beatIndex = i;
  }

  const endAt = t0 + total * beatDur + 0.2;
  let stopped = false;
  const timer = setTimeout(() => { stopped = true; onBeat?.(-1, loops); }, (endAt - c.currentTime) * 1000);

  return {
    stop: () => { stopped = true; clearTimeout(timer); onBeat?.(-1, 0); },
    isPlaying: () => !stopped,
  };
}

// a "division" click marks the second half of longer anga groups, so a 4-akshara laghu
// is audible rather than four identical ticks
function angaStart(tala: Tala, beat: number): boolean {
  let acc = 0;
  for (const anga of tala.angas) {
    if (beat === acc + Math.floor(anga / 2) && anga >= 3) return true;
    acc += anga;
  }
  return false;
}

export function describeAngas(tala: Tala): string {
  return tala.angas.map((n) => (n === 2 ? 'O' : n === 1 ? 'U' : `|${n}`)).join(' ');
}

export function angaSpans(tala: Tala): { index: number; from: number; length: number; label: string }[] {
  let acc = 0;
  return tala.angas.map((length, index) => {
    const span = { index, from: acc, length, label: length === 2 ? 'drutam' : length === 1 ? 'anudrutam' : 'laghu' };
    acc += length;
    return span;
  });
}
