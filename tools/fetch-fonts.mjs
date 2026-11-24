// Downloads open-licence (SIL OFL) web fonts from Google Fonts and rewrites the CSS
// so the app ships self-hosted fonts (works offline, no third-party requests at runtime).
import fs from 'node:fs/promises';
import path from 'node:path';

const OUT = path.resolve('public/fonts');
await fs.mkdir(OUT, { recursive: true });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const families = [
  // [css2 query, label]
  ['Fraunces:opsz,wght@9..144,300..700', 'Fraunces'],
  ['Inter:wght@300..700', 'Inter'],
  ['Noto+Sans+Tamil:wght@400..700', 'Noto Sans Tamil'],
];

const allCss = [];
for (const [query] of families) {
  const url = `https://fonts.googleapis.com/css2?family=${query}&display=swap`;
  const css = await (await fetch(url, { headers: { 'User-Agent': UA } })).text();
  // keep only latin / latin-ext / tamil subsets to limit weight
  const blocks = css.split('/*').slice(1);
  const wanted = [];
  for (const block of blocks) {
    const subset = block.split('*/')[0].trim();
    if (!['latin', 'latin-ext', 'tamil'].includes(subset)) continue;
    wanted.push('/*' + block);
  }
  let out = wanted.join('');
  const urls = [...new Set([...out.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))];
  for (const u of urls) {
    const name = u.split('/').pop().split('?')[0].replace(/\.woff2$/, '') + '.woff2';
    const buf = Buffer.from(await (await fetch(u, { headers: { 'User-Agent': UA } })).arrayBuffer());
    await fs.writeFile(path.join(OUT, name), buf);
    out = out.split(u).join(`/fonts/${name}`);
  }
  allCss.push(out);
  console.log('downloaded', query.split(':')[0], urls.length, 'files');
}

await fs.writeFile(path.resolve('public/fonts/fonts.css'), allCss.join('\n'));
const files = await fs.readdir(OUT);
const size = (await Promise.all(files.map(async (f) => (await fs.stat(path.join(OUT, f))).size))).reduce((a, b) => a + b, 0);
console.log(`${files.length} font files, ${(size / 1024).toFixed(0)} KB total`);
