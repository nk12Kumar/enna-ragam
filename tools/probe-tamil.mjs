import { fetchMany } from './wiki.mjs';

const titles = [
  'Periyasamy Thooran', 'Kavi Kunjara Bharati', 'Madurakavi Bharathi', 'Gopalakrishna Bharati',
  'Nilakanta Sivan', 'Vedanayagam Pillai', 'Mayuram Viswanatha Sastri', 'Tamil Moovar',
  'Koteeswara Iyer', 'Annamalai Reddiar', 'T. Lakshmanan Pillai', 'Madurai Somasundaram',
  'Papanasam Sivan', 'Muthuthandavar', 'Arunachala Kavi', 'Rama Natakam', 'Pallavi Doraiswamy Iyer',
];
const { pages } = await fetchMany(titles);
for (const [title, wt] of pages) {
  const tables = (wt.match(/^\{\|/gm) || []).length;
  const hits = [];
  const re = /\{\|[\s\S]*?\|\}/g;
  let m;
  while ((m = re.exec(wt))) {
    const t = m[0];
    if (/raga|rāga|ragam/i.test(t) && /tala|tāḷa|talam|taalam/i.test(t)) {
      const header = (t.split('\n').find((l) => l.trim().startsWith('!')) ?? '').slice(0, 90);
      hits.push(`rows=${(t.match(/^\|-/gm) || []).length} ${header}`);
    }
  }
  console.log(`${title.padEnd(26)} tables:${String(tables).padStart(2)}  raga+tala:${hits.length}`);
  for (const h of hits) console.log('    ', h.replace(/\|/g, ' '));
}
