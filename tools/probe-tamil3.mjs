import { fetchMany } from './wiki.mjs';

const { pages } = await fetchMany(['Papanasam Sivan', 'Koteeswara Iyer']);
const pandWt = pages.get('Papanasam Sivan') ?? '';
const kotWt = pages.get('Koteeswara Iyer') ?? '';

const table = (wt) => {
  const re = /\{\|[\s\S]*?\|\}/g;
  let m;
  while ((m = re.exec(wt))) {
    if (/raga/i.test(m[0]) && /tala/i.test(m[0])) return m[0];
  }
  return '';
};

const p = table(pandWt);
const rows = p.split(/\n\|-/).slice(1);
let tamil = 0, sanskrit = 0, blank = 0, withTala = 0;
for (const r of rows) {
  if (/Tamil/i.test(r)) tamil++;
  else if (/Sanskrit/i.test(r)) sanskrit++;
  else blank++;
  if (/Adi|Rupaka|Chapu|Talam|Eka|Triputa|Ata|Jampa/i.test(r)) withTala++;
}
console.log(`Papanasam rows: ${rows.length} | language: Tamil ${tamil}, Sanskrit ${sanskrit}, blank ${blank} | rows naming a tala: ${withTala}`);
console.log('article mentions Tamil compositions:', /composed.{0,80}Tamil|Tamil.{0,40}composition/i.test(pandWt));
console.log('Koteeswara article says Tamil:', /Tamil/i.test(kotWt.slice(0, 3000)));
const k = table(kotWt).split(/\n\|-/).slice(1);
console.log('Koteeswara rows:', k.length, '| sample:', k.slice(0, 2).map((r) => r.replace(/\n/g, ' | ')).join(' || '));
