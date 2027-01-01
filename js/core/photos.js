import { db, req } from './db.js';
import { DEVICE_STORE, PHOTO_STORE } from './schema.js';
import { sha256, UserError } from './util.js';

// A photo's id is the fingerprint of its contents, so the same picture is stored
// once and a damaged one can be spotted. Bytes, not Blobs: safest in iOS storage.
export async function savePhoto(blob, database = db) {
  const bytes = await blob.arrayBuffer();
  const id = await sha256(bytes);
  if (!await database.get('photos', id)) await database.put('photos', { id, type: blob.type || 'image/jpeg', bytes });
  return id;
}

// Removes a photo's bytes, unless any record anywhere still shows it.
export async function dropPhoto(id, database = db) {
  const idb = await database.ready(), names = [...idb.objectStoreNames].filter(s => s !== DEVICE_STORE && s !== PHOTO_STORE);
  return database.tx([...names, PHOTO_STORE], 'readwrite', async t => {
    for (const s of names) if (JSON.stringify(await req(t.objectStore(s).getAll())).includes(id)) return false;
    await req(t.objectStore(PHOTO_STORE).delete(id)); return true;
  });
}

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
