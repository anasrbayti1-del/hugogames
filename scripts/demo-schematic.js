// Schreibt ein kleines Beispielhaus als .schem, praktisch zum Ausprobieren des Marktplatzes: node scripts/demo-schematic.js haus.schem
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const W = 17, H = 15, L = 15, pal = ['air', 'grass_block', 'stone_bricks', 'spruce_log', 'white_terracotta', 'dark_oak_planks', 'glass_pane', 'oak_leaves', 'dirt_path', 'spruce_planks', 'lantern', 'bricks', 'poppy'];
const d = Buffer.alloc(W * H * L), set = (x, y, z, b) => { if (x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < L) d[y * W * L + z * W + x] = b; };
for (let x = 0; x < W; x++) for (let z = 0; z < L; z++) set(x, 0, z, 1);
for (let x = 3; x <= 13; x++) for (let z = 3; z <= 10; z++) for (let y = 1; y <= 6; y++) { const e = x === 3 || x === 13 || z === 3 || z === 10; if (!e) continue; const c = (x === 3 || x === 13 || x === 8) && (z === 3 || z === 10); set(x, y, z, y === 1 ? 2 : c || y === 4 ? 3 : 4); }
for (const x of [5, 6, 10, 11]) for (const y of [2, 3, 5, 6]) { set(x, y, 10, 6); set(x, y, 3, 6); }
for (const z of [5, 6, 8]) for (const y of [2, 3]) { set(3, y, z, 6); set(13, y, z, 6); }
for (let i = 0; i < 6; i++) for (let x = 2; x <= 14; x++) { set(x, 6 + i, 2 + i, 5); set(x, 6 + i, 11 - i, 5); if (x === 3 || x === 13) for (let z = 3 + i; z <= 10 - i; z++) set(x, 7 + i, z, 4); }
for (let y = 7; y < 14; y++) set(11, y, 5, 11);
for (let y = 1; y <= 2; y++) set(8, y, 10, 9); for (let z = 11; z < L; z++) { set(8, 0, z, 8); set(7, 0, z, 8); } set(6, 3, 11, 10);
for (let y = 1; y < 4; y++) set(1, y, 13, 3); for (let x = -1; x <= 1; x++) for (let y = 4; y < 7; y++) for (let z = -1; z <= 1; z++) set(1 + x, y, 13 + z, 7); for (const x of [4, 5, 11, 12]) set(x, 1, 12, 12);
const S = (s) => { const x = Buffer.from(s), l = Buffer.alloc(2); l.writeUInt16BE(x.length); return Buffer.concat([l, x]); }, I = (n) => { const x = Buffer.alloc(4); x.writeInt32BE(n); return x; }, Sh = (n) => { const x = Buffer.alloc(2); x.writeInt16BE(n); return x; }, T = (t, n, v) => Buffer.concat([Buffer.from([t]), S(n), v]), C = (...x) => Buffer.concat([...x, Buffer.from([0])]);
writeFileSync(process.argv[2] || 'haus.schem', gzipSync(T(10, 'Schematic', C(T(3, 'Version', I(2)), T(3, 'DataVersion', I(3953)), T(2, 'Width', Sh(W)), T(2, 'Height', Sh(H)), T(2, 'Length', Sh(L)), T(3, 'PaletteMax', I(pal.length)), T(10, 'Palette', C(...pal.map((p, i) => T(3, 'minecraft:' + p, I(i))))), T(7, 'BlockData', Buffer.concat([I(d.length), d]))))));
