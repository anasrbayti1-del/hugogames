/** Liest Breite und Höhe aus einem JPEG. Gibt null zurück, wenn es keins ist. */
export function jpegSize(b) {
  if (b.length < 20 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  for (let p = 2; p + 9 < b.length;) {
    if (b[p] !== 0xff) return null;
    const m = b[p + 1]; if (m === 0xff) { p++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(p + 5), w: b.readUInt16BE(p + 7) };
    if (m === 0xda || m === 0xd9) return null;
    p += 2 + b.readUInt16BE(p + 2);
  }
  return null;
}
