// Startseite und Spieleübersicht
import { ago, fill, h, pl } from '../lib/dom.js';
import { avatar, icon } from '../lib/icons.js';
import { BLOCK, KIND, card, cover, link, price, taler } from '../lib/market.js';
import { app, game, get, member, watchLive } from '../lib/store.js';
import { button, createRoom, empty, load } from '../lib/ui.js';
import { blockTile } from '../gl/stills.js';
import { gameTile, joinForm, roomRow } from './play.js';

const live = (f) => { const show = () => app.live && f(app.live), off = watchLive(show); show(); return off; };
const openRooms = (l) => (l.rooms.length ? h('div.rlist', l.rooms.slice(0, 6).map(roomRow)) : empty('Gerade ist kein Raum offen', 'Mach einen auf. Andere sehen ihn hier sofort und können dazukommen.', button('Offenen Raum erstellen', () => createRoom(), 'ghost')));
const head = (title, href, more) => h('div.shelfhead', h('h2', title), href && h('a.more', { href }, more, icon('arrow', 18)));
const num = (n) => n.toLocaleString('de-DE');
const FEATURED = ['schach', 'vier-gewinnt', 'uno', 'tombola'];

/** Meistgenutzte Kategorien zuerst, aufgefüllt mit festen Vorschlägen, damit die Reihe nie leer ist */
function topCats(used) {
  const out = used.map((c) => [c.kind, c.category, c.n]);
  for (const [k, c] of [['schematic', 'haus'], ['schematic', 'burg'], ['mapart', 'gaming'], ['schematic', 'redstone'], ['schematic', 'mittelalter'], ['mapart', 'anime'], ['schematic', 'farm'], ['schematic', 'spawn'], ['mapart', 'logo'], ['schematic', 'modern']]) if (!out.some((o) => o[0] === k && o[1] === c)) out.push([k, c, 0]);
  return out.slice(0, 10);
}
const shelf = (d, title, [href, more], items, [heading, text]) => h('section.wrap', head(title, items.length ? href : null, more), items.length ? h('div.shelf', items.map((s) => card(s, d.previews[s.id]))) : empty(heading, text, h('a.btn.ghost', { href: '/marktplatz/neu' }, KIND.schematic.add)));

const shelves = (d) => [
  shelf(d, 'Beliebt auf dem Marktplatz', ['/marktplatz?sort=downloads', 'Alle beliebten'], d.popular, ['Noch keine Lieblinge', 'Sobald etwas heruntergeladen wird, stehen die gefragtesten Bauten hier.']),
  shelf(d, 'Neueste Schematics', ['/marktplatz', 'Zum Marktplatz'], d.latest, ['Hier ist Platz für deinen Bau', 'Lade das erste Schematic hoch. Es erscheint sofort an dieser Stelle.']),
  h('section.gallery', h('div.wide',
    h('div.gallery-txt', h('h2', 'Map Arts'), h('p', 'Ganze Bilder aus Teppich, Wolle und Beton, Block für Block für die Karte gebaut. Such dir ein Motiv aus oder verkauf dein eigenes.'), h('div.row', h('a.btn.yellow', { href: '/map-arts' }, 'Galerie ansehen'), h('a.btn.white', { href: '/map-arts/neu' }, 'Map Art hochladen'))),
    d.maps.length ? h('div.wall', d.maps.map((s) => h('a.hung', { href: link(s) }, h('span.frame', cover(s, d.previews[s.id])), h('b', s.title), price(s.price)))) : h('p.bare-wall', 'Die Wand ist noch leer. Das erste Map Art hängt hier.'))),
  h('section.wrap', head('Beliebte Kategorien'), h('div.cats', topCats(d.categories).map(([kind, c, n]) => h('a', { href: `${KIND[kind].base}?cat=${c}` }, blockTile(h('canvas.pixel', { 'aria-hidden': 'true' }), BLOCK[c]), h('span', h('b', KIND[kind].cats[c]), h('small', `${KIND[kind].one}s${n ? `: ${num(n)}` : ''}`)))))),
  h('section.wrap.split',
    h('div', head('Gerade hochgeladen'), d.recent.length ? h('ul.recent', d.recent.map((s) => h('li', h('a', { href: link(s) }, h('span.thumb', cover(s, d.previews[s.id])), h('span', h('b', s.title), h('small', `${KIND[s.kind].one} von ${s.author.name}, ${ago(s.created_at)}`)), price(s.price))))) : empty('Noch nichts hochgeladen', 'Neue Schematics und Map Arts erscheinen hier in der Reihenfolge, in der sie ankommen.')),
    h('div', head('Kreative Köpfe'), d.creators.length ? h('ul.creators', d.creators.map((c) => h('li', h('a.person', { href: '/profil/' + encodeURIComponent(c.name) }, avatar(c.avatar, 52), h('span', h('b', c.name), h('small', `${pl(c.items, 'Angebot', 'Angebote')}, ${pl(c.downloads, 'Download', 'Downloads')}`)))))) : empty('Wer macht den Anfang?', 'Hier stehen die Leute, deren Bauten am meisten geladen werden.'))),
];

const picture = () => h('picture', h('source', { media: '(max-width: 640px)', srcset: '/assets/brand/home-960.webp', type: 'image/webp' }), h('source', { srcset: '/assets/brand/home.webp', type: 'image/webp' }),
  h('img', { src: '/assets/brand/home.png', width: 1672, height: 941, fetchpriority: 'high', alt: 'Zwei Minecraft-Figuren sitzen sich an einem Holztisch beim Schach gegenüber, daneben ein 4-Gewinnt-Brett, Würfel und eine Burg im Grünen.' }));

export function home() {
  const u = member() ? app.user : null, pulse = h('p.pulse', { 'aria-live': 'off' }), open = h('div'), top = h('div'), market = h('div'), online = h('dd', '–'), nSchem = h('dd', '–'), nMaps = h('dd', '–');
  const off = live((l) => { online.textContent = num(l.online); pulse.textContent = l.online ? `${pl(l.online, 'Person ist', 'Leute sind')} gerade online${l.playing ? `, ${num(l.playing)} davon im Spiel` : ''}.` : ''; fill(open, openRooms(l)); });
  load(market, () => get('/api/home'), (d) => { for (const [el, k] of [[nSchem, 'schematic'], [nMaps, 'mapart']]) el.textContent = num(d.categories.filter((c) => c.kind === k).reduce((n, c) => n + c.n, 0)); return shelves(d); });
  load(top, () => get('/api/ranking?by=wins'), (d) => (d.rows.length ? h('ol.toplist', d.rows.slice(0, 5).map((r) => h('li', h('a', { href: '/profil/' + encodeURIComponent(r.name) }, avatar(r.avatar, 36), h('b', r.name), h('span', pl(r.wins, 'Sieg', 'Siege')))))) : empty('Noch hat niemand gewonnen', 'Die erste Siegerin oder der erste Sieger steht hier ganz oben.')));
  const el = h('div',
    h('section.hero', picture(), h('div.sign', h('div.wide',
      h('div', h('h1', 'Spielabend, egal wo ihr seid.'), h('p', 'Zwölf Klassiker gegen echte Menschen, sofort und ohne Konto. Dazu ein Marktplatz für Minecraft-Bauten.'), pulse),
      h('div.acts', h('div.row', h('a.btn.yellow.big', { href: '/spiele' }, 'Spiel aussuchen'), h('button.btn.white.big', { type: 'button', onclick: () => createRoom() }, 'Raum erstellen')), joinForm())))),
    h('section.welcome.wide', h('img', { src: '/assets/brand/logo-960.webp', width: 960, height: 640, alt: 'HugoGames', loading: 'lazy' }), h('div',
      h('h2', u ? `Schön, dass du da bist, ${u.name}.` : 'Willkommen bei HugoGames'),
      h('p', u ? `Du hast ${taler(u.coins)} auf dem Konto. Such dir einen Gegner, stöber durch neue Bauten oder stell selbst etwas ein.` : 'Such dir ein Spiel aus und leg ohne Anmeldung los, hol deine Freunde mit einem Raumcode dazu oder lass dir einen Gegner suchen. Wer baut, bietet seine Schematics und Map Arts auf dem Marktplatz an und legt den Preis selbst fest.'),
      h('div.row', u ? [h('a.btn', { href: '/angebote' }, 'Meine Angebote'), h('a.btn.ghost', { href: '/einkaeufe' }, 'Käufe und Taler')] : [h('a.btn', { href: '/registrieren' }, 'Konto erstellen'), h('a.btn.ghost', { href: '/anmelden' }, 'Anmelden')]),
      h('dl.figures', [['Spiele', h('dd', app.games.length)], ['Schematics', nSchem], ['Map Arts', nMaps], ['Gerade online', online]].map(([k, v]) => h('div', h('dt', k), v))))),
    h('section.wrap', { id: 'spiele' }, head('Was kommt heute auf den Tisch?', '/spiele', `Alle ${app.games.length} Spiele`), h('div.gtiles', FEATURED.map(game).filter(Boolean).map(gameTile))),
    market,
    h('section.community', h('div.wide', head('Aus der Community', '/rangliste', 'Zur Rangliste'), h('div.split', h('div', h('h3', 'Offene Räume'), open), h('div', h('h3', 'Die meisten Siege'), top)), h('div.row', h('a.btn.ghost', { href: '/freunde' }, 'Freunde finden'), h('a.btn.ghost', { href: '/support' }, 'Idee oder Problem melden')))));
  return { el, title: '', dispose: off };
}

const GROUPS = { brett: ['Brettspiele', ['schach', 'vier-gewinnt', 'dame', 'muehle', 'tic-tac-toe', 'schiffe-versenken']], karten: ['Karten und Steine', ['uno', 'memory', 'domino']], glueck: ['Würfel und Lose', ['kniffel', 'tombola', 'bingo']] };
export function gamesPage() {
  let g = '', n = ''; const grid = h('div.gtiles'), open = h('div'), a = h('div'), b = h('div'), off = live((l) => fill(open, openRooms(l)));
  const seg = (el, label, list, v, set) => fill(el, h('div.seg', { role: 'group', 'aria-label': label }, list.map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(v === k), onclick: () => { set(k); draw(); } }, l))));
  function draw() {
    seg(a, 'Art des Spiels', [['', 'Alle'], ...Object.entries(GROUPS).map(([k, v]) => [k, v[0]])], g, (k) => (g = k)); seg(b, 'Wie viele seid ihr?', [['', 'Egal wie viele'], ['2', 'Zu zweit'], ['3', 'Ab drei Leuten']], n, (k) => (n = k));
    const l = app.games.filter((x) => (!g || GROUPS[g][1].includes(x.id)) && (!n || (n === '2' ? x.min <= 2 : x.max >= 3)));
    fill(grid, l.length ? l.map(gameTile) : empty('Da passt gerade nichts', 'Brettspiele spielt ihr hier immer zu zweit.', button('Alle Spiele zeigen', () => { g = n = ''; draw(); }, 'ghost')));
  }
  draw();
  return { title: 'Spiele', dispose: off, el: h('div', h('section.banner.games', h('div.wide', h('div', h('h1', 'Spiele'), h('p', `${app.games.length} Klassiker für Brett, Karten und Würfel. Dir gegenüber sitzt immer ein echter Mensch, nie ein Computer.`)), h('div.row', button('Raum erstellen', () => createRoom(), 'yellow'), joinForm()))),
    h('section.page.wide.under', h('div.tools', a, b), grid, h('h2.later', 'Offene Räume'), open)) };
}
