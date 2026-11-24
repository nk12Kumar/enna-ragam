import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { startRecording, describeMicError, type RecordHandle } from '../lib/audio/recorder';
import { analyseRaga, analyseTala, type RagaAnalysis, type TalaAnalysis } from '../lib/audio/analysis';
import { Badge, SwaraStrip } from '../components/ui';
import { Mic, Stop, Sparkle } from '../components/icons';
import { NOTE_NAMES } from '../lib/audio/analysis';

type Stage = 'idle' | 'recording' | 'analysing' | 'done' | 'error';
const SECONDS = 15;

export default function Analyse() {
  const [stage, setStage] = useState<Stage>('idle');
  const [remaining, setRemaining] = useState(SECONDS);
  const [error, setError] = useState<string | null>(null);
  const [raga, setRaga] = useState<RagaAnalysis | null>(null);
  const [tala, setTala] = useState<TalaAnalysis | null>(null);
  const handleRef = useRef<RecordHandle | null>(null);

  const run = async () => {
    setError(null); setRaga(null); setTala(null); setStage('recording');
    try {
      const handle = await startRecording({ seconds: SECONDS, onTick: (_e, left) => setRemaining(left) });
      handleRef.current = handle;
      const rec = await handle.done;
      handleRef.current = null;
      if (!rec.buffer) throw new Error('The browser could not decode the recording. Try Chrome, Edge or Safari.');
      setStage('analysing');
      const [pool, talas] = await Promise.all([api.analysisPool(), api.talas()]);
      const samples = rec.buffer.getChannelData(0);
      // analysis is synchronous and CPU-bound: yield once so the spinner paints
      await new Promise((r) => setTimeout(r, 40));
      setRaga(analyseRaga(samples, rec.buffer.sampleRate, pool, rec.seconds));
      setTala(analyseTala(samples, rec.buffer.sampleRate, talas.items));
      setStage('done');
    } catch (err) {
      setError(describeMicError(err));
      setStage('error');
    }
  };

  return (
    <div className="container section">
      <div className="stack gap-12" style={{ marginBottom: 22 }}>
        <span className="eyebrow">On-device analysis · experimental</span>
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 5vw, 3rem)' }}>Estimate raga and tala from audio</h1>
        <p className="lede" style={{ margin: 0 }}>
          Two separate modules run in your browser: pitch tracking builds a swara histogram and scores it against every
          raga scale, while onset tracking estimates a pulse and a cycle. Nothing is uploaded.
        </p>
        <div className="row gap-8 wrap">
          <Badge kind="predicted">Predictions, not facts</Badge>
          <span className="tiny muted">Use this to narrow the field, then confirm with the raga and tala pages.</span>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 22, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-primary" onClick={run} disabled={stage === 'recording' || stage === 'analysing'}>
          <Mic size={16} /> {stage === 'recording' ? `Listening… ${remaining.toFixed(0)}s` : 'Record 15 seconds'}
        </button>
        {stage === 'recording' && (
          <button type="button" className="btn btn-ghost" onClick={() => handleRef.current?.stop()}>
            <Stop size={15} /> Stop early
          </button>
        )}
        {stage === 'analysing' && <span className="small muted"><Sparkle size={14} /> Crunching {SECONDS}s of audio…</span>}
        {stage === 'error' && <span className="small" style={{ color: 'var(--bad)' }}>{error}</span>}
      </div>

      {raga && (
        <div className="detail-grid">
          <div className="card card-pad">
            <div className="row between" style={{ marginBottom: 14 }}>
              <div className="eyebrow">Raga candidates</div>
              <Badge kind="predicted">{raga.confidence} confidence</Badge>
            </div>
            <div className="tiny muted" style={{ marginBottom: 14 }}>
              Tonic guessed as <strong style={{ color: 'var(--ink-2)' }}>{raga.tonicName}</strong> · {raga.voicedFrames} pitched frames in {raga.seconds.toFixed(1)}s
            </div>
            <div className="stack gap-12">
              {raga.candidates.map((c) => (
                <div key={c.raga.id} className="stack gap-8">
                  <div className="row between gap-12">
                    <Link to={`/ragas/${c.raga.id}`} style={{ fontSize: 14 }}>{c.raga.name}</Link>
                    <span className="small muted mono">{Math.round(c.score * 100)}%</span>
                  </div>
                  <progress className="conf" max={1} value={Math.max(0, Math.min(1, c.score))} />
                </div>
              ))}
            </div>
            <div style={{ marginTop: 18 }}>
              <div className="eyebrow" style={{ marginBottom: 8 }}>Detected pitch classes</div>
              <SwaraStrip notes={raga.histogram.map((w, pc) => (w > 0.04 ? pc : -1)).filter((pc) => pc >= 0)} />
              <div className="row gap-8 wrap" style={{ marginTop: 10 }}>
                {raga.notes.filter((n) => n.weight > 0.04).sort((a, b) => b.weight - a.weight).map((n) => (
                  <span key={n.pc} className="chip tiny">{NOTE_NAMES[n.pc]} · {Math.round(n.weight * 100)}%</span>
                ))}
              </div>
            </div>
            <ul className="tiny muted" style={{ marginTop: 16, paddingLeft: 16, lineHeight: 1.7 }}>
              {raga.caveats.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>

          {tala && (
            <div className="card card-pad">
              <div className="row between" style={{ marginBottom: 14 }}>
                <div className="eyebrow">Rhythm estimate</div>
                <Badge kind="predicted">{tala.confidence} confidence</Badge>
              </div>
              <div className="fact-grid" style={{ marginBottom: 16 }}>
                <div className="fact"><div className="fact-k">Pulse</div><div className="fact-v">{tala.pulseBpm.toFixed(0)} bpm</div></div>
                <div className="fact"><div className="fact-k">Cycle</div><div className="fact-v">{tala.cycleSeconds.toFixed(2)}s</div></div>
                <div className="fact"><div className="fact-k">Aksharas</div><div className="fact-v">{tala.beatsPerCycle}</div></div>
                <div className="fact"><div className="fact-k">Onsets</div><div className="fact-v">{tala.onsetCount}</div></div>
              </div>
              <div className="stack gap-10">
                {tala.candidates.length ? tala.candidates.map((c) => (
                  <div key={c.tala.id} className="confidence-row">
                    <Link to={`/talas/${c.tala.id}`} className="small" style={{ width: 120 }}>{c.tala.commonName}</Link>
                    <progress className="conf" max={1} value={c.score} />
                    <span className="small muted">{Math.round(c.score * 100)}</span>
                  </div>
                )) : <p className="small muted">No tala matched the detected cycle length.</p>}
              </div>
              <ul className="tiny muted" style={{ marginTop: 16, paddingLeft: 16, lineHeight: 1.7 }}>
                {tala.caveats.map((c) => <li key={c}>{c}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}

      {stage === 'idle' && (
        <div className="grid grid-3">
          {[
            ['Pitch tracking', 'YIN autocorrelation on 2048-sample frames, weighted by clarity and register.'],
            ['Tonic search', 'Twelve rotations of the pitch-class histogram, each scored against all Carnatic raga scales.'],
            ['Rhythm', 'Onset strength envelope, autocorrelation for pulse (40–200 bpm) and for the cycle (1.2–10 s).'],
          ].map(([title, body]) => (
            <div key={title} className="card card-pad">
              <div className="h3" style={{ fontFamily: 'var(--font-display)', fontSize: 16, marginBottom: 6 }}>{title}</div>
              <p className="small muted" style={{ margin: 0 }}>{body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
