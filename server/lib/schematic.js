// Macht aus .schem, .schematic, .litematic und .nbt ein einheitliches Blockmodell.
import { parseNbt } from './nbt.js';

const AIR = /^(minecraft:)?(air|cave_air|void_air|structure_void)$/;
const COMMAND = /command_block|structure_block|jigsaw|command_block_minecart/;
const LEGACY = { 0: 'air', 1: 'stone', 2: 'grass_block', 3: 'dirt', 4: 'cobblestone', 5: 'oak_planks', 7: 'bedrock', 8: 'water', 9: 'water', 10: 'lava', 11: 'lava', 12: 'sand', 13: 'gravel', 14: 'gold_ore', 15: 'iron_ore', 16: 'coal_ore', 17: 'oak_log', 18: 'oak_leaves', 20: 'glass', 22: 'lapis_block', 24: 'sandstone', 35: 'white_wool', 41: 'gold_block', 42: 'iron_block', 43: 'stone_slab', 44: 'stone_slab', 45: 'bricks', 47: 'bookshelf', 48: 'mossy_cobblestone', 49: 'obsidian', 50: 'torch', 53: 'oak_stairs', 54: 'chest', 57: 'diamond_block', 67: 'cobblestone_stairs', 79: 'ice', 80: 'snow_block', 82: 'clay', 85: 'oak_fence', 87: 'netherrack', 89: 'glowstone', 95: 'white_stained_glass', 98: 'stone_bricks', 102: 'glass_pane', 109: 'stone_brick_stairs', 112: 'nether_bricks', 125: 'oak_slab', 126: 'oak_slab', 133: 'emerald_block', 137: 'command_block', 152: 'redstone_block', 155: 'quartz_block', 156: 'quartz_stairs', 159: 'white_terracotta', 161: 'acacia_leaves', 162: 'acacia_log', 168: 'prismarine', 169: 'sea_lantern', 172: 'terracotta', 173: 'coal_block', 179: 'red_sandstone', 251: 'white_concrete' };
const DYE = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
const bad = (m) => { throw Object.assign(new Error(m), { user: true }); };
const num = (v) => (typeof v === 'number' ? v : bad('In der Datei fehlt die Größenangabe.'));
const name = (s) => String(s).replace(/\[.*$/, '').replace(/^minecraft:/, '').slice(0, 80);

function grid(w, h, l) {
  if (!(w > 0 && h > 0 && l > 0) || w > 1024 || h > 512 || l > 1024 || w * h * l > 16e6) bad('Der Bau ist zu groß. Erlaubt sind höchstens 16 Millionen Blöcke Rauminhalt.');
  return { w, h, l, names: ['air'], data: new Uint16Array(w * h * l), index: new Map([['air', 0]]) };
}
function id(g, n) { n = AIR.test(n) ? 'air' : name(n); let i = g.index.get(n); if (i === undefined) { i = g.names.length; if (i > 65000) bad('Zu viele Blockarten.'); g.names.push(n); g.index.set(n, i); } return i; }

function sponge(root) {
  const box = root.get('Blocks') instanceof Map ? root.get('Blocks') : root;
  const pal = box.get('Palette'), raw = box.get('Data') instanceof Uint8Array && box !== root ? box.get('Data') : root.get('BlockData');
  if (!(pal instanceof Map) || !raw) bad('Die Datei enthält keine lesbaren Blöcke.');
  const g = grid(num(root.get('Width')) & 0xffff, num(root.get('Height')) & 0xffff, num(root.get('Length')) & 0xffff), map = new Map([...pal].map(([k, v]) => [v, id(g, k)]));
  for (let p = 0, i = 0; i < g.data.length; i++) { let v = 0, s = 0, b; do { if (p >= raw.length || s > 28) bad('Die Blockdaten sind unvollständig.'); b = raw[p++]; v |= (b & 127) << s; s += 7; } while (b & 128); g.data[i] = map.get(v) ?? 0; }
  return g;
}
function mcedit(root) {
  const b = root.get('Blocks'), d = root.get('Data'), g = grid(num(root.get('Width')), num(root.get('Height')), num(root.get('Length')));
  if (!(b instanceof Uint8Array) || b.length < g.data.length) bad('Die Blockdaten sind unvollständig.');
  for (let i = 0; i < g.data.length; i++) { let n = LEGACY[b[i]] ?? `alter_block_${b[i]}`; if ([35, 95, 159, 251].includes(b[i])) n = n.replace('white', DYE[(d?.[i] ?? 0) & 15]); g.data[i] = id(g, n); }
  return g;
}
function litematic(root) {
  const regs = [...root.get('Regions').values()].map((r) => {
    const s = ['x', 'y', 'z'].map((k) => num(r.get('Size')?.get(k))), o = ['x', 'y', 'z'].map((k) => num(r.get('Position')?.get(k)));
    return { a: s.map(Math.abs), o: o.map((v, i) => (s[i] < 0 ? v + s[i] + 1 : v)), pal: r.get('BlockStatePalette'), st: r.get('BlockStates') };
  });
  if (!regs.length || regs.length > 64) bad('Die Datei enthält keine lesbaren Bereiche.');
  const lo = [0, 1, 2].map((i) => Math.min(...regs.map((r) => r.o[i]))), hi = [0, 1, 2].map((i) => Math.max(...regs.map((r) => r.o[i] + r.a[i]))), g = grid(...hi.map((v, i) => v - lo[i]));
  let sum = 0;
  for (const { a, o, pal, st } of regs) {
    if (!Array.isArray(pal) || !(st instanceof BigUint64Array)) bad('Die Datei enthält keine lesbaren Blöcke.');
    if ((sum += a[0] * a[1] * a[2]) > 16e6) bad('Der Bau ist zu groß.');
    const map = pal.map((p) => id(g, p.get('Name'))), bits = Math.max(2, Math.ceil(Math.log2(pal.length || 1))), mask = 2 ** bits - 1;
    const u = new Uint32Array(st.buffer, st.byteOffset, st.length * 2); // zwei 32-Bit-Hälften, niedrige zuerst
    if (Math.ceil((a[0] * a[1] * a[2] * bits) / 64) > st.length) bad('Die Blockdaten sind unvollständig.');
    let i = 0;
    for (let y = 0; y < a[1]; y++) for (let z = 0; z < a[2]; z++) for (let x = 0; x < a[0]; x++, i++) {
      const bit = i * bits, w = Math.floor(bit / 32), s = bit % 32;
      let v = u[w] >>> s; if (s + bits > 32) v |= u[w + 1] << (32 - s);
      const b = map[(v >>> 0) & mask]; if (b) g.data[(y + o[1] - lo[1]) * g.w * g.l + (z + o[2] - lo[2]) * g.w + x + o[0] - lo[0]] = b;
    }
  }
  return g;
}
function structure(root) {
  const g = grid(...root.get('size').map(num)), pal = root.get('palette') ?? root.get('palettes')?.[0]; if (!Array.isArray(pal)) bad('Die Datei enthält keine Palette.');
  const map = pal.map((p) => id(g, p.get('Name')));
  for (const b of root.get('blocks')) { const [x, y, z] = b.get('pos'); if (x >= 0 && y >= 0 && z >= 0 && x < g.w && y < g.h && z < g.l) g.data[y * g.w * g.l + z * g.w + x] = map[b.get('state')] ?? 0; }
  return g;
}

/** Draufsicht für Map Arts: oberster Block je Säule, dazu die Schattierung wie auf einer Minecraft-Karte (höher als der nördliche Nachbar = heller). */
function topView(g, to) {
  const f = Math.ceil(Math.max(g.w, g.l) / 256), W = Math.ceil(g.w / f), L = Math.ceil(g.l / f), cells = Buffer.alloc(W * L), shade = Buffer.alloc(W * L, 1);
  const peak = (x, z) => { for (let y = g.h - 1; y >= 0; y--) if (g.data[y * g.w * g.l + z * g.w + x]) return y; return -1; };
  for (let z = 0; z < L; z++) for (let x = 0; x < W; x++) {
    const X = x * f, Z = z * f, y = peak(X, Z); if (y < 0) continue;
    cells[z * W + x] = to[g.data[y * g.w * g.l + Z * g.w + X]] || 1;
    if (Z > 0) { const n = peak(X, Z - 1); if (n >= 0) shade[z * W + x] = y > n ? 2 : y < n ? 0 : 1; }
  }
  return { w: W, l: L, cells: cells.toString('base64'), shade: shade.every((v) => v === 1) ? null : shade.toString('base64') };
}

export async function readSchematic(buf, { top = false } = {}) {
  let g, format;
  try {
    let root = await parseNbt(buf);
    if (root.get('Schematic') instanceof Map) root = root.get('Schematic');
    if (root.get('Regions') instanceof Map) [g, format] = [litematic(root), 'litematic'];
    else if (root.has('BlockData') || root.get('Blocks') instanceof Map) [g, format] = [sponge(root), 'schem'];
    else if (root.get('Blocks') instanceof Uint8Array) [g, format] = [mcedit(root), 'schematic'];
    else if (root.has('size') && root.has('blocks')) [g, format] = [structure(root), 'nbt'];
    else bad('Das ist keine bekannte Schematic-Datei.');
  } catch (e) { if (e.user) throw e; bad('Die Datei lässt sich nicht lesen. Unterstützt werden .schem, .schematic, .litematic und .nbt.'); }
  const n = new Uint32Array(g.names.length); for (const b of g.data) n[b]++;
  const blocks = g.data.length - n[0]; if (!blocks) bad('Der Bau enthält keine Blöcke.');
  const order = g.names.map((k, i) => [k, n[i], i]).slice(1).filter((e) => e[1]).sort((a, b) => b[1] - a[1]);
  // Vorschau: höchstens 56 Zellen je Achse, 255 häufigste Blockarten
  const f = Math.ceil(Math.max(g.w, g.h, g.l) / 56), W = Math.ceil(g.w / f), H = Math.ceil(g.h / f), L = Math.ceil(g.l / f), pal = order.slice(0, 255), to = new Uint8Array(g.names.length); pal.forEach((e, i) => (to[e[2]] = i + 1));
  const cells = Buffer.alloc(W * H * L);
  for (let y = 0, i = 0; y < g.h; y++) for (let z = 0; z < g.l; z++) for (let x = 0; x < g.w; x++, i++) if (g.data[i]) cells[((y / f) | 0) * W * L + ((z / f) | 0) * W + ((x / f) | 0)] = to[g.data[i]] || 1;
  return { format, w: g.w, h: g.h, l: g.l, blocks, commands: order.some((e) => COMMAND.test(e[0])), materials: order.slice(0, 40).map(([k, c]) => [k, c]), kinds: order.length, preview: { w: W, h: H, l: L, names: pal.map((e) => e[0]), cells: cells.toString('base64'), ...(top ? { top: topView(g, to) } : {}) } };
}
