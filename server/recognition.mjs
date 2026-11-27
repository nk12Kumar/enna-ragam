// Song recognition adapter. AudD is the default provider: one REST call, no SDK.
// Everything here degrades honestly — no token means no recognition, never a fake match.
import { db, titleKey } from './db.mjs';
import { recognitionToken, maskToken } from './config.mjs';

const AUDD_URL = 'https://api.audd.io/';
const AUDD_DEMO_TOKEN = 'test';
export const AUDD_SAMPLE_URL = 'https://audd.tech/example.mp3';

export function providerStatus() {
  const token = recognitionToken();
  return {
    provider: 'AudD',
    configured: Boolean(token),
    tokenHint: maskToken(token),
    sampleAvailable: true,
    docs: 'https://docs.audd.io/',
    note: token
      ? 'AudD is configured for live microphone recognition.'
      : 'Add your AudD key in Settings to enable live microphone recognition. The demo sample works without one.',
  };
}

function normalizeResult(payload) {
  if (!payload) return { matched: false, raw: null };
  if (payload.status === 'error') {
    return { matched: false, error: payload.error?.error_message || 'Provider error', code: payload.error?.error_code, raw: payload };
  }
  const r = payload.result;
  if (!r) return { matched: false, raw: payload };
  const streaming = r.spotify || r.apple_music || null;
  return {
    matched: true,
    title: r.title || '',
    artist: r.artist || '',
    album: r.album || '',
    releaseDate: r.release_date || '',
    label: r.label || '',
    timecode: r.timecode || '',
    songLink: r.song_link || '',
    artwork: streaming?.album?.images?.[0]?.url || r.apple_music?.artwork?.url || '',
    links: {
      spotify: r.spotify?.external_urls?.spotify || '',
      appleMusic: r.apple_music?.url || '',
    },
    provider: 'AudD',
    raw: payload,
  };
}

async function callAudd({ buffer, mime, url, token }) {
  const form = new FormData();
  form.set('api_token', token);
  form.set('return', 'spotify,apple_music');
  if (url) form.set('url', url);
  else form.set('file', new Blob([buffer], { type: mime || 'audio/webm' }), `clip.${(mime || 'audio/webm').includes('wav') ? 'wav' : 'webm'}`);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(AUDD_URL, { method: 'POST', body: form, signal: controller.signal });
    const text = await res.text();
    let payload;
    try { payload = JSON.parse(text); } catch { throw new Error(`Provider returned non-JSON (${res.status})`); }
    if (!res.ok && payload?.status !== 'error') throw new Error(`Provider HTTP ${res.status}`);
    return normalizeResult(payload);
  } finally {
    clearTimeout(timer);
  }
}

// Rank database songs against a recognised title/artist. Returns candidates with provenance.
export function enrich({ title, artist }) {
  const key = titleKey(title);
  const artistKey = titleKey(artist);
  if (!key) return { song: null, raga: null, tala: null, candidates: [], confidence: 0, method: 'none' };

  const rows = db.prepare(`
    SELECT s.*, r.name AS raga_name, r.tradition AS raga_tradition, t.common_name AS tala_name
    FROM songs s
    LEFT JOIN ragas r ON r.id = s.raga_id
    LEFT JOIN talas t ON t.id = s.tala_id
    WHERE s.title_key = ? OR s.title_key LIKE ? LIMIT 40
  `).all(key, `%${key}%`);

  const tokens = new Set(key.split(' ').filter((w) => w.length > 2));
  const scored = rows.map((row) => {
    let score = 0;
    if (row.title_key === key) score += 0.8;
    else if (row.title_key.includes(key) || key.includes(row.title_key)) score += 0.45;
    const rowTokens = new Set(row.title_key.split(' ').filter((w) => w.length > 2));
    if (tokens.size && rowTokens.size) {
      const overlap = [...tokens].filter((t) => rowTokens.has(t)).length / Math.max(tokens.size, rowTokens.size);
      score += overlap * 0.5;
    }
    if (artistKey) {
      const c = titleKey(row.composer);
      const s = titleKey(row.singer);
      if (c && (c.includes(artistKey) || artistKey.includes(c))) score += 0.35;
      if (s && (s.includes(artistKey) || artistKey.includes(s))) score += 0.3;
    }
    if (row.raga_id) score += 0.1;
    return { row, score: Math.min(1, score) };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0];
  const candidates = scored.slice(0, 5).map(({ row, score }) => ({
    songId: row.id,
    title: row.title,
    composer: row.composer,
    kind: row.kind,
    film: row.film,
    singer: row.singer,
    ragaId: row.raga_id,
    ragaName: row.raga_name,
    talaId: row.tala_id,
    talaName: row.tala_name,
    score: Number(score.toFixed(3)),
    source: row.source,
  }));

  if (!best || best.score < 0.4) {
    return { song: null, raga: null, tala: null, candidates, confidence: best?.score ?? 0, method: 'unmatched' };
  }

  const r = best.row;
  return {
    song: {
      id: r.id, title: r.title, kind: r.kind, composer: r.composer, film: r.film, year: r.year,
      singer: r.singer, language: r.language, source: r.source,
    },
    raga: r.raga_id ? { id: r.raga_id, name: r.raga_name, tradition: r.raga_tradition } : null,
    tala: r.tala_id ? { id: r.tala_id, name: r.tala_name } : null,
    candidates,
    confidence: Number(best.score.toFixed(3)),
    method: 'library-match',
  };
}

export async function recognizeClip({ buffer, mime }) {
  const token = recognitionToken();
  if (!token) {
    return { ok: false, code: 'PROVIDER_NOT_CONFIGURED', ...providerStatus() };
  }
  const result = await callAudd({ buffer, mime, token });
  return { ok: true, ...result, enrichment: result.matched ? enrich(result) : null };
}

export async function recognizeSample() {
  const result = await callAudd({ url: AUDD_SAMPLE_URL, token: AUDD_DEMO_TOKEN });
  return { ok: true, demo: true, ...result, enrichment: result.matched ? enrich(result) : null };
}
