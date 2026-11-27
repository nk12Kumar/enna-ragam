// Boots the packaged (or dev) desktop shell in smoke mode and checks the local API.
// Usage: node tools/desktop-smoke.mjs [path-to-exe]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const exeArg = process.argv[2];
const electronBin = path.resolve('node_modules/electron/dist/electron.exe');
const command = exeArg ?? electronBin;
const args = exeArg ? ['--smoke'] : ['.', '--smoke'];

if (!fs.existsSync(command)) {
  console.error(`Not found: ${command}`);
  process.exit(1);
}

console.log(`smoke: ${command} ${args.join(' ')}`);
const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });

let out = '';
let err = '';
child.stdout.on('data', (d) => { out += d.toString(); });
child.stderr.on('data', (d) => { err += d.toString(); });

const timer = setTimeout(() => {
  console.error('smoke timeout');
  child.kill();
  process.exit(2);
}, 120_000);

child.on('exit', (code) => {
  clearTimeout(timer);
  const jsonStart = out.indexOf('{');
  if (jsonStart >= 0) {
    try {
      const report = JSON.parse(out.slice(jsonStart));
      console.log('smoke ok:', JSON.stringify(report));
      process.exit(code === 0 ? 0 : 1);
    } catch {
      /* fall through */
    }
  }
  console.error(`smoke failed (exit ${code})\nstdout: ${out.slice(0, 800)}\nstderr: ${err.slice(0, 800)}`);
  process.exit(1);
});
