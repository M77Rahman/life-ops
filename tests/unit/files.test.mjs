import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync, crc32 as nodeCrc } from 'node:zlib';
import { ZipWriter, readZip, crc32 } from '../../js/core/zip.js';
import { protect, unprotect, isProtected } from '../../js/core/vault.js';
import { migrateData, storesAt } from '../../js/core/migrate.js';
import { MIGRATIONS, SECTIONS, DEVICE_STORE } from '../../js/core/schema.js';

const bytes = (n, k = 7) => Uint8Array.from({ length: n }, (_, i) => (i * k + (i >> 8)) & 255);
const eq = (a, b) => assert.ok(Buffer.from(a).equals(Buffer.from(b)));

test('zip: round trip, and checksums agree with Node', async () => {
  const z = new ZipWriter(), big = bytes(300000);
  z.add('data.json', new TextEncoder().encode('{"é":"✓"}')); z.add('photos/a.jpg', big); z.add('empty', new Uint8Array());
  const files = await readZip(z.finish());
  assert.deepEqual([...files.keys()], ['data.json', 'photos/a.jpg', 'empty']);
  eq(await files.get('photos/a.jpg').read(), big);
  assert.equal(new TextDecoder().decode(await files.get('data.json').read()), '{"é":"✓"}');
  assert.equal(crc32(big), nodeCrc(big));
});

test('zip: reads files that were re-compressed elsewhere, and refuses one that lies about its size', async () => {
  const body = bytes(50000, 1), packed = deflateRawSync(body);
  const make = claimed => {
    const name = Buffer.from('data.json');
    const common = Buffer.alloc(26); common.writeUInt16LE(20, 0); common.writeUInt16LE(8, 4);
    common.writeUInt32LE(nodeCrc(body), 10); common.writeUInt32LE(packed.length, 14); common.writeUInt32LE(claimed, 18); common.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from([0x50, 0x4B, 3, 4]), common, name, packed]);
    const tail = Buffer.alloc(14);
    const cen = Buffer.concat([Buffer.from([0x50, 0x4B, 1, 2, 20, 0]), common, tail, name]);
    const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(cen.length, 12); end.writeUInt32LE(local.length, 16);
    return new Blob([local, cen, end]);
  };
  eq(await (await readZip(make(body.length))).get('data.json').read(), body);
  await assert.rejects((await readZip(make(100))).get('data.json').read(), /damaged/);
});

test('zip: damaged, cut-off and wrong files are refused', async () => {
  const z = new ZipWriter(); z.add('data.json', bytes(5000));
  const good = new Uint8Array(await z.finish().arrayBuffer());
  const flipped = good.slice(); flipped[1000] ^= 1;
  await assert.rejects((await readZip(new Blob([flipped]))).get('data.json').read(), /damaged/);
  await assert.rejects(readZip(new Blob([good.slice(0, 4000)])), /damaged/);
  await assert.rejects(readZip(new Blob(['hello'])), /damaged/);
  await assert.rejects(readZip(new Blob([])), /damaged/);
});

test('password: round trip over several pieces, wrong password, tampering and cutting off', async () => {
  const body = bytes(2.5 * 1024 ** 2), R = 1000;
  const sealed = await protect(new Blob([body]), 'fake password 1', R);
  assert.ok(await isProtected(sealed));
  eq(new Uint8Array(await (await unprotect(sealed, 'fake password 1')).arrayBuffer()), body);
  await assert.rejects(unprotect(sealed, 'fake password 2'), e => e.code === 'password');
  const raw = new Uint8Array(await sealed.arrayBuffer());
  for (const i of [36 + 5, 36 + 1024 ** 2 + 50, raw.length - 1, 30]) {
    const t = raw.slice(); t[i] ^= 1;
    await assert.rejects(unprotect(new Blob([t]), 'fake password 1'), undefined, `byte ${i}`);
  }
  await assert.rejects(unprotect(new Blob([raw.slice(0, 36 + 2 * (1024 ** 2 + 16))]), 'fake password 1')); // last piece removed
  eq(new Uint8Array(await (await unprotect(await protect(new Blob([]), 'x', R), 'x')).arrayBuffer()), new Uint8Array());
});

const M = [
  { to: 1, create: { meta: [], photos: [], a: ['date'], old: [] } },
  { to: 2, create: { b: [] }, touches: ['a'], up: d => ({ a: d.a.map(r => ({ ...r, n: r.n * 100 })) }) },
  { to: 3, touches: ['old', 'b'], up: d => ({ b: d.old.map(r => ({ id: r.id, moved: true })), old: [] }), remove: ['old'] },
];
test('migrations: old data steps through every version, and the input is left alone', () => {
  const start = { a: [{ id: '1', n: 2 }], old: [{ id: 'x' }] }, copy = structuredClone(start);
  assert.deepEqual(migrateData(start, 1, M), { a: [{ id: '1', n: 200 }], b: [{ id: 'x', moved: true }] });
  assert.deepEqual(start, copy);
  assert.deepEqual(migrateData({ a: [{ id: '1', n: 200 }], b: [] }, 3, M), { a: [{ id: '1', n: 200 }], b: [] });
  assert.throws(() => migrateData({}, 4, M), /newer version/);
  assert.deepEqual(Object.keys(storesAt(3, M)).sort(), ['a', 'b', 'meta', 'photos']);
});
test('migrations: a step that loses ids or repeats them is stopped', () => {
  const bad = up => () => migrateData({ a: [{ id: '1' }] }, 1, [M[0], { to: 2, touches: ['a'], up }]);
  assert.throws(bad(() => ({})), /list/);
  assert.throws(bad(() => ({ a: [{}] })), /id/);
  assert.throws(bad(() => ({ a: [{ id: '1' }, { id: '1' }] })), /id/);
});
test('schema: versions count up by one and every store belongs to a section', () => {
  MIGRATIONS.forEach((m, i) => assert.equal(m.to, i + 1));
  const stores = Object.keys(storesAt(MIGRATIONS.at(-1).to, MIGRATIONS)).filter(s => s !== DEVICE_STORE).sort();
  assert.deepEqual(Object.values(SECTIONS).flat().sort(), stores);
});
