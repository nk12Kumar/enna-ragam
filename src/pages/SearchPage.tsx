import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useAsync, useDebounced } from '../lib/hooks';
import { RagaCard, SectionHead, SongRow, SwaraStrip } from '../components/ui';
import { Search as SearchIcon } from '../components/icons';

const SUGGESTIONS = ['Vatapi Ganapatim', 'Mohanam', 'Tyagaraja', 'Adi', 'Kalyani', 'Hamsadhwani', 'Misra Chapu', 'Ilaiyaraaja'];
const LANGUAGES = ['Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Sanskrit', 'Hindi'];

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const initial = params.get('q') ?? '';
  const [query, setQuery] = useState(initial);
  const debounced = useDebounced(query, 260);
  const [submitted, setSubmitted] = useState(initial);

  useEffect(() => { setSubmitted(initial); }, [initial]);
  useEffect(() => {
    if (debounced !== submitted) {
      setSubmitted(debounced);
      setParams(debounced ? { q: debounced } : {}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const results = useAsync(() => api.search(submitted), [submitted]);
  const language = params.get('language') ?? '';
  const kind = params.get('kind') ?? '';
  const languageSongs = useAsync(
    () => (language ? api.songs({ language, kind: kind || undefined, limit: 60 }) : Promise.resolve({ total: 0, items: [] })),
    [language, kind],
  );
  const pickLanguage = (lang: string) => {
    const next: Record<string, string> = {};
    if (submitted) next.q = submitted;
    if (lang !== language) next.language = lang;
    setParams(next, { replace: true });
  };
  const pickKind = (k: string) => {
    const next: Record<string, string> = {};
    if (submitted) next.q = submitted;
    if (language) next.language = language;
    if (k) next.kind = k;
    setParams(next, { replace: true });
  };
  const data = results.data;
  const empty = data && !data.ragas.length && !data.talas.length && !data.songs.length && !language;

  return (
    <div className="container section">
      <div className="stack gap-16" style={{ marginBottom: 26 }}>
        <span className="eyebrow">Search</span>
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 5vw, 3rem)' }}>Find a song, raga or tala</h1>
        <div className="field" style={{ maxWidth: 640 }}>
          <SearchIcon size={18} style={{ color: 'var(--faint)' }} />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Title, composer, singer, film, raga or tala…"
            aria-label="Search"
          />
        </div>
        <div className="pills">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" className="pill" onClick={() => setQuery(s)}>{s}</button>
          ))}
        </div>
        <div className="row gap-8 wrap" style={{ alignItems: 'center' }}>
          <span className="tiny muted" style={{ letterSpacing: '0.12em', textTransform: 'uppercase' }}>By language</span>
          {LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              className={`pill ${language === lang ? 'active' : ''}`}
              onClick={() => pickLanguage(lang)}
              style={{ padding: '5px 12px', fontSize: 12.5 }}
            >
              {lang}
            </button>
          ))}
        </div>
      </div>

      {results.loading && <div className="stack gap-8">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 54 }} />)}</div>}

      {!results.loading && !submitted && (
        <p className="muted">Start typing — results update as you go.</p>
      )}

      {language && (
        <section style={{ marginBottom: 34 }}>
          <SectionHead
            eyebrow={`${languageSongs.data?.total ?? 0} songs in the library`}
            title={`${language} songs`}
            action={<button type="button" className="btn btn-ghost btn-sm" onClick={() => pickLanguage(language)}>Clear</button>}
          />
          <div className="pills" style={{ marginBottom: 14 }}>
            <button type="button" className={`pill ${kind === '' ? 'active' : ''}`} onClick={() => pickKind('')}>Everything</button>
            <button type="button" className={`pill ${kind === 'classical' ? 'active' : ''}`} onClick={() => pickKind('classical')}>Kritis &amp; compositions</button>
            <button type="button" className={`pill ${kind === 'film' ? 'active' : ''}`} onClick={() => pickKind('film')}>Film songs</button>
          </div>
          {languageSongs.loading && <div className="stack gap-8">{[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 48 }} />)}</div>}
          {!languageSongs.loading && (languageSongs.data?.items.length ?? 0) > 0 && (
            <div className="card card-pad" style={{ paddingTop: 4, paddingBottom: 4 }}>
              <div className="list">
                {languageSongs.data!.items.map((song) => <SongRow key={song.id} song={song} />)}
              </div>
            </div>
          )}
          {!languageSongs.loading && (languageSongs.data?.items.length ?? 0) === 0 && (
            <div className="empty">
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 6 }}>No {language} songs recorded yet</div>
              <p className="small muted" style={{ margin: 0 }}>The library only lists a language where the source table gives one.</p>
            </div>
          )}
        </section>
      )}

      {empty && (
        <div className="empty">
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 19, marginBottom: 6 }}>Nothing matched “{submitted}”</div>
          <p className="small muted" style={{ margin: 0 }}>
            Try a shorter spelling. Raga names appear in several transliterations (Hamsadhwani / Hamsadhvani, Thodi / Todi).
          </p>
        </div>
      )}

      {data && data.songs.length > 0 && (
        <section style={{ marginBottom: 34 }}>
          <SectionHead eyebrow={`${data.songs.length} songs`} title="Songs" />
          <div className="card card-pad" style={{ paddingTop: 4, paddingBottom: 4 }}>
            <div className="list">
              {data.songs.map((song) => <SongRow key={song.id} song={song} />)}
            </div>
          </div>
        </section>
      )}

      {data && data.ragas.length > 0 && (
        <section style={{ marginBottom: 34 }}>
          <SectionHead eyebrow={`${data.ragas.length} ragas`} title="Ragas" />
          <div className="grid grid-3">
            {data.ragas.map((raga) => <RagaCard key={raga.id} raga={raga} />)}
          </div>
        </section>
      )}

      {data && data.talas.length > 0 && (
        <section style={{ marginBottom: 34 }}>
          <SectionHead eyebrow={`${data.talas.length} talas`} title="Talas" />
          <div className="grid grid-3">
            {data.talas.map((tala) => (
              <Link key={tala.id} to={`/talas/${tala.id}`} className="card card-link card-pad">
                <div className="row between">
                  <div>
                    <div className="h3" style={{ fontFamily: 'var(--font-display)', fontSize: 17 }}>{tala.commonName}</div>
                    <div className="small muted">{tala.jati} ${tala.tala} · {tala.beats} aksharas</div>
                  </div>
                  <span className="chip chip-indigo mono">{tala.beats}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {data && data.composers.length > 0 && (
        <section>
          <SectionHead eyebrow="Composers" title="People" />
          <div className="pills">
            {data.composers.map((c) => (
              <Link key={c.composer} to={`/search?q=${encodeURIComponent(c.composer)}`} className="pill">
                {c.composer} · {c.n}
              </Link>
            ))}
          </div>
        </section>
      )}

      {data && data.songs.length > 0 && (
        <div className="row gap-12 wrap" style={{ marginTop: 30, alignItems: 'center' }}>
          <span className="small muted">Looking for a scale instead?</span>
          <Link to="/ragas" className="row gap-8 small" style={{ color: 'var(--accent-soft)' }}>
            Open the raga explorer <SwaraStrip notes={[]} />
          </Link>
        </div>
      )}
    </div>
  );
}
