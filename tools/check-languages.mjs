import fs from 'node:fs';
const songs = JSON.parse(fs.readFileSync('data/songs.json', 'utf8'));
const ragas = JSON.parse(fs.readFileSync('data/ragas.json', 'utf8'));
const named = (l) => (l || '(blank)');
const byLang = {};
for (const s of songs) {
  const k = named(s.language);
  byLang[k] = byLang[k] || { total: 0, film: 0, classical: 0 };
  byLang[k].total++;
  byLang[k][s.kind === 'film' ? 'film' : 'classical']++;
}
console.log('Songs by language field:');
for (const [k, v] of Object.entries(byLang).sort((a, b) => b[1].total - a[1].total)) {
  console.log(`  ${k.padEnd(10)} total ${String(v.total).padStart(5)}  film ${String(v.film).padStart(4)}  classical ${String(v.classical).padStart(4)}`);
}

const tamil = songs.filter((s) => s.language === 'Tamil');
console.log('\nTamil songs with a raga:', tamil.filter((s) => s.ragaId).length, '/', tamil.length);
console.log('Sample Tamil film songs:');
for (const s of tamil.filter((s) => s.kind === 'film' && s.ragaId).slice(0, 8)) {
  console.log(`  ${s.title} — ${s.film} (${s.year}) · ${s.ragaName} · ${s.composer}`);
}
const telugu = songs.filter((s) => s.language === 'Telugu');
console.log('\nTelugu songs:', telugu.length, '| sample:', telugu.slice(0, 4).map((s) => `${s.title} [${s.composer}]`).join(' / '));

// languages inferred from film titles is not possible; check composer-based Carnatic languages
const langOfComposer = {};
for (const s of songs.filter((x) => x.kind === 'classical' && x.language)) {
  langOfComposer[s.composer] = langOfComposer[s.composer] || {};
  langOfComposer[s.composer][s.language] = (langOfComposer[s.composer][s.language] || 0) + 1;
}
console.log('\nClassical languages by composer:', JSON.stringify(langOfComposer).slice(0, 400));

const blank = songs.filter((s) => !s.language).length;
console.log('\nSongs with no language recorded:', blank, 'of', songs.length);
console.log('Ragas with film songs:', ragas.filter((r) => r.filmSongCount > 0).length);
