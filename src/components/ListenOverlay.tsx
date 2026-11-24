import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, IS_STATIC } from '../lib/api';
import { startRecording, describeMicError, type RecordHandle } from '../lib/audio/recorder';
import { analyseRaga, type RagaAnalysis } from '../lib/audio/analysis';
import { useLibrary } from '../lib/library';
import type { RecognitionResult } from '../lib/types';
import { Badge } from './ui';
import { Close, Info, Logo, Mic, Search, Sparkle, Stop } from './icons';

type Phase = 'intro' | 'starting' | 'recording' | 'recognising' | 'result' | 'error' | 'unconfigured';

const SECONDS = 12;

export function ListenOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [levels, setLevels] = useState<number[]>(Array(28).fill(0.05));
  const [remaining, setRemaining] = useState(SECONDS);
  const [result, setResult] = useState<RecognitionResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<RagaAnalysis | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const handleRef = useRef<RecordHandle | null>(null);
  const navigate = useNavigate();
  const { addToHistory } = useLibrary();

  const reset = useCallback(() => {
    handleRef.current?.cancel();
    handleRef.current = null;
    setPhase('intro');
    setLevels(Array(28).fill(0.05));
    setRemaining(SECONDS);
    setResult(null);
    setError(null);
    setAnalysis(null);
    setAnalysing(false);
  }, []);

  useEffect(() => {
    if (!open) {
      reset();
    }
  }, [open, reset]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);

  const save = useCallback(async (data: RecognitionResult, method: string) => {
    await addToHistory({
      title: data.title ?? 'Unknown',
      artist: data.artist ?? '',
      album: data.album ?? '',
      songId: data.enrichment?.song?.id ?? null,
      ragaId: data.enrichment?.raga?.id ?? null,
      talaId: data.enrichment?.tala?.id ?? null,
      confidence: data.enrichment?.confidence ?? null,
      method,
      provider: data.provider ?? 'AudD',
    });
  }, [addToHistory]);

  const listen = useCallback(async () => {
    setError(null);
    setResult(null);
    setAnalysis(null);
    setPhase('starting');
    try {
      const handle = await startRecording({
        seconds: SECONDS,
        onLevel: (level) => setLevels((prev) => [...prev.slice(1), Math.max(0.05, level)]),
        onTick: (_elapsed, left) => setRemaining(left),
      });
      handleRef.current = handle;
      setPhase('recording');
      const recording = await handle.done;
      handleRef.current = null;
      if (!recording.blob.size) throw new Error('Nothing was recorded. Check that a microphone is connected.');
      setPhase('recognising');
      const data = await api.recognize(recording.blob);
      if (!data.ok) {
        if (data.code === 'PROVIDER_NOT_CONFIGURED' || data.code === 'STATIC_MODE') {
          setError(data.message ?? null);
          setPhase('unconfigured');
          return;
        }
        throw new Error(data.message || data.error || 'Recognition failed.');
      }
      setResult(data);
      setPhase('result');
      if (data.matched && data.title) save(data, 'microphone');
      sessionStorage.setItem('enna.lastClip', '1');
      if (recording.buffer) {
        (window as unknown as { __ennaLastBuffer?: AudioBuffer }).__ennaLastBuffer = recording.buffer;
      }
    } catch (err) {
      setError(describeMicError(err));
      setPhase('error');
    }
  }, [save]);

  const trySample = useCallback(async () => {
    setError(null);
    setResult(null);
    setPhase('recognising');
    try {
      const data = await api.recognizeSample();
      if (!data.ok) {
        setError(data.message ?? 'The sample needs the self-hosted backend.');
        setPhase('unconfigured');
        return;
      }
      setResult(data);
      setPhase('result');
      if (data.matched && data.title) save(data, 'demo-sample');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sample failed.');
      setPhase('error');
    }
  }, [save]);

  const runRagaAnalysis = useCallback(async () => {
    const buffer = (window as unknown as { __ennaLastBuffer?: AudioBuffer }).__ennaLastBuffer;
    if (!buffer) return;
    setAnalysing(true);
    try {
      const pool = await api.analysisPool();
      const samples = buffer.numberOfChannels === 1 ? buffer.getChannelData(0) : buffer.getChannelData(0);
      const res = analyseRaga(samples, buffer.sampleRate, pool, buffer.duration);
      setAnalysis(res);
    } finally {
      setAnalysing(false);
    }
  }, []);

  if (!open) return null;

  const enrichment = result?.enrichment;
  const song = enrichment?.song;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Listen to music" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet">
        <div className="row between" style={{ marginBottom: 18 }}>
          <div className="eyebrow">Listening room</div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <Close size={18} />
          </button>
        </div>

        {phase === 'intro' && (
          <div className="stack gap-16">
            <h2 className="h2" style={{ fontSize: 'clamp(1.6rem, 4vw, 2.1rem)' }}>Hold your phone near the music.</h2>
            <p className="lede" style={{ margin: 0 }}>
              Enna Ragam? listens for twelve seconds, then asks the recognition service what is playing and looks the
              song up in its raga library.
            </p>
            <div className="listen-stage">
              <button type="button" className="orb" style={{ width: '58%', minWidth: 150 }} onClick={listen} aria-label="Start listening">
                <span className="orb-inner">
                  <Mic size={30} />
                  <span className="orb-label">Tap to</span>
                  <span className="orb-listen">Listen</span>
                </span>
              </button>
            </div>
            <div className="row gap-12 wrap" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn btn-ghost" onClick={trySample}>
                <Sparkle size={16} /> Try a sample instead
              </button>
            </div>
            <p className="small muted" style={{ textAlign: 'center', margin: 0 }}>
              Audio goes to your configured recognition provider (AudD) and is not stored on this device.
              {IS_STATIC && ' This static build has no server, so live listening is disabled here.'}
            </p>
          </div>
        )}

        {phase === 'starting' && (
          <div className="listen-stage">
            <div className="listen-visual"><div className="listen-halo" /><div className="listen-ring" /><div className="listen-mic"><Mic size={28} /></div></div>
            <p className="muted">Asking for the microphone…</p>
            <p className="tiny muted">Allow access in the browser prompt. Listening needs https or localhost.</p>
          </div>
        )}

        {phase === 'recording' && (
          <div className="listen-stage">
            <div className="listen-visual">
              <div className="listen-halo" />
              <div className="listen-ring" /><div className="listen-ring" /><div className="listen-ring" />
              <div className="listen-mic"><Mic size={28} /></div>
            </div>
            <div className="listen-time mono">{remaining.toFixed(1)}s</div>
            <div className="level-meter" aria-hidden="true">
              {levels.map((level, i) => (
                <div key={i} className="level-bar" style={{ height: `${Math.round(4 + level * 40)}px`, opacity: 0.5 + level * 0.5 }} />
              ))}
            </div>
            <p className="small muted" style={{ margin: 0 }}>Listening… keep the music playing.</p>
            <div className="row gap-12">
              <button type="button" className="btn btn-primary" onClick={() => handleRef.current?.stop()}>
                <Stop size={15} /> Stop and identify
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => { handleRef.current?.cancel(); reset(); }}>Cancel</button>
            </div>
          </div>
        )}

        {phase === 'recognising' && (
          <div className="listen-stage">
            <div className="listen-visual"><div className="listen-halo" /><div className="listen-ring" /><div className="listen-mic"><Sparkle size={26} /></div></div>
            <p className="muted">Identifying the song…</p>
            <div className="stack gap-8" style={{ width: '100%', maxWidth: 320 }}>
              <div className="skeleton" style={{ height: 12, width: '80%' }} />
              <div className="skeleton" style={{ height: 12, width: '60%' }} />
              <div className="skeleton" style={{ height: 12, width: '70%' }} />
            </div>
          </div>
        )}

        {phase === 'result' && result && (
          <div className="stack gap-16 fade-up">
            {result.demo && (
              <div className="notice">
                <Info size={16} />
                <span>This is the provider's public test clip, used to show the full round-trip without an API token.</span>
              </div>
            )}

            {result.matched ? (
              <>
                <div className="result-head">
                  <div className="artwork">
                    {result.artwork ? <img src={result.artwork} alt="" /> : <Logo size={44} />}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div className="row gap-8 wrap" style={{ marginBottom: 6 }}>
                      <Badge kind="verified">Recognised · {result.provider ?? 'provider'}</Badge>
                    </div>
                    <h2 className="h2" style={{ fontSize: 'clamp(1.4rem, 3.4vw, 1.9rem)' }}>{result.title}</h2>
                    <div className="muted small">{[result.artist, result.album, result.releaseDate?.slice(0, 4)].filter(Boolean).join(' · ')}</div>
                  </div>
                </div>

                {song ? (
                  <div className="fact-grid">
                    <div className="fact">
                      <div className="fact-k">Raga</div>
                      <div className="fact-v">
                        {enrichment?.raga ? <Link to={`/ragas/${enrichment.raga.id}`} style={{ color: 'var(--accent-soft)' }}>{enrichment.raga.name}</Link> : '—'}
                      </div>
                    </div>
                    <div className="fact">
                      <div className="fact-k">Tala</div>
                      <div className="fact-v">
                        {enrichment?.tala ? <Link to={`/talas/${enrichment.tala.id}`} style={{ color: 'var(--accent-soft)' }}>{enrichment.tala.name}</Link> : '—'}
                      </div>
                    </div>
                    <div className="fact">
                      <div className="fact-k">Composer</div>
                      <div className="fact-v">{song.composer || '—'}</div>
                    </div>
                    <div className="fact">
                      <div className="fact-k">{song.kind === 'film' ? 'Film' : 'Language'}</div>
                      <div className="fact-v">{song.kind === 'film' ? song.film || '—' : song.language || '—'}</div>
                    </div>
                  </div>
                ) : (
                  <div className="notice notice-warn">
                    <Info size={16} />
                    <span>
                      The recording was recognised, but it is not in the raga library yet. Raga and tala are shown only when a
                      source confirms them — nothing is guessed here.
                    </span>
                  </div>
                )}

                {enrichment?.candidates && enrichment.candidates.length > 1 && (
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 10 }}>Other library matches</div>
                    <div className="list">
                      {enrichment.candidates.slice(0, 4).map((c) => (
                        <Link key={c.songId} to={`/songs/${c.songId}`} className="list-row">
                          <div style={{ minWidth: 0 }}>
                            <div className="list-title">{c.title}</div>
                            <div className="list-sub">{[c.composer, c.film].filter(Boolean).join(' · ')}</div>
                          </div>
                          <div className="list-meta">
                            {c.ragaName && <span className="chip chip-accent">{c.ragaName}</span>}
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {song && (
                  <div className="row gap-12 wrap">
                    <Link to={`/songs/${song.id}`} className="btn btn-primary btn-sm">Open the song</Link>
                    {enrichment?.raga && <Link to={`/ragas/${enrichment.raga.id}`} className="btn btn-ghost btn-sm">Explore {enrichment.raga.name}</Link>}
                  </div>
                )}

                {!song && (window as unknown as { __ennaLastBuffer?: AudioBuffer }).__ennaLastBuffer && (
                  <div className="stack gap-12" style={{ marginTop: 4 }}>
                    <div className="rule"><span>or estimate from the audio itself</span></div>
                    {!analysis && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={runRagaAnalysis} disabled={analysing}>
                        {analysing ? 'Analysing the clip…' : 'Estimate the raga from this clip'}
                      </button>
                    )}
                    {analysis && (
                      <div className="stack gap-12">
                        <div className="row between">
                          <div className="small muted">Tonic guessed as <strong>{analysis.tonicName}</strong> · {analysis.voicedFrames} pitched frames</div>
                          <Badge kind="predicted">{analysis.confidence} confidence</Badge>
                        </div>
                        {analysis.candidates.slice(0, 3).map((c) => (
                          <div key={c.raga.id} className="confidence-row">
                            <Link to={`/ragas/${c.raga.id}`} className="small" style={{ width: 120, color: 'var(--accent-soft)' }}>{c.raga.name}</Link>
                            <progress className="conf" max={1} value={Math.max(0, Math.min(1, c.score))} />
                            <span className="small muted">{Math.round(c.score * 100)}</span>
                          </div>
                        ))}
                        <p className="tiny muted" style={{ margin: 0 }}>{analysis.caveats[0]}</p>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="stack gap-12">
                <div className="result-head">
                  <div className="artwork"><Logo size={40} /></div>
                  <div>
                    <h2 className="h2" style={{ fontSize: '1.5rem' }}>No match in the catalogue</h2>
                    <p className="muted small" style={{ marginTop: 4 }}>The provider heard music but could not name it. Live concerts, private recordings and amateur performances often fall outside commercial catalogues.</p>
                  </div>
                </div>
              </div>
            )}

            <div className="row gap-12 wrap" style={{ marginTop: 6 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => { reset(); listen(); }}>Listen again</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { onClose(); navigate('/search'); }}>
                <Search size={15} /> Search manually
              </button>
            </div>
          </div>
        )}

        {phase === 'unconfigured' && (
          <div className="stack gap-16">
            <h2 className="h2" style={{ fontSize: '1.6rem' }}>Recognition needs a provider token</h2>
            <p className="lede" style={{ margin: 0 }}>
              {error || 'Live microphone recognition runs on the self-hosted API with an AudD token.'}
            </p>
            <div className="card card-pad" style={{ background: 'var(--surface-2)' }}>
              <div className="eyebrow" style={{ marginBottom: 10 }}>Turn it on</div>
              <ol className="small muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8 }}>
                <li>Create a free key at audd.io (300 requests, no card).</li>
                <li>Add <code>AUDD_TOKEN=your_key</code> to <code>.env</code> next to <code>server/</code>.</li>
                <li>Restart the server, then press Listen again.</li>
              </ol>
            </div>
            <div className="row gap-12 wrap">
              <button type="button" className="btn btn-primary btn-sm" onClick={trySample}><Sparkle size={15} /> Try the sample instead</button>
              <a className="btn btn-ghost btn-sm" href="https://dashboard.audd.io/" target="_blank" rel="noreferrer">Get an AudD key</a>
            </div>
            <p className="tiny muted" style={{ margin: 0 }}>
              Search, the raga explorer and the tala reference all work without a token.
            </p>
          </div>
        )}

        {phase === 'error' && (
          <div className="stack gap-16">
            <h2 className="h2" style={{ fontSize: '1.6rem' }}>That didn't work</h2>
            <div className="notice notice-warn"><Info size={16} /><span>{error}</span></div>
            <div className="row gap-12">
              <button type="button" className="btn btn-primary btn-sm" onClick={reset}>Try again</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function ListenOrb({ onClick }: { onClick: () => void }) {
  return (
    <div className="orb-stage">
      <div className="orb-halo" />
      <div className="orb-ring" /><div className="orb-ring" /><div className="orb-ring" />
      <div className="orb-ticks"><i /><i /><i /><i /></div>
      <button type="button" className="orb" onClick={onClick} aria-label="Listen and identify music">
        <span className="orb-inner">
          <Mic size={30} />
          <span className="orb-label">Tap to</span>
          <span className="orb-listen">Listen</span>
        </span>
      </button>
    </div>
  );
}
