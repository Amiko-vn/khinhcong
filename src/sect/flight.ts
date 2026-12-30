import * as THREE from 'three';
import type { World } from '../world/world';
import { clamp, damp, mix, sstep } from '../core/noise';

const V = THREE.Vector3, X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), A = new V(), B = new V(), Q = new THREE.Quaternion(), DOWN = new V(0, -1, 0);
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Trọng số B-spline bậc ba: đường cong trơn tới gia tốc, người bay theo không giật khi qua mốc. */
const spline = (u: number) => { const v = 1 - u; return [(v * v * v) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, (3 * v * v * v - 6 * v * v + 4) / 6, (u * u * u) / 6]; };
const STEP = 4;
/** Đường bay khép kín qua các mốc (x, z). Độ cao tự tính: luôn cách mọi thứ bên dưới (núi, nhà, đảo treo) ít nhất `clear` mét, không thấp hơn `low`, lên xuống thoai thoải. */
export class Course {
  readonly len: number; private P: Float32Array; private n: number;
  constructor(world: World, pts: [number, number, number?][], clear: number, low: number, wide = 15) {
    const N = pts.length, M = 32, raw: number[][] = []; let L = 0; for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const w = spline(k / M), o = [0, 0, 0]; for (let j = 0; j < 4; j++) { const q = pts[(i + j) % N]; o[0] += q[0] * w[j]; o[1] += q[1] * w[j]; o[2] += (q[2] ?? low) * w[j]; } raw.push(o); }
    const at = raw.map((p, i) => { const q = raw[(i + 1) % raw.length], s = L; L += Math.hypot(q[0] - p[0], q[1] - p[1]); return s; }), n = this.n = Math.round(L / STEP), h = L / n, e = new Float32Array(n); this.P = new Float32Array(n * 3);
    for (let i = 0, j = 0; i < n; i++) { while (j < raw.length - 1 && at[j + 1] <= i * h) j++; const a = raw[j], b = raw[(j + 1) % raw.length], k = clamp((i * h - at[j]) / Math.max(1e-6, (at[j + 1] ?? L) - at[j]), 0, 1); this.P[i * 3] = mix(a[0], b[0], k); this.P[i * 3 + 2] = mix(a[1], b[1], k); e[i] = Math.max(low, mix(a[2], b[2], k)); }
    for (let i = 0; i < n; i++) { const a = (i + 1) % n, b = (i + n - 1) % n, tx = this.P[a * 3] - this.P[b * 3], tz = this.P[a * 3 + 2] - this.P[b * 3 + 2], l = Math.hypot(tx, tz) || 1; for (const s of [-wide, -wide / 2, 0, wide / 2, wide]) { const hit = world.raycast(A.set(this.P[i * 3] + (tz / l) * s, 700, this.P[i * 3 + 2] - (tx / l) * s), DOWN, 740); if (hit && hit.point.y > 0) e[i] = Math.max(e[i], hit.point.y + clear); } }
    // nong đỉnh ra hai bên rồi mới san phẳng, để sau khi san vẫn không thấp hơn mức an toàn
    const R = 11, box = 4, far = (f: (k: number) => number, r: number) => { let m = -1e9; for (let k = -r; k <= r; k++) m = Math.max(m, f(k)); return m; }; let y = e.map((_, i) => far(k => e[(i + k + n) % n], R));
    for (let t = 0; t < 2; t++) { for (let i = 0; i < n * 2; i++) y[(i + 1) % n] = Math.max(y[(i + 1) % n], y[i % n] - 0.42 * h); for (let i = n * 2; i > 0; i--) y[(i - 1) % n] = Math.max(y[(i - 1) % n], y[i % n] - 0.42 * h); }
    for (let t = 0; t < 3; t++) y = y.map((_, i) => { let s = 0; for (let k = -box; k <= box; k++) s += y[(i + k + n) % n]; return s / (box * 2 + 1); }); for (let i = 0; i < n; i++) this.P[i * 3 + 1] = y[i]; this.len = L;
  }
  at(s: number, out: THREE.Vector3) { const n = this.n, u = ((s / this.len) % 1 + 1) % 1 * n, i = Math.floor(u), w = spline(u - i); out.set(0, 0, 0); for (let j = 0; j < 4; j++) { const k = ((i + j - 1 + n) % n) * 3; out.x += this.P[k] * w[j]; out.y += this.P[k + 1] * w[j]; out.z += this.P[k + 2] * w[j]; } return out; }
  /** Quãng đường tới chỗ gần (x, z) nhất. */
  near(x: number, z: number) { let b = 0, d = 1e18; for (let i = 0; i < this.n; i++) { const q = (this.P[i * 3] - x) ** 2 + (this.P[i * 3 + 2] - z) ** 2; if (q < d) { d = q; b = i; } } return (b / this.n) * this.len; }
}

const N = 220;
/** Vệt bay của người dẫn đầu: các điểm cách nhau một mét. Người sau đi theo vệt ấy chứ không bám cứng vào lưng người trước, nên cả hàng uốn lượn như đàn nhạn. */
export class Wake {
  private P = new Float32Array(N * 3); private i = 0; private gap = 0; private head = new V(); private left = new V(1, 0, 0);
  /** Bày vệt thẳng tắp phía sau, như thể đã bay tới từ hướng ấy. */
  lay(p: THREE.Vector3, yaw: number) { this.head.copy(p); this.i = 0; this.gap = 0; for (let k = 0; k < N; k++) { const j = ((N - k) % N) * 3; this.P[j] = p.x - Math.sin(yaw) * k; this.P[j + 1] = p.y; this.P[j + 2] = p.z - Math.cos(yaw) * k; } this.left.set(Math.cos(yaw), 0, -Math.sin(yaw)); }
  push(p: THREE.Vector3) {
    this.head.copy(p); const P = this.P; let j = this.i * 3, d = Math.hypot(p.x - P[j], p.y - P[j + 1], p.z - P[j + 2]); if (d > 60) { const a = this.left; this.lay(p, Math.atan2(-a.z, a.x)); return; }
    while (d >= 1) { const k = 1 / d, n = (this.i + 1) % N, m = n * 3; P[m] = P[j] + (p.x - P[j]) * k; P[m + 1] = P[j + 1] + (p.y - P[j + 1]) * k; P[m + 2] = P[j + 2] + (p.z - P[j + 2]) * k; this.i = n; j = m; d -= 1; } this.gap = d;
  }
  /** Dời cả vệt bay đi `d`, khi thế giới quấn vòng. */
  carry(d: THREE.Vector3) { this.head.add(d); for (let i = 0; i < N * 3; i += 3) { this.P[i] += d.x; this.P[i + 1] += d.y; this.P[i + 2] += d.z; } }
  private dot(back: number, out: THREE.Vector3) {
    if (back <= this.gap) { const j = this.i * 3; return out.set(this.P[j], this.P[j + 1], this.P[j + 2]).lerp(this.head, 1 - back / Math.max(1e-6, this.gap)); }
    const u = Math.min(back - this.gap, N - 2), k = Math.floor(u), f = u - k, a = ((this.i - k + N) % N) * 3, b = ((this.i - k - 1 + N) % N) * 3, P = this.P; return out.set(mix(P[a], P[b], f), mix(P[a + 1], P[b + 1], f), mix(P[a + 2], P[b + 2], f));
  }
  /** Chỗ cách người dẫn đầu `back` mét trên vệt bay, lệch `side` mét sang trái và cao hơn `up` mét. Khúc cua gắt thì phía trong thu hẹp lại. */
  slot(back: number, side: number, up: number, out: THREE.Vector3) {
    if (back < 0) { this.dot(0, A); this.dot(6, B); const x = A.x - B.x, z = A.z - B.z, l = Math.hypot(x, z); if (l > 0.8) this.left.set(z / l, 0, -x / l); return out.copy(A).addScaledVector(this.left, side).add(B.set(-this.left.z, 0, this.left.x).multiplyScalar(-back)).setY(A.y + up); }
    this.dot(Math.max(0, back - 5), A); this.dot(back + 5, B); const x = A.x - B.x, z = A.z - B.z, l = Math.hypot(x, z); if (l > 0.8) this.left.set(z / l, 0, -x / l); const lx = this.left.x, lz = this.left.z;
    this.dot(back, out); const mx = (A.x + B.x) / 2 - out.x, mz = (A.z + B.z) / 2 - out.z, bend = (mx * lx + mz * lz) * 2 / 25, k = side * bend; /* độ cong nhân độ lệch: gần 1 là đã tới tâm khúc cua */ return out.addScaledVector(this.left, side / (1 + Math.max(0, k) * 2.2)).setY(out.y + up);
  }
}

/** Một người đang bay: bám theo điểm hẹn như có lò xo, thân nghiêng theo lực rẽ, mũi kiếm ngẩng theo đường lên xuống. */
export class Flyer {
  p = new V(); v = new V(); q = new THREE.Quaternion(); yaw = 0; pitch = 0; roll = 0; /** Lực đẩy tới trước, đã làm êm (m/s²): dương là đang vọt đi. */ push = 0; private side = 0; private spin = 0; /** Góc của nhịp vải phất, chạy nhanh chậm theo gió. */ phase = 0;
  /** Tốc độ gió tạt vào người, 0 tới 1. */ get wind() { return sstep(0, 24, this.v.length()); }
  put(p: THREE.Vector3, yaw: number, speed = 0) { this.p.copy(p); this.yaw = yaw; this.v.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed); this.pitch = this.roll = this.side = this.push = this.spin = 0; this.aim(0); }
  /** `to`, `tv`: điểm hẹn và vận tốc của nó; `w`: độ gắt; `cap`: gia tốc lớn nhất; `face`: hướng mặt khi đứng yên. */
  chase(dt: number, to: THREE.Vector3, tv: THREE.Vector3, w: number, cap: number, face: number | null = null) {
    const a = A.subVectors(to, this.p).multiplyScalar(w * w).add(B.subVectors(tv, this.v).multiplyScalar(2 * w)), l = a.length(); if (l > cap) a.multiplyScalar(cap / l); this.v.addScaledVector(a, dt); this.p.addScaledVector(this.v, dt);
    const h = Math.hypot(this.v.x, this.v.z), go = sstep(1.0, 4.5, h), s = Math.sin(this.yaw), c = Math.cos(this.yaw); let turn = 0; if (go > 0) turn += wrap(Math.atan2(this.v.x, this.v.z) - this.yaw) * go * 6.5; if (face !== null && go < 1) turn += clamp(wrap(face - this.yaw) * 2.4, -1.5, 1.5) * (1 - go);
    this.spin += (turn - this.spin) * damp(9, dt); this.yaw = wrap(this.yaw + this.spin * dt); this.push += (a.x * s + a.z * c - this.push) * damp(4, dt); this.side += (a.x * c - a.z * s - this.side) * damp(5.5, dt);
    const roll = clamp(Math.atan(this.side / 9.8) * 0.95 + this.spin * 0.06 * (1 - go), -0.95, 0.95), pitch = clamp(Math.atan2(this.v.y, Math.max(h, 5)) * 0.9, -0.75, 0.75); this.roll += (roll - this.roll) * damp(5, dt); this.pitch += (pitch - this.pitch) * damp(5, dt); this.phase += dt * (2.6 + this.v.length() * 0.42); this.aim(dt);
  }
  private aim(_: number) { this.q.setFromAxisAngle(Y, this.yaw).multiply(Q.setFromAxisAngle(X, -this.pitch)).multiply(Q.setFromAxisAngle(Z, -this.roll)); }
}

/** Khoảng cách trong hàng nhạn: mỗi hàng lùi lại, lệch ra và cao lên bao nhiêu mét. */
export const WEDGE = { back: 5.4, side: 4.4, up: 0.45 };
/** Khi người chơi dẫn đội: hai cánh dang ra hai bên và hơi vươn tới trước, để người chơi nhìn thấy cả đội bên cạnh mình. */
export const SPREAD = { back: -1.8, side: 3.8, up: 0.35 };
/** Chỗ trong hàng: `k` thứ mấy tính từ người dẫn đầu, `s` bên nào (1 trái, -1 phải), `seed` để mỗi người dập dềnh một kiểu. */
export function berth(w: Wake, s: number, k: number, t: number, seed: number, out: THREE.Vector3, still = 0, W = WEDGE) {
  const q = 1 - still, d = seed * 6.283; return w.slot(k * W.back + (Math.sin(t * 0.23 + d) * 0.6 + Math.sin(t * 0.57 + d * 3) * 0.25) * q, s * k * W.side + (Math.sin(t * 0.31 + d * 2) * 0.42 + Math.sin(t * 0.83 + d * 5) * 0.16) * q, k * W.up + (Math.sin(t * 0.47 + d * 4) * 0.30 + Math.sin(t * 1.13 + d * 7) * 0.09) * q, out);
}

/** Một chỗ trong hàng và người đang giữ nó. `off`: đang rời hàng làm việc khác; `to`, `tv`: điểm hẹn riêng lúc ấy. */
export interface Mate { f: Flyer; s: number; k: number; seed: number; off: number; to: THREE.Vector3; tv: THREE.Vector3; w: number; /** Dang ra tới đâu: 1 là đúng chỗ, 0 là đã vút lên trên vệt bay của người dẫn vì chỗ của mình vướng vách; `room`: chỗ ấy sắp tới có thoáng không; `roof`: phía trên vệt bay thoáng mấy phần. */ open?: number; room?: number; roof?: number }
/** Hỏi thế giới: từ `a` tới `b` đi được mấy phần thì vướng; mặt đất ở (x, z) cao bao nhiêu (đảo treo cao hơn `y` thì không kể). */
export interface Eyes { free: (a: THREE.Vector3, b: THREE.Vector3) => number; floor: (x: number, z: number, y: number) => number }
const P0 = new V(), P1 = new V(), P2 = new V(), P3 = new V(), P4 = new V(), TV = new V();
/** Một đội bay thành hàng nhạn: người dẫn đầu bám đường bay, hoặc nhường cho người chơi đi đầu. */
export class Skein {
  shape = WEDGE; wake = new Wake(); s = 0; v = 0; /** Vận tốc của điểm dẫn, để cả hàng đi trước đón đầu chứ không lẽo đẽo theo. */ go = new V(); private was = new V(); private t = 0; private fresh = true; private look = 0; eyes: Eyes | null = null;
  constructor(readonly course: Course, readonly lead: Mate, readonly mates: Mate[]) {}
  /** Đặt cả đội vào quãng `s` của đường bay, đang bay sẵn với tốc độ `v`. */
  put(s: number, v: number) {
    this.s = s; this.v = v; this.fresh = true; for (let q = N - 2; q >= 0; q--) { this.course.at(s - q, P0); if (q === N - 2) { this.course.at(s - q + 3, P1); this.wake.lay(P0, Math.atan2(P1.x - P0.x, P1.z - P0.z)); } else this.wake.push(P0); }
    this.course.at(s + 3, P1); this.course.at(s, P0); const y = Math.atan2(P1.x - P0.x, P1.z - P0.z); this.lead.f.put(P0, y, v); this.lead.off = 0; for (const m of this.mates) { m.off = 0; berth(this.wake, m.s, m.k, 0, m.seed, P0); m.f.put(P0, y, v); } this.was.copy(this.lead.f.p); this.go.set(Math.sin(y) * v, 0, Math.cos(y) * v);
  }
  /** Dời cả đội đi `d` mà không ai thấy khác. */
  carry(d: THREE.Vector3) { this.wake.carry(d); this.was.add(d); for (const m of [this.lead, ...this.mates]) { m.f.p.add(d); m.to.add(d); } }
  /** Bay theo đường của mình, tốc độ tăng giảm từ từ tới `v`. */
  tour(dt: number, v: number) { this.v += clamp(v - this.v, -3.2 * dt, 3.2 * dt); this.s = (this.s + this.v * dt) % this.course.len; this.course.at(this.s, P0); this.course.at(this.s + 1, P1).sub(P0).multiplyScalar(this.v); const l = this.lead; if (l.off > 0) this.free(l, dt); else l.f.chase(dt, P0, P1, 1.9, 24); this.follow(dt, l.f.p, l.f.v, null); }
  /** Bay theo người dẫn đường `p` (người chơi). `yaw`: hướng mặt khi đứng lại. */
  follow(dt: number, p: THREE.Vector3, v: THREE.Vector3, yaw: number | null, tip = false) {
    this.shape = tip ? SPREAD : WEDGE;
    this.t += dt; if (this.fresh || this.was.distanceTo(p) > 40) { this.was.copy(p); this.fresh = false; } this.wake.push(p); this.was.copy(p); this.go.lerp(v, damp(4, dt)); const sp = this.go.length(), cap = 24 + sp * 0.7, still = 1 - sstep(1, 6, sp);
    const list = tip ? [this.lead, ...this.mates] : this.mates; for (const m of list) {
      if (m.off > 0) { this.free(m, dt); continue; } this.slot(m, P0, still, dt, TV); const own = m.f.v.length(); if (!tip || !this.eyes) { m.open = 1; m.f.chase(dt, P0, TV, 2.3, cap, yaw); continue; }
      // người chơi dẫn đường thì bay đâu cũng được, nên mỗi khung hình nhìn trước một giây cho vài người: chỗ của ai sắp vướng vách thì người ấy vút lên thành bậc thang phía trên vệt người chơi vừa đi, thoáng rồi lại dang ra
      const i = list.indexOf(m), E = this.eyes, back = 1 + i * 1.6; this.wake.slot(back, 0, 3.2 + i * 1.25, P1); this.wake.slot(back, 0, 1, P3);
      if (i % 3 === this.look % 3) { const on = Math.min(1, 75 / Math.max(1, sp)); P4.copy(p).setY(p.y + 1); P2.copy(P0).addScaledVector(this.go, on); let r = Math.min(E.free(P4, P0), E.free(P4, P2)); if (r > 0.97 && (m.open ?? 1) < 0.9) r = Math.min(r, E.free(m.f.p, P2.copy(P0).addScaledVector(this.go, 0.35))); m.room = r > 0.97 ? 1 : 0; m.roof = m.room && (m.open ?? 1) > 0.98 ? 1 : E.free(P3, P1); }
      P1.lerpVectors(P3, P1, m.roof ?? 1); const room = m.room ?? 1, was = m.open ?? 1, o = (m.open = room < was ? Math.max(room, was - dt * 3) : Math.min(room, was + dt * 0.8)), e = o * o * (3 - 2 * o); P0.lerp(P1, 1 - e); if (e < 1) { this.wake.slot(back - 1.5, 0, 0, P2); this.wake.slot(back + 1.5, 0, 0, P3); TV.lerp(P2.sub(P3).multiplyScalar(v.length() / 3), 1 - e); }
      const h = m.f.p.y - E.floor(m.f.p.x, m.f.p.z, m.f.p.y + 4); if (h < -0.6) { m.open = m.room = 0; m.f.chase(dt, P1, v, 7, 1200, yaw); m.f.p.lerp(P1, damp(6, dt)); continue; } // lỡ lút vào đá rồi thì theo vệt bay mà ra ngay, chẳng ai kịp thấy
      const g = E.floor(P0.x, P0.z, m.f.p.y + 4) + 3.2; if (P0.y < g) { if (g - P0.y < 9) P0.y = g; else P0.copy(P1); } P2.subVectors(P0, m.f.p); const far = P2.length(); if (far > 40) P0.copy(m.f.p).addScaledVector(P2, 40 / far); // ở xa thì đuổi theo cho kịp, chứ không bắn vụt tới
      m.f.chase(dt, P0, TV, 2.3 + (1 - e) * 2.4, Math.max(cap, 24 + own * 1.15) * (1 + (1 - e) * 4), yaw); if (e < 1 && far < 9) m.f.p.lerp(P0, (1 - e) * damp(7, dt)); if (h < 7) m.f.v.y = Math.max(m.f.v.y, (2.6 - h) * 4);
    } this.look++;
  }
  /** Chỗ của một người trong hàng lúc này, và vận tốc của chính chỗ ấy (rẽ thì cánh ngoài phải bay nhanh hơn cánh trong). */
  slot(m: { s: number; k: number; seed: number }, out: THREE.Vector3, still: number, dt: number, tv: THREE.Vector3) {
    const sp = this.go.length(); const W = this.shape; berth(this.wake, m.s, m.k, this.t, m.seed, out, still * 0.5, W); if (W.back < 0) tv.copy(this.go); else { this.wake.slot(m.k * W.back - 1.2, m.s * m.k * W.side, m.k * W.up, tv); this.wake.slot(m.k * W.back + 1.2, m.s * m.k * W.side, m.k * W.up, P1); tv.sub(P1).multiplyScalar(sp / 2.4); } const l = tv.length(), top = sp * 1.7 + 0.5; if (l > top) tv.multiplyScalar(top / l); return out;
  }
  private free(m: Mate, dt: number) { m.off -= dt; m.f.chase(dt, m.to, m.tv, m.w, m.w > 4 ? 150 : 60); }
}
