import * as THREE from 'three';
import { clamp, mix, rng, sstep } from '../core/noise';
import { coif, type Skull, Weave } from './coif';
import { CLAV, HAIR, HEAD, HIP, TRESS, type Rest } from './frame';

/** Khối đã đọc từ tệp: vị trí, khúc xương, sức nặng, chỉ số tam giác. */
export interface Solid { p: Float32Array; b: Uint8Array; h: Uint8Array; i: Uint16Array }
const YS = 0.012, AS = 5, AN = 19;
/** Mặt ngoài của đầu, gáy và lưng áo nhìn từ trục đứng giữa đầu: ở độ cao `y`, hướng `a` (độ, 0 là thẳng ra sau, dương là bên trái) thì cách trục bao xa. */
function bark(r: Rest, zc: number, low: number, high: number, parts: Solid[]) {
  const H = Math.ceil((high - low) / YS) + 1, W = AN * 2 + 1, g = new Float32Array(H * W), put = (x: number, y: number, z: number) => { const a = Math.atan2(x, zc - z) * 57.2958, i = Math.round(a / AS) + AN, j = Math.round((y - low) / YS); if (i >= 0 && i < W && j >= 0 && j < H) g[j * W + i] = Math.max(g[j * W + i], Math.hypot(x, z - zc)); };
  for (const m of parts) {
    const own = (k: number) => { let b = 0, w = 0; for (let c = 0; c < 4; c++) if (m.h[k * 4 + c] > w) { w = m.h[k * 4 + c]; b = m.b[k * 4 + c]; } return b <= HEAD ? b : b <= CLAV + 1 ? b : -1; };
    for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [m.i[t], m.i[t + 1], m.i[t + 2]]; if (own(a) < HIP || own(b) < HIP || own(c) < HIP) continue; const P = m.p; if (Math.min(P[a * 3 + 2], P[b * 3 + 2], P[c * 3 + 2]) > zc + 0.05 || Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) < low - 0.02 || Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) > high + 0.02) continue; const d = Math.max(Math.abs(P[a * 3 + 1] - P[b * 3 + 1]), Math.abs(P[b * 3 + 1] - P[c * 3 + 1]), Math.abs(P[a * 3] - P[c * 3]), Math.abs(P[a * 3] - P[b * 3])), n = Math.min(6, Math.ceil(d / 0.008)); for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) { const s = u / n, q = v / n, w = 1 - s - q; put(P[a * 3] * w + P[b * 3] * s + P[c * 3] * q, P[a * 3 + 1] * w + P[b * 3 + 1] * s + P[c * 3 + 1] * q, P[a * 3 + 2] * w + P[b * 3 + 2] * s + P[c * 3 + 2] * q); } }
  }
  // chỗ trống (vai, cổ áo hở) thì lấy của hàng ngay trên
  for (let j = H - 2; j >= 0; j--) for (let i = 0; i < W; i++) if (!g[j * W + i]) g[j * W + i] = g[(j + 1) * W + i];
  // làm êm: vết lồi lõm của cổ áo, chân tóc chỉ vài phân thì mái tóc phủ qua chứ không lượn theo
  for (let it = 0; it < 2; it++) { const o = g.slice(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) g[j * W + i] = Math.max(o[j * W + i], o[j * W + Math.max(0, i - 1)], o[j * W + Math.min(W - 1, i + 1)], o[Math.max(0, j - 1) * W + i], o[Math.min(H - 1, j + 1) * W + i]); }
  for (let it = 0; it < 5; it++) { const o = g.slice(); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let t = 0; for (let e = -2; e <= 2; e++) t += o[clamp(j + e, 0, H - 1) * W + i]; const e = (o[j * W + Math.max(0, i - 1)] + o[j * W + Math.min(W - 1, i + 1)]) / 2; g[j * W + i] = Math.max(o[j * W + i] * 0.6 + (t / 5 * 0.7 + e * 0.3) * 0.4, t / 5 * 0.7 + e * 0.3); } }
  void r; return (y: number, a: number) => { const v = clamp((y - low) / YS, 0, H - 1.001), u = clamp(a / AS + AN, 0, W - 1.001), j = Math.floor(v), i = Math.floor(u), f = v - j, e = u - i; return mix(mix(g[j * W + i], g[j * W + i + 1], e), mix(g[(j + 1) * W + i], g[(j + 1) * W + i + 1], e), f); };
}
/** Chỗ mái tóc của một người tựa vào. */
const nape = (r: Rest, body: Solid, head: Solid, belt: number, skirt: number[] = []) => { const zc = r.j[HEAD][2] + 0.03, R = bark(r, zc, belt, r.eyes[0][1] + 0.10, [body, head]); return (y: number, a: number) => { if (y >= belt) return R(y, a); const x = (belt - y) * 100, i = Math.floor(x), k = skirt.length - 1, d = k < 1 ? 0 : i >= k ? skirt[k] : mix(skirt[i], skirt[i + 1], x - i); return Math.max(R(belt, a) + (belt - y) * 0.13, d ? zc + d : 0); }; };
/** Mái tóc dài xoã sau lưng của một người: nhiều lọn mảnh xếp ba lớp, chân tóc lẫn vào tóc trên đầu, thân tóc rủ ngoài lưng áo. `belt`: mép dưới của đai, từ đó xuống tà áo xoè dần. `fine`: 1 là nhìn gần, nhỏ hơn thì ít lọn mà to hơn. */
function tresses(r: Rest, size: number, R: ReturnType<typeof nape>, belt: number, fine: number, seed: number, tail: number[][] = [], /** Búi gọn cả mái: không có tóc buông. */ bare = false, /** Tóc nữ: gợn sóng mềm, ngọn thuôn nhỏ dần. */ soft = false) {
  const zc = r.j[HEAD][2] + 0.03, eye = r.eyes[0][1], s = r.soft, o = 72, end = s[o + (TRESS - 1) * 3 + 1], rnd = rng(11 + seed), far = fine < 1, rows = far ? 9 : 21;
  const knot = [r.tie[25], ...Array.from({ length: TRESS }, (_, i) => s[o + i * 3 + 1])];
  const weigh = (y: number): [number, number, number] => { let i = 0; while (i < TRESS && y < knot[i + 1]) i++; if (i >= TRESS) return [HAIR + TRESS - 1, 0, 255]; const f = clamp((knot[i] - y) / (knot[i] - knot[i + 1]), 0, 1); return [i ? HAIR + i - 1 : HEAD, HAIR + i, 255 - Math.round(sstep(0, 1, f) * 127.5 + f * 127.5)]; }, W = new Weave(undefined, weigh), P = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3();
  const layers: [number, number, number, number, number][] = bare ? [] : far ? [[13, 0.022, 0.003, 0.006, 0], [14, 0.018, 0.009, 0.014, 2]] : soft ? [[24, 0.0165, 0.003, 0.006, 0], [46, 0.0110, 0.007, 0.012, 1], [84, 0.0058, 0.011, 0.019, 2]] : [[24, 0.0175, 0.003, 0.006, 0], [44, 0.0125, 0.007, 0.012, 1], [56, 0.0080, 0.011, 0.018, 2]];
  for (const [count, half, lift, top, tier] of layers) for (let k = 0; k < count; k++) {
    const u = clamp(((k + 0.5) / count) * 2 - 1 + (rnd() - 0.5) * 1.4 / count, -1, 1), side = Math.abs(u), /* gốc lọn giấu dưới mép tóc chải: mép ấy sau gáy cao, ra tới vành tai thì thấp dần */ a0 = u * (tier === 2 ? 56 : tier ? 61 : 66) * (tail.length ? 1.12 : 1), y0 = eye + size * (0.0146 - 0.020 * side ** 2) + top + rnd() * 0.014, tip = mix(y0, end, (1 - (soft ? 0.20 : 0.13) * side ** 2) * mix(soft ? (tier ? 0.74 : 0.86) : tier ? 0.76 : 0.86, soft ? 1.05 : 1.03, rnd())), ph = rnd() * 6.283, clump = (Math.round(u * 3.2 + (rnd() - 0.5) * 0.5) / 3.2), w = half * mix(0.8, 1.2, rnd()), lane = Math.floor(rnd() * 6), flip = rnd() < 0.5, lean = (rnd() - 0.5) * 0.55, up = lift + rnd() * 0.004, bow = mix(0.003, 0.008, rnd()), tone = mix(0.90, 1.10, rnd());
    const x0 = R(y0, a0) * Math.sin(a0 / 57.2958); let z = 9, py = y0; const line: number[][] = [];
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1), y = mix(y0, tip, t ** 1.25), fall = clamp((y0 - y) / 0.5, 0, 1), goal = mix(u * (tail.length ? 0.077 : 0.072), mix(u, clump, 0.55) * 0.060, fall), /* sóng chung của cả mái, mỗi lọn lệch một chút */ sway = soft ? (0.0072 * Math.sin((y0 - y) * 15 + clump * 1.1 + ph * 0.10) + 0.0040 * Math.sin((y0 - y) * 29 + clump * 2.4 + ph * 0.2)) * sstep(0.06, 0.34, y0 - y) : 0, x = mix(x0, goal * (soft ? 1 - 0.16 * sstep(0.25, 0.75, y0 - y) : 1), sstep(0, 0.14, y0 - y)) + bow * Math.sin(t * 7 + ph) * sstep(0.1, 0.5, t) + sway;
      let a = 0, d = 0; for (let e = 0; e < 3; e++) { d = R(y, a); a = Math.asin(clamp(x / Math.max(d, 0.03), -0.985, 0.985)) * 57.2958; } d = R(y, a); const at = zc - Math.sqrt(Math.max(0.0004, d * d - x * x)) - up * mix(-0.30, 1, sstep(0, 0.06, y0 - y)); z = Math.min(at, z + (py - y) * 0.22); py = y; line.push([x, y, z, at]);
    }
    for (let it = 0; it < (far ? 3 : 9); it++) for (let i = 1; i < rows - 1; i++) { const f = (line[i - 1][1] - line[i][1]) / (line[i - 1][1] - line[i + 1][1]); line[i][2] = Math.min(line[i][2], mix(line[i - 1][2], line[i + 1][2], f)); line[i][0] = mix(line[i][0], mix(line[i - 1][0], line[i + 1][0], f), 0.3); }
    for (let it = 0; it < (far ? 1 : 5); it++) for (let i = 1, w = line[0][2]; i < rows - 1; i++) { const f = (line[i - 1][1] - line[i][1]) / (line[i - 1][1] - line[i + 1][1]), v = mix(w, line[i + 1][2], f); w = line[i][2]; line[i][2] = mix(line[i][2], v, 0.8); } // bo tròn chỗ tóc rời khỏi sau đầu
    for (let i = 1; i < rows; i++) line[i][2] = mix(line[i][2], Math.min(line[i][2], line[i][3]), sstep(0.06, 0.16, y0 - line[i][1])); for (let it = 0; it < (far ? 1 : 3); it++) for (let i = 1; i < rows - 1; i++) line[i][2] = Math.min(line[i][2], mix(line[i - 1][2], line[i + 1][2], (line[i - 1][1] - line[i][1]) / (line[i - 1][1] - line[i + 1][1])));
    for (let i = 0; i < rows; i++) {
      const [x, y, z] = line[i], t = i / (rows - 1), p = line[Math.max(0, i - 1)], q = line[Math.min(rows - 1, i + 1)], tx = q[0] - p[0], ty = q[1] - p[1], tz = q[2] - p[2], tl = Math.hypot(tx, ty, tz), ang = Math.atan2(x, Math.max(0.03, zc - z)) * mix(1, 0.8, t), c = Math.cos(ang), sn = Math.sin(ang), thin = mix(0.75, 1, sstep(0, 0.2, t)) * (soft ? mix(1, 0.05, sstep(0.38, 1, t) ** 0.95) : mix(1, 0.05, sstep(0.44, 1, t) ** 1.05)), half = w * thin;
      for (const e of [-1, 1]) { const m = ang + lean + e * 0.38, q = flip ? -e : e; W.put(P.set(x + c * half * e, y, z + sn * half * e), N.set(Math.sin(m), 0.10, -Math.cos(m)), (lane + 0.5 + q * 0.47) / 8, mix(0.015, 0.995, t), T.set(tx / tl, ty / tl, tz / tl), thin, t, ph, [0.66, 0.84, 1][tier] * tone, 0); }
      if (i) { const b = W.count - 4; W.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
  }
  // đuôi tóc từ chỗ buộc trên đỉnh: vòm ra sau rồi buông ngoài mái tóc
  if (tail.length) {
    const rows: number[][] = tail.map(q => [...q]), last = rows[rows.length - 1], down = far ? 5 : 11; rows.forEach(q => { if (q[1] < eye + 0.07) q[2] = Math.min(q[2], zc - R(q[1], 0) - 0.030); }); for (let i = 1; i <= down; i++) { const y = mix(last[1], end - 0.01, i / down); rows.push([last[0] * mix(1, 0.72, i / down), y, zc - R(y, 0) - 0.030]); }
    for (let it = 0; it < 3; it++) for (let i = 4; i < rows.length - 1; i++) rows[i][2] = Math.min(rows[i][2], (rows[i - 1][2] + rows[i + 1][2]) / 2); const dist = [0]; for (let i = 1; i < rows.length; i++) dist.push(dist[i - 1] + Math.hypot(rows[i][1] - rows[i - 1][1], rows[i][2] - rows[i - 1][2])); const all = dist[dist.length - 1], spot = (d: number) => { let i = 0; while (i < rows.length - 2 && dist[i + 1] < d) i++; const f = clamp((d - dist[i]) / (dist[i + 1] - dist[i]), 0, 1), a = rows[i], b = rows[i + 1]; return [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]; };
    { // lõi tóc đặc đi từ trong lòng mão lên vòm: nhìn ngang không còn thấy trời qua gốc đuôi tóc
      const r0 = rows[0], r1 = rows[1], l0 = Math.hypot(r1[1] - r0[1], r1[2] - r0[2]), core = (k: number) => { const d = mix(-0.014, 0.150, k), [, y, z] = spot(Math.max(0, d)), b = Math.min(0, d) / l0; return new THREE.Vector3(0, y + (r1[1] - r0[1]) * b, z + (r1[2] - r0[2]) * b); };
      W.rope(far ? 8 : 18, far ? 7 : 14, core, k => mix(0.0150, 0.0185, sstep(0, 0.45, k)) * (1 - 0.75 * sstep(0.62, 1, k)) * (rows[0][0] / 0.0165) ** 0.5, far ? 0 : 26, rnd, 1.25, new THREE.Vector3(1, 0, 0)); }
    for (const [count, side] of far ? [[9, 1]] : [[16, -1], [46, 1]]) for (let k = 0; k < count; k++) {
      const u = clamp(((k + rnd()) / count) * 2 - 1, -1, 1), deep = Math.sqrt(Math.max(0, 1 - u * u)), off = side * (side < 0 ? 0.022 : 0.018) * deep * mix(0.7, 1.05, rnd()), w = far ? 0.0100 : mix(0.0038, 0.0078, rnd()), lane = (rnd() * 6) | 0, ph = rnd() * 6.283, shade = (side < 0 ? 0.70 : mix(0.84, 1.10, rnd())), long = all * (1 - 0.10 * u * u) * mix(0.76, 1, rnd()), clump = Math.round(u * 1.6) / 1.9, turn = u * 0.9, g: number[][] = [];
      const at = (t: number) => { const d = 0.004 + t * long, [hw, y, z] = spot(d), [, y1, z1] = spot(d + 0.008), l = Math.hypot(y1 - y, z1 - z) || 1, ny = -(z1 - z) / l, nz = (y1 - y) / l, grow = mix(0.45, 1, sstep(0, 0.10, d)); return [mix(u, clump, 0.7 * sstep(0.15, 1, t)) * hw * mix(0.86, 1, grow) + 0.004 * Math.sin(t * 6 + ph) * t, y - ny * off * grow * -1, z + nz * off * grow, ny, nz]; }; const seg = far ? 9 : 22;
      for (let i = 0; i <= seg; i++) g.push(at(i / seg)); g.forEach(([x, y, z, ny, nz], i) => { const t = i / seg, a = g[Math.max(0, i - 1)], b = g[Math.min(seg, i + 1)], tl = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), thin = mix(0.6, 1, sstep(0, 0.2, t)) * mix(1, 0.05, sstep(0.45, 1, t) ** 1.05), half = w * thin, c = Math.cos(turn), sn = Math.sin(turn); N.set(sn, ny * c * side, nz * c * side); for (const e of [-1, 1]) W.put(P.set(x + c * half * e, y, z + sn * half * e * -Math.sign(nz || -1)), N.clone(), (lane + 0.5 + e * 0.47) / 8, mix(0.090, 0.995, t), T.set((b[0] - a[0]) / tl, (b[1] - a[1]) / tl, (b[2] - a[2]) / tl), thin, t, ph, shade, 0.001); if (i) { const b = W.count - 4; W.i.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } });
    }
  }
  return W;
}
/** Gộp tóc trên đầu với tóc buông thành một khối, vẽ một lượt. */
function plait(a: Weave, b: Weave) { const n = a.count; for (const k of ['p', 'n', 'uv', 'run', 'lock', 'bone', 'hold'] as const) for (const x of b[k]) a[k].push(x); for (const x of b.i) a.i.push(x + n); return a; }

/** Một mái tóc cần chải: đầu và dáng người, kiểu tóc, mép đai, khối thân và khối đầu mà tóc tựa vào. */
export interface Order { crest: Skull; rest: Rest; belt: number; /** Mặt sau của váy cách trục người bao xa ở từng độ cao, cách đều một phân từ đai xuống. */ skirt?: number[]; soft: boolean; seed: number; body: Solid; head: Solid }
/** Tóc chải xong: từng lớp số liệu (mỗi điểm mấy số, có quy về 0–1 không) và chỉ số tam giác. */
export interface Tuft { lay: [name: string, data: Float32Array | Uint8Array, size: number, unit: boolean][]; i: Uint16Array | Uint32Array }
/** Chải tóc hai mức, nhìn gần và nhìn xa. Nặng chừng trăm mili giây nên làm ở luồng nền (`barber.ts`); `rest`: nghỉ tay, khi buộc phải làm ngay trong game. */
export async function comb(o: Order, rest: () => Promise<void>): Promise<Tuft[]> {
  const back = nape(o.rest, o.body, o.head, o.belt, o.skirt), out: Tuft[] = []; await rest();
  for (const fine of [1, 0.5]) { const q = await coif(o.crest, o.head, fine, o.seed, rest), loose = tresses(o.rest, o.crest.k, back, o.belt, fine, o.seed, q.tail, q.bare, o.soft); await rest(); out.push(plait(q.weave, loose).tuft()); await rest(); } return out;
}
