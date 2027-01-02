import * as THREE from 'three';
import { damp, mix, sstep } from '../core/noise';
import { LEN, pendant, type Gems } from '../player/tassel';
import { Drape, LEG, Stance, type Cut, type P3, type Weather } from '../player/drape';
import { BELLY, FOOT, HIP, SHIN, THIGH, type Rest } from './frame';
import { write as rim } from './hull';
import { bag, Sleeve, SLEEVE_GLSL, SPAN } from './sleeve';
import type { Garb } from './garb';

/**
 * Tà áo dưới đai của các đạo hữu, may và rủ theo đúng cách của nhân vật chính: bốn mảnh vải riêng (trước, sau, hai bên) treo từ đai, khe bên tà trước hé ra lớp lót, thêm dây ngọc ở hông trái; tất cả tính bằng `Drape`.
 * Khác ở chỗ vẽ: CPU chỉ giải lưới điểm điều khiển thưa, mặt vải cong trơn do card đồ hoạ tự dựng từ lưới ấy, nên nhiều người đứng gần nhau vẫn nhẹ.
 */
const V = THREE.Vector3, Q4 = THREE.Quaternion, ROWS = 12, /** Mép trước của tà bên gập vào trong mấy cột làm lớp lót; số cột phần ngoài. */ FLAP = 2, SIDE = 7, COLS = [5, 6, FLAP + SIDE, FLAP + SIDE, 1, 2, 2, 2, 2, 17], AT = COLS.map((_, i) => COLS.slice(0, i).reduce((a, c) => a + c * ROWS, 0));
/** Số điểm điều khiển của một bộ tà áo; mỗi người thêm ba điểm ảnh ghi chỗ của hông. */
/** Váy trong khép kín của đạo hữu nữ: mảnh thứ mười, một ống vải quây quanh hai chân. */
const TUBE = 9;
export const KNOTS = AT[TUBE] + COLS[TUBE] * ROWS, WIDE = KNOTS + 3 + SPAN * 2;

/** Trị số tại `k` (0 ở đai, 1 ở gấu) trong dãy số đo cách đều nhau. */
const along = (a: readonly number[], k: number) => { const x = Math.max(0, Math.min(1, k)) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(x)); return a[i] + (a[i + 1] - a[i]) * (x - i) + Math.max(0, k - 1) * (a[a.length - 1] - a[a.length - 2]) * (a.length - 1); };
/** Có váy trong khép kín quanh chân không; có dải lụa rời bay quanh người không. */
export const veiled = (g: Garb) => !!g.sash || !!g.flow, bands = (g: Garb) => !!g.sash && !g.flow;
/** Dáng nằm yên của các mảnh, trong hệ của hông. */
function cuts(g: Garb, hip: P3): Cut[] {
  const top = g.tie[0] - hip[1], drop = g.tie[0] - g.hem[0], hip_ = (k: number) => (g.hips ?? 0) * (k / 0.17) * Math.exp(1 - k / 0.17), F = g.flow, A = F ? (k: number) => along(F.w, k) : (k: number) => mix(g.tie[1], g.hem[1], k) + hip_(k), B = F ? (k: number) => along(F.d, k) : (k: number) => mix(g.tie[2], g.hem[2], k) + hip_(k) * 0.55, Z = F ? (k: number) => along(F.z, k) - hip[2] : (k: number) => mix(g.tie[3], g.hem[3], k) - hip[2];
  const cone = (x: number, k: number, front: boolean, out: number): P3 => { const a = A(k) + out, b = B(k) + out, c = Math.sqrt(Math.max(0, 1 - (x / a) ** 2)); return [x, top - drop * k, Z(k) + (front ? b : -b) * c]; };
  const around = (t: number, k: number): P3 => [Math.sin(t) * A(k), top - drop * k, Z(k) + Math.cos(t) * B(k)], W = (w: readonly number[], k: number) => along(w, k);
  // mép trước của tà bên hé khỏi tà trước theo `slit`, mép sau luồn dưới vạt sau
  const fx = (k: number) => W(g.front, k) + (F ? -mix(0.012, 0.032, k) : mix(mix(-0.012, -0.022, k), mix(0.0005, 0.044, k), g.slit)), foreT = (k: number) => Math.asin(Math.min(0.96, fx(k) / A(k))), rearT = (k: number) => Math.PI - Math.asin(Math.min(0.96, (W(g.back, k) - mix(0.022, 0.036, k)) / A(k)));
  const flat = (name: string, cols: number, front: boolean, w: readonly number[], out: number, o: Partial<Cut>): Cut => ({ name, cols, rows: ROWS, own: 0, face: () => (front ? 1 : -1), pad: () => 0.018, drag: 0.5, flare: 0, wave: 0.024, phase: 1, crisp: 0.35, bend: 0.03, high: 0.75, open: () => 0.06, rest: (c, r) => { const k = r / (ROWS - 1), u = (c / (cols - 1)) * 2 - 1; return cone((front ? u : -u) * W(w, k), k, front, out * sstep(0, 0.12, k)); }, ...o });
  const band = (name: string, e: number, front: boolean, x0: number, x1: number, wide: number, long: number, q: Garb): Cut => ({ name, cols: 2, rows: ROWS, own: 0, face: () => (front ? 1 : -1), pad: () => 0.034, drag: front ? 1.25 : 1.7, flare: front ? 0.9 : 1.5, wave: front ? 0.10 : 0.17, phase: (front ? 1.1 : 4.0) + e * 0.9, crisp: 1, bend: 0.02, high: front ? 1.2 : 1.55, open: () => 0, rest: (c, r) => {
    const k = (r / (ROWS - 1)) * long * (q.sash?.[2] ?? 1), w = wide * mix(0.55, 1, sstep(0, 0.35, k)), x = mix(x0, x1, k) + (front ? 1 : -1) * (c - 0.5) * w, p = cone(x, Math.min(k, 1.05), front, (front ? 0.030 : 0.024) * sstep(-0.05, 0.10, k)); return p; } });
  const side = (s: 1 | -1): Cut => ({ name: s > 0 ? 'tà trái' : 'tà phải', cols: COLS[2], rows: ROWS, own: s, face: c => (c < FLAP + SIDE * 0.5 ? 1 : -1), pad: c => (c < FLAP ? 0.005 : c === FLAP ? 0.024 : c === FLAP + 1 ? 0.014 : 0.010), tag: FLAP, veil: 0, hug: 1, sewn: F ? 0.9 : 0, drag: 1, flare: 0.9, wave: 0.070, phase: s > 0 ? 0 : 2.1, crisp: 0.5, bend: 0.04, high: 1.05, open: c => (c <= FLAP || c >= COLS[2] - 2 ? 0.12 : 0.9), rest: (c, r) => { const k = r / (ROWS - 1), p = c >= FLAP ? around(mix(foreT(k), rearT(k), (c - FLAP) / (SIDE - 1)), k) : cone(mix(fx(k), W(g.front, k) * mix(0.66, 0.46, k), (FLAP - c) / FLAP), k, true, -0.006); p[0] *= s; return p; } });
  return [flat('tà trước', COLS[0], true, g.front, 0.013, {}), flat('vạt sau', COLS[1], false, g.back, 0.011, { drag: 1.1, flare: 0.6, wave: 0.075, bend: 0.04, high: 1.15, open: () => 0.18, phase: 3.4, crisp: 0.5, pad: () => 0.016 }), side(1), side(-1),
    { name: 'dây ngọc', cols: 1, rows: ROWS, own: 0, face: () => 1, pad: () => 0.032, drag: 0.35, flare: 0, wave: 0, phase: 0, open: () => 0, high: 0.8, crisp: 1, bend: 0.12, stiff: 0.6, rest: (_, r) => { const e = r / (ROWS - 1), x = mix(g.tie[1] * 0.66, g.tie[1] * 0.66 + 0.022, e), y = g.edge + 0.008 - hip[1] - LEN * (g.jade?.[3] ?? 1) * e; return [x, y, cone(x, (top - y) / drop, true, 0.027)[2]]; } },
    // dải lụa: hai dải dài thả sau lưng, hai dải ngắn hơn buông trước từ chỗ thắt nơ; mỏng và nhẹ nên gió nhỏ cũng bay
    ...(bands(g) ? [1, -1].flatMap((e): Cut[] => [band('dải sau', e, false, e * 0.034, e * 0.122, 0.046, 0.98, g), band('dải trước', e, true, 0.032 + e * 0.011, 0.036 + e * 0.017, 0.028, 0.42, g)]) : [])];
}

/** Bộ tà áo của một người. */
export class Robe {
  readonly drape: Drape; /** Hai ống tay áo rộng may rời. */ readonly sleeves: [Sleeve, Sleeve] | null = null; private now = new Stance(); private vel = new V(); private shove = new V(); private calm = 0; private fresh = true; private hip: THREE.Vector3; private r0: THREE.Vector3[]; private spots: [number, THREE.Vector3][]; /** Mới tính xong, cần gửi lên card. */ stale = true;
  private v = new V(); private q = new Q4(); private e = new Q4(); private air: Weather = { air: new V(), push: new V(), floor: -9, calm: 0 };
  constructor(rest: Rest, readonly garb: Garb) {
    const g = garb, R = (this.r0 = rest.j.map(p => new V(...p))), h = (this.hip = R[HIP]), end = COLS[2] - 1, k = g.leg, fat = (a: number[]) => a.map((x, i) => (i ? x * k + (i === 2 || i === 3 ? 0.010 : 0) : x)) /* gối và ống quần phồng thêm một phân */, lap = (over: number, cols: number[], under: number, from: number, to: number, share: number, rim: number[]) => ({ over, cols, under, from, to, gap: 0.011, share, rim });
    this.spots = [0, 1].flatMap((i): [number, THREE.Vector3][] => { const s = i ? -1 : 1, t = R[THIGH + i], n = R[SHIN + i], f = R[FOOT + i]; return [[THIGH + i, new V(0, 0, 0.022).add(t)], [SHIN + i, new V(0, 0, 0.002).add(n)], [SHIN + i, new V(0, 0.01, 0.010).add(f)], [FOOT + i, new V(s * 0.012, -0.030, rest.toe * 0.92).add(f)], [FOOT + i, new V(0, -0.034, -0.050).add(f)]]; });
    const stand = this.spots.flatMap(([, p]) => [p.x - h.x, p.y - h.y, p.z - h.z]), last = [end, end - 1];
    this.drape = new Drape(cuts(g, [h.x, h.y, h.z]), [lap(1, [0, 1, 2], 2, end - 3, end, 0.4, last), lap(1, [5, 4, 3], 3, end - 3, end, 0.4, last), lap(0, [4, 3, 2], 2, FLAP, FLAP + 2, 0.6, [FLAP, FLAP + 1]), lap(0, [0, 1, 2], 3, FLAP, FLAP + 2, 0.6, [FLAP, FLAP + 1]), lap(0, [], 2, 0, FLAP, 1, [0, 1]), lap(0, [], 3, 0, FLAP, 1, [0, 1]), { ...lap(4, [0], 2, 0, FLAP + 3, 0.05, []), gap: 0.013, hang: 0.51 }, { ...lap(4, [0], 0, 1, 4, 0.05, []), gap: 0.013, reach: 1.6, hang: 0.51 }, ...(bands(g) ? [5, 7].flatMap(m => [{ ...lap(m, [0, 1], 1, 0, 5, 0.06, []), gap: 0.014, reach: 1.2 }, { ...lap(m + 1, [0, 1], 0, 0, 4, 0.06, []), gap: 0.015, reach: 1.2 }]) : [])], [], NIL, { belt: [g.tie[1] + 0.016, g.tie[2] + 0.014, g.tie[3] - h.z, g.edge - h.y + 0.004], hip: [g.tie[1] * 0.97, 0.15, g.tie[2] * 0.90, 0.01, g.tie[3] - h.z], fore: fat(LEG.fore), rear: fat(LEG.rear), stand });
    if (g.tay) this.sleeves = [new Sleeve(rest, 0, g.tay), new Sleeve(rest, 1, g.tay)];
    this.drape.pace = 0.0034; this.drape.most = 8;
  }
  /** Váy trong: mỗi hàng là một vòng căng quanh hai chân (bao của hai hình tròn), nên bước dài hay nhấc gối thì vòng dài ra theo, khe tà mở vẫn chỉ thấy váy. */
  private under: Float32Array | null = null; private first = true;
  private wrap(dt: number) {
    const J = this.now.joint, g = this.garb, U = (this.under ??= new Float32Array(COLS[TUBE] * ROWS * 3)), v = this.v, n = COLS[TUBE], top = g.tie[0] - this.hip.y - 0.006, z0 = g.tie[3] - this.hip.z, hem = clampHem(g); let o = 0;
    for (let r = 0; r < ROWS; r++) {
      const s = r ? ((r - 1) / (ROWS - 2)) * hem : 0, a = s < 0.5 ? 0 : 3, f = s < 0.5 ? s * 2 : s * 2 - 1, k = this.first ? 1 : damp(mix(60, 34, r / ROWS), dt), rad = s < 0.5 ? mix(0.060, 0.074, f) : mix(0.074, 0.092, f), toe = s < 0.5 ? 0 : 0.34 * f * f;
      const P = (i: number, q: number) => mix(J[i * 15 + a + q], J[i * 15 + a + 3 + q], f), D = (i: number, q: number) => J[i * 15 + a + 3 + q] - J[i * 15 + a + q], lx = P(0, 0), ly = P(0, 1), lz = P(0, 2), rx = P(1, 0), ry = P(1, 1), rz = P(1, 2), hx = (lx - rx) / 2, hy = (ly - ry) / 2, hz = (lz - rz) / 2, h = Math.hypot(hx, hy, hz) + 1e-5;
      // mặt phẳng của vòng: vuông góc với hướng chung của hai ống chân, nghiêng vừa phải
      let nx = (D(0, 0) + D(1, 0)) * 0.6, ny = D(0, 1) + D(1, 1), nz = (D(0, 2) + D(1, 2)) * 0.6; const l = Math.hypot(nx, ny, nz) || 1; nx /= -l; ny /= -l; nz /= -l; const d = nx, ax = 1 - nx * d, ay = -ny * d, az = -nz * d, al = Math.hypot(ax, ay, az) || 1, X = [ax / al, ay / al, az / al], Z = [X[1] * nz - X[2] * ny, X[2] * nx - X[0] * nz, X[0] * ny - X[1] * nx];
      for (let c = 0; c < n; c++, o += 3) {
        const t = (c / (n - 1)) * Math.PI * 2 - Math.PI, sn = Math.sin(t), cs = Math.cos(t);
        if (!r) v.set(sn * g.tie[1] * 0.92, top, z0 + cs * g.tie[2] * 0.92).applyMatrix4(this.now.belt);
        else { const e = X.map((x, i) => x * sn + Z[i] * cs), w = Math.tanh(((hx * e[0] + hy * e[1] + hz * e[2]) / h) * 2.6); const q = rad * (1 + toe * Math.max(0, cs)); v.set((lx + rx) / 2 + hx * w + e[0] * q, (ly + ry) / 2 + hy * w + e[1] * q, (lz + rz) / 2 + hz * w + e[2] * q); }
        U[o] += (v.x - U[o]) * k; U[o + 1] += (v.y - U[o + 1]) * k; U[o + 2] += (v.z - U[o + 2]) * k;
      }
    } this.first = false;
  }
  reset() { if (this.sleeves) for (const s of this.sleeves) s.fresh = true; this.first = true; this.fresh = true; this.drape.lay = 0; this.drape.reset(); this.shove.set(0, 0, 0); }
  /** Mỗi khung hình chia làm mấy bước nhỏ: người đứng xa thì ít bước cho nhẹ. */
  /** Tay áo cũng vậy. */ fine = 1;
  finer(n: number) { const d = this.drape; this.fine = n; d.least = n; d.pace = 0.0102 / n; d.most = n * 3; }
  /** Dời sang chỗ khác mà vải đi theo nguyên vẹn. */
  hold() { this.drape.moved = true; }
  /** `q`, `j`: hướng và gốc của các khúc xương (gốc ở chân người, chưa phóng to). `vel`, `wind`: của người, của gió; `floor`: mặt đất so với chân người, rất thấp là đang bay; `rest`: đang đứng yên trên đất. */
  update(dt: number, q: THREE.Quaternion[], j: THREE.Vector3[], vel: THREE.Vector3, wind: THREE.Vector3, floor: number, rest: boolean) {
    const { now, v, air: w, hip, r0 } = this, inv = this.q.copy(q[HIP]).invert(); if (this.fresh) { this.vel.copy(vel); this.fresh = false; } else { v.copy(this.vel).sub(vel).multiplyScalar(0.4 / dt).clampLength(0, 9); this.shove.lerp(v, damp(26, dt)); } this.vel.copy(vel);
    now.q.copy(q[HIP]); now.o.copy(j[HIP]);
    { // đai nằm giữa hông và bụng nên đi theo cả hai
      const e = this.e.copy(inv).multiply(q[BELLY]); e.slerp(ID, 0.45); v.copy(j[BELLY]).sub(j[HIP]).applyQuaternion(inv); const b = r0[BELLY]; now.belt.makeRotationFromQuaternion(e); const x = this.t.copy(hip).sub(b).applyQuaternion(e).add(v); now.belt.setPosition(x);
    }
    this.spots.forEach(([b, p], i) => { v.copy(p).sub(r0[b]).applyQuaternion(q[b]).add(j[b]).sub(j[HIP]).applyQuaternion(inv); now.joint[i * 3] = v.x; now.joint[i * 3 + 1] = v.y; now.joint[i * 3 + 2] = v.z; });
    const J = now.joint, bent = (o: number) => Math.max(J[o + 5] - J[o + 2], (Math.abs(J[o + 3]) - 0.085) * 1.2), still = rest ? 1 - sstep(0.15, 0.25, Math.max(bent(0), bent(15))) : 0; this.calm = mix(this.calm, still, damp(still > this.calm ? 4 : 12, dt));
    w.air.copy(wind).sub(vel); w.push.copy(this.shove); w.floor = floor; w.calm = Math.max(this.calm, this.drape.lay); this.drape.step(dt, now, w); if (veiled(this.garb)) this.wrap(dt); this.stale = true;
  }
  private t = new V();
  /** Quỳ, ngồi bệt xuống mấy phần (`m`): tà áo vắt qua chân rồi toả ra trên đất. Vừa hạ người là vải đã được nâng đỡ; đứng lên hẳn rồi mới thả dần về dáng rủ, không thì tà dài chống xuống đất đội ngược lên đai. */
  sit(m: number, dt: number) { const d = this.drape, k = sstep(0, 0.3, m); d.lay = k >= d.lay ? k : Math.max(k, d.lay - dt * 2.2); if (d.lay <= 0) d.spare = null; }
  /** Ghi chu vi thân và váy vào hàng xương, để tay áo biết mà nằm ngoài. */
  hull(row: Float32Array, rest: Rest, q: THREE.Quaternion[], j: THREE.Vector3[], body: Float32Array) { rim(row, rest, q, j, body, this.garb.tie[3], this.garb.edge, this.ring, ROWS); }
  /** Một vòng quanh váy ở hàng `r`: tà trước, tà trái, vạt sau, tà phải. */
  private ring = (r: number, out: Float64Array) => { const { P } = this.drape; let n = 0; const add = (c: number, i: number) => { const e = (AT[c] + r * COLS[c] + i) * 3; out[n * 3] = P[e]; out[n * 3 + 1] = P[e + 1]; out[n * 3 + 2] = P[e + 2]; n++; }; for (let i = 0; i < COLS[0]; i++) add(0, i); for (let i = FLAP; i < COLS[2]; i++) add(2, i); for (let i = 0; i < COLS[1]; i++) add(1, i); for (let i = COLS[3] - 1; i >= FLAP; i--) add(3, i); return n; };
  /** Mặt váy lúc này nhìn theo từng hướng quanh hông: độ cao `Y` và bán kính `W` ở `levels` mức từ đai xuống gấu, để tay áo và tóc nằm lên trên. `turn`: hướng của cột đầu. */
  span(q: THREE.Quaternion, hp: THREE.Vector3, turn: number, cols: number, levels: number, Y: Float64Array | number[], W: Float64Array | number[]) {
    const v = this.v, L = (this.loop ??= new Float64Array(64 * 3)), k = cols / (Math.PI * 2);
    for (let l = 0; l < levels; l++) {
      const n = this.ring(Math.round((l * (ROWS - 1)) / (levels - 1)), L); for (let c = 0; c < cols; c++) W[c * levels + l] = -1; let t0 = 0, r0 = 0, y0 = 0;
      for (let i = -1; i < n; i++) { const o = (i < 0 ? n - 1 : i) * 3; v.set(L[o], L[o + 1], L[o + 2]).applyQuaternion(q); const t = (Math.atan2(v.x, v.z) - turn) * k, r = Math.hypot(v.x, v.z), y = v.y + hp.y; if (i >= 0) { let d = t - t0; d -= Math.round(d / cols) * cols; for (let c = Math.ceil(t0 + Math.min(0, d)); c <= t0 + Math.max(0, d); c++) { const f = Math.abs(d) < 1e-6 ? 0 : (c - t0) / d, e = (((c % cols) + cols) % cols) * levels + l, R = r0 + (r - r0) * f; if (R > W[e]) { W[e] = R; Y[e] = y0 + (y - y0) * f; } } } t0 = t; r0 = r; y0 = y; }
      for (let c = 0; c < cols; c++) { const e = c * levels + l; if (W[e] < 0) { const a = ((c + 1) % cols) * levels + l, b = ((c + cols - 1) % cols) * levels + l, g = W[a] > W[b] ? a : b; W[e] = Math.max(0, W[g]); Y[e] = W[g] > 0 ? Y[g] : hp.y; } }
    }
  }
  private loop: Float64Array | null = null;
  /** Ghi lưới điểm và chỗ của hông vào hàng `row` của tấm số liệu. */
  write(out: Float32Array, row: number, q: THREE.Quaternion, p: THREE.Vector3, grow: number) {
    const { P } = this.drape; let o = row * WIDE * 4; const end = o + KNOTS * 4; for (let i = 0; i < P.length; i += 3, o += 4) { out[o] = P[i]; out[o + 1] = P[i + 1]; out[o + 2] = P[i + 2]; } const U = this.under; if (U) { o = (row * WIDE + AT[TUBE]) * 4; for (let i = 0; i < U.length; i += 3, o += 4) { out[o] = U[i]; out[o + 1] = U[i + 1]; out[o + 2] = U[i + 2]; } } o = end;
    const e = M.makeRotationFromQuaternion(q).elements; for (let r = 0; r < 3; r++, o += 4) { out[o] = e[r] * grow; out[o + 1] = e[4 + r] * grow; out[o + 2] = e[8 + r] * grow; out[o + 3] = (r ? (r > 1 ? p.z : p.y) : p.x) * grow; }
    if (this.sleeves) for (const s of this.sleeves) { s.write(out, o, grow); o += SPAN * 4; }
  }
}
/** Gấu váy trong dài tới đâu dọc ống chân: qua khỏi cổ chân một chút là 1. */
/** Váy trong buông tới đâu: áo may theo tranh thì dừng trên gấu áo ba phân, không thò ra dưới gấu. */
const clampHem = (g: Garb) => Math.min(1.07, g.flow && g.hem[0] > 0.03 ? 0.5 + (0.45 - g.hem[0]) / 0.78 : 1.07 - Math.max(0, g.hem[0] - 0.26) * 1.2);
const ID = new Q4(), NIL = new THREE.MeshBasicMaterial(), M = new THREE.Matrix4();

/** Dựng mặt vải từ lưới điều khiển (B-spline bậc ba, hai đầu đi đúng qua điểm biên). `position`: cột, hàng trên lưới, độ nhô của nếp; `aCut`: điểm đầu, số cột vẽ, chiều pháp tuyến, số cột của cả mảnh; `normal`: nếp đổi theo cột, theo hàng. */
const WEAVE = /* glsl */ `
uniform highp sampler2D uCloth; attribute vec4 iSelf; attribute vec4 aCut; varying vec2 vTile; varying vec2 vSelf;
vec4 bs(float t, float i, float n){ float u = 1.0 - t; vec4 w = vec4(u * u * u, 3.0 * t * t * t - 6.0 * t * t + 4.0, 3.0 * u * u * u - 6.0 * u * u + 4.0, t * t * t) / 6.0; if (i < 0.5) w = vec4(0.0, w.y + 2.0 * w.x, w.z - w.x, w.w); if (i > n - 2.5) w = vec4(w.x, w.y - w.w, w.z + 2.0 * w.w, 0.0); return w; }
vec4 bd(float t, float i, float n){ float u = 1.0 - t; vec4 w = vec4(-u * u, 3.0 * t * t - 4.0 * t, -3.0 * u * u + 4.0 * u, t * t) * 0.5; if (i < 0.5) w = vec4(0.0, w.y + 2.0 * w.x, w.z - w.x, w.w); if (i > n - 2.5) w = vec4(w.x, w.y - w.w, w.z + 2.0 * w.w, 0.0); return w; }
${SLEEVE_GLSL}
void sew(out vec3 P, out vec3 N){
  int y = int(iSelf.x + 0.5); if (aCut.w < 0.0) { tayAo(int(aCut.x + 0.5), aCut.z, y, P, N); return; } float C = aCut.y, R = ${ROWS}.0, i = min(floor(position.x), C - 2.0), k = min(floor(position.y), R - 2.0); vec4 a = bs(position.x - i, i, C), da = bd(position.x - i, i, C), b = bs(position.y - k, k, R), db = bd(position.y - k, k, R); vec3 Du = vec3(0.0), Dv = vec3(0.0); P = vec3(0.0);
  for (int m = 0; m < 4; m++) { if (b[m] == 0.0 && db[m] == 0.0) continue; int r = int(k) + m - 1; vec3 s = vec3(0.0), d = vec3(0.0); for (int n = 0; n < 4; n++) { if (a[n] == 0.0 && da[n] == 0.0) continue; vec3 p = texelFetch(uCloth, ivec2(int(aCut.x + 0.5) + r * int(aCut.w + 0.5) + int(i) + n - 1, y), 0).xyz; s += p * a[n]; d += p * da[n]; } P += s * b[m]; Du += d * b[m]; Dv += s * db[m]; }
  N = normalize(cross(Dv, Du)) * aCut.z; P += N * position.z; N = normalize(cross(Dv + N * normal.y, Du + N * normal.x)) * aCut.z;
  vec4 X = texelFetch(uCloth, ivec2(${KNOTS}, y), 0), Y = texelFetch(uCloth, ivec2(${KNOTS + 1}, y), 0), Z = texelFetch(uCloth, ivec2(${KNOTS + 2}, y), 0), q = vec4(P, 1.0); P = vec3(dot(X, q), dot(Y, q), dot(Z, q)); N = normalize(vec3(dot(X.xyz, N), dot(Y.xyz, N), dot(Z.xyz, N)));
}
`;
/** Lưới vẽ của cả bộ, dùng chung cho mọi người; `fine`: dày thưa. Ảnh: bốn ô xếp ngang, trước, sau, trái, phải. */
export function pattern(pleat: number, fine: number, veil = false, sash = false, long = false, tay?: Garb['tay'], len = 0.4) {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], cut: number[] = [], idx: number[] = []; let n = 0;
  /** Lớp lót (`lot`): chỉ ba cột trong cùng, lùi vào sau một chút, tô màu lót thay cho ảnh. */
  const sew = (c: number, W: number, H: number, out: number, hem: (u: number) => number, amp: number, waves: number, phase: number, from = 0, lot = false, dai = false, vay = false) => {
    const n0 = lot ? FLAP + 2 : COLS[c] - from, C = lot ? FLAP + 0.4 : n0 - 1, R = ROWS - 1, edge = (u: number) => (vay ? 1 : sstep(0.02, 0.26, Math.min(u, 1 - u))), f = (u: number, k: number) => amp * pleat * sstep(0.10, 1, k) * Math.sin(u * Math.PI * waves + phase + 0.5 * Math.sin(u * 7 + phase)) * edge(u), e = 1e-3;
    for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const u = i / W, k = (j / H) * hem(u); pos.push(u * C, k * R, f(u, k) - (lot ? 0.007 : 0)); nor.push((f(u + e, k) - f(u - e, k)) / (2 * e) / C, (f(u, k + e) - f(u, k - e)) / (2 * e) / R, 0); uv.push(vay ? -6 - u : dai ? -4 - u : lot ? -1 - u : ((c + 0.008 + 0.984 * u) / 4) * (tay ? 2 / 3 : 1), 1 - j / H); cut.push(AT[c] + from, n0, out, COLS[c]); }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = n + j * (W + 1) + i, b = a + W + 1; if (out > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); } n += (W + 1) * (H + 1);
  };
  const q = (x: number) => Math.max(4, Math.round(x * fine)), H = q(30), /** Gấu tà bên: váy dài chấm đất thì may sát đất, không thì cong ngắn lên một chút. */ rim = long ? () => 1 : (u: number) => 0.965 - 0.035 * Math.sin(Math.PI * u) ** 0.8;
  sew(0, q(14), H, 1, u => 1 - (long ? 0.008 : 0.030) * Math.abs(u * 2 - 1), 0.004, 3, 0.4); sew(1, q(20), H, 1, u => 1 - (long ? 0 : 0.020) * Math.abs(u * 2 - 1), 0.008, 5, 1.2); sew(2, q(28), H, 1, rim, 0.010, 8, 0.6, FLAP); sew(3, q(28), H, -1, rim, 0.010, 8, 0.6, FLAP); for (const c of [2, 3]) sew(c, q(5), q(20), c === 2 ? 1 : -1, () => 0.935, 0, 1, 0, 0, true);
  if (veil) sew(TUBE, q(44), q(22), 1, () => 1, 0, 1, 0, 0, false, false, true);
  if (sash) for (let c = 5; c < 9; c++) sew(c, q(3), H, c % 2 ? -1 : 1, u => 1 - 0.035 * Math.abs(u * 2 - 1), 0, 1, 0, 0, false, true);
  if (tay) bag(tay, len, fine, (x, y, z, m, u, v, side) => { pos.push(x, y, z); nor.push(m.x, m.y, m.z); uv.push((4.03 + 1.94 * u) / 6, 1 - 0.01 - 0.98 * v); cut.push(KNOTS + 3 + side * SPAN, 0, side ? 1 : -1, -1); return n++; }, (a, b, c) => idx.push(a, b, c));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aCut', new THREE.Float32BufferAttribute(cut, 4)); g.setIndex(idx); return g;
}
/** Tấm số liệu chung: mỗi người đang mặc tà áo thật một hàng. */
export class Loom {
  readonly data: Float32Array; readonly tex: THREE.DataTexture;
  constructor(readonly n: number) { this.data = new Float32Array(WIDE * n * 4); const t = (this.tex = new THREE.DataTexture(this.data, WIDE, n, THREE.RGBAFormat, THREE.FloatType)); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; }
}
/** Ánh bù của lụa trong bóng râm: nền trời xanh chỉ nhuộm nhẹ, phần khuất nắng vẫn giữ đúng màu vải như trong tranh. `nl`: nắng chiếu thẳng hay khuất; `k`: chỗ nào là vải. */
export const SHEEN = (nl: string, k: string) => `{ vec3 mau = mix(directionalLights[0].color, vec3(dot(directionalLights[0].color, vec3(0.30, 0.59, 0.11))), 0.45); float khuat = 1.0 - smoothstep(0.0, 0.7, ${nl}) * clamp(sunNow.g / max(directionalLights[0].color.g, 1e-4), 0.0, 1.0); reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(1.16, 1.0, 0.84), ${k}); reflectedLight.directDiffuse += diffuseColor.rgb * RECIPROCAL_PI * mau * (0.17 * khuat * ${k}); }`;
/** Lụa của tà áo, và chất liệu đổ bóng đi kèm. `plain`: váy trong trơn một màu, không viền kim tuyến (áo may thẳng theo tranh). */
export function silk(loom: Loom, map: THREE.Texture, inner: readonly [number, number, number], thin: number, sash?: Garb['sash'], plain = false, tay?: Garb['tay']): [THREE.MeshStandardMaterial, THREE.MeshDepthMaterial] {
  const u = { uCloth: { value: loom.tex } }, m = new THREE.MeshStandardMaterial({ map, roughness: 0.66, metalness: 0, envMapIntensity: 0.95, side: THREE.DoubleSide }); const own = { ...u, uInner: { value: new THREE.Color().setRGB(...inner, THREE.SRGBColorSpace) }, uThin: { value: thin }, uSash: { value: new THREE.Color(sash?.[0] ?? 0) }, uSashEnd: { value: new THREE.Color(sash?.[1] ?? 0) }, uGold: { value: sash ? 1 : 0 }, uTrim: { value: plain ? 0 : 1 }, uTay: { value: tay ? 1 : 0 }, uSheer: { value: new THREE.Vector2(...(tay?.sheer ?? [2, 1])) }, uLining: { value: new THREE.Color().setRGB(...(tay?.lining ?? inner), THREE.SRGBColorSpace) } };
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, own); s.vertexShader = s.vertexShader.replace('void main() {', `${WEAVE}\nvoid main() {\nvec3 sewP, sewN; sew(sewP, sewN); vTile = uv; vSelf = iSelf.zw;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = sewN;').replace('#include <begin_vertex>', 'vec3 transformed = sewP;').replace('#include <project_vertex>', `#include <project_vertex>\nif (uv.x < -5.5) { vec4 k = projectionMatrix * (mvPosition - vec4(0.0, 0.0, 0.065, 0.0)); gl_Position.z = k.z / k.w * gl_Position.w; } // váy trong so chiều sâu như nằm lùi vào, không lòi qua tà ngoài\nelse if (aCut.w > 0.0) { vec4 k = projectionMatrix * (mvPosition - vec4(0.0, 0.0, 0.05 * (1.0 - smoothstep(0.0, ${(0.034 * (ROWS - 1)).toFixed(3)}, position.y)), 0.0)); gl_Position.z = k.z / k.w * gl_Position.w; } // cạp váy nằm cao hơn mép đai: luôn khuất sau đai, hông xoay cũng không chọc ra\nif (aCut.w < 0.0 && position.x < 0.34) { vec4 k = projectionMatrix * (mvPosition - vec4(0.0, 0.0, 0.010 * (1.0 - smoothstep(0.16, 0.34, position.x)), 0.0)); gl_Position.z = k.z / k.w * gl_Position.w; } // đầu tay áo luồn dưới mép vai áo`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vTile, vSelf; uniform vec2 uSheer; uniform vec3 uInner, uSash, uSashEnd, uLining; uniform float uThin, uGold, uTrim, uTay; float chi = 0.0;\nvoid main() {\n{ float see = smoothstep(0.22, 0.45, length(vViewPosition)); if (see < 1.0 && see < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }')
      .replace('#include <map_fragment>', `bool vay = vMapUv.x < -5.5, dai = !vay && vMapUv.x < -3.5, lot = !vay && !dai && vMapUv.x < -0.5; vec3 cloth = lot ? uInner : sRGBTransferEOTF(texture2D(map, vMapUv)).rgb; diffuseColor.rgb = lot ? uInner * mix(0.95, 0.50, smoothstep(0.55, 1.0, vMapUv.y)) * (1.0 - 0.30 * exp(-pow((2.0 + vMapUv.x) / 0.22, 2.0))) : gl_FrontFacing ? cloth * mix(1.0, uTay > 0.5 && vMapUv.x > 0.668 ? 0.80 : 0.86, smoothstep(0.55, 0.85, min(cloth.r, min(cloth.g, cloth.b)))) : mix(uInner, cloth, 0.35);
bool tay = uTay > 0.5 && vMapUv.x > 0.668; if (tay && !gl_FrontFacing) { float mieng = (vMapUv.x * 6.0 - 4.03) / 1.94; diffuseColor.rgb = mix(uLining * mix(0.42, 1.0, smoothstep(0.45, 0.95, mieng)), cloth, smoothstep(uSheer.x - 0.05, uSheer.x + 0.05, mieng)); }
if (tay) { float mieng = (vMapUv.x * 6.0 - 4.03) / 1.94; diffuseColor.a = mix(1.0, uSheer.y, smoothstep(uSheer.x - 0.04, uSheer.x + 0.06, mieng) * smoothstep(0.992, 0.982, mieng)); }
if (dai) { float u = -4.0 - vMapUv.x, k = 1.0 - vMapUv.y, e = min(u, 1.0 - u), w = fwidth(u) + 0.01, lan = smoothstep(0.30, 1.0, k); vec3 c = mix(uSash, uSashEnd, lan); // dải lụa: loang màu, viền kim tuyến, cuối dải thêu mấy hàng mây
  float soi = smoothstep(w, 0.0, abs(e - 0.085) - 0.022), g = (k - 0.80) / 0.17, hoa = 0.0; if (g > 0.0 && g < 1.0) { vec2 p = vec2((u - 0.5) * 2.0, fract(g * 3.0) * 2.0 - 1.0); float d = abs(p.x) * 1.25 + abs(p.y) * 0.95; hoa = smoothstep(0.10, 0.02, abs(d - 0.72) - 0.05) + smoothstep(0.30, 0.20, d); }
  chi = max(soi, clamp(hoa, 0.0, 1.0) * smoothstep(0.18, 0.24, e)) * 0.95; diffuseColor.rgb = mix(c, vec3(0.80, 0.55, 0.20), chi); }
else if (vay) { float u = -6.0 - vMapUv.x, k = 1.0 - vMapUv.y, w = fwidth(k) + 0.002, nep = 0.5 + 0.5 * cos(u * 125.66 + 1.4 * sin(u * 25.13)); vec3 c = mix(uSash, uSashEnd, 0.5 * smoothstep(0.55, 1.0, k)); // váy trong: xếp ly nhỏ, loang màu xuống gấu, viền kim tuyến
  chi = max(smoothstep(w, 0.0, abs(k - 0.965) - 0.004), smoothstep(w, 0.0, abs(k - 0.935) - 0.002)) * 0.9 * uTrim; diffuseColor.rgb = mix(c * (gl_FrontFacing ? mix(0.80, 1.0, nep) : 0.45), vec3(0.80, 0.55, 0.20), chi); }
else if (uGold > 0.5 && !lot && gl_FrontFacing) { float hi = max(cloth.r, max(cloth.g, cloth.b)), lo = min(cloth.r, min(cloth.g, cloth.b)); chi = smoothstep(0.50, 0.72, (hi - cloth.b) / max(hi, 1e-3)) * smoothstep(0.42, 0.62, cloth.g / max(cloth.r, 1e-3)) * smoothstep(0.98, 0.84, cloth.g / max(cloth.r, 1e-3)) * smoothstep(0.10, 0.28, hi); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, mix(0.84, 0.50, smoothstep(0.03, 0.22, dot(diffuseColor.rgb, vec3(0.30, 0.59, 0.11)))), uGold), 0.34, chi);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = chi * 0.78;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 L = directionalLights[0].direction; float back = clamp(-dot(normal, L), 0.0, 1.0) * 0.5 + pow(clamp(dot(normalize(vViewPosition), -L), 0.0, 1.0), 4.0) * 0.45; reflectedLight.directDiffuse += sunNow * RECIPROCAL_PI * diffuseColor.rgb * back * uThin;
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0); reflectedLight.indirectDiffuse *= 1.0 + 0.35 * rim; ${SHEEN('dot(normal, L)', '1.0')} }`)
      .replace('#include <opaque_fragment>', '{ float top = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); if (top > 0.62) outgoingLight *= (0.62 + 0.34 * (1.0 - exp((0.62 - top) / 0.34))) / top; } // lụa trắng ngoài nắng không loá, còn thấy nếp, như áo nhân vật chính\n#include <opaque_fragment>');
  }; if (tay?.sheer) m.alphaToCoverage = true; m.customProgramCacheKey = () => 'ta-ao';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = (s: any) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('void main() {', `${WEAVE}\nvoid main() {\nvec3 sewP, sewN; sew(sewP, sewN); vTile = uv; vSelf = iSelf.zw;`).replace('#include <begin_vertex>', 'vec3 transformed = sewP;'); }; d.customProgramCacheKey = () => 'ta-ao-bong';
  return [m, d];
}

const hex = (c: number): P3 => new THREE.Color(c).toArray() as P3;
/** Dây ngọc bội của một người: khối dùng chung khuôn với nhân vật chính, card đồ hoạ tự uốn theo chuỗi điểm của dây trong tấm số liệu. */
export function jade(loom: Loom, g: NonNullable<Garb['jade']>): [THREE.BufferGeometry, THREE.MeshStandardMaterial] {
  const silk_ = hex(g[0]), gem = hex(g[1]), gold = g[2] === 'vang', cap: P3 = gold ? hex(0xe2bd6c) : hex(0xd9dad6), C: Gems = { silk: silk_, hem: silk_.map(x => x * 0.6 + 0.16) as P3, jade: gem, cap, bead: gold ? hex(0xd6a24a) : hex(0xb9c4d2), pearl: hex(0xf2f4f4), drop: gem.map(x => x * 0.35 + 0.55) as P3 }, k = g[3] ?? 1;
  const { S, fi, L, col, gloss, idx } = pendant(C), n = fi.length, at = new Float32Array(n * 4), nor = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const s = S[fi[i]]; at.set([L[i * 6], L[i * 6 + 1], L[i * 6 + 2], (Math.max(0, s) / LEN) * (ROWS - 1)], i * 4); nor.set(L.slice(i * 6 + 3, i * 6 + 6), i * 3); }
  const keep: number[] = []; for (let t = 0; t < idx.length; t += 3) if (S[fi[idx[t]]] >= 0 && S[fi[idx[t + 1]]] >= 0 && S[fi[idx[t + 2]]] >= 0) keep.push(idx[t], idx[t + 1], idx[t + 2]); // đoạn nằm trên đai thì bỏ, dây luồn ra từ dưới đai
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => at[((i / 3) | 0) * 4 + (i % 3)]), 3)); q.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.setAttribute('aCord', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 ? gloss[((i / 3) | 0) * 2 + (i % 3) - 1] : at[((i / 3) | 0) * 4 + 3])), 3)); q.setIndex(keep);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1 }); m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, { uCloth: { value: loom.tex } }); s.vertexShader = s.vertexShader.replace('void main() {', `uniform highp sampler2D uCloth; attribute vec4 iSelf; attribute vec3 aCord; varying vec2 vGloss;
void main() { vGloss = aCord.yz; int y = int(iSelf.x + 0.5); float x = min(aCord.x, ${ROWS - 1}.0 - 0.001), i = floor(x), t = x - i;
  vec3 p[4]; for (int k = 0; k < 4; k++) p[k] = texelFetch(uCloth, ivec2(${AT[4]} + clamp(int(i) + k - 1, 0, ${ROWS - 1}), y), 0).xyz; if (i < 0.5) p[0] = 2.0 * p[1] - p[2]; if (i > ${ROWS - 2}.0 - 0.5) p[3] = 2.0 * p[2] - p[1];
  vec3 c = 2.0 * p[0] - 5.0 * p[1] + 4.0 * p[2] - p[3], e = 3.0 * (p[1] - p[2]) + p[3] - p[0], P = 0.5 * (2.0 * p[1] + (p[2] - p[0]) * t + c * t * t + e * t * t * t), T = normalize(p[2] - p[0] + 2.0 * c * t + 3.0 * e * t * t), F0 = normalize(vec3(0.34, 0.0, 0.94)), U = vec3(0.0, 1.0, 0.0);
  vec3 F = normalize(F0 - dot(F0, T) / max(0.05, 1.0 - T.y) * (T - U)), X = cross(F, T); P += (X * position.x + T * position.y + F * position.z) * ${k.toFixed(3)}; vec3 N = X * normal.x + T * normal.y + F * normal.z;
  vec4 A = texelFetch(uCloth, ivec2(${KNOTS}, y), 0), B = texelFetch(uCloth, ivec2(${KNOTS + 1}, y), 0), D = texelFetch(uCloth, ivec2(${KNOTS + 2}, y), 0), q = vec4(P, 1.0); P = vec3(dot(A, q), dot(B, q), dot(D, q)); N = normalize(vec3(dot(A.xyz, N), dot(B.xyz, N), dot(D.xyz, N)));`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = N;').replace('#include <begin_vertex>', 'vec3 transformed = P;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vGloss;\nvoid main() {').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vGloss.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vGloss.y;');
  }; m.customProgramCacheKey = () => `day-ngoc-${k}`; return [q, m];
}
