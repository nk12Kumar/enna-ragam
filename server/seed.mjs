// Loads data/*.json into SQLite. Runs automatically on first boot when the DB is empty.
import fs from 'node:fs';
import path from 'node:path';
import { db, setMeta, getMeta, titleKey, dbPath } from './db.mjs';

const read = (file) => JSON.parse(fs.readFileSync(path.resolve('data', file), 'utf8'));

export function isSeeded() {
  return db.prepare('SELECT COUNT(*) AS n FROM ragas').get().n > 0;
}

export function seed({ force = false } = {}) {
  const ragas = read('ragas.json');
  const talas = read('talas.json');
  const songs = read('songs.json');
  const stats = fs.existsSync(path.resolve('data', 'stats.json')) ? read('stats.json') : {};

  if (force || !isSeeded()) {
    db.exec('BEGIN');
    try {
      db.exec('DELETE FROM ragas; DELETE FROM talas; DELETE FROM songs;');
      const insertRaga = db.prepare(`INSERT INTO ragas
        (id,name,aliases,tradition,category,melakarta_number,melakarta_candidates,arohana_text,avarohana_text,arohana,avarohana,scale_detail,type,time_of_day,vadi,samvadi,similar,thaat,intro,source,popular,song_count,film_song_count)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      for (const r of ragas) {
        insertRaga.run(
          r.id, r.name, JSON.stringify(r.aliases ?? []), r.tradition ?? 'Carnatic', r.category ?? 'janya',
          r.melakartaNumber ?? null, JSON.stringify(r.melakartaCandidates ?? []),
          r.arohanaText ?? '', r.avarohanaText ?? '',
          JSON.stringify(r.arohana ?? []), JSON.stringify(r.avarohana ?? []), JSON.stringify(r.scaleDetail ?? []),
          r.type ?? '', r.timeOfDay ?? '', r.vadi ?? '', r.samvadi ?? '', r.similar ?? '', r.thaat ?? '',
          r.intro ?? '', r.source ?? '', r.popular ? 1 : 0, r.songCount ?? 0, r.filmSongCount ?? 0,
        );
      }

      const insertTala = db.prepare(`INSERT INTO talas
        (id,name,common_name,tala,jati,laghu_aksharas,angas,beats,angas_text,note,popular,system,source)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      for (const t of talas) {
        insertTala.run(t.id, t.name, t.commonName ?? t.name, t.tala, t.jati, t.laghuAksharas, JSON.stringify(t.angas),
          t.beats, t.angasText, t.note ?? '', t.popular ? 1 : 0, t.system ?? 'sapta', t.source ?? '');
      }

      const insertSong = db.prepare(`INSERT INTO songs
        (title,title_key,kind,composer,raga_id,raga_label,tala_id,tala_label,language,film,year,singer,source,provenance)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      for (const s of songs) {
        insertSong.run(s.title, titleKey(s.title), s.kind ?? 'classical', s.composer ?? '', s.ragaId ?? null,
          s.raga ?? '', s.talaId ?? null, s.tala ?? '', s.language ?? '', s.film ?? '', s.year ?? '', s.singer ?? '',
          s.source ?? '', s.provenance ?? '');
      }
      setMeta('seeded_at', new Date().toISOString());
      setMeta('stats', JSON.stringify(stats));
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
  return {
    ragas: db.prepare('SELECT COUNT(*) AS n FROM ragas').get().n,
    talas: db.prepare('SELECT COUNT(*) AS n FROM talas').get().n,
    songs: db.prepare('SELECT COUNT(*) AS n FROM songs').get().n,
  };
}

// Auto-seed when the database is empty and source data is present.
if (!isSeeded() && fs.existsSync(path.resolve('data', 'ragas.json'))) {
  const counts = seed();
  console.log(`[enna-ragam] seeded ${counts.ragas} ragas, ${counts.talas} talas, ${counts.songs} songs -> ${dbPath}`);
}

if (process.argv[1]?.endsWith('seed.mjs')) {
  const force = process.argv.includes('--force');
  const counts = seed({ force });
  console.log(`[enna-ragam] seed${force ? ' (forced)' : ''}: ${counts.ragas} ragas · ${counts.talas} talas · ${counts.songs} songs`);
  console.log('seeded at', getMeta('seeded_at'));
}
