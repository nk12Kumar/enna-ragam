// Swara + tala music theory primitives shared by the data build and the app.
// Notation follows Carnatic convention: S R G M P D N with variant numbers.

export const SWARA_SEMITONES = {
  S: 0,
  R1: 1, R2: 2, R3: 3,
  G1: 2, G2: 3, G3: 4,
  M1: 5, M2: 6,
  P: 7,
  D1: 8, D2: 9, D3: 10,
  N1: 9, N2: 10, N3: 11,
};

export const SEMITONE_NAMES = ['S', 'R1', 'R2', 'G2', 'G3', 'M1', 'M2', 'P', 'D1', 'D2', 'N2', 'N3'];

const SUBSCRIPT = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9' };

export function normalizeSwaras(text) {
  if (!text) return '';
  return String(text)
    .normalize('NFC')
    .replace(/[₀-₉]/g, (c) => SUBSCRIPT[c] ?? c)
    .replace(/[′'’ʼ`´]/g, '')            // octave marks
    .replace(/[̲̅]/g, '')                  // combining underlines
    .replace(/\u0323/g, '')
    .replace(/[|,;/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// "S R2 G3 M1 P D2 N3 S" -> [{token:'S',semitones:0,octave:0}, ...]
export function parseScale(text) {
  const clean = normalizeSwaras(text)
    .replace(/\bSa\b/gi, 'S').replace(/\bRi\b/gi, 'R').replace(/\bGa\b/gi, 'G')
    .replace(/\bMa\b/gi, 'M').replace(/\bPa\b/gi, 'P').replace(/\bDa\b/gi, 'D').replace(/\bNi\b/gi, 'N');
  const tokens = clean.replace(/[′’']/g, '').split(' ').filter(Boolean);
  const out = [];
  let octave = 0;
  let lastPitch = -1;
  for (const raw of tokens) {
    // Only exact swara tokens count — "abbr=no" or a stray word must never become a note.
    const t = raw.normalize('NFC').trim();
    if (!/^[SRGMPDN][1-3]?$/i.test(t)) continue;
    let letter = t[0];
    const lower = letter === letter.toLowerCase();
    letter = letter.toUpperCase();
    let variant = t.slice(1);
    if (!variant) {
      // Bare letters follow the sargam convention: uppercase shuddha, lowercase komal.
      const shuddha = { R: '2', G: '3', D: '2', N: '3', M: '1', S: '', P: '' };
      variant = shuddha[letter] ?? '';
    }
    // Hindustani lowercase = komal (flattened) note
    if (lower) {
      const komal = { R: 'R1', G: 'G1', D: 'D1', N: 'N1', M: 'M1', S: 'S', P: 'P' };
      const komalKey = komal[letter];
      variant = komalKey ? komalKey.slice(1) : variant;
    }
    const key = variant ? `${letter}${variant}` : letter;
    if (!(key in SWARA_SEMITONES)) continue;
    let semis = SWARA_SEMITONES[key];
    if (letter === 'S' && out.length && (lastPitch >= 7 || semis + 12 <= lastPitch)) {
      octave += 1;
      semis += 12;
    } else if (letter === 'S' && out.length && semis < lastPitch) {
      // repeated lower Sa in a descent
    }
    lastPitch = semis;
    out.push({ token: key, semitones: semis, octave });
  }
  return out;
}

export function scaleSemitones(scale) {
  return [...new Set(scale.map((n) => n.semitones % 12))].sort((a, b) => a - b);
}

export function talaAngaCount(kind, jati) {
  // anga lengths in aksharas
  const laghu = jati;
  const drutam = 2;
  const anudrutam = 1;
  switch (kind) {
    case 'Dhruva': return [laghu, drutam, laghu, laghu];
    case 'Matya': return [laghu, drutam, laghu];
    case 'Rupaka': return [drutam, laghu];
    case 'Jampa': return [laghu, anudrutam, drutam];
    case 'Triputa': return [laghu, drutam, drutam];
    case 'Ata': return [laghu, laghu, drutam];
    case 'Eka': return [laghu];
    default: return [laghu];
  }
}

export const JATIS = { Tisra: 3, Chatusra: 4, Khanda: 5, Misra: 7, Sankeerna: 9 };
export const SAPTA_TALA = ['Dhruva', 'Matya', 'Rupaka', 'Jampa', 'Triputa', 'Ata', 'Eka'];

export function buildTalaTable() {
  const rows = [];
  for (const kind of SAPTA_TALA) {
    for (const [jati, n] of Object.entries(JATIS)) {
      const angas = talaAngaCount(kind, n);
      rows.push({
        id: `${jati.toLowerCase()}-${kind.toLowerCase()}`,
        name: `${jati} ${kind}`,
        shortName: `${jati[0]}. ${kind}`,
        tala: kind,
        jati,
        laghuAksharas: n,
        angas,
        beats: angas.reduce((a, b) => a + b, 0),
      });
    }
  }
  return rows;
}
