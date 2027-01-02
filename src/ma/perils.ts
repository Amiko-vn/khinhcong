import * as THREE from 'three';
import { clamp, mix, sstep } from '../core/noise';
import type { Hue } from '../core/burst';
import type { Arena } from '../beast/foe';
import type { Bit, Flow } from '../beast/forms';
import type { Brush, Sect } from './brush';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0), Z = new V(0, 0, 1);

interface Wave { p: THREE.Vector3; put(p: THREE.Vector3, a: number): void; end(): void; v: THREE.Vector3; r: THREE.Vector3; w: number; t: number; dmg: number; c: Hue; hit: boolean }
interface Tide { p: THREE.Vector3; d: THREE.Vector3; w: number; v: number; t: number; dmg: number; c: Hue; hit: boolean; /** Sóng biển chứ không phải sóng máu. */ sea: boolean; put(a: number): void }
interface Chop { p: THREE.Vector3; d: THREE.Vector3; len: number; t: number; late: number; dmg: number; c: Hue; done: boolean }
interface Zone { kind: 'cot' | 'bang' | 'no' | 'tay'; sect: Sect; p: THREE.Vector3; r: number; t: number; late: number; dmg: number; c: Hue; ice: Bit | null; live: number; hit: boolean; hold: (() => THREE.Vector3) | null }
interface Ring { p: THREE.Vector3; r: number; v: number; max: number; dmg: number; c: Hue; f: Flow | null; hit: boolean }
interface Ray { a: () => THREE.Vector3; d: THREE.Vector3; f: (Flow | null)[]; w: number; t: number; late: number; live: number; dmg: number; c: Hue; next: number; turn: number; len: number }

/** Mọi thứ nguy hiểm phe ác ném ra ngoài đạn thường: kiếm khí, cột nổ dưới chân, băng trụ, vòng sóng, luồng sáng, lực hút. Thứ nào cũng báo trước bằng trận đồ hay vệt sáng mảnh. */
export class Perils {
  group = new THREE.Group(); private waves: Wave[] = []; private tides: Tide[] = []; private chops: Chop[] = []; private zones: Zone[] = []; private rings: Ring[] = []; private rays: Ray[] = []; private pull: { p: () => THREE.Vector3; t: number; k: number; r: number; c: Hue } | null = null; /** Rung máy. */ kick = 0;
  constructor(private a: Arena, private brush: Brush) {}
  /** Băng trụ dùng khối đã vẽ của Huyền Băng Hải Vực. */
  async icy() { await this.brush.forms.load(['bang']); }
  /** Mặt đất dưới `p`; sườn dốc đột ngột làm điểm dò chui xuống dưới đất thì dò lại từ cao hơn. */
  private ground(p: THREE.Vector3) { const w = this.a.world, h = w.raycast(new V(p.x, p.y + 1.5, p.z), DOWN, 60) ?? w.raycast(new V(p.x, p.y + 12, p.z), DOWN, 12); return Math.max(seaAt(p.x, p.z) + 0.1, h ? h.point.y : 0); }

  /** Kiếm khí hay vuốt máu: từ `p` bay theo `d`, rộng `w` mét, nghiêng `roll` radian. */
  wave(p: THREE.Vector3, d: THREE.Vector3, w: number, speed: number, dmg: number, c: Hue, roll = 0, art: 'khi' | 'vuot' = 'khi') {
    if (this.waves.length > 13) return; const f = d.clone().normalize(), x = new V().crossVectors(UP, f); if (x.lengthSq() < 1e-3) x.set(1, 0, 0); x.normalize(); const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V().crossVectors(f, x), f)).multiply(new THREE.Quaternion().setFromAxisAngle(Z, roll)); this.waves.push({ ...this.brush.fly(art, q, w, c, 1.7), p: p.clone(), v: f.multiplyScalar(speed), r: new V(1, 0, 0).applyQuaternion(q), w, t: 0, dmg, c, hit: false });
  }
  /** Sóng máu: tường cao chừng bốn mét rộng `w`, tràn theo `d`; bay lên hoặc lướt xuyên qua thì thoát. */
  tide(p: THREE.Vector3, d: THREE.Vector3, w: number, v: number, dmg: number, c: Hue, art: 'huyet' | 'hai' = 'huyet') { const at = p.clone(); this.tides.push({ p: at, d: d.clone(), w, v, t: 0, dmg, c, hit: false, sea: art === 'hai', put: this.brush.wave(at, d, w, 2.4, art === 'hai' ? 'song-hai' : 'song') }); }
  /** Đao ảnh dài `len` mét bổ dọc theo `d` sau `late` giây; vệt sáng trên đất chỉ chỗ sắp trúng. */
  great(p: THREE.Vector3, d: THREE.Vector3, len: number, late: number, dmg: number, c: Hue) { this.chops.push({ p: p.clone(), d: d.clone(), len, t: 0, late, dmg, c, done: false }); this.brush.great(p, d, len, late, c); for (let i = 1; i <= 5; i++) this.brush.sigil('chien', p.clone().addScaledVector(d, (len * i) / 5.4).setY(p.y + 0.1), 2.1, c, late + 0.1); }
  /** Chỗ sắp nổ: trận đồ hiện trước `late` giây. 'cot': cột khí cao; 'bang': băng trụ đâm lên; 'no': cầu nổ quanh `p`. */
  zone(kind: Zone['kind'], p: THREE.Vector3, r: number, late: number, dmg: number, c: Hue, hold: (() => THREE.Vector3) | null = null, sect: Sect = 'kiem') {
    const z: Zone = { kind, sect, p: p.clone(), r, t: 0, late, dmg, c, ice: null, live: kind === 'bang' ? 1.5 : kind === 'cot' ? 0.75 : kind === 'tay' ? 1.0 : 0.3, hit: false, hold }; if (kind !== 'no') z.p.y = this.ground(p) + 0.15; this.zones.push(z); const low = new V(), at = () => { const g = this.ground(z.p); return low.copy(z.p).setY(z.p.y - g < 7 ? g + 0.15 : z.p.y); }; if (late > 0.1) this.brush.sigil(sect, at().clone(), r, c, late + 0.25, hold ? () => (z.t < late ? at() : null) : null); if (kind === 'bang') void this.icy();
  }
  /** Vòng sóng lan sát đất; nhảy hay bay lên là tránh được. */
  ring(p: THREE.Vector3, max: number, v: number, dmg: number, c: Hue) {
    const F = this.brush.forms, r: Ring = { p: p.clone(), r: 0.6, v, max, dmg, c, f: null, hit: false }, B = [0.80, 0.93, 1.0, 1.02, 0.97, 0.88]; this.rings.push(r); if (F.has('gio')) r.f = F.flow('gio', max / v + 0.1, { rad: B, len: 2.6, rep: [Math.max(4, Math.round(max * 0.42)), 0.7], run: [0.5, -0.6], climb: 2, spin: 0.6, ridge: 0.02, twist: 2, rough: 0.16, layers: [1, 0, 1.05], c, dark: 1.15, ends: [0.06, 0.45], order: 9.5 }, (f, _x) => { const k = clamp(r.r / r.max, 0, 1); f.m.position.copy(r.p); const q = f.u.uRad.value as number[], curl = 1 + 0.8 / Math.max(1, r.r * 0.25); for (let i = 0; i < 6; i++) q[i] = r.r * (1 + (B[i] - 1) * Math.min(1.4, curl) * Math.min(1, 5 / r.r)); f.u.uLen.value = 2.9 * sstep(0, 0.12, k) * (1 - k * 0.35); f.u.uRough.value = 0.9 / Math.max(2, r.r); f.u.uNear.value = 8; f.u.uK.value = 1.3; f.u.uA.value = 1.05 * (1 - sstep(0.62, 1, k)); f.u.uGone.value = sstep(0.45, 1, k) * 0.9; }); // vành khí cuộn mép ra ngoài, lăn sát đất
  }
  /** Luồng sáng từ `a` theo hướng `d`: mảnh trong `late` giây để báo trước rồi mới bùng lên, bám theo người chậm chậm. */
  ray(a: () => THREE.Vector3, d: THREE.Vector3, late: number, live: number, dmg: number, c: Hue, turn = 0.6) {
    const F = this.brush.forms, r: Ray = { a, d: d.clone().normalize(), f: [], w: 0, t: 0, late, live, dmg, c, next: 0, turn, len: 70 }; this.rays.push(r); if (F.has('gio')) r.f = [0, 1].map(i => F.flow('gio', late + live + 0.1, { rad: i ? [0.5, 1, 0.92, 1, 0.94, 1] : [0.35, 1.25, 0.95, 1.05, 0.95, 1.15], len: 1, along: true, rep: [1, i ? 1 : 2], run: [3.4, 0.6], climb: 3, spin: 9, ridge: i ? 0.04 : 0.16, twist: 42, rough: i ? 0.10 : 0.45, layers: i ? [1, 0.55, 0] : [1, 0.72, 1.4], c, hot: i ? [1.5, 1.6, 1.7] : undefined, dark: i ? 1.5 : 0.85, ends: [0.002, 0.01], order: 10.9 + i * 0.1 }, f => { const hot = r.t > r.late; f.m.position.copy(r.a()); F.aim(f.m, r.d); f.m.scale.set(r.w * (i ? 0.42 : 1), 1, r.w * (i ? 0.42 : 1)); f.u.uLen.value = r.len; f.u.uRep.value.x = r.len * 0.17; f.u.uClimb.value = r.len * 0.16; f.u.uTwist.value = r.len * 0.9; f.u.uNear.value = 5; f.u.uK.value = 2; f.u.uA.value = hot ? 1.1 : 0.9; })); // lõi sáng, ngoài là khí lạnh xoắn
  }
  /** Hút người chơi về phía `p`. */
  drag(p: () => THREE.Vector3, t: number, k: number, r: number, c: Hue = [1.9, 0.25, 0.2]) { this.pull = { p, t, k, r, c }; }
  /** Băng trụ đâm lên từ đất, nghiêng mỗi chỗ một kiểu, chung quanh lởm chởm mấy mũi nhỏ; cuối cùng vỡ tan. */
  private frost(z: Zone) { const F = this.brush.forms, a0 = z.p.x * 7 + z.p.z; for (let i = 0; i < 4; i++) { const a = a0 + i * 2.1, R = i ? z.r * (0.62 + 0.25 * Math.random()) : 0, h = z.r * (i ? 0.75 + 0.4 * Math.random() : 1.85), o = new V(z.p.x + Math.cos(a) * R, z.p.y, z.p.z + Math.sin(a) * R), q = new THREE.Quaternion().setFromUnitVectors(UP, new V(Math.cos(a) * (i ? 0.38 : 0.08), 1, Math.sin(a) * (i ? 0.38 : 0.08)).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, a)), late = i * 0.03; F.bit('bang', z.live + 0.1, [0.5, 1.0, 1.5], (b, x) => { const up = 1 - (1 - clamp((b.t - late) / 0.12, 0, 1)) ** 3; b.p.copy(o).setY(o.y - 0.25 - h * (1 - up)); b.q.copy(q); b.s.set(h * 0.95, h, h * 0.95); b.heat = 1.2 * Math.exp(-b.t * 5); b.gone = sstep(0.72, 1, x); }); } }
  /** Dời mọi thứ khi đi vòng quanh thế giới. */
  carry(d: THREE.Vector3) { for (const l of [this.waves, this.tides, this.chops, this.zones, this.rings]) for (const x of l) x.p.add(d); }
  clear() { for (const w of this.waves) w.end(); this.waves = []; this.tides = []; this.chops = []; this.brush.clear(); this.zones = []; this.rings = []; this.rays = []; this.pull = null; }

  step(dt: number) {
    const { fx, sound, player: P, chest } = this.a, B = fx.burst, d = new V(), foot = P.pos.y;
    for (const w of this.waves) {
      w.t += dt; const go = w.v.length() * dt, h = this.a.world.raycast(w.p, d.copy(w.v).normalize(), go + 0.4); w.p.addScaledVector(w.v, dt); w.put(w.p, Math.min(1, w.t * 9) * clamp((1.7 - w.t) / 0.35, 0, 1));
      if (Math.random() < dt * 40) fx.mote(w.p.clone().addScaledVector(w.r, (Math.random() - 0.5) * w.w * 0.8), w.v.clone().multiplyScalar(0.15), 0.16, 0.4, w.c);
      d.subVectors(chest, w.p); const side = d.dot(w.r), f = d.dot(w.v) / (w.v.length() || 1), up = Math.sqrt(Math.max(0, d.lengthSq() - side * side - f * f)); if (!w.hit && Math.abs(side) < w.w * 0.5 && Math.abs(f) < 1 + go && up < 1.15) { w.hit = true; if (this.a.hit(w.dmg, w.p.clone(), 9)) { this.brush.gash(chest.clone(), w.v, w.c, 1.2); w.t = Math.max(w.t, 1.4); } }
      if (h) { B.flash(h.point, 3, w.c, 0.2); fx.puff(h.point, 8, { v: 4, up: 3, size: 0.6, a: 0.25 }); w.t = Math.max(w.t, 1.5); } if (w.t > 1.7) w.end();
    }
    this.waves = this.waves.filter(w => w.t <= 1.7);
    for (const w of this.tides) {
      w.t += dt; w.p.addScaledVector(w.d, w.v * sstep(0, 0.4, w.t) * dt); w.p.y += (this.ground(w.p) - w.p.y) * Math.min(1, dt * 9); w.put(sstep(0, 0.35, w.t) * (1 - sstep(1.9, 2.4, w.t))); this.kick = Math.max(this.kick, 0.10 * clamp(1.3 - w.p.distanceTo(chest) / 30, 0, 1));
      for (let i = 0; i < 2; i++) { const x = (Math.random() - 0.5) * w.w * 0.8, q = w.p.clone().add(new V(-w.d.z * x, 0.3 + Math.random() * 3, w.d.x * x)); fx.mote(q, w.d.clone().multiplyScalar(w.v * 0.6).setY(2 + Math.random() * 5), 0.2, 0.6, w.c); } if (Math.random() < dt * 30) { const x = (Math.random() - 0.5) * w.w * 0.8; fx.puff(w.p.clone().add(new V(-w.d.z * x, 0.2, w.d.x * x)), 2, { v: 4, up: w.sea ? 5 : 3, size: 1.3, a: 0.28, c: w.sea ? [0.88, 0.95, 0.98] : [0.30, 0.04, 0.04] }); }
      d.subVectors(chest, w.p); const f = d.dot(w.d), side = Math.abs(d.x * w.d.z - d.z * w.d.x); if (!w.hit && w.t > 0.25 && w.t < 2.1 && Math.abs(f) < 1.1 + w.v * dt && side < w.w * 0.42 && foot < w.p.y + w.w * 0.20 && foot > w.p.y - 3) { w.hit = true; this.a.hit(w.dmg, w.p.clone(), 14); }
    }
    this.tides = this.tides.filter(w => w.t < 2.4);
    for (const c of this.chops) {
      c.t += dt; if (c.done || c.t < c.late + 0.11) continue; c.done = true; this.kick = Math.max(this.kick, 1.2); d.subVectors(chest, c.p); const f = clamp(d.dot(c.d), 0, c.len), off = Math.hypot(d.x - c.d.x * f, d.z - c.d.z * f), base = this.ground(c.p.clone().addScaledVector(c.d, f).setY(chest.y)); if (off < 1.9 && foot < Math.max(base, c.p.y) + 4) this.a.hit(c.dmg, c.p.clone().addScaledVector(c.d, Math.max(0, f - 1)), 12);
      for (let i = 1; i <= 5; i++) { const q = c.p.clone().addScaledVector(c.d, (c.len * (i - 0.3)) / 5); q.y = this.ground(q.setY(q.y + 2)); if (Math.abs(q.y - c.p.y) < 6) this.brush.crack(q, 2.6 + i * 0.35, c.c); B.flash(q.clone().setY(q.y + 1), 7, c.c, 0.28); fx.puff(q, 14, { v: 7, up: 7, size: 1.4, a: 0.32, life: 1.4 }); if (i % 2) this.brush.pillar('chien', q, 2.2, 7, 0.7); }
    }
    this.chops = this.chops.filter(c => !c.done);
    for (const z of this.zones) {
      const was = z.t; z.t += dt; if (was < z.late) { if (z.hold) { const q = z.hold(); z.p.x = q.x; z.p.z = q.z; z.p.y = z.kind === 'no' ? q.y : this.ground(q) + 0.15; } if (Math.random() < dt * 26) { const a = Math.random() * 6.283; fx.mote(new V(z.p.x + Math.cos(a) * z.r * 0.9, z.p.y, z.p.z + Math.sin(a) * z.r * 0.9), new V(0, 2 + Math.random() * 3, 0), 0.14, 0.7, z.c); } }
      if (was < z.late && z.t >= z.late) {
        this.kick = Math.max(this.kick, 0.35 * clamp(1.3 - z.p.distanceTo(chest) / 40, 0, 1)); sound.thud(clamp(1 - z.p.distanceTo(chest) / 60, 0.1, 0.8)); B.flash(z.p.clone().setY(z.p.y + 1), z.r * (z.kind === 'no' ? 1.5 : 2.2), z.c, 0.22); fx.ring(z.p, z.r * 1.7, undefined, z.c); fx.puff(z.p, 16, { v: z.r * 2.4, up: 5, size: 0.9, a: 0.28, life: 1.1 }); for (let i = 0; i < 18; i++) { const a = Math.random() * 6.283; fx.mote(z.p, new V(Math.cos(a) * z.r * 2, 6 + Math.random() * 14, Math.sin(a) * z.r * 2), 0.22, 0.9, z.c); }
        if (z.kind === 'cot') this.brush.pillar(z.sect, z.p, z.r, 13, 0.95, z.c); if (z.kind === 'tay') this.brush.hand(z.p, z.r, 1.15, z.c); if (z.kind === 'no') this.brush.bloom(z.p, z.r, z.c); if (z.kind === 'cot' || z.kind === 'tay') this.brush.crack(z.p, z.r * 1.05, z.c); if (z.kind === 'bang') this.frost(z); }
      if (z.t >= z.late) {
        const k = (z.t - z.late) / z.live, flat = Math.hypot(chest.x - z.p.x, chest.z - z.p.z), high = z.kind === 'cot' ? 30 : z.kind === 'tay' ? z.r * 2.2 : z.kind === 'bang' ? z.r * 2.1 : z.r; if (!z.hit && k < (z.kind === 'bang' || z.kind === 'tay' ? 0.2 : 0.6)) { const inn = z.kind === 'no' ? chest.distanceTo(z.p) < z.r : flat < z.r * 0.92 && foot > z.p.y - 2 && foot < z.p.y + high; if (inn) { z.hit = true; this.a.hit(z.dmg, z.p.clone().setY(foot), 8); } }
      }
    }
    this.zones = this.zones.filter(z => z.t < z.late + z.live);
    for (const r of this.rings) {
      const was = r.r; r.r += r.v * dt; const k = r.r / r.max, flat = Math.hypot(chest.x - r.p.x, chest.z - r.p.z); if (!r.hit && flat > was - 1 && flat < r.r + 0.6 && foot < r.p.y + 1.7 && foot > r.p.y - 3) { r.hit = true; this.a.hit(r.dmg, r.p, 10); }
      if (Math.random() < dt * 30) { const a = Math.random() * 6.283; fx.puff(new V(r.p.x + Math.cos(a) * r.r, r.p.y, r.p.z + Math.sin(a) * r.r), 2, { v: 2, up: 3, size: 0.7, a: 0.2 }); }
    }
    this.rings = this.rings.filter(r => r.r < r.max);
    for (const r of this.rays) {
      r.t += dt; const a = r.a(), hot = r.t > r.late, k = clamp((r.t - r.late) / r.live, 0, 1), to = d.subVectors(chest, a).normalize(), an = r.d.angleTo(to); if (an > 1e-3) r.d.lerp(to.clone(), Math.min(1, ((hot ? r.turn : r.turn * 3) * dt) / an)).normalize(); const h = this.a.world.raycast(a, r.d, 80), L = h ? h.distance : 80; r.len = mix(r.len, L, Math.min(1, dt * 20));
      r.w = hot ? 0.80 * sstep(0, 0.08, k) * (1 - sstep(0.85, 1, k)) : 0.045;
      if (hot) { const l = clamp(to.subVectors(chest, a).dot(r.d), 0, r.len), off = a.clone().addScaledVector(r.d, l).distanceTo(chest); if (off < 0.95 && (r.next -= dt) <= 0) { r.next = 0.35; this.a.hit(r.dmg, a, 3); } if (h && Math.random() < dt * 40) { B.flash(h.point, 2.5, r.c, 0.15); fx.puff(h.point, 3, { v: 4, up: 3, size: 0.6, a: 0.25 }); } this.kick = Math.max(this.kick, 0.06); }
    }
    this.rays = this.rays.filter(r => r.t < r.late + r.live);
    if (this.pull) { const q = this.pull, p = q.p(); d.subVectors(p, P.pos); const l = d.length(); if (l < q.r && l > 1.5 && P.dash <= 0) P.vel.addScaledVector(d.divideScalar(l), q.k * dt * (P.mode === 'ground' ? 1.6 : 1)); for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, r = 5 + Math.random() * q.r * 0.6, s = p.clone().add(new V(Math.cos(a) * r, Math.random() * 5, Math.sin(a) * r)); fx.mote(s, p.clone().sub(s).multiplyScalar(1.3), 0.16, 0.7, q.c); } if ((q.t -= dt) <= 0) this.pull = null; }
  }
}
