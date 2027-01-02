export const FIELDS = [
  ['did', 'What I did'], ['knocked', 'What knocked me off'], ['win', 'Win of the day'], ['tomorrow', 'Plan for tomorrow'],
];
export const QUESTIONS = ['What am I grateful for today?', 'What did I learn about myself?', 'What would I do differently?'];

const words = e => [...FIELDS.map(([k]) => e[k]), ...(e.reflections ?? []).map(r => r.a)];
export const hasContent = e => !!e && (words(e).some(w => w?.trim()) || !!e.mood || !!e.energy);

// Keeps each answer with the question it answered, so changing a question later
// doesn't change what an old entry says.
export function reflectionsFor(entry, questions) {
  const old = entry?.reflections;
  return old?.some(r => r.a?.trim()) ? old : questions.map(q => ({ q, a: '' }));
}

const plain = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// Every word must appear somewhere in the day's entry or its notes. Newest first.
export function search(entries, notes, query) {
  const want = plain(query).split(/\s+/).filter(Boolean);
  if (!want.length) return [];
  const days = new Map();
  const add = (date, text) => { if (text?.trim()) days.set(date, [...(days.get(date) ?? []), text.trim()]); };
  for (const e of entries) for (const w of words(e)) add(e.date, w);
  for (const n of notes) add(n.date, n.text);
  return [...days].filter(([, t]) => { const all = plain(t.join('\n')); return want.every(w => all.includes(w)); })
    .map(([date, t]) => ({ date, text: snippet(t, want) })).sort((a, b) => b.date.localeCompare(a.date));
}
function snippet(texts, want) {
  const text = texts.find(t => plain(t).includes(want[0])) ?? texts[0], hit = plain(text).indexOf(want[0]);
  const at = hit > 30 ? text.indexOf(' ', hit - 30) + 1 : 0; // start on a whole word
  return `${at ? '…' : ''}${text.slice(at, at + 110)}${text.length > at + 110 ? '…' : ''}`;
}
export const preview = e => words(e).find(w => w?.trim())?.trim().slice(0, 110) ?? '';

// Each line of "plan for tomorrow" as a task, this many at a time. The id comes from the
// line, so doing it twice never adds one twice.
export const AT_ONCE = 20;
export function planLines(text) {
  return [...new Set((text ?? '').split('\n').map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean))].map(l => l.slice(0, 200));
}
