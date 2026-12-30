// Spielseite, Rangliste und die Bausteine, die sich Startseite und Spieleübersicht teilen
import { fill, h, pct, pl } from '../lib/dom.js';
import { avatar } from '../lib/icons.js';
import { app, game, get, watchLive } from '../lib/store.js';
import { button, createRoom, empty, go, load, oops, queueFor } from '../lib/ui.js';
import { gameStill } from '../gl/stills.js';
import { tint } from '../games/index.js';

export const count = (g) => (g.min === g.max ? `${g.min} Personen` : `${g.min} bis ${g.max} Personen`);
export const gameTile = (g) => h('a.gtile', { href: '/spiel/' + g.id }, h('span.scene', gameStill(h('canvas', { 'aria-hidden': 'true' }), g.id)), h('span.txt', h('b', g.name), h('small', g.tagline), h('span.meta', h('small', count(g)), h('small', `etwa ${g.minutes} Min.`))));
export const joinForm = () => { const i = h('input', { name: 'code', maxlength: 5, placeholder: 'Raumcode', 'aria-label': 'Raumcode', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' }); return h('form.join', { onsubmit: (e) => { e.preventDefault(); const c = i.value.trim().toUpperCase(); if (c.length === 5) go('/raum/' + c); else { i.focus(); oops(new Error('Ein Raumcode hat fünf Zeichen.')); } } }, i, h('button.btn', { type: 'submit' }, 'Beitreten')); };

export function roomRow(r) { const g = game(r.game); return h('a.rrow', { href: '/raum/' + r.code }, h('span.swatch', { style: { background: tint[g.id] } }), h('span', h('b', g.name), h('small', r.players.map((p) => p.name).join(', '))), h('span.seats', { 'aria-label': `${r.players.length} von ${r.max} Plätzen belegt` }, Array.from({ length: r.max }, (_, i) => (r.players[i] ? avatar(r.players[i].avatar, 28) : h('i')))), h('span.link', 'Beitreten')); }

export function gamePage({ id }) {
  const g = game(id); if (!g) throw Object.assign(new Error('Dieses Spiel gibt es nicht.'), { status: 404 });
  const wait = h('span.muted'), rooms = h('div'), top = h('div'), live = () => { const l = app.live; if (!l) return; const n = l.waiting[id] || 0; wait.textContent = n ? `${pl(n, 'Person sucht', 'Leute suchen')} gerade.` : ''; const r = l.rooms.filter((x) => x.game === id); fill(rooms, r.length ? h('div.rlist', r.map(roomRow)) : h('p.muted', 'Gerade ist kein offener Raum für dieses Spiel da.')); }, off = watchLive(live); live();
  load(top, () => get(`/api/ranking?game=${id}&by=rating`), (d) => (d.rows.length ? h('ol.toplist', d.rows.slice(0, 8).map((r) => h('li', h('a', { href: '/profil/' + encodeURIComponent(r.name) }, avatar(r.avatar, 32), h('b', r.name), h('span', r.rating))))) : h('p.muted', 'Sobald gewertete Spiele gespielt sind, steht hier die Rangliste.')));
  return { title: g.name, dispose: off, el: h('div', h('section.ghead', h('div.wrap', h('div', h('h1', g.name), h('p', g.tagline), h('div.row', button('Gegner finden', () => queueFor(id), 'big'), button('Raum erstellen', () => createRoom(id), 'white big')), h('p.small', `${count(g)}, etwa ${g.minutes} Minuten. ${g.turnSeconds ? `Bedenkzeit pro Zug: ${g.turnSeconds} Sekunden.` : ''} `, wait)), h('span.scene', gameStill(h('canvas', { 'aria-hidden': 'true' }), id, { zoom: id === 'muehle' ? 0.95 : 1.04 })))),
    h('section.wrap.split', h('div', h('h2', 'So wird gespielt'), h('ul.rules', g.rules.map((r) => h('li', r))), h('h2', 'Offene Räume'), rooms), h('div', h('h2', 'Wertungspunkte'), top))) };
}

export function ranking() {
  let g = '', by = 'wins'; const table = h('div'), sel = h('select', { 'aria-label': 'Spiel', onchange: (e) => { g = e.target.value; if (!g && by === 'rating') by = 'wins'; draw(); } }, h('option', { value: '' }, 'Alle Spiele'), app.games.map((x) => h('option', { value: x.id }, x.name))), seg = h('div');
  function draw() {
    fill(seg, h('div.seg', { role: 'group', 'aria-label': 'Sortieren nach' }, [['wins', 'Siege'], ['rate', 'Gewinnquote'], ...(g ? [['rating', 'Wertungspunkte']] : [])].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(by === k), onclick: () => { by = k; draw(); } }, l))));
    load(table, () => get(`/api/ranking?game=${g}&by=${by}`), (d) => (d.rows.length ? h('div.tablebox', h('table.rank', h('thead', h('tr', ['Platz', 'Name', 'Siege', 'Niederlagen', 'Unentschieden', 'Gewinnquote', ...(g ? ['Wertung'] : [])].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', d.rows.map((r) => h('tr', { class: r.id === app.user?.id ? 'me' : '' }, h('td', h('span.place', { class: 'p' + r.rank }, r.rank)), h('td', h('a.person', { href: '/profil/' + encodeURIComponent(r.name) }, avatar(r.avatar, 34), h('b', r.name))), h('td', r.wins), h('td', r.losses), h('td', r.draws), h('td', pct(r.rate)), g && h('td', r.rating)))))) : empty('Hier steht noch niemand', by === 'rate' ? 'Für die Gewinnquote zählen nur Leute mit mindestens zehn Spielen.' : 'Spiel eine Partie, dann füllt sich die Liste.', h('a.btn', { href: '/spiele' }, 'Spiel aussuchen'))));
  }
  draw(); return { title: 'Rangliste', el: h('section.page', h('h1', 'Rangliste'), h('p.lead', 'Wertungspunkte gibt es in offenen Räumen und bei der Gegnersuche. Alle starten mit 1000.'), h('div.row.tools', sel, seg), table) };
}
