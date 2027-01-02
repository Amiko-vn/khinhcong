import * as THREE from 'three';
import type { Cut, P3 } from './drape';
import { clamp, mix, sstep } from '../core/noise';

/**
 * Dây ngọc bội đeo ở đai: dải lụa chàm, ngọc tròn viền bạc, chuỗi hạt, giọt ngọc trắng. Số đo lấy từ bản vẽ (mét, tính dọc dây từ mép dưới của đai).
 * Dây là một mảnh một cột trong bộ giải vải (`cord`), nên tự nằm ngoài tà áo; ở đây chỉ dựng khối theo đường dây đó.
 */
export const LEN = 0.326; const ROWS = 12, PIN: P3 = [0.0850, 0.122, 0.1558], BEAD: P3 = [0.0845, 0.180, 0.1480], DIP = -0.0095; // DIP: đai lõm vào giữa chừng, dây lụa nằm sát theo
export const cord = (surface: (x: number, k: number, front: boolean, out: number) => P3): Cut => ({
  name: 'dây ngọc', cols: 1, rows: ROWS, own: 0, face: () => 1, pad: () => 0.032, drag: 0.35, flare: 0, wave: 0, phase: 0, open: () => 0, high: 0.8, crisp: 1, bend: 0.12, stiff: 0.6,
  rest: (_, r) => { const e = r / (ROWS - 1), x = mix(PIN[0], 0.108, e), y = PIN[1] - LEN * e, z = surface(x, (0.130 - y) / 0.828, true, 0.024)[2]; return [x, y, Math.max(PIN[2] - 0.004 * e, z)]; },
});

const hex = (c: number): P3 => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
const NAVY = hex(0x3b4a78), HEM = hex(0x566aa6), JADE = hex(0x2fc47c), SILVER = hex(0xd9dad6), GOLD = hex(0xd6a24a), PEARL = hex(0xf2f4f4), PALE = hex(0xd8eedd);

/** Màu của dây: lụa, viền lụa, ngọc tròn, vành ngọc, hạt to, hạt nhỏ, giọt ngọc cuối dây (tuyến tính). */
export interface Gems { silk: P3; hem: P3; jade: P3; cap: P3; bead: P3; pearl: P3; drop: P3 }
const HERO: Gems = { silk: NAVY, hem: HEM, jade: JADE, cap: SILVER, bead: GOLD, pearl: PEARL, drop: PALE };
/** Khối của dây ngọc: `S` các khung dọc dây (mét từ chỗ treo), `fi` mỗi đỉnh theo khung nào, `L` chỗ và pháp tuyến trong khung; màu; độ nhám và độ kim loại; tam giác. */
export function pendant(C: Gems) {
  const idx: number[] = [], col: number[] = [], gloss: number[] = [], S: number[] = [], fi: number[] = [], L: number[] = [];
  const frame = (s: number) => { S.push(s); return S.length - 1; }, vert = (f: number, p: P3, n: P3, c: P3, rough: number, metal: number) => { const l = Math.hypot(...n) || 1; fi.push(f); L.push(...p, n[0] / l, n[1] / l, n[2] / l); col.push(...c); gloss.push(rough, metal); return fi.length - 1; };
  /** Lưới (m + 1) x (n + 1) điểm. */
  const grid = (m: number, n: number, f: (i: number, j: number) => number) => { const a: number[] = []; for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) a.push(f(i, j)); for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const p = i * (n + 1) + j, q = p + n + 1; idx.push(a[p], a[p + 1], a[q], a[p + 1], a[q + 1], a[q]); } };
  /** Khối bầu dục tâm ở độ cao `up` trên mặt dải lụa; `tear`: thon phía trên thành giọt nước. */
  const ball = (s: number, rx: number, ry: number, rz: number, up: number, c: P3, rough: number, metal: number, m = 8, n = 10, tear = 0) => { const f = frame(s); grid(m, n, (i, j) => { const a = (i / m) * Math.PI, b = (j / n) * Math.PI * 2, y = -Math.cos(a), w = Math.sin(a) * (1 + tear * y * 0.9), x = w * Math.cos(b), z = w * Math.sin(b); return vert(f, [x * rx, y * ry, up + z * rz], [x / rx, (y - tear * 0.5) / ry, z / rz], c, rough, metal); }); };
  // dải lụa: từ hạt ngọc trên đai xuống, loe ra ở đuôi
  const width = (s: number) => (s < 0.02 ? 0.0136 : mix(0.0116, 0.0224, sstep(0.19, LEN, s))), T = 0.0024, rings = 34, ring: [number, number, number, number][] = [[-1, 0, -1, 0], [-0.93, 1, -0.5, 0.9], [-0.80, 1, 0, 1], [0.80, 1, 0, 1], [0.93, 1, 0.5, 0.9], [1, 0, 1, 0], [0.8, -1, 0, -1], [-0.8, -1, 0, -1], [-1, 0, -1, 0]];
  const frames: number[] = []; for (let i = 0; i <= rings; i++) frames.push(frame(i < 7 ? -0.058 * (1 - i / 7) : LEN * ((i - 7) / (rings - 7))));
  grid(rings, 8, (i, j) => { const w = width(S[frames[i]]) * 0.5 * (i === rings ? 0.93 : 1), [x, z, nx, nz] = ring[j]; return vert(frames[i], [x * w, 0, z * T * 0.5], [nx, i === rings ? 0.8 : 0, nz], Math.abs(x) > 0.85 ? C.hem : C.silk, 0.55, 0); });
  grid(1, 8, (i, j) => { const w = width(LEN) * 0.465, [x, z] = ring[j]; return vert(frames[rings], [x * w * (1 - i), 0.0006, z * T * 0.5 * (1 - i)], [0, 1, 0], C.silk, 0.55, 0); });
  // ngọc tròn viền bạc
  ball(0.037, 0.0172, 0.0172, 0.0095, 0.0040, C.jade, 0.10, 0, 12, 20);
  { const f = frame(0.037); grid(24, 8, (i, j) => { const a = (i / 24) * Math.PI * 2, b = (j / 8) * Math.PI * 2, R = 0.0190 + 0.0028 * Math.cos(b), z = 0.0038 + 0.0038 * Math.sin(b); return vert(f, [R * Math.sin(a), R * Math.cos(a), z], [Math.cos(b) * Math.sin(a), Math.cos(b) * Math.cos(a), Math.sin(b)], C.cap, 0.34, 0.75); }); }
  const bead = (s: number, r: number, c: P3) => ball(s, r, r, r, T * 0.5 + r * 0.55, c, c === C.bead ? 0.30 : 0.25, c === C.bead ? 0.85 : 0, 6, 8);
  for (const [s, r] of [[0.066, 0.0023], [0.078, 0.0014], [0.084, 0.0014], [0.097, 0.0015], [0.107, 0.0028], [0.119, 0.0014], [0.137, 0.0015], [0.144, 0.0014], [0.159, 0.0015], [0.175, 0.0015], [0.183, 0.0016]]) bead(s, r, C.pearl);
  for (const [s, r] of [[0.090, 0.0048], [0.130, 0.0056], [0.167, 0.0056]]) bead(s, r, C.bead);
  ball(0.2055, 0.0096, 0.0198, 0.0075, 0.0045, C.drop, 0.16, 0, 12, 14, 0.55);
  return { S, fi, L, col, gloss, idx };
}

export class Tassel {
  mesh: THREE.Mesh; private s: number[]; private fi: number[]; private L: number[]; private F: Float64Array; private pos: Float32Array; private nor: Float32Array;
  constructor(private at: number, mat: THREE.Material) {
    const { S, fi, L, col, gloss, idx } = pendant(HERO); this.s = S; this.fi = fi; this.L = L;
    const n = fi.length, g = new THREE.BufferGeometry(); this.F = new Float64Array(S.length * 12); this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('gloss', new THREE.Float32BufferAttribute(gloss, 2)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
  }

  /** P: các điểm của bộ giải vải; belt: vị trí của đai trong hệ hông. */
  sync(P: Float64Array, belt: THREE.Matrix4) {
    const { s: S, F, fi, L, pos, nor, at } = this, e = belt.elements, b = (k: number) => e[k] * BEAD[0] + e[k + 4] * BEAD[1] + e[k + 8] * BEAD[2] + e[k + 12];
    const fx = 0.34 * e[0] + 0.94 * e[8], fy = 0.34 * e[1] + 0.94 * e[9], fz = 0.34 * e[2] + 0.94 * e[10]; // mặt dây lúc rủ thẳng quay ra trước, hơi sang trái
    for (let q = 0; q < S.length; q++) {
      const s = S[q], o = q * 12; let t0: number, t1: number, t2: number;
      if (s < 0) { const u = -s / 0.058, d = DIP * 4 * u * (1 - u), v = (DIP * 4 * (1 - 2 * u)); for (let k = 0; k < 3; k++) { const a = P[at * 3 + k]; F[o + k] = a + (b(k) - a) * u + e[k + 8] * d; } t0 = P[at * 3] - b(0) - e[8] * v; t1 = P[at * 3 + 1] - b(1) - e[9] * v; t2 = P[at * 3 + 2] - b(2) - e[10] * v; }
      else { // Catmull-Rom qua các điểm của dây
        const x = clamp((s / LEN) * (ROWS - 1), 0, ROWS - 1.001), i = Math.floor(x), t = x - i, p = (r: number, k: number) => (r < 0 ? 2 * P[at * 3 + k] - P[(at + 1) * 3 + k] : r > ROWS - 1 ? 2 * P[(at + ROWS - 1) * 3 + k] - P[(at + ROWS - 2) * 3 + k] : P[(at + r) * 3 + k]), d = [0, 0, 0];
        for (let k = 0; k < 3; k++) { const p0 = p(i - 1, k), p1 = p(i, k), p2 = p(i + 1, k), p3 = p(i + 2, k), c = 2 * p0 - 5 * p1 + 4 * p2 - p3, m = 3 * (p1 - p2) + p3 - p0; F[o + k] = 0.5 * (2 * p1 + (p2 - p0) * t + c * t * t + m * t * t * t); d[k] = 0.5 * (p2 - p0 + 2 * c * t + 3 * m * t * t); }
        [t0, t1, t2] = d;
      }
      let l = 1 / (Math.hypot(t0, t1, t2) || 1); t0 *= l; t1 *= l; t2 *= l; // xuôi dây; mặt dây xoay theo đúng góc mà dây lệch khỏi phương rủ, nên không bị vặn
      l = (fx * t0 + fy * t1 + fz * t2) / Math.max(0.05, 1 - e[4] * t0 - e[5] * t1 - e[6] * t2); let f0 = fx - l * (t0 - e[4]), f1 = fy - l * (t1 - e[5]), f2 = fz - l * (t2 - e[6]); l = 1 / (Math.hypot(f0, f1, f2) || 1); f0 *= l; f1 *= l; f2 *= l;
      F[o + 3] = f1 * t2 - f2 * t1; F[o + 4] = f2 * t0 - f0 * t2; F[o + 5] = f0 * t1 - f1 * t0; F[o + 6] = t0; F[o + 7] = t1; F[o + 8] = t2; F[o + 9] = f0; F[o + 10] = f1; F[o + 11] = f2;
    }
    for (let v = 0, i = 0; v < fi.length; v++, i += 6) { const o = fi[v] * 12, a = L[i], y = L[i + 1], c = L[i + 2], p = L[i + 3], q = L[i + 4], r = L[i + 5]; for (let k = 0; k < 3; k++) { const x = F[o + 3 + k], t = F[o + 6 + k], f = F[o + 9 + k]; pos[v * 3 + k] = F[o + k] + x * a + t * y + f * c; nor[v * 3 + k] = x * p + t * q + f * r; } }
    const g = this.mesh.geometry; g.getAttribute('position').needsUpdate = g.getAttribute('normal').needsUpdate = true;
  }
}
