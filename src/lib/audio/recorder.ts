// Microphone capture. Returns both the encoded clip (for the recognition provider)
// and the decoded PCM (for the local raga/tala analysis modules).

export interface Recording {
  blob: Blob;
  buffer: AudioBuffer | null;
  seconds: number;
}

export interface RecordHandle {
  stop: () => Promise<Recording>;
  cancel: () => void;
  duration: number;
  done: Promise<Recording>;
}

const pickMime = () => {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const c of candidates) if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c)) return c;
  return '';
};

export async function startRecording(opts: {
  seconds?: number;
  onLevel?: (level: number) => void;
  onTick?: (elapsed: number, remaining: number) => void;
} = {}): Promise<RecordHandle> {
  const { seconds = 10, onLevel, onTick } = opts;
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser cannot access the microphone. Try Chrome, Edge or Safari over https or localhost.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  const mimeType = pickMime();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 96_000 } : undefined);
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };

  const started = performance.now();
  const data = new Float32Array(analyser.fftSize);
  let raf = 0;
  let cancelled = false;

  const meter = () => {
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    const rms = Math.sqrt(sum / data.length);
    onLevel?.(Math.min(1, rms * 6));
    const elapsed = (performance.now() - started) / 1000;
    onTick?.(elapsed, Math.max(0, seconds - elapsed));
    if (!cancelled && elapsed < seconds) raf = requestAnimationFrame(meter);
  };

  const cleanup = () => {
    cancelAnimationFrame(raf);
    stream.getTracks().forEach((t) => t.stop());
    if (ctx.state !== 'closed') ctx.close().catch(() => {});
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }));
  });

  recorder.start(250);
  raf = requestAnimationFrame(meter);

  let resolveDone: (r: Recording) => void = () => {};
  let settled = false;
  const done = new Promise<Recording>((resolve) => { resolveDone = resolve; });

  const finish = async (): Promise<Recording> => {
    if (settled) return done;
    settled = true;
    const elapsed = (performance.now() - started) / 1000;
    if (recorder.state !== 'inactive') recorder.stop();
    const blob = await stopped;
    cleanup();
    let buffer: AudioBuffer | null = null;
    try {
      const decodeCtx = new AudioCtx();
      buffer = await decodeCtx.decodeAudioData(await blob.arrayBuffer());
      await decodeCtx.close();
    } catch {
      buffer = null;
    }
    const recording = { blob, buffer, seconds: elapsed };
    resolveDone(recording);
    return recording;
  };

  const timer = setTimeout(() => { if (!cancelled) finish().catch(() => {}); }, seconds * 1000);

  return {
    duration: seconds,
    done,
    stop: () => { clearTimeout(timer); return finish(); },
    cancel: () => { cancelled = true; clearTimeout(timer); if (recorder.state !== 'inactive') recorder.stop(); cleanup(); },
  };
}

// Mono float samples averaged across channels, for analysis.
export function describeMicError(err: unknown): string {
  const name = (err as { name?: string })?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Microphone access was blocked. Allow it for this site (the padlock in the address bar), then try again.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No microphone was found on this device. Connect one, then try again.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'The microphone is busy — another app may be using it. Close that app and try again.';
  }
  return err instanceof Error ? err.message : 'Could not start listening.';
}

export function mono(buffer: AudioBuffer): Float32Array {
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0).slice();
  const out = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const ch = buffer.getChannelData(c);
    for (let i = 0; i < out.length; i++) out[i] += ch[i] / buffer.numberOfChannels;
  }
  return out;
}
