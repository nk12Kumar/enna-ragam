import { useState } from 'react';
import { api } from '../lib/api';
import { useAsync, useDebounced } from '../lib/hooks';
import { RagaCard } from '../components/ui';
import { Search } from '../components/icons';

type Scope = 'popular' | 'all';

export default function Ragas() {
  const [scope, setScope] = useState<Scope>('popular');
  const [category, setCategory] = useState<string>('');
  const [tradition, setTradition] = useState<string>('');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(60);
  const query = useDebounced(q, 250);

  const { data, loading } = useAsync(
    () => api.ragas({ q: query, scope, category: category || undefined, tradition: tradition || undefined, limit }),
    [query, scope, category, tradition, limit],
  );

  const total = data?.total ?? 0;
  const items = data?.items ?? [];

  return (
    <div className="container section">
      <div className="stack gap-12" style={{ marginBottom: 22 }}>
        <span className="eyebrow">Reference</span>
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 5vw, 3rem)' }}>Every raga in the library</h1>
        <p className="lede" style={{ margin: 0 }}>
          The 72 melakarta scales plus the janya ragas derived from them, with the swaras and the source article for each.
        </p>
      </div>

      <div className="stack gap-14" style={{ marginBottom: 24 }}>
        <div className="field" style={{ maxWidth: 520 }}>
          <Search size={17} style={{ color: 'var(--faint)' }} />
          <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(60); }} placeholder="Filter by name…" aria-label="Filter ragas" />
        </div>

        <div className="pills">
          <button type="button" className={`pill ${scope === 'popular' ? 'active' : ''}`} onClick={() => { setScope('popular'); setLimit(60); }}>Popular</button>
          <button type="button" className={`pill ${scope === 'all' ? 'active' : ''}`} onClick={() => { setScope('all'); setLimit(96); }}>All {total && scope === 'all' ? '' : ''}</button>
          <span style={{ width: 1, background: 'var(--line-2)', margin: '0 4px' }} />
          <button type="button" className={`pill ${category === 'melakarta' ? 'active' : ''}`} onClick={() => { setCategory(category === 'melakarta' ? '' : 'melakarta'); setLimit(72); }}>Melakarta 72</button>
          <button type="button" className={`pill ${category === 'janya' ? 'active' : ''}`} onClick={() => { setCategory(category === 'janya' ? '' : 'janya'); setScope('all'); setLimit(96); }}>Janya</button>
          <button type="button" className={`pill ${tradition === 'Hindustani' ? 'active' : ''}`} onClick={() => { setTradition(tradition === 'Hindustani' ? '' : 'Hindustani'); setScope('all'); }}>Hindustani</button>
        </div>
      </div>

      <div className="row between" style={{ marginBottom: 14 }}>
        <span className="small muted">{loading ? 'Loading…' : `${total.toLocaleString()} ragas`}</span>
        {query && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQ('')}>Clear filter</button>}
      </div>

      <div className="grid grid-3">
        {items.map((raga) => <RagaCard key={raga.id} raga={raga} />)}
        {loading && items.length === 0 && Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="card card-pad"><div className="skeleton" style={{ height: 14, width: '50%', marginBottom: 12 }} /><div className="skeleton" style={{ height: 26 }} /></div>
        ))}
      </div>

      {!loading && items.length === 0 && (
        <div className="empty">
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 18, marginBottom: 6 }}>No raga matches that filter</div>
          <p className="small muted" style={{ margin: 0 }}>Try a partial spelling, or switch to “All”.</p>
        </div>
      )}

      {items.length < total && (
        <div className="row" style={{ justifyContent: 'center', marginTop: 26 }}>
          <button type="button" className="btn btn-ghost" onClick={() => setLimit((l) => l + 96)}>Show more</button>
        </div>
      )}
    </div>
  );
}
