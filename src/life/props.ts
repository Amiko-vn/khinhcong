import * as THREE from 'three';
import { clamp, mix, rng, sstep } from '../core/noise';
import { canvasTexture, uTime } from '../core/shading';
import { outdoors } from '../world/plant';
import { swordParts } from '../world/sword';
import type { Being, Thing } from './being';
import { HEAD } from './frame';

const V = THREE.Vector3, X = new V(), Y = new V(), Z = new V(), O = new V(), A = new V(), B = new V(), C = new V(), M = new THREE.Matrix4(), UP = new V(0, 1, 0);
type RGB = [number, number, number];
const hex = (c: number): RGB => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; };
/** Nhuộm một khối: màu từng đỉnh, bóng như kim loại mấy phần, nhám mấy phần; `bend`: đỉnh này nằm ở đâu dọc theo sợi (0 ở gốc, 1 ở ngọn), `mode`: 1 là tua lụa, 2 là cành chổi. Khối nào không có ảnh thì trỏ vào ô trắng ở góc ảnh. */
function dye(g: THREE.BufferGeometry, c: number | ((p: THREE.Vector3) => RGB), metal: number, rough: number, bend: ((p: THREE.Vector3) => number) | null = null, mode = 0, inked = false) {
  const p = g.getAttribute('position'), n = p.count, T = new Float32Array(n * 3), G = new Float32Array(n * 4), flat = typeof c === 'number' ? hex(c) : null; if (!g.getAttribute('normal')) g.computeVertexNormals(); const v = new V(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i); T.set(flat ?? (c as (p: THREE.Vector3) => RGB)(v), i * 3); G.set([metal, rough, bend ? bend(v) : 0, mode], i * 4); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => p.getComponent((i / 3) | 0, i % 3)), 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => g.getAttribute('normal').getComponent((i / 3) | 0, i % 3)), 3));
  const uv = g.getAttribute('uv'); o.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => (inked && uv ? uv.getComponent((i / 2) | 0, i % 2) : 0.004)), 2)); o.setAttribute('aT', new THREE.BufferAttribute(T, 3)); o.setAttribute('aG', new THREE.BufferAttribute(G, 4)); o.setIndex(g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i)); return o;
}
function weld(l: THREE.BufferGeometry[]) {
  const o = new THREE.BufferGeometry(), tot = l.reduce((a, g) => a + g.getAttribute('position').count, 0); for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['aT', 3], ['aG', 4]] as const) { const a = new Float32Array(tot * w); let q = 0; for (const g of l) { a.set(g.getAttribute(k).array as Float32Array, q); q += g.getAttribute(k).array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, w)); }
  const I: number[] = []; let b = 0; for (const g of l) { for (const i of g.index!.array) I.push(i + b); b += g.getAttribute('position').count; } o.setIndex(I); return o;
}
/** Sợi thuôn đi qua các điểm; `r(u)` là bán kính dọc sợi, `sq`: bẹp cỡ nào theo phương `flat`. */
function strand(pts: THREE.Vector3[], r: (u: number) => number, sides: number, sq = 1, side: THREE.Vector3 | null = null, shut = false) {
  const P: number[] = [], N: number[] = [], I: number[] = [], n = pts.length, t = new V(), a = new V(), b = new V(), last = new V(0.3, 0.1, 0.9);
  for (let i = 0; i < n; i++) { t.subVectors(pts[shut ? (i + 1) % n : Math.min(n - 1, i + 1)], pts[shut ? (i + n - 1) % n : Math.max(0, i - 1)]).normalize(); a.copy(side ?? last).addScaledVector(t, -t.dot(side ?? last)).normalize(); last.copy(a); b.crossVectors(t, a); const R = r(i / (n - 1)); for (let k = 0; k < sides; k++) { const q = (k / sides) * 6.2832, c = Math.cos(q), s = Math.sin(q); P.push(pts[i].x + (a.x * c + b.x * s * sq) * R, pts[i].y + (a.y * c + b.y * s * sq) * R, pts[i].z + (a.z * c + b.z * s * sq) * R); C.copy(a).multiplyScalar(c).addScaledVector(b, s / Math.max(sq, 0.2)).normalize(); N.push(C.x, C.y, C.z); } }
  for (let i = 0; i < (shut ? n : n - 1); i++) for (let k = 0; k < sides; k++) { const o = i * sides + k, u = i * sides + ((k + 1) % sides), d = shut ? ((i + 1) % n) * sides : (i + 1) * sides, q = d + k, w = d + ((k + 1) % sides); I.push(o, u, q, u, w, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
const lathe = (p: [number, number][], seg = 14) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), seg);

/** Kiếm cầm tay: gốc ở giữa chuôi, mũi về -Y. */
const GRIP = 0.075, BLADE = 0.86, POMMEL = 0.172;
function sword() {
  const p = swordParts(BLADE, 0.0205, 0.0058, 0.0268), lift = (g: THREE.BufferGeometry) => g.translate(0, -GRIP, 0), steel = (q: THREE.Vector3): RGB => { const w = 0.90 + 0.10 * Math.sin(q.y * 90 + Math.sin(q.y * 37 + q.x * 260) * 2.2) * Math.exp(-Math.abs(q.x) * 60); return [0.60 * w, 0.68 * w, 0.76 * w]; };
  return weld([dye(lift(p.blade), steel, 0.94, 0.20), dye(lift(p.guard), 0xb98a3c, 0.95, 0.34), dye(lift(p.grip), q => ((Math.round((q.y + GRIP) * 129) & 1) ? hex(0x24304a) : hex(0x35456a)), 0.0, 0.72), dye(lift(p.pommel), 0xb98a3c, 0.95, 0.34), tassel()]);
}
/** Tua kiếm: dây, hạt ngọc, nút thắt, chùm chỉ. Toạ độ dọc theo tua nằm ở `aG.z`, còn `position` chỉ giữ phần toả ngang. */
function tassel() {
  const L: THREE.BufferGeometry[] = [], tube = (a: number, b: number, r: (u: number) => number, c: number, sides: number, n: number, rough = 0.7, ox = 0, oz = 0) => { const P: number[] = [], N: number[] = [], S: number[] = [], I: number[] = []; for (let i = 0; i <= n; i++) for (let k = 0; k < sides; k++) { const q = (k / sides) * 6.2832, u = i / n, R = r(u); P.push(Math.cos(q) * R + ox * u, 0, Math.sin(q) * R + oz * u); N.push(Math.cos(q), 0, Math.sin(q)); S.push(mix(a, b, u)); if (i < n) { const o = i * sides + k, w = i * sides + ((k + 1) % sides); I.push(o, w, o + sides, w, w + sides, o + sides); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); const d = dye(g, c, 0, rough, null, 1), G = d.getAttribute('aG'); S.forEach((s, i) => G.setZ(i, s)); L.push(d); };
  tube(0, 0.36, () => 0.0016, 0xffffff, 5, 7); tube(0.35, 0.425, u => 0.0092 * Math.sqrt(Math.max(0.02, 1 - (u * 2 - 1) ** 2)), 0x9fd8b8, 10, 8, 0.18); tube(0.425, 0.475, u => 0.0045 + 0.0030 * Math.sin(u * 3.1416), 0xffffff, 8, 4); const r = rng(77);
  for (let i = 0; i < 26; i++) { const a = r() * 6.2832, d = 0.0045 * Math.sqrt(r()), e = 0.013 * Math.sqrt(r()); tube(0.465, 0.90 + r() * 0.10, u => 0.0014 * (1 - 0.55 * u), i % 4 ? 0xffffff : 0xd8d8d8, 3, 6, 0.6, Math.cos(a) * (d + e), Math.sin(a) * (d + e)); } return weld(L);
}
/** Chổi tre: cán tre già có đốt, bó cành buộc ba vòng dây. Cán về +Y, ngọn chổi về -Y; gốc ở chỗ tay nắm. */
const BROOM = 1.10;
function broom() {
  const L: THREE.BufferGeometry[] = [], r = rng(41), prof: [number, number][] = [[0, 0.555], [0.009, 0.555], [0.0118, 0.552]]; const node = [0.41, 0.235, 0.065, -0.10, -0.26, -0.415]; let y = 0.545; for (const n of node) { prof.push([0.0122, y], [0.0120, n + 0.012], [0.0142, n + 0.004], [0.0136, n], [0.0144, n - 0.004], [0.0122, n - 0.011]); y = n - 0.02; } prof.push([0.0124, -0.56], [0, -0.565]);
  const tone = (q: THREE.Vector3): RGB => { const near = Math.min(...node.map(n => Math.abs(q.y - n))), a = Math.atan2(q.z, q.x), w = 0.92 + 0.08 * Math.sin(a * 9 + q.y * 5) + 0.06 * Math.sin(a * 3 + q.y * 11), c = near < 0.0025 ? [0.20, 0.13, 0.06] : near < 0.011 ? [0.62, 0.50, 0.27] : mixed([0.50, 0.36, 0.15], [0.60, 0.47, 0.22], 0.5 + 0.5 * Math.sin(q.y * 7 + a)); return [c[0] * w, c[1] * w, c[2] * w]; }; L.push(dye(new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(...p)).reverse(), 14).toNonIndexed(), tone, 0, 0.46));
  for (let i = 0; i < 96; i++) {
    const a = r() * 6.2832, d = Math.sqrt(r()), top = -0.405 - r() * 0.05, len = 0.56 + r() * 0.13, rx = (0.045 + 0.125 * d) * Math.cos(a), rz = (0.030 + 0.062 * d) * Math.sin(a), k = r() * 0.02 - 0.01, h = r() * 0.02 - 0.01, pts: THREE.Vector3[] = []; for (let j = 0; j <= 6; j++) { const u = j / 6, s = 0.016 + 0.004 * d, w = Math.pow(u, 1.5); pts.push(new V(Math.cos(a) * s * (1 - w) + rx * w + k * Math.sin(u * 7 + i), top - len * u + (j === 6 ? 0 : 0), Math.sin(a) * s * (1 - w) + rz * w + h * Math.cos(u * 6 + i))); }
    const base = mixed([0.34, 0.22, 0.10], [0.56, 0.42, 0.21], r()), bend = (q: THREE.Vector3) => sstep(-0.62, -BROOM - 0.02, q.y), col = (q: THREE.Vector3): RGB => { const u = sstep(-0.5, -1.1, q.y); return [base[0] * (0.82 + 0.35 * u), base[1] * (0.82 + 0.35 * u), base[2] * (0.82 + 0.30 * u)]; };
    L.push(dye(strand(pts, u => 0.0027 * (1 - 0.72 * u), 4), col, 0, 0.82, bend, 2)); for (let t = 0; t < 2; t++) { const j = 3 + Math.floor(r() * 3), p = pts[j], q = new V(p.x + (r() - 0.5) * 0.07, p.y - 0.09 - r() * 0.05, p.z + (r() - 0.5) * 0.05); L.push(dye(strand([p, p.clone().lerp(q, 0.5).add(new V((r() - 0.5) * 0.01, 0, (r() - 0.5) * 0.01)), q], u => 0.0014 * (1 - 0.6 * u), 3), col, 0, 0.85, bend, 2)); }
  }
  for (const [c, R, n] of [[-0.435, 0.0225, 4], [-0.50, 0.0275, 4], [-0.585, 0.041, 3]] as const) { const pts: THREE.Vector3[] = []; for (let i = 0; i <= n * 18; i++) { const a = (i / 18) * 6.2832; pts.push(new V(Math.cos(a) * R, c - (i / 18) * 0.0052, Math.sin(a) * R * 0.86)); } L.push(dye(strand(pts, () => 0.0029, 6), q => mixed([0.24, 0.10, 0.05], [0.40, 0.19, 0.09], 0.5 + 0.5 * Math.sin(Math.atan2(q.z, q.x) * 34 + q.y * 900)), 0, 0.88)); }
  return weld(L);
}
const mixed = (a: readonly number[], b: readonly number[], k: number): RGB => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
/** Khay mây đan đựng thuốc: nan đứng, nan ngang luồn trên luồn dưới, vành quấn; trong khay có lá, hoa vừa hái. Gốc ở đáy khay. */
function basket() {
  const L: THREE.BufferGeometry[] = [], r = rng(12), RIBS = 34, wall = (u: number): [number, number] => (u < 0.42 ? [0.152 * (u / 0.42) * 0.82, 0.002 + 0.004 * (u / 0.42) ** 3] : [0.1246 + 0.040 * Math.sin(((u - 0.42) / 0.58) * 1.35), 0.006 + 0.074 * ((u - 0.42) / 0.58) ** 1.25]);
  const straw = (k: number): RGB => mixed([0.42, 0.27, 0.10], [0.70, 0.52, 0.26], k);
  for (let i = 0; i < RIBS; i++) { const a = (i / RIBS) * 6.2832, pts = Array.from({ length: 11 }, (_, j) => { const [R, y] = wall(0.015 + 0.985 * j / 10); return new V(Math.cos(a) * R, y, Math.sin(a) * R); }), t = 0.25 + r() * 0.5; L.push(dye(strand(pts, u => 0.0026 + 0.0014 * u, 4, 0.42, new V(-Math.sin(a), 0, Math.cos(a))), () => straw(t), 0, 0.6)); }
  for (let k = 0; k < 22; k++) { const u = 0.035 + 0.925 * k / 21, [R, y] = wall(u), [R2, y2] = wall(u + 0.02), nx = -(y2 - y), l = Math.hypot(nx, R2 - R), out = [(y2 - y) / l, -(R2 - R) / l], n = RIBS * 4, pts = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.2832, w = Math.cos((i / 4) * 3.1416 + (k & 1) * 3.1416) * 0.0021, q = R + out[0] * w; return new V(Math.cos(a) * q, y + out[1] * w, Math.sin(a) * q); }), t = r(); L.push(dye(strand(pts, () => 0.0034, 4, 0.50, new V((R2 - R) / l * 0.001, 1, 0), true), q => straw(clamp(t * 0.7 + 0.18 * Math.sin(Math.atan2(q.z, q.x) * 11 + k * 3), 0, 1)), 0, 0.58)); }
  { const [R, y] = wall(1), pts = Array.from({ length: 96 }, (_, i) => { const a = (i / 96) * 6.2832; return new V(Math.cos(a) * R, y + 0.002, Math.sin(a) * R); }); L.push(dye(strand(pts, () => 0.0062, 7, 1, null, true), q => (Math.sin(Math.atan2(q.z, q.x) * 60) > -0.2 ? straw(0.62) : straw(0.05)), 0, 0.55)); }
  // lá: hai nửa gập theo gân giữa, mép cong; hoa năm cánh; vài khúc rễ
  const leaf = (at: THREE.Vector3, dir: number, len: number, wid: number, lift: number, curl: number, c: RGB, roll: number) => { const P: number[] = [], I: number[] = [], T: RGB[] = [], n = 6; for (const s of [0, 1]) for (let j = 0; j <= n; j++) for (const k of [-1, 0, 1]) { const u = j / n, w = wid * Math.sin(Math.PI * Math.pow(u, 0.8)) * k, up = lift * u - curl * u * u + Math.abs(k) * w * k * 0.35, f = len * u; A.set(f, up + w * roll, w); let x = at.x + A.x * Math.cos(dir) - A.z * Math.sin(dir), y = Math.max(0.011, at.y + A.y) + (s ? -0.0004 : 0), z = at.z + A.x * Math.sin(dir) + A.z * Math.cos(dir); if (y < 0.086) { let q = 0.42; while (q < 1 && wall(q)[1] < y) q += 0.05; const m = wall(Math.min(1, q))[0] - 0.009, h = Math.hypot(x, z); if (h > m) { x *= m / h; z *= m / h; } } P.push(x, y, z); const d = (k ? 1 : 1.35) * (0.85 + 0.3 * u); T.push([c[0] * d, c[1] * d, c[2] * d]); } for (const s of [0, 1]) for (let j = 0; j < n; j++) for (const k of [0, 1]) { const o = s * (n + 1) * 3 + j * 3 + k; if (s) I.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); else I.push(o, o + 3, o + 1, o + 1, o + 3, o + 4); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const d = dye(g, 0xffffff, 0, 0.55), t = d.getAttribute('aT'); T.forEach((q, i) => t.setXYZ(i, ...q)); L.push(d); };
  for (let i = 0; i < 46; i++) { const a = r() * 6.2832, d = 0.105 * Math.sqrt(r()), at = new V(Math.cos(a) * d, 0.022 + r() * 0.030 + (1 - d / 0.105) * 0.026, Math.sin(a) * d); leaf(at, r() * 6.2832, 0.055 + r() * 0.055, 0.008 + r() * 0.009, 0.10 * r() + 0.01, 0.02 + r() * 0.06, mixed([0.07, 0.20, 0.05], [0.24, 0.42, 0.12], r()), (r() - 0.5) * 0.9); }
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.5, d = 0.035 + 0.075 * r(), at = new V(Math.cos(a) * d, 0.070 + r() * 0.016, Math.sin(a) * d), c: RGB = i % 3 ? [0.86, 0.80, 0.88] : [0.62, 0.40, 0.78], t = r() * 6; for (let k = 0; k < 5; k++) leaf(at, t + k * 1.2566, 0.017 + r() * 0.004, 0.0058, 0.008, 0.004, c, 0); L.push(dye(new THREE.SphereGeometry(0.0034, 7, 5).translate(at.x, at.y + 0.002, at.z), 0xd9a528, 0, 0.7)); }
  return weld(L);
}
/** Sách đóng chỉ đang mở: gáy ở giữa, trang cong về hai bên; gốc ở gáy, mặt chữ về +Y, đầu trang về -Z. */
function book() {
  const L: THREE.BufferGeometry[] = [], W = 0.128, H = 0.205, n = 12, top = (u: number, th: number) => th + 0.020 * u + 0.010 * Math.sin(Math.pow(u, 0.62) * Math.PI) * (1 - 0.35 * u), low = (u: number) => 0.020 * u + 0.0004;
  const strip = (f: (i: number, j: 0 | 1) => [number, number, number], m: number, turn: boolean, c: number, uv: ((i: number, j: 0 | 1) => [number, number]) | null = null) => { const P: number[] = [], U: number[] = [], I: number[] = []; for (let i = 0; i <= m; i++) for (const j of [0, 1] as const) { P.push(...f(i, j)); U.push(...(uv ? uv(i, j) : [0.004, 0.004] as [number, number])); } for (let i = 0; i < m; i++) { const o = i * 2; if (turn) I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); else I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); L.push(dye(g, c, 0, 0.86, null, 0, !!uv)); };
  for (const s of [1, -1] as const) {
    const th = s > 0 ? 0.011 : 0.007, R = s > 0; strip((i, j) => [s * W * i / n, top(i / n, th), (j - 0.5) * H], n, !R, 0xffffff, (i, j) => [0.02 + 0.96 * (0.5 - s * 0.5 * i / n), 0.02 + j * 0.92]);
    for (let k = 0; k < 6; k++) { const c = k & 1 ? 0xb9a981 : 0xe6dbbd, y = (u: number, q: number) => low(u) + (top(u, th) - low(u)) * q / 6; for (const z of [1, -1]) strip((i, j) => [s * W * i / n, y(i / n, k + j), z * H / 2], n, (z > 0) === R, c); strip((i, j) => [s * W, y(1, k + j), (i ? 0.5 : -0.5) * H], 1, R, c); }
    L.push(dye(new THREE.BoxGeometry(W + 0.006, 0.0022, H + 0.008).translate(s * (W + 0.006) * 0.5, -0.0011, 0).rotateZ(s * 0.155), 0x1f3658, 0, 0.62));
  }
  for (let i = 0; i < 4; i++) L.push(dye(new THREE.CylinderGeometry(0.0009, 0.0009, 0.012, 5).rotateZ(1.5708).translate(0, -0.002, (i - 1.5) * H * 0.27), 0xe9e2d0, 0, 0.7)); return weld(L);
}
/** Sáo trúc: gốc ở chỗ tay phải, đầu thổi về +Y. */
function flute() {
  const p: [number, number][] = [[0.0088, -0.175], [0.0112, -0.174], [0.0114, -0.05], [0.0126, -0.046], [0.0114, -0.042], [0.0112, 0.12], [0.0126, 0.124], [0.0112, 0.128], [0.0115, 0.335], [0.0085, 0.337], [0, 0.332]], L = [dye(lathe(p, 16).toNonIndexed(), q => { const a = Math.atan2(q.z, q.x), w = 0.85 + 0.15 * Math.sin(a * 7 + q.y * 9) + 0.25 * Math.max(0, Math.sin(q.y * 210 + a * 5) * Math.sin(q.y * 71 - a * 3)); return [0.150 * w, 0.062 * w, 0.050 * w]; }, 0, 0.30)];
  for (const y of [-0.12, -0.092, -0.064, -0.012, 0.016, 0.044, 0.235]) L.push(dye(new THREE.SphereGeometry(1, 8, 6).scale(0.0036, 0.0048, 0.0018).translate(0, y, 0.0108), 0x0d0a06, 0, 0.9)); for (const y of [-0.150, 0.150, 0.300]) L.push(dye(new THREE.CylinderGeometry(0.0120, 0.0120, 0.010, 16, 1, true).translate(0, y, 0), 0xb98a3c, 0.95, 0.34)); return weld(L);
}
/** Trang sách: cột chữ chép Đạo Đức Kinh, kẻ dòng son. */
const PAGE = '道可道非常道名可名非常名無名天地之始有名萬物之母故常無欲以觀其妙常有欲以觀其徼此兩者同出而異名同謂之玄玄之又玄衆妙之門天下皆知美之為美斯惡已皆知善之為善斯不善已故有無相生難易相成長短相較高下相傾音聲相和前後相隨是以聖人處無為之事行不言之教萬物作焉而不辭生而不有為而不恃功成而弗居夫唯弗居是以不去';
const page = () => canvasTexture(1024, 768, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 768); g.fillStyle = '#efe5cb'; g.fillRect(12, 12, 1012, 744); const r = rng(5); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(120,90,40,${r() * 0.06})`; g.fillRect(12 + r() * 1000, 12 + r() * 740, 2 + r() * 26, 1 + r() * 2); } g.textAlign = 'center'; g.textBaseline = 'middle'; let n = 0; for (const x0 of [66, 560]) { g.strokeStyle = 'rgba(150,52,38,0.55)'; g.lineWidth = 3; g.strokeRect(x0, 60, 400, 640); g.lineWidth = 1; for (let c = 1; c < 8; c++) { g.beginPath(); g.moveTo(x0 + c * 50, 60); g.lineTo(x0 + c * 50, 700); g.stroke(); } g.font = '36px "Kaiti SC","STKaiti","KaiTi","Songti SC","SimSun",serif'; for (let c = 7; c >= 0; c--) for (let k = 0; k < 15; k++) { g.fillStyle = `rgba(28,22,18,${0.74 + r() * 0.22})`; g.fillText(PAGE[n++ % PAGE.length], x0 + c * 50 + 25 + (r() - 0.5) * 2, 84 + k * 42 + (r() - 0.5) * 2); } } });

const MAX: Record<Thing, number> = { kiem: 30, choi: 6, gio: 4, sach: 6, sao: 3 };
/** Con lắc của tua kiếm hay độ cong của cành chổi, nhớ theo từng người. */
interface Sway { a: THREE.Vector3; b: THREE.Vector3; va: THREE.Vector3; vb: THREE.Vector3; thing: Thing | null }

/** Đồ trên tay mọi người. Hiện ra, cất đi thì kết từ đốm sáng chứ không bật tắt. */
export class Props {
  readonly group = new THREE.Group(); private mesh = {} as Record<Thing, THREE.InstancedMesh>; private sway = new Map<Being, Sway>(); private map = page();
  constructor() {
    const m = this.stuff(); for (const [k, g] of [['kiem', sword()], ['choi', broom()], ['gio', basket()], ['sach', book()], ['sao', flute()]] as const) { const n = MAX[k]; for (const [a, w] of [['iK', 2], ['iA', 3], ['iB', 3], ['iC', 3]] as const) g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage)); const o = new THREE.InstancedMesh(g, m, n); o.count = 0; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh[k] = o; this.group.add(o); }
  }
  private stuff() {
    const m = new THREE.MeshStandardMaterial({ map: this.map, envMapIntensity: 1.15 }); m.onBeforeCompile = s => {
      s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec3 aT; attribute vec4 aG; attribute vec2 iK; attribute vec3 iA, iB, iC; varying vec3 vT, vL; varying vec4 vG; varying vec2 vK;`).replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal, bent = position;
if (aG.w > 1.5) { float k = aG.z * aG.z; bent += iA * k + vec3(0.0, dot(iA, iA) * 0.5 * k, 0.0); }
else if (aG.w > 0.5) { float s = aG.z, t = 1.0 - s; vec3 c = 2.0 * s * t * iA + s * s * iB, d = normalize(2.0 * t * iA + 2.0 * s * (iB - iA) + vec3(0.0, 1e-4, 0.0)), x = normalize(cross(d, vec3(0.31, 0.12, 0.94))), z = cross(x, d); bent = vec3(0.0, ${POMMEL.toFixed(3)} - ${GRIP.toFixed(3)}, 0.0) + c + x * position.x + z * position.z; objectNormal = x * normal.x + z * normal.z; }`)
        .replace('#include <begin_vertex>', 'vec3 transformed = bent; vT = aG.w > 0.5 && aG.w < 1.5 && aT.g > aT.r * 0.9 && aT.g < aT.r * 1.1 ? aT * iC : aT; vG = aG; vL = position + vec3(0.0, aG.z * 0.2, 0.0); vK = iK;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vT, vL; varying vec4 vG; varying vec2 vK; uniform float uTime; float hv(vec3 p){ return fract(sin(dot(floor(p), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`).replace('#include <map_fragment>', `diffuseColor.rgb = vT * texture2D(map, vMapUv).rgb; float bornK = 9.0; if (vK.x < 0.999) { vec3 q = vL * 170.0; bornK = vK.x * 1.18 - (0.55 * hv(q) + 0.45 * hv(q * 0.37 + 7.0)); if (bornK < 0.0) discard; }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vG.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vG.x;')
        .replace('#include <emissivemap_fragment>', 'if (vK.x < 0.999) totalEmissiveRadiance += vec3(0.55, 0.95, 1.5) * (exp(-bornK * 9.0) * 1.6 + (1.0 - vK.x) * 0.9);');
    }; m.customProgramCacheKey = () => 'do-cam-tay'; return outdoors(m);
  }
  /** Màu tua kiếm của từng người; không ghi thì lam nhạt. */
  readonly hue = new Map<Being, THREE.Color>(); private none = new THREE.Color(0.36, 0.56, 0.86);
  update(dt: number, list: readonly Being[], wind: THREE.Vector3) {
    for (const o of Object.values(this.mesh)) o.count = 0; const h = Math.min(dt, 0.033);
    for (const b of list) {
      const t = b.thing; if (!t || b.held <= 0.01 || !b.a.seen || b.a.d > 170 || b.a.hide) { const s = this.sway.get(b); if (s) s.thing = null; continue; } const o = this.mesh[t], n = o.count; if (n >= MAX[t]) continue; const e = b.b, g = b.grow, p = b.m.pos; let slide = 0;
      if (t === 'gio') { X.set(Math.cos(b.m.yaw), 0, -Math.sin(b.m.yaw)); Y.copy(UP); Z.crossVectors(X, Y); O.copy(e.fist[0]).addScaledVector(X, -0.165).addScaledVector(Y, 0.022); }
      else if (t === 'sach') { X.subVectors(e.fist[0], e.fist[1]); const l = X.length() || 1; X.divideScalar(l); O.addVectors(e.fist[0], e.fist[1]).multiplyScalar(0.5); e.at(HEAD, A.set(0, 0, 0), B).divideScalar(g).add(A.set(0, 0.07, 0)); Y.subVectors(B, O).normalize(); Y.addScaledVector(X, -X.dot(Y)).normalize(); Z.crossVectors(X, Y); O.addScaledVector(Y, 0.004); }
      else { Y.copy(e.blade); if (t === 'kiem') Y.negate(); Z.copy(e.flatN); X.crossVectors(Y, Z).normalize(); Z.crossVectors(X, Y).normalize(); O.copy(e.fist[1]); if (t === 'choi') { const want = (O.y + p.y - b.turf.at(p.x + O.x - Y.x * 0.9, p.z + O.z - Y.z * 0.9, p.y)) / Math.max(0.35, Y.y) - BROOM; slide = clamp(want - b.lift, -0.22, 0.16); O.addScaledVector(Y, -slide); } }
      M.makeBasis(X, Y, Z); M.scale(A.set(g, g, g)); O.multiplyScalar(g).add(p); M.setPosition(O); o.setMatrixAt(n, M); o.count++;
      let s = this.sway.get(b); if (!s) this.sway.set(b, s = { a: new V(), b: new V(), va: new V(), vb: new V(), thing: null }); const G = o.geometry, iA = G.getAttribute('iA') as THREE.InstancedBufferAttribute, iB = G.getAttribute('iB') as THREE.InstancedBufferAttribute; (G.getAttribute('iK') as THREE.InstancedBufferAttribute).setXY(n, b.held, b.seed); const c = this.hue.get(b) ?? this.none; (G.getAttribute('iC') as THREE.InstancedBufferAttribute).setXYZ(n, c.r, c.g, c.b);
      if (t === 'kiem' || t === 'sao') { // tua kiếm: hai đoạn dây buông, đuổi theo đốc kiếm
        A.copy(O).addScaledVector(Y, (POMMEL - GRIP) * g); if (s.thing !== t || s.a.distanceToSquared(A) > 4) { s.a.copy(A).y -= 0.11; s.b.copy(A).y -= 0.22; s.va.copy(b.m.vel); s.vb.copy(b.m.vel); }
        for (let k = 0; k < 2; k++) { const d = h / 2, f = Math.exp(-3.2 * d); for (const [q, v] of [[s.a, s.va], [s.b, s.vb]] as const) { v.sub(wind).multiplyScalar(f).add(wind); v.y -= 9.8 * d; B.copy(q); q.addScaledVector(v, d); } C.subVectors(s.a, A); C.setLength(0.10); B.copy(A).add(C); s.va.addScaledVector(A_.subVectors(B, s.a), 1 / d).clampLength(0, 9); s.a.copy(B); C.subVectors(s.b, s.a); C.setLength(0.12); B.copy(s.a).add(C); s.vb.addScaledVector(A_.subVectors(B, s.b), 1 / d).clampLength(0, 9); s.b.copy(B); }
        B.subVectors(s.a, A).divideScalar(g); iA.setXYZ(n, B.dot(X), B.dot(Y), B.dot(Z)); B.subVectors(s.b, A).divideScalar(g); iB.setXYZ(n, B.dot(X), B.dot(Y), B.dot(Z));
      } else if (t === 'choi') { // cành chổi bị kéo lê nên ngả ngược chiều quét
        A.copy(O).addScaledVector(Y, -BROOM * g); if (s.thing !== t) { s.a.copy(A); s.b.set(0, 0, 0); } B.subVectors(A, s.a).divideScalar(Math.max(h, 1e-3)); s.a.copy(A); s.b.lerp(B.multiplyScalar(-0.045).clampLength(0, 0.12), Math.min(1, h * 12)); iA.setXYZ(n, s.b.dot(X), 0, s.b.dot(Z)); iB.setXYZ(n, 0, 0, 0);
      }
      s.thing = t;
    }
    for (const o of Object.values(this.mesh)) if (o.count) { o.instanceMatrix.needsUpdate = true; for (const k of ['iK', 'iA', 'iB', 'iC']) o.geometry.getAttribute(k).needsUpdate = true; }
  }
}
const A_ = new V();
