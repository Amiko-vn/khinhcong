import * as THREE from 'three';

/** Tượng tiên ông đứng trên bệ sen. Hình nằm trong `public/world/tuong.bin`; `body`, `base` để nhìn và đặt chân, `solid` là khối va chạm gọn hơn. */
export interface Statue { body: THREE.BufferGeometry; base: THREE.BufferGeometry; solid: THREE.BufferGeometry }
/** Mét ứng với một đơn vị của tượng, và bề dày ba bậc đá dưới bệ. */
const SIZE = 36.3, STEP = 0.9;
type Mesh = { p: Float32Array; n: Float32Array; uv: Float32Array | null; ix: Uint32Array };

export async function loadStatue(): Promise<Statue> {
  const r = await fetch(import.meta.env.BASE_URL + 'world/tuong.bin'); if (!r.ok) throw new Error('thiếu tượng đá');
  let buf = await r.arrayBuffer(); const z = new Uint8Array(buf, 0, 2); if (z[0] === 0x1f && z[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const u = new Uint8Array(buf), len = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + len))); let at = 4 + len;
  // số được tách thành từng lớp byte; toạ độ ghi hiệu với đỉnh trước, chỉ số ghi khoảng lùi so với đỉnh mới nhất
  const take = (n: number, nb: number) => { const o = new Uint32Array(n); for (let k = 0; k < nb; k++, at += n) for (let i = 0; i < n; i++) o[i] |= u[at + i] << (8 * k); return o; };
  const sums = (a: Uint32Array) => { let s = 0; for (let i = 0; i < a.length; i++) a[i] = s = (s + a[i]) & 65535; return a; };
  const refs = (a: Uint32Array) => { let top = 0; for (let i = 0; i < a.length; i++) { const d = a[i]; a[i] = top - d; if (!d) top++; } return a; };
  const read = (k: string, wedge: boolean): Mesh => {
    const { v, c, f } = h.parts[k], X = sums(take(v, 2)), Y = sums(take(v, 2)), Z = sums(take(v, 2)), w = c ? refs(take(c, 3)) : null, U = c ? sums(take(c, 2)) : null, W = c ? sums(take(c, 2)) : null, ix = refs(take(f * 3, 3)), p = new Float32Array(v * 3), n = new Float32Array(v * 3);
    for (let i = 0; i < v; i++) { if (wedge) { p[i * 3] = X[i] * h.r; p[i * 3 + 1] = Z[i] * h.hz; p[i * 3 + 2] = Y[i] * h.r; } else { p[i * 3] = h.lo[0] + X[i] * h.st[0]; p[i * 3 + 1] = h.lo[2] + Z[i] * h.st[2] + h.zf + 0.5; p[i * 3 + 2] = -h.lo[1] - Y[i] * h.st[1]; } }
    // hướng mặt tính trên đỉnh chung, trước khi tách theo mép ảnh, để khớp với ảnh nổi đã in
    for (let i = 0; i < ix.length; i += 3) {
      const [a, b, d] = [0, 1, 2].map(j => (w ? w[ix[i + j]] : ix[i + j]) * 3), ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2], q = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      for (const e of [a, b, d]) for (let j = 0; j < 3; j++) n[e + j] += q[j];
    }
    for (let i = 0; i < v; i++) {
      let x = n[i * 3], y = n[i * 3 + 1], t = n[i * 3 + 2]; if (wedge) { if (!X[i]) x = 0; if (X[i] === Y[i]) x = t = (x + t) / 2; } // hai mép múi bệ nằm trên mặt gương
      const l = 1 / (Math.hypot(x, y, t) || 1); n[i * 3] = x * l; n[i * 3 + 1] = y * l; n[i * 3 + 2] = t * l;
    }
    if (!w) return { p, n, uv: null, ix };
    const P = new Float32Array(c * 3), N = new Float32Array(c * 3), uv = new Float32Array(c * 2); for (let i = 0; i < c; i++) { for (let j = 0; j < 3; j++) { P[i * 3 + j] = p[w[i] * 3 + j]; N[i * 3 + j] = n[w[i] * 3 + j]; } uv[i * 2] = U![i] / 65535; uv[i * 2 + 1] = W![i] / 65535; } return { p: P, n: N, uv, ix };
  };
  const body = read('body', false), base = read('base', true), solid = read('solid', false), stub = read('stub', true); return { body: join([body]), base: join(octagon(base)), solid: join([solid, ...octagon(stub)]) };
}
/** Bệ sen là một múi 45° soi gương thành tám. */
function octagon(m: Mesh) {
  return Array.from({ length: 8 }, (_, k): Mesh => {
    const s = k & 1 ? -1 : 1, c = Math.round(Math.cos((k >> 1) * Math.PI / 2)), q = Math.round(Math.sin((k >> 1) * Math.PI / 2)), turn = (a: Float32Array) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { const x = a[i] * s, z = a[i + 2]; o[i] = x * c + z * q; o[i + 1] = a[i + 1]; o[i + 2] = z * c - x * q; } return o; };
    return { p: turn(m.p), n: turn(m.n), uv: m.uv, ix: s > 0 ? m.ix : m.ix.map((_, i, a) => a[i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i]) };
  });
}
function join(l: Mesh[]) {
  const nv = l.reduce((a, m) => a + m.p.length, 0), p = new Float32Array(nv), n = new Float32Array(nv), uv = l[0].uv ? new Float32Array(nv / 3 * 2) : null, ix = new Uint32Array(l.reduce((a, m) => a + m.ix.length, 0)); let v = 0, f = 0;
  for (const m of l) { for (let i = 0; i < m.p.length; i++) p[v + i] = m.p[i] * SIZE + (i % 3 === 1 ? STEP : 0); n.set(m.n, v); if (uv) uv.set(m.uv!, v / 3 * 2); for (let i = 0; i < m.ix.length; i++) ix[f + i] = m.ix[i] + v / 3; v += m.p.length; f += m.ix.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}
