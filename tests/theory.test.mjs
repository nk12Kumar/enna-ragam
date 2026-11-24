import test from 'node:test';
import assert from 'node:assert/strict';
import { parseScale, scaleSemitones, buildTalaTable, normalizeSwaras } from '../tools/music-theory.mjs';

test('parses a Carnatic scale with variant numbers', () => {
  const scale = parseScale('S R2 G3 M2 P D2 N3 S');
  assert.deepEqual(scale.map((n) => n.token), ['S', 'R2', 'G3', 'M2', 'P', 'D2', 'N3', 'S']);
  assert.deepEqual(scaleSemitones(scale), [0, 2, 4, 6, 7, 9, 11]);
});

test('strips subscript digits and octave marks from wiki notation', () => {
  assert.equal(normalizeSwaras("S R₂ G₃ P N₃ S'"), 'S R2 G3 P N3 S');
  const scale = parseScale('S R2 G2 M1 P D1 N2 S');
  assert.deepEqual(scaleSemitones(scale), [0, 2, 3, 5, 7, 8, 10]);
});

test('treats uppercase Sa as the octave above', () => {
  const scale = parseScale('S R2 G3 P D2 S');
  assert.equal(scale[scale.length - 1].semitones, 12);
  assert.deepEqual(scaleSemitones(scale), [0, 2, 4, 7, 9]);
});

test('reads Hindustani komal notes (lowercase) as flattened swaras', () => {
  const scale = parseScale('S r g M1 P d n S');
  assert.deepEqual(scaleSemitones(scale), [0, 1, 2, 5, 7, 8, 9]);
});

test('ignores tokens that are not swaras', () => {
  const scale = parseScale('S abbr R2 foo G3');
  assert.deepEqual(scale.map((n) => n.token), ['S', 'R2', 'G3']);
});

test('sapta-tala table has 35 combinations and Adi is 8 aksharas', () => {
  const talas = buildTalaTable();
  assert.equal(talas.length, 35);
  const adi = talas.find((t) => t.id === 'chatusra-triputa');
  assert.equal(adi.beats, 8);
  assert.deepEqual(adi.angas, [4, 2, 2]);
  const misraJampa = talas.find((t) => t.id === 'misra-jampa');
  assert.deepEqual(misraJampa.angas, [7, 1, 2]);
  assert.equal(misraJampa.beats, 10);
  const shortest = talas.reduce((a, b) => (a.beats < b.beats ? a : b));
  const longest = talas.reduce((a, b) => (a.beats > b.beats ? a : b));
  assert.equal(shortest.beats, 3);
  assert.equal(longest.beats, 29);
  for (const tala of talas) {
    assert.equal(tala.beats, tala.angas.reduce((a, b) => a + b, 0), `${tala.name} akshara sum`);
  }
});
