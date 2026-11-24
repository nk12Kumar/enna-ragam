import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { SongRow, TalaDiagram } from '../components/ui';
import { playTala, describeAngas, angaSpans } from '../lib/audio/metronome';
import { External, Play, Stop } from '../components/icons';

export default function TalaDetail() {
  const { id = '' } = useParams();
  const { data: tala, loading, error } = useAsync(() => api.tala(id), [id]);
  const [bpm, setBpm] = useState(76);
  const [beat, setBeat] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const handleRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => () => handleRef.current?.stop(), []);

  if (loading) return <div className="container section"><div className="skeleton" style={{ height: 300 }} /></div>;
  if (error || !tala) {
    return (
      <div className="container section">
        <h2 className="h2">Tala not found</h2>
        <p className="lede"><Link to="/talas" style={{ color: 'var(--accent-soft)' }}>Back to the tala explorer</Link></p>
      </div>
    );
  }

  const toggle = () => {
    if (playing) {
      handleRef.current?.stop();
      setPlaying(false);
      setBeat(-1);
      return;
    }
    handleRef.current = playTala(tala, bpm, 4, (b) => {
      setBeat(b);
      if (b === -1) setPlaying(false);
    });
    setPlaying(true);
  };

  const spans = angaSpans(tala);

  return (
    <div className="container section">
      <Link to="/talas" className="small muted row gap-8" style={{ marginBottom: 18 }}>← Talas</Link>

      <div className="row between wrap gap-16" style={{ alignItems: 'flex-start', marginBottom: 20 }}>
        <div>
          <div className="row gap-8 wrap" style={{ marginBottom: 10 }}>
            <span className="badge badge-verified"><i className="dot" />{tala.beats} aksharas</span>
            <span className="badge">{tala.jati} jati</span>
            <span className="badge">{tala.tala}</span>
            {tala.popular && <span className="chip chip-accent">Common</span>}
          </div>
          <h1 className="display" style={{ fontSize: 'clamp(2.2rem, 5vw, 3.2rem)' }}>{tala.commonName}</h1>
          <div className="small muted" style={{ marginTop: 8 }}>{tala.name} · {describeAngas(tala)}</div>
        </div>
        <a className="btn btn-ghost btn-sm" href={tala.source} target="_blank" rel="noreferrer"><External size={14} /> Source</a>
      </div>

      <div className="detail-grid">
        <div className="card card-pad" style={{ display: 'grid', placeItems: 'center', gap: 16 }}>
          <TalaDiagram tala={tala} activeBeat={beat} />
          <div className="row gap-12 wrap" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={toggle}>
              {playing ? <Stop size={15} /> : <Play size={15} />} {playing ? 'Stop' : 'Play the cycle'}
            </button>
            <label className="row gap-8 small muted">
              <input
                type="range"
                min={40}
                max={140}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                aria-label="Tempo"
                style={{ accentColor: 'var(--accent)', width: 110 }}
              />
              {bpm} bpm
            </label>
          </div>
          <p className="tiny muted" style={{ textAlign: 'center', margin: 0, maxWidth: '34ch' }}>
            Four cycles, one click per akshara. The higher click is the anga start; the softer one halves a long laghu.
          </p>
        </div>

        <div className="stack gap-16">
          {tala.note && <p className="lede" style={{ margin: 0 }}>{tala.note}</p>}

          <div className="card card-pad">
            <div className="eyebrow" style={{ marginBottom: 12 }}>Anga structure</div>
            <div className="list">
              {spans.map((span) => (
                <div key={span.index} className="list-row">
                  <span className="list-index">{span.index + 1}</span>
                  <div>
                    <div className="list-title" style={{ textTransform: 'capitalize' }}>{span.label}</div>
                    <div className="list-sub">
                      {span.label === 'laghu' ? `${tala.laghuAksharas} aksharas (one per finger count)` : `${span.length} akshara${span.length > 1 ? 's' : ''}`}
                    </div>
                  </div>
                  <div className="list-meta">
                    <span className="chip mono">{span.from + 1}–{span.from + span.length}</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="fact-grid" style={{ marginTop: 14 }}>
              <div className="fact"><div className="fact-k">Cycle length</div><div className="fact-v">{tala.beats} aksharas</div></div>
              <div className="fact"><div className="fact-k">Notation</div><div className="fact-v mono">{tala.angasText}</div></div>
              <div className="fact"><div className="fact-k">Songs here</div><div className="fact-v">{tala.songs?.length ?? 0}</div></div>
            </div>
          </div>
        </div>
      </div>

      <section style={{ marginTop: 30 }}>
        <h2 className="h2" style={{ fontSize: '1.4rem', marginBottom: 12 }}>Songs in {tala.commonName}</h2>
        {tala.songs?.length ? (
          <div className="card card-pad" style={{ paddingTop: 4, paddingBottom: 4 }}>
            <div className="list">
              {tala.songs.map((song, i) => <SongRow key={song.id} song={song} index={i} />)}
            </div>
          </div>
        ) : (
          <div className="empty">
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, marginBottom: 6 }}>No songs linked to this tala</div>
            <p className="small muted" style={{ margin: 0 }}>Most listed songs carry a tala in their source; this combination has none yet.</p>
          </div>
        )}
      </section>
    </div>
  );
}
