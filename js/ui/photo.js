import { html, useState, useEffect } from './kit.js';
import { db } from '../core/db.js';

// A saved photo by its id. The picture is let go of when it leaves the screen.
export function Photo({ id, alt }) {
  const [url, set] = useState(null);
  useEffect(() => {
    let live = true, made = null;
    db.get('photos', id).then(p => { if (!live) return; if (p) made = URL.createObjectURL(new Blob([p.bytes], { type: p.type })); set(made ?? 'gone'); }).catch(e => { console.error(e); if (live) set('gone'); });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [id]);
  return url === 'gone' ? html`<span class="photo none">Photo missing</span>` : url ? html`<img class="photo" src=${url} alt=${alt} />` : html`<span class="photo none"></span>`;
}
