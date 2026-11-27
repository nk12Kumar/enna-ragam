// API client. Two backends behind one interface:
//  - "server" mode: the self-hosted Express API (default)
//  - "static" mode: bundled JSON, for GitHub Pages / offline-only hosting
import type { Raga, RagaDetail, Tala, Song, SongDetail, Stats, Identification, RecognitionResult, RagaFilters } from './types';

export const IS_STATIC = import.meta.env.MODE === 'static' || String(import.meta.env.VITE_STATIC ?? '') === '1';

const DEVICE_KEY = 'enna-ragam.device';
const deviceId = () => {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `dev-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: { 'x-device-id': deviceId(), ...(init.headers ?? {}) },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const err = new Error((data as { message?: string }).message || (data as { error?: string }).error || `Request failed (${res.status})`);
    (err as Error & { status?: number; payload?: unknown }).status = res.status;
    (err as Error & { payload?: unknown }).payload = data;
    throw err;
  }
  return data as T;
}

/* ------------------------------------------------------------------ server */
const serverApi = {
  health: () => request<{ ok: boolean; counts: { ragas: number; talas: number; songs: number }; recognition: { configured: boolean; provider: string; note: string } }>('/health'),
  stats: () => request<Stats>('/stats'),
  ragas: (f: RagaFilters) => {
    const p = new URLSearchParams();
    if (f.q) p.set('q', f.q);
    if (f.tradition) p.set('tradition', f.tradition);
    if (f.category) p.set('category', f.category);
    p.set('scope', f.scope ?? 'popular');
    p.set('limit', String(f.limit ?? 60));
    p.set('offset', String(f.offset ?? 0));
    return request<{ total: number; items: Raga[] }>(`/ragas?${p}`);
  },
  raga: (id: string) => request<RagaDetail>(`/ragas/${encodeURIComponent(id)}`),
  analysisPool: () => request<Raga[]>('/analysis/ragas'),
  talas: () => request<{ items: Tala[] }>('/talas'),
  tala: (id: string) => request<Tala & { songs: Song[] }>(`/talas/${encodeURIComponent(id)}`),
  songs: (params: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') p.set(k, String(v)); });
    return request<{ total: number; items: Song[] }>(`/songs?${p}`);
  },
  song: (id: number | string) => request<SongDetail>(`/songs/${id}`),
  search: (q: string) => request<{ query: string; ragas: Raga[]; talas: Tala[]; songs: Song[]; composers: { composer: string; n: number }[] }>(`/search?q=${encodeURIComponent(q)}`),
  recognize: (blob: Blob) => request<RecognitionResult>('/recognize', { method: 'POST', body: blob, headers: { 'content-type': blob.type || 'audio/webm' } }),
  recognizeSample: () => request<RecognitionResult>('/recognize/sample', { method: 'POST' }),
  saveRecognitionToken: (token: string) => request<{ ok: boolean; recognition: { configured: boolean; tokenHint?: string; note?: string; provider?: string } }>(
    '/config/recognition',
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token }) },
  ),
  history: () => request<{ items: Identification[] }>('/history'),
  saveIdentification: (payload: Record<string, unknown>) => request<{ id: number }>('/history', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) }),
  clearHistory: () => request<{ ok: boolean }>('/history', { method: 'DELETE' }),
  favourites: () => request<{ items: { kind: string; refId: string; createdAt: string }[] }>('/favourites'),
  addFavourite: (kind: string, refId: string) => request<{ ok: boolean }>('/favourites', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, refId }) }),
  removeFavourite: (kind: string, refId: string) => request<{ ok: boolean }>('/favourites', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, refId }) }),
};

/* ------------------------------------------------------------------ static */
let cache: { ragas: Raga[]; talas: Tala[]; songs: Song[]; stats: Stats } | null = null;

async function loadStatic() {
  if (cache) return cache;
  const base = import.meta.env.BASE_URL || '/';
  const get = async <T,>(file: string): Promise<T> => {
    const res = await fetch(`${base}data/${file}`);
    if (!res.ok) throw new Error(`Could not load ${file}`);
    return res.json() as Promise<T>;
  };
  const [ragas, talas, songs, stats] = await Promise.all([
    get<Raga[]>('ragas.json'),
    get<Tala[]>('talas.json'),
    get<Song[]>('songs.json'),
    get<Stats>('stats.json').catch(() => ({ ragas: 0, talas: 0, songs: 0 } as Stats)),
  ]);
  cache = { ragas, talas, songs, stats };
  return cache;
}

const ls = {
  read<T>(key: string, fallback: T): T {
    try { return JSON.parse(localStorage.getItem(`enna.${key}`) ?? 'null') ?? fallback; } catch { return fallback; }
  },
  write(key: string, value: unknown) { localStorage.setItem(`enna.${key}`, JSON.stringify(value)); },
};

const localFavourites = () => ls.read<{ kind: string; refId: string; createdAt: string }[]>('favourites', []);
const localHistory = () => ls.read<Identification[]>('history', []);

const staticApi: typeof serverApi = {
  health: async () => {
    const { stats } = await loadStatic();
    return { ok: true, counts: { ragas: stats.ragas, talas: stats.talas, songs: stats.songs }, recognition: { configured: false, provider: 'AudD', note: 'This is the static demo. Live microphone recognition needs the self-hosted API with an AudD token.' } };
  },
  stats: async () => (await loadStatic()).stats,
  ragas: async (f) => {
    const { ragas } = await loadStatic();
    const q = (f.q ?? '').trim().toLowerCase();
    let items = ragas.filter((r) => {
      if (f.tradition && r.tradition !== f.tradition) return false;
      if (f.category && r.category !== f.category) return false;
      if (q && !(r.name.toLowerCase().includes(q) || r.aliases.join(' ').toLowerCase().includes(q))) return false;
      if (!q && (f.scope ?? 'popular') === 'popular' && !r.popular) return false;
      return true;
    });
    items = items.sort((a, b) => Number(b.popular) - Number(a.popular) || b.songCount - a.songCount || a.name.localeCompare(b.name));
    const offset = f.offset ?? 0;
    const limit = f.limit ?? 60;
    return { total: items.length, items: items.slice(offset, offset + limit) };
  },
  raga: async (id) => {
    const { ragas, songs } = await loadStatic();
    const raga = ragas.find((r) => r.id === id);
    if (!raga) throw new Error('Raga not found');
    const mine = songs.filter((s) => s.ragaId === id);
    const mela = ragas.find((r) => r.category === 'melakarta' && r.melakartaNumber === raga.melakartaNumber) ?? null;
    return {
      ...raga,
      parent: mela ? { id: mela.id, name: mela.name } : null,
      derived: ragas.filter((r) => r.melakartaNumber === raga.melakartaNumber && r.id !== raga.id).slice(0, 8).map((r) => ({ id: r.id, name: r.name, song_count: r.songCount })),
      sameScale: ragas.filter((r) => r.id !== raga.id && r.arohana.join(',') === raga.arohana.join(',')).slice(0, 8).map((r) => ({ id: r.id, name: r.name, arohana: r.arohana })),
      songs: mine.slice(0, 40),
    } as RagaDetail;
  },
  analysisPool: async () => (await loadStatic()).ragas,
  talas: async () => {
    const { talas, songs } = await loadStatic();
    return { items: talas.map((t) => ({ ...t, songCount: songs.filter((s) => s.talaId === t.id).length })) };
  },
  tala: async (id) => {
    const { talas, songs } = await loadStatic();
    const tala = talas.find((t) => t.id === id);
    if (!tala) throw new Error('Tala not found');
    return { ...tala, songs: songs.filter((s) => s.talaId === id) };
  },
  songs: async (params) => {
    const { songs } = await loadStatic();
    const q = String(params.q ?? '').toLowerCase();
    let items = songs.filter((s) => {
      if (params.raga && s.ragaId !== params.raga) return false;
      if (params.tala && s.talaId !== params.tala) return false;
      if (params.kind && s.kind !== params.kind) return false;
      if (params.composer && s.composer !== params.composer) return false;
      if (params.language && !String(s.language || '').toLowerCase().includes(String(params.language).toLowerCase())) return false;
      if (q && !(`${s.title} ${s.composer} ${s.film} ${s.singer} ${s.ragaName}`.toLowerCase().includes(q))) return false;
      return true;
    });
    const limit = Number(params.limit ?? 40);
    return { total: items.length, items: items.slice(0, limit) };
  },
  song: async (id) => {
    const { songs, ragas, talas } = await loadStatic();
    const song = songs.find((s) => s.id === Number(id));
    if (!song) throw new Error('Song not found');
    return { ...song, raga: ragas.find((r) => r.id === song.ragaId) ?? null, tala: talas.find((t) => t.id === song.talaId) ?? null } as SongDetail;
  },
  search: async (q) => {
    const { ragas, talas, songs } = await loadStatic();
    const needle = q.trim().toLowerCase();
    if (!needle) return { query: q, ragas: [], talas: [], songs: [], composers: [] };
    return {
      query: q,
      ragas: ragas.filter((r) => r.name.toLowerCase().includes(needle)).slice(0, 12),
      talas: talas.filter((t) => t.name.toLowerCase().includes(needle) || t.commonName.toLowerCase().includes(needle)).slice(0, 6),
      songs: songs.filter((s) => `${s.title} ${s.composer} ${s.film} ${s.singer} ${s.ragaName}`.toLowerCase().includes(needle)).slice(0, 24),
      composers: [],
    };
  },
  recognize: async () => ({ ok: false, code: 'STATIC_MODE', message: 'Live microphone recognition runs on the self-hosted backend. Explore search, ragas and talas here, or run the server locally.' }),
  recognizeSample: async () => ({ ok: false, code: 'STATIC_MODE', message: 'The recognition sample needs the self-hosted backend.' }),
  saveRecognitionToken: async () => ({ ok: false, recognition: { configured: false } }),
  history: async () => ({ items: localHistory() }),
  saveIdentification: async (payload) => {
    const items = localHistory();
    const entry = { ...(payload as unknown as Identification), id: Date.now(), createdAt: new Date().toISOString() };
    ls.write('history', [entry, ...items].slice(0, 60));
    return { id: entry.id };
  },
  clearHistory: async () => { ls.write('history', []); return { ok: true }; },
  favourites: async () => ({ items: localFavourites() }),
  addFavourite: async (kind, refId) => {
    const items = localFavourites().filter((f) => !(f.kind === kind && f.refId === refId));
    ls.write('favourites', [{ kind, refId, createdAt: new Date().toISOString() }, ...items]);
    return { ok: true };
  },
  removeFavourite: async (kind, refId) => {
    ls.write('favourites', localFavourites().filter((f) => !(f.kind === kind && f.refId === refId)));
    return { ok: true };
  },
};

export const api = IS_STATIC ? staticApi : serverApi;
