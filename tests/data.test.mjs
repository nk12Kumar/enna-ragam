import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8'));
const ragas = read('ragas.json');
const talas = read('talas.json');
const songs = read('songs.json');
const stats = read('stats.json');

test('the canonical 72 melakarta are present with seven notes each', () => {
  const melas = ragas.filter((r) => r.category === 'melakarta');
  assert.equal(melas.length, 72, 'melakarta count');
  const numbers = new Set(melas.map((r) => r.melakartaNumber));
  for (let i = 1; i <= 72; i++) assert.ok(numbers.has(i), `melakarta ${i} present`);
  for (const mela of melas) assert.equal(mela.arohana.length, 7, `${mela.name} has 7 notes`);
});

test('every raga has a usable scale and a source', () => {
  for (const raga of ragas) {
    assert.ok(Array.isArray(raga.arohana) && raga.arohana.length >= 3, `${raga.id} scale`);
    assert.ok(raga.arohana.every((n) => Number.isInteger(n) && n >= 0 && n < 12), `${raga.id} semitones in range`);
    assert.match(raga.source, /^https:\/\/en\.wikipedia\.org\/wiki\//, `${raga.id} source url`);
    assert.ok(!/[{}]/.test(raga.arohanaText || ''), `${raga.id} scale text is plain`);
  }
});

test('raga ids are unique and slug-shaped', () => {
  const ids = new Set();
  for (const raga of ragas) {
    assert.match(raga.id, /^[a-z0-9-]+$/, `${raga.id} slug`);
    assert.ok(!ids.has(raga.id), `duplicate id ${raga.id}`);
    ids.add(raga.id);
  }
});

test('melakarta numbers point at real melakarta', () => {
  const melaNumbers = new Set(ragas.filter((r) => r.category === 'melakarta').map((r) => r.melakartaNumber));
  for (const raga of ragas) {
    if (raga.melakartaNumber != null) {
      assert.ok(raga.melakartaNumber >= 1 && raga.melakartaNumber <= 72, `${raga.id} mela range`);
      assert.ok(melaNumbers.has(raga.melakartaNumber), `${raga.id} mela ${raga.melakartaNumber} exists`);
    }
  }
});

test('talas: 35 sapta combinations plus the chapu talas', () => {
  const sapta = talas.filter((t) => t.system === 'sapta');
  const chapu = talas.filter((t) => t.system === 'chapu');
  assert.equal(sapta.length, 35);
  assert.deepEqual(chapu.map((t) => t.id).sort(), ['khanda-chapu', 'misra-chapu']);
  const misra = chapu.find((t) => t.id === 'misra-chapu');
  assert.equal(misra.beats, 7);
  assert.deepEqual(misra.angas, [3, 4]);
  const khanda = chapu.find((t) => t.id === 'khanda-chapu');
  assert.equal(khanda.beats, 5);
  assert.deepEqual(khanda.angas, [2, 3]);
  for (const tala of talas) {
    assert.equal(tala.beats, tala.angas.reduce((a, b) => a + b, 0), `${tala.id} anga sum`);
    assert.ok(tala.source.startsWith('https://'));
  }
});

test('songs link only to ragas and talas that exist', () => {
  const ragaIds = new Set(ragas.map((r) => r.id));
  const talaIds = new Set(talas.map((t) => t.id));
  let linked = 0;
  for (const song of songs) {
    assert.ok(song.title && song.title.length > 1, 'song has a title');
    assert.ok(song.source.startsWith('https://'), `${song.title} source`);
    if (song.ragaId) { assert.ok(ragaIds.has(song.ragaId), `${song.title} -> ${song.ragaId}`); linked++; }
    if (song.talaId) assert.ok(talaIds.has(song.talaId), `${song.title} -> ${song.talaId}`);
  }
  assert.ok(linked / songs.length > 0.8, `at least 80% of songs linked (got ${Math.round(linked / songs.length * 100)}%)`);
});

test('stats match the data files', () => {
  assert.equal(stats.ragas, ragas.length);
  assert.equal(stats.talas, talas.length);
  assert.equal(stats.songs, songs.length);
  assert.ok(stats.sources.length >= 4);
});

test('languages and composers are normalised', () => {
  const known = new Set(['Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Hindi', 'Sanskrit', 'Bengali', 'Marathi', 'Odia']);
  for (const song of songs) {
    if (song.language) {
      assert.ok(!song.language.startsWith('|'), `${song.title}: stray pipe in language`);
      for (const part of song.language.split(' · ')) {
        assert.ok(known.has(part), `${song.title}: unexpected language "${part}"`);
      }
    }
    assert.ok(!/\((composer|singer|music director)\)\s*$/i.test(song.composer), `${song.title}: raw composer suffix`);
  }
  for (const lang of ['Tamil', 'Telugu']) {
    const count = songs.filter((s) => s.language === lang).length;
    assert.ok(count > 300, `expected a solid ${lang} catalogue, got ${count}`);
  }
  assert.ok(songs.some((s) => s.language === 'Kannada'));
  assert.ok(songs.some((s) => s.language === 'Malayalam'));
});

test('transliteration aliases make search work', () => {
  const byId = Object.fromEntries(ragas.map((r) => [r.id, r]));
  const has = (id, alias) => (byId[id].aliases || []).some((a) => a.toLowerCase() === alias.toLowerCase());
  assert.ok(has('hanumatodi', 'Thodi'), 'Thodi should find Hanumatodi');
  assert.ok(has('hanumatodi', 'Todi'));
  assert.ok(has('hamsadhwani', 'Hamsadhvani'));
  assert.ok(has('shankarabharanam', 'Sankarabharanam'));
});

test('Tamil classical repertoire is present', () => {
  const tamilClassical = songs.filter((s) => s.language === 'Tamil' && s.kind === 'classical');
  assert.ok(tamilClassical.length >= 80, `expected a Tamil classical catalogue, got ${tamilClassical.length}`);
  const koteeswara = songs.filter((s) => s.composer === 'Koteeswara Iyer');
  assert.equal(koteeswara.length, 72, 'one kriti per melakarta');
  assert.ok(koteeswara.filter((s) => s.ragaId).length >= 60, 'melakarta kritis link to their raga');
  assert.ok(songs.some((s) => s.composer === 'Papanasam Sivan'));
  assert.ok(songs.some((s) => s.composer === 'Gopalakrishna Bharati'));
  for (const song of tamilClassical) assert.match(song.source, /^https:\/\/en\.wikipedia\.org\//);
});

test('spot checks against well documented ragas', () => {  const byId = Object.fromEntries(ragas.map((r) => [r.id, r]));
  assert.deepEqual(byId['kalyani'].arohana, [0, 2, 4, 6, 7, 9, 11]);
  assert.deepEqual(byId['mohanam'].arohana, [0, 2, 4, 7, 9]);
  assert.deepEqual(byId['hindolam'].arohana, [0, 3, 5, 8, 10]);
  assert.equal(byId['kharaharapriya'].melakartaNumber, 22);
  assert.match(byId['hamsadhwani'].source, /Hamsadhvani/);
});
