// Gemeinsame Bausteine für alles, was mit dem Marktplatz zu tun hat
import { h, pl } from './dom.js';
import { icon } from './icons.js';
import { member } from './store.js';
import { go } from './ui.js';
import { buildStill, mapImage } from '../gl/stills.js';

export const KIND = {
  schematic: {
    base: '/marktplatz', one: 'Schematic', title: 'Schematic-Marktplatz', lead: 'Baupläne von Spielern für Spieler. Von allen Seiten ansehen, herunterladen, in deine Welt setzen.', add: 'Schematic hochladen',
    cats: { haus: 'Häuser', burg: 'Burgen', modern: 'Modern', mittelalter: 'Mittelalter', natur: 'Natur', redstone: 'Redstone', farm: 'Farmen', spawn: 'Spawn', deko: 'Deko', sonstiges: 'Sonstiges' },
  },
  mapart: {
    base: '/map-arts', one: 'Map Art', title: 'Map Arts', lead: 'Bilder aus Blöcken, die auf einer Minecraft-Karte ihr Motiv zeigen. Mit fertiger Baudatei und Materialliste.', add: 'Map Art hochladen',
    cats: { gaming: 'Gaming', anime: 'Anime', logo: 'Logos', portrait: 'Porträts', natur: 'Natur', muster: 'Muster', sonstiges: 'Sonstiges' },
  },
};
/** Stellvertretender Block je Kategorie */
export const BLOCK = { haus: 'oak_planks', burg: 'stone_bricks', modern: 'quartz_block', mittelalter: 'cobblestone', natur: 'moss_block', redstone: 'redstone_block', farm: 'hay_block', spawn: 'gold_block', deko: 'pink_terracotta', sonstiges: 'spruce_planks', gaming: 'lime_wool', anime: 'magenta_wool', logo: 'red_wool', portrait: 'orange_wool', muster: 'light_blue_wool' };
export const VERSIONS = ['26.1', '1.21.11', '1.21.10', '1.21.8', '1.21.5', '1.21.4', '1.21.1', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.17.1', '1.16.5', '1.12.2', '1.8.9'];

export const link = (s) => `${KIND[s.kind].base}/${s.id}`;
export const catName = (s) => KIND[s.kind].cats[s.category];
export const maps = (s) => { const w = Math.max(1, Math.floor(s.w / 128)), l = Math.max(1, Math.floor(s.l / 128)); return `${w} × ${l} ${w * l === 1 ? 'Karte' : 'Karten'}`; };
export const bytes = (b) => (b > 1e6 ? (b / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' MB' : Math.max(1, Math.round(b / 1e3)).toLocaleString('de-DE') + ' KB');
export const taler = (n) => pl(n, 'Taler', 'Taler');
export const price = (n) => (n ? h('span.price', icon('coin', 18), h('span', { 'aria-label': taler(n) }, n.toLocaleString('de-DE'))) : h('span.price.free', 'Kostenlos'));
export const stars = (v) => h('span.stars', { role: 'img', 'aria-label': v ? `${v.toLocaleString('de-DE', { maximumFractionDigits: 1 })} von 5 Sternen` : 'Noch keine Bewertung' }, [1, 2, 3, 4, 5].map((i) => h('i', { class: v >= i - 0.25 ? 'on' : v >= i - 0.75 ? 'semi' : '' }, icon('star', 16))));

/** Titelbild: eigenes Bild, sonst Draufsicht (Map Art) oder gerenderter Bau */
export function cover(s, preview = s.preview) {
  if (s.image) return h('img.cover', { src: '/api/images/' + s.image, alt: '', loading: 'lazy', decoding: 'async' });
  if (preview?.top) return mapImage(h('canvas.cover.pixel', { 'aria-hidden': 'true' }), preview.names, preview.top);
  return preview ? buildStill(h('canvas.cover', { 'aria-hidden': 'true' }), preview) : h('span.cover');
}
export const card = (s, preview) => h('a.item', { href: link(s), class: s.kind },
  h('span.pic', cover(s, preview), h('span.badge', catName(s))),
  h('span.txt', h('b', s.title), h('small', `von ${s.author.name}`), h('span.meta', stars(s.stars), h('small', pl(s.downloads, 'Download', 'Downloads'))), h('span.meta.buy', price(s.price), h('small', s.kind === 'mapart' ? maps(s) : s.mc_version || `${s.w} × ${s.h} × ${s.l}`))));

export async function download(s) {
  if (!member()) return go('/anmelden', { back: link(s) });
  const r = await fetch(`/api/schematics/${s.id}/file`); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Der Download hat nicht geklappt.');
  const u = URL.createObjectURL(await r.blob()); h('a', { href: u, download: /filename="([^"]+)"/.exec(r.headers.get('content-disposition'))?.[1] ?? 'bau.schem' }).click(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
