import { db, req } from './db.js';
import { PHOTO_STORE } from './schema.js';
import { sha256, UserError } from './util.js';

// A photo's id is the fingerprint of its contents, so the same picture is stored
// once and a damaged one can be spotted. Bytes, not Blobs: safest in iOS storage.
export async function savePhoto(blob, database = db) {
  const bytes = await blob.arrayBuffer();
  const id = await sha256(bytes);
  if (!await database.get('photos', id)) await database.put('photos', { id, type: blob.type || 'image/jpeg', bytes });
  return id;
}

// Removes photos' bytes, except any that a record, or a form still open, shows. Returns how many went.
export async function dropPhotos(ids, database = db) {
  if (!ids.length) return 0;
  const idb = await database.ready(), names = [...idb.objectStoreNames].filter(s => s !== PHOTO_STORE);
  return database.tx([...names, PHOTO_STORE], 'readwrite', async t => {
    let left = [...new Set(ids)];
    for (const s of names) { if (!left.length) break; const all = JSON.stringify(await req(t.objectStore(s).getAll())); left = left.filter(id => !all.includes(id)); }
    for (const id of left) await req(t.objectStore(PHOTO_STORE).delete(id));
    return left.length;
  });
}
export const dropPhoto = async (id, database = db) => await dropPhotos([id], database) > 0;

// A photo from the phone, made smaller (the long side at most `max`). Drawing it again also
// drops anything hidden in the file, such as where it was taken.
export async function shrink(file, max = 1600) {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; }).catch(() => { throw new UserError('I can’t read that as a photo. Choose another one.'); });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85)); c.width = c.height = 0;
    if (!blob) throw new UserError('The phone couldn’t prepare that photo. Close other apps and try again.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
// A full one and a small one for lists, so a long page of memories doesn't fill the phone's memory.
export async function saveSizes(file, database = db) {
  const full = await shrink(file), id = await savePhoto(full, database);
  return { id, small: await savePhoto(await shrink(full, 480), database) };
}
