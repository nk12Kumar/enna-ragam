import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { useLibrary } from '../lib/library';
import { ListenOrb } from '../components/ListenOverlay';
import { RagaCard, SectionHead, SwaraStrip } from '../components/ui';
import { ArrowRight, Book, Cycle, Search, Sparkle } from '../components/icons';

export default function Home({ onListen }: { onListen: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const stats = useAsync(() => api.stats(), []);
  const ragas = useAsync(() => api.ragas({ scope: 'popular', limit: 6 }), []);
  const talas = useAsync(() => api.talas(), []);
  const { history } = useLibrary();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(query.trim() ? `/search?q=${encodeURIComponent(query.trim())}` : '/search');
  };

  const counts = stats.data;
  const popularTalas = (talas.data?.items ?? []).filter((t) => t.popular).slice(0, 5);
  const recent = history.slice(0, 4);

  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">Carnatic music · Tamil</span>
            <h1 className="display">
              Hear the music.<br />
              <em>Discover the raga.</em>
            </h1>
            <p className="lede">
              Play a song near your microphone and Enna Ragam? tells you what it is — then shows the raga,
              the tala, the composer and where the facts came from.
            </p>
            <div className="hero-actions">
              <Link to="/ragas" className="btn btn-ghost">
                <Book size={16} /> Browse ragas
              </Link>
              <Link to="/analyse" className="btn btn-ghost">
                <Sparkle size={16} /> Estimate from audio
              </Link>
            </div>

            <form className="hero-search" onSubmit={submit} role="search">
              <div className="field">
                <Search size={17} style={{ color: 'var(--faint)' }} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search a song, composer, raga or film…"
                  aria-label="Search songs, ragas and talas"
                />
                <button type="submit" className="btn btn-primary btn-sm" style={{ padding: '8px 14px' }}>Search</button>
              </div>
            </form>

            <div className="hero-stats">
              <div>
                <div className="stat-value mono">{counts ? counts.ragas.toLocaleString() : '—'}</div>
                <div className="stat-label">Ragas</div>
              </div>
              <div>
                <div className="stat-value mono">{counts ? counts.melakarta ?? 72 : '—'}</div>
                <div className="stat-label">Melakarta</div>
              </div>
              <div>
                <div className="stat-value mono">{counts ? counts.talas : '—'}</div>
                <div className="stat-label">Talas</div>
              </div>
              <div>
                <div className="stat-value mono">{counts ? counts.songs.toLocaleString() : '—'}</div>
                <div className="stat-label">Songs</div>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <ListenOrb onClick={onListen} />
            <p className="small muted" style={{ textAlign: 'center', marginTop: 10 }}>
              Tap the orb, play the music — twelve seconds is enough.
            </p>
          </div>
        </div>
      </section>

      {recent.length > 0 && (
        <section className="section">
          <div className="container">
            <SectionHead
              eyebrow="Your listening"
              title="Recently identified"
              action={<Link to="/library" className="row gap-8 small" style={{ color: 'var(--accent-soft)' }}>All history <ArrowRight size={15} /></Link>}
            />
            <div className="grid grid-4">
              {recent.map((item) => (
                <Link key={item.id} to={item.songId ? `/songs/${item.songId}` : '/library'} className="card card-link card-pad fade-up">
                  <div className="tiny muted" style={{ marginBottom: 6 }}>{new Date(item.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</div>
                  <div className="h3" style={{ fontFamily: 'var(--font-display)', fontSize: 17, marginBottom: 4 }}>{item.title}</div>
                  <div className="small muted" style={{ marginBottom: 10 }}>{item.artist || '—'}</div>
                  {item.ragaName && <span className="chip chip-accent">{item.ragaName}</span>}
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <div className="container">
          <SectionHead
            eyebrow="Reference"
            title="Ragas worth knowing"
            action={<Link to="/ragas" className="row gap-8 small" style={{ color: 'var(--accent-soft)' }}>All {counts?.ragas ?? ''} ragas <ArrowRight size={15} /></Link>}
          />
          <div className="grid grid-3">
            {(ragas.data?.items ?? []).map((raga) => <RagaCard key={raga.id} raga={raga} />)}
            {ragas.loading && Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="card card-pad"><div className="skeleton" style={{ height: 14, width: '50%', marginBottom: 12 }} /><div className="skeleton" style={{ height: 26 }} /></div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="grid grid-2" style={{ alignItems: 'stretch' }}>
            <Link to="/talas" className="card card-link card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <span className="eyebrow">Rhythm</span>
              <h2 className="h2" style={{ fontSize: '1.6rem' }}>Feel the tala</h2>
              <p className="small muted" style={{ margin: 0 }}>
                Every tala is a cycle of aksharas grouped into angas. Tap a tala and hear the grouping: Adi is 4 + 2 + 2,
                Misra Chapu is 3 + 4.
              </p>
              <div className="row gap-8 wrap">
                {popularTalas.map((t) => (
                  <span key={t.id} className="chip chip-indigo">{t.commonName} · {t.beats}</span>
                ))}
              </div>
              <span className="row gap-8 small" style={{ color: 'var(--accent-soft)', marginTop: 'auto' }}>
                Open the tala explorer <ArrowRight size={15} />
              </span>
            </Link>

            <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <span className="eyebrow">How it works</span>
              <h2 className="h2" style={{ fontSize: '1.6rem' }}>Recognised, then verified</h2>
              <ol className="small muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.9 }}>
                <li>Your clip goes to the recognition provider (AudD) and returns a title and artist.</li>
                <li>The title is matched against {counts ? counts.songs.toLocaleString() : 'the'} sourced songs in the library.</li>
                <li>Raga and tala come only from that source record — never from a guess.</li>
                <li>When the song is unknown, the audio analysis can suggest ragas, clearly marked as a prediction.</li>
              </ol>
              <Link to="/about" className="row gap-8 small" style={{ color: 'var(--accent-soft)', marginTop: 'auto' }}>
                How the data is verified <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="rule"><span>Two explorers, one library</span></div>
          <div className="grid grid-3">
            <Link to="/ragas" className="card card-link card-pad">
              <Book size={20} style={{ color: 'var(--accent)' }} />
              <h3 className="h3" style={{ margin: '12px 0 6px' }}>Raga explorer</h3>
              <p className="small muted" style={{ margin: '0 0 12px' }}>Arohana, avarohana, melakarta parent, time of day and the songs that use it.</p>
              <SwaraStrip notes={[0, 2, 4, 7, 9]} showLabels={false} />
            </Link>
            <Link to="/talas" className="card card-link card-pad">
              <Cycle size={20} style={{ color: 'var(--indigo)' }} />
              <h3 className="h3" style={{ margin: '12px 0 6px' }}>Tala explorer</h3>
              <p className="small muted" style={{ margin: '0 0 12px' }}>All 35 sapta-tala combinations with anga structure and an audible cycle.</p>
              <div className="row gap-8">
                <span className="chip">|4 O O</span>
                <span className="chip">|3 O</span>
                <span className="chip">O |7</span>
              </div>
            </Link>
            <Link to="/analyse" className="card card-link card-pad">
              <Sparkle size={20} style={{ color: 'var(--ember)' }} />
              <h3 className="h3" style={{ margin: '12px 0 6px' }}>Audio analysis</h3>
              <p className="small muted" style={{ margin: '0 0 12px' }}>Pitch and onset analysis on the device: tonic, scale candidates, pulse and cycle.</p>
              <span className="badge badge-predicted"><i className="dot" /> Experimental</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
