// Generates PWA icons as PNG without native image libraries (zlib + manual raster).
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT = path.resolve('public/icons');
await fs.mkdir(OUT, { recursive: true });

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

// Icon artwork: warm night ground, concentric "cycle" rings, seven swara dots, one lit.
function render(size, { maskable = false } = {}) {
  const S = 4; // supersampling factor
  const W = size * S;
  const buf = Buffer.alloc(W * W * 4);
  const cx = W / 2, cy = W / 2;
  const bgA = [18, 13, 11];
  const bgB = [44, 26, 18];
  const saffron = [240, 166, 60];
  const ember = [194, 86, 47];
  const cream = [247, 239, 228];
  const padding = maskable ? 0.22 : 0.10;
  const radius = maskable ? W * 0.5 : W * 0.235;

  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - cx) / W, dy = (y - cy) / W;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);

      // background: soft radial warm glow
      let col = mix(bgB, bgA, clamp01(r / 0.72));
      const glow = Math.exp(-((r / 0.42) ** 2)) * 0.35;
      col = [col[0] + 60 * glow, col[1] + 34 * glow, col[2] + 12 * glow];

      // concentric cycle rings
      for (const [ringR, width, alpha] of [[0.30, 0.010, 0.55], [0.375, 0.006, 0.35], [0.235, 0.004, 0.22]]) {
        const d = Math.abs(r - ringR);
        if (d < width) {
          const a = (1 - d / width) * alpha;
          col = mix(col, saffron, a);
        }
      }

      // seven swara dots on the inner ring, the tonic dot filled bright
      const dots = 7;
      for (let i = 0; i < dots; i++) {
        const a0 = -Math.PI / 2 + (i / dots) * Math.PI * 2;
        const px = Math.cos(a0) * 0.30, py = Math.sin(a0) * 0.30;
        const d = Math.hypot(dx - px, dy - py);
        const dotR = i === 0 ? 0.036 : 0.019;
        if (d < dotR) {
          col = mix(col, i === 0 ? cream : saffron, i === 0 ? 1 : 0.9);
        } else if (d < dotR + 0.004 && i === 0) {
          col = mix(col, cream, 0.35);
        }
      }

      // centre ember
      const cd = r / 0.075;
      if (cd < 1) col = mix(col, ember, (1 - cd) * 0.95);

      // rounded-square mask for non-maskable icons
      let alpha = 255;
      if (!maskable) {
        const half = W / 2 - W * padding;
        const qx = Math.abs(x - cx) - (half - radius);
        const qy = Math.abs(y - cy) - (half - radius);
        const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
        if (outside > 0) {
          alpha = outside > 1.5 ? 0 : Math.round(255 * (1 - outside / 1.5));
        }
      }

      const i = (y * W + x) * 4;
      buf[i] = Math.round(Math.max(0, Math.min(255, col[0])));
      buf[i + 1] = Math.round(Math.max(0, Math.min(255, col[1])));
      buf[i + 2] = Math.round(Math.max(0, Math.min(255, col[2])));
      buf[i + 3] = alpha;
    }
  }

  // box downsample to target size
  const out = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++) {
        for (let sx = 0; sx < S; sx++) {
          const i = ((y * S + sy) * W + (x * S + sx)) * 4;
          r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; a += buf[i + 3];
        }
      }
      const n = S * S, i = (y * size + x) * 4;
      out[i] = r / n; out[i + 1] = g / n; out[i + 2] = b / n; out[i + 3] = a / n;
    }
  }
  return encodePng(size, size, out);
}

const targets = [
  ['icon-192.png', 192, {}],
  ['icon-512.png', 512, {}],
  ['icon-maskable-512.png', 512, { maskable: true }],
  ['apple-touch-icon.png', 180, {}],
  ['favicon-32.png', 32, {}],
];
for (const [name, size, opts] of targets) {
  await fs.writeFile(path.join(OUT, name), render(size, opts));
  console.log('wrote', name, size);
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <radialGradient id="g" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="#3a2216"/><stop offset="100%" stop-color="#120d0b"/>
    </radialGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#g)"/>
  <circle cx="32" cy="32" r="19" fill="none" stroke="#f0a63c" stroke-opacity=".55" stroke-width="1.4"/>
  <circle cx="32" cy="32" r="24" fill="none" stroke="#f0a63c" stroke-opacity=".3" stroke-width=".9"/>
  ${Array.from({ length: 7 }, (_, i) => {
    const a = -Math.PI / 2 + (i / 7) * Math.PI * 2;
    const px = 32 + Math.cos(a) * 19, py = 32 + Math.sin(a) * 19;
    return i === 0
      ? `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.8" fill="#f7efe4"/>`
      : `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="1.5" fill="#f0a63c" fill-opacity=".9"/>`;
  }).join('\n  ')}
  <circle cx="32" cy="32" r="4.6" fill="#c2562f"/>
</svg>`;
await fs.writeFile(path.join(OUT, 'favicon.svg'), svg);
console.log('wrote favicon.svg');
