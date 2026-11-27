// Small JSON config next to the database, so the desktop build (and a self-hosted
// server) can hold the recognition token without environment variables.
import fs from 'node:fs';
import path from 'node:path';
import { dbPath } from './db.mjs';

const CONFIG_PATH = path.join(path.dirname(dbPath), 'config.json');

export function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    return {};
  }
}

export function writeConfig(patch) {
  const next = { ...readConfig(), ...patch };
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2));
  return next;
}

export function recognitionToken() {
  return process.env.AUDD_TOKEN?.trim() || String(readConfig().auddToken ?? '').trim();
}

export function maskToken(token) {
  if (!token) return '';
  return token.length <= 6 ? '••••' : `${token.slice(0, 3)}…${token.slice(-3)}`;
}

export { CONFIG_PATH };
