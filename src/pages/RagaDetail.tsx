import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { Badge, FavouriteButton, SongRow, SwaraStrip } from '../components/ui';
import { ArrowRight, Clock, External } from '../components/icons';
import { NOTE_NAMES, WESTERN } from '../lib/audio/analysis';

export default function RagaDetail() {
  const { id = '' } = useParams();
  const { data: raga, loading, error } = useAsync(() => api.raga(id), [id]);

  if (loading) {
    return (
      <div className="container section">
        <div className="skeleton" style={{ height: 44, width: '40%', marginBottom: 18 }} />
        <div className="skeleton" style={{ height: 220 }} />
      </div>
    );
  }

  if (error || !raga) {
    return (
      <div className="container section">
        <h2 className="h2">Raga not found</h2>
        <p className="lede"><Link to="/ragas" style={{ color: 'var(--accent-soft)' }}>Back to the raga explorer</Link></p>
      </div>
    );
  }

  const scale = raga.arohana;

  return (
    <div className="container section">
      <Link to="/ragas" className="small muted row gap-8" style={{ marginBottom: 18 }}>
        ← Ragas
      </Link>

      <div className="row between wrap gap-16" style={{ alignItems: 'flex-start', marginBottom: 24 }}>
        <div>
          <div className="row gap-8 wrap" style={{ marginBottom: 10 }}>
            {raga.category === 'melakarta' ? (
              <Badge kind="verified">Melakarta {raga.melakartaNumber}</Badge>
            ) : (
              <Badge kind="plain">{raga.melakartaNumber ? `Janya · mela ${raga.melakartaNumber}` : 'Janya'}</Badge>
            )}
            <span className="badge">{raga.tradition}</span>
            {raga.timeOfDay && <span className="badge"><Clock size={12} /> {raga.timeOfDay}</span>}
          </div>
          <h1 className="display" style={{ fontSize: 'clamp(2.2rem, 5vw, 3.2rem)' }}>{raga.name}</h1>
          <div className="small muted" style={{ marginTop: 8 }}>
            {raga.type && <span>{raga.type} · </span>}
            {raga.songCount} song{raga.songCount === 1 ? '' : 's'} in the library
            {raga.parent && <> · janya of <Link to={`/ragas/${raga.parent.id}`} style={{ color: 'var(--accent-soft)' }}>{raga.parent.name}</Link></>}
          </div>
        </div>
        <div className="row gap-8">
          <FavouriteButton kind="raga" refId={raga.id} label />
          <a className="btn btn-ghost btn-sm" href={raga.source} target="_blank" rel="noreferrer">
            <External size={14} /> Source
          </a>
        </div>
      </div>

      {raga.intro && (
        <p className="lede" style={{ marginBottom: 26, maxWidth: '70ch' }}>{raga.intro}</p>
      )}

      <div className="detail-grid">
        <div className="card card-pad">
          <div className="row between" style={{ marginBottom: 16 }}>
            <div className="eyebrow">Scale</div>
            <span className="tiny muted">{scale.length} of 12 semitones</span>
          </div>
          <SwaraStrip notes={scale} />
          <div className="swara-ladder" style={{ marginTop: 18 }}>
            <div className="ladder-row">
              <span className="ladder-label">Arohana</span>
              <div className="ladder-notes">
                {(raga.arohanaText || '—').split(/\s+/).map((n, i) => (
                  <span key={`${n}-${i}`} className="note-tag">{n}</span>
                ))}
              </div>
            </div>
            <div className="ladder-row">
              <span className="ladder-label">Avarohana</span>
              <div className="ladder-notes">
                {(raga.avarohanaText || '—').split(/\s+/).map((n, i) => (
                  <span key={`${n}-${i}`} className="note-tag">{n}</span>
                ))}
              </div>
            </div>
            <div className="ladder-row">
              <span className="ladder-label">Just notes</span>
              <div className="ladder-notes">
                {[...scale].sort((a, b) => a - b).map((pc) => (
                  <span key={pc} className="note-tag">{NOTE_NAMES[pc]}<span>{WESTERN[pc]}</span></span>
                ))}
              </div>
            </div>
          </div>
          <p className="tiny muted" style={{ marginTop: 14, marginBottom: 0 }}>
            Swaras are relative to Sa. The western names assume Sa = C; the raga itself can start on any tonic.
          </p>
        </div>

        <div className="stack gap-14">
          <div className="fact-grid">
            {raga.vadi && <div className="fact"><div className="fact-k">Vadi</div><div className="fact-v">{raga.vadi}</div></div>}
            {raga.samvadi && <div className="fact"><div className="fact-k">Samvadi</div><div className="fact-v">{raga.samvadi}</div></div>}
            {raga.thaat && <div className="fact"><div className="fact-k">Thaat</div><div className="fact-v">{raga.thaat}</div></div>}
            {raga.similar && <div className="fact"><div className="fact-k">Similar</div><div className="fact-v">{raga.similar}</div></div>}
            <div className="fact"><div className="fact-k">Melakarta</div><div className="fact-v">{raga.melakartaNumber ?? '—'}</div></div>
            <div className="fact"><div className="fact-k">Songs</div><div className="fact-v">{raga.songCount}{raga.filmSongCount ? ` · ${raga.filmSongCount} film` : ''}</div></div>
          </div>

          {raga.sameScale.length > 0 && (
            <div className="card card-pad">
              <div className="eyebrow" style={{ marginBottom: 10 }}>Same scale</div>
              <div className="pills">
                {raga.sameScale.slice(0, 8).map((r) => (
                  <Link key={r.id} to={`/ragas/${r.id}`} className="pill">{r.name}</Link>
                ))}
              </div>
            </div>
          )}

          {raga.derived.length > 0 && (
            <div className="card card-pad">
              <div className="eyebrow" style={{ marginBottom: 10 }}>From melakarta {raga.melakartaNumber}</div>
              <div className="pills">
                {raga.derived.slice(0, 8).map((r) => (
                  <Link key={r.id} to={`/ragas/${r.id}`} className="pill">{r.name}</Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <section style={{ marginTop: 34 }}>
        <div className="row between wrap gap-12" style={{ marginBottom: 12 }}>
          <h2 className="h2" style={{ fontSize: '1.5rem' }}>Songs in {raga.name}</h2>
          <Link to={`/search?q=${encodeURIComponent(raga.name)}`} className="row gap-8 small" style={{ color: 'var(--accent-soft)' }}>
            Search all <ArrowRight size={14} />
          </Link>
        </div>
        {raga.songs.length ? (
          <div className="card card-pad" style={{ paddingTop: 4, paddingBottom: 4 }}>
            <div className="list">
              {raga.songs.map((song, i) => <SongRow key={song.id} song={song} index={i} />)}
            </div>
          </div>
        ) : (
          <div className="empty">
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 17, marginBottom: 6 }}>No songs recorded for this raga yet</div>
            <p className="small muted" style={{ margin: 0 }}>The scale is documented, but the library has no composition or film song linked to it.</p>
          </div>
        )}
      </section>
    </div>
  );
}
