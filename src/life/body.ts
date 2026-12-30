import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';
import { BELLY, BONES, CHEST, CLAV, FINGER, FOOT, FORE, GOWN, HAIR, HAND, HEAD, HIP, NECK, PARENT, RIGID, SHIN, SKIRT, SLEEVE, SLV, THIGH, THUMB, TIP, TRESS, UPPER, limb, palm, type P3, type Rest } from './frame';
import { POSES, type Key, type Pose, type PoseName } from './poses';
import { Sheet, type Pill } from './soft';
import { Steps, type Floor } from './steps';

const V = THREE.Vector3, Q4 = THREE.Quaternion, A = new V(), B = new V(), C = new V(), D = new V(), Q = new Q4(), U = new Q4(), E = new THREE.Euler(), UP = new V(0, 1, 0), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Các số của một dáng, xếp thành một hàng: 23 số rồi tới 9 hướng. */
const TW = 0, LN = 1, SD = 2, HY = 3, HS = 4, HX = 5, HP = 6, HR = 7, SINK = 8, SH = 9, LOOSE = 10, LC = 11, RC = 12, LK = 13, RK = 14, TWO = 15, AIR = 16, KN = 20, NUM = 22, DIR = 9, ALL = NUM + DIR * 3;
const flat = new Map<Pose, Float64Array>();
function row(p: Pose) {
  let r = flat.get(p); if (r) return r; const h = (a: [P3, P3] | undefined, f: P3, s: number): [P3, P3] => a ?? [f, [-s, 0, 0]], L = h(p.lh, p.l[1], 1), R = h(p.rh, p.r[1], -1);
  r = new Float64Array(ALL); r.set([p.tw, p.ln, p.sd, p.hy, p.hs, ...p.hd, p.sink, p.sh, p.loose, p.lc, p.rc, p.lh ? 1 : 0, p.rh ? 1 : 0, p.two, ...p.air, ...p.kn]); [p.l[0], p.l[1], p.r[0], p.r[1], p.w, ...L, ...R].forEach((d, i) => { const l = Math.hypot(...d); for (let k = 0; k < 3; k++) r![NUM + i * 3 + k] = d[k] / l; }); flat.set(p, r); return r;
}
/** Lò xo hơi vọt quá đích rồi mới dừng, như người có sức nặng. */
const SOFT = 0.82, STEP = 0.35;
/** Độ lệch so với đường dáng đang theo; đổi dáng thì chỗ đang đứng giữ nguyên rồi độ lệch tan dần, nên không bao giờ giật. */
class Ease { off = 0; v = 0; x = 0; to(goal: number, turned: boolean, k: number, dt: number) { if (turned) this.off = this.x - goal; for (let n = Math.ceil((k * dt) / STEP), h = dt / Math.max(1, n); n > 0; n--) { this.v += (-k * k * this.off - 2 * SOFT * k * this.v) * h; this.off += this.v * h; } return (this.x = goal + this.off); } }
/** Như `Ease` mà cho một hướng: lệch là một góc quay, nên tay luôn đi thành vòng cung. */
class Aim { off = new V(); v = new V(); x = new V(0, -1, 0);
  to(goal: THREE.Vector3, turned: boolean, k: number, dt: number) { if (turned) { Q.setFromUnitVectors(goal, this.x); const s = Math.sqrt(Math.max(0, 1 - Q.w * Q.w)); if (s < 1e-4) this.off.set(0, 0, 0); else this.off.set(Q.x, Q.y, Q.z).multiplyScalar((2 * Math.atan2(s, Q.w)) / s); } for (let n = Math.ceil((k * dt) / STEP), h = dt / Math.max(1, n); n > 0; n--) { this.v.addScaledVector(this.off, -k * k * h).multiplyScalar(1 - 2 * SOFT * k * h); this.off.addScaledVector(this.v, h); } const a = this.off.length(); this.x.copy(goal); if (a > 1e-4) this.x.applyAxisAngle(A.copy(this.off).divideScalar(a), a); return this.x; } }

/** Chân đặt cố định: mắt cá, gối chỉ về đâu, bàn chân (xoay, gập), hông; dùng lúc quỳ, ngồi xếp bằng, đứng trên kiếm. Trái rồi phải, tính theo gốc người. */
export interface Seat { a: [P3, P3]; k: [P3, P3]; f: [[number, number], [number, number]]; hip: P3 }
/** Mọi thứ thân cần biết về khung này. */
export interface Motion {
  pos: THREE.Vector3; yaw: number; vel: THREE.Vector3; /** Đứng trên vật đang nghiêng thì đây là hướng xoay của vật ấy. */ tilt: THREE.Quaternion | null; /** Muốn nhìn vào đâu. */ look: THREE.Vector3 | null; /** Quay đầu nhanh cỡ nào. */ keen: number;
  /** 0 là chân chạm đất, 1 là đang giữa không trung. */ air: number; seat: Seat | null; sit: number; /** Dồn sức nặng sang chân trái (1) hay phải (-1). */ bear: number; dash: boolean; floor: Floor; /** Gió nền. */ wind: THREE.Vector3; /** Vải: 0 đứng theo thân, 1 tính thật. */ cloth: number; land?: (p: THREE.Vector3, hard: number) => void;
}
export const still = (): Motion => ({ pos: new V(), yaw: 0, vel: new V(), tilt: null, look: null, keen: 5, air: 0, seat: null, sit: 0, bear: 0, dash: false, floor: () => 0, wind: new V(), cloth: 1 });

/** Tay cần chạm vào một điểm: vị trí theo trục thế giới, gốc ở chân người; `k`: mấy phần. */
interface Grab { p: THREE.Vector3; k: number }
/** Thân một người: đọc dáng, bước chân, quán tính rồi tính chỗ của mọi khúc xương và mọi điểm vải. */
export class Body {
  readonly q = Array.from({ length: RIGID }, () => new Q4()); readonly j = Array.from({ length: RIGID }, () => new V()); readonly row = new Float32Array(BONES * 12); readonly steps: Steps;
  private r0: THREE.Vector3[]; private off: THREE.Vector3[]; private num = Array.from({ length: NUM }, () => new Ease()); private aim = Array.from({ length: DIR }, () => new Aim()); private goal = new Float64Array(ALL); private keys: Key[] = [{ t: 0, p: 'dung' }]; private kt = 0; private rate = 1; private turned = true; private k = 7; private stand: PoseName = 'dung'; private quick = 7;
  private hipO = new V(); private hipV = new V(); private first = true; private lastYaw = 0; private spin = 0; private acc = new V(); private was = new V(); private lastPos = new V(); private lookX = new Ease(); private lookY = new Ease(); private jolt = [new V(), new V()]; private lag = 0;
  private armR: THREE.Vector3[]; private handR: THREE.Quaternion[]; private legL: [number, number][]; private legQ: THREE.Quaternion[]; private curlA: THREE.Vector3[]; private home = new Float64Array(6); private airAt = [new V(), new V()]; private airMix = 0; private sleeves: Sheet[] = []; private hair: Sheet; private gown: Sheet; private tieS = [new Float64Array(12), new Float64Array(12)]; private tieH = new Float64Array(3); private tieG = new Float64Array(36); private refS = [new Float64Array(12), new Float64Array(12)]; private norS = [new V(0, 0, 1), new V(0, 0, 1), new V(0, 0, 1), new V(0, 0, 1)]; private refH = new Float64Array(3); private goalS = [new Float64Array(36), new Float64Array(36)]; private goalH = new Float64Array(TRESS * 3); private goalG = new Float64Array(GOWN.c * GOWN.r * 3); private depth: Float64Array[]; private gapS: number[][]; private face0 = new Float64Array(GOWN.c * 2); private faceG = new Float64Array(GOWN.c * 2);
  /** Tay với tới một điểm: trái, phải. */ readonly grab: [Grab, Grab] = [{ p: new V(), k: 0 }, { p: new V(), k: 0 }]; /** Đang cầm vũ khí ở tay phải: mũi chỉ theo `w` của dáng. */ armed = false; /** Tay trái nắm cách tay phải bao nhiêu mét dọc theo vũ khí. */ gap = -0.12; /** Chỗ lòng bàn tay (trái, phải), theo trục thế giới, gốc ở chân người; và hướng vũ khí. */ readonly fist = [new V(), new V()]; readonly blade = new V(0, 0, 1); readonly flatN = new V(1, 0, 0); /** Chỗ nắm tay phải nếu cứ theo dáng, chưa bị kéo tới đích nào. */ readonly free = new V(); hipYaw = 0;
  constructor(readonly rest: Rest, readonly seed: number, readonly grow = 1) {
    const J = (this.r0 = rest.j.map(p => new V(...p))); this.off = J.map((p, i) => (PARENT[i] < 0 ? p.clone() : p.clone().sub(J[PARENT[i]]))); this.steps = new Steps(rest.sole, rest.toe);
    this.armR = [0, 1].flatMap(i => [J[FORE + i].clone().sub(J[UPPER + i]).normalize(), J[HAND + i].clone().sub(J[FORE + i]).normalize()]); this.handR = rest.hand.map(([f, n]) => palm(new V(...f), new V(...n), new Q4()).invert()); this.curlA = rest.hand.map(([f, n]) => new V(...f).normalize().cross(new V(...n).normalize()).normalize());
    this.legL = [0, 1].map(i => [J[THIGH + i].distanceTo(J[SHIN + i]), J[SHIN + i].distanceTo(J[FOOT + i])]); this.legQ = [0, 1].flatMap(i => [limb(A.subVectors(J[SHIN + i], J[THIGH + i]), B.set(0, 0, 1), new Q4()).invert(), limb(A.subVectors(J[FOOT + i], J[SHIN + i]), B.set(0, 0, 1), new Q4()).invert()]);
    const S = Float64Array.from(rest.soft), T = Float64Array.from(rest.tie), n = SLV.c * SLV.r * 3, cut = (a: Float64Array, o: number, l: number) => a.slice(o, o + l); this.depth = [0, 1].map(i => { const d = new Float64Array(SLV.c * SLV.r); for (let c = 0; c < SLV.c; c++) for (let r = 0; r < SLV.r; r++) d[c * SLV.r + r] = T[(i * 4 + c) * 3 + 1] - S[(i * 12 + c * SLV.r + r) * 3 + 1]; return d; });
    { const m = J[HIP], g = SLV.c * SLV.r * 6 + TRESS * 3; for (let c = 0; c < GOWN.c; c++) { const o = g + (c * GOWN.r + GOWN.r - 1) * 3, x = S[o] - m.x, z = S[o + 2] - m.z, l = Math.hypot(x, z) || 1; this.face0[c * 2] = x / l; this.face0[c * 2 + 1] = z / l; } }
    this.gapS = [0, 1].map(i => [0, 1, 2].map(c => Math.abs(T[(i * 4 + c + 1) * 3] - T[(i * 4 + c) * 3])));
    this.sleeves = [0, 1].map(i => new Sheet(SLV.c, SLV.r, false, cut(S, i * n, n), cut(T, i * 12, 12), { drag: 1.5, keep: 22, calm: 2.2, fold: 0.30, open: 0, skin: 0.022, stiff: 0.80 })); this.hair = new Sheet(1, TRESS, false, cut(S, n * 2, TRESS * 3), cut(T, 24, 3), { drag: 1.1, keep: 13, calm: 3.4, fold: 0.5, open: 0, skin: 0.015, stiff: 0.90 }); this.gown = new Sheet(GOWN.c, GOWN.r, true, cut(S, n * 2 + TRESS * 3, GOWN.c * GOWN.r * 3), cut(T, 27, 36), { drag: 1.0, keep: 46, calm: 3.2, fold: 0.55, open: 0.85, skin: 0.020, stiff: 0.70 });
    for (let i = 0; i < 2; i++) { const s = i ? -1 : 1; for (let c = 0; c < 4; c++) this.refS[i].set([s, 0, 0], c * 3); this.sleeves[i].base(this.refS[i]); } this.refH.set([1, 0, 0]); this.hair.base(this.refH);
  }
  /** Dáng nền: mọi động tác xong thì về dáng này. */
  hold(n: PoseName, quick = 6) { if (this.stand === n) return; const idle = this.keys.length === 1 && this.keys[0].p === this.stand; this.stand = n; this.quick = quick; if (idle) this.follow([{ t: 0, p: n }], 1, quick); }
  /** Đổi sang một dáng rồi giữ. */
  pose(n: PoseName, quick = 8) { if (this.keys.length === 1 && this.keys[0].p === n) return; this.follow([{ t: 0, p: n }], 1, quick); }
  /** Chạy một chuỗi dáng, xong thì về dáng nền. */
  play(keys: Key[], rate = 1, quick = 9) { this.follow(keys, rate, quick); }
  rest_(quick = this.quick) { this.pose(this.stand, quick); }
  get busy() { return this.keys.length > 1; } get stance() { return this.stand; }
  private follow(k: Key[], rate: number, quick: number) { this.keys = k; this.kt = 0; this.rate = rate; this.k = quick; this.turned = true; }
  /** Bị xô: giật theo hướng `d` (trục thế giới), mạnh `k`. */
  shake(d: THREE.Vector3, k: number) { const s = Math.sin(this.lastYaw), c = Math.cos(this.lastYaw), x = d.x * c - d.z * s, z = d.x * s + d.z * c; this.jolt[1].add(A.set(z * 5.5, -x * 3 + (this.seed % 2 < 1 ? 1.6 : -1.6), -x * 4.5).multiplyScalar(k)); this.hipV.add(A.set(d.x, -0.25, d.z).multiplyScalar(k * 0.8)); }
  /** Nhún xuống: lúc chạm đất hay lấy đà. */
  dip(k: number) { this.hipV.y -= k; }
  reset() { this.first = true; this.steps.reset(); for (const s of [...this.sleeves, this.hair, this.gown]) s.fresh = true; }
  /** Vị trí ở thế giới của khớp `b`. */
  at(b: number, pos: THREE.Vector3, out: THREE.Vector3) { return out.copy(this.j[b]).multiplyScalar(this.grow).add(pos); }

  /** Giá trị của đường dáng ở lúc `t`: cong trơn qua từng mốc, đứng yên ở hai đầu. */
  private sample(t: number) {
    const K = this.keys, n = K.length, o = this.goal, P = (i: number) => row(POSES[K[i].p]); if (t <= K[0].t || n === 1) { o.set(P(0)); return; } if (t >= K[n - 1].t) { o.set(P(n - 1)); return; }
    let i = 0; while (K[i + 1].t < t) i++; const h = K[i + 1].t - K[i].t, u = (t - K[i].t) / h, a = P(i), b = P(i + 1), p = i ? P(i - 1) : null, q = i + 2 < n ? P(i + 2) : null, u2 = u * u, u3 = u2 * u, w0 = 2 * u3 - 3 * u2 + 1, w1 = u3 - 2 * u2 + u, w2 = 3 * u2 - 2 * u3, w3 = u3 - u2, ka = p ? h / (K[i + 1].t - K[i - 1].t) : 0, kb = q ? h / (K[i + 2].t - K[i].t) : 0;
    for (let k = 0; k < ALL; k++) o[k] = w0 * a[k] + w2 * b[k] + (p ? w1 * (b[k] - p[k]) * ka : 0) + (q ? w3 * (q[k] - a[k]) * kb : 0);
  }
  private joint(b: number) { const p = PARENT[b]; return this.j[b].copy(this.off[b]).applyQuaternion(this.q[p]).add(this.j[p]); }

  update(dt: number, m: Motion) {
    dt = Math.min(dt, 0.05); const g = this.grow, q = this.q, j = this.j, N = this.num, time = performance.now() * 0.001, sd = this.seed * 7.31;
    if (this.first || this.lastPos.distanceTo(m.pos) > 3) { if (!this.first) for (const s of [...this.sleeves, this.hair, this.gown]) s.fresh = true; this.lastYaw = m.yaw; this.was.copy(m.vel); this.lastPos.copy(m.pos); this.steps.reset(); this.first = false; }
    // ——— đọc dáng: mỗi phần đuổi theo với độ nhanh riêng, lưng trước, bàn tay sau cùng
    this.kt += dt * this.rate; const clip = this.keys.length > 1, end = this.keys[this.keys.length - 1].t; this.sample(this.kt); const G = this.goal, k = this.k, tn = this.turned; this.turned = false; for (let i = 0; i < NUM; i++) N[i].to(G[i], tn, i < 3 ? k : i < 5 ? k * 0.9 : i < 8 ? k * 1.1 : i < 11 ? Math.min(k, 13) : i < 13 ? k * 1.3 : k, dt); const X = (i: number) => N[i].x;
    const dirs = this.aim.map((a, i) => a.to(C.set(G[NUM + i * 3], G[NUM + i * 3 + 1], G[NUM + i * 3 + 2]).normalize(), tn, k * (i > 4 ? 0.86 : i === 4 ? 0.9 : i % 2 ? 0.94 : 1.04), dt)); if (clip && this.kt > end + 0.02 && this.keys[this.keys.length - 1].p !== this.stand) this.rest_(); else if (clip && this.kt > end + 0.25) { this.keys = [{ t: 0, p: this.stand }]; this.k = this.quick; }
    // ——— quán tính
    const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), root = m.tilt ? U.copy(m.tilt) : U.setFromAxisAngle(UP, m.yaw), Qr = this.root.copy(root), turn = wrap(m.yaw - this.lastYaw) / Math.max(dt, 1e-3); this.lastYaw = m.yaw; this.spin += (clamp(turn, -9, 9) - this.spin) * damp(7, dt);
    A.subVectors(m.vel, this.was).divideScalar(Math.max(dt, 1e-3) * g).clampLength(0, 30); this.was.copy(m.vel); B.set(A.x * cy - A.z * sy, A.y, A.x * sy + A.z * cy); this.acc.lerp(B, damp(8, dt)); const J = this.jolt; for (let l = dt; l > 1e-5; l -= 0.012) { const h = Math.min(0.012, l); J[1].addScaledVector(J[0], -170 * h).multiplyScalar(1 - 11 * h); J[0].addScaledVector(J[1], h); }
    // ——— bước chân
    const sp = Math.hypot(m.vel.x, m.vel.z) / g, go = clamp(sp / 0.9, 0, 1), st = POSES[(clip && this.kt > 0.02 ? this.keys[this.keys.length - 1] : this.keys[0]).p].st, H = this.home, nar = 1 - 0.45 * go * (m.dash ? 0 : 1); for (let i = 0; i < 6; i++) H[i] = i % 3 === 0 ? st[i] * nar : i % 3 === 1 ? st[i] * (m.dash ? 1 : 1 - go) : st[i] * (1 - 0.55 * go); const ride = m.seat && m.sit > 0.5;
    if (!m.tilt) { if (this.airMix > 0.98 && m.air < 0.5) for (let i = 0; i < 2; i++) { const a = this.airAt[i]; this.steps.touch(i, m.pos.x + a.x * g, m.pos.y + (a.y - this.rest.sole) * g, m.pos.z + a.z * g); } this.steps.update(dt, { pos: m.pos, yaw: m.yaw, vel: m.vel, g, home: H, floor: m.floor, dash: m.dash, land: m.air < 0.5 && !ride ? m.land : undefined }); }
    const S = this.steps, F = S.feet, stride = clamp(S.stride, -0.8, 0.8); this.lag += (stride - this.lag) * damp(13, dt); this.airMix += clamp((m.air > 0.5 ? 1 : 0) - this.airMix, -dt * 7, dt * 9); const air = sstep(0, 1, this.airMix), sit = m.seat ? m.sit : 0, bear = m.bear * (1 - go) * (1 - air) * (1 - sit);
    // ——— hông: đứng giữa hai chân, dồn sang chân đang gánh, cao thấp theo độ duỗi của chân
    const breath = Math.sin(time * 1.55 + sd) * 0.5 + 0.5 * Math.sin(time * 1.55 + sd - 0.6), sway = S.sway * Math.min(1, sp / 0.8), hipYaw = X(HY) + X(TW) * 0.34 - stride * 0.30 * (1 - air) + clamp(this.spin * 0.02, -0.12, 0.12), want = A.set(0, 0, 0); this.hipYaw = hipYaw;
    q[HIP].copy(Qr).multiply(Q.setFromEuler(E.set(X(LN) * 0.30 + Math.max(0, X(LN) - 0.22) * 0.75 + clamp(this.acc.z * 0.006, -0.10, 0.14), hipYaw, X(HS) + sway * 0.045 + bear * 0.065 - X(SD) * 0.3, 'YXZ')));
    const hj = B.subVectors(this.r0[THIGH], this.r0[HIP]).y; if (!m.tilt && sit < 1) {
      const fx = F.map(f => (f.at.x * cy - f.at.z * sy) / g), fz = F.map(f => (f.at.x * sy + f.at.z * cy) / g), w0 = (0.42 + 0.58 * F[0].load) * (1.02 - clamp(X(KN), 0, 1)), w1 = (0.42 + 0.58 * F[1].load) * (1.02 - clamp(X(KN + 1), 0, 1)), mid = (fx[0] * w0 + fx[1] * w1) / (w0 + w1); want.set(mid * (0.45 + 0.45 * go) + bear * 0.042, 0, ((fz[0] + fz[1]) / 2) * 0.42 + X(SH)); let top = 0; for (let i = 0; i < 2; i++) { const f = F[i], lx = this.off[THIGH + i].x, r = (this.legL[i][0] + this.legL[i][1]) * 0.988, dx = fx[i] - want.x - lx, dz = fz[i] - want.z, reach = Math.sqrt(Math.max(0.03, r * r - dx * dx - dz * dz)) + f.at.y / g - hj - this.r0[HIP].y; top = Math.min(top, mix(top, reach, (f.s >= 0 ? sstep(0.55, 1, f.s) : 1) * (1 - clamp(X(KN + i), 0, 1)))); }
      want.y = top - X(SINK) - 0.004 * breath; want.multiplyScalar(1 - air); want.applyAxisAngle(UP, m.yaw);
    } if (sit > 0 && m.seat) { const h = m.seat.hip; want.lerp(D.set(h[0], h[1], h[2]).applyQuaternion(Qr).sub(this.r0[HIP]), sit); }
    const lead = this.hipV; for (let c = Math.ceil(dt / 0.011), h = dt / c; c > 0; c--) { lead.addScaledVector(C.subVectors(want, this.hipO), 360 * h).multiplyScalar(1 - 31 * h); this.hipO.addScaledVector(lead, h); }
    j[HIP].copy(this.r0[HIP]).add(this.hipO);
    // ——— lưng, vai xoay ngược hông; ngực nở theo nhịp thở
    const tw = X(TW) + stride * 0.17 * X(LOOSE) * (1 - air) + clamp(this.spin * 0.055, -0.3, 0.3) + J[0].y - hipYaw, ln = X(LN) * 0.70 - Math.max(0, X(LN) - 0.22) * 0.45 + clamp(this.acc.z * 0.009, -0.16, 0.2) + J[0].x + (breath - 0.5) * 0.010 + go * 0.03, sd2 = -(X(SD) * 0.8 + bear * 0.075 + sway * 0.045 + clamp(this.acc.x * 0.006, -0.12, 0.12)) + J[0].z;
    this.joint(BELLY); q[BELLY].copy(q[HIP]).multiply(Q.setFromEuler(E.set(ln * 0.45, tw * 0.42, sd2 * 0.5, 'YXZ'))); this.joint(CHEST); q[CHEST].copy(q[BELLY]).multiply(Q.setFromEuler(E.set(ln * 0.55 - breath * 0.012, tw * 0.58, sd2 * 0.5, 'YXZ'))); this.joint(NECK);
    // ——— đầu: nhìn theo đích, cổ xoay một nửa; giữ ngang dù thân nghiêng
    const base = X(TW) * 0.45; let lx = base, ly = 0; if (m.look) { C.copy(m.look).sub(m.pos).divideScalar(g).sub(D.copy(j[NECK]).addScaledVector(UP, 0.12)); lx = wrap(Math.atan2(C.x, C.z) - m.yaw); ly = -Math.atan2(C.y, Math.max(0.3, Math.hypot(C.x, C.z))); if (Math.abs(lx) > 2.2) lx = base; lx = clamp(lx, base * 0.6 - 1.15, base * 0.6 + 1.15); ly = clamp(ly, -0.62, 0.55); } const kn = m.keen, hx = this.lookX.to(lx, Math.abs(lx - this.lookX.x + this.lookX.off) > 0.05, kn, dt), hy = this.lookY.to(ly, Math.abs(ly - this.lookY.x + this.lookY.off) > 0.04, kn, dt), up = m.tilt ? 1 : 0;
    { const T = Q.setFromEuler(E.set(hy * 0.92 + X(HP) + J[0].x * 0.5, hx + X(HX) + J[0].y * 0.4, X(HR) - bear * 0.02 + J[0].z * 0.4, 'YXZ')); if (up) T.premultiply(this.level.setFromAxisAngle(UP, m.yaw)); else T.premultiply(Qr); q[NECK].copy(q[CHEST]).slerp(T, 0.46); this.joint(HEAD); q[HEAD].copy(T); }
    // ——— tay
    const loose = X(LOOSE) * (1 - air) * (1 - sit), inv = this.inv.copy(q[CHEST]).invert(); for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, u = dirs[i * 2], f = dirs[i * 2 + 1], sw = this.lag * s * loose; A.copy(u); B.copy(f); if (loose > 0.01) { const am = mix(0.46, 0.84, sstep(1.4, 3.4, sp)); A.applyAxisAngle(C.set(1, 0, 0), sw * am); B.applyAxisAngle(C, sw * am * 1.12 - Math.max(0, -sw) * mix(0.14, 0.30, sstep(1.4, 3.4, sp))); } A.y += (breath - 0.5) * 0.010; A.normalize(); B.normalize();
      // vai nhấc theo bắp tay
      const cl = CLAV + i, ua = UPPER + i, fo = FORE + i, ha = HAND + i, el = sstep(-0.35, 0.95, A.y) * 0.42, fw = A.z * 0.16; this.joint(cl); q[cl].copy(q[CHEST]).multiply(Q.setFromEuler(E.set(0, -fw * s, el * s, 'YXZ'))); this.joint(ua);
      if (i && this.armed) this.free.copy(A).multiplyScalar(this.off[fo].length()).addScaledVector(B, this.off[ha].length() + 0.075).applyQuaternion(q[CHEST]).add(j[ua]);
      const gr = this.grab[i], two = i === 0 && this.armed ? X(TWO) : 0; if (gr.k > 0.01 || two > 0.02) { if (two > 0.02 && gr.k < 0.01) C.copy(this.fist[1]).addScaledVector(this.blade, this.gap); else C.copy(gr.p); this.reach(i, C, Math.max(gr.k, two), inv); }
      const R0 = this.armR[i * 2], R1 = this.armR[i * 2 + 1], su = this.qa.setFromUnitVectors(R0, A), sf = this.qb.setFromUnitVectors(C.copy(R1).applyQuaternion(su), B).multiply(su); q[ua].copy(q[CHEST]).multiply(su); q[fo].copy(q[CHEST]).multiply(sf); this.joint(fo);
      // bàn tay: theo vũ khí, theo dáng, hay buông xuôi
      const h = q[ha].copy(q[fo]), key = X(LK + i), kq = this.qa; if (key > 0.02) { palm(C.copy(dirs[5 + i * 2]).applyQuaternion(q[CHEST]), D.copy(dirs[6 + i * 2]).applyQuaternion(q[CHEST]), kq).multiply(this.handR[i]); h.slerp(kq, Math.min(1, key)); }
      if (this.armed && (i === 1 || two > 0.05)) { const w = this.blade; if (i) w.copy(dirs[4]).applyQuaternion(q[CHEST]).normalize(); const F0 = C.copy(B).applyQuaternion(q[CHEST]), c = F0.dot(w); D.copy(F0).addScaledVector(w, -c); if (D.lengthSq() < 0.02) D.copy(UP).addScaledVector(w, -w.y); D.normalize().addScaledVector(w, clamp(c, -0.5, 0.6)).normalize(); const n = A.crossVectors(w, D).normalize(); if (!i) n.negate(); palm(D, n, kq).multiply(this.handR[i]); h.slerp(kq, i ? 1 : Math.min(1, two)); if (i) this.flatN.copy(n); }
      { const a = R1, d = Q.copy(q[fo]).invert().multiply(h), t = 2 * Math.atan2(d.x * a.x + d.y * a.y + d.z * a.z, d.w), tr = wrap(t); if (Math.abs(tr) > 0.02) q[fo].multiply(Q.setFromAxisAngle(a, clamp(tr, -2.4, 2.4) * 0.5)); } this.joint(ha);
      // ngón tay
      const curl = clamp(X(LC + i), 0, 1.05), ax = this.curlA[i]; this.joint(FINGER + i); q[FINGER + i].copy(h).multiply(Q.setFromAxisAngle(ax, curl * 1.30 - 0.06)); this.joint(TIP + i); q[TIP + i].copy(q[FINGER + i]).multiply(Q.setFromAxisAngle(ax, curl * 1.75)); this.joint(THUMB + i); q[THUMB + i].copy(h).multiply(Q.setFromAxisAngle(ax, curl * 0.75));
      this.fist[i].copy(j[ha]).lerp(j[FINGER + i], 0.80).addScaledVector(C.set(...this.rest.hand[i][1]).applyQuaternion(h), 0.028);
    }
    // ——— chân: biết hông và mắt cá thì tìm ra gối
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, th = THIGH + i, f = F[i], H0 = this.joint(th), an = A, pole = B; let fy = f.yaw, fp = f.pitch; if (!m.tilt) an.copy(f.at).divideScalar(g); pole.set(Math.sin(f.yaw) * 0.6, 0, Math.cos(f.yaw) * 0.6).add(C.set(s * 0.10, 0.10, 1).applyQuaternion(q[HIP]));
      const up1 = Math.max(air, clamp(X(KN + i), 0, 1)); if (up1 > 0.001) { const a = X(AIR + i * 2) + Math.sin(time * 1.3 + i * 2.4 + sd) * 0.05, b = X(AIR + i * 2 + 1) + Math.sin(time * 1.1 + i * 1.7 + sd) * 0.06, [l1, l2] = this.legL[i]; C.set(s * 0.05, -Math.cos(a), Math.sin(a)).normalize().multiplyScalar(l1); D.set(s * 0.02, -Math.cos(a - b), Math.sin(a - b)).normalize().multiplyScalar(l2); C.add(D).applyQuaternion(q[HIP]).add(H0); this.airAt[i].copy(C); an.lerp(C, up1); fp = mix(fp, 0.75 + b * 0.3, up1); fy = m.yaw + wrap(fy - m.yaw) * (1 - up1); }
      if (sit > 0 && m.seat) { const e = m.seat; an.lerp(C.set(...e.a[i]).applyQuaternion(Qr), sit); pole.lerp(C.set(...e.k[i]).applyQuaternion(Qr), sit); fp = mix(fp, e.f[i][1], sit); fy = m.yaw + mix(wrap(fy - m.yaw), e.f[i][0], sit); }
      const d = C.subVectors(an, H0), [l1, l2] = this.legL[i], r = clamp(d.length(), Math.abs(l1 - l2) + 0.05, l1 + l2 - 0.0015); d.normalize(); pole.addScaledVector(d, -pole.dot(d)); if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1); pole.normalize(); const a = (r * r + l1 * l1 - l2 * l2) / (2 * r), hh = Math.sqrt(Math.max(0, l1 * l1 - a * a)); j[SHIN + i].copy(H0).addScaledVector(d, a).addScaledVector(pole, hh); j[FOOT + i].copy(H0).addScaledVector(d, r);
      limb(D.subVectors(j[SHIN + i], H0), pole, q[th]).multiply(this.legQ[i * 2]); limb(D.subVectors(j[FOOT + i], j[SHIN + i]), pole, q[SHIN + i]).multiply(this.legQ[i * 2 + 1]); if (m.tilt && sit > 0) q[FOOT + i].copy(Qr).multiply(Q.setFromEuler(E.set(fp, wrap(fy - m.yaw), 0, 'YXZ'))); else q[FOOT + i].setFromEuler(E.set(fp, fy, 0, 'YXZ'));
    }
    for (let b = 0; b < RIGID; b++) this.put(b); this.cloth(dt, m, time); this.lastPos.copy(m.pos);
  }
  private root = new Q4(); private level = new Q4(); private inv = new Q4(); private qa = new Q4(); private qb = new Q4();
  /** Với tay tới điểm `t`: ghi hướng bắp tay vào A, cẳng tay vào B (theo lồng ngực). */
  private reach(i: number, t: THREE.Vector3, k: number, inv: THREE.Quaternion) {
    const S = this.j[UPPER + i], l1 = this.off[FORE + i].length(), l2 = this.off[HAND + i].length() + 0.055, d = D.subVectors(t, S).applyQuaternion(inv), far = d.length(), r = clamp(far, 0.10, l1 + l2 - 0.003), ok = k * (1 - sstep((l1 + l2) * 1.05, (l1 + l2) * 1.35, far)); d.normalize(); const p = this.pole.set(i ? -0.55 : 0.55, -0.80, -0.28); p.addScaledVector(d, -p.dot(d)).normalize(); const a = (r * r + l1 * l1 - l2 * l2) / (2 * r), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), e = this.elb.copy(d).multiplyScalar(a).addScaledVector(p, h); A.lerp(p.copy(e).normalize(), ok).normalize(); B.lerp(d.multiplyScalar(r).sub(e).normalize(), ok).normalize();
  }
  private pole = new V(); private elb = new V();
  /** Ma trận của khúc xương cứng `b`. */
  private put(b: number) {
    const { x, y, z, w } = this.q[b], p = this.j[b], o = this.r0[b], g = this.grow, R = this.row, i = b * 12, xx = x * x * 2, yy = y * y * 2, zz = z * z * 2, xy = x * y * 2, xz = x * z * 2, yz = y * z * 2, wx = w * x * 2, wy = w * y * 2, wz = w * z * 2, a = 1 - yy - zz, b1 = xy - wz, c = xz + wy, d = xy + wz, e = 1 - xx - zz, f = yz - wx, h = xz - wy, k = yz + wx, l = 1 - xx - yy;
    R[i] = a * g; R[i + 1] = b1 * g; R[i + 2] = c * g; R[i + 3] = (p.x - a * o.x - b1 * o.y - c * o.z) * g; R[i + 4] = d * g; R[i + 5] = e * g; R[i + 6] = f * g; R[i + 7] = (p.y - d * o.x - e * o.y - f * o.z) * g; R[i + 8] = h * g; R[i + 9] = k * g; R[i + 10] = l * g; R[i + 11] = (p.z - h * o.x - k * o.y - l * o.z) * g;
  }
  /** Chỗ mới của điểm (x, y, z) ở dáng gốc nếu gắn cứng vào khúc `b`. */
  private stuck(b: number, x: number, y: number, z: number, out: THREE.Vector3) { const o = this.r0[b]; return out.set(x - o.x, y - o.y, z - o.z).applyQuaternion(this.q[b]).add(this.j[b]); }
  private pillsG: Pill[] = [[0, 0, 0, 0, 0, 0, 0.092], [0, 0, 0, 0, 0, 0, 0.092], [0, 0, 0, 0, 0, 0, 0.070], [0, 0, 0, 0, 0, 0, 0.070]]; private pillsB: Pill[] = [[0, 0, 0, 0, 0, 0, 0.125], [0, 0, 0, 0, 0, 0, 0.115]];
  // ——— vải: tay áo, tóc, váy
  private cloth(dt: number, m: Motion, time: number) {
    const g = this.grow, q = this.q, j = this.j, rest = this.rest, T = rest.tie; const gy = this.level.setFromAxisAngle(UP, m.tilt ? Math.atan2(C.set(1, 0, 0).applyQuaternion(q[HIP]).z * -1, C.x) : m.yaw + this.hipYaw * 0.8), rel = C.copy(m.wind).sub(m.vel).divideScalar(g), slant = this.slant.copy(rel).multiplyScalar(0.085).clampLength(0, 1.5);
    // chỗ buộc
    for (let i = 0; i < 2; i++) { const t = this.tieS[i], n = this.goalS[i]; for (let e = 0; e < 2; e++) { const u = A.copy(this.armR[i * 2 + e]).applyQuaternion(this.q[(e ? FORE : UPPER) + i]), nn = this.norS[i * 2 + e]; B.set(0, 0, 1).applyQuaternion(q[CHEST]).multiplyScalar(0.02); nn.applyAxisAngle(UP, clamp(this.spin * dt, -1, 1)).multiplyScalar(0.13).add(B).add(D.set(u.z, 0, -u.x).multiplyScalar(-1)); /* tích có hướng của cánh tay với phương thẳng đứng */ nn.y = 0; if (nn.lengthSq() < 1e-6) nn.set(0, 0, 1); nn.normalize(); const x = D.set(nn.z, 0, -nn.x); for (let c = e ? 1 : 0; c < (e ? 4 : 1); c++) { this.refS[i][c * 3] = x.x; this.refS[i][c * 3 + 1] = 0; this.refS[i][c * 3 + 2] = x.z; } }
      // tay buông thì các cột vải chụm vào một đường thẳng đứng: xoè chúng ra theo hướng của tay áo, cột khuỷu lùi về sau
      let back = 0; for (let c = 3; c >= 0; c--) { const o = (i * 4 + c) * 3; this.stuck(c ? FORE + i : UPPER + i, T[o], T[o + 1], T[o + 2], A); t[c * 3] = A.x; t[c * 3 + 1] = A.y; t[c * 3 + 2] = A.z; const X = this.refS[i], rx = X[c * 3], rz = X[c * 3 + 2]; if (c < 3) back += Math.max(0, this.gapS[i][c] * 0.62 - ((t[c * 3 + 3] - A.x) * rx + (t[c * 3 + 5] - A.z) * rz)); for (let r = 0; r < SLV.r; r++) { const d = this.depth[i][c * SLV.r + r], w = (c * SLV.r + r) * 3, k = back * (0.55 + 0.45 * (r + 1) / SLV.r); B.set(slant.x, -1, slant.z).normalize().multiplyScalar(d); n[w] = A.x + B.x - rx * k; n[w + 1] = A.y + B.y; n[w + 2] = A.z + B.z - rz * k; } } }
    { this.stuck(HEAD, T[24], T[25], T[26], A); this.tieH[0] = A.x; this.tieH[1] = A.y; this.tieH[2] = A.z; const sx = D.set(1, 0, 0).applyQuaternion(q[CHEST]); this.refH[0] = sx.x; this.refH[1] = sx.y; this.refH[2] = sx.z; const s = this.soft0; for (let r = 0; r < TRESS; r++) { const o = s.h + r * 3; B.set(rest.soft[o] - T[24], rest.soft[o + 1] - T[25], rest.soft[o + 2] - T[26]); const l = B.length(); B.applyQuaternion(this.level); B.x += slant.x * l * 0.8; B.z += slant.z * l * 0.8; B.setLength(l).add(A); this.goalH[r * 3] = B.x; this.goalH[r * 3 + 1] = B.y; this.goalH[r * 3 + 2] = B.z; } }
    { const s = this.soft0, h0 = this.r0[HIP], p = j[HIP]; for (let c = 0; c < GOWN.c; c++) { const o = 27 + c * 3; A.set(this.face0[c * 2], 0, this.face0[c * 2 + 1]).applyQuaternion(gy); this.faceG[c * 2] = A.x; this.faceG[c * 2 + 1] = A.z; this.stuck(HIP, T[o], T[o + 1], T[o + 2], A); this.tieG[c * 3] = A.x; this.tieG[c * 3 + 1] = A.y; this.tieG[c * 3 + 2] = A.z; for (let r = 0; r < GOWN.r; r++) { const w = (c * GOWN.r + r) * 3, a = s.g + w, u = (r + 1) / GOWN.r; B.set(rest.soft[a] - h0.x, rest.soft[a + 1] - h0.y, rest.soft[a + 2] - h0.z).applyQuaternion(gy).add(p); B.x += slant.x * u * 0.34; B.z += slant.z * u * 0.34; B.y += slant.lengthSq() * u * 0.10; this.goalG[w] = B.x; this.goalG[w + 1] = B.y; this.goalG[w + 2] = B.z; } } }
    const list: [Sheet, Float64Array, Float64Array][] = [[this.sleeves[0], this.tieS[0], this.goalS[0]], [this.sleeves[1], this.tieS[1], this.goalS[1]], [this.hair, this.tieH, this.goalH], [this.gown, this.tieG, this.goalG]], P = this.pillsG, Z = this.pillsB; for (let i = 0; i < 2; i++) { const a = j[THIGH + i], b = j[SHIN + i], c = j[FOOT + i], t = P[i], s = P[i + 2]; t[0] = a.x; t[1] = a.y; t[2] = a.z; t[3] = b.x; t[4] = b.y; t[5] = b.z; s[0] = b.x; s[1] = b.y; s[2] = b.z; s[3] = c.x; s[4] = c.y; s[5] = c.z; }
    { const a = j[HIP], b = j[CHEST], c = j[NECK]; Z[0][0] = a.x; Z[0][1] = a.y; Z[0][2] = a.z; Z[0][3] = b.x; Z[0][4] = b.y; Z[0][5] = b.z; Z[1][0] = b.x; Z[1][1] = b.y; Z[1][2] = b.z; Z[1][3] = c.x; Z[1][4] = c.y - 0.08; Z[1][5] = c.z; }
    { const s = this.spine, c = j[CHEST], b = A.set(0, 0, -1).applyQuaternion(q[CHEST]); s[0] = c.x; s[1] = c.y; s[2] = c.z; s[3] = b.x; s[4] = b.y; s[5] = b.z; s[6] = 0.075; }
    const mx = (m.pos.x - this.lastPos.x) / g, my = (m.pos.y - this.lastPos.y) / g, mz = (m.pos.z - this.lastPos.z) / g, floor = m.tilt || m.air > 0.5 ? -9 : (m.floor(m.pos.x, m.pos.z, m.pos.y) - m.pos.y) / g + 0.012, bx = m.vel.x / g, by = m.vel.y / g, bz = m.vel.z / g, hp = j[HIP], Y = this.girthY, W = this.girthR, turnG = Math.atan2(this.faceG[0], this.faceG[1]) - Math.atan2(this.face0[0], this.face0[1]);
    // váy đang phồng ra tới đâu theo từng hướng: tay áo và tóc chỉ được nằm ngoài
    { const gp = this.gown.fresh ? this.goalG : this.gown.p; for (let c = 0; c < GOWN.c; c++) for (let r = 0; r <= GOWN.r; r++) { const o = r ? (c * GOWN.r + r - 1) * 3 : c * 3, a = r ? gp : this.tieG, n = c * (GOWN.r + 1) + r; Y[n] = a[o + 1]; W[n] = Math.hypot(a[o] - hp.x, a[o + 2] - hp.z); } }
    const side = (c: number, y: number) => { const o = c * (GOWN.r + 1); if (y > Y[o] + 0.03) return 0; if (y >= Y[o]) return W[o]; for (let r = 0; r < GOWN.r; r++) if (y >= Y[o + r + 1]) return mix(W[o + r + 1], W[o + r], (y - Y[o + r + 1]) / Math.max(1e-3, Y[o + r] - Y[o + r + 1])); return 0; };
    const bell = (x: number, y: number, z: number) => { let u = ((Math.atan2(x, z) - turnG) / (Math.PI * 2)) * GOWN.c; u -= Math.floor(u / GOWN.c) * GOWN.c; const c = Math.min(GOWN.c - 1, Math.floor(u)), f = u - c; return mix(side(c, y), side((c + 1) % GOWN.c, y), f); };
    for (let i = 0; i < 4; i++) { const [s, tie, goal] = list[i]; if (rest.slim && i < 2) continue; if (m.cloth < 0.5) { s.lay(goal); s.vel.fill(0); s.fresh = true; continue; } if (s.fresh) s.lay(goal); s.drift(mx, my, mz); const n = Math.min(4, Math.max(1, Math.round(dt / 0.0105))), h = dt / n; for (let c = 0; c < n; c++) s.step(h, tie, goal, bx, by * (i === 2 ? 0.22 : 0.42) /* rơi xuống thì vải, tóc bay lên vừa phải, đừng lật ngược */, bz, m.wind.x / g, m.wind.y / g, m.wind.z / g, i === 3 ? P : Z, floor, time + this.seed * 3 + i, i < 3 ? bell : null, hp.x, hp.z, i === 3 ? this.faceG : null, i === 2 ? this.spine : null); }
    this.sleeves[0].write(this.row, SLEEVE, this.tieS[0], this.refS[0], g); this.sleeves[1].write(this.row, SLEEVE + SLV.c * SLV.r, this.tieS[1], this.refS[1], g); this.hair.write(this.row, HAIR, this.tieH, this.refH, g); this.gown.write(this.row, SKIRT, this.tieG, null, g);
  }
  /** Mặt phẳng sau lưng. */ private spine = new Float64Array(7); private girthY = new Float64Array(GOWN.c * (GOWN.r + 1)); private girthR = new Float64Array(GOWN.c * (GOWN.r + 1)); private slant = new V(); private soft0 = { h: SLV.c * SLV.r * 6, g: SLV.c * SLV.r * 6 + TRESS * 3 };
}
void THUMB; void FOOT;
