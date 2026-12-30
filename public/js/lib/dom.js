/** Baut DOM-Elemente. Texte werden nie als HTML gelesen, eingeschleuster Code bleibt also wirkungslos. */
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), svg = SVG.has(name), el = svg ? document.createElementNS('http://www.w3.org/2000/svg', name) : document.createElement(name || 'div');
  if (cls.length) el.setAttribute('class', cls.join(' '));
  if (props !== null && props !== undefined && (props instanceof Node || typeof props !== 'object' || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.setAttribute('class', [...cls, v].filter(Boolean).join(' '));
    else if (k === 'style') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k === 'value' && !svg) el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
const SVG = new Set(['svg', 'path', 'circle', 'rect', 'g', 'line', 'polygon', 'ellipse']);
function add(el, kids) { for (const k of kids) { if (k === null || k === undefined || k === false) continue; if (Array.isArray(k)) add(el, k); else el.append(k); } }
export const fill = (el, ...kids) => { el.replaceChildren(); add(el, kids); return el; };
export const pl = (n, one, many) => `${n.toLocaleString('de-DE')} ${n === 1 ? one : many}`;
export function ago(t) { const s = (Date.now() - t) / 1000, r = new Intl.RelativeTimeFormat('de', { numeric: 'auto' }); return s < 45 ? 'gerade eben' : s < 3600 ? r.format(-Math.round(s / 60), 'minute') : s < 86400 ? r.format(-Math.round(s / 3600), 'hour') : s < 2592000 ? r.format(-Math.round(s / 86400), 'day') : new Date(t).toLocaleDateString('de-DE'); }
export const day = (t) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
export const pct = (v) => (v === null || Number.isNaN(v) ? '–' : (v * 100).toLocaleString('de-DE', { maximumFractionDigits: 0 }) + ' %');
