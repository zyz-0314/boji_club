// Generates Boji Club PWA icons (departure-board mark) with zero dependencies.
// Run: node scripts/generate-pwa-icons.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const GLYPHS = {
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
};

const BOARD = [0x14, 0x16, 0x1a];
const INK = [0xf2, 0xf1, 0xec];
const MUTED = [0x9b, 0xa0, 0xa8];
const ORANGE = [0xe4, 0x57, 0x2e];

function fill(buf, size, color) {
  for (let i = 0; i < size * size; i += 1) {
    buf[i * 4] = color[0];
    buf[i * 4 + 1] = color[1];
    buf[i * 4 + 2] = color[2];
    buf[i * 4 + 3] = 255;
  }
}

function rect(buf, size, x, y, w, h, color) {
  for (let py = y; py < y + h; py += 1) {
    if (py < 0 || py >= size) continue;
    for (let px = x; px < x + w; px += 1) {
      if (px < 0 || px >= size) continue;
      const i = (py * size + px) * 4;
      buf[i] = color[0];
      buf[i + 1] = color[1];
      buf[i + 2] = color[2];
      buf[i + 3] = 255;
    }
  }
}

function text(buf, size, value, cell, x0, y0, color) {
  let x = x0;
  for (const ch of value) {
    const glyph = GLYPHS[ch];
    if (!glyph) throw new Error(`Missing glyph: ${ch}`);
    for (let row = 0; row < 7; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        if (glyph[row][col] === '1') {
          rect(buf, size, x + col * cell, y0 + row * cell, cell, cell, color);
        }
      }
    }
    x += 6 * cell;
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  fill(buf, size, BOARD);
  const c1 = Math.max(1, Math.round((size * 14) / 512));
  const c2 = Math.max(1, Math.round(c1 / 2));
  const rule = Math.max(1, Math.round(c1 * 0.7));
  const gap = Math.max(1, Math.round(c1 * 1.4));
  const w1 = (6 * 4 - 1) * c1;
  const w2 = (6 * 4 - 1) * c2;
  const totalH = 7 * c1 + gap + rule + gap + 7 * c2;
  const y0 = Math.round((size - totalH) / 2);
  const x1 = Math.round((size - w1) / 2);
  text(buf, size, 'BOJI', c1, x1, y0, INK);
  rect(buf, size, x1, y0 + 7 * c1 + gap, w1, rule, ORANGE);
  text(buf, size, 'CLUB', c2, Math.round((size - w2) / 2), y0 + 7 * c1 + gap + rule + gap, MUTED);
  return encodePng(size, buf);
}

writeFileSync(path.join(outDir, 'icon-192.png'), renderIcon(192));
writeFileSync(path.join(outDir, 'icon-512.png'), renderIcon(512));
writeFileSync(path.join(outDir, 'apple-touch-icon.png'), renderIcon(180));

// favicon: single block "B" on the board
function renderFaviconSvg() {
  const cell = 6;
  const glyph = GLYPHS.B;
  const x0 = Math.round((64 - 5 * cell) / 2);
  const y0 = 8;
  const rects = [];
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      if (glyph[row][col] === '1') {
        rects.push(`<rect x="${x0 + col * cell}" y="${y0 + row * cell}" width="${cell}" height="${cell}"/>`);
      }
    }
  }
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">',
    '<rect width="64" height="64" rx="12" fill="#14161A"/>',
    `<g fill="#F2F1EC">${rects.join('')}</g>`,
    `<rect x="${x0}" y="54" width="${5 * cell}" height="4" fill="#E4572E"/>`,
    '</svg>',
    '',
  ].join('\n');
}

writeFileSync(path.join(root, 'public', 'favicon.svg'), renderFaviconSvg());
console.log('PWA icons written to public/icons and public/favicon.svg');
