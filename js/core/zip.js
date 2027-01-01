import { UserError } from './util.js';

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
export function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

const MAX_ENTRY = 300 * 1024 ** 2;
const bad = () => new UserError('This file is damaged or incomplete, so nothing was changed.');

// Adds files one at a time so photos never all sit in memory together.
export class ZipWriter {
  parts = []; central = []; offset = 0; count = 0;
  add(name, bytes) {
    const n = new TextEncoder().encode(name), crc = crc32(bytes);
    const fields = v => { // shared by both headers, from "version needed" on
      v.setUint16(0, 20, true); v.setUint16(2, 0x0800, true); v.setUint16(4, 0, true);
      v.setUint16(6, 0, true); v.setUint16(8, 0x0021, true);
      v.setUint32(10, crc, true); v.setUint32(14, bytes.length, true); v.setUint32(18, bytes.length, true);
      v.setUint16(22, n.length, true);
    };
    const local = new Uint8Array(30), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); fields(new DataView(local.buffer, 4));
    const cen = new Uint8Array(46), cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); fields(new DataView(cen.buffer, 6));
    cv.setUint32(42, this.offset, true);
    this.parts.push(new Blob([local, n, bytes]));
    this.central.push(cen, n);
    this.offset += 30 + n.length + bytes.length;
    this.count++;
  }
  finish() {
    const size = this.central.reduce((a, b) => a + b.length, 0);
    const end = new Uint8Array(22), v = new DataView(end.buffer);
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, this.count, true); v.setUint16(10, this.count, true);
    v.setUint32(12, size, true); v.setUint32(16, this.offset, true);
    return new Blob([...this.parts, ...this.central, end], { type: 'application/zip' });
  }
}

// Returns Map(name -> { size, read() }). Each read checks the file's checksum.
export async function readZip(blob) {
  const bytesAt = async (a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer());
  const tailAt = Math.max(0, blob.size - 65557);
  const tail = await bytesAt(tailAt, blob.size);
  const tv = new DataView(tail.buffer);
  let e = tail.length - 22;
  while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw bad();
  const count = tv.getUint16(e + 10, true), size = tv.getUint32(e + 12, true), start = tv.getUint32(e + 16, true);
  if (start + size > tailAt + e) throw bad();
  const cen = await bytesAt(start, start + size), cv = new DataView(cen.buffer);
  const files = new Map();
  for (let i = 0, p = 0; i < count; i++) {
    if (p + 46 > cen.length || cv.getUint32(p, true) !== 0x02014b50) throw bad();
    const method = cv.getUint16(p + 10, true), crc = cv.getUint32(p + 16, true);
    const packed = cv.getUint32(p + 20, true), full = cv.getUint32(p + 24, true);
    const nl = cv.getUint16(p + 28, true), xl = cv.getUint16(p + 30, true), cl = cv.getUint16(p + 32, true);
    const at = cv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(cen.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (name.endsWith('/')) continue;
    if (files.has(name)) throw bad();
    files.set(name, {
      size: full,
      async read() {
        if (full > MAX_ENTRY || (method !== 0 && method !== 8)) throw bad();
        const head = await bytesAt(at, at + 30);
        if (head.length < 30) throw bad();
        const hv = new DataView(head.buffer);
        if (hv.getUint32(0, true) !== 0x04034b50) throw bad();
        const from = at + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
        let out;
        if (method === 0) out = await bytesAt(from, from + packed);
        else try { out = await inflate(blob.slice(from, from + packed), full); } catch { throw bad(); }
        if (out.length !== full || crc32(out) !== crc) throw bad();
        return out;
      },
    });
  }
  return files;
}

// Files re-zipped by iPhone or Mac are compressed. Stops if it grows past its stated size.
async function inflate(blob, full) {
  const reader = blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const out = new Uint8Array(full);
  for (let n = 0; ;) {
    const { done, value } = await reader.read();
    if (done) { if (n !== full) throw bad(); return out; }
    if (n + value.length > full) { reader.cancel(); throw bad(); }
    out.set(value, n); n += value.length;
  }
}
