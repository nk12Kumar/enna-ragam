// Builds data/ragas.json, data/talas.json and data/songs.json from Wikipedia wikitext.
// Every record keeps the article it came from. No musical fact is invented here.
import fs from 'node:fs/promises';
import { fetchMany, searchTitle } from './wiki.mjs';
import { parseScale, normalizeSwaras, buildTalaTable } from './music-theory.mjs';

/* ------------------------------------------------------------ wikitext utils */
const clean = (s) => String(s ?? '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, ' ').trim();
const slug = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const SOURCE = (title) => `https://en.wikipedia.org/wiki/${encodeURIComponent(String(title).replace(/ /g, '_'))}`;

// {{ubl|a|b|c}} means "one of these"; for a scale we want the primary form (first arg).
function expandUbl(text) {
  let out = String(text);
  for (let guard = 0; guard < 6; guard++) {
    const at = out.indexOf('{{ubl');
    if (at < 0) break;
    const block = balanced(out, at);
    const inner = block.slice(2, -2);
    const parts = splitTop(inner, '|').slice(1);
    const first = parts.find((p) => clean(p)) ?? '';
    out = out.slice(0, at) + first + out.slice(at + block.length);
  }
  return out;
}

function stripMarkup(input) {
  let s = expandUbl(String(input ?? ''));
  s = s.replace(/<ref[^>]*\/>/gi, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/\{\{svara[CH]\|([^{}]*)\}\}/gi, (_, args) => ` ${args.split('|').filter((a) => !a.includes('=')).join(' ')} `);
  s = s.replace(/\{\{(?:nowrap|small|lang|transl|lit|abbr)\|([^{}]*)\}\}/gi, (_, args) => ` ${args.split('|').pop()} `);
  // drop any remaining templates wholesale (references, hatnotes, citation junk)
  for (let guard = 0; guard < 30; guard++) {
    const at = s.indexOf('{{');
    if (at < 0) break;
    const block = balanced(s, at);
    s = s.slice(0, at) + ' ' + s.slice(at + block.length);
  }
  s = s.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2');
  s = s.replace(/\[\[([^\]]*)\]\]/g, '$1');
  s = s.replace(/\[https?:\/\/\S+\s+([^\]]*)\]/g, '$1');
  s = s.replace(/'''?/g, '');
  s = s.replace(/<br\s*\/?>/gi, ' · ');
  s = s.replace(/<\/?[a-z][^>]*>/gi, ' ');
  s = s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&ndash;/g, '–');
  return clean(s);
}

function linkTargets(raw) {
  const out = [];
  for (const m of String(raw).matchAll(/\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/g)) out.push(clean(m[1]));
  return out;
}

function balanced(text, start) {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text.startsWith('{{', i)) { depth++; i++; continue; }
    if (text.startsWith('}}', i)) { depth--; i++; if (depth === 0) return text.slice(start, i + 1); }
  }
  return text.slice(start);
}

function splitTop(text, sep) {
  const parts = [];
  let buf = '', link = 0, tpl = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.startsWith('[[', i)) { link++; buf += '[['; i++; continue; }
    if (text.startsWith(']]', i)) { link--; buf += ']]'; i++; continue; }
    if (text.startsWith('{{', i)) { tpl++; buf += '{{'; i++; continue; }
    if (text.startsWith('}}', i)) { tpl--; buf += '}}'; i++; continue; }
    if (link === 0 && tpl === 0 && text.startsWith(sep, i)) { parts.push(buf); buf = ''; i += sep.length - 1; continue; }
    buf += text[i];
  }
  parts.push(buf);
  return parts;
}

function parseInfobox(wt) {
  const out = {};
  const re = /\{\{\s*infobox[^\n}]*/gi;
  let m;
  while ((m = re.exec(wt))) {
    const body = balanced(wt, m.index).slice(2, -2);
    for (const p of splitTop(body, '\n|').slice(1)) {
      const eq = p.indexOf('=');
      if (eq < 0) continue;
      const k = clean(p.slice(0, eq)).toLowerCase();
      if (k && !(k in out)) out[k] = p.slice(eq + 1);
    }
  }
  return out;
}

function infoValue(info, keys) {
  for (const k of keys) {
    const hit = Object.keys(info).find((key) => key === k || key.startsWith(k));
    if (hit && clean(stripMarkup(info[hit]))) return info[hit];
  }
  return '';
}

/* ------------------------------------------------------------- wikitable scan */
function parseTables(wt) {
  const lines = wt.split('\n');
  const tables = [];
  let heading = '';
  for (let i = 0; i < lines.length; i++) {
    const h = lines[i].match(/^={2,6}\s*(.+?)\s*={2,6}\s*$/);
    if (h) { heading = clean(h[1]); continue; }
    if (!lines[i].trimStart().startsWith('{|')) continue;

    const rows = [];
    let cells = [];
    for (i++; i < lines.length && !lines[i].trimStart().startsWith('|}'); i++) {
      const t = lines[i].trim();
      if (t.startsWith('|-')) { if (cells.length) rows.push(cells); cells = []; continue; }
      if (t.startsWith('|+')) continue;
      if (t.startsWith('!')) { for (const part of splitTop(t.slice(1), '!!')) cells.push(part); continue; }
      if (t.startsWith('|')) { for (const part of splitTop(t.slice(1), '||')) cells.push(part); continue; }
      if (cells.length && t) cells[cells.length - 1] += ` ${t}`;
    }
    if (cells.length) rows.push(cells);

    const grid = expandRowspans(rows
      .map((row) => row.map((raw) => {
        const spanMatch = raw.match(/rowspan\s*=\s*"?(\d+)"?/i);
        const rowspan = spanMatch ? Math.min(Number(spanMatch[1]), 20) : 1;
        const attr = raw.match(/^\s*(?:[a-z-]+="[^"]*"\s*)+/i) || raw.match(/^\s*(?:[a-z-]+=(?:[^\s|]+)\s*)+/i);
        const text = clean(attr ? raw.slice(attr[0].length) : raw);
        return { text, rowspan };
      })))
      .filter((row) => row.some((c) => clean(stripMarkup(c))));
    if (grid.length >= 2) tables.push({ heading, rows: grid });
  }
  return tables;
}

// Wiki tables hide repeated values behind rowspan; without expanding them every later
// cell in the row shifts one column left (composer lands in the singer column, etc.).
function expandRowspans(rows) {
  const carry = []; // per column: { text, remaining }
  return rows.map((row) => {
    const out = [];
    const queue = [...row];
    let ci = 0;
    while (queue.length || carry.some((c) => c && c.remaining > 0)) {
      if (carry[ci] && carry[ci].remaining > 0) {
        out.push(carry[ci].text);
        carry[ci].remaining--;
        ci++;
        if (ci > 40) break;
        continue;
      }
      const cell = queue.shift();
      if (!cell) {
        // no cell for this column and nothing carried: stop filling
        if (!carry.slice(ci).some((c) => c && c.remaining > 0)) break;
        out.push('');
        ci++;
        if (ci > 40) break;
        continue;
      }
      out.push(cell.text);
      if (cell.rowspan > 1) carry[ci] = { text: cell.text, remaining: cell.rowspan - 1 };
      else delete carry[ci];
      ci++;
      if (ci > 40) break;
    }
    return out;
  });
}

const col = (headers, patterns) => {
  for (let i = 0; i < headers.length; i++) if (patterns.some((p) => p.test(headers[i]))) return i;
  return -1;
};

const LANGUAGES = {
  tamil: 'Tamil', telugu: 'Telugu', kannada: 'Kannada', malayalam: 'Malayalam',
  hindi: 'Hindi', sanskrit: 'Sanskrit', bengali: 'Bengali', marathi: 'Marathi', oriya: 'Odia',
};

// Source tables are inconsistent: some cells carry a stray leading pipe, some have a
// singer's name where the language should be. Keep only values we can name, blank the rest.
function normalizeLanguage(raw) {
  const text = stripMarkup(raw).replace(/^\|+\s*/, '').trim();
  if (!text) return '';
  const found = Object.keys(LANGUAGES).filter((lang) => text.toLowerCase().includes(lang));
  if (!found.length) return '';
  return [...new Set(found.map((l) => LANGUAGES[l]))].join(' · ');
}

// "Ilaiyaraaja (composer)" -> "Ilaiyaraaja"; "Ram Rajya (1943 film)" -> "Ram Rajya"
function cleanPerson(raw) {
  return stripMarkup(raw)
    .replace(/^\|+\s*/, '')
    .replace(/\s*\((?:composer|music director|singer|singer-songwriter|playback singer|lyricist)\)\s*$/i, '')
    .trim();
}

function cleanFilm(raw) {
  return stripMarkup(raw)
    .replace(/^\|+\s*/, '')
    .replace(/\s*\((?:film|Tamil film|Telugu film|Hindi film|Kannada film|Malayalam film|\d{4} film)\)\s*$/i, '')
    // rows that pack two language versions together: "MissammaTelugu /MissiammaTamil"
    .replace(/([a-z])(Tamil|Telugu|Hindi|Kannada|Malayalam)\b/g, '$1 · $2')
    .replace(/"/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/* ----------------------------------------------------------------- melakarta */
async function buildMelakarta() {
  const { pages } = await fetchMany(['Melakarta']);
  const wt = [...pages.values()][0];
  if (!wt) throw new Error('Melakarta page missing');
  const re = /\|\s*(\d{1,2})\s*\|\|\s*''\[\[([^\]|]+)(?:\|([^\]]+))?\]\]''\s*\n\|\{\{svaraC\|([^}]*?)\}\}/g;
  const found = new Map();
  for (const m of wt.matchAll(re)) {
    const num = Number(m[1]);
    if (!num || found.has(num)) continue;
    found.set(num, {
      number: num,
      name: stripMarkup(m[3] ?? m[2]).replace(/\s*\(.*\)$/, ''),
      article: m[2],
      swaras: normalizeSwaras(m[4].replace(/\|/g, ' ')),
    });
  }
  return [...found.values()].sort((a, b) => a.number - b.number);
}

/* ---------------------------------------------------------------- janya list */
function buildJanyaList(wt) {
  const out = [];
  for (const table of parseTables(wt)) {
    const headers = table.rows[0].map((h) => stripMarkup(h).toLowerCase());
    if (!headers.some((h) => h.includes('raga'))) continue;
    let mela = null;
    for (const row of table.rows.slice(1)) {
      const nameCell = row[0] ?? '';
      const marker = nameCell.match(/^\s*(\d{1,2})\s/);
      const name = stripMarkup(nameCell)
        .replace(/^\s*\d{1,2}\s*/, '')
        .replace(/\(Janaka raga\)/i, '')
        .replace(/\(.*?created by.*?\)/i, '')
        .replace(/\s*\(.*?\)\s*$/, '')
        .trim();
      const arohana = stripMarkup(row[1] ?? '');
      const avarohana = stripMarkup(row[2] ?? '');
      if (marker) mela = Number(marker[1]);
      if (!name || name.length < 3) continue;
      const aroScale = parseScale(arohana);
      if (!aroScale.length) continue;
      out.push({ name, mela, arohana, avarohana, arohanaScale: aroScale, avarohanaScale: parseScale(avarohana) });
    }
  }
  return out;
}

/* -------------------------------------------------------------------- talas */
const TALA_NOTES = {
  'chatusra-triputa': { commonName: 'Adi', note: 'The most common tala in Carnatic music: 8 aksharas, felt as 4 + 2 + 2. Roughly half of varnams and a very large share of kritis use it.' },
  'chatusra-rupaka': { commonName: 'Rupaka', note: 'Six aksharas, felt as 2 + 4. The second most common tala for kritis.' },
  'misra-jampa': { note: 'Ten aksharas: 7 + 1 + 2. Not the same as Misra Chapu, which also has seven counts but a different internal division.' },
  'khanda-jampa': { note: 'Eight aksharas: 5 + 1 + 2.' },
  'chatusra-eka': { commonName: 'Chatusra Eka', note: 'Four aksharas per cycle. Common for simple devotional and lighter classical pieces.' },
  'tisra-eka': { commonName: 'Tisra Eka', note: 'Three aksharas per cycle, heard as a flowing triple metre. The shortest of the 35 sapta talas.' },
  'khanda-eka': { commonName: 'Khanda Eka', note: 'Five aksharas per cycle; common in Tamil kritis and padams.' },
  'tisra-triputa': { commonName: 'Tisra Triputa', note: 'Seven aksharas: 3 + 2 + 2. Shares its length with Misra Chapu but groups differently.' },
  'khanda-triputa': { commonName: 'Khanda Triputa', note: 'Nine aksharas: 5 + 2 + 2.' },
  'misra-triputa': { commonName: 'Misra Triputa', note: 'Eleven aksharas: 7 + 2 + 2.' },
  'chatusra-ata': { commonName: 'Chatusra Ata', note: 'Fourteen aksharas: 4 + 4 + 2 + 2 + 2.' },
  'tisra-ata': { commonName: 'Tisra Ata', note: 'Fourteen aksharas: 3 + 3 + 2 + 2 + 2 + 2.' },
  'khanda-ata': { commonName: 'Khanda Ata', note: 'Eighteen aksharas: 5 + 5 + 2 + 2 + 2 + 2. A long cycle favoured for elaborate pallavi work.' },
  'sankeerna-dhruva': { note: 'Twenty-nine aksharas — the longest of the 35 sapta talas.' },
};

// Chapu talas sit outside the sapta-tala scheme: two unequal angas.
const CHAPU_TALAS = [
  {
    id: 'khanda-chapu', name: 'Khanda Chapu', commonName: 'Khanda Chapu', tala: 'Chapu', jati: 'Khanda',
    laghuAksharas: 5, angas: [2, 3], beats: 5,
    note: 'Five aksharas counted 2 + 3 (tha-ka | tha-ki-ta). Outside the sapta-tala scheme, and very common in lighter kritis and Tamil compositions.',
    system: 'chapu', popular: true, source: SOURCE('Tala (music)'),
  },
  {
    id: 'misra-chapu', name: 'Misra Chapu', commonName: 'Misra Chapu', tala: 'Chapu', jati: 'Misra',
    laghuAksharas: 7, angas: [3, 4], beats: 7,
    note: 'Seven aksharas counted 3 + 4 (tha-ki-ta | tha-ka-di-mi). The most used of the four chapu talas; the recital convention can also count it in double speed as 14.',
    system: 'chapu', popular: true, source: SOURCE('Tala (music)'),
  },
];

function buildTalas() {
  const sapta = buildTalaTable().map((t) => {
    const extra = TALA_NOTES[t.id] ?? {};
    return {
      ...t,
      commonName: extra.commonName ?? t.name,
      popular: Boolean(extra.commonName),
      note: extra.note ?? '',
      angasText: t.angas.map((n) => (n === 2 ? 'O' : n === 1 ? 'U' : `|${n}`)).join(' '),
      system: 'sapta',
      source: SOURCE('Tala (music)'),
    };
  });
  return [
    ...CHAPU_TALAS.map((t) => ({
      ...t,
      angasText: t.angas.map((n) => (n === 2 ? 'O' : n === 1 ? 'U' : `|${n}`)).join(' '),
    })),
    ...sapta,
  ];
}

function normalizeTalaName(raw) {
  // Source tables spell talas as freely as they spell ragas: Aadi, Aadhi, Misrachaapu, Rupakam.
  const t = stripMarkup(raw).toLowerCase().replace(/[^a-z]/g, '')
    .replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u')
    .replace(/th/g, 't').replace(/dh/g, 'd').replace(/sh/g, 's')
    .replace(/([aiu])\1/g, '$1');
  if (!t) return null;
  if (/^a?di/.test(t)) return 'chatusra-triputa';
  if (t.includes('rupak')) return 'chatusra-rupaka';
  if (t.includes('capu')) {
    if (t.startsWith('mis') || t.startsWith('m')) return 'misra-chapu';
    if (t.startsWith('khan') || t.startsWith('k')) return 'khanda-chapu';
    return null; // tisra chapu is not modelled
  }
  if (/^c?atusraeka$|^c?atushraeka$|^ceka$|^eka$|^ekatala$/.test(t)) return 'chatusra-eka';
  if (/^(tis|tris)raeka$/.test(t)) return 'tisra-eka';
  if (/^khandaeka$/.test(t)) return 'khanda-eka';
  if (/^(mis|mish)raeka$/.test(t)) return 'misra-eka';
  if (t.includes('triputa')) {
    if (t.startsWith('khan')) return 'khanda-triputa';
    if (t.startsWith('mis')) return 'misra-triputa';
    if (t.startsWith('tis') || t.startsWith('tris')) return 'tisra-triputa';
    return 'chatusra-triputa';
  }
  if (t.includes('ata') || t.includes('adta')) {
    if (t.startsWith('khan')) return 'khanda-ata';
    if (t.startsWith('tis') || t.startsWith('tris')) return 'tisra-ata';
    return 'chatusra-ata';
  }
  if (t.includes('jampa') || t.includes('jhampa')) {
    if (t.startsWith('mis') || t.startsWith('m')) return 'misra-jampa';
    if (t.startsWith('khan') || t.startsWith('k')) return 'khanda-jampa';
    if (t.startsWith('tis') || t.startsWith('tris')) return 'tisra-jampa';
    return 'chatusra-jampa';
  }
  if (t.includes('dhruva') || t.includes('druva')) return 'chatusra-dhruva';
  if (t.includes('matya')) return 'chatusra-matya';
  return null;
}

/* ------------------------------------------------------------- raga articles */
const POPULAR_CARNATIC = [
  'Hamsadhwani', 'Mohanam', 'Shankarabharanam', 'Kalyani', 'Kharaharapriya', 'Hanumatodi', 'Bhairavi',
  'Kambhoji', 'Mayamalavagowla', 'Hindolam', 'Kapi', 'Charukesi', 'Shanmukhapriya', 'Keeravani',
  'Natabhairavi', 'Pantuvarali', 'Simhendramadhyamam', 'Abhogi', 'Arabhi', 'Anandabhairavi', 'Begada',
  'Bilahari', 'Bowli', 'Chakravakam', 'Devagandhari', 'Dhanyasi', 'Darbar', 'Gowla', 'Harikambhoji',
  'Kannada', 'Kuntalavarali', 'Lalitha', 'Madhyamavati', 'Malahari', 'Mukhari', 'Nata', 'Neelambari',
  'Ranjani', 'Reetigowla', 'Sahana', 'Saramati', 'Saveri', 'Shree', 'Suddhadhanyasi', 'Surati',
  'Varali', 'Vasanta', 'Yadukulakambhoji', 'Amritavarshini', 'Bhoopalam', 'Chandrajyoti', 'Dwijavanti',
  'Jayamanohari', 'Kalavati', 'Kamavardhini', 'Kiravani', 'Kumudakriya', 'Malayamarutam', 'Manirangu',
  'Nalinakanti', 'Narayanagowla', 'Punnagavarali', 'Ritigaula', 'Suddhasaveri', 'Valaji', 'Vegavahini',
  'Kadanakuthuhalam', 'Saraswati', 'Sindhu Bhairavi', 'Tilang', 'Bhupali', 'Desh', 'Pahadi', 'Abheri',
  'Kuntalavarali', 'Bhairavi', 'Kalyani', 'Todi', 'Bhoopali', 'Hamsanandi', 'Kadanakuthuhalam',
];
const POPULAR_HINDUSTANI = ['Yaman', 'Bhairav', 'Bhimpalasi', 'Darbari Kanada', 'Malkauns', 'Bageshri',
  'Kafi', 'Khamaj', 'Marwa', 'Kirwani', 'Ahir Bhairav', 'Multani', 'Jog', 'Todi', 'Bihag', 'Durga',
  'Pahadi', 'Brindavani Sarang', 'Chandrakauns', 'Tilak Kamod', 'Maand', 'Gaud Sarang', 'Jaunpuri',
  'Madhuvanti', 'Miyan ki Malhar', 'Adana', 'Bahar', 'Gaud Malhar', 'Lalit', 'Bhatiyar', 'Desi',
  'Kedar', 'Hamir Kalyani', 'Bheempalasi', 'Yamuna Kalyani', 'Sohini', 'Shankara', 'Hansdhwani'];

// Article titles that need an explicit disambiguated form.
const TITLE_HINTS = {
  Kalyani: 'Kalyani (raga)', Shankarabharanam: 'Sankarabharanam (raga)', Shree: 'Shree (Carnatic raga)',
  Bhairavi: 'Bhairavi (Carnatic)', Kambhoji: 'Kambhoji (raga)', Kapi: 'Kapi (raga)', Nata: 'Nata (raga)',
  Kannada: 'Kannada (raga)', Darbar: 'Darbar (raga)', Gowla: 'Gaula (raga)', Vasanta: 'Vasanta (raga)',
  Saraswati: 'Saraswati (raga)', 'Sindhu Bhairavi': 'Sindhu Bhairavi (raga)', Tilang: 'Tilang (raga)',
  Desh: 'Desh (raga)', Pahadi: 'Pahadi (raga)', Yaman: 'Yaman (raga)', Bhairav: 'Bhairav (raga)',
  Bhimpalasi: 'Bhimpalasi', Malkauns: 'Malkauns', Kafi: 'Kafi (raga)', Khamaj: 'Khamaj',
  Marwa: 'Marwa (raga)', Kirwani: 'Kirwani', 'Ahir Bhairav': 'Ahir Bhairav', Multani: 'Multani (raga)',
  Jog: 'Jog (raga)', Todi: 'Todi (raga)', Bihag: 'Bihag', Durga: 'Durga (raga)', Abheri: 'Abheri',
  Hamsanandi: 'Hamsanandi', Valaji: 'Valaji', Kalavati: 'Kalavati (raga)', Sahana: 'Sahana (raga)',
  Kuntalavarali: 'Kuntalavarali', Malahari: 'Malahari', Bowli: 'Bowli', Saramati: 'Saramati',
  Ranjani: 'Ranjani (raga)', Manirangu: 'Manirangu', Nalinakanti: 'Nalinakanti', Valaji: 'Valaji (raga)',
  Hamsadhwani: 'Hamsadhvani', Hindolam: 'Hindolam', Mohanam: 'Mohanam', Valaji2: 'Valaji',
  'Jayamanohari': 'Jayamanohari', Narayanagowla: 'Narayanagowla', Vegavahini: 'Vegavahini',
  Kadanakuthuhalam: 'Kadanakuthuhalam', Amritavarshini: 'Amritavarshini', Bhoopalam: 'Bhoopalam',
  Chandrajyoti: 'Chandrajyoti', Dwijavanti: 'Dwijavanti', Kalavati: 'Kalavati (raga)',
  Kumudakriya: 'Kumudakriya', Malayamarutam: 'Malayamarutam', Punnagavarali: 'Punnagavarali',
  Ritigaula: 'Ritigaula', Suddhasaveri: 'Suddhasaveri', Kiravani: 'Kiravani', Kamavardhini: 'Kamavardhini',
};

function ragaDetailFromWikitext(wt, articleTitle = '') {
  const info = parseInfobox(wt);
  const arohanaRaw = infoValue(info, ['arohana', 'ārohaṇa', 'arohaa']);
  const avarohanaRaw = infoValue(info, ['avarohana', 'āvarohaṇa']);
  const melaField = stripMarkup(infoValue(info, ['mela']));
  const nameBase = stripMarkup(infoValue(info, ['name'])) || articleTitle.replace(/\s*\(.*\)$/, '');
  const intro = (() => {
    const cut = wt.search(/^==+[^=]/m);
    let body = cut > 0 ? wt.slice(0, cut) : wt.slice(0, 2600);
    // drop leading templates (short description, infobox) and file/table junk before the prose
    for (let guard = 0; guard < 8; guard++) {
      const at = body.search(/[^\s]/);
      if (at < 0) break;
      body = body.slice(at);
      if (body.startsWith('{{')) { body = body.slice(balanced(body, 0).length); continue; }
      if (/^\[\[(File|Image|Category):/i.test(body)) { body = body.slice(body.indexOf('\n') + 1); continue; }
      if (body.startsWith('{|')) { body = body.slice(body.indexOf('|}') + 2); continue; }
      break;
    }
    const text = stripMarkup(body);
    const sentences = text.split(/(?<=[.!?])\s+/).filter((s) => s.length > 40 && !/^(short description|use dmy|use indian)/i.test(s));
    const key = slug(nameBase).slice(0, 6);
    const named = sentences.filter((s) => key.length >= 4 && slug(s).includes(key));
    const topical = sentences.filter((s) => /r[āa]ga/i.test(s) && !/primordial|several components|is a system of/i.test(s));
    const picked = (named.length ? named : topical).slice(0, 2);
    return picked.join(' ').slice(0, 420);
  })();
  // "janya of the Melakartha raga, Sankarabharanam (29th)" / "... 29th melakarta"
  const prose = stripMarkup(wt.slice(0, 4000));
  const melaFromProse = (() => {
    const paren = prose.match(/melakart\w*[^.]{0,90}?\((\d{1,2})(?:st|nd|rd|th)?\)/i);
    if (paren) return Number(paren[1]);
    const ord = prose.match(/\b(\d{1,2})(?:st|nd|rd|th)\s+melakart/i);
    if (ord) return Number(ord[1]);
    return null;
  })();
  const songs = [];
  for (const table of parseTables(wt)) {
    const headers = table.rows[0].map((h) => stripMarkup(h).toLowerCase());
    const iSong = col(headers, [/song/, /composition/, /kriti/, /kṛti/]);
    if (iSong < 0) continue;
    const iYear = col(headers, [/^year/]);
    const iMovie = col(headers, [/^movie/, /^film/]);
    const iComposer = col(headers, [/composer/, /music director/]);
    const iSinger = col(headers, [/singer/]);
    if (iMovie < 0 && !/film|cinema|movie/i.test(table.heading)) continue;
    const lang = /tamil/i.test(table.heading) ? 'Tamil' : /telugu/i.test(table.heading) ? 'Telugu'
      : /hindi/i.test(table.heading) ? 'Hindi' : /kannada/i.test(table.heading) ? 'Kannada'
        : /malayalam/i.test(table.heading) ? 'Malayalam' : '';
    for (const row of table.rows.slice(1)) {
      const title = stripMarkup(row[iSong] ?? '').replace(/^"|"$/g, '').trim();
      if (!title || title.length < 2) continue;
      songs.push({
        title,
        kind: 'film',
        year: iYear >= 0 ? (row[iYear] || '').match(/\d{4}/)?.[0] ?? '' : '',
        film: iMovie >= 0 ? cleanFilm(row[iMovie] ?? '') : '',
        composer: iComposer >= 0 ? cleanPerson(row[iComposer] ?? '') : '',
        singer: iSinger >= 0 ? cleanPerson(row[iSinger] ?? '') : '',
        language: normalizeLanguage(lang) || lang,
      });
    }
  }
  return { info, arohanaRaw, avarohanaRaw, melaField, melaFromProse, intro, songs };
}

const GENERIC_TITLES = /^(carnatic raga|raga|rāga|melakarta|janya|carnatic music|hindustani classical music)$/i;

function titleMatchesName(name, title) {
  const a = slug(name);
  const b = slug(String(title).replace(/\s*\(.*\)$/, ''));
  if (!a || !b) return false;
  if (a === b) return true;
  if (b.startsWith(a) || a.startsWith(b)) return true;
  if (a.length >= 6 && b.length >= 6 && editDistance(a, b) <= 2) return true;
  return false;
}

async function fetchRagaDetails() {
  const names = [...new Set([...POPULAR_CARNATIC, ...POPULAR_HINDUSTANI])];
  const details = new Map(); // slug -> {article, wt}
  let pending = names.map((name) => ({ name, title: TITLE_HINTS[name] ?? name }));
  for (let pass = 0; pass < 3 && pending.length; pass++) {
    const build = (p) => (pass === 0 ? p.title : pass === 1 ? `${p.name} (raga)` : p.name);
    const { pages } = await fetchMany(pending.map(build));
    const remaining = [];
    for (const p of pending) {
      const title = build(p);
      const wt = pages.get(title) ?? [...pages.entries()].find(([t]) => t.toLowerCase() === title.toLowerCase())?.[1];
      const sane = title && !GENERIC_TITLES.test(String(title).replace(/\s*\(.*\)$/, '')) && titleMatchesName(p.name, title);
      if (wt && sane && /arohana|arohanam/i.test(wt)) details.set(slug(p.name), { article: title, wt });
      else remaining.push(p);
    }
    pending = remaining;
  }
  for (const p of pending.slice(0, 24)) {
    const title = await searchTitle(`${p.name} raga`);
    if (!title) continue;
    if (GENERIC_TITLES.test(String(title).replace(/\s*\(.*\)$/, '')) || !titleMatchesName(p.name, title)) continue;
    const { pages } = await fetchMany([title]);
    const wt = pages.get(title);
    if (wt && /arohana|arohanam/i.test(wt)) details.set(slug(p.name), { article: title, wt });
  }
  return { details, resolved: details.size, wanted: names.length };
}

/* -------------------------------------------------------------------- index */
function editDistance(a, b) {
  const m = a.length, n = b.length;
  if (!m || !n) return Math.max(m, n);
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

function makeRagaIndex(ragas) {
  const byKey = new Map();
  const byFold = new Map();
  // Transliteration folding: Kanakaangi / Kanakangi, Taanaaroopi / Tanarupi, kaapi / Kapi.
  const fold = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[āàáâ]/g, 'a').replace(/[īìíî]/g, 'i').replace(/[ūùúû]/g, 'u')
    .replace(/[ēèéê]/g, 'e').replace(/[ōòóô]/g, 'o')
    .replace(/chh?/g, 'c').replace(/sh/g, 's').replace(/th/g, 't')
    .replace(/bh/g, 'b').replace(/dh/g, 'd').replace(/gh/g, 'g').replace(/ph/g, 'p')
    .replace(/w/g, 'v').replace(/z/g, 'j')
    .replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u')
    .replace(/([aiu])[aiu]/g, '$1')
    .replace(/[^a-z]/g, '');
  const add = (raw, id) => {
    const k = slug(raw);
    if (k && !byKey.has(k)) byKey.set(k, id);
    const f = fold(raw);
    if (f && !byFold.has(f)) byFold.set(f, id);
  };
  ragas.forEach((r) => {
    add(r.name, r.id);
    (r.aliases || []).forEach((a) => add(a, r.id));
  });
  const aliases = {
    'hanumatodi': ['thodi', 'todi'], 'shankarabharanam': ['sankarabharanam', 'shankarabharana'],
    'pantuvarali': ['panthuvarali', 'kashiramakriya', 'kamavardhini'], 'mayamalavagowla': ['mayamalava', 'maya-malava'],
    'shanmukhapriya': ['chamaram'], 'suddhadhanyasi': ['sudhadhanyasi'], 'reetigowla': ['ritigaula'],
    'gowla': ['gaula'], 'mohanam': ['mohana'], 'kambhoji': ['kambodi'], 'nata': ['natta'],
    'darbar': ['darbaru'], 'hindolam': ['hindola'], 'sri': ['shree', 'shri'], 'kalyani': ['kalyani'],
    'bhairavi': ['bhairavi'], 'kapi': ['kapi'], 'sahana': ['sahana'], 'surati': ['surutti', 'surti'],
    'sindhu-bhairavi': ['sindhubhairavi'], 'bhupali': ['bhoopali', 'bhoop', 'bhup'], 'abheri': ['abhēri', 'abheri'],
    'bhimpalasi': ['bhimbalasi'], 'darbari-kanada': ['darbari'], 'valaji': ['valaji'],
  };
  for (const [id, list] of Object.entries(aliases)) {
    if (!ragas.some((r) => r.id === id)) continue;
    for (const a of list) add(a, id);
  }
  const resolve = (raw) => {
    const text = stripMarkup(raw).replace(/\(.*?\)/g, ' ');
    const key = slug(text.split(/[\/,·]/)[0]);
    if (!key) return null;
    if (byKey.has(key)) return byKey.get(key);
    const folded = fold(key);
    if (folded && byFold.has(folded)) return byFold.get(folded);
    const QUALIFIERS = /^(hindustani|carnatic|raga|ragam|melakarta|mela)$/;
    for (const [k, id] of byKey) {
      if (k === key) return id;
      if (key.startsWith(k) && (key.length - k.length <= 2 || QUALIFIERS.test(key.slice(k.length).replace(/^-/, '')))) return id;
      if (k.startsWith(key) && QUALIFIERS.test(k.slice(key.length).replace(/^-/, ''))) return id;
    }
    if (key.length >= 6) {
      const max = key.length >= 10 ? 2 : 1;
      for (const [k, id] of byKey) {
        if (Math.abs(k.length - key.length) > max) continue;
        if (editDistance(k, key) <= max) return id;
      }
    }
    return null;
  };
  const resolveCell = (raw) => {
    for (const t of linkTargets(raw)) {
      const hit = resolve(t);
      if (hit) return hit;
    }
    return resolve(raw);
  };
  return { resolve, resolveCell, aliasMap: aliases };
}

/* -------------------------------------------------------------------- songs */
const COMPOSER_PAGES = [
  { article: 'List of compositions by Tyagaraja', composer: 'Tyagaraja', search: 'Tyagaraja list of compositions Carnatic' },
  { article: 'List of compositions by Muthuswami Dikshitar', composer: 'Muthuswami Dikshitar', search: 'Muthuswami Dikshitar list of compositions Carnatic' },
  { article: 'List of compositions by Syama Sastri', composer: 'Syama Sastri', search: 'Syama Sastri compositions Carnatic' },
  { article: 'List of compositions by Swathi Thirunal', composer: 'Swathi Thirunal', search: 'Swathi Thirunal compositions Carnatic' },
  { article: 'List of compositions by Purandara Dasa', composer: 'Purandara Dasa', search: 'Purandara Dasa compositions Carnatic' },
  // Tamil composers: the older repertoire (18th–early 20th century).
  { article: 'Papanasam Sivan', composer: 'Papanasam Sivan', search: 'Papanasam Sivan compositions Tamil' },
  { article: 'Koteeswara Iyer', composer: 'Koteeswara Iyer', search: 'Koteeswara Iyer compositions', language: 'Tamil' },
  { article: 'Gopalakrishna Bharati', composer: 'Gopalakrishna Bharati', search: 'Gopalakrishna Bharati compositions' },
];

async function buildSongs(index) {
  const songs = [];
  const seen = new Set();
  const push = (s) => {
    const key = `${slug(s.title)}|${slug(s.composer || '')}|${slug(s.film || '')}`;
    if (!s.title || s.title.length < 2 || seen.has(key)) return;
    seen.add(key);
    songs.push(s);
  };

  const FILM_LIST = 'List of film songs based on ragas';
  const { pages } = await fetchMany([...COMPOSER_PAGES.map((p) => p.article), FILM_LIST]);
  const findPage = (title) => [...pages.entries()].find(([t]) => t.toLowerCase() === title.toLowerCase());

  for (const page of COMPOSER_PAGES) {
    let entry = findPage(page.article);
    if (!entry) {
      const alt = await searchTitle(page.search ?? `${page.composer} list of compositions Carnatic`);
      if (alt) {
        const extra = await fetchMany([alt]);
        entry = [...extra.pages.entries()][0];
      }
    }
    if (!entry) { console.log(`  · no composition table found for ${page.composer}`); continue; }
    let tablesUsed = 0;
    for (const table of parseTables(entry[1])) {
      const headers = table.rows[0].map((h) => stripMarkup(h).toLowerCase());
      const iTitle = col(headers, [/composition/, /^kriti/, /^song$/, /^name$/, /kṛti/]);
      const iRaga = col(headers, [/^raga$/, /^rāga$/, /^ragam$/, /raga/, /rāga/]);
      if (iTitle < 0 || iRaga < 0) continue;
      const iTala = col(headers, [/^tala$/, /^tāḷa$/, /^tāla$/, /^talam$/, /tala/]);
      const iLang = col(headers, [/language/]);
      tablesUsed++;
      for (const row of table.rows.slice(1)) {
        const title = stripMarkup(row[iTitle] ?? '').split('·')[0].replace(/"/g, '').trim();
        if (!title) continue;
        const ragaRaw = stripMarkup(row[iRaga] ?? '');
        push({
          title,
          kind: 'classical',
          composer: page.composer,
          raga: ragaRaw === ragaRaw.toLowerCase() ? ragaRaw.replace(/\b[a-z]/g, (c) => c.toUpperCase()) : ragaRaw,
          ragaId: index.resolveCell(row[iRaga] ?? ''),
          tala: iTala >= 0 ? stripMarkup(row[iTala] ?? '') : '',
          talaId: iTala >= 0 ? normalizeTalaName(row[iTala] ?? '') : null,
          language: iLang >= 0 ? normalizeLanguage(row[iLang] ?? '') : (page.language ?? ''),
          film: '', year: '', singer: '',
          source: SOURCE(entry[0]),
          provenance: 'composer-list',
        });
      }
    }
    if (tablesUsed === 0) console.log(`  · ${page.composer}: no composition table matched`);
  }

  const filmEntry = findPage(FILM_LIST) ?? [...pages.entries()].find(([t]) => /film songs based on ragas/i.test(t));
  if (filmEntry) {
    for (const table of parseTables(filmEntry[1])) {
      const headers = table.rows[0].map((h) => stripMarkup(h).toLowerCase());
      if (process.env.DEBUG_SONGS) console.log('  film table', table.heading, 'rows', table.rows.length, 'headers', headers.join('|'));
      const iRaga = col(headers, [/rāg$/, /^raga/, /rāga/]);
      const iSong = col(headers, [/^song$/]);
      if (iRaga < 0 || iSong < 0) continue;
      const iFilm = col(headers, [/^film$/]);
      const iComposer = col(headers, [/music composer/, /composer/]);
      const iSinger = col(headers, [/singer/]);
      const iLang = col(headers, [/lang/]);
      for (const row of table.rows.slice(1)) {
        const title = stripMarkup(row[iSong] ?? '').replace(/^"|"$/g, '').trim();
        if (!title) { if (process.env.DEBUG_SONGS) console.log('  skip row (no title):', JSON.stringify(row).slice(0, 160)); continue; }
        push({
          title,
          kind: 'film',
          composer: iComposer >= 0 ? cleanPerson(row[iComposer] ?? '') : '',
          raga: stripMarkup(row[iRaga] ?? '').split('·')[0].trim(),
          ragaId: index.resolveCell(row[iRaga] ?? ''),
          tala: '', talaId: null,
          language: iLang >= 0 ? normalizeLanguage(row[iLang] ?? '') : '',
          film: iFilm >= 0 ? cleanFilm(row[iFilm] ?? '') : '',
          year: iFilm >= 0 ? (stripMarkup(row[iFilm] ?? '').match(/\b(19|20)\d{2}\b/)?.[0] ?? '') : '',
          singer: iSinger >= 0 ? cleanPerson(row[iSinger] ?? '') : '',
          source: SOURCE(filmEntry[0]),
          provenance: 'film-list',
        });
      }
    }
  }
  return songs;
}

/* --------------------------------------------------------------------- main */
const melakarta = await buildMelakarta();
const melaScales = new Map(melakarta.map((m) => [m.number, new Set(parseScale(m.swaras).map((s) => s.semitones % 12))]));
const summary = [];

const ragas = new Map(); // id -> record
const put = (rec) => {
  const existing = ragas.get(rec.id);
  if (!existing) { ragas.set(rec.id, rec); return; }
  const merged = { ...existing, ...Object.fromEntries(Object.entries(rec).filter(([, v]) => v !== '' && v !== null && !(Array.isArray(v) && !v.length))) };
  // A melakarta is never downgraded by a janya row that shares its name.
  if (existing.category === 'melakarta') {
    merged.category = 'melakarta';
    merged.melakartaNumber = existing.melakartaNumber;
  }
  ragas.set(rec.id, merged);
};

// 1. Melakarta (canonical 72)
for (const m of melakarta) {
  put({
    id: slug(m.name), name: m.name, aliases: [], tradition: 'Carnatic', category: 'melakarta',
    melakartaNumber: m.number, melakartaCandidates: [m.number],
    arohanaText: m.swaras, avarohanaText: m.swaras,
    arohana: [...melaScales.get(m.number)].sort((a, b) => a - b),
    avarohana: [...melaScales.get(m.number)].sort((a, b) => a - b),
    scaleDetail: m.swaras.split(' '), type: 'Sampurna · 7 notes',
    timeOfDay: '', vadi: '', samvadi: '', similar: '', thaat: '', intro: '', popular: false,
    source: SOURCE('Melakarta'),
  });
}

// 2. Janya ragas (full list page: scales + parent melakarta)
const janyaPage = (await fetchMany(['List of Janya ragas'])).pages;
const janyaWt = [...janyaPage.entries()].find(([t]) => /janya ragas/i.test(t))?.[1] ?? '';
const janyas = buildJanyaList(janyaWt);
for (const j of janyas) {
  const id = slug(j.name);
  if (!id) continue;
  const aro = [...new Set(j.arohanaScale.map((s) => s.semitones % 12))].sort((a, b) => a - b);
  put({
    id, name: j.name, aliases: [], tradition: 'Carnatic', category: 'janya',
    melakartaNumber: j.mela, melakartaCandidates: j.mela ? [j.mela] : [],
    arohanaText: j.arohana, avarohanaText: j.avarohana, arohana: aro, avarohana: [...new Set(j.avarohanaScale.map((s) => s.semitones % 12))].sort((a, b) => a - b),
    scaleDetail: j.arohanaScale.map((s) => s.token),
    type: '', timeOfDay: '', vadi: '', samvadi: '', similar: '', thaat: '', intro: '', popular: false,
    source: SOURCE('List of Janya ragas'),
  });
}
summary.push(`janya scales parsed: ${janyas.length}`);

// 3. Detail pages for the popular ragas (intro text, time of day, film tables)
const { details, resolved, wanted } = await fetchRagaDetails();
const detailSongs = [];
for (const [id, { article, wt }] of details) {
  const d = ragaDetailFromWikitext(wt, article);
  const aro = parseScale(d.arohanaRaw).map((s) => s.semitones % 12);
  const ava = parseScale(d.avarohanaRaw).map((s) => s.semitones % 12);
  const tradition = POPULAR_HINDUSTANI.some((n) => slug(n) === id) ? 'Hindustani' : 'Carnatic';
  let targetId = id;
  let existing = ragas.get(id);
  // A popular spelling may differ by one letter from the list spelling (Hamsadhwani / Hamsadhvani).
  // Merge metadata into that existing record instead of creating a near-duplicate.
  if (!existing) {
    const twin = [...ragas.entries()].find(([k, r]) => k !== id && editDistance(k, id) <= 1 && Array.isArray(r.arohana) && r.arohana.length >= 3);
    if (twin) { targetId = twin[0]; existing = twin[1]; }
  }
  const melaMatch = melakarta.filter((m) => aro.length && aro.every((n) => melaScales.get(m.number).has(n))).map((m) => m.number);
  const canonicalMela = melakarta.find((m) => slug(m.name) === targetId);
  const melaByName = d.melaField
    ? melakarta.find((m) => slug(m.name) === slug(d.melaField) || slug(m.name).replace(/^mecha/, '') === slug(d.melaField))
    : null;
  const arohanaText = stripMarkup(d.arohanaRaw);
  const avarohanaText = stripMarkup(d.avarohanaRaw);
  const usableScale = (text, notes) => notes.length >= 3 && !/[{}]/.test(text);
  // A detail page with an unreadable scale must not create a raga record of its own.
  if (!existing && !usableScale(arohanaText, aro)) continue;
  put({
    id: targetId,
    name: stripMarkup(infoValue(d.info, ['name'])) || existing?.name || id.replace(/-/g, ' '),
    aliases: [...new Set([
      ...(article && slug(article) !== targetId ? [article] : []),
      ...(targetId !== id ? [id.replace(/-/g, ' ')] : []),
      ...(existing?.aliases ?? []),
    ])],
    tradition,
    category: canonicalMela ? 'melakarta' : (existing?.category === 'melakarta' ? 'melakarta' : 'janya'),
    melakartaNumber: canonicalMela?.number ?? melaByName?.number ?? d.melaFromProse ?? existing?.melakartaNumber ?? (melaMatch.length === 1 ? melaMatch[0] : null),
    melakartaCandidates: existing?.melakartaCandidates ?? melaMatch,
    arohanaText: usableScale(arohanaText, aro) ? arohanaText : existing?.arohanaText || '',
    avarohanaText: usableScale(avarohanaText, ava) ? avarohanaText : existing?.avarohanaText || '',
    arohana: usableScale(arohanaText, aro) ? [...new Set(aro)].sort((a, b) => a - b) : existing?.arohana,
    avarohana: usableScale(avarohanaText, ava) ? [...new Set(ava)].sort((a, b) => a - b) : existing?.avarohana,
    scaleDetail: usableScale(arohanaText, aro) ? parseScale(d.arohanaRaw).map((s) => s.token) : existing?.scaleDetail,
    type: stripMarkup(infoValue(d.info, ['type'])) || existing?.type || '',
    timeOfDay: stripMarkup(infoValue(d.info, ['time of day', 'time'])),
    vadi: stripMarkup(infoValue(d.info, ['vadi', 'vādī'])),
    samvadi: stripMarkup(infoValue(d.info, ['samavadi', 'samvādī'])),
    similar: stripMarkup(infoValue(d.info, ['similar'])),
    thaat: stripMarkup(infoValue(d.info, ['thaat'])),
    intro: d.intro,
    popular: true,
    source: SOURCE(article),
  });
  d.songs.forEach((s) => detailSongs.push({ ...s, ragaId: id, source: SOURCE(article), provenance: 'raga-page' }));
}
summary.push(`detail pages resolved: ${resolved}/${wanted}`);

const ragaList = [...ragas.values()];
const index = makeRagaIndex(ragaList);

// Search must survive transliteration: people type Thodi, Hamsadhvani, Sankarabharanam.
// Store those spellings as aliases so the API's LIKE search finds them.
function spellingVariants(name) {
  const base = String(name);
  const out = new Set();
  const swap = (from, to) => base.split(from).join(to).split(from.toUpperCase()).join(to);
  out.add(base);
  // One rule at a time, in the direction people usually type.
  for (const [a, b] of [['w', 'v'], ['v', 'w'], ['th', 't'], ['dh', 'd'], ['sh', 's'], ['bh', 'b'], ['ph', 'p'], ['ch', 'c']]) {
    out.add(swap(a, b));
  }
  out.add(base.replace(/aa/g, 'a').replace(/AA/g, 'A'));
  out.add(base.replace(/ee/g, 'i').replace(/EE/g, 'I'));
  out.add(base.replace(/oo/g, 'u').replace(/OO/g, 'U'));
  return [...out].filter((v) => v && v !== base);
}
for (const raga of ragaList) {
  const extra = [
    ...(index.aliasMap[raga.id] ?? []),
    ...spellingVariants(raga.name),
  ].map((a) => a.trim()).filter((a) => a.length > 2 && a.toLowerCase() !== raga.name.toLowerCase());
  raga.aliases = [...new Set([...(raga.aliases ?? []), ...extra])].slice(0, 14);
}
const talas = buildTalas();
const songs = await buildSongs(index);
for (const s of detailSongs) {
  const key = `${slug(s.title)}|${slug(s.composer || '')}|${slug(s.film || '')}`;
  if (!songs.some((x) => `${slug(x.title)}|${slug(x.composer || '')}|${slug(x.film || '')}` === key)) {
    songs.push({
      title: s.title, kind: s.kind, composer: s.composer, raga: ragaList.find((r) => r.id === s.ragaId)?.name ?? '',
      ragaId: s.ragaId, tala: '', talaId: null, language: s.language, film: s.film, year: s.year,
      singer: s.singer, source: s.source, provenance: s.provenance,
    });
  }
}

const finalRagas = ragaList.filter((r) => Array.isArray(r.arohana) && r.arohana.length >= 3);

// Any song still pointing at a raga that did not survive must not keep a dangling id.
const validIds = new Set(finalRagas.map((r) => r.id));
const byName = new Map();
for (const r of finalRagas) {
  byName.set(slug(r.name), r.id);
  for (const alias of r.aliases ?? []) byName.set(slug(alias), r.id);
}
for (const song of songs) {
  if (song.ragaId && !validIds.has(song.ragaId)) {
    song.ragaId = byName.get(slug(song.raga)) ?? byName.get(slug(song.ragaId)) ?? null;
  }
}

const withCounts = finalRagas.map((r) => {
  const mine = songs.filter((s) => s.ragaId === r.id);
  return {
    ...r,
    songCount: mine.length,
    filmSongCount: mine.filter((s) => s.kind === 'film').length,
  };
});

await fs.mkdir('data', { recursive: true });
await fs.writeFile('data/ragas.json', JSON.stringify(withCounts, null, 2));
await fs.writeFile('data/talas.json', JSON.stringify(talas, null, 2));
await fs.writeFile('data/songs.json', JSON.stringify(songs, null, 2));
const statsPayload = {
  generatedAt: new Date().toISOString(),
  ragas: withCounts.length,
  melakarta: withCounts.filter((r) => r.category === 'melakarta').length,
  janya: withCounts.filter((r) => r.category === 'janya').length,
  popular: withCounts.filter((r) => r.popular).length,
  talas: talas.length,
  songs: songs.length,
  classicalSongs: songs.filter((s) => s.kind === 'classical').length,
  filmSongs: songs.filter((s) => s.kind === 'film').length,
  linkedSongs: songs.filter((s) => s.ragaId).length,
  sources: [
    'https://en.wikipedia.org/wiki/Melakarta',
    'https://en.wikipedia.org/wiki/List_of_Janya_ragas',
    'https://en.wikipedia.org/wiki/Tala_(music)',
    'https://en.wikipedia.org/wiki/List_of_film_songs_based_on_ragas',
    ...COMPOSER_PAGES.map((p) => SOURCE(p.article)),
  ],
};
await fs.writeFile('data/stats.json', JSON.stringify(statsPayload, null, 2));

const unresolved = songs.filter((s) => !s.ragaId).length;
console.log(summary.join('\n'));
console.log(`ragas: ${withCounts.length} (melakarta ${withCounts.filter((r) => r.category === 'melakarta').length}, janya ${withCounts.filter((r) => r.category === 'janya').length}, popular ${withCounts.filter((r) => r.popular).length})`);
console.log(`talas: ${talas.length}`);
console.log(`songs: ${songs.length} (classical ${songs.filter((s) => s.kind === 'classical').length}, film ${songs.filter((s) => s.kind === 'film').length}) | raga-linked ${songs.length - unresolved} | unlinked ${unresolved}`);
