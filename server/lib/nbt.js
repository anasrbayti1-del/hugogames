// Liest Minecrafts NBT-Format mit festen Grenzen, damit manipulierte Dateien den Server nicht lahmlegen.
import { gunzip } from 'node:zlib';
import { promisify } from 'node:util';
const unzip = promisify(gunzip);

export async function parseNbt(buf) {
  if (buf[0] === 0x1f && buf[1] === 0x8b) buf = await unzip(buf, { maxOutputLength: 96 * 1024 * 1024 });
  let p = 0, nodes = 0;
  const str = () => { const n = buf.readUInt16BE(p); p += 2; if (p + n > buf.length) throw new Error('Text zu lang'); const s = buf.toString('utf8', p, p + n); p += n; return s; };
  const len = (size) => { const n = buf.readInt32BE(p); p += 4; if (n < 0 || n * size > buf.length - p) throw new Error('Länge ungültig'); return n; };
  function read(type, depth) {
    if (depth > 48 || ++nodes > 3e6) throw new Error('zu verschachtelt');
    let v;
    switch (type) {
      case 1: return buf.readInt8(p++);
      case 2: v = buf.readInt16BE(p); p += 2; return v;
      case 3: v = buf.readInt32BE(p); p += 4; return v;
      case 4: v = buf.readBigInt64BE(p); p += 8; return v;
      case 5: v = buf.readFloatBE(p); p += 4; return v;
      case 6: v = buf.readDoubleBE(p); p += 8; return v;
      case 7: { const n = len(1); v = buf.subarray(p, p + n); p += n; return v; }
      case 8: return str();
      case 9: { const t = buf.readUInt8(p++), n = len(t === 0 ? 0 : 1); if (t === 0 && n > 0) throw new Error('Liste ungültig'); const a = []; for (let i = 0; i < n; i++) a.push(read(t, depth + 1)); return a; }
      case 10: { const o = new Map(); for (;;) { const t = buf.readUInt8(p++); if (!t) return o; const k = str(); o.set(k, read(t, depth + 1)); } }
      case 11: { const n = len(4); v = new Int32Array(n); for (let i = 0; i < n; i++, p += 4) v[i] = buf.readInt32BE(p); return v; }
      case 12: { const n = len(8); v = new BigUint64Array(n); for (let i = 0; i < n; i++, p += 8) v[i] = buf.readBigUInt64BE(p); return v; }
      default: throw new Error('Unbekannter Typ');
    }
  }
  if (buf.readUInt8(p++) !== 10) throw new Error('Kein NBT');
  str();
  return read(10, 0);
}
