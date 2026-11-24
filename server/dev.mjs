// Dev runner: API on 5181, Vite on 5180 with /api proxied to the API.
import { spawn } from 'node:child_process';
import process from 'node:process';

const api = spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit', env: process.env });
const web = spawn(process.execPath, ['node_modules/vite/bin/vite.js'], { stdio: 'inherit', env: process.env, shell: false });

const stop = () => { api.kill(); web.kill(); process.exit(0); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
api.on('exit', (code) => { if (code) stop(); });
web.on('exit', (code) => { if (code) stop(); });
