import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useLibrary } from '../lib/library';
import { useAsync } from '../lib/hooks';
import { SectionHead } from '../components/ui';
import { Heart, Mic, Trash } from '../components/icons';

export default function Library() {
  const { history, favourites, refresh, clearHistory } = useLibrary();
  const [tab, setTab] = useState<'history' | 'favourites'>('history');
  const ragas = useAsync(() => api.ragas({ scope: 'all', limit: 300 }), []);
  const songs = useAsync(() => api.songs({ limit: 200 }), []);

  const favRagas = favourites.filter((f) => f.kind === 'raga').map((f) => ragas.data?.items.find((r) => r.id === f.refId)).filter(Boolean);
  const favSongs = favourites.filter((f) => f.kind === 'song').map((f) => songs.data?.items.find((s) => String(s.id) === f.refId)).filter(Boolean);

  return (
    <div className="container section">
      <div className="stack gap-12" style={{ marginBottom: 22 }}>
        <span className="eyebrow">Personal</span>
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 5vw, 3rem)' }}>Your library</h1>
        <p className="lede" style={{ margin: 0 }}>
          Everything here belongs to this device. There are no accounts; clearing the history really deletes it.
        </p>
      </div>

      <div className="pills" style={{ marginBottom: 20 }}>
        <button type="button" className={`pill ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
          History · {history.length}
        </button>
        <button type="button" className={`pill ${tab === 'favourites' ? 'active' : ''}`} onClick={() => setTab('favourites')}>
          Favourites · {favourites.length}
        </button>
      </div>

      {tab === 'history' && (
        <>
          {history.length === 0 ? (
            <div className="empty">
              <Mic size={22} style={{ marginBottom: 10, opacity: 0.5 }} />
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 6 }}>Nothing identified yet</div>
              <p className="small muted" style={{ margin: 0 }}>Press Listen on the home screen and play something nearby.</p>
            </div>
          ) : (
            <>
              <div className="card card-pad" style={{ paddingTop: 4, paddingBottom: 4 }}>
                <div className="list">
                  {history.map((item) => (
                    <Link key={item.id} to={item.songId ? `/songs/${item.songId}` : '/library'} className="list-row">
                      <div style={{ width: 52 }} className="tiny muted mono">
                        {new Date(item.createdAt).toLocaleDateString(undefined, { day: '2-digit', month: 'short' })}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="list-title">{item.title}</div>
                        <div className="list-sub">{[item.artist, item.album].filter(Boolean).join(' · ') || '—'}</div>
                      </div>
                      <div className="list-meta">
                        {item.ragaName && <span className="chip chip-accent">{item.ragaName}</span>}
                        {item.method === 'demo-sample' && <span className="chip">sample</span>}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { await clearHistory(); await refresh(); }}>
                  <Trash size={15} /> Clear history
                </button>
              </div>
            </>
          )}
        </>
      )}

      {tab === 'favourites' && (
        <>
          {favourites.length === 0 ? (
            <div className="empty">
              <Heart size={22} style={{ marginBottom: 10, opacity: 0.5 }} />
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 6 }}>No favourites yet</div>
              <p className="small muted" style={{ margin: 0 }}>Tap the heart on any raga or song to keep it here.</p>
            </div>
          ) : (
            <div className="stack gap-26">
              {favRagas.length > 0 && (
                <section>
                  <SectionHead eyebrow={`${favRagas.length} saved`} title="Ragas" />
                  <div className="grid grid-3">
                    {favRagas.map((raga) => raga && (
                      <Link key={raga.id} to={`/ragas/${raga.id}`} className="card card-link card-pad">
                        <div className="h3" style={{ fontFamily: 'var(--font-display)', fontSize: 18 }}>{raga.name}</div>
                        <div className="small muted">{raga.songCount} songs</div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
              {favSongs.length > 0 && (
                <section>
                  <SectionHead eyebrow={`${favSongs.length} saved`} title="Songs" />
                  <div className="card card-pad" style={{ paddingTop: 4, paddingBottom: 4 }}>
                    <div className="list">
                      {favSongs.map((song) => song && (
                        <Link key={song.id} to={`/songs/${song.id}`} className="list-row">
                          <div style={{ minWidth: 0 }}>
                            <div className="list-title">{song.title}</div>
                            <div className="list-sub">{song.composer}</div>
                          </div>
                          <div className="list-meta">{song.ragaName && <span className="chip chip-accent">{song.ragaName}</span>}</div>
                        </Link>
                      ))}
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
