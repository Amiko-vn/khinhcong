import * as THREE from 'three';
import { clamp, damp, mix, rng, sstep } from '../core/noise';
import { enchant, glow } from './skin';
import { Face, mood, type FaceSpec } from './face';
import { ease, type Pair } from './spring';
import { Coat, plumeMaterial, silky, Streamers, type Air, type Cell, type Pull, type RGB, type Strand } from './plume';
import { CELLS, SHEET } from './loan-long';
import type { Wing } from './eagle';

const V = THREE.Vector3, v3 = (x: number, y: number, z: number) => new V(x, y, z);
/** Sống thân từ gốc đuôi tới chẩm: z, y, nửa bề ngang, nửa bề cao phía lưng, phía bụng. Đơn vị là nửa sải cánh. Cổ vừa tầm, uốn chữ S nhẹ, gốc dày hoà vào ức rồi thon dần lên gáy; thân thon như thoi. */
const SPINE = [
  [-0.360, 0.022, 0.010, 0.008, 0.008], [-0.300, 0.019, 0.022, 0.017, 0.017], [-0.220, 0.012, 0.035, 0.030, 0.030], [-0.130, 0.004, 0.047, 0.043, 0.045], [-0.040, -0.001, 0.055, 0.050, 0.056], [0.050, 0.000, 0.056, 0.050, 0.060],
  [0.106, 0.010, 0.0500, 0.046, 0.057], [0.145, 0.017, 0.0450, 0.0425, 0.0525], [0.175, 0.034, 0.0390, 0.038, 0.0455], [0.194, 0.058, 0.0335, 0.0335, 0.0380], [0.2045, 0.084, 0.0290, 0.0292, 0.0318], [0.2135, 0.1085, 0.0256, 0.0258, 0.0268], [0.2255, 0.1315, 0.0233, 0.0233, 0.0233],
];
const TOP = SPINE.length - 1;
/** Khối đầu (`loan-dau.bin`) và các số đo gương mặt nặn quanh một chẩm ở `NAPE`. Đổi dáng cổ thì đầu dời theo nút cuối của sống thân và lớn lên `GROW` lần. */
const NAPE = v3(0, 0.258, 0.409), GROW = SPINE[TOP][2] / 0.0212, TOPPED = v3(0, SPINE[TOP][1], SPINE[TOP][0]);
/** Từ chỗ nặn sang chỗ trên thân, và ngược lại. */
const place = (p: THREE.Vector3) => p.clone().sub(NAPE).multiplyScalar(GROW).add(TOPPED), own = (p: THREE.Vector3) => p.clone().sub(TOPPED).divideScalar(GROW).add(NAPE);
/** Đặt khối đầu và gương mặt lên đúng chẩm; gọi một lần lúc vừa tải. */
export function seat(a: LuanArt): LuanArt {
  const f = a.face, to = (p: [number, number, number]) => place(v3(...p)).toArray() as [number, number, number], jaw = f.jaw && to([0, ...f.jaw.at]); a.head.geo.translate(0, -NAPE.y, -NAPE.z).scale(GROW, GROW, GROW).translate(0, TOPPED.y, TOPPED.z);
  return { ...a, face: { ...f, eyes: f.eyes.map(e => ({ ...e, at: to(e.at), w: e.w * GROW, h: e.h * GROW })), nose: to(f.nose), jaw: jaw && { ...f.jaw!, at: [jaw[1], jaw[2]] } } };
}
/** Xương trên sống thân, theo số thứ tự nút: gốc đuôi, hông, ngực, năm đốt cổ, đầu. */
const JOINT = [1.4, 3.2, 5, 6.6, 7.7, 8.7, 9.7, 10.7, 11.7], NECK = 3, HEAD = 8;
const [B_TAIL, B_HIP, B_CHEST] = [0, 1, 2];
/** Khớp cánh trái (x dương): vai, khuỷu, cổ cánh, đầu bàn cánh. */
const ARM = [v3(0.040, 0.026, 0.078), v3(0.175, 0.040, -0.004), v3(0.390, 0.046, 0.088), v3(0.545, 0.038, 0.062)];

/** Nội suy Catmull-Rom trên sống thân tại `u` (0 ở gốc đuôi). */
function spine(u: number) {
  const j = Math.min(TOP - 1, Math.max(0, Math.floor(u))), t = u - j, a = SPINE[Math.max(0, j - 1)], b = SPINE[j], c = SPINE[j + 1], d = SPINE[Math.min(TOP, j + 2)], f = (k: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
  return { z: f(0), y: f(1), w: f(2), up: f(3), dn: f(4) };
}
/** Điểm trên da, hướng về đuôi dọc theo da, pháp tuyến; `a` là góc quanh thân, 0 ở giữa lưng. */
function skin(u: number, a: number) {
  const at = (q: number, b: number) => { const s = spine(q), e = 0.02, n = spine(Math.min(TOP, q + e)), m = spine(Math.max(0, q - e)), tz = n.z - m.z, ty = n.y - m.y, l = Math.hypot(tz, ty), c = Math.cos(b), h = c > 0 ? s.up : s.dn; return v3(Math.sin(b) * s.w, s.y + (tz / l) * c * h, s.z - (ty / l) * c * h); };
  const p = at(u, a), back = at(Math.max(0, u - 0.05), a).sub(at(Math.min(TOP, u + 0.05), a)).normalize(), side = at(u, a + 0.05).sub(at(u, a - 0.05)), n = new V().crossVectors(side, back).normalize(); if (n.dot(v3(p.x, p.y - spine(u).y, p.z - spine(u).z)) < 0) n.negate(); return { p, back, n };
}
/** Phần theo từng xương sống tại `u`. */
export function spinePull(u: number): Pull { if (u <= JOINT[0]) return [[0, 1]]; for (let i = 1; i < JOINT.length; i++) if (u < JOINT[i]) { const k = sstep(0, 1, (u - JOINT[i - 1]) / (JOINT[i] - JOINT[i - 1])); return [[i - 1, 1 - k], [i, k]]; } return [[HEAD, 1]]; }
/** Phần theo xương cánh tại `q`: 0 ở vai, 1 ở khuỷu, 2 ở cổ cánh, 3 ở đầu bàn cánh. */
const armPull = (q: number, side: number): Pull => { const b = side > 0 ? 9 : 12, soft = 0.28, k0 = sstep(-0.15, 0.35, q), k1 = sstep(1 - soft, 1 + soft, q), k2 = sstep(2 - soft, 2 + soft, q); return ([[B_CHEST, 1 - k0], [b, k0 * (1 - k1)], [b + 1, k0 * k1 * (1 - k2)], [b + 2, k0 * k1 * k2]] as Pull).filter(w => w[1] > 1e-3); };
const armAt = (q: number) => { const i = clamp(Math.floor(q), 0, 2); return ARM[i].clone().lerp(ARM[i + 1], q - i); };

// Bảng màu: chẩm lam ngọc sẫm, cổ xanh biếc, họng xanh ngọc chảy liền xuống ức ngọc trai, lưng thanh lam, hông về lại lam sâu
const DEEP: RGB = [0.012, 0.085, 0.29], AZURE: RGB = [0.022, 0.24, 0.46], TEAL: RGB = [0.050, 0.41, 0.46], JADE: RGB = [0.27, 0.70, 0.62], PEARL: RGB = [0.90, 1.04, 0.92];
const blend = (a: RGB, b: RGB, k: number): RGB => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)], ramp = (stops: [number, RGB][], u: number): RGB => { for (let i = 1; i < stops.length; i++) if (u <= stops[i][0]) return blend(stops[i - 1][1], stops[i][1], sstep(0, 1, (u - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]))); return stops.at(-1)![1]; };
/** Màu lông thân tại `u`, `a`. */
function dye(u: number, a: number, r: number): RGB {
  const back = ramp([[0, TEAL], [1.6, AZURE], [3.6, DEEP], [5.6, AZURE], [7.2, TEAL], [9.2, AZURE], [11, DEEP]], u), belly = ramp([[0, TEAL], [2.2, JADE], [4.6, PEARL], [6.4, PEARL], [7.6, JADE], [9.4, [0.13, 0.56, 0.55]], [11.2, [0.16, 0.68, 0.67]]], u);
  const c = blend(back, belly, sstep(0.25, 0.80, (1 - Math.cos(a)) / 2 + (r - 0.5) * 0.16)), k = 0.94 + 0.12 * r; return [c[0] * k, c[1] * k, c[2] * k];
}

export interface LuanArt { plume: THREE.Texture; plumeN: THREE.Texture | null; head: { geo: THREE.BufferGeometry; map: THREE.Texture; nor: THREE.Texture | null }; face: FaceSpec; light: number }

/** Dựng bộ lông: thân, cổ phủ lông tơ xếp lớp; hai cánh từng sợi một. */
function coat(head: THREE.BufferGeometry) {
  const c = new Coat(), R = rng(77), skinCell = CELLS.da[0];
  // da bên dưới: chỉ để lấp kẽ giữa các lông
  const RING = 14, us = Array.from({ length: 40 }, (_, i) => (i / 39) * TOP), rows = us.map(u => Array.from({ length: RING + 1 }, (_, i) => { const a = (i / RING) * Math.PI * 2, s = skin(u, a), d = dye(u, a > Math.PI ? 2 * Math.PI - a : a, 0.5); return c.vert(s.p.addScaledVector(s.n, -0.0015 - 0.010 * sstep(TOP - 1.1, TOP - 0.3, u)), s.n, (skinCell[0] + skinCell[2]) / 2, (skinCell[1] + skinCell[3]) / 2, [d[0] * 0.7, d[1] * 0.7, d[2] * 0.7], [0, 0, 0, 0.5], spinePull(u)); }));
  for (let j = 0; j < us.length - 1; j++) for (let i = 0; i < RING; i++) c.face(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j][i], rows[j + 1][i + 1], rows[j + 1][i]);
  // lông thân: hàng trên phủ gốc hàng dưới, từ chẩm về đuôi; càng xa đầu càng dài
  let u = TOP, row = 0;
  while (u > 0.5) {
    const q = Math.min(u, TOP), s = spine(q), len = ramp1([[0, 0.15], [1.5, 0.125], [3, 0.095], [4.5, 0.078], [6.5, 0.062], [7.5, 0.050], [8.5, 0.041], [10, 0.033], [12, 0.027]], q), wide = len * mix(0.62, 0.50, sstep(6, 9, q)), round = Math.PI * (s.w + (s.up + s.dn) / 2), n = Math.max(7, Math.round(round / (wide * 0.44)));
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) * 0.5 + (R() - 0.5) * 0.35) / n) * Math.PI * 2, uu = clamp(q + (R() - 0.5) * 0.10, 0.3, TOP), k = skin(uu, a), b = a > Math.PI ? 2 * Math.PI - a : a, r = R(), t = dye(uu, b, r), L = len * (0.88 + 0.3 * R()), soft = b > 1.45 || q > 6.8, cells = soft ? CELLS.to : CELLS.than, lift = (soft ? 0.07 : 0.10) + 0.05 * R();
      c.quill({ o: k.p.clone().addScaledVector(k.n, -0.002), d: k.back.clone().addScaledVector(k.n, lift).add(v3((R() - 0.5) * 0.16, 0, 0)), n: k.n, len: L, wide: wide * (0.9 + 0.25 * R()), cell: cells[Math.floor(R() * cells.length)], seg: 3, droop: lift * 1.5, cup: 0.30, tint: [t[0] * 0.88, t[1] * 0.88, t[2] * 0.92], tip: [t[0] * 1.10, t[1] * 1.08, t[2] * 1.05], flex: 0.35, side: 0, phase: R(), hide: 0.55, skin: k.n, pull: p => spinePull(near(p, uu)) });
    }
    // bước tới hàng sau: chừng một phần ba chiều dài lông
    let go = len * 0.29; while (go > 0 && u > 0.5) { const a = spine(Math.min(TOP, u)), b = spine(Math.max(0, Math.min(TOP, u) - 0.02)); go -= Math.max(1e-4, Math.hypot(a.z - b.z, a.y - b.y)); u -= 0.02; } row++;
  }
  for (const side of [1, -1]) wing(c, side, R);
  crown(c, head, R); mane(c, R);
  return c.build();
}
const ramp1 = (s: [number, number][], u: number) => { for (let i = 1; i < s.length; i++) if (u <= s[i][0]) return mix(s[i - 1][1], s[i][1], (u - s[i - 1][0]) / (s[i][0] - s[i - 1][0])); return s.at(-1)![1]; };
/** Nút sống thân gần điểm `p` nhất, dò quanh `u`. */
const near = (p: THREE.Vector3, u: number) => { let b = u, d = 1e9; for (let q = Math.max(0, u - 2.2); q <= Math.min(TOP, u + 0.6); q += 0.1) { const s = spine(q), e = (s.z - p.z) ** 2 + (s.y - p.y) ** 2; if (e < d) { d = e; b = q; } } return b; };

/** Màu da đầu tại `p`, khớp với ảnh đầu do `dau.py` tô. */
function hue(p: THREE.Vector3): RGB {
  const o = own(p), y = o.y - 0.2915, z = o.z - 0.433, top = sstep(0.002, 0.020, y + 0.10 * (z - 0.01)), cheek = sstep(0.0175, 0.0060, Math.hypot((z - 0.004) * 0.62, y + 0.0155)) * 0.92, throat = sstep(-0.011, -0.024, y) * sstep(-0.03, 0.012, z) * 0.75 * (1 - cheek);
  return blend(blend(blend([0.0116, 0.163, 0.318], [0.006, 0.045, 0.187], top), [0.71, 0.89, 0.79], cheek), [0.133, 0.539, 0.491], throat).map(q => q * 1.75) as RGB;
}
/** Lông tơ trên đầu: phủ từ sau trán, quanh má ra gáy, chừa mặt và mắt; mọc xuôi từ mỏ về gáy. */
function crown(c: Coat, g: THREE.BufferGeometry, R: () => number) {
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), kept: THREE.Vector3[] = [], order = Array.from({ length: P.count }, (_, i) => i); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const i of order) {
    const p = new V().fromBufferAttribute(P, i), w = own(p), y = w.y - 0.2915, z = w.z - 0.433, x = Math.abs(w.x); if ((z > 0.021 - 0.4 * Math.max(0, -y - 0.008) && y > -0.024) || y < -0.066 || (z > 0.012 && y > 0.012) || z > 0.026) continue; if (Math.hypot((z - 0.010) / 0.0235, (y - 0.003) / 0.0145) < 1 && x > 0.010) continue; // chừa quanh mắt và vệt kẻ đuôi mắt
    const gap = 0.0062 * GROW; if (kept.some(k => k.distanceToSquared(p) < gap * gap)) continue; kept.push(p); const n = new V().fromBufferAttribute(N, i).normalize(), d = v3(0, y < 0.004 ? -0.55 - 12 * Math.max(0, -y - 0.012) : 0.05, -1); d.addScaledVector(n, -d.dot(n)); if (d.lengthSq() < 0.02) d.set(0, -1, 0); d.normalize();
    const t = hue(p), r = 0.90 + 0.2 * R(), rim = sstep(0.022, -0.004, z), L = (0.017 + 0.006 * R()) * GROW * mix(0.62, 1, rim); c.quill({ o: p.clone().addScaledVector(n, -0.0008), d: d.addScaledVector(n, mix(0.02, 0.09, rim)), n, len: L, wide: L * 0.62, cell: CELLS.to[Math.floor(R() * CELLS.to.length)], seg: 3, droop: 0.22, cup: 0.25, tint: [t[0] * r * 0.85, t[1] * r * 0.85, t[2] * r * 0.9], tip: [t[0] * r * 1.1, t[1] * r * 1.08, t[2] * r * 1.05], flex: 0.30, side: 0, phase: R(), hide: 0.35, skin: n, pull: q => { const k = own(q); return k.y < 0.268 && k.z < 0.42 ? spinePull(near(q, TOP - 0.6)) : [[HEAD, 1]]; } });
  }
}
/** Lông gáy: dài và mềm hơn lông cổ, xoã từ chẩm xuống lưng cổ thành một dải bờm, để cổ không ra hình ống. */
function mane(c: Coat, R: () => number) {
  for (let j = 0; j < 9; j++) for (let i = -3; i <= 3; i++) {
    const u = TOP - 0.25 - j * 0.42, a = (i + (j % 2) * 0.5) * 0.23 + (R() - 0.5) * 0.12, k = skin(clamp(u + (R() - 0.5) * 0.2, 0.3, TOP), a), edge = Math.abs(a) / 0.9, r = 0.92 + 0.16 * R(), L = (0.082 - 0.030 * edge) * (0.85 + 0.35 * R()) * mix(0.8, 1.1, sstep(0, 4, j)), t = blend(DEEP, AZURE, clamp(edge * 0.7 + 0.15 * R(), 0, 1)), e = blend(blend(DEEP, AZURE, 0.55), TEAL, clamp(edge * 0.75 + j * 0.05 + 0.2 * R(), 0, 1));
    c.quill({ o: k.p.clone().addScaledVector(k.n, 0.001), d: k.back.clone().addScaledVector(k.n, 0.30 - 0.12 * edge + 0.08 * R()).add(v3(Math.sin(a) * 0.35, 0, 0)), n: k.n, len: L, wide: L * 0.34, cell: CELLS.to[Math.floor(R() * CELLS.to.length)], seg: 5, droop: 0.42, cup: 0.25, tint: [t[0] * r, t[1] * r, t[2] * r], tip: [e[0] * r * 1.1, e[1] * r * 1.1, e[2] * r * 1.1], flex: 0.85, side: 0, phase: R(), hide: 0.4, skin: k.n, pull: spinePull(u) });
  }
}

/** Một cánh: ống xương, lông bay dài, ba lớp lông phủ ở trên, hai lớp ở dưới, lông vai che chỗ nối với lưng. */
function wing(c: Coat, side: number, R: () => number) {
  const S = v3(side, 1, 1), rad = (q: number) => ramp1([[0, 0.020], [0.6, 0.0135], [1.2, 0.0095], [2, 0.0078], [3, 0.003]], q), dir = (deg: number, dip: number) => { const a = (deg * Math.PI) / 180; return v3(Math.cos(a) * side, dip, -Math.sin(a)); }, da = CELLS.da[0];
  /** Hướng lông bay tại `q` trên tay cánh: đầu cánh gần như chĩa ngang, vào trong thì quay dần về đuôi. */ const aim = (q: number) => ramp1([[0, 112], [0.6, 104], [1, 98], [1.6, 86], [2, 72], [2.35, 50], [2.7, 28], [3, 7]], q), long = (q: number) => ramp1([[0, 0.22], [0.6, 0.31], [1, 0.36], [2, 0.42], [2.3, 0.47], [2.7, 0.53], [2.9, 0.52], [3, 0.45]], q);
  const shade = (q: number, r: number): [RGB, RGB] => { const k = 0.88 + 0.24 * r; return [[k, k, k], [k, k, k]]; };
  { // ống tay cánh
    const N = 8, ring = Array.from({ length: 19 }, (_, j) => { const q = (j / 18) * 3, p = armAt(q), r = rad(q); return Array.from({ length: N + 1 }, (_, i) => { const a = (i / N) * Math.PI * 2, n = v3(0, Math.sin(a), Math.cos(a)); return c.vert(p.clone().addScaledVector(n, r * 0.92).multiply(S), n, (da[0] + da[2]) / 2, (da[1] + da[3]) / 2, [0.022, 0.15, 0.34], [0, 0, 0, 0.3], armPull(q, side)); }); });
    for (let j = 0; j < 18; j++) for (let i = 0; i < N; i++) c.face(ring[j][i], ring[j + 1][i + 1], ring[j][i + 1], ring[j][i], ring[j + 1][i], ring[j + 1][i + 1]);
  }
  const qs: number[] = []; for (let i = 0; i < 10; i++) qs.push(3 - (i / 9.4)); for (let i = 0; i < 11; i++) qs.push(1.96 - (i / 11) * 0.98); for (let i = 0; i < 4; i++) qs.push(0.90 - i * 0.20);
  qs.forEach((q, i) => { // lông bay: sợi trong gối lên sợi ngoài
    const r = R(), first = i < 10, o = armAt(q).add(v3(0, -0.004 + i * 0.0007, -rad(q) * 0.5)).multiply(S), a = aim(q) + (R() - 0.5) * 2.5, L = long(q) * (i === 0 ? 0.86 : 1) * (0.97 + 0.06 * R()), [t0, t1] = shade(q, r), cells = first ? CELLS.canh : CELLS.trong;
    c.quill({ o, d: dir(a, -0.045), n: v3(0, 1, 0), len: L, wide: L * (first ? 0.150 : 0.215), cell: cells[i % cells.length], seg: 9, sweep: side * (first ? -0.30 : -0.16), droop: first ? -0.10 : 0.16, cup: 0.10, roll: side * 0.13, tint: t0, tip: t1, flex: first ? 0.55 : 0.30, side, phase: i * 0.137 % 1, hide: 0.42, pull: armPull(q, side) });
  });
  // lông phủ: xếp lớp từ mép trước ra sau; lớp ngoài cùng quấn qua mép trước nên không lộ tay cánh. `turn`: góc quanh ống tay, 90 là đỉnh, 0 là mép trước, -90 là mặt dưới
  const cover = (turn: number, n: number, part: number, wide: number, cells: Cell[], from: number, to: number, tone: (q: number, r: number) => [RGB, RGB], raise = 0) => {
    const b = (turn * Math.PI) / 180, top = turn > -20 ? 1 : -1; for (let i = 0; i < n; i++) {
      const q = mix(from, to, (i + 0.5 + (R() - 0.5) * 0.35) / n), L = long(q) * part * (0.92 + 0.16 * R()), r = rad(q) + 0.0015 + raise, b1 = b + (R() - 0.5) * 0.22, o = armAt(q).add(v3(0, Math.sin(b1) * r, Math.cos(b1) * r)).multiply(S), a = aim(q) * 0.96 + 3 + (R() - 0.5) * 6, [t0, t1] = tone(q, R());
      // mặt lông: gốc áp theo ống tay, rồi ngả dần cho chóp nằm rạp lên lớp dưới
      const n0 = v3(0, Math.sin(b), Math.max(0, Math.cos(b))), up = v3(0, top, 0).lerp(n0, 0.55).normalize(), d = dir(a, 0); d.addScaledVector(up, -d.dot(up)).normalize(); const slope = (Math.sin(b) * r - top * 0.004) / L; d.addScaledVector(v3(0, 1, 0), -slope * 0.4);
      c.quill({ o, d, n: up, len: L, wide: Math.max(L * wide, 0.024), cell: cells[Math.floor(R() * cells.length)], seg: 4, sweep: side * top * -0.14, droop: Math.max(0, Math.cos(b)) * 0.75 + 0.03, cup: 0.20, roll: side * top * 0.08, tint: t0, tip: t1, flex: top * part * (q > 1.9 ? 0.55 : 0.30), side, phase: R(), hide: 0.5, pull: armPull(q, side) });
    }
  };
  const tone = (a: RGB, b: RGB) => (q: number, r: number): [RGB, RGB] => { const k = 0.95 + 0.10 * r, e = blend(a, b, sstep(0.4, 2.9, q)); return [[e[0] * k * 0.92, e[1] * k * 0.92, e[2] * k * 0.94], [e[0] * k * 1.10, e[1] * k * 1.08, e[2] * k * 1.05]]; };
  cover(105, 26, 0.50, 0.30, CELLS.kim, 0.2, 2.95, () => [[0.95, 0.95, 0.95], [1.05, 1.05, 1.05]], 0.0045); cover(85, 28, 0.32, 0.36, CELLS.phu, 0.12, 2.9, tone(JADE, TEAL), 0.0055); cover(62, 34, 0.215, 0.42, CELLS.than, 0.05, 2.9, tone(TEAL, AZURE), 0.004); cover(38, 46, 0.15, 0.48, CELLS.than, 0, 2.9, tone(TEAL, AZURE), 0.0015); cover(16, 60, 0.105, 0.55, CELLS.to, 0, 2.95, tone(TEAL, AZURE), 0.001); cover(0, 64, 0.088, 0.6, CELLS.to, 0, 2.95, tone(TEAL, AZURE), 0.0007); cover(-14, 60, 0.085, 0.6, CELLS.to, 0, 2.95, tone(TEAL, AZURE), 0.0005);
  cover(-100, 24, 0.48, 0.32, CELLS.phu, 0.2, 2.92, tone(PEARL, JADE), 0.002); cover(-78, 28, 0.28, 0.42, CELLS.than, 0.1, 2.9, tone(PEARL, JADE), 0.001); cover(-52, 34, 0.17, 0.48, CELLS.than, 0.05, 2.9, tone(JADE, TEAL), 0.001); cover(-32, 40, 0.115, 0.55, CELLS.to, 0, 2.9, tone(TEAL, AZURE), 0.0005);
  // lông vai: từ lưng choàng ra gốc cánh
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { const z = 0.105 - i * 0.022, x = 0.016 + j * 0.016, r = R(), t = dye(5, 0.3, r), e = blend(t, TEAL, j / 5); c.quill({ o: v3(x, 0.052 - j * 0.0035, z).multiply(S), d: dir(118 - j * 9 - i * 1.5, -0.03), n: v3(side * 0.25, 1, 0), len: 0.085 + 0.012 * i, wide: 0.046, cell: CELLS.than[Math.floor(R() * CELLS.than.length)], seg: 3, droop: 0.16, cup: 0.25, tint: [e[0] * 0.8, e[1] * 0.8, e[2] * 0.85], tip: [e[0] * 1.15, e[1] * 1.12, e[2] * 1.08], flex: 0.3, side: 0, phase: R(), hide: 0.5, pull: [[B_CHEST, 0.75 - j * 0.12], [side > 0 ? 9 : 12, 0.25 + j * 0.12]] }); }
}

/** Các dải lông dài: đuôi mười một sợi, hai sợi giữa dài nhất; mào chín sợi, năm sợi giữa là lông đuôi thu nhỏ. */
function strands(B: THREE.Bone[], k: number): Strand[] {
  const out: Strand[] = [], tail = v3(0, spine(0.6).y, spine(0.6).z).sub(JP[B_TAIL]);
  for (let i = -5; i <= 5; i++) { const a = Math.abs(i), len = [1.95, 1.72, 1.48, 1.18, 0.88, 0.60][a], x = i * 0.0065; out.push({ bone: B[B_TAIL], at: tail.clone().add(v3(x, 0.004 - a * 0.0022, 0.012 * (a % 2))), dir: v3(i * 0.075, 0.05 - a * 0.012, -1).normalize(), up: v3(i * 0.05, 1, 0.05).normalize(), len: len * k, wide: (0.135 - a * 0.007) * k, cell: CELLS.duoi[a % CELLS.duoi.length], hold: [0.30, 0.006], arc: 0.30 - a * 0.12, wave: 1.05 + 0.12 * (a % 3) }); }
  for (let i = -4; i <= 4; i++) { const a = Math.abs(i), eyed = a < 3; out.push({ bone: B[HEAD], at: CREST.clone().add(v3(i * 0.0030, -a * 0.0012, -a * 0.0015).multiplyScalar(GROW)), dir: v3(i * 0.135, 0.80 - a * 0.05, -0.80 - a * 0.03).normalize(), up: v3(i * 0.12, 0.80, 0.80).normalize(), len: [0.33, 0.29, 0.235, 0.18, 0.13][a] * GROW * k, wide: (eyed ? 0.046 - a * 0.004 : 0.034) * GROW * k, cell: eyed ? CELLS.duoi[a === 1 ? 1 : a] : CELLS.mao[a % CELLS.mao.length], hold: [0.55, 0.06], arc: -0.95 - a * 0.10, wave: 0.55 }); }
  return out;
}
/** Chỗ khớp của các xương sống lúc nghỉ. */
const JP = JOINT.map(u => { const s = spine(Math.min(u, TOP)); return v3(0, s.y, s.z); });
/** Gốc mào, tính từ khớp đầu; đặt theo khối đầu. */
export const CREST = place(v3(0, 0.3165, 0.4240)).sub(JP[HEAD]);
export const HEAD_AT = JP[HEAD];

/** Thanh Loan: thân thon, cổ hạc, cánh lông mềm, đuôi lụa. Cánh đập thì thân nhún, cổ bù lại cho đầu lặng; đầu quay tìm chủ trước, thân liệng theo sau. */
export class Luan {
  group = new THREE.Group(); glow = glow(); wing: Wing = { beat: 0.3, rate: 5, fold: 0, rear: 0 }; private now: Wing = { ...this.wing }; feel = mood(); /** Đang cất tiếng to cỡ nào (0 tới 1). */ call = 0;
  private wS: Record<keyof Wing, Pair> = { beat: [0.3, 0], rate: [5, 0], fold: [0, 0], rear: [0, 0] }; private body = new THREE.Group(); private bones: THREE.Bone[] = []; private eyes: Face; private air: Air = { value: new THREE.Vector4() }; private tail: Streamers;
  private ph = Math.random() * 6; private t = Math.random() * 9; private was = new V(0, 0, 1); private av = 0; private bank: Pair = [0, 0]; private turn: Pair = [0, 0]; private pitch: Pair = [0, 0]; private born = false; private last = new V(); private v = 0; private face = new THREE.Quaternion(); private yaw: Pair = [0, 0]; private nod: Pair = [0, 0]; private tilt: Pair = [0, 0]; private bow = 0; private gz = new V(); private inv = new THREE.Matrix4();
  constructor(art: LuanArt, private span = 2.9) {
    const B = this.bones, add = (p: THREE.Object3D | null, w: THREE.Vector3, o = new V()) => { const b = new THREE.Bone(); b.position.copy(w).sub(o); p?.add(b); B.push(b); return b; };
    // thứ tự xương: 0 gốc đuôi, 1 hông, 2 ngực (gốc của cả bộ), 3 tới 7 cổ, 8 đầu, 9 tới 11 cánh trái, 12 tới 14 cánh phải
    const chest = new THREE.Bone(); chest.position.copy(JP[B_CHEST]); const hip = new THREE.Bone(); hip.position.copy(JP[B_HIP]).sub(JP[B_CHEST]); const tail = new THREE.Bone(); tail.position.copy(JP[B_TAIL]).sub(JP[B_HIP]); chest.add(hip); hip.add(tail); B.push(tail, hip, chest);
    let p: THREE.Bone = chest; for (let i = NECK; i <= HEAD; i++) p = add(p, JP[i], JP[i - 1]);
    for (const s of [1, -1]) { let q: THREE.Bone = chest, at = JP[B_CHEST]; for (let i = 0; i < 3; i++) { const w = ARM[i].clone().multiply(v3(s, 1, 1)); q = add(q, w, at); at = w; } }
    const mat = plumeMaterial(art.plume, art.plumeN, this.air, this.glow, SHEET), m = new THREE.SkinnedMesh(coat(art.head.geo), mat); m.add(chest); m.updateMatrixWorld(true); const sk = new THREE.Skeleton(B); m.bind(sk); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new V(), 1.6); this.body.add(m);
    this.eyes = new Face(art.face); this.eyes.origin.copy(JP[HEAD]); const hm = this.eyes.dress(enchant(silky(new THREE.MeshStandardMaterial({ map: art.head.map, normalMap: art.head.nor, roughness: 0.62 })), this.glow, 'vec3(0.5, 1.6, 1.8)')); hm.color.setScalar(art.light); { const key = hm.customProgramCacheKey.bind(hm); hm.customProgramCacheKey = () => `loan-${key()}`; }
    const hg = art.head.geo; if (!hg.getAttribute('skinIndex')) { const P = hg.getAttribute('position'), n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), q = new V(); for (let i = 0; i < n; i++) spinePull(P.getZ(i) > JP[HEAD].z + 0.03 || P.getY(i) > JP[HEAD].y + 0.01 ? TOP : near(q.fromBufferAttribute(P, i), TOP - 0.6)).forEach(([b, w], j) => { si[i * 4 + j] = b; sw[i * 4 + j] = w; }); hg.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); hg.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); }
    const h = new THREE.SkinnedMesh(hg, hm); h.bind(sk, new THREE.Matrix4()); h.castShadow = h.receiveShadow = true; h.boundingSphere = m.boundingSphere; this.body.add(h); this.body.scale.setScalar(span);
    this.tail = new Streamers(strands(B, span), mat); this.group.add(this.body, this.tail.mesh);
  }
  /** Chỗ mỏ trong thế giới. */
  beak(out: THREE.Vector3) { const j = this.eyes.spec.nose; return out.set(j[0], j[1], j[2]).sub(JP[HEAD]).applyMatrix4(this.bones[HEAD].matrixWorld); }
  /** Chóp một trong hai sợi đuôi dài, để rắc linh quang. */
  tip(out: THREE.Vector3) { return this.tail.tip(4 + Math.floor(Math.random() * 3), out); }
  /** `dir`: hướng bay. */
  pose(dt: number, pos: THREE.Vector3, dir: THREE.Vector3) {
    dt = Math.max(dt, 1e-3); const w = this.now, B = this.bones, hop = this.last.distanceToSquared(pos) > 100, jump = !this.born || hop; for (const q of Object.keys(w) as (keyof Wing)[]) w[q] = ease(this.wS[q], this.wing[q], q === 'rate' ? 0.6 : 0.45, dt); this.t += dt; const t = this.t;
    // hướng thân: quay theo cung tròn, có đà vào và ra khúc lượn
    const d0 = dir.clone().normalize(), d = this.was.clone(); if (jump) { if (this.born) this.tail.shift(pos.x - this.last.x, pos.y - this.last.y, pos.z - this.last.z); this.born = true; d.copy(d0); this.av = 0; } else this.v = mix(this.v, this.last.distanceTo(pos) / dt, damp(4, dt)); this.last.copy(pos);
    { const a = d.angleTo(d0); this.av = mix(this.av, Math.min(a * 6, 4.5), damp(8, dt)); if (a > 1e-4) { const x = new V().crossVectors(d, d0); if (x.lengthSq() < 1e-6) x.set(0, 1, 0); d.applyAxisAngle(x.normalize(), Math.min(a, this.av * dt)).normalize(); } }
    const turn = (this.was.x * d.z - this.was.z * d.x) / dt; this.was.copy(d); ease(this.turn, clamp(turn, -3, 3), 0.25, dt); ease(this.bank, clamp(turn * 0.62, -0.95, 0.95), 0.55, dt);
    // nhịp cánh: đập xuống chậm mà sâu, nâng lên nhẹ mà nhanh, cánh khép bớt lúc nâng
    this.ph += dt * w.rate * (1 + 0.22 * Math.cos(this.ph)); const P = (lag: number) => Math.sin(this.ph - lag), rise = Math.max(0, Math.cos(this.ph)), open = 1 - w.fold, b = w.beat, calm = 1 - Math.min(1, b * 1.5), breeze = Math.sin(t * 0.83) * 0.030 + Math.sin(t * 1.9 + 1) * 0.014;
    for (const [i, e] of [[9, 1], [12, -1]]) {
      const trim = calm * e * (Math.sin(t * 0.61) * 0.05 + this.bank[0] * 0.10); // lúc lượn hai cánh khẽ chỉnh lệch nhau
      B[i].rotation.set(-0.20 * b * Math.cos(this.ph) - 0.03, e * (w.fold * 0.60 + 0.16 * b * rise), e * ((0.13 + 0.10 * calm + 0.78 * b * P(0) + breeze) * open + 0.10 * w.fold) + trim, 'ZYX');
      B[i + 1].rotation.set(-0.06 * b * Math.cos(this.ph - 0.5), e * (w.fold * -0.55 - 0.30 * b * rise), e * ((-0.10 - 0.05 * calm + 0.40 * b * P(0.75)) * open), 'ZYX');
      B[i + 2].rotation.set(0.10 * b * Math.cos(this.ph - 0.9), e * (w.fold * 0.95 + 0.52 * b * Math.max(0, Math.cos(this.ph - 0.35))), e * ((-0.02 + 0.12 * calm + 0.50 * b * P(1.45) + breeze * 0.8) * open), 'ZYX');
    }
    const push = -Math.cos(this.ph - 0.45) * b, fast = clamp(this.v / 26, 0, 1); this.air.value.set(0.30 * calm + 0.16 + push * 0.85, 0.30 * calm + 0.16 + push * 0.85, 0.018 + 0.045 * fast, 0.10 + 0.14 * this.feel.joy + 0.10 * (1 - fast));
    // thân: nhún theo cánh, chếch mũi theo hướng bay, nghiêng vào khúc lượn
    const heave = -P(0.55) * 0.085 * b, up0 = new V(0, 1, 0), rear = w.rear, f = d.clone().multiplyScalar(1 - rear * 0.55).addScaledVector(up0, rear).normalize(), x = new V().crossVectors(up0.clone().addScaledVector(d, -rear * 1.4), f); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); const up = new V().crossVectors(f, x);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, f)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05 * b * Math.cos(this.ph) - 0.03, 0, this.bank[0], 'ZYX'))); this.face.slerp(q, jump ? 1 : damp(12, dt)); this.group.position.set(0, 0, 0); this.body.position.copy(pos).addScaledVector(up, heave * this.span); this.body.quaternion.copy(this.face); this.group.quaternion.identity();
    // đầu tìm chủ: đầu quay trước, cổ uốn theo sau; không có gì để nhìn thì ngó theo khúc lượn sắp tới
    const M = this.feel; let ty = clamp(-this.turn[0] * 0.42, -0.7, 0.7) + Math.sin(t * 0.37) * 0.10, tp = Math.sin(t * 0.29 + 2) * 0.05; if (M.look) { const g = this.gz.copy(M.look).applyMatrix4(this.inv.copy(this.body.matrixWorld).invert()).sub(JP[HEAD]).normalize(), a = Math.atan2(g.x, g.z); if (Math.abs(a) < 2.5) { ty = clamp(a, -1.35, 1.35); tp = clamp(Math.atan2(g.y, Math.hypot(g.x, g.z)), -0.95, 0.6); } }
    ease(this.yaw, ty, 0.55, dt, 2.6); ease(this.nod, tp + M.roar * 0.3 - M.joy * 0.12, 0.5, dt, 2); ease(this.tilt, clamp(-this.yaw[0] * 0.10 + (M.look ? Math.sin(t * 0.8) * 0.16 : 0) + M.joy * Math.sin(t * 2.1) * 0.22, -0.4, 0.4), 0.5, dt); this.bow = mix(this.bow, clamp(this.v / 30, 0, 1), damp(1.5, dt));
    for (let i = NECK; i <= HEAD; i++) { // sóng nhỏ lan từ ức lên đầu, ngược pha với cái nhún của thân nên đầu gần như đứng yên trong gió
      const k = (i - NECK) / (HEAD - NECK), y = this.yaw[0] * (0.07 + 0.15 * k), ripple = 0.055 * Math.sin(t * 0.95 - k * 2.6) * (1 - 0.6 * k), beat = b * (0.115 * Math.sin(this.ph - 0.55 - k * 0.5) * (1 - 1.7 * k)); B[i].rotation.set(-this.nod[0] * (0.08 + 0.13 * k) + beat + this.bow * (i < HEAD ? 0.075 : -0.36) + 0.02 * Math.sin(t * 0.7 + k * 3), y + ripple, -this.bank[0] * (0.05 + 0.10 * k) + this.tilt[0] * (i === HEAD ? 0.8 : 0.05), 'YXZ');
    }
    // hông và gốc đuôi: đi sau thân nửa nhịp, làm bánh lái
    B[B_HIP].rotation.set(0.045 * b * P(1.1) + 0.015 * Math.sin(t * 0.7), this.turn[0] * 0.05, 0); B[B_TAIL].rotation.set(0.11 * b * P(1.7) - 0.05 + rear * 0.5 + 0.03 * Math.sin(t * 0.9 + 1), this.turn[0] * 0.10, this.bank[0] * 0.22 + 0.04 * Math.sin(t * 0.6));
    this.group.updateMatrixWorld(true); this.tail.update(dt, this.body.position, this.span, 0.35 + 0.65 * fast);
    { const g = this.glow; M.rage = g.uRage.value; M.roar = this.call; M.hit = Math.min(1, g.uHit.value); M.dead = g.uDie.value; this.eyes.update(dt, B[HEAD], M); }
  }
}
