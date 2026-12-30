// Startet HugoGames mit Beispielinhalten in einem eigenen Ordner (data-demo). Die echte Datenbank bleibt unberührt: npm run demo
import { spawn } from 'node:child_process';
import { gzipSync } from 'node:zlib';

const PORT = process.env.PORT || 3100, O = `http://localhost:${PORT}`, PASS = 'nur zum Ausprobieren 1';
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.js'], { stdio: 'inherit', env: { ...process.env, PORT, PUBLIC_ORIGIN: O, DATA_DIR: process.env.DEMO_DIR || './data-demo' } });
process.on('SIGINT', () => server.kill('SIGINT')); process.on('SIGTERM', () => server.kill('SIGTERM')); server.on('exit', (c) => process.exit(c ?? 0));

/* ---------- Schematic schreiben ---------- */
const S = (s) => { const x = Buffer.from(s), l = Buffer.alloc(2); l.writeUInt16BE(x.length); return Buffer.concat([l, x]); }, I = (n) => { const x = Buffer.alloc(4); x.writeInt32BE(n); return x; }, H = (n) => { const x = Buffer.alloc(2); x.writeInt16BE(n); return x; };
const T = (t, n, v) => Buffer.concat([Buffer.from([t]), S(n), v]), C = (...x) => Buffer.concat([...x, Buffer.from([0])]);
function build(w, h, l, draw) {
  const d = Buffer.alloc(w * h * l), pal = ['air'], set = (x, y, z, b) => { if (x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= l) return; let i = pal.indexOf(b); if (i < 0) i = pal.push(b) - 1; d[y * w * l + z * w + x] = i; };
  draw(set, (x0, y0, z0, x1, y1, z1, b) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) set(x, y, z, typeof b === 'function' ? b(x, y, z) : b); });
  return gzipSync(T(10, 'Schematic', C(T(3, 'Version', I(2)), T(2, 'Width', H(w)), T(2, 'Height', H(h)), T(2, 'Length', H(l)), T(10, 'Palette', C(...pal.map((p, i) => T(3, 'minecraft:' + p, I(i))))), T(7, 'BlockData', Buffer.concat([I(d.length), d]))))).toString('base64');
}
const house = (wall, beam, roof) => build(17, 15, 15, (set, box) => {
  box(0, 0, 0, 16, 0, 14, 'grass_block'); box(3, 1, 3, 13, 6, 10, (x, y, z) => (x > 3 && x < 13 && z > 3 && z < 10 ? 'air' : y === 1 ? 'stone_bricks' : (x === 3 || x === 13 || x === 8) && (z === 3 || z === 10) || y === 4 ? beam : wall));
  for (const x of [5, 6, 10, 11]) for (const y of [2, 3, 5, 6]) { set(x, y, 10, 'glass_pane'); set(x, y, 3, 'glass_pane'); }
  for (let i = 0; i < 6; i++) { box(2, 6 + i, 2 + i, 14, 6 + i, 2 + i, roof); box(2, 6 + i, 11 - i, 14, 6 + i, 11 - i, roof); for (const x of [3, 13]) box(x, 7 + i, 3 + i, x, 7 + i, 10 - i, wall); }
  box(11, 7, 5, 11, 13, 5, 'bricks'); box(8, 1, 10, 8, 2, 10, 'spruce_planks'); box(7, 0, 11, 8, 0, 14, 'dirt_path'); box(1, 1, 13, 1, 3, 13, 'oak_log'); box(0, 4, 12, 2, 6, 14, 'oak_leaves');
});
const tower = build(15, 28, 15, (set, box) => {
  box(0, 0, 0, 14, 0, 14, 'grass_block'); const ring = (r, y, b) => { for (let x = 0; x < 15; x++) for (let z = 0; z < 15; z++) { const d = Math.hypot(x - 7, z - 7); if (d <= r && d > r - 1.2) set(x, y, z, typeof b === 'function' ? b(x, z) : b); } };
  for (let y = 1; y < 20; y++) ring(4.6, y, (x, z) => (y % 6 === 4 && (x === 7 || z === 7) ? 'glowstone' : (x * 7 + y * 13 + z * 5) % 6 === 0 ? 'mossy_cobblestone' : 'stone_bricks'));
  for (let y = 20; y < 23; y++) ring(5.8, y, (x, z) => (y < 22 || (x + z) % 2 ? 'stone_bricks' : 'air')); for (let i = 0; i < 6; i++) ring(4.6 - i * 0.8, 22 + i, 'dark_oak_planks'); box(7, 1, 11, 7, 2, 12, 'oak_planks');
});
const farm = build(21, 9, 21, (set, box) => {
  box(0, 0, 0, 20, 0, 20, 'grass_block'); box(2, 0, 2, 18, 0, 12, (x, y, z) => (z === 7 ? 'water' : 'dirt')); box(2, 1, 2, 18, 1, 12, (x, y, z) => (z === 7 ? 'air' : ['hay_block', 'pumpkin', 'melon', 'hay_block'][Math.floor((x - 2) / 5)]));
  box(1, 1, 1, 19, 1, 13, (x, y, z) => (x === 1 || x === 19 || z === 1 || z === 13 ? 'oak_fence' : null) ?? (z === 7 ? 'air' : ['hay_block', 'pumpkin', 'melon', 'hay_block'][Math.floor((x - 2) / 5)]));
  box(7, 1, 15, 14, 4, 19, (x, y, z) => (x === 7 || x === 14 || z === 15 || z === 19 ? 'red_wool' : 'air')); for (let i = 0; i < 4; i++) box(6 + i, 5 + i, 14, 15 - i, 5 + i, 20, 'spruce_planks'); box(10, 1, 15, 11, 3, 15, 'white_wool');
});
const gate = build(25, 16, 9, (set, box) => {
  box(0, 0, 0, 24, 0, 8, 'grass_block'); box(0, 1, 3, 24, 8, 5, (x, y) => ((x * 3 + y * 11) % 7 ? 'stone_bricks' : 'cobblestone')); for (const x of [4, 14]) { box(x, 1, 1, x + 6, 11, 7, 'stone_bricks'); box(x - 1, 12, 0, x + 7, 12, 8, (a, y, b) => ((a + b) % 2 ? 'stone_bricks' : 'air')); box(x + 3, 6, 7, x + 3, 7, 7, 'glowstone'); }
  box(11, 1, 3, 13, 5, 5, 'air'); box(11, 6, 3, 13, 6, 5, 'dark_oak_planks'); for (let x = 0; x < 25; x += 2) set(x, 9, 5, 'stone_bricks'); box(6, 9, 8, 8, 11, 8, 'red_wool'); box(16, 9, 8, 18, 11, 8, 'red_wool');
});
const lab = build(17, 7, 13, (set, box) => {
  box(0, 0, 0, 16, 0, 12, 'white_concrete'); box(1, 1, 1, 15, 1, 11, (x, y, z) => ((x * z) % 5 === 1 ? 'redstone_block' : x % 4 === 0 ? 'iron_block' : 'air')); box(0, 1, 0, 0, 5, 12, 'gray_concrete'); box(0, 1, 0, 16, 5, 0, (x, y) => (y === 3 ? 'light_blue_stained_glass' : 'gray_concrete')); box(6, 2, 5, 10, 4, 8, 'iron_block'); box(7, 5, 6, 9, 5, 7, 'gold_block');
});
const tree = build(17, 19, 17, (set, box) => {
  box(0, 0, 0, 16, 0, 16, 'grass_block'); box(7, 1, 7, 9, 11, 9, (x, y, z) => (y < 4 || (x === 8 && z === 8) || (x + z) % 2 ? 'cherry_log' : 'air')); for (let y = 8; y < 19; y++) for (let x = 0; x < 17; x++) for (let z = 0; z < 17; z++) if (Math.hypot(x - 8, (y - 13) * 1.35, z - 8) + ((x * 7 + z * 13 + y * 5) % 5) * 0.4 < 8) set(x, y, z, 'cherry_leaves');
});

/* ---------- Map Arts: gemalte Motive, 128 x 128 ---------- */
const map = (f) => build(128, 1, 128, (set) => { for (let z = 0; z < 128; z++) for (let x = 0; x < 128; x++) set(x, 0, z, f(x, z) + '_wool'); });
const sprite = (rows, key, bg) => map((x, z) => { const s = Math.floor(128 / rows.length); return key[rows[Math.min(rows.length - 1, Math.floor(z / s))]?.[Math.floor(x / s)]] ?? bg(x, z); });
const check = (a, b) => (x, z) => ((x >> 4) + (z >> 4)) % 2 ? a : b;
const sunset = map((x, z) => { const hill = 84 + Math.sin(x / 15) * 9 + Math.sin(x / 6) * 3, far = 70 + Math.sin(x / 11 + 2) * 8; if (z > hill) return (x * 5 + z * 3) % 11 ? 'green' : 'lime'; if (z > far) return 'purple'; if (Math.hypot(x - 82, z - 56) < 17) return 'yellow'; const d = z + ((x * 7 + z * 11) % 9); return d < 22 ? 'blue' : d < 38 ? 'purple' : d < 52 ? 'magenta' : d < 64 ? 'pink' : 'orange'; });
const heart = sprite(['................', '................', '...kkk....kkk...', '..krrrk..krrrk..', '.krwwrrkkrrrrrk.', '.krwrrrrrrrrrrk.', '.krrrrrrrrrrrrk.', '.krrrrrrrrrrrrk.', '..krrrrrrrrrrk..', '...krrrrrrrrk...', '....krrrrrrk....', '.....krrrrk.....', '......krrk......', '.......kk.......', '................', '................'], { k: 'black', r: 'red', w: 'white' }, check('light_blue', 'cyan'));
const shroom = sprite(['................', '.....kkkkkk.....', '...kkrrwwrrkk...', '..krrrwwwwrrrk..', '..kwwrwwwwrwwk..', '.kwwwwrwwrwwwwk.', '.kwwwwrrrrwwwwk.', '.krwwrrrrrrwwrk.', '.krrrkkkkkkrrrk.', '..kkkwkwwkwkkk..', '...kwwkwwkwwk...', '...kwwwwwwwwk...', '....kwwwwwwk....', '.....kkkkkk.....', '................', '................'], { k: 'black', r: 'red', w: 'white' }, check('lime', 'green'));
const sword = sprite(['................', '............kkk.', '...........kcck.', '..........kclck.', '.........kclck..', '........kclck...', '.......kclck....', '..kk..kclck.....', '..kbkkclck......', '...kbkck........', '...kkbk.........', '..knkkbk........', '.knk..kk........', '.kk.............', '................', '................'], { k: 'black', c: 'cyan', l: 'light_blue', b: 'cyan', n: 'brown' }, check('gray', 'light_gray'));
const waves = map((x, z) => ['blue', 'cyan', 'light_blue', 'white', 'light_blue', 'cyan'][Math.floor((Math.hypot(x - 64, z - 64) + Math.sin(Math.atan2(z - 64, x - 64) * 6) * 9 + 200) / 7) % 6]);

/* ---------- Einspielen ---------- */
async function api(cookie, method, path, body) { const r = await fetch(O + path, { method, headers: { Origin: O, Cookie: cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }), d = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.arrayBuffer(); if (!r.ok) throw new Error(`${path}: ${d.error}`); return { d, cookie: r.headers.get('set-cookie')?.split(';')[0] }; }
async function seed() {
  for (let i = 0; ; i++) { try { if ((await fetch(O + '/api/health')).ok) break; } catch { /* startet noch */ } if (i > 80) throw new Error('Der Server startet nicht.'); await new Promise((r) => setTimeout(r, 100)); }
  if ((await api('', 'GET', '/api/schematics')).d.items.length) return;
  const who = {}; for (const n of ['Demo_Lina', 'Demo_Mats', 'Demo_Yara', 'Demo_Ole']) who[n] = (await api('', 'POST', '/api/auth/register', { username: n, password: PASS, age: true, terms: true })).cookie;
  const items = [
    ['Demo_Lina', 'schematic', 'Fachwerkhaus am Weg', 'Kleines Haus mit zwei Etagen, Schornstein und Vorgarten.', 'haus', '1.21.4', 0, house('white_terracotta', 'spruce_log', 'dark_oak_planks')], ['Demo_Mats', 'schematic', 'Wachturm mit Moos', 'Runder Turm mit Zinnen und Beleuchtung innen.', 'burg', '1.21.1', 120, tower],
    ['Demo_Yara', 'schematic', 'Hof mit Scheune', 'Drei Felder, Bewässerung in der Mitte und eine rote Scheune.', 'farm', '1.20.4', 40, farm], ['Demo_Mats', 'schematic', 'Stadttor', 'Doppelturm mit Durchgang, passt an jede Mauer mit acht Blöcken Höhe.', 'mittelalter', '1.21.4', 180, gate],
    ['Demo_Ole', 'schematic', 'Labor in Rot und Eisen', 'Heller Raum für kompakte Schaltungen.', 'redstone', '1.21.10', 60, lab], ['Demo_Yara', 'schematic', 'Großer Kirschbaum', 'Von Hand gesetzte Krone, gut als Mittelpunkt für einen Platz.', 'natur', '1.21.4', 0, tree], ['Demo_Lina', 'schematic', 'Strandhaus', 'Dieselbe Grundform in hellem Holz mit Sandton.', 'haus', '1.21.10', 75, house('sandstone', 'birch_log', 'bricks')],
    ['Demo_Ole', 'mapart', 'Abendrot', 'Sonnenuntergang über Hügeln, eine Karte groß.', 'natur', '1.21.4', 90, sunset], ['Demo_Lina', 'mapart', 'Pixelherz', 'Ein Herz auf Kachelmuster.', 'gaming', '1.21.4', 0, heart], ['Demo_Yara', 'mapart', 'Roter Pilz', 'Pilz im Stil alter Spiele.', 'gaming', '1.20.1', 45, shroom], ['Demo_Mats', 'mapart', 'Schwert', 'Blaues Schwert vor grauen Kacheln.', 'gaming', '1.21.1', 60, sword], ['Demo_Ole', 'mapart', 'Wasserringe', 'Wellenmuster aus sechs Farben.', 'muster', '1.21.10', 25, waves],
  ];
  const ids = []; for (const [n, kind, title, description, category, version, price, file] of items) ids.push([(await api(who[n], 'POST', '/api/schematics', { kind, title, description, category, version, price, own: true, file })).d.id, n, price]);
  for (const [k, buyers] of [[0, ['Demo_Mats', 'Demo_Yara', 'Demo_Ole']], [1, ['Demo_Lina', 'Demo_Yara']], [5, ['Demo_Mats', 'Demo_Lina']], [7, ['Demo_Lina']], [8, ['Demo_Ole', 'Demo_Mats']]]) for (const [j, b] of buyers.entries()) { const [id, , price] = ids[k]; if (price) await api(who[b], 'POST', `/api/schematics/${id}/buy`, { price }); await api(who[b], 'GET', `/api/schematics/${id}/file`); await api(who[b], 'POST', `/api/schematics/${id}/rating`, { stars: 5 - ((k + j) % 2) }); }
}
seed().then(() => console.log(`\nDemo läuft auf ${O}\nAnmelden zum Beispiel als Demo_Lina mit dem Passwort: ${PASS}\nBeenden mit Strg+C`)).catch((e) => { console.error('Beispielinhalte:', e.message); server.kill(); });
