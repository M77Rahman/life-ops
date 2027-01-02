import { html, useState, useEffect, useRef } from './kit.js';
import { daysBetween, formatDay } from '../core/dates.js';

// One line over time, on one scale that fits the numbers. `points` are [{ date, value, dot? }] in
// date order: `value` is the line and `dot` an optional single reading behind it. Slide a finger
// along it to read a day. Everything it shows is in a list on the same page too. A fixed scale is
// `range` [low, high] with its own `ticks`, `when` is how to write each date, and `axis` each number.
// `span` [first, last] fixes the dates along the bottom, and points more than `gap` days apart aren't
// joined, so time with no data shows as a gap. `say` writes the line above the chart.
const nice = span => { const p = 10 ** Math.floor(Math.log10(span)), m = span / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };
const DAY = { weekday: 'short', day: 'numeric', month: 'short' }, SHORT = { day: 'numeric', month: 'short' };
export function LineChart({ points, label, line, dots, format, least = 1, range, ticks, when, span, gap = Infinity, say, axis = v => Math.round(v * 100) / 100 }) {
  const ref = useRef(), [w, setW] = useState(340), [pick, setPick] = useState(null);
  useEffect(() => { const r = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width))); r.observe(ref.current); return () => r.disconnect(); }, []);
  useEffect(() => setPick(null), [points.length, points[0]?.date]);
  const all = points.flatMap(p => dots ? [p.value, p.dot] : [p.value]), low = Math.min(...all), high = Math.max(...all), step = nice(Math.max(high - low, least) / 3), from = range?.[0] ?? Math.floor(low / step) * step, to = range?.[1] ?? Math.max(Math.ceil(high / step) * step, from + step);
  const H = 190, top = 10, bottom = 26, left = 44, right = 12, first = span?.[0] ?? points[0].date, last = span?.[1] ?? points.at(-1).date, days = Math.max(1, daysBetween(first, last)), one = points.length === 1 && !span;
  const x = p => one ? (left + w - right) / 2 : left + daysBetween(first, p.date) / days * (w - left - right), y = v => top + (to - v) / (to - from) * (H - top - bottom);
  const at = pick === null || pick >= points.length ? points.length - 1 : pick, p = points[at], short = d => formatDay(d, when ?? SHORT), marks = points.length <= 16;
  const lines = points.reduce((l, q, i) => { if (i && daysBetween(points[i - 1].date, q.date) <= gap) l.at(-1).push(q); else l.push([q]); return l; }, []);
  const find = e => { const px = e.clientX - ref.current.getBoundingClientRect().left; let b = 0; points.forEach((q, i) => { if (Math.abs(x(q) - px) < Math.abs(x(points[b]) - px)) b = i; }); setPick(b); };
  const key = e => { const go = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (go) { e.preventDefault(); setPick(Math.min(points.length - 1, Math.max(0, at + go))); } };
  return html`<div class="chart" ref=${ref}><div class="between readout"><span><b>${format(p.value)}</b>${dots ? ' average' : ''}</span><small>${say?.(p) ?? formatDay(p.date, when ?? DAY)}${dots ? `: ${format(p.dot)}` : ''}</small></div>
    <svg viewBox=${`0 0 ${w} ${H}`} height=${H} role="img" tabindex="0" aria-label=${`${label}. ${short(points[0].date)}: ${format(points[0].value)}. ${short(points.at(-1).date)}: ${format(points.at(-1).value)}.`} onPointerDown=${find} onPointerMove=${e => { if (e.pointerType === 'mouse' || e.buttons) find(e); }} onKeyDown=${key}>
      ${(ticks ?? Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)).map(v => html`<g key=${v}><line class="grid-line" x1=${left} x2=${w - right} y1=${y(v)} y2=${y(v)} /><text x=${left - 8} y=${y(v) + 4} text-anchor="end">${axis(v)}</text></g>`)}
      <text x=${one ? x(p) : left} y=${H - 6} text-anchor=${one ? 'middle' : 'start'}>${short(first)}</text>${!one && html`<text x=${w - right} y=${H - 6} text-anchor="end">${short(last)}</text>`}
      <line class="hair" x1=${x(p)} x2=${x(p)} y1=${top} y2=${H - bottom} />
      ${dots && points.map(q => html`<circle key=${q.date} class="reading" cx=${x(q)} cy=${y(q.dot)} r="3" />`)}
      ${lines.map(l => html`<polyline key=${l[0].date} class="series" points=${l.map(q => `${x(q)},${y(q.value)}`).join(' ')} />`)}
      ${marks && points.map(q => html`<circle key=${q.date} class="mark" cx=${x(q)} cy=${y(q.value)} r="4" />`)}<circle class="mark on" cx=${x(p)} cy=${y(p.value)} r="6" /></svg>
    ${dots && html`<div class="key"><span><i class="line"></i>${line}</span><span><i class="reading"></i>${dots}</span></div>`}</div>`;
}

// The shape of a line with no numbers, for a row that has the number beside it. A null is a gap.
export function Spark({ values, range }) {
  const real = values.filter(v => v !== null), flat = Math.min(...real) === Math.max(...real), [low, high] = range ?? [Math.min(...real) - flat, Math.max(...real) + flat];
  const x = i => 5 + i * 54 / Math.max(1, values.length - 1), y = v => 23 - (v - low) / (high - low) * 18, lines = values.reduce((l, v, i) => { if (v === null) l.push([]); else l.at(-1).push([x(i), y(v)]); return l; }, [[]]).filter(l => l.length), end = lines.at(-1)?.at(-1);
  return html`<svg class="spark" viewBox="0 0 64 28" width="64" height="28" aria-hidden="true">${lines.map(l => l.length > 1 ? html`<polyline class="series" points=${l.map(p => p.join()).join(' ')} />` : html`<circle class="dot" cx=${l[0][0]} cy=${l[0][1]} r="2" />`)}${end && html`<circle class="mark" cx=${end[0]} cy=${end[1]} r="4" />`}</svg>`;
}
