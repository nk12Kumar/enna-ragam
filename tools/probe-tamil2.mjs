import { fetchMany } from './wiki.mjs';

const { pages } = await fetchMany(['Papanasam Sivan', 'Koteeswara Iyer', 'Gopalakrishna Bharati']);
for (const [title, wt] of pages) {
  const re = /\{\|[\s\S]*?\|\}/g;
  let m, n = 0;
  while ((m = re.exec(wt))) {
    const t = m[0];
    if (!/raga|rāga|ragam/i.test(t)) continue;
    if (!/tala|tāḷa|talam/i.test(t)) continue;
    n++;
    const rows = t.split(/\n\|-/).slice(1, 5);
    console.log(`\n=== ${title} table ${n}`);
    for (const r of rows) console.log('  ', r.replace(/\n/g, ' | ').slice(0, 220));
  }
}
