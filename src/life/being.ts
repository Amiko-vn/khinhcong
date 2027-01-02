import * as THREE from 'three';
import { clamp, damp, sstep } from '../core/noise';
import { Flyer } from '../sect/flight';
import { Body, still, type Motion, type Seat } from './body';
import { actor, type Actor, type Look } from './cast';
import type { Key, PoseName } from './poses';
import { manner, type Manner } from './manner';
import { Ride } from './ride';
import type { Floor } from './steps';
import { HEAD } from './frame';

const V = THREE.Vector3, A = new V(), B = new V(), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), toward = (a: number, b: number, d: number) => a + clamp(b - a, -d, d);
export const pick = <T>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)], some = (a: number, b: number) => a + Math.random() * (b - a);
/** Một việc đang làm: mỗi khung hình chạy tiếp một nhịp, nhận về số giây vừa trôi. Bị gọi đi giữa chừng thì phần `finally` cất đồ, thu dáng. */
export type Act = Generator<undefined, void, number>;
/** Bụi, ánh sáng, tiếng gió quanh người: trò chơi đưa vào. */
export interface Air { dust(p: THREE.Vector3, k: number): void; glow(p: THREE.Vector3, size: number): void; whoosh(p: THREE.Vector3, k: number): void }
/** Đồ đang cầm trên tay. */
export type Thing = 'kiem' | 'choi' | 'gio' | 'sach' | 'sao';
/** Đứng trên đất, trên kiếm, đang nhảy (việc đang làm tự lái), đang đấu (trận đấu lái), đang ngồi. */
export type Where = 'dat' | 'kiem' | 'nhay' | 'dau' | 'ngoi';

/** Mặt đất dưới chân: hỏi thế giới một lần cho mỗi ô rồi nhớ lấy, để mỗi bước chân khỏi phải bắn tia. */
export class Turf {
  private m = new Map<number, number>(); static readonly CELL = 0.2;
  /** `drop`: từ điểm (x, y, z) thả xuống thì chạm đất ở độ cao nào. */
  constructor(private drop: (x: number, y: number, z: number) => number | null) {}
  private node(i: number, j: number, y: number) { const k = ((i + 1e6) * 2097152 + j + 1e6) * 64 + ((Math.round(y / 3) + 1024) & 63); let h = this.m.get(k); if (h === undefined) { if (this.m.size > 60000) this.m.clear(); this.m.set(k, h = this.drop(i * Turf.CELL, y + 1.1, j * Turf.CELL) ?? NaN); } return h; }
  readonly at: Floor = (x, z, y) => {
    const u = x / Turf.CELL, v = z / Turf.CELL, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = this.node(i, j, y), q = this.node(i + 1, j, y), r = this.node(i, j + 1, y), s = this.node(i + 1, j + 1, y), lo = Math.min(p, q, r, s), hi = Math.max(p, q, r, s);
    if (hi - lo < 0.3) return (p * (1 - a) + q * a) * (1 - b) + (r * (1 - a) + s * a) * b; const n = b < 0.5 ? (a < 0.5 ? p : q) : a < 0.5 ? r : s; return Number.isNaN(n) ? y : n; // bậc thềm, mép sân: lấy đúng ô đang giẫm
  };
}
/** Quỳ ngồi trên gót, tà váy phủ quanh. */
export const KNEEL: Seat = { a: [[0.10, 0.055, -0.20], [-0.10, 0.055, -0.20]], k: [[0.12, -0.10, 1], [-0.12, -0.10, 1]], f: [[0.10, 1.25], [-0.10, 1.25]], hip: [0, 0.27, -0.13] };
/** Đang trò chuyện với nhau: tới lượt ai nói, còn mấy giây. */
export interface Chat { who: number; t: number }

/** Một người biết tự đi đứng: bước tới chỗ hẹn, xoay người, dồn chân, đảo mắt, nhảy lên kiếm rồi nhảy xuống. Việc gì đang làm thì viết thành một `Act`. */
export class Being {
  /** Đi đứng kiểu gì. */ readonly manner: Manner; readonly m: Motion = still(); readonly b: Body; readonly a: Actor; readonly ride: Ride; on: Where = 'dat';
  /** Đang đi tới đâu, nhanh cỡ nào (m/s); đứng lại thì quay mặt về hướng nào. */ to: THREE.Vector3 | null = null; pace = 1.05; face: number | null = null;
  /** Đang nhìn ai; không có thì mắt tự đi đây đó. */ eye: THREE.Vector3 | null = null; /** Liếc nhìn người ở gần, khi không bận nhìn ai. */ peek: THREE.Vector3 | null = null; /** Đã sống được mấy giây. */ age = 0; private slide = 0; /** Các dáng đứng chơi, lâu lâu đổi một dáng. */ idle: PoseName[] = ['dung', 'khep', 'nang']; /** Đang có dáng riêng thì đừng tự đổi dáng đứng. */ set = false;
  thing: Thing | null = null; /** Đồ trên tay hiện ra mấy phần; kiếm dưới chân hiện ra mấy phần. */ held = 0; blade = 0; /** Còn vẽ vệt kiếm thêm mấy giây. */ trail = 0; /** Nhấc chổi khỏi mặt đất mấy mét. */ lift = 0; /** Lực người bên cạnh nhường nhau (m/s). */ readonly shove = new V();
  private script: Act | null = null; private go = 0; /** Đang nhanh lên hay chậm lại bao nhiêu (m/s²): người có sức nặng nên đà cũng phải tăng dần. */ private rush = 0; private spin = 0; /** Mắt đưa trước về phía sắp quay sang. */ private lead = 0; private shiftT = -1; private gx = 0; private gy = 0; private gt = 0; private look = new V(); private bearT = 2; private bearTo = 0; private idleT = 6; private sitK = 1; private want: Thing | null = null; private late = 0;
  constructor(kind: number, look: Look, readonly seed: number, readonly air: Air, readonly turf: Turf, readonly grow = 1, readonly f = new Flyer()) { this.b = new Body(look.rest, seed, grow); this.manner = this.b.manner = manner(look.head, seed); this.b.mien.cheer = this.manner.cheer; this.ride = new Ride(seed, look.rest.sole); this.a = actor(kind, this.b, this.m, seed); this.m.floor = turf.at; this.m.look = this.look; this.gt = seed % 2; this.bearT = 1 + (seed * 17) % 5; this.idleT = 4 + (seed * 31) % 9; }
  /** Đặt xuống đất ngay tại chỗ. */
  put(p: THREE.Vector3, yaw: number) { this.begin(null); this.on = 'dat'; const m = this.m; m.pos.copy(p); m.pos.y = this.turf.at(p.x, p.z, p.y); m.yaw = yaw; m.vel.set(0, 0, 0); m.tilt = null; m.seat = null; m.sit = m.air = 0; m.dash = false; this.to = null; this.face = yaw; this.go = this.spin = this.rush = 0; this.blade = 0; this.b.reset(); this.mirror(); }
  /** Đặt lên kiếm ngay tại chỗ, đang bay sẵn. */
  aloft() { this.on = 'kiem'; this.blade = 1; this.sitK = 1; this.to = null; this.ride.mount(this.b, 30); }
  /** Trận đấu xong: lại tự đi đứng, cất kiếm. */
  free() { const m = this.m; this.on = 'dat'; m.air = 0; m.tilt = m.seat = null; m.sit = 0; m.dash = false; this.to = null; this.face = m.yaw; this.go = this.spin = this.rush = 0; this.set = false; this.take(null); this.b.hold('dung', 5); this.b.rest_(5); this.mirror(); }
  begin(s: Act | null) { this.script?.return(); this.script = s; } get doing() { return !!this.script; }
  /** Lấy ra hay cất đi đồ trên tay: món cũ tan ánh sáng rồi món mới mới hiện. */
  take(t: Thing | null) { this.want = t; }
  /** Nhích tới trước với tốc độ `v` trong khung hình này: dấn bước theo nhát kiếm, theo thế quyền. */
  glide(v: number, _dt: number) { this.slide = v; }
  /** Thế giới quấn vòng: dời cả người đi `d` mà áo tóc, bước chân không xáo động. */
  carry(d: THREE.Vector3) { this.m.pos.add(d); this.b.carry(d); }
  /** Đưa lòng bàn tay (0 trái, 1 phải) tới điểm `p` của thế giới; thôi gọi thì tay tự buông về dáng. */
  reach(i: 0 | 1, p: THREE.Vector3, k = 1) { const g = this.b.grab[i]; g.p.copy(p).sub(this.m.pos).divideScalar(this.grow); g.k = k; this.near[i] = true; } private near = [false, false];
  /** Đỉnh đầu cao hơn gót chân bao nhiêu mét, để treo tên. */
  get crown() { return (this.b.j[HEAD].y + 0.36) * this.grow; }
  /** Kiếm bay và tay cầm cùng một chỗ với người: ai hỏi người này ở đâu thì hỏi `f`. */
  private mirror() { const f = this.f, m = this.m; f.p.copy(m.pos); f.v.copy(m.vel); f.yaw = m.yaw; f.pitch = f.roll = f.push = 0; f.q.setFromAxisAngle(UP, m.yaw); }

  update(dt: number) {
    this.age += dt; this.near[0] = this.near[1] = false; const run = this.script; if (run?.next(dt).done && this.script === run) this.script = null; const m = this.m; if (this.on !== 'dau') for (const i of [0, 1]) if (!this.near[i]) this.b.grab[i].k = Math.max(0, this.b.grab[i].k - dt * 2.8);
    // đồ trên tay
    if (this.want !== this.thing && this.held <= 0) { this.thing = this.want; this.late = 0.26; if (this.thing) this.air.glow(A.copy(this.b.fist[1]).multiplyScalar(this.grow).add(m.pos), 0.5); } this.late -= dt; this.held = toward(this.held, this.thing && this.want === this.thing ? (this.late > 0 ? 0 : 1) : 0, dt * 4.5); /* tay đưa vào thế rồi đồ mới hiện */ this.b.armed = this.thing === 'kiem' || this.thing === 'choi' || this.thing === 'sao'; this.b.gap = this.thing === 'choi' ? 0.36 : -0.12; this.trail = Math.max(0, this.trail - dt); this.lift += ((this.thing === 'choi' && this.go > 0.25 && !this.b.busy ? 0.07 : 0) - this.lift) * damp(5, dt);
    if (this.on === 'dat') { this.walk(dt); this.gaze(dt); this.fidget(dt); } else if (this.on === 'ngoi') { m.vel.set(0, 0, 0); this.gaze(dt); m.sit = toward(m.sit, 1, dt * 1.6); } else if (this.on === 'kiem') { this.ride.drive(dt, this.f, this.b, m, this.eye ?? this.peek); return; } else if (this.on === 'nhay') this.gaze(dt);
    if (this.blade <= 0) this.mirror();
  }

  /** Bước đi có đà: xoay người lại rồi mới nhanh dần, sắp tới nơi thì chậm lại. */
  private walk(dt: number) {
    const m = this.m, p = m.pos; let want = 0, head = this.face ?? m.yaw; if (this.to) { const x = this.to.x - p.x, z = this.to.z - p.z, l = Math.hypot(x, z); if (l < 0.09) { this.to = null; if (this.face === null) this.face = m.yaw; } else { head = Math.atan2(x, z); const off = Math.abs(wrap(head - m.yaw)); want = Math.min(this.pace * (this.pace < 1.8 ? this.manner.pace : 1), Math.sqrt(3.0 * l) * 0.9) * clamp(1.32 - off * 1.05, 0, 1); if (l < 0.5 && off > 0.9) want = 0; } }
    const e = wrap(head - m.yaw), top = this.go > 0.4 ? 1.9 : 2.7, v = clamp(e * 3.4, -top, top); this.spin += (v - this.spin) * damp(5.6, dt); m.yaw = wrap(m.yaw + this.spin * dt); this.lead += (clamp(e, -0.95, 0.95) - this.lead) * damp(9, dt);
    const fast = this.pace > 1.8; this.rush = toward(this.rush, clamp((want - this.go) * 7, fast ? -6 : -2.6, fast ? 4.5 : 1.7), dt * (fast ? 60 : 14)); this.go = Math.max(0, this.go + this.rush * dt); if (want === 0 && this.go < 0.02) this.go = this.rush = 0;
    const go = this.go + this.slide; this.slide = 0; m.vel.set(Math.sin(m.yaw) * go + this.shove.x, 0, Math.cos(m.yaw) * go + this.shove.z); p.addScaledVector(m.vel, dt); const y = this.turf.at(p.x, p.z, p.y); p.y += (y - p.y) * damp(11, dt); m.air = 0; if (this.go > 0.3) m.dash = false;
  }
  /** Mắt nhìn một chỗ một lúc rồi mới liếc sang chỗ khác, đổi chỗ nhìn thì hay chớp mắt. */
  private gaze(dt: number) {
    const m = this.m, g = this.grow, e = this.eye ?? this.peek; m.look = this.look; /* lúc bay, lúc đấu thì chỗ nhìn do người khác giữ */ this.gt -= dt; if (e) { if (this.gt < 0) { this.gt = some(0.8, 2.6); this.gx = some(-0.05, 0.05); this.gy = some(-0.05, 0.03); } this.look.copy(e); this.look.x += this.gx * 1.4; this.look.y += this.gy * 1.4; m.keen = this.eye ? 5.5 : 4; return; }
    if (this.gt < 0) { const was = this.gx, far = Math.random(); this.gt = some(1.2, 5.2) / Math.sqrt(this.manner.curious); if (this.go > 0.3) { this.gx = far < 0.76 - 0.10 * this.manner.curious ? some(-0.12, 0.12) : some(-0.75, 0.75); this.gy = some(-0.16, 0.05); } else { this.gx = far < 0.35 ? some(-0.18, 0.18) : some(-0.95, 0.95); this.gy = Math.random() < 0.16 ? some(0.16, 0.42) : some(-0.20, 0.08); } if (Math.abs(this.gx - was) > 0.35) this.a.wink = 1; }
    const y = m.yaw + this.gx * (1 - Math.min(0.8, Math.abs(this.lead))) + (this.on === 'dat' ? this.lead * 0.95 : 0); /* sắp quay đi đâu thì mắt nhìn sang trước, đầu theo mắt rồi người mới xoay */ this.look.set(Math.sin(y) * 6, 1.5 * g + this.gy * 6, Math.cos(y) * 6).add(m.pos); m.keen = 3.4 + 2.6 * Math.min(1, Math.abs(this.lead) * 1.6);
  }
  /** Dáng tay lúc đang đi, nếu ai hẹn trước. */ private stride: PoseName | null = null;
  /** Đứng lâu thì dồn sức nặng sang chân kia, lâu lâu đổi dáng tay. */
  private fidget(dt: number) {
    const m = this.m, still_ = this.go < 0.1; if ((this.bearT -= dt) < 0) { this.bearT = some(3, 7.5); this.bearTo = Math.random() < 0.12 ? 0 : (this.bearTo > 0 ? -1 : 1) * some(0.6, 1); if (still_ && !this.set && Math.random() < 0.55) this.shiftT = some(0.7, 1.2); }
    if (this.shiftT > 0 && (this.shiftT -= dt) <= 0 && still_ && this.on === 'dat') { const i = m.bear > 0 ? 1 : 0, s = i ? -1 : 1, d = this.b.stray; /* chân đang rảnh thì nhấc lên đặt lại chỗ khác một chút */ d[i * 3] = some(-0.020, 0.035) * s; d[i * 3 + 1] = some(-0.045, 0.06); d[i * 3 + 2] = some(-0.12, 0.22) * s; this.b.steps.nudge(i); } m.bear += ((still_ ? this.bearTo : 0) - m.bear) * damp(1.5, dt);
    if (!this.set && !this.b.busy) { if (this.go > 0.25) { this.b.hold(this.stride ?? 'dung', 3.4); this.b.rest_(3.4); this.idleT = some(2, 6); } else if ((this.idleT -= dt) < 0) { this.idleT = some(7, 19); this.b.hold(pick(this.idle), 3.2); } } // đang đi thì tay buông đánh theo nhịp chân, đứng lại rồi mới đổi dáng chơi
  }

  // ——— các nhịp để ghép thành việc
  *wait(t: number): Act { while (t > 0) t -= yield; }
  /** Đi bộ tới `p`; `pose`: dáng tay lúc đi. */
  *walkTo(p: THREE.Vector3, pace = 1.05, pose?: PoseName, face: number | null = null): Act { this.to = p.clone(); this.pace = pace; this.face = face; this.stride = pose ?? null; if (pose) this.b.hold(pose, 4); let t = 0; try { while (this.to && t < 45) t += yield; } finally { this.to = null; this.stride = null; if (this.face === null) this.face = this.m.yaw; } }
  *turn(yaw: number, near = 0.12): Act { this.face = yaw; let t = 0; while (Math.abs(wrap(yaw - this.m.yaw)) > near && t < 4) t += yield; }
  /** Làm một chuỗi dáng rồi về dáng nền. */
  *act(keys: Key[], quick = 6, rate = 1): Act { this.b.play(keys, rate, quick); let t = 0; const T = keys[keys.length - 1].t / rate + 0.2; while (t < T) t += yield; }
  /** Giữ một dáng trong `t` giây. */
  *pose(n: PoseName, t: number, quick = 5): Act { this.b.pose(n, quick); try { yield* this.wait(t); } finally { this.b.rest_(quick); } }
  /** Chắp tay cúi chào ai đó. */
  *salute(quick = 6): Act { this.b.mien.show('vui', 2.2, 5); const armed = this.thing === 'kiem', a: PoseName = armed ? 'kchao' : 'bao', b: PoseName = armed ? 'kchao' : 'cui'; yield* this.act([{ t: 0, p: a }, { t: 0.42, p: a }, { t: 0.82, p: b }, { t: 1.12, p: b }, { t: 1.62, p: a }], quick); }

  /** Bật người lên, bay một vòng cung rồi đáp xuống `to`. */
  *leap(to: THREE.Vector3, high = 0.9, T = 0, up: PoseName = 'vut', down: PoseName = 'roi'): Act {
    const m = this.m, b = this.b; if (!T) T = 2 * Math.sqrt((2 * high) / 11) + 0.04; this.to = null; b.pose('nhun', 13); yield* this.wait(0.17); this.air.dust(m.pos, 0.5); this.air.whoosh(m.pos, 0.3); this.on = 'nhay'; m.air = 1; m.dash = false; b.pose(up, 9); const a = m.pos.clone(), y0 = m.yaw, y1 = this.face; let t = 0, fell = false; try {
      while (t < T) { const dt = yield; t = Math.min(T, t + dt); const u = t / T; A.lerpVectors(a, to, u); A.y += 4 * high * u * (1 - u); B.subVectors(A, m.pos).divideScalar(Math.max(dt, 1e-3)); m.vel.lerp(B, 0.6); m.pos.copy(A); if (y1 !== null) m.yaw = wrap(y0 + wrap(y1 - y0) * sstep(0.05, 0.9, u)); if (!fell && u > 0.46) { fell = true; b.pose(down, 7); } }
    } finally { this.land(to, (4 * high) / T); }
  }
  /** Chân vừa chạm đất: chùng gối, còn đà thì bước thêm. */
  private land(at: THREE.Vector3, v: number) { const m = this.m; m.pos.copy(at); m.pos.y = this.turf.at(at.x, at.z, at.y); m.air = 0; m.tilt = null; m.seat = null; m.sit = 0; this.go = clamp(m.vel.x * Math.sin(m.yaw) + m.vel.z * Math.cos(m.yaw), 0, 2.2) * 0.5; this.spin = 0; m.vel.y = 0; this.on = 'dat'; this.face = m.yaw; this.b.play([{ t: 0, p: 'dap' }, { t: 0.15, p: 'dap' }], 1, 13); this.b.dip(clamp(v * 0.22, 0.5, 1.5)); this.air.dust(m.pos, clamp(v * 0.12, 0.25, 0.9)); }

  /** Gọi kiếm ra, nhảy lên. Xong thì người ở trên kiếm, ai lái `f` thì lái. */
  *mount(): Act {
    const m = this.m, b = this.b, f = this.f, d = 0.34; this.to = null; this.take(null); b.pose('ky1' as PoseName, 5); yield* this.wait(0.16); const s = this.ride.side * 0.52; f.put(A.set(m.pos.x + Math.cos(m.yaw) * s, m.pos.y + d, m.pos.z - Math.sin(m.yaw) * s), m.yaw); /* kiếm hiện ra bên cạnh, phía mà ngực sẽ quay về */ this.blade = 1e-3; this.air.glow(f.p, 1.2); this.air.whoosh(m.pos, 0.35); const hover = f.p.clone(); let t = 0; const float = (dt: number) => f.chase(dt, hover, A.set(0, 0, 0), 5, 60, m.yaw);
    this.on = 'nhay'; m.air = 0; m.vel.set(0, 0, 0); while (t < 0.28) { const dt = yield; t += dt; this.blade = sstep(0, 0.28, t); float(dt); if (t > 0.10) b.pose('nhun', 12); } this.blade = 1; const a = m.pos.clone(), T = 0.42, high = 0.30; m.air = 1; b.pose('vut', 10); this.air.dust(a, 0.3); t = 0; m.tilt = null; this.sitK = 0;
    while (t < T) { const dt = yield; t = Math.min(T, t + dt); const u = t / T; float(dt); A.lerpVectors(a, f.p, u); A.y += 4 * high * u * (1 - u); B.subVectors(A, m.pos).divideScalar(Math.max(dt, 1e-3)); const p = A.clone(); if (u > 0.55) { this.ride.drive(dt, f, b, m, this.eye); m.sit = this.sitK = sstep(0.55, 1, u); m.air = u < 0.9 ? 1 : 0; } m.pos.copy(p); m.vel.copy(B); }
    this.on = 'kiem'; this.sitK = 1; f.v.y -= 1.1; b.dip(0.9); this.ride.mount(b, 7);
  }
  /** Nhảy từ kiếm xuống `to` (trên mặt đất); kiếm thu lại. `keep`: kiếm bay vào tay. */
  *dismount(to: THREE.Vector3, keep = false): Act {
    const m = this.m, b = this.b, f = this.f, T = 0.50, high = 0.34, hover = f.p.clone(); let t = 0; const float = (dt: number) => f.chase(dt, hover, A.set(0, 0, 0), 4, 40, f.yaw); b.pose('nhun', 11); f.v.y -= 0.5; while (t < 0.14) { const dt = yield; t += dt; float(dt); this.ride.drive(dt, f, b, m, this.eye); }
    const a = m.pos.clone(), y0 = m.yaw, y1 = this.face ?? y0; this.on = 'nhay'; b.pose('vut', 9); f.v.y -= 0.8; this.air.whoosh(m.pos, 0.3); t = 0; let fell = false; try {
      while (t < T) { const dt = yield; t = Math.min(T, t + dt); const u = t / T; float(dt); A.lerpVectors(a, to, u); A.y += 4 * high * u * (1 - u); const p = A.clone(); B.subVectors(p, m.pos).divideScalar(Math.max(dt, 1e-3)); if (t < 0.13) { this.ride.drive(dt, f, b, m, this.eye); m.sit = 1 - sstep(0, 0.13, t); } else { m.tilt = null; m.seat = null; m.sit = 0; } m.air = 1; m.pos.copy(p); m.vel.copy(B); m.yaw = wrap(y0 + wrap(y1 - y0) * sstep(0.1, 1, u)); if (!fell && u > 0.40) { fell = true; b.pose('roi', 8); } this.blade = 1 - sstep(0.45, 0.95, u); if (u > 0.5 && u - dt / T <= 0.5) this.air.glow(A.copy(f.p), 0.8); }
    } finally { this.blade = 0; this.land(to, 3.2); if (keep) this.take('kiem'); }
  }
  /** Ngồi xuống, đứng lên. */
  *kneel(): Act { const m = this.m; this.to = null; m.seat = KNEEL; m.sit = 0; this.on = 'ngoi'; while (m.sit < 1) yield; }
  *rise(): Act { const m = this.m; if (!m.seat) return; this.on = 'nhay'; while (m.sit > 0) m.sit = Math.max(0, m.sit - (yield) * 1.5); m.seat = null; this.on = 'dat'; this.face = m.yaw; }

  /** Nói chuyện với người `p`: tới lượt mình thì đưa tay giảng giải, tới lượt người kia thì đứng nghe, gật đầu, cười. */
  *chat(p: Being, c: Chat, me: number, t: number): Act {
    const mine: PoseName[] = this.thing === 'choi' ? ['choi1', 'choi2', 'choi3'] : ['moi', 'giang', 'mo', 'giang', 'tim'], listen: PoseName[] = this.thing === 'choi' ? ['choi'] : this.idle, say = new Speech(); let next = 0; this.eye = new V(); this.set = true; try {
      while (t > 0) { const dt = yield; t -= dt; if (me === 0 && (c.t -= dt) < 0) { c.who ^= 1; c.t = some(2.4, 5.5); } this.eye.copy(p.m.pos); this.eye.y += 1.5 * p.grow; this.face = Math.atan2(p.m.pos.x - this.m.pos.x, p.m.pos.z - this.m.pos.z); next -= dt; if (c.who === me) { next = Math.min(next, 0.3); say.step(this, dt, mine, listen[0], this.eye); } else if (next < 0 || (next > 9)) { say.hush(); next = some(2.6, 5); const r = Math.random(); this.b.mien.show(r < 0.45 ? 'vui' : r < 0.6 ? 'ngac' : 'cham', some(1.2, 2.6), 6); this.b.pose(Math.random() < 0.16 ? 'nghi' : Math.random() < 0.14 && this.thing === null ? 'che' : pick(listen), 3.4); } else if (Math.sin(t * 2.1 + this.seed) > 0.8) this.eye.y -= 0.16 * Math.max(0, Math.sin(t * 9)); }
    } finally { this.eye = null; this.set = false; this.b.rest_(4); }
  }
}
const UP = new V(0, 1, 0);
/** Người đang nói: câu nào tay cũng đưa lên, nhấn một cái rồi buông về, không câu nào giống câu liền trước; mắt lâu lâu rời người nghe một thoáng mà tìm lời. */
export class Speech {
  private next = 0.15; private last: PoseName | null = null; private rested = true; private t = Math.random() * 9; private away = some(1.6, 3.4); private side = 0;
  hush() { this.next = 0.15; this.last = null; this.rested = true; }
  step(b: Being, dt: number, say: PoseName[], base: PoseName, eye: THREE.Vector3) {
    this.t += dt; b.b.mien.talk = 0.25; eye.y += Math.sin(this.t * 5.1) * 0.035 - Math.max(0, Math.sin(this.t * 2.3)) * 0.05;
    if ((this.away -= dt) < 0) { const k = Math.sin(Math.PI * Math.min(1, -this.away / 0.9)); if (!this.side) this.side = Math.random() < 0.5 ? -1 : 1; A.set(eye.z - b.m.pos.z, 0, b.m.pos.x - eye.x).multiplyScalar(this.side * 0.34 * k); eye.add(A); eye.y -= 0.14 * k; if (this.away < -0.9) { this.away = some(2.2, 5); this.side = 0; } }
    if ((this.next -= dt) > 0) return; if (!say.length) { this.next = 1; return; }
    if (!this.rested && Math.random() < 0.45) { this.rested = true; this.next = some(0.5, 1.2); b.b.pose(base, 3.6); return; }
    let n = pick(say); for (let i = 0; i < 4 && n === this.last; i++) n = pick(say); this.last = n; this.rested = false; const d = some(0.55, 1.0); this.next = d + some(0.55, 1.1); b.b.play([{ t: 0, p: n }, { t: d, p: n }, { t: d + 0.5, p: base }], 1, 5);
  }
}
