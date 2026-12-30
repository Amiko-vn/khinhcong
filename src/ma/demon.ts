import * as THREE from 'three';
import { uTime } from '../core/shading';
import { U } from '../world/plant';
import { clamp, damp, sstep } from '../core/noise';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import { Echo, one, paint } from '../player/echo';
import type { Character } from '../player/character';
import { Foe, type Arena } from '../beast/foe';
import type { Perils } from './perils';

const V = THREE.Vector3, UP = new V(0, 1, 0);
/** Tâm Ma. `hp`: khí huyết tính theo sức đánh của người chơi; `bite`: mỗi đòn lấy mấy phần khí huyết; `far`: giữ khoảng cách; `dash`: lướt xuyên qua người nhanh cỡ nào. */
export const DEMON = { hp: 720, bite: 0.10, far: 11, dash: 92 };
/** Kẻ mang hình người chơi ở đạo cuối: Tâm Ma đen tím, hay Thiên Đạo Hoá Thân sáng rực. `base`: màu thân; `eye`: màu mắt; `hp`, `bite`: khoẻ và đánh đau gấp mấy Tâm Ma. */
export interface Guise { name: string; title: string; say: string; hue: Hue; base: Hue; eye: Hue; hp: number; bite: number }
export const GUISES: Record<'tamma' | 'thiendao', Guise> = {
  tamma: { name: 'Tâm Ma', title: 'Bóng tối của chính đạo hữu', say: 'Ta là mọi nỗi sợ ngươi từng nuốt xuống. Bước qua ta, hoặc ở lại đây mãi mãi.', hue: [1.35, 0.30, 1.9], base: [0.016, 0.009, 0.026], eye: [3.4, 0.35, 0.55], hp: 1, bite: 1 },
  thiendao: { name: 'Thiên Đạo Hoá Thân', title: 'Ý chí của trời đất', say: 'Vạn cổ đến nay chưa ai được đứng trên trời. Ngươi cũng không.', hue: [2.3, 1.45, 0.70], base: [0.50, 0.44, 0.34], eye: [3.2, 3.0, 2.6], hp: 1.45, bite: 1.15 },
};
type Act = 'xuyen' | 'kiemkhi' | 'amkhi' | 'vay' | 'an';
const FRAG = `uniform float uTime, uA, uRage; uniform vec3 uC, uBase, uIris, uEyeL, uEyeR; uniform sampler2D uNoise;
  void main(){ vec3 N = normalize(vN), E = normalize(vE); if (dot(N, E) < 0.0) N = -N; float f = 1.0 - dot(N, E), a = texture2D(uNoise, vec2(vW.x + vW.z, vW.y * 1.4) * 0.21 + vec2(0.0, -uTime * 0.21)).b, b = texture2D(uNoise, vec2(vW.x - vW.z, vW.y) * 0.34 + uTime * 0.09).b, vein = smoothstep(0.05, 0.0, abs(a - b)); float w = texture2D(uNoise, vec2(vW.x + vW.z * 0.7, vW.y) * 0.9 + vec2(0.0, -uTime * 0.5)).b, cut = uA * 1.5 - (a * 0.35 + w * 0.75) * 1.1 + 0.05; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (cut < 0.0 || smoothstep(1.6, 3.6, length(vE)) < j) discard;
    float l = 0.5 + 0.5 * dot(N, normalize(vec3(0.4, 0.8, 0.3))); vec3 c = uBase * (0.5 + l * 2.2) + uC * (pow(f, 3.0) * 1.15 + vein * (0.10 + 0.30 * uRage)) + uC * 2.0 * smoothstep(0.10, 0.0, cut) * step(uA, 0.98);
    float e = min(distance(vW, uEyeL), distance(vW, uEyeR)); c += uIris * (smoothstep(0.011, 0.004, e) + 0.16 * exp(-e * 60.0)); gl_FragColor = vec4(c, 1.0); }`;
interface Shade { e: Echo; u: Record<string, { value: any }>; p: THREE.Vector3; yaw: number; a: number; want: number }

/** Đạo cuối của thiên kiếp lên Luyện Hư: bóng đen mang đúng hình người chơi, bắt chước từng động tác, lướt xuyên qua người. Còn nửa khí huyết thì phân thân. */
export class Demon extends Foe {
  readonly name: string; private hue: Hue; private k = 1; readonly group = new THREE.Group(); private shades: Shade[] = []; private yaw = 0; private act: Act | null = null; private last: Act | null = null; private n = 0; private tick = 0; private aim = new V(); private hits = false; private orbit = 1; private raged = false; private L = new V(); private R = new V(); private head: THREE.Matrix4;
  constructor(private hero: Character, a: Arena, private perils: Perils, life: () => number, might: number, look: Guise = GUISES.tamma) {
    super({ kind: 'ma', at: [0, 0, 0], realm: 4, gain: 0, back: 0 }, new V(), a); this.life = life; this.name = look.name; this.hue = look.hue; this.k = look.bite; const sk = hero.likeness.skins[0].skeleton; this.head = sk.boneInverses[(sk.bones as THREE.Object3D[]).indexOf(hero.skull)] ?? new THREE.Matrix4();
    for (let i = 0; i < 3; i++) { const u = { uTime, uNoise: U.uNoise, uA: { value: 0 }, uRage: { value: 0 }, uC: { value: new THREE.Color(...this.hue) }, uBase: { value: new V(...look.base) }, uIris: { value: new V(...look.eye) }, uEyeL: { value: new V() }, uEyeR: { value: new V() } }, e = new Echo(hero, one(() => paint(u, FRAG, {})), true, 2); e.group.visible = false; this.group.add(e.group); this.shades.push({ e, u, p: new V(), yaw: 0, a: 0, want: 0 }); }
    this.scale(DEMON.hp * look.hp * might, 1); this.hp = this.max; this.angry = true; const P = a.player, f = P.yaw; this.pos.copy(P.pos).add(new V(Math.sin(f) * 9, 0.4, Math.cos(f) * 9)); this.yaw = f + Math.PI; this.shades[0].want = 1; this.go('hien', 2.2); const B = a.fx.burst, h = this.heart; B.flash(h, 10, this.hue, 0.7); B.rune(this.pos.clone(), UP, 6, this.hue, 2.4, -0.8); a.fx.puff(h, 50, { v: 6, up: 3, size: 1.5, a: 0.5, life: 1.8, c: [0.05, 0.03, 0.08] }); a.sound.roar(0.8); a.sound.thunder(0.8, 0.1);
  }
  private life: () => number;
  private dmg(k = 1) { return DEMON.bite * this.k * k * this.life(); }
  balls(): [THREE.Vector3, number, number][] { const p = this.pos; return [[new V(p.x, p.y + 1.1, p.z), 0.75, 1], [new V(p.x, p.y + 1.65, p.z), 0.3, 1.3]]; }
  calm() {}
  private face(k: number) { const d = this.a.chest, y = Math.atan2(d.x - this.pos.x, d.z - this.pos.z); this.yaw += Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw)) * k; this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  /** Chỗ mỗi phân thân đứng: chia đều quanh người chơi. */
  private flank(i: number) { const c = this.a.chest, d = this.pos.clone().sub(c), a = Math.atan2(d.x, d.z) + (i === 1 ? 2.09 : -2.09), r = clamp(Math.hypot(d.x, d.z), 7, 15); return new V(c.x + Math.sin(a) * r, this.pos.y, c.z + Math.cos(a) * r); }
  think(dt: number) {
    this.t += dt; const P = this.a.player, c = this.a.chest, d = this.heart.distanceTo(c), B = this.a.fx.burst, me = this.shades[0], want = new V(); this.danger = this.state === 'lay';
    if (this.dead) { this.vel.multiplyScalar(1 - 3 * dt); for (const s of this.shades) s.want = 0; if (Math.random() < dt * 60) this.a.fx.mote(this.heart.add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.6)), new V(Math.random() - 0.5, 2 + Math.random() * 5, Math.random() - 0.5), 0.2, 1.4, [1.9, 1.6, 2.4]); if (this.t > 2) this.gone = true; return; }
    if (!this.raged && this.hp < this.max * 0.5) { this.raged = true; for (const [i, s] of this.shades.entries()) if (i) { s.want = 1; s.p.copy(this.pos); } B.flash(this.heart, 14, this.hue, 0.5); this.a.sound.roar(1); this.perils.ring(this.pos.clone(), 22, 20, this.dmg(0.6), this.hue); this.go('luon', 0.9); this.act = null; }
    for (const [i, s] of this.shades.entries()) if (i && s.want) { s.p.lerp(this.flank(i), damp(5, dt)); s.yaw = Math.atan2(c.x - s.p.x, c.z - s.p.z); }
    switch (this.state) {
      case 'hien': this.face(damp(6, dt)); if (this.t > this.wait) this.go('luon', 0.2); break;
      case 'luon': { // lượn quanh, giữ đúng tầm, bay cao thấp theo người
        this.face(damp(9, dt)); const to = c.clone().sub(this.heart), l = to.length() || 1, side = new V(this.dir.z, 0, -this.dir.x); want.copy(to).divideScalar(l).multiplyScalar(clamp((l - DEMON.far) * 2.4, -16, 60)).addScaledVector(side, this.orbit * 8).addScaledVector(P.vel, l > 16 ? 0.95 : 0.6); want.y += (c.y - this.pos.y - 1) * 2; this.steer(want, 5, dt, 0.5); if (Math.random() < dt * 0.5) this.orbit *= -1;
        if (this.t > this.wait && d < 60) { const all: Act[] = ['xuyen', 'xuyen', 'kiemkhi', 'amkhi', 'vay', 'an'], ok = all.filter(a => a !== this.last); this.act = this.last = ok[Math.floor(Math.random() * ok.length)]; this.n = 0; this.tick = 0; this.hits = false; if (this.act === 'an') { me.want = 0; this.a.fx.puff(this.heart, 14, { v: 3, size: 0.9, a: 0.4, c: [0.05, 0.03, 0.08] }); } this.go('lay', (this.act === 'xuyen' ? 0.62 : this.act === 'an' ? 0.75 : 0.5) * (this.raged ? 0.85 : 1)); this.a.sound.charge(this.wait); if (this.act === 'xuyen') this.mark(); } break; }
      case 'lay': this.face(damp(this.act === 'xuyen' ? 14 : 8, dt)); want.copy(P.vel).multiplyScalar(0.7); this.steer(want, 6, dt, 0.4); if (this.t > this.wait) { this.go('danh'); if (this.act === 'xuyen') this.launch(); if (this.act === 'an') { const f = P.yaw, q = new V(c.x - Math.sin(f) * 3.4, P.pos.y, c.z - Math.cos(f) * 3.4), h = this.a.world.raycast(c, q.clone().setY(c.y).sub(c).normalize(), 3.8); if (h) q.copy(P.pos); this.pos.copy(q); this.vel.copy(P.vel).multiplyScalar(0.8); this.face(1); me.want = 1; me.a = 0.5; B.flash(this.heart, 6, this.hue, 0.25); } } break;
      case 'danh': this.strike(dt, c, P.vel); break;
      case 'choang': this.vel.multiplyScalar(1 - 4 * dt); this.pos.addScaledVector(this.vel, dt); if (this.t > this.wait) this.go('luon', 0.3); break;
    }
  }
  /** Vệt sáng mảnh chỉ đường nó sắp lao qua. */
  private mark() { const P = this.a.player; this.perils.ray(() => this.heart, this.a.chest.clone().sub(this.heart), this.wait + 0.02, 0.02, 0, this.hue, 0); void P; }
  private launch() { const c = this.a.chest.clone().addScaledVector(this.a.player.vel, 0.12); this.aim.subVectors(c, this.heart).normalize(); this.vel.copy(this.aim).multiplyScalar(DEMON.dash); this.hits = false; this.tick = (this.heart.distanceTo(c) + 13) / DEMON.dash; this.a.sound.whoosh(1); this.yaw = Math.atan2(this.aim.x, this.aim.z); this.a.fx.burst.slash(this.heart, 6, this.hue, 0.25); }
  private done(rest: number) { this.act = null; this.go('luon', rest * (this.raged ? 0.6 : 1)); }
  private strike(dt: number, c: THREE.Vector3, v: THREE.Vector3) {
    const B = this.a.fx.burst, all = this.shades.filter(s => s.want > 0), from = (s: Shade) => new V(s.p.x, s.p.y + 1.2, s.p.z); this.shades[0].p.copy(this.pos);
    if (this.act === 'xuyen') {
      const was = this.heart, sp = this.vel.length(), h = this.a.world.raycast(was, this.aim, sp * dt + 0.8); if (h) this.tick = 0; else this.pos.addScaledVector(this.vel, dt); const now = this.heart, s = now.clone().sub(was), k = clamp(c.clone().sub(was).dot(s) / (s.lengthSq() || 1), 0, 1); if (!this.hits && was.addScaledVector(s, k).distanceTo(c) < 1.5) { this.hits = true; if (this.a.hit(this.dmg(1.2), now, 12)) B.slash(c.clone(), 7, this.hue, 0.35); }
      for (let i = 0; i < 3; i++) this.a.fx.mote(now.clone().add(new V((Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 1.2)), this.aim.clone().multiplyScalar(6), 0.18, 0.5, this.hue); if ((this.tick -= dt) <= 0) { this.vel.multiplyScalar(0.08); this.n++; if (this.n < (this.raged ? 3 : 2)) { this.go('lay', 0.42); this.a.sound.charge(0.4); this.mark(); } else this.done(1.1); } return;
    }
    this.face(damp(6, dt)); this.steer(v.clone().multiplyScalar(0.6), 5, dt, 0.4); const lead = (s: Shade, sp: number) => c.clone().addScaledVector(v, Math.min(0.6, s.p.distanceTo(c) / sp) * 0.7).sub(from(s)).normalize();
    if (this.act === 'kiemkhi' && (this.tick -= dt) <= 0) { this.tick = 0.26; for (const [i, s] of all.entries()) if (!i || this.n % 2 === i % 2) { const q = lead(s, 40); this.perils.wave(from(s).addScaledVector(q, 1.2), q, 5.5, 40, this.dmg(0.8), this.hue, [0.5, -0.5, 1.45, 0][this.n % 4]); } this.a.sound.whoosh(0.8); if (++this.n > 3) this.done(1); }
    if (this.act === 'amkhi' && (this.tick -= dt) <= 0) { this.tick = 0.4; for (const s of all) { const q = lead(s, 30), m = all.length > 1 ? 2 : 3; for (let i = -m; i <= m; i++) this.a.shots.fire('am', from(s).addScaledVector(q, 1), q.clone().applyAxisAngle(UP, i * 0.16 + (this.n % 2) * 0.08).multiplyScalar(30), this.dmg(0.5)); } if (++this.n > (this.raged ? 1 : 2)) this.done(1.1); }
    if (this.act === 'vay' && (this.tick -= dt) <= 0) { this.tick = 0.34; const q = c.clone().addScaledVector(v, 0.75); this.perils.zone('no', q, 4.4, 0.8, this.dmg(1), this.hue); if (++this.n > (this.raged ? 5 : 3)) this.done(1.2); }
    if (this.act === 'an' && this.t > 0.34 && !this.hits) { this.hits = true; const q = c.clone().sub(this.heart), l = q.length(); B.slash(this.heart.addScaledVector(this.dir, 1.2), 8, this.hue, 0.3); this.a.sound.whoosh(1); if (l < 4.6) this.a.hit(this.dmg(1.3), this.heart, 12); } if (this.act === 'an' && this.t > 0.7) this.done(0.9);
  }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) { this.shades[0].u.uRage.value = 2; if ((kind === 5 || kind > 7) && this.state !== 'hien') { this.vel.copy(dir).multiplyScalar(12); this.act = null; this.go('choang', kind > 7 ? 1.3 : 0.8); this.shades[0].want = 1; } }
  protected fall() { const h = this.heart, B = this.a.fx.burst; this.perils.clear(); this.a.shots.clear(); B.flash(h, 22, [1.9, 1.7, 2.4], 0.6); B.pillar(this.pos.clone(), 120, 12, [1.5, 1.2, 2.4], 1.8); this.a.sound.roar(1); this.a.sound.thunder(1, 0.1); }
  /** Gọi sau khi người chơi đã đặt tư thế xong ở khung này. */
  show(dt: number, _near: boolean) {
    const P = this.a.player, sk = this.hero.skull.matrixWorld, H = new THREE.Matrix4().multiplyMatrices(sk, this.head), l = this.L.set(0.0255, 1.6237, 0.088).applyMatrix4(H), r = this.R.set(-0.0255, 1.6237, 0.088).applyMatrix4(H); this.shades[0].p.copy(this.pos); this.shades[0].yaw = this.yaw;
    for (const s of this.shades) { s.a += (s.want - s.a) * damp(this.dead ? 1.6 : 9, dt); s.e.group.visible = s.a > 0.02; if (!s.e.group.visible) continue; s.e.take(); const m = s.e.group.matrix.makeTranslation(s.p.x, s.p.y, s.p.z).multiply(new THREE.Matrix4().makeRotationY(s.yaw - P.yaw)).multiply(new THREE.Matrix4().makeTranslation(-P.pos.x, -P.pos.y, -P.pos.z)); s.e.group.matrixWorldNeedsUpdate = true; s.u.uA.value = Math.min(1, s.a * 1.02); s.u.uRage.value += ((this.raged ? 0.7 : 0.1) - s.u.uRage.value) * damp(6, dt); s.u.uEyeL.value.copy(l).applyMatrix4(m); s.u.uEyeR.value.copy(r).applyMatrix4(m); if (!this.dead && Math.random() < dt * 34) this.a.fx.puff(new V(s.p.x + (Math.random() - 0.5) * 0.8, s.p.y + Math.random() * 1.6, s.p.z + (Math.random() - 0.5) * 0.8), 1, { v: 0.6, up: 1.4, size: 0.5, a: 0.34, life: 0.9, c: [0.05, 0.03, 0.08] }); }
  }
  get bow() { return sstep(0, 1, this.t); }
}
