import { fill, h } from './dom.js';
import { avatar, icon } from './icons.js';
import { calm } from './prefs.js';
import { app, cmd, game, member, on, post, setUser } from './store.js';

export const go = (path, state, replace) => { history[replace ? 'replaceState' : 'pushState'](state ?? null, '', path); dispatchEvent(new Event('route')); };
const toasts = h('div.toasts', { role: 'status', 'aria-live': 'polite' }); document.body.append(toasts);
export function toast(text, { kind = '', action, label, time = 4500 } = {}) {
  const t = h('div.toast', { class: kind }, h('span', text), action && h('button.link', { onclick: () => { action(); t.remove(); } }, label), h('button.bare', { 'aria-label': 'Schließen', onclick: () => t.remove() }, icon('x', 18)));
  toasts.append(t); setTimeout(() => t.remove(), action ? 12000 : time); while (toasts.children.length > 4) toasts.firstChild.remove();
}
export const oops = (e) => toast(e.message, { kind: 'bad' });
export const run = (f) => async (ev) => { ev?.preventDefault?.(); const b = ev?.submitter ?? ev?.currentTarget; if (b?.disabled) return; if (b && 'disabled' in b) b.disabled = true; try { await f(ev); } catch (e) { oops(e); } finally { if (b && 'disabled' in b) b.disabled = false; } };
export const button = (label, onclick, kind = '', ic) => h('button.btn', { class: kind, type: 'button', onclick: run(onclick) }, ic && icon(ic, 20), label);
export function dialog(title, body, actions = []) {
  const d = h('dialog', { 'aria-label': title }, h('div.dlg', h('header', h('h2', title), h('button.bare', { type: 'button', 'aria-label': 'Schließen', onclick: () => d.close() }, icon('x'))), h('div', body), actions.length ? h('footer', actions) : null));
  d.addEventListener('close', () => d.remove()); d.addEventListener('click', (e) => { if (e.target === d) d.close(); }); document.body.append(d); d.showModal(); return d;
}
export const ask = (title, text, yes, kind = 'red') => new Promise((ok) => { let r = false; const d = dialog(title, h('p', text), [h('button.btn.ghost', { type: 'button', onclick: () => d.close() }, 'Abbrechen'), h('button.btn', { class: kind, type: 'button', onclick: () => { r = true; d.close(); } }, yes)]); d.addEventListener('close', () => ok(r)); });
export function field(label, input, hint) { const id = 'f' + Math.random().toString(36).slice(2, 8); input.id = id; const n = hint ? h('small', { id: id + 'h' }, hint) : null; if (n) input.setAttribute('aria-describedby', id + 'h'); return h('div.field', h('label', { for: id }, label), input, n); }
export const toggle = (label, checked, onchange, hint) => h('label.toggle', h('input', { type: 'checkbox', role: 'switch', checked, onchange: (e) => onchange(e.target.checked, e.target) }), h('span', h('b', label), hint && h('small', hint)));
export const choice = (name, options, value, onchange) => h('div.seg', { role: 'radiogroup', 'aria-label': name }, options.map(([v, l]) => h('label', h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onchange(v) }), h('span', l))));
export const person = (u, extra) => h('a.person', { href: '/profil/' + encodeURIComponent(u.name) }, avatar(u.avatar, 38), h('span', h('b', u.name), extra && h('small', extra)), u.online !== undefined && h('i.dot', { class: u.online ? 'on' : '', title: u.online ? 'Online' : 'Offline' }));
export const empty = (title, text, action) => h('div.empty', h('h3', title), h('p', text), action);
export const loading = () => h('p.loading', { role: 'status' }, 'Lädt …');
export const needLogin = (why) => h('section.page.narrow', empty(app.user?.guest ? 'Dafür brauchst du ein Konto' : 'Melde dich zuerst an', why, h('div.row', h('a.btn', { href: '/anmelden' }, 'Anmelden'), h('a.btn.ghost', { href: '/registrieren' }, 'Konto erstellen'))));
/** Lädt Daten und zeigt danach die Ansicht oder einen Fehler mit neuem Versuch. */
export function load(el, promise, view) { fill(el, loading()); const start = () => promise().then((d) => fill(el, view(d))).catch((e) => fill(el, empty(e.status === 404 ? 'Nicht gefunden' : 'Das ließ sich nicht laden', e.message, e.status !== 404 && button('Noch einmal versuchen', start)))); start(); return el; }
export const copy = async (t, what) => { try { await navigator.clipboard.writeText(t); toast(what + ' kopiert.'); } catch { dialog(what, h('input', { value: t, readonly: true, onfocus: (e) => e.target.select() })); } };

/** Legt einen Gastzugang an und wartet, bis die Live-Verbindung steht. */
export async function playAsGuest() {
  const d = await post('/api/auth/guest'); setUser(d.user);
  if (!app.connected) await new Promise((ok, no) => { const t = setTimeout(() => { off(); no(new Error('Die Verbindung steht noch nicht. Bitte versuche es gleich noch einmal.')); }, 8000), off = on('connection', () => { if (app.connected) { clearTimeout(t); off(); ok(); } }); });
}
const guestNote = () => h('small', 'Mit dem Start stimmst du den ', h('a', { href: '/nutzungsbedingungen', target: '_blank' }, 'Nutzungsbedingungen'), ' zu und bestätigst, dass du mindestens 16 bist oder deine Eltern einverstanden sind. Hier steht, was wir speichern: ', h('a', { href: '/datenschutz', target: '_blank' }, 'Datenschutz'), '.');
/** Auswahl zwischen Gast und Konto, danach läuft then weiter. */
export const guestChoice = (then, back) => h('div.stack', h('p', 'Du kannst sofort losspielen. Mit einem Konto sammelst du zusätzlich Wertungspunkte und Taler, findest Freunde und nutzt den Marktplatz.'), h('div.row', button('Als Gast spielen', async () => { await playAsGuest(); await then(); }, 'big'), h('button.btn.ghost.big', { type: 'button', onclick: () => go('/anmelden', { back }) }, 'Anmelden')), guestNote());
function asPlayer(back, then) { if (app.user) return then(); const d = dialog('Wie möchtest du spielen?', guestChoice(async () => { d.close(); await then(); }, back)); }

export const queueFor = (id) => asPlayer('/spiel/' + id, () => cmd('queue', { game: id }));
export const createRoom = (id) => asPlayer(id ? '/spiel/' + id : '/spiele', () => roomDialog(id));
function roomDialog(id) {
  let g = game(id ?? app.games[0].id), vis = 'private', max = Math.min(g.max, 4); const people = h('div'), list = h('select', { onchange: (e) => { g = game(e.target.value); max = Math.min(g.max, 4); size(); } }, app.games.map((x) => h('option', { value: x.id, selected: x.id === g.id }, x.name)));
  const size = () => fill(people, g.max === g.min ? h('p.muted', `${g.name} spielt ihr zu zweit.`) : field('Plätze', h('select', { onchange: (e) => (max = Number(e.target.value)) }, Array.from({ length: g.max - g.min + 1 }, (_, i) => h('option', { value: g.min + i, selected: g.min + i === max }, g.min + i))))); size();
  const d = dialog('Raum erstellen', h('div.stack', field('Spiel', list), people, h('div.field', h('span.label', 'Wer darf rein?'), choice('vis', [['private', 'Nur mit Code'], ['public', 'Alle']], vis, (v) => (vis = v)), h('small', member() ? 'Wertungspunkte gibt es in offenen Räumen, wenn alle ein Konto haben. Siege und Niederlagen zählen immer.' : 'Als Gast spielst du ohne Wertungspunkte.'))), [h('button.btn', { type: 'button', onclick: run(async () => { await cmd('create', { game: g.id, visibility: vis, max }); d.close(); go('/raum'); }) }, 'Raum erstellen')]);
}
export function confetti() {
  if (calm()) return; const c = h('canvas.confetti', { 'aria-hidden': 'true' }); document.body.append(c); c.width = innerWidth; c.height = innerHeight; const g = c.getContext('2d'), col = ['#ff4a33', '#ffc21f', '#10b583', '#2b3fe0', '#fbf7ea'], p = Array.from({ length: 110 }, (_, i) => ({ x: innerWidth / 2 + (Math.random() - 0.5) * 200, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 17, vy: -Math.random() * 17 - 4, r: Math.random() * 6, s: 9 + Math.random() * 10, c: col[i % 5], k: i % 3 })), t0 = performance.now();
  (function f(t) { g.clearRect(0, 0, c.width, c.height); for (const q of p) { q.x += q.vx; q.y += q.vy; q.vy += 0.42; q.vx *= 0.99; q.r += 0.12; g.save(); g.translate(q.x, q.y); g.rotate(q.r); g.fillStyle = q.c; g.beginPath(); if (q.k === 0) g.arc(0, 0, q.s / 2, 0, 7); else if (q.k === 1) g.roundRect(-q.s / 2, -q.s / 2, q.s, q.s, 3); else g.roundRect(-q.s / 2, -q.s / 4, q.s, q.s / 2, 2); g.fill(); g.restore(); } if (t - t0 < 2600) requestAnimationFrame(f); else c.remove(); })(t0);
}
