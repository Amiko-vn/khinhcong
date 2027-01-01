import * as THREE from 'three';
import { clamp, damp, sstep } from '../core/noise';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import type { Arena, Lair } from './foe';
import type { QuadArt } from './quad';
import { BREED, Thu, type Mood } from './thu';
import { enchant } from './skin';

const V = THREE.Vector3, UP = new V(0, 1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Kim Nghê: sư tử vàng canh Cửu Thiên Thiên Cung, chạy trên mây như trên đất. `pounce`, `paw`, `roar`, `ball`, `fire`, `pillar`: sát thương vồ, tát, tiếng rống, tú cầu, kim diễm, cột lửa; `leap`: tốc độ vồ; `back`: đánh bật tú cầu về trúng nó thì mất mấy phần khí huyết. */
export const NGHE = { hp: 720, see: 60, leash: 120, pounce: 25, paw: 18, roar: 19, ball: 27, fire: 10, pillar: 20, leap: 34, back: 0.07, rest: 1.2 };
const GOLD: Hue = [2.2, 1.35, 0.38], TEAL: Hue = [0.35, 1.6, 1.35], CLOUD: [number, number, number] = [0.96, 0.90, 0.78];
/** Khối và chất liệu tú cầu, đường kính 1. */
export interface NgheArt extends QuadArt { ball: THREE.BufferGeometry; brass: THREE.MeshStandardMaterial }

export class Nghe extends Thu {
  readonly hue = GOLD; private all = new THREE.Group(); private z: number; private done = 0; private chain = 0; private last = ''; private way = Math.random() < 0.5 ? 1 : -1; private land = 0; private orb: THREE.Mesh;
  /** Tú cầu: nằm bên chân, đang bay tới người, bị đánh bật về, hay lăn về chủ. */ private cau = { way: 'chan' as 'chan' | 'bay' | 'bat' | 've', p: new V(), v: new V(), t: 0, n: 0, hit: false, r: 1, seen: new Set<number>(), roll: new V(1, 0, 0) };
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: NgheArt) {
    super(lair, home, a, art, { ...BREED.nghe, size: BREED.nghe.size * (lair.big ?? 1) }); this.z = this.breed.size; this.max = this.hp = NGHE.hp; this.cau.r = this.z * 0.17;
    this.orb = new THREE.Mesh(art.ball, enchant(art.brass.clone(), this.q.glow, 'vec3(0.5, 1.6, 1.1)')); this.orb.scale.setScalar(this.cau.r * 2); this.orb.castShadow = true; this.all.add(this.q.group, this.orb); this.cau.p.copy(this.rest()); this.go('ngoi', rnd(8, 18));
  }
  protected readonly moods: Mood[] = ['ngap', 'vuon', 'ngo', 'nam'];  protected readonly poised = 'vong';
  get name() { return (this.lair.big ?? 1) > 1.15 ? 'Trấn Thiên Kim Nghê' : 'Kim Nghê'; }
  get group() { return this.all; }
  private get wild() { return this.hp < this.max * 0.5; }
  /** Chỗ tú cầu nằm: dưới chân trước bên phải. */
  private rest() { const s = new V(this.dir.z, 0, -this.dir.x); return this.pos.clone().addScaledVector(this.dir, this.z * 0.46).addScaledVector(s, this.z * 0.24).setY(this.pos.y + this.cau.r); }
  calm() { super.calm(); if (this.dead) return; if (this.cau.way !== 'chan') this.cau.way = 've'; this.go(this.pos.distanceTo(this.home) > 12 ? 've' : 'tuan', 1); }
  /** Người đánh trúng tú cầu đang bay: nó bật ngược về phía chủ. */
  touch(id: number, p: THREE.Vector3, r: number, dmg: number, kind: PalmKind, dir: THREE.Vector3) {
    const c = this.cau; if (!this.dead && c.way === 'bay' && c.t > 0.15 && !c.seen.has(id) && c.p.distanceTo(p) < c.r * 1.25 + r) {
      c.seen.add(id); c.way = 'bat'; c.t = 0; const to = this.q.at(5), d = to.sub(c.p); c.v.copy(d).normalize().multiplyScalar(52); this.a.sound.toll(0.9); this.a.sound.clang(0.9); this.a.fx.burst.flash(c.p.clone(), c.r * 5, GOLD, 0.2); this.a.fx.ring(c.p.clone(), c.r * 4, dir.clone(), TEAL); this.angry = true; return c.p.clone();
    } return super.touch(id, p, r, dmg, kind, dir);
  }
  private quake(k: number) { const P = this.a.perils; if (P) P.kick = Math.max(P.kick, k * clamp(1.4 - this.pos.distanceTo(this.a.chest) / 50, 0, 1)); }
  private mist(p: THREE.Vector3, n: number, v: number, r = 0) { this.a.fx.puff(p, n, { v, up: 1.6, size: 1.5, a: 0.34, life: 1.3, c: CLOUD, r }); }
  /** Tú cầu lăn, nảy, đuổi, bật về. */
  private play(dt: number) {
    const c = this.cau, A = this.a, w = A.world, p = A.chest, fx = A.fx; c.t += dt; const spark = (n: number, h: Hue) => { if (Math.random() < n * dt) fx.mote(c.p.clone().add(new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(c.r)), c.v.clone().multiplyScalar(0.08), 0.18, 0.5, h); };
    if (c.way === 'chan') { const r = this.rest(), d = r.clone().sub(c.p); c.v.copy(d).multiplyScalar(7).clampLength(0, 30); c.p.addScaledVector(c.v, Math.min(dt, 1 / 7)); if (d.length() > 30) c.p.copy(r); }
    else if (c.way === 'bay') { // lao tới, chạm đá thì nảy, mỗi lần nảy lại nhắm vào người
      c.v.y -= 9 * dt; const sp = c.v.length(), dir = c.v.clone().divideScalar(sp || 1), d = p.clone().sub(c.p), l = d.length(); if (l > 4) { const a = dir.angleTo(d); if (a > 1e-3 && a < 2.2) c.v.divideScalar(sp).lerp(d.divideScalar(l), Math.min(1, (0.9 * dt) / a)).normalize().multiplyScalar(sp); } const h = w.raycast(c.p, dir, sp * dt + c.r); c.p.addScaledVector(c.v, dt); spark(60, c.n % 2 ? TEAL : GOLD);
      if (h || c.p.y < c.r + 0.2) { const n = h ? h.normal.clone() : UP.clone(); if (n.dot(c.v) > 0) n.negate(); if (h) c.p.copy(h.point).addScaledVector(n, c.r); else c.p.y = c.r + 0.3; c.n++; const to = p.clone().addScaledVector(A.player.vel, 0.4).sub(c.p).normalize(); c.v.reflect(n).normalize().lerp(to, 0.6).addScaledVector(n, 0.35).normalize().multiplyScalar(this.wild ? 33 : 28); c.hit = false; A.sound.toll(0.5); A.sound.thud(0.6); this.mist(c.p, 14, 6); fx.ring(c.p.clone(), c.r * 4, n, GOLD); A.perils?.zone('no', c.p, c.r * 2.4, 0, NGHE.fire * this.fierce, GOLD, null, 'chinh'); }
      if (!c.hit && c.p.distanceTo(p) < c.r + 0.9) { c.hit = true; if (A.hit(NGHE.ball * this.fierce, c.p.clone().addScaledVector(c.v, -0.05), 20)) { A.sound.toll(0.8); fx.burst.flash(p.clone(), 4, GOLD, 0.2); } } if (c.n > (this.wild ? 5 : 3) || c.t > 7) { c.way = 've'; c.t = 0; }
    } else if (c.way === 'bat') { // về trúng chủ: choáng
      const d = this.q.at(5).sub(c.p), l = d.length(); c.v.copy(d).multiplyScalar(58 / l); c.p.addScaledVector(c.v, dt); spark(120, TEAL); if (l < this.z * 0.3 + c.r || c.t > 2) { c.way = 've'; c.t = 0; c.v.multiplyScalar(-0.3); if (l < this.z) { this.hp = Math.max(1, this.hp - this.max * NGHE.back); this.q.glow.uHit.value = 1.3; A.sound.toll(1); A.sound.bellow(0.7); this.quake(0.9); fx.burst.flash(this.q.at(5), this.z * 1.2, GOLD, 0.26); fx.burst.petals(this.q.at(5), 30, GOLD, 9, 0.2); this.vel.copy(c.v).setY(0).normalize().multiplyScalar(-9); this.go('choang', 2.1); } }
    } else { const r = this.rest(), d = r.clone().sub(c.p), l = d.length(); c.v.lerp(d.multiplyScalar(Math.min(38, 8 + c.t * 40) / (l || 1)), damp(6, dt)); c.p.addScaledVector(c.v, dt); spark(20, GOLD); if (l < 1.5 || c.t > 3) { c.way = 'chan'; c.t = 0; } }
    const v = Math.hypot(c.v.x, c.v.z); if (v > 0.1) { c.roll.set(c.v.z / v, 0, -c.v.x / v); this.orb.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(c.roll, clamp((v / c.r) * dt, 0, 0.9))); } this.orb.position.copy(c.p);
  }
  private kickBall(speed: number) { const c = this.cau, p = this.a.chest; c.way = 'bay'; c.t = 0; c.n = 0; c.hit = false; c.seen.clear(); const d = p.clone().addScaledVector(this.a.player.vel, clamp(c.p.distanceTo(p) / speed, 0, 1) * 0.7).sub(c.p); c.v.copy(d.normalize()).multiplyScalar(speed); c.v.y += 2; this.a.sound.toll(0.7); this.a.sound.whoosh(1); this.a.fx.burst.flash(c.p.clone(), c.r * 4, GOLD, 0.18); }
  think(dt: number) {
    const p = this.a.chest, pl = this.a.player, to = p.clone().sub(this.pos), d = Math.hypot(to.x, to.z), dist = to.length(), q = this.q, A = q.act, z = this.z, fx = this.a.fx, P = this.a.perils, S = this.a.sound; this.t += dt; this.danger = false; let rage = this.wild && this.angry ? 0.25 : 0; const chase = p.y - z * 0.36, flat = to.clone().setY(0).normalize(), up = this.fly ? chase : null;
    if (!this.dead && this.angry && p.distanceTo(this.home) > NGHE.leash) this.calm();
    const wake = () => { if (this.angry || this.sees(dist, NGHE.see)) { this.angry = true; this.go('gam', 1.8); } };
    switch (this.state) {
      case 'ngoi': this.quiet(); q.look = dist < 110 ? p : null; A.lie = this.t > 2 && this.wait > 10 ? 0.55 : 0.3; this.run(new V(), 4, dt); if (this.t > this.wait) this.go('tuan', 1); wake(); break;
      case 'tuan': this.quiet(); this.roam(dt, 2.4, 15); if (Math.random() < dt * 0.05) this.go('ngoi', rnd(8, 20)); wake(); break;
      case 've': { const h = this.home.clone().sub(this.pos), l = Math.hypot(h.x, h.z); this.quiet(); q.look = null; this.run(h.clone().setY(0).normalize().multiplyScalar(Math.min(16, l * 1.5)), 3, dt, l > 9 ? this.home.y + 3 : this.home.y); if (l < 4 || this.t > 30) this.go('tuan', 1); if (this.angry) this.go('gam', 1.2); break; }
      case 'gam': { // ngẩng đầu rống một tiếng, mây dạt ra thành vòng
        this.quiet(); q.look = p; A.rear = this.t > 0.2 && this.t < 1.3 ? 0.3 : 0; A.roar = this.t > 0.3 && this.t < this.wait - 0.25 ? 1 : 0; rage = 0.9; this.run(new V(), 5, dt, this.fly ? chase : null, this.yawTo(p)); if (this.t - dt <= 0.35 && this.t > 0.35) { S.roar(1, 0.95); S.toll(0.6); this.quake(1.1); this.mist(this.pos, 46, 14, z * 0.4); fx.ring(q.at(5), z * 2.2, this.dir.clone(), GOLD); fx.burst.rune(this.pos.clone().setY(this.pos.y + 0.3), UP, z * 1.5, GOLD, 1.7, 0.7); } if (this.t > this.wait) this.go('vong', 0.3); break;
      }
      case 'vong': { // lượn quanh trên mây, bờm bay, tìm chỗ hở
        this.quiet(); q.look = p; const far = d > 30, r = 15, a = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + this.way * 0.55, g = far ? flat.clone() : new V(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r).sub(this.pos).setY(0).normalize(); this.run(g.multiplyScalar(far ? 21 : 12).addScaledVector(pl.vel, far ? 0.55 : 0.4), 3.4, dt, chase);
        if (this.t < this.wait || dist > 55) break; const ball = this.cau.way === 'chan', pool = dist < z * 1.3 ? ['tat', 'tat', 'vo', 'rong'] : ['vo', 'rong', ball ? 'cau' : 'vo', this.wild ? 'hoa' : 'vo', ball ? 'cau' : 'hoa'], ok = pool.filter(k => k !== this.last), k = ok[Math.floor(Math.random() * ok.length)] ?? 'vo'; this.last = k; this.done = this.chain = 0; if (Math.random() < 0.45) this.way = -this.way; this.go(k); break;
      }
      case 'vo': { // vồ ba nhịp liền, mỗi nhịp đạp mây đổi hướng
        this.danger = true; const T = this.chain ? 0.28 : 0.62; rage = clamp(this.t / 0.3, 0, 1); q.look = p; if (this.t < T) { A.crouch = 1; this.run(new V(), 7, dt, this.fly ? chase : null, this.yawTo(p)); break; }
        if (!this.done) { this.done = 1; this.quiet(); const L = clamp(dist / NGHE.leap, 0.32, 0.85), aim = p.clone().addScaledVector(pl.vel, L * 0.7).setY(chase + pl.vel.y * L * 0.4); this.land = L; this.vel.subVectors(aim, this.pos).divideScalar(L); this.vel.y += 11 * L; S.whoosh(1); this.mist(this.pos, 18, 7); fx.ring(this.pos.clone(), z * 0.8, this.vel.clone().normalize(), GOLD); }
        const u = (this.t - T) / this.land; A.leap = u < 0.85 ? 1 : 0; A.roar = u < 0.9 ? 0.6 : 0; this.vel.y -= 22 * dt; const h = this.a.world.raycast(this.pos.clone().setY(this.pos.y + 1.2), this.vel.clone().normalize(), this.vel.length() * dt + 1.4); this.pos.addScaledVector(this.vel, dt); const g = this.floor(this.pos); this.pos.y = Math.max(this.pos.y, g); this.face(Math.atan2(this.vel.x, this.vel.z), dt, 12); this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.spd = 9; for (let i = 0; i < 2; i++) fx.mote(q.at(i ? 2 : 0).add(new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1))), this.vel.clone().multiplyScalar(0.1), 0.24, 0.5, i ? GOLD : TEAL);
        if (this.done < 2 && q.at(5).distanceTo(p) < z * 0.42) { this.done = 2; if (this.a.hit(NGHE.pounce * this.fierce, this.pos, 16)) fx.burst.slash(p.clone(), 5.5, GOLD, 0.3); }
        if (u >= 1 || (h && u > 0.3)) { this.vel.multiplyScalar(0.3).setY(0); this.fly = this.pos.y - g > 2 ? 1 : 0; this.quiet(); S.thud(0.7); this.quake(0.5); this.mist(this.pos, 22, 9, z * 0.2); if (!this.fly) { this.a.brush?.crack(this.pos.clone(), z * 0.7, GOLD); fx.ring(this.pos.clone().setY(this.pos.y + 0.2), z * 1.2, undefined, GOLD); } this.done = 0; if (++this.chain < (this.wild ? 4 : 3) && dist < 40) this.go('vo'); else this.go('tho', NGHE.rest); } break;
      }
      case 'tat': { // hai tát rồi một cú dập
        const L = 0.44, k = Math.min(2, Math.floor(this.t / L)), u = (this.t - k * L) / L; this.danger = this.t < L * 3; rage = 0.85; q.look = p; A.swipe = k < 2 ? (k ? -1 : 1) * (u < 0.45 ? u / 0.45 : u < 0.72 ? 1 - ((u - 0.45) / 0.27) * 2 : 0) : 0; A.rear = k === 2 && u < 0.5 ? 0.7 : 0.1; this.run(flat.clone().multiplyScalar(dist > z * 0.8 ? 11 : 0).addScaledVector(pl.vel, 0.35), 7, dt, chase, this.yawTo(p));
        if (this.done <= k && u > 0.52) { this.done = k + 1; const c = this.pos.clone().addScaledVector(this.dir, z * 0.66).setY(this.pos.y + z * 0.42); fx.burst.slash(c, z * 1.35, k === 2 ? TEAL : GOLD, 0.3); S.whoosh(0.8); if (k === 2) { S.thud(0.9); this.quake(0.8); this.mist(c, 20, 8); } if (dist < z * 1.2 && flat.dot(this.dir) > 0) this.a.hit(NGHE.paw * (k === 2 ? 1.3 : 1) * this.fierce, this.pos, k === 2 ? 17 : 9); } if (this.t > L * 3 + 0.15) { this.quiet(); this.go('tho', NGHE.rest * 0.7); } break;
      }
      case 'rong': { // hít một hơi rồi rống: ba lớp sóng âm nối nhau, lách giữa mà tránh
        const T = 0.8, n = this.wild ? 4 : 3, gap = 0.34; this.danger = this.t < T + n * gap; rage = clamp(this.t / T, 0, 1); q.look = p; A.rear = this.t < T ? 0.18 : 0; A.roar = this.t > T - 0.08 && this.t < T + n * gap + 0.2 ? 1 : 0; this.run(new V(), 5, dt, this.fly ? chase : null, this.yawTo(p)); const m = q.mouth; if (this.t < T) { const o = new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(z * 0.7); fx.mote(m.clone().add(o), o.multiplyScalar(-2.2), 0.2, 0.42, Math.random() < 0.5 ? GOLD : TEAL); }
        while (this.done < n && this.t > T + this.done * gap) { const i = this.done++, v = p.clone().addScaledVector(pl.vel, 0.35).sub(m).normalize(); if (!i) S.roar(1, 0.9); S.toll(0.55); this.quake(0.9); fx.ring(m.clone().addScaledVector(v, 1), z * 1.5, v, GOLD); fx.burst.flash(m.clone(), z * 0.7, GOLD, 0.2); P?.wave(m.clone().addScaledVector(v, 1.5), v, z * 1.5, 30 + i * 2, NGHE.roar * this.fierce, i % 2 ? TEAL : GOLD, i * 0.9 * this.way); this.mist(m.clone().addScaledVector(v, 3), 8, 6); } if (this.t > T + n * gap + 0.5) { this.quiet(); this.go('tho', NGHE.rest); } break;
      }
      case 'cau': { // vờn tú cầu dưới chân rồi tát bay về phía người; đánh bật lại được
        const T = 0.75; this.danger = this.t < T + 0.3; rage = 0.5; q.look = this.t < T * 0.6 ? this.cau.p : p; A.crouch = this.t < T ? 0.5 : 0; A.swipe = this.t < T ? -(this.t / T) : this.t < T + 0.18 ? 1 : 0; this.run(new V(), 6, dt, this.fly ? chase : null, this.yawTo(p)); if (Math.random() < dt * 40) fx.mote(this.cau.p.clone(), new V(rnd(-1, 1), rnd(1, 3), rnd(-1, 1)), 0.2, 0.5, TEAL); if (!this.done && this.t > T) { this.done = 1; if (this.cau.way === 'chan') this.kickBall(this.wild ? 36 : 30); } if (this.t > T + 0.45) { this.quiet(); this.go('vong', rnd(0.5, 1)); } break;
      }
      case 'hoa': { // kim diễm: cột lửa mọc quanh người theo vòng xoắn, rồi một loạt cầu lửa
        const T = 0.6, n = 8, gap = 0.13; this.danger = this.t < T + n * gap + 0.4; rage = 0.9; q.look = p; A.howl = this.t < T + n * gap ? 0.3 : 0; A.roar = this.t > T * 0.5 && this.t < T + n * gap ? 0.8 : 0; this.run(new V(), 5, dt, this.fly ? chase : null, this.yawTo(p)); if (this.t - dt <= 0.05) S.charge(T); if (Math.random() < dt * 60) { const a = Math.random() * 6.283; fx.mote(this.pos.clone().add(new V(Math.cos(a) * z * 0.7, rnd(0, 1) * z, Math.sin(a) * z * 0.7)), new V(-Math.sin(a) * 4, 2.5, Math.cos(a) * 4), 0.24, 0.6, GOLD); }
        while (this.done < n && this.t > T + this.done * gap) { const i = this.done++, a = i * 1.05 * this.way + this.yaw, r = 7.5 * (1 - i / n), c = p.clone().addScaledVector(pl.vel, 0.4).add(new V(Math.cos(a) * r, 0, Math.sin(a) * r)), sky = p.y - this.floor(p) > 6; P?.zone(sky ? 'no' : 'cot', c, sky ? 3 : 2.5, 0.6, NGHE.pillar * this.fierce, i % 3 === 2 ? TEAL : GOLD, null, 'chinh'); if (i % 2) { const v = p.clone().sub(q.mouth).normalize().add(new V(rnd(-0.3, 0.3), rnd(0.1, 0.4), rnd(-0.3, 0.3))).normalize(); this.a.shots.fire('lua', q.mouth, v.multiplyScalar(24), NGHE.fire * this.fierce); S.whoosh(0.5); } } if (this.t > T + n * gap + 0.6) { this.quiet(); this.go('tho', NGHE.rest); } break;
      }
      case 'tho': this.quiet(); q.look = p; q.effort = Math.max(q.effort, 0.6); A.crouch = 0.1; this.run(new V(), 4.5, dt, up); if (this.t > this.wait * (this.wild ? 0.75 : 1)) this.go('vong', rnd(0.4, 1.1)); break;
      case 'choang': this.quiet(); q.look = null; A.crouch = 0.65 * (1 - sstep(this.wait * 0.5, this.wait, this.t)); A.graze = 0.3 * Math.max(0, 1 - this.t / this.wait); this.run(new V(), 2.5, dt, this.fly ? this.pos.y - 1 : null, this.yaw); if (this.t > this.wait) this.go('vong', 0.4); break;
      case 'chet': this.die(dt); break;
    }
    this.play(dt); this.settle(dt, rage);
  }
  show(dt: number, near: boolean) { this.all.visible = near; super.show(dt, near); }
  protected tread(d: number) { if (d < 80 && this.spd > 2) for (const s of this.q.steps) { if (this.spd > 6) this.mist(s, 4, 1.6); if (d < 34) this.a.sound.thud(0.04 + 0.07 * clamp(this.spd / 16, 0, 1)); } }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) { this.q.glow.uHit.value = 1; const top = kind === 5 || kind === 8 || kind === 10, big = top || kind === 3 || kind > 6, open = ['rong', 'hoa', 'cau', 'gam'].includes(this.state); if (this.state === 'vo' && !top) return; if ((top || (open && big)) && this.daze(kind)) { this.a.sound.growl(0.8); this.vel.copy(dir).setY(0).multiplyScalar(top ? 11 : 7); this.go('choang', top ? 1.8 : 1.1); } else this.vel.addScaledVector(dir, 1.5).setY(0); }
  protected fall() { this.q.glow.uHit.value = 1.4; this.a.sound.roar(1, 0.75); this.a.sound.toll(1); this.vel.multiplyScalar(0.3); this.cau.way = 've'; }
}
