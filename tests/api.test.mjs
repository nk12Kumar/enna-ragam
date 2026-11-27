// End-to-end API smoke test: boots the real server against a throwaway data directory.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 5187;
const BASE = `http://127.0.0.1:${PORT}/api`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enna-api-'));
let child;

const waitFor = async (url, tries = 60) => {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`server did not start: ${url}`);
};

const get = async (p, headers = {}) => {
  const res = await fetch(BASE + p, { headers: { 'x-device-id': 'test-device', ...headers } });
  return { status: res.status, body: await res.json() };
};

before(async () => {
  child = spawn(process.execPath, ['server/index.mjs'], {
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', ENNA_DATA_DIR: dataDir, AUDD_TOKEN: '' },
    stdio: 'ignore',
  });
  await waitFor(`${BASE}/health`);
});

after(async () => {
  child?.kill();
  await new Promise((r) => setTimeout(r, 300));
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {
    /* Windows keeps the SQLite file locked briefly after exit; the temp dir is disposable */
  }
});

test('health reports the seeded library and recognition status', async () => {
  const { status, body } = await get('/health');
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.ok(body.counts.ragas > 900, 'ragas seeded');
  assert.equal(body.counts.talas, 37);
  assert.ok(body.counts.songs > 2000, 'songs seeded');
  assert.equal(body.recognition.configured, false);
});

test('search finds a documented composition with raga and tala', async () => {
  const { body } = await get('/search?q=Vatapi');
  const song = body.songs.find((s) => /vatapi/i.test(s.title));
  assert.ok(song, 'Vatapi Ganapatim present');
  assert.equal(song.ragaId, 'hamsadhwani');
  assert.equal(song.talaId, 'chatusra-triputa');
  assert.match(song.source, /wikipedia/);
});

test('raga detail includes scale, parent melakarta and songs', async () => {
  const { body } = await get('/ragas/hamsadhwani');
  assert.equal(body.name, 'Hamsadhwani');
  assert.deepEqual(body.arohana, [0, 2, 4, 7, 11]);
  assert.equal(body.melakartaNumber, 29);
  assert.ok(body.songs.length > 0, 'has songs');
  assert.ok(body.parent || body.sameScale, 'parent or same-scale neighbours');
});

test('raga list filters and paginates', async () => {
  const popular = await get('/ragas?scope=popular&limit=5');
  assert.equal(popular.body.items.length, 5);
  assert.ok(popular.body.total > 50);
  const all = await get('/ragas?scope=all&limit=1');
  assert.ok(all.body.total > 900);
  const melas = await get('/ragas?scope=all&category=melakarta&limit=100');
  assert.equal(melas.body.total, 72);
});

test('tala detail exposes anga structure', async () => {
  const { body } = await get('/talas/chatusra-triputa');
  assert.equal(body.beats, 8);
  assert.deepEqual(body.angas, [4, 2, 2]);
  assert.equal(body.commonName, 'Adi');
  const chapu = await get('/talas/misra-chapu');
  assert.deepEqual(chapu.body.angas, [3, 4]);
});

test('analysis pool is compact and covers every raga with a scale', async () => {
  const { body } = await get('/analysis/ragas');
  assert.ok(Array.isArray(body) && body.length > 900);
  assert.ok(body.every((r) => Array.isArray(r.arohana) && r.arohana.length >= 3));
  assert.ok(!('intro' in body[0]), 'pool stays small');
});

test('recognition without a token fails honestly, never fakes a match', async () => {
  const res = await fetch(`${BASE}/recognize`, {
    method: 'POST',
    headers: { 'content-type': 'audio/webm', 'x-device-id': 'test-device' },
    body: Buffer.alloc(8000, 1),
  });
  const body = await res.json();
  assert.equal(res.status, 503);
  assert.equal(body.code, 'PROVIDER_NOT_CONFIGURED');
  assert.equal(body.matched, undefined);
});

test('history round-trips per device', async () => {
  const device = { 'x-device-id': 'device-a' };
  const post = await fetch(`${BASE}/history`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...device },
    body: JSON.stringify({ title: 'Vatapi Ganapatim', artist: 'M. S. Subbulakshmi', songId: 1, ragaId: 'hamsadhwani', confidence: 0.9, method: 'microphone' }),
  });
  assert.equal(post.status, 201);
  const mine = await get('/history', device);
  assert.equal(mine.body.items.length, 1);
  assert.equal(mine.body.items[0].title, 'Vatapi Ganapatim');
  const other = await get('/history', { 'x-device-id': 'device-b' });
  assert.equal(other.body.items.length, 0, 'device isolation');
  const cleared = await fetch(`${BASE}/history`, { method: 'DELETE', headers: device });
  assert.equal(cleared.status, 200);
  assert.equal((await get('/history', device)).body.items.length, 0);
});

test('favourites toggle idempotently', async () => {
  const device = { 'x-device-id': 'device-c', 'content-type': 'application/json' };
  await fetch(`${BASE}/favourites`, { method: 'POST', headers: device, body: JSON.stringify({ kind: 'raga', refId: 'mohanam' }) });
  await fetch(`${BASE}/favourites`, { method: 'POST', headers: device, body: JSON.stringify({ kind: 'raga', refId: 'mohanam' }) });
  const list = await get('/favourites', device);
  assert.equal(list.body.items.length, 1);
  await fetch(`${BASE}/favourites`, { method: 'DELETE', headers: device, body: JSON.stringify({ kind: 'raga', refId: 'mohanam' }) });
  assert.equal((await get('/favourites', device)).body.items.length, 0);
});

test('unknown routes and ids return clean 404s', async () => {
  assert.equal((await fetch(`${BASE}/ragas/not-a-raga`)).status, 404);
  assert.equal((await fetch(`${BASE}/nope`)).status, 404);
});

test('the recognition key can be stored and cleared without ever being echoed', async () => {
  const post = (token) => fetch(`${BASE}/config/recognition`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token }),
  });

  const saved = await post('abcd1234efgh5678');
  const savedBody = await saved.json();
  assert.equal(saved.status, 200);
  assert.equal(savedBody.recognition.configured, true);
  assert.ok(!JSON.stringify(savedBody).includes('abcd1234efgh5678'), 'token must not be returned');

  const health = await get('/health');
  assert.equal(health.body.recognition.configured, true);
  assert.ok(!JSON.stringify(health.body).includes('abcd1234efgh5678'));

  const bad = await post('not a valid token!!');
  assert.equal(bad.status, 400, 'shape check rejects junk');

  await post('');
  const cleared = await get('/health');
  assert.equal(cleared.body.recognition.configured, false);
});
