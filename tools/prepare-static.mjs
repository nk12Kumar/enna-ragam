// Prepares the static edition: bundles the library JSON so GitHub Pages (or any
// dumb file host) can serve search, ragas, talas and the library without a server.
import fs from 'node:fs/promises';
import path from 'node:path';

const src = path.resolve('data');
const dest = path.resolve('public/data');
await fs.mkdir(dest, { recursive: true });

const files = ['ragas.json', 'talas.json', 'songs.json', 'stats.json'];
let bytes = 0;
for (const file of files) {
  const buf = await fs.readFile(path.join(src, file));
  await fs.writeFile(path.join(dest, file), buf);
  bytes += buf.length;
  console.log(`copied ${file} (${(buf.length / 1024).toFixed(0)} KB)`);
}
console.log(`static data ready: ${(bytes / 1024).toFixed(0)} KB in public/data`);
