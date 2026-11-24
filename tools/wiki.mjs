// Wikipedia client: bulk wikitext fetching with on-disk cache (build-time only).
// Uses action=query&prop=revisions so ~40 articles arrive per request instead of one.
import fs from 'node:fs/promises';
import path from 'node:path';

const API = 'https://en.wikipedia.org/w/api.php';
const CACHE = path.resolve('tools/cache');
const UA = 'EnnaRagam/1.0 (Carnatic music discovery PWA; data build script)';

await fs.mkdir(CACHE, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (s) => s.replace(/[^a-z0-9]+/gi, '_').slice(0, 90).toLowerCase();

let lastRequestAt = 0;
async function polite(minGap = 700) {
  const wait = minGap - (Date.now() - lastRequestAt);
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();
}

async function getJson(params) {
  const u = new URL(API);
  for (const [k, v] of Object.entries({ format: 'json', formatversion: '2', ...params })) u.searchParams.set(k, v);
  for (let attempt = 0; attempt < 6; attempt++) {
    await polite();
    try {
      const res = await fetch(u, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' } });
      if (res.status === 429) {
        const wait = Math.min(30000, 4000 * 2 ** attempt);
        console.warn(`  · rate limited, waiting ${wait / 1000}s`);
        await sleep(wait);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === 5) throw err;
      await sleep(1500 * (attempt + 1));
    }
  }
  throw new Error('request failed after retries');
}

const cacheFile = (k) => path.join(CACHE, `${key(k)}.json`);

async function readCache(k) {
  try {
    const raw = JSON.parse(await fs.readFile(cacheFile(k), 'utf8'));
    const v = raw?.value;
    return v && typeof v === 'object' && 'pages' in v ? v : null;
  } catch { return null; }
}

async function writeCache(k, value) {
  await fs.writeFile(cacheFile(k), JSON.stringify({ __cachedAt: new Date().toISOString(), value }));
}

// Fetch wikitext for many titles at once.
// Returns { pages: Map<titleOnWiki, wikitext>, missing: string[] }.
export async function fetchMany(titles, { force = false } = {}) {
  const out = new Map();
  const missing = [];
  const unique = [...new Set(titles.filter(Boolean))];
  for (let i = 0; i < unique.length; i += 40) {
    const batch = unique.slice(i, i + 40);
    const cacheKey = `bulk_${batch.join('|')}`;
    let cached = force ? null : await readCache(cacheKey);
    // Only trust a cache entry when it accounts for every title we asked for.
    if (cached) {
      const covered = new Set([...Object.keys(cached.pages ?? {}), ...(cached.missing ?? [])]);
      if (!batch.every((t) => covered.has(t))) cached = null;
    }
    if (cached) {
      for (const [k, v] of Object.entries(cached.pages ?? {})) out.set(k, v);
      missing.push(...(cached.missing ?? []));
      continue;
    }
    const j = await getJson({
      action: 'query',
      prop: 'revisions',
      rvprop: 'content',
      rvslots: 'main',
      redirects: '1',
      titles: batch.join('|'),
    });
    const pages = {};
    const missingNow = [];
    for (const page of j?.query?.pages ?? []) {
      if (page.missing) { missingNow.push(page.title); continue; }
      const text = page.revisions?.[0]?.slots?.main?.content ?? '';
      if (text) { pages[page.title] = text; out.set(page.title, text); }
    }
    // Titles that plainly do not exist (vs. ones that failed) get remembered as missing.
    const notFound = batch.filter((t) => !Object.keys(pages).some((p) => p.toLowerCase() === t.toLowerCase()))
      .filter((t) => !missingNow.some((m) => m.toLowerCase() === t.toLowerCase()));
    await writeCache(cacheKey, { pages, missing: [...missingNow, ...notFound] });
    missing.push(...missingNow, ...notFound);
  }
  return { pages: out, missing };
}

export async function searchTitle(query) {
  const k = `search_${query}`;
  const hit = await readCache(k);
  if (hit?.title !== undefined) return hit.title;
  try {
    const j = await getJson({ action: 'query', list: 'search', srsearch: query, srlimit: '5', srnamespace: '0' });
    const title = j?.query?.search?.[0]?.title ?? null;
    await writeCache(k, { title });
    return title;
  } catch (err) {
    console.warn(`  · search failed for "${query}": ${err.message}`);
    return null;
  }
}
