import * as THREE from 'three';
import { clamp, mix, sstep } from '../core/noise';
import type { Body, Motion } from './body';
import type { Floor } from './steps';
import type { Key, PoseName } from './poses';

const V = THREE.Vector3, A = new V(), B = new V(), C = new V(), UP = new V(0, 1, 0), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), pick = <T>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)];
/** Một nhát kiếm: dáng lấy đà, dáng lúc chạm, dáng trôi theo đà; hai người cách nhau bao xa lúc chạm; chạm ở đâu trên lưỡi (mét từ nắm tay); đỡ bằng dáng nào, né bằng dáng nào. */
interface Cut { w: PoseName; c: PoseName; f: PoseName; d: number; at: number; do: readonly PoseName[]; ne: readonly PoseName[] }
const CUT = {
  xien: { w: 'xi0', c: 'xi1', f: 'xi2', d: 1.42, at: 0.44, do: ['dot'], ne: ['nga', 'net'] },
  nghich: { w: 'ng0', c: 'ng1', f: 'ng2', d: 1.44, at: 0.44, do: ['dop', 'gat'], ne: ['nga', 'nep'] },
  quet: { w: 'qn0', c: 'qn1', f: 'qn2', d: 1.42, at: 0.42, do: ['dot'], ne: ['hup', 'nga'] },
  lieu: { w: 'li0', c: 'li1', f: 'li2', d: 1.42, at: 0.42, do: ['dol'], ne: ['nga'] },
  bo: { w: 'bo0', c: 'bo1', f: 'bo2', d: 1.36, at: 0.40, do: ['doc'], ne: ['nep', 'net'] },
  dam: { w: 'da0', c: 'da1', f: 'da1', d: 1.62, at: 0.56, do: ['dot', 'gat'], ne: ['nep', 'net'] },
} satisfies Record<string, Cut>;
export type CutName = keyof typeof CUT;
/** Từ đà tới lúc chạm mất bấy nhiêu giây. */
const HIT = 0.135;
/** Chuỗi chiêu nối nhau thuận tay: nhát trước dừng ở đâu thì nhát sau lấy đà từ đó. */
const CHAIN: readonly CutName[][] = [['xien', 'nghich', 'bo'], ['nghich', 'xien', 'dam'], ['xien', 'nghich', 'quet', 'lieu'], ['lieu', 'bo'], ['dam', 'lieu', 'xien'], ['quet', 'nghich', 'dam'], ['xien', 'nghich', 'xien', 'nghich', 'bo'], ['dam', 'dam', 'xien']];
type Way = 'do' | 'ne' | 'lui';
interface Beat { by: 0 | 1; s: CutName; r: Way; /** Chạm vào lúc nào. */ t: number; stage: number; far: boolean }

/** Người vào đấu. `m` do trận đấu lái, `body` tự cử động theo. */
export interface Duelist { body: Body; m: Motion; /** Thế đứng thủ ưa dùng. */ guard: PoseName[] }
export interface Stage { floor: Floor; /** Hai lưỡi kiếm chạm nhau ở `p`; `k`: mạnh cỡ nào. */ clash(p: THREE.Vector3, d: THREE.Vector3, k: number): void; whoosh(p: THREE.Vector3, k: number): void; /** Vệt kiếm theo lưỡi của người thứ `i` trong `t` giây. */ ribbon(i: 0 | 1, t: number): void; /** Bụi dưới chân lúc bật nhảy, đáp đất, trượt lùi. */ dust(p: THREE.Vector3, k: number): void }
type Phase = 'vao' | 'chao' | 'rinh' | 'danh' | 'tach' | 'ket' | 'xong';

/** Một trận tỉ thí của hai người: chào nhau, rình, ra chiêu từng tràng, đỡ thì lưỡi kiếm chạm nhau thật, né thì người lách thật, lúc lại bay vọt qua đầu nhau, rồi một người dừng mũi kiếm trước cổ người kia và chào kết thúc. */
export class Bout {
  phase: Phase = 'vao'; t = 0; /** Người thắng. */ won: 0 | 1 = 0; private c = new V(); private yaw = 0; private d = 2.6; private dV = 0; private cV = new V(); private yV = 0; private wantD = 2.6; private push = new V(); private turn = 0; private beats: Beat[] = []; private clock = 0; private left = 0; private lead: 0 | 1 = Math.random() < 0.5 ? 0 : 1; private hop: [Hop, Hop] = [new Hop(), new Hop()]; private touch = [0, 0]; private meet = new V(); private gait = 1; private keep: PoseName[] = ['kthe', 'kthe']; private over: { t: number; T: number; by: 0 | 1; a: THREE.Vector3; b: THREE.Vector3; /** Lúc bật lên quay mặt về đâu, xoay về phía nào. */ yaw: number; side: number } | null = null; private vel = [new V(), new V()]; /** Nhử: ai dấn lên giả, đã được mấy giây. */ private bait: { by: 0 | 1; t: number } | null = null; private calm = 0.6; /** Khoảng cách đổi là do ai bước: -1 người 0, 1 người 1, 0 cả hai. */ private mover = 0; private mover_ = 0;
  /** `at`, `yaw`: giữa sân và hướng từ người 0 tới người 1; `room`: được đi xa giữa sân mấy mét; `rounds`: mấy tràng thì phân thắng bại. */
  constructor(readonly p: [Duelist, Duelist], private at: THREE.Vector3, yaw: number, private room: number, private rounds: number, private s: Stage) { const a = p[0].m.pos, b = p[1].m.pos, far = Math.hypot(b.x - a.x, b.z - a.z); this.yaw = yaw; this.c.copy(at); this.d = this.wantD = 2.8; if (far > 1 && far < 9) { /* đang đứng sẵn đối mặt nhau thì vào trận từ đúng chỗ ấy */ this.reframe(); this.wantD = 3; } p.forEach((q, i) => { q.m.tilt = null; q.m.seat = null; q.m.keen = 9; this.put(i as 0 | 1, 1 / 60, true); }); }
  private dir(i: 0 | 1, out: THREE.Vector3) { const k = i ? 1 : -1; return out.set(Math.sin(this.yaw) * k, 0, Math.cos(this.yaw) * k); }
  /** Chỗ đứng của người `i` theo khung của trận. */
  private put(i: 0 | 1, dt: number, snap = false) {
    const q = this.p[i], m = q.m, h = this.hop[i], e = this.over, k = i ? 0.5 : -0.5; let x = this.c.x + Math.sin(this.yaw) * k * this.d, z = this.c.z + Math.cos(this.yaw) * k * this.d; if (e && e.by === i) { const u = sstep(-0.12, 1.06, e.t / e.T); x = mix(e.a.x, e.b.x, u); z = mix(e.a.z, e.b.z, u); }
    const f = this.s.floor(x, z, m.pos.y); if (Math.abs(f - h.base) > 3) h.base = f; h.base += (f - h.base) * Math.min(1, dt * 14); const y = h.base + h.y;
    A.set(x, y, z); if (snap) { h.base = f; A.y = f; m.vel.set(0, 0, 0); } else { B.subVectors(A, m.pos).divideScalar(Math.max(dt, 1e-3)); this.vel[i].lerp(B, Math.min(1, dt * 26)); m.vel.copy(this.vel[i]).clampLength(0, 14); if (h.y <= 0 && h.v <= 0) m.vel.y = 0; } m.pos.copy(A); m.air = h.y > 0.03 ? 1 : 0; m.floor = this.s.floor; m.dash = this.phase === 'danh' || this.phase === 'tach';
    const o = this.p[1 - i].m.pos, face = Math.atan2(o.x - A.x, o.z - A.z); if (snap) m.yaw = face; else if (e && e.by === i) m.yaw = wrap(e.yaw + Math.PI * e.side * sstep(0.34, 0.96, e.t / e.T)); /* vừa lộn vừa xoay nửa vòng, chạm đất là đã quay mặt lại */ else m.yaw = wrap(m.yaw + wrap(face - m.yaw) * Math.min(1, dt * (this.over ? 9 : 13)));
    m.look = this.eye[i].copy(o).add(C.set(0, 1.42 * q.body.grow, 0));
  }
  private eye = [new V(), new V()];
  private next(p: Phase) { this.phase = p; this.t = 0; }
  private guard(i: 0 | 1, quick = 7) { const g = pick(this.p[i].guard); this.keep[i] = g; this.p[i].body.hold(g, quick); this.p[i].body.pose(g, quick); }
  /** Soạn một tràng: ai công, mấy nhát, nhát cuối đỡ, né hay bị ép lùi; có khi người thủ cướp thế đánh trả. */
  private compose() {
    const by = this.lead, one = pick(CHAIN), tempo = mix(0.60, 0.47, Math.random()), list: Beat[] = []; let t = 0.42; one.forEach((s, n) => { const last = n === one.length - 1; list.push({ by, s, r: last ? pick(['ne', 'lui', 'do'] as const) : Math.random() < 0.13 ? 'ne' : 'do', t, stage: 0, far: false }); t += tempo * (0.92 + Math.random() * 0.16); });
    if (Math.random() < 0.55) { const o = (1 - by) as 0 | 1, two = pick(CHAIN).slice(0, 2 + Math.floor(Math.random() * 2)); list[list.length - 1].r = 'ne'; t += 0.10; for (const s of two) { list.push({ by: o, s, r: 'do', t, stage: 0, far: false }); t += tempo; } list[list.length - 1].r = pick(['lui', 'do', 'ne'] as const); this.lead = o; } else this.lead = (1 - by) as 0 | 1;
    this.beats = list; this.clock = 0; this.turn = (Math.random() - 0.5) * 1.5; /* vừa đánh vừa xoay quanh nhau */ this.next('danh'); }
  /** Nhử: dấn nửa bước, giơ kiếm như sắp đâm rồi rút về; người kia giật mình lùi, giơ kiếm che. */
  private lure(dt: number) {
    if (!this.bait) { if ((this.calm -= dt) < 0 && this.left - this.t > 0.35) { this.calm = 1.1 + Math.random() * 2.2; this.bait = { by: Math.random() < 0.5 ? 0 : 1, t: 0 }; const a = this.p[this.bait.by].body; a.hold('da0', 12); a.pose('da0', 13); } return; }
    const e = this.bait, was = e.t, o = this.p[1 - e.by].body; e.t += dt; if (e.t < 0.20) this.wantD -= 0.62; else if (e.t < 0.46) { this.wantD += 0.25; if (was < 0.20) { this.dir((1 - e.by) as 0 | 1, A); this.push.addScaledVector(A, 0.7); } }
    if (was < 0.10 && e.t >= 0.10) { const p = pick(['chan', 'dot', 'net'] as const); o.hold(p, 11); o.pose(p, 13); this.s.whoosh(this.p[e.by].m.pos, 0.2); } if (was < 0.30 && e.t >= 0.30) this.guard(e.by, 9); if (was < 0.44 && e.t >= 0.44) this.guard((1 - e.by) as 0 | 1, 8); if (e.t > 0.62) this.bait = null;
  }
  private swing(b: Beat) { const c = CUT[b.s], body = this.p[b.by].body, through = b.r !== 'do'; const k: Key[] = through ? [{ t: 0, p: c.w }, { t: HIT, p: c.c }, { t: HIT + 0.12, p: c.f }] : [{ t: 0, p: c.w }, { t: HIT, p: c.c }]; body.hold(through ? c.f : c.c, 20); body.play(k, 1, 23); this.s.whoosh(this.p[b.by].m.pos, 0.35); this.s.ribbon(b.by, HIT + 0.2); }
  /** Bay vọt qua đầu nhau: một vòng lộn, hai người đổi bên. */
  private leapOver(i: 0 | 1) { const me = this.p[i].m.pos, o = this.p[1 - i], b = o.m.pos.clone().sub(me).setY(0).normalize().multiplyScalar(2.1).add(o.m.pos); this.over = { t: 0, T: 0.94, by: i, a: me.clone(), b, yaw: this.p[i].m.yaw, side: Math.random() < 0.5 ? 1 : -1 }; this.hop[i].go(2.05, 0.94); this.p[i].body.play([{ t: 0, p: 'vut' }, { t: 0.26, p: 'm_lon' }, { t: 0.58, p: 'm_lon' }, { t: 0.80, p: 'roi' }], 1, 13); o.body.hold('hup', 9); o.body.pose('hup', 11); this.s.whoosh(me, 0.7); this.s.dust(me, 0.8); }
  /** Dựng lại khung của trận theo chỗ hai người đang đứng. */
  private reframe() { const a = this.p[0].m.pos, b = this.p[1].m.pos; this.c.addVectors(a, b).multiplyScalar(0.5); this.d = Math.hypot(b.x - a.x, b.z - a.z); this.yaw = Math.atan2(b.x - a.x, b.z - a.z); this.dV = 0; this.cV.set(0, 0, 0); this.push.set(0, 0, 0); this.yV = 0; }

  update(dt: number) {
    dt = Math.min(dt, 0.04); this.t += dt; const P = this.p, H = this.hop; for (const i of [0, 1] as const) { const was = H[i].y; H[i].step(dt); if (was > 0 && H[i].y === 0) { this.s.dust(P[i].m.pos, 0.6); P[i].body.dip(1.1); P[i].body.play([{ t: 0, p: 'dap' }, { t: 0.16, p: 'dap' }], 1, 16); } P[i].body.grab[1].k = 0; }
    if (this.over && (this.over.t += dt) >= this.over.T) { this.over = null; this.reframe(); this.guard(0, 8); this.guard(1, 8); }
    // người đang lộn thì cả thân xoay
    for (const i of [0, 1] as const) { const e = this.over, m = P[i].m; if (e && e.by === i) { const u = sstep(0.16, 0.86, e.t / e.T); m.tilt = this.q[i].setFromEuler(this.e.set(u * Math.PI * 2, m.yaw, 0, 'YXZ')); } else m.tilt = null; }
    switch (this.phase) {
      case 'vao': this.wantD = 3.0; for (const i of [0, 1] as const) { P[i].body.armed = true; P[i].body.mien.base = 'cham'; if (this.t < 0.05) { P[i].body.hold('kdung', 6); P[i].body.pose('kdung', 6); } } if (this.t > 0.9) this.next('chao'); break;
      case 'chao': for (const i of [0, 1] as const) { const l = i * 0.16; if (this.t > l && this.t < l + 0.1) P[i].body.play([{ t: 0, p: 'kchao' }, { t: 1.15, p: 'kchao' }], 1, 6); } if (this.t > 1.75) { this.guard(0, 6); this.guard(1, 6); this.left = 1.3; this.next('rinh'); } break;
      case 'rinh': { // rình: lượn ngang, dấn lên, lùi lại
        this.mover_ = 0; this.wantD = 2.45 + Math.sin(this.t * 1.7 + this.at.x) * 0.22; if (this.t < dt * 1.5) this.turn = (Math.random() < 0.5 ? -1 : 1) * (0.22 + Math.random() * 0.25); this.lure(dt); if (!this.bait && this.t > 0.5 && Math.random() < dt * 0.6) this.guard(Math.random() < 0.5 ? 0 : 1, 7); if (this.t > this.left && !this.bait) { if (this.rounds-- <= 0) { this.won = this.lead; this.next('ket'); } else this.compose(); } break; }
      case 'danh': this.fight(dt); break;
      case 'tach': if (this.t > this.left) { this.guard(0, 8); this.guard(1, 8); this.left = 0.5 + Math.random() * 1.5; this.next('rinh'); } break;
      case 'ket': { const w = this.won, l = (1 - w) as 0 | 1; if (this.t < dt * 1.5) { this.beats = [{ by: w, s: 'nghich', r: 'do', t: 0.36, stage: 0, far: false }]; this.clock = 0; } this.fight(dt); if (this.t > 0.52 && this.left > -1) { this.left = -2; P[w].body.play([{ t: 0, p: 'da0' }, { t: 0.18, p: 'dung_' }], 1, 16); P[w].body.hold('dung_', 14); P[l].body.play([{ t: 0, p: 'chan' }, { t: 0.30, p: 'thua' }], 1, 13); P[l].body.hold('thua', 8); P[w].body.mien.show('nghiem', 1.4, 9); P[l].body.mien.show('ngac', 0.9, 16); this.wantD = 1.52; this.s.whoosh(P[w].m.pos, 0.6); }
        if (this.t > 2.1 && this.left > -3) { this.left = -4; this.wantD = 2.6; for (const q of P) { q.body.hold('kdung', 5); q.body.pose('kdung', 5); q.body.mien.base = 'thuong'; } P[w].body.mien.show('vui', 2.6, 4); P[l].body.mien.show('vui', 2.2, 3); } if (this.t > 3.1 && this.left > -5) { this.left = -6; for (const q of P) q.body.play([{ t: 0, p: 'kchao' }, { t: 1.3, p: 'kchao' }], 1, 6); } if (this.t > 5.4) this.next('xong'); break; }
      case 'xong': break;
    }
    // ——— hai người di chuyển trong khung của trận
    if (this.over) { this.put(0, dt); this.put(1, dt); return; }
    const w2 = this.phase === 'danh' || this.phase === 'ket' ? 120 : 34, c1 = 2 * Math.sqrt(w2); this.dV += ((this.wantD - this.d) * w2 - this.dV * c1) * dt; { const was = this.d; this.d += this.dV * dt; if (this.d < 1.05) { this.d = 1.05; this.dV = Math.max(0, this.dV); } const e = (this.d - was) * 0.5 * this.mover; /* ai ra đòn thì người ấy lao vào, người kia giữ chỗ: dời giữa sân theo nửa quãng vừa đổi */ this.c.x += Math.sin(this.yaw) * e; this.c.z += Math.cos(this.yaw) * e; this.mover += (this.mover_ - this.mover) * Math.min(1, dt * 16); } this.yV += (this.turn - this.yV) * Math.min(1, dt * 3); this.yaw = wrap(this.yaw + this.yV * dt);
    A.subVectors(this.at, this.c).setY(0); const far = A.length(); C.copy(this.push); if (far > this.room * 0.5) C.addScaledVector(A.divideScalar(far), (far - this.room * 0.5) * 1.6); this.cV.lerp(C, Math.min(1, dt * 7)); this.c.addScaledVector(this.cV, dt); this.push.multiplyScalar(Math.exp(-dt * 4.2)); this.put(0, dt); this.put(1, dt);
  }
  private q = [new THREE.Quaternion(), new THREE.Quaternion()]; private e = new THREE.Euler();
  /** Hai lưỡi kiếm vừa khựng vào nhau: nhịp đánh chậm lại chừng này giây. */ private stall = 0;
  private fight(dt: number) {
    this.clock += this.stall > 0 ? dt * 0.3 : dt; this.stall -= dt; const T = this.clock, P = this.p, list = this.beats; this.touch[0] = this.touch[1] = 0;
    for (let n = 0; n < list.length; n++) {
      const b = list[n], c: Cut = CUT[b.s], a = P[b.by], o = P[1 - b.by], u = T - b.t, prev = n ? list[n - 1] : null, start = prev ? prev.t + 0.045 : b.t - 0.42; if (T < start) break;
      if (b.stage === 0) { b.stage = 1; a.body.hold(c.w, 15); a.body.pose(c.w, prev ? 15 : 11); this.wantD = c.d + 0.42; this.mover_ = b.by ? 1 : -1; this.lead = b.by; o.body.dip(0.9 + Math.random() * 0.6); /* thấy địch giơ kiếm thì hạ người chờ */ }
      if (b.stage === 1 && u > -HIT) { b.stage = 2; this.swing(b); this.wantD = b.r === 'do' ? c.d : c.d - 0.06; this.dir((1 - b.by) as 0 | 1, A); this.push.addScaledVector(A, b.r === 'lui' ? 1.6 : 0.35); a.body.mien.show(b.r === 'do' ? 'gang' : 'gian', 0.34, 22); }
      if (b.stage === 2 && u > (b.r === 'do' ? -0.175 : -0.15) + 0.02 && !b.far) { b.far = true; const p = pick(b.r === 'do' || b.r === 'lui' ? c.do : c.ne); o.body.hold(p, 14); o.body.pose(p, b.r === 'do' ? 18 : 17); if (b.r === 'ne' && (b.s === 'quet' || b.s === 'lieu') && Math.random() < 0.3 && !this.over) { this.hop[1 - b.by].go(1.1, 0.62); o.body.pose('vut', 15); } }
      // lưỡi chạm lưỡi: cả hai nắm tay được kéo để hai lưỡi gặp nhau đúng một điểm
      if (b.r !== 'ne' && u > -0.09 && u < 0.13) { const k = u < 0 ? sstep(-0.09, -0.005, u) : 1 - sstep(0.035, 0.13, u), ba = a.body, bo = o.body, so = 0.36; A.copy(ba.free).addScaledVector(ba.blade, c.at).multiplyScalar(ba.grow).add(a.m.pos); B.copy(bo.free).addScaledVector(bo.blade, so).multiplyScalar(bo.grow).add(o.m.pos); if (u < 0.02) this.meet.lerpVectors(A, B, 0.52); C.copy(this.meet).sub(a.m.pos).divideScalar(ba.grow).addScaledVector(ba.blade, -c.at); this.reach(ba, C, k); C.copy(this.meet).sub(o.m.pos).divideScalar(bo.grow).addScaledVector(bo.blade, -so); this.reach(bo, C, k); }
      if (b.stage === 2 && u >= 0) { b.stage = 3; if (b.r !== 'ne') { this.dir((1 - b.by) as 0 | 1, A); this.s.clash(this.meet, A, b.r === 'lui' ? 1 : 0.62); o.body.shake(A, b.r === 'lui' ? 0.5 : 0.20); a.body.shake(A.negate(), 0.13); a.body.bite(b.r === 'lui' ? 0.085 : 0.055); o.body.bite(0.045); this.stall = b.r === 'lui' ? 0.07 : 0.045; if (b.r === 'lui') { this.push.addScaledVector(A.negate(), 1.8); this.s.dust(o.m.pos, 0.7); o.body.hold('chan', 12); o.body.pose('chan', 16); this.wantD = 2.3; this.mover_ = b.by ? -1 : 1; } } else this.wantD = c.d + 0.25; }
      // đỡ xong, né xong thì thu ngay về thế thủ, đừng đứng sững ở dáng đỡ
      if (b.stage === 3 && this.phase === 'danh' && u > (b.r === 'lui' ? 0.30 : b.r === 'ne' ? 0.17 : 0.11)) { b.stage = 4; const nx = list[n + 1]; if (!nx || nx.by === b.by) this.guard((1 - b.by) as 0 | 1, b.r === 'lui' ? 7 : 10); }
    }
    const last = list[list.length - 1]; if (this.phase === 'danh' && T > last.t + 0.34) { // hết tràng: tách ra, có khi vọt qua đầu nhau
      const r = Math.random(); this.wantD = 2.7; this.mover_ = 0; this.left = 0.45; this.next('tach'); if (r < 0.28) { this.leapOver((1 - last.by) as 0 | 1); this.left = 1.25; return; } if (r < 0.55) { this.hop[0].go(0.55, 0.42); this.hop[1].go(0.45, 0.40); this.wantD = 3.6; for (const q of P) q.body.pose('nhun', 14); this.left = 0.75; } this.guard(0, 9); this.guard(1, 9); }
  }
  private reach(b: Body, t: THREE.Vector3, k: number) { const g = b.grab[1]; g.p.copy(t); g.k = Math.max(g.k, k); }
  get done() { return this.phase === 'xong'; }
  static readonly UP = UP;
}
/** Cú bật lên khỏi mặt đất. */
class Hop { y = 0; v = 0; g = 0; base = 0; go(high: number, T: number) { this.g = (8 * high) / (T * T); this.v = (this.g * T) / 2; this.y = 1e-3; } step(dt: number) { if (this.y > 0 || this.v > 0) { this.v -= this.g * dt; this.y += this.v * dt; if (this.y <= 0) { this.y = this.v = 0; } } } }
void clamp;
