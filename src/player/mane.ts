import * as THREE from 'three';
import type { Rig } from './gown';
import type { Looks } from './looks';
import { Mane, type Lock, type Sheet } from './hair';
import { clamp, mix, noise2, rng, sstep } from '../core/noise';

const V = THREE.Vector3;
type V3 = THREE.Vector3;
const v = (x: number, y: number, z: number) => new V(x, y, z);
/** Gốc của xương đầu ở dáng gốc: mọi số đo dưới đây tính theo toạ độ dáng gốc (mét), đọc từ bản vẽ. */
const HEAD = v(0, 1.512, 0.014);

/** Nội suy Catmull-Rom qua các hàng số. */
export function track(rows: number[][], x: number): number[] {
  const n = rows.length - 1, i = clamp(Math.floor(x), 0, n - 1), f = x - i, a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(n, i + 2)];
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f));
}

// ---------- tóc chải trên đầu ----------
/** Tâm đầu; khối tóc và mặt da đều được coi là mặt hình sao nhìn từ đây. */
export const C = v(0, 1.665, 0.025);
/** Đường bao của khối tóc chải đo trên ba bản vẽ: bán kính từ tâm (trước, bên, sau), mỗi hàng ngẩng thêm 10 độ, từ -30 tới 90. */
export const SHELL = [[0.0990, 0.0860, 0.0890], [0.1000, 0.0868, 0.0900], [0.1010, 0.0872, 0.0911], [0.1025, 0.0862, 0.0926], [0.1050, 0.0857, 0.0941], [0.1083, 0.0863, 0.0949], [0.1103, 0.0881, 0.0950], [0.1097, 0.0909, 0.0946], [0.1058, 0.0924, 0.0930], [0.1013, 0.0925, 0.0912], [0.0968, 0.0918, 0.0900], [0.0926, 0.0908, 0.0892], [0.0900, 0.0900, 0.0900]];
function shell(x: number, y: number, z: number) {
  const h = Math.hypot(x, z) + 1e-6, e = Math.atan2(y, h) * 57.29578, [f, s, b] = track(SHELL, (e + 30) / 10), n = mix(2.3, 2, sstep(15, 65, e));
  return Math.pow(Math.pow(Math.abs(z) / h / (z > 0 ? f : b), n) + Math.pow(Math.abs(x) / h / s, n), -1 / n);
}
/** Đai búi: tâm mép dưới, trục nghiêng ra sau, bán kính chỗ tóc chui vào. */
const BAND = { c: v(0, 1.7435, -0.0203), front: v(0, 0.4067, 0.9135), r: 0.0226 };
/** Đường chải bên trái, từ giữa trán vòng qua thái dương, trên tai, ra giữa gáy: chân tóc, hai điểm lái, góc đi vào đai (độ). Ở thái dương tóc được vuốt ngang ra sau rồi mới hất lên đai. */
export const FLOW: number[][] = [
  [0, 1.6790, 0.1240, 0, 1.722, 0.122, 0, 1.7605, 0.055, 0], [0.0125, 1.6850, 0.1225, 0.016, 1.724, 0.120, 0.0125, 1.760, 0.054, 10], [0.0265, 1.6890, 0.1160, 0.036, 1.724, 0.110, 0.0270, 1.757, 0.048, 24], [0.0440, 1.6740, 0.1145, 0.060, 1.713, 0.092, 0.0430, 1.751, 0.036, 42],
  [0.0548, 1.6500, 0.1070, 0.076, 1.690, 0.072, 0.0600, 1.740, 0.015, 64], [0.0605, 1.6435, 0.0945, 0.0845, 1.668, 0.056, 0.0720, 1.722, -0.008, 88], [0.0665, 1.6440, 0.0745, 0.0880, 1.655, 0.040, 0.0790, 1.698, -0.026, 112], [0.0742, 1.6415, 0.0500, 0.0890, 1.647, 0.020, 0.0790, 1.678, -0.036, 130],
  [0.0815, 1.6385, 0.0270, 0.0880, 1.644, 0.002, 0.0740, 1.670, -0.043, 141], [0.0840, 1.6400, 0.0050, 0.0840, 1.648, -0.014, 0.0660, 1.674, -0.050, 149], [0.0790, 1.6450, -0.0160, 0.0740, 1.657, -0.032, 0.0540, 1.686, -0.057, 156], [0.0640, 1.6500, -0.0370, 0.0570, 1.667, -0.048, 0.0390, 1.700, -0.061, 163],
  [0.0360, 1.6530, -0.0570, 0.0320, 1.673, -0.064, 0.0200, 1.708, -0.063, 171], [0, 1.6540, -0.0660, 0, 1.675, -0.070, 0, 1.712, -0.064, 180],
];
const flip = (r: number[], back: boolean) => r.map((x, i) => (i === 9 ? (back ? 360 - x : -x) : i % 3 ? x : -x));
const FLOWS = [flip(FLOW[1], false), ...FLOW, flip(FLOW[FLOW.length - 2], true)], ST = FLOW.length - 1;
const half = (s: number) => { s = ((s % 1) + 1) % 1; return s > 0.5 ? 1 - s : s; };
/** 0 ở trán và thái dương, 1 từ trên tai ra gáy: ở đó mép tóc chải hở khỏi da, cuộn vào và phủ lên tóc buông. */
const rear = (s: number) => sstep(6.2, 7.6, half(s) * 2 * ST);

/** Mặt da của đầu nhìn từ `C`: bán kính theo phương vị và góc ngẩng, đo một lần trên lưới mặt, nên mặt có được nắn lại thì chân tóc vẫn bám đúng. */
export function hide(...list: { g?: THREE.BufferGeometry; at: V3 }[]) {
  const W = 240, H = 120, r = new Float32Array(W * H), cx = (x: number, z: number) => (Math.atan2(x, z) / 6.28319 + 0.5) * W, cy = (x: number, y: number, z: number) => ((Math.atan2(y, Math.hypot(x, z)) * 57.29578 + 80) / 140) * H;
  for (const { g, at } of list) if (g) {
    const P = g.attributes.position, I = g.index!.array, q = [0, 1, 2].map(() => [0, 0, 0]);
    for (let i = 0; i < I.length; i += 3) {
      for (let k = 0; k < 3; k++) { const x = P.getX(I[i + k]) + at.x - C.x, y = P.getY(I[i + k]) + at.y - C.y, z = P.getZ(I[i + k]) + at.z - C.z; q[k][0] = cx(x, z); q[k][1] = cy(x, y, z); q[k][2] = Math.hypot(x, y, z); }
      const [a, b, c] = q, x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (x1 - x0 > W / 2 || Math.abs(d) < 1e-9) continue;
      for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)); y <= Math.min(H - 1, Math.max(a[1], b[1], c[1]) + 0.5); y++) for (let x = Math.max(0, Math.ceil(x0 - 0.5)); x <= Math.min(W - 1, x1 + 0.5); x++) {
        const s = clamp(((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, 0, 1), t = clamp(((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d, 0, 1), m = Math.min(1, 1 / (s + t + 1e-9)), R = a[2] + (b[2] - a[2]) * s * m + (c[2] - a[2]) * t * m; if (R > r[y * W + x]) r[y * W + x] = R;
      }
    }
  }
  if (list[0].g) {
    for (let k = 0; k < 14; k++) { const o = r.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (!o[y * W + x]) { let s = 0, n = 0; for (const j of [-1, 1, -W, W]) { const w = o[y * W + x + j]; if (w) { s += w; n++; } } if (n) r[y * W + x] = s / n; } }
  }
  return (x: number, y: number, z: number) => { const a = clamp(cx(x, z), 0, W - 1.001), b = clamp(cy(x, y, z), 0, H - 1.001), i = a | 0, j = b | 0, f = a - i, e = b - j, k = j * W + i, p = [r[k], r[k + 1], r[k + W], r[k + W + 1]]; return Math.min(...p) > 0 ? mix(mix(p[0], p[1], f), mix(p[2], p[3], f), e) : 0; };
}

/** Gom các mặt lưới và dải tóc tĩnh gắn liền với đầu. hairT: hướng sợi và độ sáng. */
class Still {
  private P: number[] = []; private N: number[] = []; private U: number[] = []; private T: number[] = []; private Z: number[] = []; private I: number[] = [];
  private put(p: V3, n: V3, u: number, w: number, t: V3, s: number, z = 0, q = 1) { this.P.push(p.x - HEAD.x, p.y - HEAD.y, p.z - HEAD.z); this.N.push(n.x, n.y, n.z); this.U.push(u, w); this.T.push(t.x, t.y, t.z, s); this.Z.push(z, q); }
  /** Mặt cong nu × nk; pháp tuyến và hướng sợi tính từ chính mặt đó. */
  sheet(nu: number, nk: number, at: (i: number, j: number) => V3, uv: (i: number, j: number) => [number, number], shade: (i: number, j: number) => number, loop = false) {
    const G: V3[][] = []; for (let j = 0; j <= nk; j++) { G.push([]); for (let i = 0; i <= nu; i++) G[j].push(at(i, j).clone()); }
    const a = new V(), b = new V(), n = new V(), first = this.P.length / 3;
    for (let j = 0; j <= nk; j++) for (let i = 0; i <= nu; i++) {
      const l = i ? i - 1 : loop ? nu - 1 : 0, r = i < nu ? i + 1 : loop ? 1 : nu; a.subVectors(G[j][r], G[j][l]); b.subVectors(G[Math.min(nk, j + 1)][i], G[Math.max(0, j - 1)][i]).normalize(); n.crossVectors(a, b).normalize(); this.put(G[j][i], n, ...uv(i, j), b, shade(i, j));
    }
    for (let j = 0; j < nk; j++) for (let i = 0; i < nu; i++) { const q = first + j * (nu + 1) + i, w = q + nu + 1; if (G[j][i + 1].distanceTo(G[j + 1][i]) < G[j][i].distanceTo(G[j + 1][i + 1])) this.I.push(q, q + 1, w, q + 1, w + 1, w); else this.I.push(q, q + 1, w + 1, q, w + 1, w); } // chẻ ô theo đường chéo ngắn để vân sợi không gãy khúc
  }
  /** Một lọn dẹt đi theo đường `at` (0 gốc, 1 ngọn), mặt quay theo `out`. `lift`: xích về phía mắt bao nhiêu khi so nông sâu, để lọn không cắt răng cưa vào mặt tóc bên dưới. */
  strip(seg: number | number[], at: (k: number) => V3, out: (k: number) => V3, w: (k: number) => number, lane: number, shade: (k: number) => number, tilt = 0, lift: (k: number) => number = () => 0.002) {
    const p = new V(), t = new V(), n = new V(), s = new V(), q = new V(), first = this.P.length / 3, ks = typeof seg === 'number' ? Array.from({ length: seg + 1 }, (_, j) => j / seg) : seg, ws = ks.map(w), wide = Math.max(...ws);
    for (let j = 0; j < ks.length; j++) {
      const k = ks[j]; t.copy(at(Math.min(1, k + 0.02))).sub(p.copy(at(Math.max(0, k - 0.02)))).normalize(); p.copy(at(k)); n.copy(out(k)); n.addScaledVector(t, -n.dot(t)).normalize(); s.crossVectors(t, n); if (tilt) { n.addScaledVector(s, tilt).normalize(); s.crossVectors(t, n); }
      for (const e of [-1, 1]) this.put(q.copy(p).addScaledVector(s, e * ws[j]), n.clone().addScaledVector(s, e * 0.3).normalize(), (lane + 0.5 + e * 0.47) / 8, k, t, shade(k), lift(k), Math.max(0.02, ws[j] / wide));
      if (j) this.I.push(first + j * 2 - 2, first + j * 2 - 1, first + j * 2, first + j * 2 - 1, first + j * 2 + 1, first + j * 2);
    }
  }
  mesh(mat: THREE.Material, name: string) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('hairT', new THREE.Float32BufferAttribute(this.T, 4)); g.setAttribute('hairZ', new THREE.Float32BufferAttribute(this.Z, 2)); g.setIndex(this.I);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.name = name; return m;
  }
}

/** Tóc chải ôm đầu: mặt nền có gợn từng lọn, lọn mảnh nằm trên, chân tóc lún phún, tóc mai trước tai và mảng tóc sát gáy. */
function dome(L: Looks, face?: THREE.BufferGeometry) {
  const R = rng(17), skin = hide({ g: face, at: v(0, 0, 0) }), NU = 208, NK = 27, G: V3[][] = [], N: V3[][] = [], POW = 1.1;
  /** Đặt điểm cách mặt da `h` theo phương từ tâm đầu. */
  const onSkin = (p: V3, h: number) => { const d = p.sub(C), l = d.length(), r = skin(d.x, d.y, d.z); return d.multiplyScalar(((r && Math.abs(r - l) < 0.014 ? r : l) + h) / l).add(C); };
  const noise = (s: number, k: number) => { const w = s + 0.006 * Math.sin(k * 5 + s * 40); return [noise2(w * 30, k * 1.1, 30), noise2(w * 78, k * 1.7 + 7, 78)]; };
  const comb = (s: number, k: number) => {
    s = ((s % 1) + 1) % 1; const m = s > 0.5 ? -1 : 1, q = track(FLOWS, 1 + half(s) * 2 * ST), a = (q[9] * Math.PI) / 180, { c, front, r } = BAND, e = rear(s), B = onSkin(v(q[0], q[1], q[2]), 0), A = v(c.x + Math.sin(a) * r, c.y + front.y * Math.cos(a) * r, c.z + front.z * Math.cos(a) * r);
    const n = 1 - k, w0 = n * n * n, w1 = 3 * n * n * k, w2 = 3 * n * k * k, w3 = k * k * k, p = v(q[0] * w0 + q[3] * w1 + q[6] * w2 + A.x * w3, q[1] * w0 + q[4] * w1 + q[7] * w2 + A.y * w3, q[2] * w0 + q[5] * w1 + q[8] * w2 + A.z * w3).sub(C);
    const gap = (o: V3) => { o.sub(C); return o.length() - shell(o.x, o.y, o.z); }, [n1, n2] = noise(s, k), puff = sstep(0.02, 0.2, k) * (1 - sstep(0.75, 1, k)), mid = Math.max(0, 1 - half(s) / 0.052);
    const l = shell(p.x, p.y, p.z) + gap(B) * (1 - e) * (1 - sstep(0, 0.30, k)) + gap(A) * sstep(0.74, 1, k) + (n1 * 0.0022 + n2 * 0.0011) * puff + mid * mid * (3 - 2 * mid) * 0.003 * sstep(0.01, 0.10, k) * (1 - sstep(0.35, 0.65, k));
    p.multiplyScalar(l / p.length()).add(C); p.x *= m; return p;
  };
  for (let j = 0; j <= NK; j++) { G.push([]); for (let i = 0; i <= NU; i++) G[j].push(i === NU ? G[j][0] : comb(i / NU, Math.pow(j / NK, POW))); }
  { const a = new V(), b = new V(); for (let j = 0; j <= NK; j++) { N.push([]); for (let i = 0; i <= NU; i++) { a.subVectors(G[j][(i + 1) % NU], G[j][(i + NU - 1) % NU]); b.subVectors(G[Math.min(NK, j + 1)][i], G[Math.max(0, j - 1)][i]); N[j].push(new V().crossVectors(a, b).normalize()); } } }
  /** Điểm trên mặt tóc chải. s: vòng quanh đầu (0 giữa trán, 0.25 tai trái, 0.5 gáy), k: 0 ở chân tóc, 1 ở đai, h: cao hơn mặt tóc bao nhiêu. */
  const cell = (T: V3[][], s: number, k: number, o = new V()) => { const x = (((s % 1) + 1) % 1) * NU, y = Math.pow(clamp(k, 0, 1), 1 / POW) * NK, i = Math.min(NU - 1, x | 0), j = Math.min(NK - 1, y | 0), f = x - i, e = y - j; return o.set(0, 0, 0).addScaledVector(T[j][i], (1 - f) * (1 - e)).addScaledVector(T[j][i + 1], f * (1 - e)).addScaledVector(T[j + 1][i], (1 - f) * e).addScaledVector(T[j + 1][i + 1], f * e); };
  const nor = (s: number, k: number) => cell(N, s, k).normalize(), at = (s: number, k: number, h: number) => cell(G, s, k).addScaledVector(cell(N, s, k).normalize(), h);
  // chia đều theo bề ngang thật của dòng tóc, để sợi trên ảnh to nhỏ như nhau
  const sum = [0]; for (let i = 0; i < NU; i++) sum.push(sum[i] + [5, 11, 17].reduce((q, j) => q + G[j][i].distanceTo(G[j][i + 1]), 0) / 3);
  const span = sum[NU], tiles = Math.round(span / 0.05), pick = (u: number) => { const w = u * span; let i = 0; while (i < NU - 1 && sum[i + 1] < w) i++; return (i + (w - sum[i]) / (sum[i + 1] - sum[i])) / NU; };
  const wide = (s: number, k: number) => { const x = Math.min(NU - 1, (((s % 1) + 1) % 1) * NU | 0), j = Math.round(Math.pow(clamp(k, 0, 1), 1 / POW) * NK); return clamp((G[j][x].distanceTo(G[j][x + 1]) * NU) / span, 0.25, 1.25); };
  /** Khe giữa các lọn tối, lưng lọn sáng. */
  const clump = (s: number, k: number) => { const [a, b] = noise(((s % 1) + 1) % 1, k); return 1 + clamp(a * 0.42 + b * 0.24, -0.38, 0.22); }, lift = (h: number) => (K: number) => h * (1 - sstep(0.86, 0.95, K));
  const grid = (a: number, b: number) => [0, ...Array.from({ length: 21 }, (_, j) => (j / 20 - a) / (b - a)).filter(t => t > 0.02 && t < 0.98), 1]; // các lọn gấp khúc ở cùng hàng nên không cắt răng cưa vào nhau
  const base = new Still(), top = new Still(), edge = new Still(), kk = (j: number) => Math.pow((j - 3) / NK, POW);
  base.sheet(NU, NK + 3, (i, j) => {
    const s = i / NU, e = rear(s), p = G[Math.max(0, j - 3)][i].clone(); if (j >= 3) return p.addScaledVector(N[j - 3][i], -0.0012 * (1 - e) * (1 - sstep(0, 0.06, kk(j))));
    const q = 3 - j, d = v(p.x, 0, p.z - 0.03).normalize(), w = mix([0, 0.0018, 0.0030, 0.0050][q], [0, 0.0014, 0.0050, 0.0120][q], e), y = mix([0, 0.0020, 0.0035, 0.0050][q], [0, 0.0010, 0.0012, -0.0010][q], e); return p.addScaledVector(d, -w - 0.0012 * (1 - e)).add(v(0, -y, 0)); // trán: luồn xuống dưới da; sau tai và gáy: bo tròn rồi cuộn vào trong
  }, (i, j) => [(sum[i] / span) * tiles, Math.max(0, kk(Math.max(3, j))) * 0.94 + 0.03], (i, j) => { const e = sstep(7.2, 8.6, half(i / NU) * 2 * ST), w = mix(0.62, 0.45, sstep(4.6, 6.0, half(i / NU) * 2 * ST)); if (j < 3) return mix(w, [0.6, 0.85, 0.95][j], e); const k = kk(j); return mix(mix(w, 1, sstep(0, 0.20, k)), 1, e) * mix(1, 0.55, sstep(0.88, 1, k)) * clump(i / NU, k); }, true);
  // lọn mảnh nằm trên: chạy từ chân tóc hoặc giữa chừng tới đai
  const spindle = (k: number) => sstep(-0.02, 0.16, k) * (1 - 0.65 * sstep(0.7, 1.05, k));
  for (let q = 0; q < 210; q++) {
    const s0 = pick((q + R()) / 210), k0 = R() < 0.45 ? 0.05 : R() * 0.5, k1 = 1 - R() * 0.10, dr = (R() - 0.5) * 0.016, h0 = 0.0005 + R() * 0.0012, w0 = mix(0.0022, 0.0048, R()), tone = mix(0.90, 1.12, R()), K = (k: number) => mix(k0, k1, k), up = lift(mix(0.0022, 0.0050, R()));
    top.strip(grid(k0, k1), k => at(s0 + dr * k, K(k), 0.0006 + h0 * Math.sin(Math.PI * clamp(k * 0.92 + 0.05, 0, 1))), k => nor(s0 + dr * k, K(k)), k => w0 * wide(s0, K(k)) * spindle(k), (R() * 6) | 0, k => tone * clump(s0 + dr * k, K(k)) * mix(1, 0.55, sstep(0.88, 1, K(k))), (R() - 0.5) * 0.12, k => up(K(k)));
  }
  // chòm giữa trán, xoè ra giữa hai lọn mai
  for (let q = 0; q < 34; q++) {
    const s0 = ((q + R()) / 34 - 0.5) * 0.080, k1 = mix(0.42, 0.75, R()), h0 = 0.0012 + R() * 0.0022, w0 = mix(0.0022, 0.0042, R()), tone = mix(0.90, 1.12, R());
    top.strip(grid(0, k1), k => at(s0 * (1 + 0.18 * k), 0.012 + k * k1, 0.0004 + h0 * Math.sin(Math.PI * clamp(k * 1.1, 0, 1))), k => nor(s0, k * k1), k => w0 * spindle(k), (R() * 6) | 0, k => tone * clump(s0 * (1 + 0.18 * k), k * k1), (R() - 0.5) * 0.12, () => h0 + 0.0030);
  }
  // chân tóc ở trán và thái dương: lông tơ thưa dần xuống da rồi nhập vào lớp chải (hai làn cuối của ảnh sợi tóc)
  for (let q = 0; q < 230; q++) {
    const s0 = ((q + R()) / 230 - 0.5) * 0.52, low = 0.0010 + R() * 0.0026, end = 0.12 + R() * 0.14, w0 = mix(0.0026, 0.0046, R()), dr = (R() - 0.5) * 0.02, root = at(s0, 0, 0), up = at(s0, 0.07, 0).sub(root).normalize(), n0 = nor(s0, 0.04), tone = mix(0.72, 0.92, R()), a = 0.24;
    edge.strip(6, k => (k < a ? onSkin(root.clone().addScaledVector(up, -low * (1 - k / a)), 0.0005) : at(s0 + dr * (k - a), ((k - a) / (1 - a)) * end, 0.0005 + 0.0006 * (k - a))), k => (k < a ? n0 : nor(s0 + dr * k, k * end)), k => w0 * mix(1, 0.6, k), 6 + ((R() * 2) | 0), k => mix(tone, 1, k));
  }
  // tóc mai trước tai: sợi mảnh rủ kín mảng đã vẽ trên da, để cùng màu và cùng chất với tóc. Mỗi hàng: cao, mép sau, mép trước.
  const BURN = [[1.6460, 0.0375, 0.0745], [1.6340, 0.0398, 0.0722], [1.6220, 0.0430, 0.0690], [1.6100, 0.0474, 0.0648], [1.5980, 0.0516, 0.0602], [1.5860, 0.0548, 0.0572]], hem = (z: number) => track([[1.6400, 0], [1.6385, 0], [1.6415, 0], [1.6440, 0], [1.6435, 0]], z < 0.027 ? (z - 0.005) / 0.022 : z < 0.05 ? 1 + (z - 0.027) / 0.023 : 2 + (z - 0.05) / 0.0245)[0];
  for (let q = 0; q < 170; q++) {
    const m = q % 2 ? 1 : -1, e = ((q >> 1) + R()) / 85, d = Math.abs(e - 0.5) * 2, y0 = hem(mix(0.0385, 0.0742, e)) - 0.0008, y1 = Math.min(1.632, 1.5895 + 0.020 * d * d + 0.026 * R() * R()), w0 = mix(0.0012, 0.0026, R()), tone = mix(0.62, 0.90, R()), h = mix(0.0003, 0.0012, R());
    const pt = (k: number) => { const y = mix(y0, y1, k), [, a, b] = track(BURN, (1.6460 - y) / 0.012); return onSkin(v(m * 0.066, y, mix(a - (m < 0 ? 0.0012 : 0), b, e)), h * Math.min(1, 0.3 + k * 4) * (1 - k * k) + 0.0003); };
    edge.strip(7, pt, k => pt(k).sub(C).normalize(), k => w0 * sstep(-0.1, 0.25, k) * (1 - 0.95 * k * k), R() < 0.6 ? 6 + ((R() * 2) | 0) : (R() * 6) | 0, () => tone, 0, () => 0.0030);
  }
  // tóc trước tai vuốt ngược lên, ôm qua chóp tai rồi luồn vào dưới mép tóc chải. Mỗi hàng (dọc theo chóp tai, từ trước ra sau): z và cao của mép dưới, z và cao của mép trên, ngang.
  const EAR = [[0.0480, 1.6100, 0.0570, 1.6420, 0.0665], [0.0430, 1.6165, 0.0500, 1.6420, 0.0690], [0.0388, 1.6232, 0.0430, 1.6415, 0.0715], [0.0345, 1.6283, 0.0370, 1.6410, 0.0745], [0.0296, 1.6312, 0.0310, 1.6400, 0.0770], [0.0244, 1.6328, 0.0250, 1.6395, 0.0790], [0.0192, 1.6346, 0.0190, 1.6395, 0.0800], [0.0140, 1.6372, 0.0130, 1.6400, 0.0800], [0.0090, 1.6402, 0.0080, 1.6405, 0.0790]];
  for (let q = 0; q < 84; q++) {
    const m = q % 2 ? 1 : -1, f = Math.pow(((q >> 1) + R()) / 42, 1.2), t0 = R() * 0.30, t1 = mix(0.72, 1, R()), w0 = mix(0.0009, 0.0020, R()), tone = mix(0.64, 0.92, R()), h = mix(0.0006, 0.0016, R());
    const pt = (k: number) => { const [z0, y0, z1, y1, x] = track(EAR, mix(t0, t1, k) * 8), g = f * (1 - 0.35 * k); return onSkin(v(m * x, mix(y0, y1, g), mix(z0, z1, g)), h); };
    edge.strip(9, pt, k => pt(k).sub(C).normalize(), k => w0 * sstep(-0.05, 0.2, k) * (1 - 0.9 * sstep(0.7, 1, k)), R() < 0.5 ? 6 + ((R() * 2) | 0) : (R() * 6) | 0, () => tone, 0, () => 0.0028);
  }
  // mảng tóc sát da đầu: lót sau tai và gáy, lộ ra khi tóc dài bay lên; mép dưới đi theo viền trước của tóc buông
  const NAPE = [[1.6680, 0.0670, 0.0630, 0.0080], [1.6460, 0.0630, 0.0640, 0.0085], [1.6200, 0.0602, 0.0662, 0.0100], [1.5980, 0.0540, 0.0645, 0.0100], [1.5800, 0.0490, 0.0620, 0.0100]], low = (z: number) => clamp(1.602 + (z + 0.012) * 1.6, 1.585, 1.6210);
  const nape = (f: number, k: number, h: number) => { const y = mix(1.668, low(0.010 - Math.cos(f) * 0.065), k), i = y > 1.646 ? (1.668 - y) / 0.022 : y > 1.62 ? 1 + (1.646 - y) / 0.026 : y > 1.598 ? 2 + (1.62 - y) / 0.022 : 3 + (1.598 - y) / 0.018, [, a, b, z0] = track(NAPE, i); return v(Math.sin(f) * (a + h), y, z0 - Math.cos(f) * (b + h)); };
  base.sheet(36, 7, (i, j) => nape((i / 36 - 0.5) * 4.2, (j / 7) * 0.86, j === 7 ? -0.0025 : 0), (i, j) => [i / 14, 0.1 + j * 0.1], () => 0.72);
  for (let q = 0; q < 210; q++) { const f = ((q + R()) / 210 - 0.5) * 4.0, k0 = mix(0.1, 0.65, R()), k1 = 0.86 + 0.36 * R() * R(), w0 = mix(0.0009, 0.0022, R()), dr = -Math.sign(f) * mix(0.02, 0.09, R()) * sstep(0.2, 1.4, Math.abs(f)), tone = mix(0.62, 0.92, R()); top.strip(5, k => nape(f + dr * k, mix(k0, k1, k), 0.0005 + 0.0014 * k * (1 - k)), () => v(Math.sin(f), 0, -Math.cos(f)), k => w0 * (1 - 0.94 * k * k), (R() * 6) | 0, () => tone, 0, () => 0.0012); }
  // viền dưới và hai bên mảng gáy: lông tơ mờ dần xuống da cổ
  for (let q = 0; q < 90; q++) { const f = ((q + R()) / 90 - 0.5) * 4.1, len = mix(0.06, 0.22, R()), w0 = mix(0.0022, 0.0040, R()), dr = -Math.sign(f) * mix(0.02, 0.09, R()) * sstep(0.2, 1.4, Math.abs(f)), tone = mix(0.62, 0.86, R()); edge.strip(5, k => nape(f + dr * k, 0.80 + (0.08 + len) * k, 0.0008), () => v(Math.sin(f), 0, -Math.cos(f)), k => w0 * (1 - 0.5 * k), 6 + ((R() * 2) | 0), () => tone); }
  // sợi lơi sau gáy rủ qua mép tóc chải xuống tóc buông, để mép không thành một đường cắt
  for (let q = 0; q < 80; q++) { const m = q % 2 ? 1 : -1, s0 = m * mix(0.350, 0.5, q < 26 ? mix(0.55, 1, R()) : R()), k0 = mix(0.05, 0.20, R()), a = at(s0 - m * 0.006, k0, 0.0010), b = at(s0 + m * 0.002, 0, 0.0016), d = v(b.x, 0, b.z - 0.01).normalize(), c = b.clone().addScaledVector(d, mix(-0.004, 0.000, R())).add(v(0, -mix(0.008, 0.034, R()), -0.005)), w0 = mix(0.0005, 0.0016, R()), tone = mix(0.84, 1.02, R()); top.strip(8, k => a.clone().multiplyScalar((1 - k) * (1 - k)).addScaledVector(b, 2 * k * (1 - k)).addScaledVector(c, k * k), () => d, k => w0 * sstep(-0.05, 0.3, k) * (1 - 0.9 * k * k), (R() * 6) | 0, () => tone, 0, () => 0.004); }
  // vài sợi con dựng ở gốc mão và bay nhẹ trên đỉnh đầu
  for (let q = 0; q < 46; q++) { const s0 = R(), k0 = mix(0.45, 0.86, R()), len = mix(0.10, 0.22, R()), h = mix(0.0015, 0.0055, R() * R()), dr = (R() - 0.5) * 0.03; top.strip(6, k => at(s0 + dr * k, Math.min(0.985, k0 + len * k), 0.0004 + h * Math.pow(k, 1.6)), k => nor(s0, k0), k => 0.00035 * (1 - 0.7 * k), 2, () => 1.1); }
  /** Điểm trên mặt tóc phía trước có (x, y) cho trước, nhô cao `h`. */
  const spot = (x: number, y: number, h: number) => { let s = 0, k = 0, e = 1e9; const f = (S: number, K: number) => { const p = cell(G, S, K); return Math.hypot(p.x - x, p.y - y); }; for (let i = 0; i < 24; i++) for (let j = 0; j < 14; j++) { const q = f(i / 110, j / 26); if (q < e) { e = q; s = i / 110; k = j / 26; } } for (let d = 0.02; d > 0.0004; d *= 0.6) for (const [a, b] of [[d / 4, 0], [-d / 4, 0], [0, d], [0, -d]]) { const S = Math.max(0, s + a), K = clamp(k + b, 0, 1), q = f(S, K); if (q < e) { e = q; s = S; k = K; } } return at(s, k, h); };
  const meshes = [base.mesh(L.comb, 'tóc chải'), top.mesh(L.hair, 'tóc tơ'), edge.mesh(L.fuzz, 'lông tơ')]; meshes[2].castShadow = false; const outer = hide({ g: face, at: v(0, 0, 0) }, { g: meshes[0].geometry, at: HEAD });
  return { meshes, skull: { at: C.clone().sub(HEAD), r: outer }, at, spot, clear: (p: V3, h: number) => { const d = p.clone().sub(C), r = skin(d.x, d.y, d.z), l = d.length(); return r && l < r + h && l > r - 0.02 ? p.copy(d.multiplyScalar((r + h) / l).add(C)) : p; } };
}

/** Tóc của nhân vật: phần chải gắn vào đầu, phần dài mô phỏng. `face`: lưới mặt ở dáng gốc, để chân tóc bám đúng da. */
export function makeMane({ spine, head, trunk, arms }: Rig, L: Looks, face?: THREE.BufferGeometry): Mane {
  const { meshes, skull, at, spot, clear } = dome(L, face); for (const m of meshes) head.add(m);
  const R = rng(46), local = (x: number, y: number, z: number) => v(x, y, z).sub(HEAD);
  // tóc buông: chân tóc nằm dưới mép tóc chải, từ tai này vòng qua gáy sang tai kia. Mỗi hàng: cao, nửa rộng, z ở hai mép, z ở giữa.
  const FALL: number[][] = [[1.6920, 0.0600, 0.012, -0.0540], [1.6620, 0.0640, 0.014, -0.0585], [1.6320, 0.0655, 0.012, -0.0635], [1.5960, 0.0660, -0.002, -0.0750], [1.5530, 0.0680, -0.026, -0.0885], [1.5080, 0.0718, -0.057, -0.1030], [1.4580, 0.0775, -0.085, -0.1165], [1.4040, 0.0840, -0.102, -0.1255], [1.3480, 0.0890, -0.110, -0.1310]];
  for (let i = 1; i <= 6; i++) FALL.push([1.348 - i * 0.0710, 0.0915, -0.112, -0.1320]);
  const LC = 13, loose: Sheet = { cols: LC, rows: 15, pin: 3, hold: r => [0, 0, 0, 60, 26, 11, 4, 1.2, 0.5][r] ?? 0.25, pad: 0.010, drag: 5.5, spread: 1.25, bend: 0.20, fold: 0.985, back: true, segs: 24, grow: 0.075, dim: 0.5, rest: (c, r) => { const u = (c / (LC - 1)) * 2 - 1, [y, x, z1, z0] = FALL[r], a = (u * Math.PI) / 2, e = mix(0.84, 1, sstep(1, 4, r)); return local(Math.sign(u) * Math.pow(Math.abs(Math.sin(a)), e) * x, y, mix(z1, z0, Math.pow(Math.max(0, Math.cos(a)), e))); } };
  // đuôi ngựa: vọt lên theo trục đai, uốn vòm ra sau rồi buông. Mỗi hàng: cao, z, nửa rộng.
  const TAIL: number[][] = [[1.7500, -0.0232, 0.0155], [1.7690, -0.0318, 0.0175], [1.7870, -0.0420, 0.0230], [1.7945, -0.0590, 0.0295], [1.7840, -0.0785, 0.0345], [1.7580, -0.0905, 0.0378], [1.7230, -0.0975, 0.0395], [1.6850, -0.1010, 0.0400], [1.6450, -0.1040, 0.0400], [1.6040, -0.1072, 0.0400], [1.5630, -0.1110, 0.0395], [1.5220, -0.1170, 0.0385], [1.4810, -0.1255, 0.0370], [1.4400, -0.1340, 0.0345], [1.3990, -0.1410, 0.0310]];
  const tail: Sheet = { cols: 5, rows: 15, pin: 4, hold: r => [0, 0, 0, 0, 90, 46, 16, 5, 2, 1][r] ?? 0.4, pad: 0.026, drag: 5.0, spread: 1.35, bend: 0.30, fold: 0.975, back: true, over: { sheet: 0, gap: 0.022 }, grow: 0.10, dim: 0.5, segs: 26, knots: x => (x < 0.5 ? x * 0.72 : 0.36 + (x - 0.5) * 1.28), rest: (c, r) => { const [y, z, w] = TAIL[r]; return local((c / 2 - 1) * w, y, z); } };
  // hai lọn mai trước: mọc từ chân tóc hai bên ngôi giữa, vòng lên rồi đổ qua thái dương xuống ngang hàm. Mỗi hàng: mép trong (trước) rồi mép ngoài (sau).
  const LOCK: V3[][] = [[at(0.050, 0.06, -0.001), at(0.014, 0.05, -0.001)], [spot(0.0262, 1.6915, 0.0015), spot(0.0140, 1.7010, 0.0024)], [v(0.0338, 1.6815, 0.1245), spot(0.0262, 1.7100, 0.0036)], [v(0.0400, 1.6700, 0.1250), spot(0.0410, 1.7075, 0.0042)], [v(0.0455, 1.6560, 0.1230), spot(0.0550, 1.6985, 0.0046)], [v(0.0510, 1.6390, 0.1165), spot(0.0670, 1.6815, 0.0050)], [v(0.0556, 1.6190, 0.1065), v(0.0742, 1.6580, 0.0875)], [v(0.0580, 1.5985, 0.0965), v(0.0765, 1.6320, 0.0820)], [v(0.0590, 1.5780, 0.0875), v(0.0745, 1.6040, 0.0795)], [v(0.0590, 1.5570, 0.0805), v(0.0688, 1.5740, 0.0780)]];
  LOCK.forEach((q, r) => { if (r > 1) for (const p of q) clear(p, 0.0065); });
  const side = (s: number): Sheet => ({ cols: 3, rows: 10, pin: 4, hold: r => [0, 0, 0, 0, 70, 40, 24, 15, 10, 7][r], pad: 0.0055, drag: 3.0, spread: 1.1, bend: 0.3, fold: 0.96, calm: 0.75, segs: 18, grow: 0.20, dim: 0.80, rest: (c, r) => { const [i, o] = LOCK[r], p = i.clone().lerp(o, 0.5 + (1 - c) * s * 0.5); if (c === 1) p.addScaledVector(v(p.x, 0, p.z - 0.03).normalize(), 0.0025 * Math.min(1, r / 2)); p.x *= s; return p.sub(HEAD); } });
  const locks: Lock[] = [], add = (sheet: number, q: Partial<Lock> & Pick<Lock, 'u0' | 'w' | 'len'>) => locks.push({ sheet, u1: q.u0, off: 0, ang: 0, lane: (R() * 6) | 0, shade: mix(0.90, 1.12, R()), ph: R(), free: 1, start: 0, thin: 0, tuft: 0, sway: 0, fan: 0, ...q });
  // Chia ngang tấm tóc thành các chòm to nhỏ khác nhau: mỗi chòm chụm về một ngọn nhọn, dài ngắn riêng, đậm nhạt riêng, khi bay thì lượn riêng.
  const tufts = (n: number, short: number) => {
    const w = Array.from({ length: n }, () => mix(0.65, 1.35, R())), sum = w.reduce((a, b) => a + b); let x = 0;
    const T = w.map(q => { const a = x; x += q / sum; return { a, b: x, c: mix(a, x, mix(0.35, 0.65, R())), len: mix(short, 1, R()), ph: x * 0.35 + R() * 0.12, fan: R() }; });
    /** Lọn ở vị trí ngang `u`: chụm `pull` về tâm chòm, càng xa tâm càng ngắn. */
    return (u: number, pull: number, least: number) => { const t = T.find(q => u < q.b) ?? T[n - 1], d = (u - t.c) / (u < t.c ? t.c - t.a : t.b - t.c); return { u0: u, u1: mix(u, t.c, pull), len: t.len * (1 - 0.15 * d * d) * mix(least, 1, Math.sqrt(R())), tuft: t.ph, fan: t.fan }; };
  };
  const band = (u: number, n: number) => 1 + noise2(u * n, 3.3) * 0.36 + noise2(u * n * 2.7, 8.1) * 0.24, wave = (u: number, n: number) => noise2(u * n, 5.7) * 0.55, end = (u: number) => 1 - 0.15 * Math.pow(Math.abs(u * 2 - 1), 2);
  const back = tufts(10, 0.91), mass = (u: number, pull: number, least: number, k = 1) => { const q = back(u, pull, least); q.len *= end(u) * k; q.fan = Math.pow(q.fan, 1.3) * 0.15; return q; };
  // lọn to làm nền thì ngắn hơn, lọn mảnh dài ngắn lộn xộn mới ra tới ngọn: đuôi tóc thưa dần mềm mại chứ không thành hàng gai
  for (let i = 0; i < 70; i++) { const u = (i + R()) / 70; add(0, { ...mass(u, 0.75, 0.88, 0.92), off: mix(-0.006, -0.001, R()), ang: Math.PI + (R() - 0.5) * 0.4, w: mix(0.0085, 0.0115, R()), shade: mix(0.70, 1.0, Math.pow(Math.abs(u * 2 - 1), 6)) * mix(0.95, 1.05, R()), sway: 0.036 }); }
  for (let i = 0; i < 90; i++) { const u = (i + R()) / 90; add(0, { ...mass(u, 0.80, 0.88, 0.94), off: mix(0.000, 0.005, R()), ang: (u - 0.5) * 0.7 + wave(u, 11), w: mix(0.0065, 0.0095, R()), shade: mix(0.84, 0.96, R()) * band(u, 11), start: R() * 0.02, sway: 0.04 }); }
  for (let i = 0; i < 180; i++) { const u = (i + R()) / 180; add(0, { ...mass(u, 0.75, 0.80), off: mix(0.004, 0.011, R()), ang: (u - 0.5) * 0.8 + wave(u, 11) + (R() - 0.5) * 0.2, w: mix(0.0026, 0.0056, R()), shade: mix(0.84, 1.14, R()) * band(u, 11), start: R() * 0.02, sway: 0.04 }); }
  for (let i = 0; i < 34; i++) { const u = R(); add(0, { u0: u, u1: clamp(u + (R() - 0.5) * 0.16, 0.01, 0.99), off: mix(0.006, 0.014, R()), ang: (R() - 0.5), len: end(u) * mix(0.86, 1, R()), w: mix(0.0006, 0.0014, R()), free: 1.7, start: R() * 0.03, tuft: R(), sway: 0.03, fan: R() * 0.10 }); }
  // bốn dải tóc mảnh: lặng gió nằm lẫn trong mái tóc, khi bay thì tách hẳn lên trên thành những đường cong dài
  for (let k = 0; k < 4; k++) { const c = mix(0.15, 0.85, (k + R()) / 4), tuft = R(), fan = mix(0.10, 0.19, (k * 0.37 + R() * 0.3) % 1), len = mix(0.90, 1, R()); for (let i = 0; i < 12; i++) { const u = clamp(c + (R() - 0.5) * 0.07, 0.01, 0.99); add(0, { u0: u, u1: mix(u, c, 0.92), off: mix(0.003, 0.018, R()), thin: 0.8, ang: (u - 0.5) * 0.8 + (R() - 0.5) * 0.9, len: len * mix(0.86, 1, Math.sqrt(R())), w: mix(0.0028, 0.0055, R()), free: 0.3, shade: mix(0.95, 1.10, R()) * band(u, 11), start: R() * 0.02, tuft, sway: 0.06, fan }); } }
  const oval = (u: number) => Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2)), sprig = tufts(4, 0.90), pony = (u: number, pull: number, least: number) => { const q = sprig(u, pull, least); q.fan *= q.fan * 0.06; return q; };
  for (let i = 0; i < 34; i++) { const u = (i + R()) / 34; add(1, { ...pony(u, 0.75, 0.88), off: mix(-0.6, 0.6, R()) * 0.018 * oval(u), ang: R() < 0.5 ? 0 : Math.PI, w: mix(0.007, 0.010, R()), shade: 0.72, thin: 0.55, sway: 0.015 }); }
  for (let i = 0; i < 60; i++) { const u = (i + R()) / 60; add(1, { ...pony(u, 0.80, 0.86), off: -0.0205 * oval(u) * mix(0.8, 1, R()), ang: Math.PI - (u * 2 - 1) * 1.1 + (R() - 0.5) * 0.3, w: mix(0.0040, 0.0072, R()), shade: mix(0.74, 0.87, R()), thin: 0.60, sway: 0.02 }); }
  for (let i = 0; i < 110; i++) { const u = (i + R()) / 110; add(1, { ...pony(u, 0.85, 0.86), off: 0.0205 * oval(u) * mix(0.8, 1.06, R()), ang: (u * 2 - 1) * 1.1 + wave(u, 6) + (R() - 0.5) * 0.2, w: mix(0.0030, 0.0062, R()), shade: mix(0.76, 1.06, R()) * band(u, 6), thin: 0.60, sway: 0.02 }); }
  for (let i = 0; i < 20; i++) { const u = R(); add(1, { u0: u, u1: u + (R() - 0.5) * 0.3, off: 0.020 * oval(u), ang: (R() - 0.5) * 1.4, len: mix(0.84, 1, R()), w: mix(0.0006, 0.0013, R()), free: 1.7, thin: 0.45, tuft: R(), sway: 0.02, fan: R() * 0.05 }); }
  for (const s of [1, -1]) for (let i = 0; i < 72; i++) { // mép trước ngắn ngang mắt, mép sau dài tới hàm
    const e = (i + R()) / 72, u = s > 0 ? e : 1 - e, fine = i % 6 === 0, back = i % 3 === 1; add(s > 0 ? 2 : 3, { u0: u, u1: mix(u, s > 0 ? 0.30 : 0.70, 0.42), off: back ? mix(-0.0025, -0.0005, R()) : mix(0, 0.0040, R()), ang: (R() - 0.5) * 0.45, len: mix(1, 0.72, sstep(0.35, 1, e)) * mix(0.84, 1, R()), w: fine ? 0.0007 : mix(0.0024, 0.0050, R()), shade: (back ? 0.72 : mix(0.80, 1.0, R())) * (1 + noise2(e * 5, s * 3.1) * 0.22), start: R() * 0.05, free: 0.5 });
  }
  return new Mane(head, spine, [loose, tail, side(1), side(-1)], locks, trunk, arms, skull, L.hairLong);
}
