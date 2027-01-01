import { UserError } from './util.js';

// Password-protected backup: "LIFEOPS1" + salt(16) + iv prefix(8) + rounds(4),
// then AES-256-GCM pieces. Each piece is bound to its position and to whether it
// is the last, so pieces can't be dropped, swapped or cut off without it showing.
const MAGIC = new TextEncoder().encode('LIFEOPS1');
const HEAD = 36, PIECE = 1024 ** 2, TAG = 16;
export const ROUNDS = 600_000;

async function keyFrom(password, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
function params(head, i, last) {
  const iv = new Uint8Array(12); iv.set(head.subarray(24, 32)); new DataView(iv.buffer).setUint32(8, i);
  const aad = new Uint8Array(HEAD + 5); aad.set(head); new DataView(aad.buffer).setUint32(HEAD, i); aad[HEAD + 4] = last ? 1 : 0;
  return { name: 'AES-GCM', iv, additionalData: aad };
}

export async function isProtected(blob) {
  const h = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  return h.length === 8 && h.every((b, i) => b === MAGIC[i]);
}

export async function protect(blob, password, rounds = ROUNDS) {
  const head = new Uint8Array(HEAD);
  head.set(MAGIC); crypto.getRandomValues(head.subarray(8, 32)); new DataView(head.buffer).setUint32(32, rounds);
  const key = await keyFrom(password, head.subarray(8, 24), rounds);
  const n = Math.max(1, Math.ceil(blob.size / PIECE)), out = [head];
  for (let i = 0; i < n; i++) {
    const piece = await blob.slice(i * PIECE, (i + 1) * PIECE).arrayBuffer();
    out.push(new Blob([await crypto.subtle.encrypt(params(head, i, i === n - 1), key, piece)]));
  }
  return new Blob(out, { type: 'application/octet-stream' });
}

export async function unprotect(blob, password) {
  const head = new Uint8Array(await blob.slice(0, HEAD).arrayBuffer());
  const rounds = head.length === HEAD ? new DataView(head.buffer).getUint32(32) : 0;
  if (rounds < 1 || rounds > 10_000_000) throw new UserError('This file is damaged or incomplete, so nothing was changed.');
  const key = await keyFrom(password, head.subarray(8, 24), rounds);
  const step = PIECE + TAG, n = Math.max(1, Math.ceil((blob.size - HEAD) / step)), out = [];
  for (let i = 0; i < n; i++) {
    const piece = await blob.slice(HEAD + i * step, HEAD + (i + 1) * step).arrayBuffer();
    try { out.push(new Blob([await crypto.subtle.decrypt(params(head, i, i === n - 1), key, piece)])); }
    catch {
      throw i === 0
        ? new UserError('That password didn’t open the file. Check it and try again. If you’re sure it’s right, the file may be damaged.', { code: 'password' })
        : new UserError('This file is damaged or incomplete, so nothing was changed.');
    }
  }
  return new Blob(out, { type: 'application/zip' });
}
