import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { Badge, FavouriteButton, SwaraStrip } from '../components/ui';
import { External } from '../components/icons';

export default function SongDetail() {
  const { id = '' } = useParams();
  const { data: song, loading, error } = useAsync(() => api.song(id), [id]);

  if (loading) return <div className="container section"><div className="skeleton" style={{ height: 240 }} /></div>;
  if (error || !song) {
    return (
      <div className="container section">
        <h2 className="h2">Song not found</h2>
        <p className="lede"><Link to="/search" style={{ color: 'var(--accent-soft)' }}>Search the library</Link></p>
      </div>
    );
  }

  const facts = [
    ['Composer', song.composer],
    ['Raga', song.ragaName],
    ['Tala', song.talaName],
    [song.kind === 'film' ? 'Film' : 'Language', song.kind === 'film' ? song.film : song.language],
    ['Singer', song.singer],
    ['Year', song.year],
    ['Type', song.kind === 'film' ? 'Film song' : 'Classical composition'],
    ['Source', null],
  ] as const;

  return (
    <div className="container section">
      <Link to={song.ragaId ? `/ragas/${song.ragaId}` : '/search'} className="small muted row gap-8" style={{ marginBottom: 18 }}>
        ← {song.ragaName || 'Search'}
      </Link>

      <div className="row between wrap gap-16" style={{ alignItems: 'flex-start', marginBottom: 22 }}>
        <div style={{ minWidth: 0 }}>
          <div className="row gap-8 wrap" style={{ marginBottom: 10 }}>
            <Badge kind={song.ragaId ? 'verified' : 'unknown'}>{song.ragaId ? 'Raga from source' : 'Raga not recorded'}</Badge>
            <span className="badge">{song.provenance === 'film-list' ? 'Film song list' : 'Composer list'}</span>
          </div>
          <h1 className="display" style={{ fontSize: 'clamp(1.9rem, 4.6vw, 2.9rem)' }}>{song.title}</h1>
          <div className="small muted" style={{ marginTop: 8 }}>
            {[song.composer, song.singer].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div className="row gap-8">
          <FavouriteButton kind="song" refId={String(song.id)} label />
          <a className="btn btn-ghost btn-sm" href={song.source} target="_blank" rel="noreferrer"><External size={14} /> Source</a>
        </div>
      </div>

      <div className="detail-grid">
        <div className="fact-grid">
          {facts.map(([k, v]) => (
            <div className="fact" key={k}>
              <div className="fact-k">{k}</div>
              <div className="fact-v">
                {k === 'Source'
                  ? <a href={song.source} target="_blank" rel="noreferrer">Wikipedia</a>
                  : v ? String(v) : '—'}
              </div>
            </div>
          ))}
        </div>

        <div className="stack gap-14">
          {song.raga && (
            <Link to={`/ragas/${song.raga.id}`} className="card card-link card-pad">
              <div className="row between" style={{ marginBottom: 12 }}>
                <div className="eyebrow">Raga</div>
                <span className="tiny muted">{song.raga.category === 'melakarta' ? `mela ${song.raga.melakartaNumber}` : 'janya'}</span>
              </div>
              <div className="h3" style={{ fontFamily: 'var(--font-display)', fontSize: 20, marginBottom: 12 }}>{song.raga.name}</div>
              <SwaraStrip notes={song.raga.arohana} />
              <div className="tiny muted" style={{ marginTop: 10 }}>{song.raga.arohanaText}</div>
            </Link>
          )}

          {song.tala && (
            <Link to={`/talas/${song.tala.id}`} className="card card-link card-pad">
              <div className="eyebrow" style={{ marginBottom: 8 }}>Tala</div>
              <div className="h3" style={{ fontFamily: 'var(--font-display)', fontSize: 20 }}>{song.tala.commonName}</div>
              <div className="small muted">{song.tala.beats} aksharas · {song.tala.angasText}</div>
            </Link>
          )}

          {!song.ragaId && (
            <div className="notice">
              <span className="small">
                The source lists this song but no raga for it, so none is shown. Guessing a raga from a title would make the
                library less trustworthy, not more.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
