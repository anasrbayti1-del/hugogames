// Marktplatz: Stöbern, Produktseite, Hochladen und Bearbeiten, eigene Angebote, Käufe
import { ago, fill, h, pl } from '../lib/dom.js';
import { avatar, icon } from '../lib/icons.js';
import { KIND, VERSIONS, bytes, card, catName, cover, download, link, maps, price, stars, taler } from '../lib/market.js';
import { api, app, get, member, post } from '../lib/store.js';
import { ask, button, empty, field, go, load, needLogin, oops, run, toast } from '../lib/ui.js';
import { blockColor, buildViewer, mapImage } from '../gl/stills.js';

const options = (list, value) => list.map(([v, l]) => h('option', { value: v, selected: v === value }, l));

/* ---------- Stöbern ---------- */
const browse = (kind) => () => {
  const K = KIND[kind], url = new URLSearchParams(location.search), f = { q: url.get('q') || '', cat: K.cats[url.get('cat')] ? url.get('cat') : '', version: url.get('version') || '', price: url.get('price') || '', sort: url.get('sort') || 'new' }; let page = 0, t, run = 0;
  const grid = h('div.shelf'), more = h('div.center'), chips = h('div.chips', { role: 'group', 'aria-label': 'Kategorie' }), vers = h('select', { 'aria-label': 'Minecraft-Version', onchange: (e) => set('version', e.target.value) });
  const set = (k, v) => { f[k] = v; draw(); };
  async function draw(add) {
    const my = ++run; if (!add) { page = 0; fill(chips, [['', 'Alle'], ...Object.entries(K.cats)].map(([k, l]) => h('button', { type: 'button', 'aria-pressed': String(f.cat === k), onclick: () => set('cat', k) }, l))); }
    const p = new URLSearchParams(Object.entries(f).filter(([k, v]) => v && !(k === 'sort' && v === 'new'))); history.replaceState(history.state, '', K.base + (p.size ? '?' + p : ''));
    try {
      const d = await get(`/api/schematics?${new URLSearchParams({ ...f, kind, page })}`); if (my !== run) return;
      if (!add) { fill(grid); fill(vers, options([['', 'Alle Versionen'], ...[...new Set([...d.versions, ...(f.version ? [f.version] : [])])].map((v) => [v, v])], f.version)); }
      const narrowed = f.q || f.cat || f.version || f.price;
      if (!d.items.length && !add) fill(grid, narrowed ? empty('Dazu gibt es noch nichts', 'Probier einen anderen Begriff oder nimm Filter heraus.', button('Filter zurücksetzen', () => go(K.base), 'ghost')) : empty(`Hier steht noch kein ${K.one}`, 'Lade das erste hoch und mach den Anfang.', h('a.btn', { href: K.base + '/neu' }, K.add)));
      grid.append(...d.items.map((s) => card(s))); fill(more, d.more ? button('Mehr laden', () => { page++; return draw(true); }, 'ghost') : null);
    } catch (e) { if (my !== run) return; if (!add) fill(grid, empty('Das ließ sich nicht laden', e.message, button('Noch einmal versuchen', () => draw()))); else { page--; oops(e); } }
  }
  draw();
  return { title: K.title, el: h('div', h('section.banner', { class: kind }, h('div.wide', h('div', h('h1', K.title), h('p', K.lead)), h('div.row', h('a.btn.yellow', { href: K.base + '/neu' }, icon('plus', 20), K.add), member() && h('a.btn.white', { href: '/angebote' }, 'Meine Angebote')))),
    h('section.page.wide.under', h('div.tools', h('label.searchbox', icon('search', 20), h('input', { type: 'search', value: f.q, placeholder: 'Titel, Beschreibung oder Name', 'aria-label': 'Suchen', maxlength: 60, oninput: (e) => { f.q = e.target.value.trim(); clearTimeout(t); t = setTimeout(draw, 300); } })), vers,
      h('select', { 'aria-label': 'Preis', onchange: (e) => set('price', e.target.value) }, options([['', 'Jeder Preis'], ['free', 'Kostenlos'], ['paid', 'Mit Preis']], f.price)),
      h('select', { 'aria-label': 'Sortieren', onchange: (e) => set('sort', e.target.value) }, options([['new', 'Neueste zuerst'], ['downloads', 'Meiste Downloads'], ['stars', 'Beste Bewertung'], ['cheap', 'Günstigste zuerst'], ['pricey', 'Teuerste zuerst']], f.sort))),
    chips, grid, more, h('p.muted.center.legal', 'HugoGames gehört nicht zu Mojang oder Microsoft und wird von ihnen nicht unterstützt.'))), dispose: () => { clearTimeout(t); run++; } };
};
export const market = browse('schematic'), mapArts = browse('mapart');

/* ---------- Produktseite ---------- */
const product = (kind) => ({ id }) => {
  const el = h('section.page.wide'); let viewer;
  const start = () => load(el, () => get('/api/schematics/' + encodeURIComponent(id)), (d) => {
    const s = d.item, K = KIND[s.kind], m = s.materials, stage = h('div.stagebox'), thumbs = h('div.thumbs', { role: 'group', 'aria-label': 'Ansichten' }); if (s.kind !== kind) { queueMicrotask(() => go(link(s), null, true)); return null; }
    // Ansichten: eigene Bilder, bei Map Arts die Karte, immer das drehbare Modell
    const model = () => {
      const c = h('canvas.viewer', { tabindex: 0, role: 'img', 'aria-label': 'Bauvorschau. Mit den Pfeiltasten drehen.' }); requestAnimationFrame(() => { if (!c.isConnected) return; viewer = buildViewer(c, s.preview); if (!viewer) c.replaceWith(empty('Keine 3D-Vorschau', 'Dein Browser unterstützt kein WebGL2.')); });
      return [c, h('div.zoom', h('button.btn.white.square', { type: 'button', 'aria-label': 'Näher', onclick: () => viewer?.zoom(1.25) }, icon('plus')), h('button.btn.white.square', { type: 'button', 'aria-label': 'Weiter weg', onclick: () => viewer?.zoom(0.8) }, icon('minus')))];
    };
    const views = [...s.images.map((k, i) => [`Bild ${i + 1}`, () => h('img.photo', { src: '/api/images/' + k, alt: `${s.title}, Bild ${i + 1}` }), () => h('img', { src: '/api/images/' + k, alt: '' })]), s.preview.top && ['Karte', () => h('div.frame', mapImage(h('canvas.pixel', { role: 'img', 'aria-label': `${s.title} auf der Karte` }), s.preview.names, s.preview.top)), () => icon('map', 26)], ['3D-Modell', model, () => icon('market', 26)]].filter(Boolean);
    const show = (i) => { viewer?.dispose(); viewer = null; fill(stage, views[i][1]()); [...thumbs.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); };
    fill(thumbs, views.map(([l, , t], i) => h('button', { type: 'button', 'aria-label': l, title: l, onclick: () => show(i) }, t()))); show(0);
    const grab = async () => { await download(s); if (!d.loaded && !d.mine && app.user) start(); };
    const buy = async () => {
      if (!member()) return go('/anmelden', { back: link(s) }); const have = app.user.coins;
      if (have < s.price) return toast(`Dafür fehlen dir ${taler(s.price - have)}. Taler bekommst du für Siege in offenen Räumen und für Verkäufe.`, { kind: 'bad', time: 8000 });
      if (!(await ask(`„${s.title}“ kaufen?`, `Das kostet ${taler(s.price)}. Danach hast du noch ${taler(have - s.price)}.`, 'Kaufen', ''))) return;
      try { await post(`/api/schematics/${s.id}/buy`, { price: s.price }); toast('Gekauft. Du kannst die Datei jetzt herunterladen.', { kind: 'gold' }); } finally { start(); }
    };
    const facts = [s.kind === 'mapart' && ['Kartengröße', maps(s)], s.kind === 'mapart' && ['Bauweise', s.h > 2 ? 'Treppe (3D)' : 'Flach'], ['Größe', `${s.w} × ${s.h} × ${s.l}`], ['Blöcke', s.blocks.toLocaleString('de-DE')], ['Kategorie', catName(s)], ['Minecraft-Version', s.mc_version || 'keine Angabe'], ['Datei', `.${s.format}, ${bytes(s.file_size)}`], ['Downloads', s.downloads.toLocaleString('de-DE')]].filter(Boolean);
    return [h('nav.crumbs', { 'aria-label': 'Pfad' }, h('a', { href: K.base }, K.title), icon('arrow', 16), h('a', { href: `${K.base}?cat=${s.category}` }, catName(s))),
      h('div.sdetail', h('div.viewbox', stage, views.length > 1 && thumbs),
        h('div.stack', s.hidden && h('p.note', 'Dieses Angebot ist vom Team ausgeblendet und nur für dich und das Team sichtbar.'), s.state === 'paused' && h('p.note', d.mine ? 'Dieses Angebot ist pausiert. Andere sehen es nicht im Marktplatz.' : 'Dieses Angebot wird gerade nicht mehr verkauft. Dein Zugriff bleibt.'), s.state === 'removed' && h('p.note', 'Dieses Angebot gibt es im Marktplatz nicht mehr. Dein Kauf bleibt abrufbar.'),
          h('h1', s.title), h('a.person', { href: '/profil/' + encodeURIComponent(s.author.name) }, avatar(s.author.avatar, 40), h('span', h('b', s.author.name), h('small', ago(s.created_at)))), h('div.row', stars(s.stars), h('small', s.votes ? pl(s.votes, 'Bewertung', 'Bewertungen') : 'Noch keine Bewertung')),
          h('div.offer', h('div.between', price(s.price), d.bought ? h('span.tag.answered', 'Gekauft') : member() && !d.mine && s.price ? h('small', `Dein Guthaben: ${taler(app.user.coins)}`) : null), d.access ? button('Herunterladen', grab, 'big', 'download') : button(`Für ${taler(s.price)} kaufen`, buy, 'big yellow', 'bag')),
          m.commands && h('p.note.warn', 'Enthält Befehls- oder Konstruktionsblöcke. Sie können in deiner Welt Befehle ausführen. Lade es nur in eine Testwelt, wenn du der Quelle nicht vertraust.'),
          !d.mine && d.loaded && h('div.field', h('span.label', d.rating ? 'Deine Bewertung' : 'Wie findest du den Bau?'), h('div.rate', [1, 2, 3, 4, 5].map((n) => h('button', { type: 'button', class: n <= d.rating ? 'on' : '', 'aria-label': pl(n, 'Stern', 'Sterne'), onclick: run(async () => { await post(`/api/schematics/${s.id}/rating`, { stars: n }); toast('Danke für deine Bewertung.'); start(); }) }, icon('star', 28))))),
          h('p.desc', s.description), h('dl.facts', facts.map(([k, v]) => h('div', h('dt', k), h('dd', v)))),
          h('div.row', d.mine && h('a.btn.ghost.small', { href: '/angebote/' + s.id }, icon('edit', 18), 'Bearbeiten'), (d.mine || app.user?.role === 'admin') && button('Löschen', async () => { if (await remove(s)) go(K.base); }, 'red small'), app.user?.role === 'admin' && button(s.hidden ? 'Wieder einblenden' : 'Ausblenden', async () => { await post('/api/admin/schematics/' + s.id, { hidden: !s.hidden }); start(); }, 'ghost small'), !d.mine && button('Melden', () => go('/support', { report: `${K.one} ${s.id}: ${s.title}` }), 'ghost small', 'flag'))),
        h('div.mats', h('h2', 'Materialliste'), h('ul', m.list.map(([n, k]) => h('li', h('i', { style: { background: blockColor(n) } }), h('span', n.replace(/_/g, ' ')), h('b', k.toLocaleString('de-DE'))))), m.kinds > m.list.length && h('p.muted', `Dazu ${pl(m.kinds - m.list.length, 'weitere Blockart', 'weitere Blockarten')}.`)))];
  });
  start(); return { title: KIND[kind].one, el, dispose: () => viewer?.dispose() };
};
export const schematic = product('schematic'), mapArt = product('mapart');
async function remove(s) {
  if (!(await ask(`„${s.title}“ löschen?`, 'Das Angebot verschwindet aus dem Marktplatz. Wer es schon gekauft hat, kann es weiter herunterladen.', 'Löschen'))) return false;
  await api('DELETE', '/api/schematics/' + s.id); toast('Gelöscht.'); return true;
}

/* ---------- Hochladen und Bearbeiten ---------- */
const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(new Error('Die Datei ließ sich nicht lesen.')); r.readAsDataURL(blob); });
/** Verkleinert ein Bild auf höchstens 1600 Pixel und speichert es neu. Dabei verschwinden auch Aufnahmeort und Kameradaten. */
async function shrink(f) {
  const no = () => { throw new Error(`„${f.name}“ ist kein lesbares Bild. Es gehen PNG, JPEG und WebP.`); }; if (!/^image\/(png|jpeg|webp)$/.test(f.type)) no();
  const im = await createImageBitmap(f).catch(no), k = Math.min(1, 1600 / Math.max(im.width, im.height)), c = h('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); im.close();
  for (const q of [0.88, 0.75, 0.6, 0.4]) { const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', q)); if (b.size <= 1e6) return base64(b); } return no();
}
function editor(kind, was) {
  const K = KIND[kind]; let file = null, pics = (was?.images ?? []).map((key) => ({ key }));
  const title = h('input', { required: true, minlength: 3, maxlength: 60, value: was?.title }), desc = h('textarea', { required: true, rows: 6, minlength: 10, maxlength: 1500 }), cat = h('select', options(Object.entries(K.cats), was?.category)), list = [...new Set([...(was?.mc_version ? [was.mc_version] : []), ...VERSIONS])], ver = h('select', options([['', 'Keine Angabe'], ...list.map((v) => [v, v])], was?.mc_version ?? '')), cost = h('input', { type: 'number', min: 0, max: 100000, step: 1, required: true, inputmode: 'numeric', value: String(was?.price ?? 0) }), own = h('input', { type: 'checkbox', required: true }); desc.value = was?.description ?? '';
  const zone = (inp, take, ic, name, hint) => { const d = h('label.drop', { ondragover: (e) => { e.preventDefault(); d.classList.add('over'); }, ondragleave: () => d.classList.remove('over'), ondrop: (e) => { e.preventDefault(); d.classList.remove('over'); take([...e.dataTransfer.files]); } }, inp, icon(ic, 36), name, h('small', hint)); return d; };
  const name = h('span', 'Baudatei auswählen oder hierher ziehen'), inp = h('input', { type: 'file', id: 'baudatei', accept: '.schem,.schematic,.litematic,.nbt', onchange: () => take([...inp.files]) });
  const take = ([f]) => { if (!f) return; if (!/\.(schem|schematic|litematic|nbt)$/i.test(f.name)) return oops(new Error('Bitte wähle eine .schem-, .schematic-, .litematic- oder .nbt-Datei.')); if (f.size > 4 * 1024 * 1024) return oops(new Error('Die Datei darf höchstens 4 MB groß sein.')); file = f; name.textContent = `${f.name} (${bytes(f.size)})`; drop.classList.add('has'); if (!title.value) title.value = f.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 60); };
  const drop = zone(inp, take, kind === 'mapart' ? 'map' : 'market', name, `.schem, .schematic, .litematic oder .nbt, höchstens 4 MB.${kind === 'mapart' ? ' Mindestens 128 × 128 Blöcke.' : ''}`);
  const row = h('div.pics'), pinp = h('input', { type: 'file', id: 'bilder', multiple: true, accept: 'image/png,image/jpeg,image/webp', onchange: () => addPics([...pinp.files]) });
  const addPics = async (fs) => { for (const f of fs) { if (pics.length >= 4) { oops(new Error('Es gehen höchstens vier Bilder.')); break; } try { pics.push({ data: await shrink(f) }); } catch (e) { oops(e); } drawPics(); } pinp.value = ''; };
  const drawPics = () => fill(row, pics.map((p, i) => h('div.picbox', h('img', { src: p.key ? '/api/images/' + p.key : 'data:image/jpeg;base64,' + p.data, alt: `Bild ${i + 1}` }), i === 0 ? h('span.badge', 'Titelbild') : h('button.badge', { type: 'button', onclick: () => { pics.unshift(...pics.splice(i, 1)); drawPics(); } }, 'Als Titelbild'), h('button.bare', { type: 'button', 'aria-label': `Bild ${i + 1} entfernen`, onclick: () => { pics.splice(i, 1); drawPics(); } }, icon('x', 18))))); drawPics();
  const data = () => { if (!/^\d+$/.test(cost.value)) throw new Error('Der Preis ist eine ganze Zahl. 0 heißt kostenlos.'); return { title: title.value, description: desc.value, category: cat.value, version: ver.value, price: Number(cost.value) }; };
  return h('form.stack.card', { onsubmit: run(async (e) => {
    e.preventDefault();
    if (was) { await api('PATCH', '/api/schematics/' + was.id, { ...data(), images: pics.map((p) => (p.key ? { key: p.key } : p.data)) }); toast('Änderungen gespeichert.'); return go(link(was)); }
    if (!file) throw new Error('Wähle zuerst eine Baudatei aus.'); const r = await post('/api/schematics', { ...data(), kind, own: own.checked, file: await base64(file), images: pics.map((p) => p.data) }); toast('Dein Angebot ist veröffentlicht.', { kind: 'gold' }); go(link(r));
  }) }, !was && drop, field('Titel', title), field('Beschreibung', desc, kind === 'mapart' ? 'Was ist zu sehen? Braucht man bestimmte Blöcke oder eine Unterlage?' : 'Was ist drin, was sollte man vor dem Einsetzen wissen?'), h('div.two', field('Kategorie', cat), field('Minecraft-Version', ver)),
  field('Preis in Talern', cost, '0 heißt kostenlos. Verkaufst du etwas, landet der volle Preis auf deinem Guthaben.'), h('div.field', h('span.label', 'Vorschaubilder (optional)'), row, zone(pinp, addPics, 'image', h('span', 'Bilder auswählen oder hierher ziehen'), 'Bis zu vier. Ohne Bild zeigen wir eine Vorschau aus deiner Datei.')),
  !was && h('label.check', own, h('span', 'Ich habe das selbst gebaut oder darf es veröffentlichen. Andere dürfen es herunterladen und in ihren Welten verwenden.')), h('div.row', h('button.btn.big', { type: 'submit' }, was ? 'Änderungen speichern' : 'Veröffentlichen'), was && h('a.btn.ghost.big', { href: '/angebote' }, 'Abbrechen')));
}
const publish = (kind) => () => {
  if (!member()) return { title: 'Hochladen', el: needLogin('Dann kannst du eigene Bauten veröffentlichen und verkaufen.') };
  return { title: KIND[kind].add, el: h('section.page.narrow', h('h1', KIND[kind].add), h('nav.seg.kinds', { 'aria-label': 'Was möchtest du hochladen?' }, Object.entries(KIND).map(([k, K]) => h('a', { href: K.base + '/neu', 'aria-current': k === kind ? 'page' : null }, K.one))), editor(kind)) };
};
export const upload = publish('schematic'), uploadMap = publish('mapart');
export function edit({ id }) {
  if (!member()) return { title: 'Bearbeiten', el: needLogin('Dann kannst du deine Angebote bearbeiten.') }; const el = h('section.page.narrow');
  load(el, () => get('/api/schematics/' + encodeURIComponent(id)).then((d) => { if (!d.mine) throw Object.assign(new Error('Das ist nicht dein Angebot.'), { status: 404 }); return d; }), (d) => [h('h1', 'Angebot bearbeiten'), h('p.lead', 'Die Baudatei selbst bleibt gleich. Für eine neue Fassung lädst du ein neues Angebot hoch.'), editor(d.item.kind, d.item)]); return { title: 'Angebot bearbeiten', el };
}

/* ---------- Eigene Angebote und Käufe ---------- */
const mineTabs = (here) => h('nav.seg.kinds', { 'aria-label': 'Mein Marktplatz' }, [['/angebote', 'Meine Angebote'], ['/einkaeufe', 'Käufe und Taler']].map(([l, t]) => h('a', { href: l, 'aria-current': l === here ? 'page' : null }, t)));
const figures = (list) => h('dl.figures', list.map(([k, v]) => h('div', h('dt', k), h('dd', v))));
export function listings() {
  if (!member()) return { title: 'Meine Angebote', el: needLogin('Dann siehst du deine Angebote und Verkäufe.') }; const body = h('div');
  const start = () => load(body, () => get('/api/market/listings'), (d) => [figures([['Angebote', d.items.length], ['Verkäufe', d.totals.sales.toLocaleString('de-DE')], ['Eingenommen', taler(d.totals.revenue)]]),
    d.items.length ? h('ul.manage', d.items.map((s) => h('li', h('a.thumb', { href: link(s), tabindex: -1, 'aria-hidden': 'true' }, cover(s)), h('div', h('a', { href: link(s) }, h('b', s.title)), h('small', `${KIND[s.kind].one}, ${catName(s)}, ${ago(s.created_at)}`), h('div.row', s.hidden ? h('span.tag.open', 'Vom Team ausgeblendet') : h('span.tag', { class: s.state === 'active' ? 'answered' : 'open' }, s.state === 'active' ? 'Im Marktplatz' : 'Pausiert'), price(s.price))),
      h('small.nums', h('span', pl(s.downloads, 'Download', 'Downloads')), h('span', pl(s.sales, 'Verkauf', 'Verkäufe')), h('span', `${taler(s.revenue)} eingenommen`)),
      h('div.row', h('a.btn.ghost.small', { href: '/angebote/' + s.id }, 'Bearbeiten'), button(s.state === 'active' ? 'Pausieren' : 'Wieder anbieten', async () => { await api('PATCH', '/api/schematics/' + s.id, { state: s.state === 'active' ? 'paused' : 'active' }); start(); }, 'ghost small'), button('Löschen', async () => { if (await remove(s)) start(); }, 'red small'))))) : empty('Du bietest noch nichts an', 'Lade einen Bau oder ein Map Art hoch und leg selbst den Preis fest.', h('div.row', h('a.btn', { href: '/marktplatz/neu' }, 'Schematic hochladen'), h('a.btn.ghost', { href: '/map-arts/neu' }, 'Map Art hochladen')))]);
  start(); return { title: 'Meine Angebote', el: h('section.page.wide', h('div.between', h('h1', 'Meine Angebote'), h('a.btn', { href: '/marktplatz/neu' }, icon('plus', 20), 'Neues Angebot')), mineTabs('/angebote'), body) };
}
const WHY = { win: (l) => `Sieg in ${l}`, sale: (l) => `Verkauft: ${l}`, buy: (l) => `Gekauft: ${l}` };
export function purchases() {
  if (!member()) return { title: 'Käufe und Taler', el: needLogin('Dann siehst du dein Guthaben und deine Käufe.') }; const body = h('div');
  load(body, () => get('/api/market/purchases'), (d) => [figures([['Guthaben', taler(d.coins)], ['Käufe', d.items.length]]), h('div.split', h('div', h('h2', 'Gekauft'), d.items.length ? h('ul.manage.short', d.items.map((s) => h('li', h('a.thumb', { href: link(s), tabindex: -1, 'aria-hidden': 'true' }, cover(s)), h('div', h('a', { href: link(s) }, h('b', s.title)), h('small', `von ${s.author.name}, ${taler(s.paid)}, ${ago(s.bought_at)}`)), button('Herunterladen', () => download(s), 'small', 'download')))) : empty('Noch nichts gekauft', 'Was du kaufst, bleibt hier dauerhaft abrufbar.', h('a.btn', { href: '/marktplatz' }, 'Zum Marktplatz'))),
    h('div', h('h2', 'Buchungen'), d.log.length ? h('ul.log', d.log.map((x) => h('li', h('span', WHY[x.reason]?.(x.label) ?? x.reason, h('small', ago(x.created_at))), h('b', { class: x.delta > 0 ? 'plus' : '' }, `${x.delta > 0 ? '+' : '−'}${Math.abs(x.delta).toLocaleString('de-DE')}`)))) : null, h('p.muted', 'Taler bekommst du zum Start, für jeden Sieg in offenen Räumen oder bei der Gegnersuche (20 Taler) und für Verkäufe. Mit echtem Geld haben sie nichts zu tun.')))]);
  return { title: 'Käufe und Taler', el: h('section.page.wide', h('h1', 'Käufe und Taler'), mineTabs('/einkaeufe'), body) };
}
