// SQLite storage for Enna Ragam? — built-in node:sqlite keeps deployment dependency-free.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = process.env.ENNA_DATA_DIR || path.resolve('data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const dbPath = path.join(DATA_DIR, 'enna-ragam.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS ragas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  tradition TEXT NOT NULL DEFAULT 'Carnatic',
  category TEXT NOT NULL DEFAULT 'janya',
  melakarta_number INTEGER,
  melakarta_candidates TEXT NOT NULL DEFAULT '[]',
  arohana_text TEXT NOT NULL DEFAULT '',
  avarohana_text TEXT NOT NULL DEFAULT '',
  arohana TEXT NOT NULL DEFAULT '[]',
  avarohana TEXT NOT NULL DEFAULT '[]',
  scale_detail TEXT NOT NULL DEFAULT '[]',
  type TEXT NOT NULL DEFAULT '',
  time_of_day TEXT NOT NULL DEFAULT '',
  vadi TEXT NOT NULL DEFAULT '',
  samvadi TEXT NOT NULL DEFAULT '',
  similar TEXT NOT NULL DEFAULT '',
  thaat TEXT NOT NULL DEFAULT '',
  intro TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  popular INTEGER NOT NULL DEFAULT 0,
  song_count INTEGER NOT NULL DEFAULT 0,
  film_song_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_ragas_name ON ragas(name);
CREATE INDEX IF NOT EXISTS idx_ragas_popular ON ragas(popular, song_count);

CREATE TABLE IF NOT EXISTS talas (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  common_name TEXT NOT NULL,
  tala TEXT NOT NULL,
  jati TEXT NOT NULL,
  laghu_aksharas INTEGER NOT NULL,
  angas TEXT NOT NULL,
  beats INTEGER NOT NULL,
  angas_text TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  popular INTEGER NOT NULL DEFAULT 0,
  system TEXT NOT NULL DEFAULT 'sapta',
  source TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS songs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  title_key TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'classical',
  composer TEXT NOT NULL DEFAULT '',
  raga_id TEXT,
  raga_label TEXT NOT NULL DEFAULT '',
  tala_id TEXT,
  tala_label TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '',
  film TEXT NOT NULL DEFAULT '',
  year TEXT NOT NULL DEFAULT '',
  singer TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  provenance TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_songs_title ON songs(title_key);
CREATE INDEX IF NOT EXISTS idx_songs_raga ON songs(raga_id);
CREATE INDEX IF NOT EXISTS idx_songs_tala ON songs(tala_id);
CREATE INDEX IF NOT EXISTS idx_songs_composer ON songs(composer);

CREATE TABLE IF NOT EXISTS identifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT '',
  provider_payload TEXT NOT NULL DEFAULT '{}',
  title TEXT NOT NULL DEFAULT '',
  artist TEXT NOT NULL DEFAULT '',
  album TEXT NOT NULL DEFAULT '',
  song_id INTEGER,
  raga_id TEXT,
  tala_id TEXT,
  confidence REAL,
  method TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ident_device ON identifications(device_id, created_at DESC);

CREATE TABLE IF NOT EXISTS favourites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(device_id, kind, ref_id)
);

CREATE TABLE IF NOT EXISTS collections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS collection_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  collection_id INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  ref_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(collection_id, kind, ref_id)
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

export const setMeta = (key, value) => db.prepare('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value));
export const getMeta = (key, fallback = null) => db.prepare('SELECT value FROM meta WHERE key=?').get(key)?.value ?? fallback;

export const json = (value, fallback) => {
  try { return JSON.parse(value); } catch { return fallback; }
};

export const titleKey = (s) => String(s || '')
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();
