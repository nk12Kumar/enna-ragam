import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { TalaDiagram } from '../components/ui';
import { playTala, describeAngas } from '../lib/audio/metronome';
import { Play, Stop } from '../components/icons';
import type { Tala } from '../lib/types';

function TalaCard({ tala }: { tala: Tala }) {
  const [beat, setBeat] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [handle, setHandle] = useState<{ stop: () => void } | null>(null);

  const toggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (playing) { handle?.stop(); setPlaying(false); setBeat(-1); return; }
    const h = playTala(tala, 84, 2, (b, loop) => {
      setBeat(b);
      if (b === -1) { setPlaying(false); setBeat(-1); }
      if (loop >= 2 && b === -1) { setPlaying(false); }
    });
    setHandle(h);
    setPlaying(true);
  };

  return (
    <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="row between" style={{ alignItems: 'flex-start' }}>
        <div>
          <Link to={`/talas/${tala.id}`} className="h3" style={{ fontFamily: 'var(--font-display)', fontSize: 19 }}>{tala.commonName}</Link>
          <div className="small muted">{tala.jati} {tala.tala} · {tala.beats} aksharas</div>
        </div>
        <button type="button" className="icon-btn" onClick={toggle} aria-label={playing ? 'Stop' : `Play ${tala.commonName}`}>
          {playing ? <Stop size={16} /> : <Play size={16} />}
        </button>
      </div>
      <TalaDiagram tala={tala} activeBeat={beat} />
      <div className="row between wrap gap-8">
        <span className="chip mono">{describeAngas(tala)}</span>
        {tala.songCount ? <span className="tiny muted">{tala.songCount} songs</span> : null}
      </div>
    </div>
  );
}

export default function Talas() {
  const { data, loading } = useAsync(() => api.talas(), []);
  const items = data?.items ?? [];
  const popular = items.filter((t) => t.popular);
  const all = items;

  return (
    <div className="container section">
      <div className="stack gap-12" style={{ marginBottom: 26 }}>
        <span className="eyebrow">Rhythm</span>
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 5vw, 3rem)' }}>Tala explorer</h1>
        <p className="lede" style={{ margin: 0 }}>
          Seven talas × five jatis make the thirty-five sapta-tala combinations. Press play to hear how the aksharas
          group into angas — the accented clicks mark the start of each group.
        </p>
        <div className="tala-legend" style={{ marginTop: 6 }}>
          <span className="legend-swatch"><i style={{ background: 'var(--ember)' }} /> anga start</span>
          <span className="legend-swatch"><i style={{ background: 'var(--surface-3)', border: '1px solid var(--line)' }} /> akshara</span>
          <span className="legend-swatch"><i style={{ background: 'var(--accent)' }} /> current beat</span>
        </div>
      </div>

      {loading && <div className="grid grid-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 320 }} />)}</div>}

      {!loading && (
        <>
          <h2 className="h2" style={{ fontSize: '1.35rem', margin: '10px 0 14px' }}>In daily use</h2>
          <div className="grid grid-3">
            {popular.map((tala) => <TalaCard key={tala.id} tala={tala} />)}
          </div>

          <div className="rule" style={{ marginTop: 40 }}><span>All {all.filter((t) => !t.popular).length + popular.length} combinations</span></div>
          <div className="grid grid-3">
            {all.filter((t) => !t.popular).map((tala) => (
              <Link key={tala.id} to={`/talas/${tala.id}`} className="card card-link card-pad">
                <div className="row between">
                  <div>
                    <div className="h3" style={{ fontFamily: 'var(--font-display)', fontSize: 16 }}>{tala.system === 'chapu' ? tala.commonName : tala.name}</div>
                    <div className="tiny muted">{tala.angasText} · {tala.system === 'chapu' ? 'chapu' : 'sapta'}</div>
                  </div>
                  <span className="chip mono">{tala.beats}</span>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
