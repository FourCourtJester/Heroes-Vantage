// Turns the game's picture files, DDS and TGA, into PNG.
import { crc32, deflateSync } from 'node:zlib';

/** {width, height, pixels} with pixels as RGBA. Throws, saying why, on a kind it can't read. */
export function readImage(bytes) {
  if (bytes.length > 128 && bytes.toString('latin1', 0, 4) === 'DDS ') return readDds(bytes);
  if (bytes.length > 8 && bytes.readUInt32BE(0) === 0x89504e47) throw new Error('already a PNG');
  return readTga(bytes);
}

const DXGI = { 71: 'DXT1', 72: 'DXT1', 74: 'DXT3', 75: 'DXT3', 77: 'DXT5', 78: 'DXT5', 28: 'RGBA', 29: 'RGBA', 87: 'BGRA', 91: 'BGRA' };
const RGB = 0x40;
const LUMINANCE = 0x20000;
const HAS_ALPHA = 0x1;
const FOURCC = 0x4;

function readDds(b) {
  const height = b.readUInt32LE(12);
  const width = b.readUInt32LE(16);
  const flags = b.readUInt32LE(80);
  let start = 128;
  let kind = b.toString('latin1', 84, 88);
  if (flags & FOURCC) {
    if (kind === 'DX10') {
      const format = b.readUInt32LE(128);
      kind = DXGI[format] ?? `DXGI ${format}`;
      start = 148;
    }
    if (/^DXT[1-5]$/.test(kind)) return { width, height, pixels: blocks(b, start, width, height, Number(kind[3])) };
    if (kind === 'RGBA') return masked(b, start, width, height, 4, [0xff, 0xff00, 0xff0000, 0xff000000]);
    if (kind === 'BGRA') return masked(b, start, width, height, 4, [0xff0000, 0xff00, 0xff, 0xff000000]);
    throw new Error(`DDS of kind ${kind.replace(/[^ -~]/g, '?')}`);
  }
  const size = b.readUInt32LE(88) / 8;
  if (!(flags & (RGB | LUMINANCE)) || ![1, 2, 3, 4].includes(size)) throw new Error('DDS without colours');
  const masks = [92, 96, 100, 104].map((at) => b.readUInt32LE(at));
  if (flags & LUMINANCE) masks[1] = masks[2] = masks[0];
  if (!(flags & HAS_ALPHA)) masks[3] = 0;
  return masked(b, start, width, height, size, masks);
}

/** Pixels whose colours are picked out of each number by a mask. */
function masked(b, start, width, height, size, masks) {
  const pixels = Buffer.alloc(width * height * 4);
  if (b.length < start + width * height * size) throw new Error('cut short');
  const parts = masks.map((mask) => {
    const shift = mask ? 31 - Math.clz32(mask & -mask) : 0;
    return { shift, most: mask >>> shift };
  });
  for (let i = 0, at = start; i < width * height; i++, at += size) {
    const value = b.readUIntLE(at, size);
    parts.forEach(({ shift, most }, c) => {
      pixels[i * 4 + c] = most ? Math.round((((value >>> shift) & most) >>> 0) * 255 / most) : c === 3 ? 255 : 0;
    });
  }
  return { width, height, pixels };
}

/** The DXT kinds: every 4 by 4 pixels share two colours and the steps between them. */
function blocks(b, start, width, height, kind) {
  const pixels = Buffer.alloc(width * height * 4);
  const colours = new Uint8Array(16);
  const alphas = new Uint8Array(8);
  const step = kind === 1 ? 8 : 16;
  if (b.length < start + Math.ceil(width / 4) * Math.ceil(height / 4) * step) throw new Error('cut short');
  let at = start;
  for (let top = 0; top < height; top += 4) {
    for (let left = 0; left < width; left += 4, at += step) {
      const c = at + step - 8;
      const a0 = b.readUInt16LE(c);
      const a1 = b.readUInt16LE(c + 2);
      [a0, a1].forEach((v, n) => {
        colours[n * 4] = Math.round(((v >> 11) * 255) / 31);
        colours[n * 4 + 1] = Math.round((((v >> 5) & 63) * 255) / 63);
        colours[n * 4 + 2] = Math.round(((v & 31) * 255) / 31);
        colours[n * 4 + 3] = 255;
      });
      const three = kind === 1 && a0 <= a1; // two colours, their middle, and nothing at all
      for (let i = 0; i < 3; i++) {
        const [p, q] = [colours[i], colours[4 + i]];
        colours[8 + i] = Math.round(three ? (p + q) / 2 : (2 * p + q) / 3);
        colours[12 + i] = three ? 0 : Math.round((p + 2 * q) / 3);
      }
      colours[11] = 255;
      colours[15] = three ? 0 : 255;
      if (kind > 3) {
        const [p, q] = [b[at], b[at + 1]];
        alphas[0] = p;
        alphas[1] = q;
        const steps = p > q ? 7 : 5;
        for (let i = 1; i < steps; i++) alphas[1 + i] = Math.round(((steps - i) * p + i * q) / steps);
        if (steps === 5) [alphas[6], alphas[7]] = [0, 255];
      }
      const picks = b.readUInt32LE(c + 4);
      const fades = kind > 3 ? b.readUIntLE(at + 2, 6) : 0;
      for (let i = 0; i < 16; i++) {
        const x = left + (i & 3);
        const y = top + (i >> 2);
        if (x >= width || y >= height) continue;
        const from = ((picks >>> (i * 2)) & 3) * 4;
        const to = (y * width + x) * 4;
        for (let n = 0; n < 4; n++) pixels[to + n] = colours[from + n];
        if (kind === 2 || kind === 3) pixels[to + 3] = ((b[at + (i >> 1)] >> ((i & 1) * 4)) & 15) * 17;
        else if (kind > 3) pixels[to + 3] = alphas[Math.floor(fades / 2 ** (i * 3)) & 7];
      }
    }
  }
  return pixels;
}

function readTga(b) {
  const kind = b[2];
  const width = b.readUInt16LE(12);
  const height = b.readUInt16LE(14);
  const size = b[16] / 8;
  if (b[1] || ![2, 3, 10, 11].includes(kind) || ![1, 3, 4].includes(size) || !width || !height) throw new Error('not a picture it knows');
  const pixels = Buffer.alloc(width * height * 4);
  const upright = b[17] & 0x20;
  const solid = size === 4 && !(b[17] & 15); // says it has no transparency, whatever the fourth byte holds
  let at = 18 + b[0];
  let run = 0;
  let same = false;
  for (let i = 0; i < width * height; i++) {
    if (kind > 8 && !run) {
      same = b[at] > 127;
      run = (b[at++] & 127) + 1;
    }
    if (at + size > b.length) throw new Error('cut short');
    const y = Math.floor(i / width);
    const to = ((upright ? y : height - 1 - y) * width + (i % width)) * 4;
    pixels[to] = b[at + (size > 1 ? 2 : 0)];
    pixels[to + 1] = b[at + (size > 1 ? 1 : 0)];
    pixels[to + 2] = b[at];
    pixels[to + 3] = size === 4 && !solid ? b[at + 3] : 255;
    if (kind < 8 || !--run || !same) at += size;
  }
  return { width, height, pixels };
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);

function chunk(name, data) {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(name, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}

export function writePng({ width, height, pixels }) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6], 8);
  // Each row is stored as its difference from the row above, which packs better.
  const row = width * 4;
  const rows = Buffer.alloc((row + 1) * height);
  for (let y = 0; y < height; y++) {
    const to = y * (row + 1);
    rows[to] = 2;
    for (let x = 0; x < row; x++) rows[to + 1 + x] = pixels[y * row + x] - (y ? pixels[(y - 1) * row + x] : 0);
  }
  return Buffer.concat([SIGNATURE, chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
