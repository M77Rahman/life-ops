import { db } from './db.js';
import { sha256 } from './util.js';

// A photo's id is the fingerprint of its contents, so the same picture is stored
// once and a damaged one can be spotted. Bytes, not Blobs: safest in iOS storage.
export async function savePhoto(blob, database = db) {
  const bytes = await blob.arrayBuffer();
  const id = await sha256(bytes);
  if (!await database.get('photos', id)) await database.put('photos', { id, type: blob.type || 'image/jpeg', bytes });
  return id;
}
