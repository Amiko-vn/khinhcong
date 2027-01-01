import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import type { FaceSpec } from './face';
import { Dragon, type Form, type SerpentArt } from './dragon';
import type { Rite } from './feats';
import { Foe, type Arena, type Lair } from './foe';
import { Cry } from './aura';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3, UP = new V(0, 1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** U Minh Mãng. `cock`: rụt cổ mấy giây trước khi mổ, `dart`: tốc độ mổ; `fang`, `venom`, `pool`, `crush`, `burst`: sát thương mổ, nọc, vũng nọc (mỗi nhịp), siết, trồi lên; `ring`: vòng siết rộng mấy mét. */
export const XA = { hp: 320, see: 48, leash: 170, cock: 0.62, dart: 37, fang: 26, venom: 10, pool: 4, crush: 28, burst: 27, ring: 9.5, rest: 1.7 };
const JADE: Hue = [0.32, 1.75, 0.95], FACE: FaceSpec = {
  eyes: [{ at: [0.51, 0.63, 1.70], out: [0.76, 0.0, 0.65], w: 0.15, h: 0.13, tilt: 0.2 }], nose: [0, 0.56, 2.397], iris: [0.10, 0.85, 0.30], core: [0.75, 1.0, 0.55], lid: [0.02, 0.035, 0.03], glow: [0.25, 1.5, 0.75], pupil: 1, fill: 1.0, lit: [0.5, 2.2],
  jaw: { at: [0.21, 0.77], shut: -0.62, wide: 0.12, rest: 0.05 }, soft: 0.04, fierce: 0.9,
};
const LEN = 27, GIRTH = 0.80;
/** Thân mãng xà: cổ thon, bụng to đều một khúc dài rồi vuốt nhọn. */
export const XA_FORM: Form = { len: LEN, joints: 50, sides: 24, rings: 140, turn: 2 * Math.PI * GIRTH, girth: k => GIRTH * (0.66 + 0.34 * sstep(0.02, 0.24, k)) * (1 - 0.985 * sstep(0.42, 1, k) ** 1.2), face: FACE, tone: 'vec3(0.25, 1.6, 0.85)', drop: 0, crawl: true, mouth: new V(0, 0.1, 1.92) };

/** Cùng dáng ấy mà to gấp `z`: mãng vương. */
const grown = (z: number): Form => ({ ...XA_FORM, len: LEN * z, turn: XA_FORM.turn * z, girth: k => XA_FORM.girth(k) * z, mouth: XA_FORM.mouth.clone().multiplyScalar(z), z });

export class Xa extends Foe {
  readonly body: Dragon; private seen = new V(0, 0, 1); private way = Math.random() < 0.5 ? 1 : -1; private done = 0; private n = 0; private last = ''; private mid = new V(); private hide = 0; private shown = true; private pools: { p: THREE.Vector3; t: number; next: number }[] = []; private lift = 2.6; private drift = Math.random() * 9; private apex = 10; private fall0 = 0; private z: number;
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: SerpentArt) { super(lair, home, a); this.z = lair.big ?? 1; this.body = new Dragon(art, a.world, grown(this.z)); this.max = this.hp = XA.hp; this.nest(); this.go('cuon'); }
  protected readonly poised = 'truon';
  get name() { return (this.lair.big ?? 1) > 1.15 ? 'U Minh Mãng Vương' : 'U Minh Mãng'; }
  get group() { return this.body.group; }
  private get wild() { return this.hp < this.max * 0.5; }
  private ground(x: number, z: number, y = this.pos.y + 6) { const g = this.a.world.floor(x, y, z, 90), w = seaAt(x, z, y) + 0.2; return g > -1e3 ? Math.max(w, g) : Math.max(w, Math.min(0.2, this.home.y)); }
  /** Cuộn tròn ở ổ, đuôi vòng ngoài, đầu ngóc ở giữa. */
  private nest() {
    const C = this.body.chain, h = this.home, y0 = Math.random() * 6.28, S = LEN * this.z / (C.length - 1); let a = y0; for (let i = 0; i < C.length; i++) { const r = (1.7 + i * 0.075) * this.z; if (i) a -= (this.way * S) / r; const x = h.x + Math.sin(a) * r, z = h.z + Math.cos(a) * r; C[i].set(x, this.ground(x, z, h.y + 8) + XA_FORM.girth(i / (C.length - 1)) * this.z + 2.3 * this.z * (1 - sstep(0, 8, i)), z); }
    this.pos.copy(C[0]); this.vel.set(0, 0, 0); this.seen.set(Math.sin(y0), 0, Math.cos(y0)); this.body.pose(0.016, this.seen, 0, true);
  }
  balls(): [THREE.Vector3, number, number][] { const J = this.body.joints, o: [THREE.Vector3, number, number][] = [[J[0].clone().addScaledVector(this.seen, 1.0), 1.5 * this.z, 1.5]]; if (this.hide < 0.5) for (let i = 3; i < J.length - 6; i += 3) o.push([J[i], 0.95 * this.z, 1]); return o; }
  calm() { if (this.dead) return; this.angry = this.danger = false; this.hp = this.max; this.body.under = false; this.pools.length = 0; this.go('ve'); }
  /** Trườn: đầu đi theo `want` (mặt ngang), ngóc cao `h` mét trên mặt đất. */
  private slide(want: THREE.Vector3, h: number, keen: number, dt: number) {
    const w = this.a.world; this.vel.x = mix(this.vel.x, want.x, damp(keen, dt)); this.vel.z = mix(this.vel.z, want.z, damp(keen, dt)); const v = Math.hypot(this.vel.x, this.vel.z);
    if (v > 1) { const d = new V(this.vel.x / v, 0, this.vel.z / v), f = w.raycast(this.pos, d, 2 + v * 0.25); if (f && f.normal.y < 0.6) { const n = f.normal.clone().setY(0).normalize(); if (n.dot(d) > 0) n.negate(); const k = this.vel.x * n.x + this.vel.z * n.z; if (k < 0) { this.vel.x -= n.x * k * 1.1; this.vel.z -= n.z * k * 1.1; } } }
    const ahead = this.ground(this.pos.x + this.vel.x * 0.18, this.pos.z + this.vel.z * 0.18), y = Math.max(ahead, this.ground(this.pos.x, this.pos.z)) + h; this.vel.y = mix(this.vel.y, clamp((y - this.pos.y) * 4, -14, 14), damp(7, dt)); this.pos.addScaledVector(this.vel, dt);
  }
  private orbit(c: THREE.Vector3, r: number, h: number, sp: number, keen: number, dt: number, lead = 0.5) { const a = Math.atan2(this.pos.x - c.x, this.pos.z - c.z) + this.way * lead, q = new V(c.x + Math.sin(a) * r - this.pos.x, 0, c.z + Math.cos(a) * r - this.pos.z); this.slide(q.normalize().multiplyScalar(sp), h, keen, dt); }
  private stare(p: THREE.Vector3, k: number, dt: number) { this.seen.lerp(new V().subVectors(p, this.pos).normalize(), damp(k, dt)).normalize(); }
  private spit(v: THREE.Vector3) { this.a.shots.fire('doc', this.body.mouth(), v, XA.venom * this.fierce); }

  get maw() { return this.body.mouth(); } get girth() { return 4.6 * this.z; }
  /** Diễn tuyệt kỹ: dựng đầu lên thật cao, phồng mang, lắc lư rồi bổ gập xuống theo nhịp của xà vương. */
  protected stance(dt: number, _r: Rite, t: number) { const b = this.body, p = this.a.chest, to = new V().subVectors(p, this.pos), flat = Math.hypot(to.x, to.z), up = sstep(0.1, 1, t) * (1 - sstep(1.78, 1.95, t)), s = Math.sin(t * 3.4) * 2.2 * up; this.soak(dt); this.slide(new V(to.z, 0, -to.x).setLength(s).addScaledVector(to.clone().setY(0).normalize(), flat < 12 ? -4 * up : 0), 2 + 5 * up, 5, dt); this.stare(p, 9, dt); b.gape = mix(Math.max(0, b.gape), t < 1.1 ? 0.35 : t < 2.2 ? 1 : 0.2, damp(12, dt)); b.glow.uRage.value = mix(b.glow.uRage.value, 1, damp(8, dt)); b.glow.uHit.value *= 1 - damp(9, dt); this.hide = 0; b.glow.uDie.value = 0; b.chain[0].copy(this.pos); }

  think(dt: number) {
    const A = this.a, p = A.chest, P = A.player, fx = A.fx, to = new V().subVectors(p, this.pos), flat = Math.hypot(to.x, to.z), d = to.length(), b = this.body, g = b.glow; this.t += dt; this.drift += dt; this.danger = false; let rage = this.wild && this.angry ? 0.2 : 0, gape = 0, hide = 0; const high = p.y - this.ground(p.x, p.z, p.y + 1), tall = this.wild ? 1.15 : 1;
    if (!this.dead && this.angry && p.distanceTo(this.home) > XA.leash) this.calm(); this.soak(dt);
    switch (this.state) {
      case 'cuon': { // nằm cuộn, đầu lắc lư canh ổ
        const s = this.drift; this.pos.x += Math.cos(s * 0.7) * 0.25 * dt; this.pos.z += Math.sin(s * 0.5) * 0.25 * dt; this.pos.y = mix(this.pos.y, this.ground(this.pos.x, this.pos.z) + 2.7 + Math.sin(s * 0.9) * 0.35, damp(3, dt)); this.vel.set(0, 0, 0); if (d < 90) this.stare(p, 0.8, dt); if (this.angry || this.sees(d, XA.see)) { this.angry = true; A.sound.hiss(clamp(1.1 - d / 90, 0.3, 1)); this.go('doa', 1.3); } break;
      }
      case 've': { const h = new V().subVectors(this.home, this.pos).setY(0), l = h.length(); if (l > 5) { this.slide(h.multiplyScalar(11 / l), 1.7, 3, dt); this.seen.lerp(this.vel.clone().normalize(), damp(5, dt)).normalize(); } else this.orbit(this.home, 3.2, 1.6, 5, 3, dt); if (l <= 5 && this.t > 4) this.go('cuon'); if (this.angry) this.go('truon', 0.6); break; }
      case 'doa': rage = 0.7; gape = this.t < 1 ? 0.95 : 0; this.slide(new V(), 4.6, 5, dt); this.stare(p, 9, dt); if (this.t > this.wait) this.go('truon', 0.9); break;
      case 'truon': { // trườn vòng quanh, đầu ngóc lên canh
        this.lift = mix(this.lift, high > 9 ? 5.5 : 2.8 + Math.sin(this.drift * 1.7) * 0.7, damp(3, dt)); this.orbit(p.clone().addScaledVector(P.vel, 0.4), flat > 30 ? 6 : 13, this.lift, clamp(13 + P.speed * 0.5, 13, 24) * tall, 3.2, dt); this.seen.lerp(this.vel.clone().normalize().multiplyScalar(0.55).add(to.clone().normalize()).normalize(), damp(6, dt)).normalize();
        if (this.t > this.wait && d < 40) { const pool = high > 14 ? ['phun', 'phun', 'don'] : d < 19 ? ['mo', 'mo', 'phun', 'siet', 'don'] : ['phun', 'don', 'mo']; const L = pool.filter(k => k !== this.last), k = L[Math.floor(Math.random() * L.length)] ?? 'mo'; this.last = k; this.done = this.n = 0; if (Math.random() < 0.4) this.way = -this.way; if (k === 'mo') this.go('co'); else if (k === 'siet') { this.mid.copy(p); A.sound.hiss(0.8); this.go('siet'); } else if (k === 'don') { A.sound.hiss(0.7); this.go('don'); } else this.go('phun'); } break;
      }
      case 'co': { // rụt cổ lại thành chữ S, há miệng nhe nanh
        const T = (this.n ? 0.4 : XA.cock) / tall; this.danger = true; rage = clamp(this.t / 0.35, 0, 1); gape = clamp(this.t / T, 0, 1) * 0.85; const back = to.clone().setY(0).normalize().multiplyScalar(flat > 16 ? 9 : -5.5); this.slide(back.addScaledVector(P.vel, 0.5), clamp(p.y - this.ground(this.pos.x, this.pos.z) + 1.6, 3.6, 8), 6, dt); this.stare(p, 14, dt);
        if (this.t > T) { const v = p.clone().addScaledVector(P.vel, Math.min(0.6, d / XA.dart) * 0.8).sub(this.pos); this.apex = clamp(v.length() + 1.5, 7, 21) / XA.dart; this.vel.copy(v.normalize()).multiplyScalar(XA.dart * tall); this.done = 0; A.sound.whoosh(1); this.go('mo'); } break;
      }
      case 'mo': { // phóng đầu ra táp
        this.danger = true; rage = 1; gape = this.done ? 0.1 : 1; this.seen.copy(this.vel).normalize(); const step = this.vel.length() * dt, h = A.world.raycast(this.pos, this.seen, step + 1.3); if (h) { this.vel.multiplyScalar(0.2); fx.puff(h.point, 22, { v: 5, up: 3, size: 1, a: 0.3 }); A.sound.thud(0.7); this.go('thu', 0.7); break; } this.pos.addScaledVector(this.vel, dt); if (Math.random() < dt * 90) fx.mote(b.mouth(), this.vel.clone().multiplyScalar(0.1), 0.15, 0.4, JADE);
        if (!this.done && b.mouth().distanceTo(p) < 2.2 * this.z) { this.done = 1; if (A.hit(XA.fang * this.fierce, this.pos, 13)) { this.rip(p, 4.6, JADE, 1, this.vel); A.brush?.gash(p.clone(), this.vel, JADE, 1.1); } this.go('thu', 0.7); break; } if (this.t > this.apex) this.go('thu', 0.7); break;
      }
      case 'thu': this.slide(this.seen.clone().setY(0).normalize().multiplyScalar(-7 * (1 - this.t / this.wait)), 2.6, 5, dt); this.stare(p, 6, dt); gape = 0.15; if (this.t > this.wait) { if (this.wild && this.n++ < 1 && d < 20) this.go('co'); else this.go('met', XA.rest); } break;
      case 'met': this.slide(new V(), 1.8, 4, dt); this.stare(p, 4, dt); if (this.t > this.wait) this.go('truon', rnd(0.6, 1.4)); break;
      case 'phun': { // ngóc cao khạc nọc thành quạt, nọc rơi đâu đất sủi tới đó
        const N = this.wild ? 3 : 2, on = 0.7; this.danger = this.t < on + 0.4; rage = 0.6; this.slide(new V(-to.z, 0, to.x).normalize().multiplyScalar(4 * this.way).addScaledVector(P.vel, 0.3), high > 8 ? 6.5 : 4.2, 4, dt); this.stare(p, 9, dt); const k = (this.t - on) / 0.5; gape = this.t < on ? clamp(this.t / on, 0, 1) * 0.5 : 0.55 + 0.4 * Math.max(0, Math.cos(k * 6.283));
        if (this.t < on && Math.random() < dt * 60) { const m = b.mouth(), o = new V(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2)); fx.mote(m.clone().add(o), o.multiplyScalar(-2.2), 0.15, 0.4, JADE); }
        if (this.n < N && k > this.n) { const c = this.n++; A.sound.hiss(0.6); A.sound.whoosh(0.4); const m = b.mouth(), f = p.clone().addScaledVector(P.vel, Math.min(0.9, d / 20) * 0.6).sub(m).normalize(), many = c % 2 ? 4 : 5; for (let i = 0; i < many; i++) { const v = f.clone().applyAxisAngle(UP, (i - (many - 1) / 2) * 0.2); v.y += 0.07 + rnd(-0.03, 0.05); this.spit(v.normalize().multiplyScalar(19 + rnd(-1.5, 1.5))); } const q = p.clone().addScaledVector(P.vel, 0.5); if (high < 6) this.pools.push({ p: q.setY(this.ground(q.x, q.z, q.y + 2) + 0.1), t: -0.7, next: 0 }); }
        if (this.t > on + N * 0.5 + 0.3) this.go('truon', rnd(0.9, 1.7)); break;
      }
      case 'siet': { // quấn vòng quanh người trên mặt đất rồi siết: phải bay lên hay lướt ra trước khi khép
        const T = 2.3 / tall, k = this.t / T, r = mix(XA.ring + 2.5, 4.2, sstep(0.35, 1, k)); this.danger = true; rage = clamp(k, 0.3, 1); gape = k > 0.7 ? 0.6 : 0.1; if (k < 0.55) this.mid.lerp(p, damp(2.2, dt)); this.orbit(this.mid, r, 1.5, 25 * tall, 6, dt, 0.6); this.seen.lerp(this.vel.clone().normalize(), damp(9, dt)).normalize(); const gy = this.ground(this.mid.x, this.mid.z, this.mid.y + 3);
        if (Math.random() < dt * 80) { const a = Math.random() * 6.283; fx.mote(new V(this.mid.x + Math.cos(a) * r, gy + rnd(0.1, 1.6), this.mid.z + Math.sin(a) * r), new V(-Math.cos(a) * 7, 0.5, -Math.sin(a) * 7), 0.17, 0.5, JADE); } if (!this.done && k > 0.35) { this.done = 1; A.brush?.sigil('quy', new V(this.mid.x, gy + 0.15, this.mid.z), XA.ring * 0.62, JADE, T * 0.68); }
        if (k > 1) { const c = new V(this.mid.x, gy + 0.3, this.mid.z); fx.ring(c, XA.ring, undefined, JADE); fx.puff(c, 34, { v: 8, up: 3, size: 1, a: 0.36, life: 1, c: [0.42, 0.66, 0.52] }); A.sound.thud(0.9); if (Math.hypot(p.x - c.x, p.z - c.z) < XA.ring * 0.62 && p.y - gy < 4.6) A.hit(XA.crush * this.fierce, c, 11); this.go('met', 1.4); } break;
      }
      case 'don': { // tan vào sương, rồi từ dưới chân người trồi lên
        const T0 = 0.6, T1 = T0 + (this.wild ? 1.0 : 1.35); this.danger = this.t > T0 * 0.5; if (this.t < T0) { hide = this.t / T0; this.slide(this.vel.clone().setY(0), 1.4, 2, dt); if (Math.random() < dt * 90) fx.puff(b.joints[Math.floor(Math.random() * b.joints.length)], 2, { v: 1.5, up: 1, size: 1.6, a: 0.3, life: 1.2, c: [0.30, 0.50, 0.40] }); break; }
        hide = 1; if (!this.done) { this.done = 1; this.mid.copy(p); this.fall0 = T1; A.brush?.sigil('quy', this.mid.clone(), 2.8, JADE, T1 - T0 + 0.1, () => (this.state === 'don' ? this.mid : null)); }
        if (this.t < T1 - 0.45) this.mid.copy(p).addScaledVector(P.vel, 0.25); const gy = this.ground(this.mid.x, this.mid.z, Math.max(this.mid.y, p.y) + 1.5); this.mid.y = gy + 0.15; if (Math.random() < dt * 70) { const a = Math.random() * 6.283, r = rnd(0.4, 3); fx.puff(new V(this.mid.x + Math.cos(a) * r, gy, this.mid.z + Math.sin(a) * r), 1, { v: 0.8, up: 2.4, size: 1.1, a: 0.32, life: 1, c: [0.30, 0.52, 0.40] }); fx.mote(new V(this.mid.x + Math.cos(a) * r, gy, this.mid.z + Math.sin(a) * r), new V(0, rnd(2, 6), 0), 0.16, 0.7, JADE); }
        if (this.t > T1) { // cả thân xếp thẳng đứng dưới đất rồi phóng lên
          const c = this.body.chain, S = LEN * this.z / (c.length - 1), rise = clamp(p.y - gy + 3.5, 8, 24); this.pos.set(this.mid.x, gy - 1.5, this.mid.z); b.under = true; for (let i = 0; i < c.length; i++) c[i].set(this.pos.x + Math.sin(i * 0.5) * 0.3, this.pos.y - i * S, this.pos.z + Math.cos(i * 0.5) * 0.3); this.vel.set(to.x, 0, to.z).setLength(2.5).setY(Math.sqrt(2 * 34 * rise)); this.seen.set(0, 1, 0.02).normalize(); b.pose(0.016, this.seen, 20, true); this.hide = 0; g.uDie.value = 0; this.done = 0; A.sound.hiss(1); A.sound.thud(1); A.sound.roar(0.5, 0.8); const q = this.mid.clone(); A.brush?.crack(q, 4.2, JADE); fx.ring(q, 6, undefined, JADE); fx.puff(q, 40, { v: 7, up: 9, size: 1.3, a: 0.36, life: 1.3 }); if (A.perils) A.perils.kick = Math.max(A.perils.kick, clamp(1.3 - d / 40, 0, 0.8)); this.go('troi');
        } break;
      }
      case 'troi': { // vọt lên trời, ngả ra rồi rơi xuống trườn tiếp
        this.danger = this.vel.y > 0; rage = 1; gape = this.vel.y > -4 ? 1 : 0.2; this.vel.y -= 34 * dt; const f = new V(this.vel.x, 0, this.vel.z); if (this.vel.y < 6 && f.length() < 9) { f.setLength(f.length() + 16 * dt); this.vel.x = f.x; this.vel.z = f.z; } this.pos.addScaledVector(this.vel, dt); this.seen.lerp(this.vel.clone().normalize(), damp(12, dt)).normalize(); if (Math.random() < dt * 60) fx.mote(this.pos.clone(), new V(rnd(-2, 2), rnd(-1, 2), rnd(-2, 2)), 0.18, 0.6, JADE);
        if (!this.done && this.vel.y > -6 && (b.mouth().distanceTo(p) < 2.7 * this.z || (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 2.3 && p.y < this.pos.y + 1.5 && p.y > this.mid.y - 1))) { this.done = 1; if (A.hit(XA.burst * this.fierce, this.pos.clone().setY(p.y - 3), 11)) this.rip(p, 5, JADE); }
        const gy = this.ground(this.pos.x, this.pos.z, this.pos.y + 3); if (this.vel.y < 0 && this.pos.y < gy + 2.2) { this.pos.y = gy + 2.2; fx.puff(this.pos.clone().setY(gy), 24, { v: 6, up: 2, size: 1.2, a: 0.3, life: 1.1 }); A.sound.thud(0.7); this.vel.multiplyScalar(0.4).setY(0); this.fall0 = 0.9; this.go('met', XA.rest); } break;
      }
      case 'choang': this.slide(new V(Math.sin(this.t * 5), 0, Math.cos(this.t * 5)).multiplyScalar(2 * Math.max(0, 1 - this.t / this.wait)), 0.9, 3, dt); this.seen.lerp(this.vel.clone().setY(-0.8).normalize(), damp(3, dt)).normalize(); gape = 0.35; if (this.t > this.wait) this.go('truon', 0.6); break;
      case 'chet': { this.slide(new V(), 0.7, 2, dt); gape = Math.max(0, 0.6 - this.t * 0.4); this.seen.lerp(this.seen.clone().setY(-0.15).normalize(), damp(2, dt)).normalize(); g.uDie.value = clamp((this.t - 0.8) / 2.2, 0, 1); if (g.uDie.value > 0) for (let i = 0; i < 3; i++) fx.mote(b.joints[Math.floor(Math.random() * b.joints.length)].clone().add(new V(rnd(-0.7, 0.7), rnd(-0.3, 0.8), rnd(-0.7, 0.7))), new V(rnd(-0.5, 0.5), rnd(1.5, 4), rnd(-0.5, 0.5)), 0.22, 1.2, JADE); if (this.t > 3.1) this.gone = true; break; }
    }
    if (b.under && this.state !== 'troi' && (this.fall0 -= dt) < 0) b.under = false; if (!this.dead) { this.hide = this.state === 'don' ? hide : Math.max(0, this.hide - dt * 4); g.uDie.value = this.hide; }
    b.gape = mix(b.gape < 0 ? 0 : b.gape, gape, damp(16, dt)); g.uRage.value += (rage - g.uRage.value) * damp(8, dt); g.uHit.value *= 1 - damp(9, dt); b.chain[0].copy(this.pos);
  }
  /** Vũng nọc sủi trên đất: giẫm vào thì bỏng. */
  private soak(dt: number) {
    const A = this.a, foot = A.player.pos; for (const q of this.pools) { q.t += dt; if (q.t < 0) continue; if (q.t < 3.4 && Math.random() < dt * 34) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 2.5, s = new V(q.p.x + Math.cos(a) * r, q.p.y, q.p.z + Math.sin(a) * r); A.fx.puff(s, 1, { v: 0.3, up: 1.3, size: 0.9, a: 0.28, life: 1, c: [0.26, 0.60, 0.36] }); if (Math.random() < 0.6) A.fx.mote(s, new V(0, rnd(0.6, 2), 0), 0.09, 0.8, JADE); } if (q.t - dt < 0) { A.brush?.crack(q.p, 2.7, JADE); A.fx.puff(q.p, 10, { v: 3, up: 2, size: 0.8, a: 0.3, c: [0.26, 0.60, 0.36] }); } if ((q.next -= dt) <= 0 && Math.hypot(foot.x - q.p.x, foot.z - q.p.z) < 2.4 && Math.abs(foot.y - q.p.y) < 1.3) { q.next = 0.5; A.hit(XA.pool * this.fierce, q.p, 1); } } this.pools = this.pools.filter(q => q.t < 3.8);
  }
  protected flinch(kind: PalmKind, dir: THREE.Vector3, head: boolean) {
    this.body.glow.uHit.value = kind === 5 || kind > 6 ? 1 : 0.6; if (this.state === 'don' || this.state === 'troi') return; if (kind === 8 || kind === 10 || kind === 5 || ((this.state === 'co' || this.state === 'phun') && kind === 3 && head)) { this.a.sound.hiss(0.9); this.vel.copy(dir).setY(0).multiplyScalar(8); this.go('choang', kind === 8 || kind === 10 ? 2.6 : 1.5); } else this.vel.addScaledVector(dir, 1.5).setY(0);
  }
  protected fall() { this.body.glow.uHit.value = 1.2; this.hide = 0; this.body.under = false; this.pools.length = 0; this.a.sound.hiss(1); this.a.sound.roar(0.7, 0.75); this.vel.multiplyScalar(0.3); }
  private owed = 0; private skip = 0; private cry = new Cry(); private due = 0;
  show(dt: number, near: boolean, far = 0) {
    if (near && !this.shown && !this.angry && !this.dead) { this.nest(); this.go('cuon'); } this.shown = near; const b = this.body; b.group.visible = near && !(this.hide >= 1); if (!near) return; this.owed += dt; if (!this.angry && !this.dead && far > 90 && ++this.skip < (far > 200 ? 4 : 2)) return; this.skip = 0; b.pose(Math.min(0.05, this.owed), this.seen, this.vel.length()); const d = this.pos.distanceTo(this.a.player.pos), fx = this.a.fx, r = b.glow.uRage.value;
    if (d < 80 && this.hide < 0.5 && !this.dead) { if (this.cry.update(this.owed, fx, b.gape, b.mouth(), this.seen, 2.2, [...JADE], 40)) this.blare(5 * this.z, JADE, 2); this.due += this.owed * (6 + 22 * r) * clamp(1.4 - d / 60, 0.2, 1); while (this.due >= 1) { this.due -= 1; const q = b.joints[Math.floor(Math.random() * (b.joints.length - 5))]; if (Math.random() < 0.35) fx.puff(q, 1, { v: 0.4, up: 0.7, size: 1.3, a: 0.12, life: 1.6, c: [0.30, 0.48, 0.40] }); else fx.mote(q.clone().add(new V(rnd(-0.8, 0.8), rnd(0, 0.9), rnd(-0.8, 0.8))), new V(rnd(-0.3, 0.3), rnd(0.4, 1.5), rnd(-0.3, 0.3)), rnd(0.06, 0.13), rnd(0.8, 1.5), JADE); } } this.owed = 0;
  }
}
