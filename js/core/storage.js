// Asks iOS to keep this app's data even when the phone is short of space.
export async function checkStorage({ ask = false } = {}) {
  const s = navigator.storage;
  const out = { supported: typeof s?.persist === 'function', granted: false, usage: null, quota: null };
  try {
    if (out.supported) out.granted = await s.persisted() || (ask && await s.persist());
  } catch { out.supported = false; }
  try { const e = await s?.estimate?.(); if (e) { out.usage = e.usage ?? null; out.quota = e.quota ?? null; } } catch {}
  return out;
}

export const isInstalled = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
