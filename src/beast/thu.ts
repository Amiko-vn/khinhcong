import * as THREE from 'three';
import { clamp, damp, mix } from '../core/noise';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import { Foe, type Arena, type Lair } from './foe';
import { Quad, type Breed, type QuadArt } from './quad';
import { Presence, type Soul } from './aura';
import { seaAt } from '../world/wild/regions';
import type { Rite } from './feats';

const V = THREE.Vector3, DOWN = new V(0, -1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** U Minh Hổ. `see`: phát hiện từ xa bao nhiêu; `leash`: đuổi xa ổ bao nhiêu thì bỏ; `aim`: thu mình mấy giây trước khi vồ; `leap`: tốc độ vồ; `claw`, `swipe`, `flame`: sát thương vồ, tát, quỷ hoả; `rest`: vồ hụt thì đứng thở mấy giây. */
export const HO = { hp: 170, see: 36, leash: 120, aim: 0.8, leap: 26, claw: 24, swipe: 15, flame: 9, rest: 1.5 };
/** Cửu Vĩ Yêu Hồ. `fire`: sát thương mỗi đốm hồ hoả, `bite`: cú táp lúc hiện ra sau lưng; `blink`: chưa tới mấy giây thì chưa độn hình lại được. */
export const LY = { hp: 150, see: 40, leash: 130, fire: 8, bite: 18, blink: 2.6, rest: 1.4 };

export const BREED: Record<'ho' | 'ly' | 'loc' | 'lan' | 'lang' | 'hung' | 'nguu' | 'quy' | 'vien' | 'nghe' | 'bho' | 'tho' | 'hvu', Breed> = {
  ho: { fur: { k: 0.5, mask: '1.0' }, size: 3.3, light: 1.75, walk: 3.4, run: 9, lift: 0.17, sway: 1.1, flex: 0.20, bow: 0.10, soft: 0.02, tone: 'vec3(0.2, 1.3, 1.6)', rough: 0.62, shine: 'vec3(0.10, 1.05, 1.35) * smoothstep(0.20, 0.62, c.b - c.r) * (0.75 + 0.45 * sin(uTime * 2.6))' },
  ly: { fur: { k: 0.45, mask: '1.0' }, size: 3.0, light: 0.92, walk: 3.0, run: 8, lift: 0.18, sway: 0.7, flex: 0.18, bow: 0.10, soft: 0.10, tone: 'vec3(2.0, 0.55, 0.16)', rough: 0.92, shine: 'vec3(1.6, 0.42, 0.06) * smoothstep(0.62, 0.95, c.r) * smoothstep(0.35, 0.75, c.r - c.b) * (0.16 + 0.10 * sin(uTime * 2.2))' },
  loc: { fur: { k: 0.6, mask: 'smoothstep(0.05, 0.12, vAt.y)' }, hoof: true, size: 1.95, light: 0.84, walk: 2.8, run: 8, lift: 0.20, sway: 0.5, flex: 0.10, bow: 0.02, soft: 0.06, tone: 'vec3(0.7, 1.5, 1.4)', rough: 0.55, shine: 'vec3(1.3, 0.85, 0.25) * smoothstep(0.42, 0.75, c.r) * smoothstep(0.22, 0.45, c.r - c.b) * (0.30 + 0.12 * sin(uTime * 1.8))' },
  lan: { hoof: true, size: 2.15, light: 1.05, walk: 3.0, run: 8.5, lift: 0.19, sway: 0.6, flex: 0.12, bow: 0.04, soft: 0.07, tone: 'vec3(1.9, 1.0, 0.25)', rough: 0.42, shine: 'vec3(1.7, 0.62, 0.10) * smoothstep(0.50, 0.85, c.r) * smoothstep(0.38, 0.70, c.r - c.b) * (0.45 + 0.20 * sin(uTime * 2.4))' },
  lang: { fur: { k: 0.55, mask: '1.0' }, size: 3.1, light: 1.1, walk: 3.4, run: 9.5, lift: 0.18, sway: 0.8, flag: 1, flex: 0.20, bow: 0.10, soft: 0.05, tone: 'vec3(2.0, 0.12, 0.10)', rough: 0.85, shine: 'vec3(1.9, 0.06, 0.05) * smoothstep(0.30, 0.62, c.r) * smoothstep(0.22, 0.45, c.r - c.b) * (0.8 + 0.4 * sin(uTime * 2.3))' },
  hung: { fur: { k: 0.5, mask: 'smoothstep(1.55, 1.25, c.b / max(c.r, 0.02))' }, size: 5.4, light: 0.92, walk: 3.4, run: 9, lift: 0.13, sway: 0.4, flex: 0.13, bow: 0.06, soft: 0.02, tone: 'vec3(0.5, 1.3, 2.0)', rough: 0.72, shine: 'vec3(0.10, 0.55, 1.10) * smoothstep(0.14, 0.42, c.b - c.r) * (0.5 + 0.2 * sin(uTime * 1.3 + vAt.z * 6.0))' },
  nguu: { hoof: true, size: 4.6, light: 2.1, walk: 3.4, run: 9.5, lift: 0.16, sway: 0.9, flex: 0.11, bow: 0.05, soft: 0.04, tone: 'vec3(1.1, 0.45, 2.2)', rough: 0.52, shine: 'vec3(1.0, 0.28, 2.3) * smoothstep(0.24, 0.55, c.b) * smoothstep(0.10, 0.28, c.b - c.g) * (0.7 + 0.5 * sin(uTime * 7.0) * sin(uTime * 3.1))' },
  quy: { size: 6.4, light: 1.55, walk: 3.0, run: 7.5, lift: 0.10, sway: 0.35, flex: 0.02, bow: 0, soft: 0, belly: 0.2, tone: 'vec3(0.5, 1.6, 0.7)', rough: 0.74, shine: 'vec3(0.12, 0.95, 0.42) * smoothstep(0.06, 0.24, c.g - c.r) * smoothstep(0.02, 0.12, c.g - c.b * 0.9) * (0.35 + 0.20 * sin(uTime * 1.1 + vMapUv.y * 26.0))' },
  vien: { fur: { k: 0.55, mask: 'smoothstep(0.16, 0.34, c.g)' }, size: 4.7, light: 1, walk: 3.0, run: 8, lift: 0.14, sway: 0.1, flex: 0.14, bow: 0.02, soft: 0.03, stand: 0.55, lie: 0.36, tone: 'vec3(0.7, 1.3, 2.0)', rough: 0.78, shine: 'vec3(0.0)' },
  nghe: { fur: { k: 0.4, mask: 'smoothstep(0.55, 0.30, c.g - c.r + 0.4)' }, size: 4.9, light: 1, walk: 3.2, run: 9, lift: 0.17, sway: 0.9, flag: 0.4, lie: 0.40, flex: 0.17, bow: 0.06, soft: 0.05, tone: 'vec3(2.0, 1.25, 0.35)', rough: 0.5, shine: 'vec3(1.5, 0.85, 0.16) * smoothstep(0.55, 0.9, c.r) * smoothstep(0.30, 0.55, c.r - c.b) * (0.25 + 0.12 * sin(uTime * 2.0 + vAt.y * 9.0))' },
  // ba linh thú bốn chân theo chủ: Bạch Hổ, Cửu Vĩ Thiên Hồ, Huyền Vũ
  bho: { fur: { k: 0.5, mask: 'smoothstep(1.5, 1.2, c.r / max(c.b, 0.02))' }, size: 2.9, light: 1.0, walk: 3.3, run: 9, lift: 0.17, sway: 1.1, flex: 0.20, bow: 0.10, soft: 0.02, tone: 'vec3(1.3, 1.6, 2.0)', rough: 0.60, shine: 'vec3(0.35, 0.95, 1.5) * smoothstep(0.18, 0.5, c.b - c.r) * (0.7 + 0.35 * sin(uTime * 2.4))' },
  tho: { fur: { k: 0.5, mask: '1.0' }, size: 2.7, light: 0.95, walk: 3.0, run: 8.4, lift: 0.18, sway: 0.7, flex: 0.18, bow: 0.10, soft: 0.10, tone: 'vec3(1.5, 1.2, 2.2)', rough: 0.85, shine: 'mix(vec3(1.25, 0.50, 0.85), vec3(0.65, 0.35, 1.45), smoothstep(0.40, 0.58, length(vAt - vec3(0.01, 0.37, -0.10)))) * smoothstep(0.34, 0.60, length(vAt - vec3(0.01, 0.37, -0.10))) * step(vAt.z, -0.13) * (0.32 + 0.16 * sin(uTime * 1.7 + vAt.x * 9.0 + vAt.y * 6.0))' },
  hvu: { howl: 0.5, size: 3.4, light: 1.1, walk: 2.6, run: 7.5, lift: 0.11, sway: 0.35, flex: 0.02, bow: 0, soft: 0, belly: 0.2, tone: 'vec3(0.4, 1.5, 1.6)', rough: 0.55, shine: 'vec3(0.10, 0.85, 0.95) * smoothstep(0.05, 0.22, c.b - c.r) * (0.28 + 0.2 * sin(uTime * 1.2 + vMapUv.y * 22.0))' },
};

/** Điệu bộ lúc thảnh thơi: đánh hơi, ngáp, vươn vai, tru, cào đất, nằm, đấm ngực, ngó nghiêng. */
export type Mood = 'hit' | 'ngap' | 'vuon' | 'tru' | 'cao' | 'nam' | 'dam' | 'ngo';

/** Phần chung của thú bốn chân biết đánh nhau: chạy trên đất, người ở trên cao thì đạp mây mà đuổi. */
export abstract class Thu extends Foe {
  protected q: Quad; protected yaw = Math.random() * 6.28; protected fly = 0; protected spd = 0; private up = 0; private cloud = 0; protected spot = new V(); protected hop = 0; /** Đuổi trên không thì đứng trên kiếm chứ không đạp mây. */ protected ride = false; abstract readonly hue: Hue;
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: QuadArt, protected breed: Breed) { super(lair, home, a); this.q = new Quad(art, breed); this.pos.copy(home); this.pos.y = this.floor(home); this.spot.copy(this.pos); }
  get group() { return this.q.group; } get body() { return this.q; } get maw() { return this.q.mouth.clone(); } get girth() { return this.breed.size; } get facing() { return this.yaw; }
  protected floor(p: THREE.Vector3) { const h = this.a.world.raycast(new V(p.x, p.y + 3, p.z), DOWN, 60); return h ? Math.max(seaAt(p.x, p.z) + 0.25, h.point.y) : 0.25; }
  balls(): [THREE.Vector3, number, number][] { const s = this.breed.size; if (!this.q.group.visible) { const c = this.pos.clone().setY(this.pos.y + s * 0.75); return [[c, s * 0.6, 1]]; } return [[this.q.at(2), s * 0.46, 1], [this.q.at(5), s * 0.24, 1.5], [this.q.at(0), s * 0.44, 1]]; }
  /** Đi theo vận tốc `want` (mặt ngang). `chase`: đang đuổi người ở độ cao này; để trống thì bám đất. */
  protected run(want: THREE.Vector3, turn: number, dt: number, chase: number | null = null, face: number | null = null) {
    const w = this.a.world, h = want.clone().setY(0), sp = h.length(); this.vel.x = mix(this.vel.x, h.x, damp(turn, dt)); this.vel.z = mix(this.vel.z, h.z, damp(turn, dt)); const v = Math.hypot(this.vel.x, this.vel.z), d = new V(this.vel.x, 0, this.vel.z).divideScalar(v || 1), g = this.floor(this.pos); this.hop = Math.max(0, this.hop - dt);
    if (v > 0.5) { const f = w.raycast(new V(this.pos.x, this.pos.y + this.breed.size * 0.55, this.pos.z), d, 1.6 + v * 0.22); if (f && f.normal.y < 0.6) { const n = f.normal.clone().setY(0).normalize(); if (n.dot(d) > 0) n.negate(); const k = this.vel.x * n.x + this.vel.z * n.z; if (k < 0) { this.vel.x -= n.x * k * 1.05; this.vel.z -= n.z * k * 1.05; } if (chase !== null) this.hop = 0.8; } } // gặp vách thì trượt dọc theo; đang đuổi thì nhún qua
    const high = chase !== null && (chase - g > (this.fly ? 2.6 : 5) || this.hop > 0), ahead = v > 1 && !high ? this.floor(this.pos.clone().addScaledVector(d, 2.4)) : g; if (chase === null && g - ahead > 3.5) { this.vel.x = this.vel.z = 0; } // không lao xuống vực lúc đi dạo
    this.fly = high ? 1 : this.pos.y - g > 1.2 && this.fly ? this.fly : 0; this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; const g2 = this.floor(this.pos), on = (y: number) => (y >= g2 ? y : Math.min(g2, this.pos.y + 24 * dt)); // chân chạm bậc đá, cột đèn thì nhún lên dần chứ không nhảy phắt
    if (this.fly) { const y = Math.max(g2 + (this.hop > 0 ? 3 : 0), high ? chase! : g2); this.up = mix(this.up, clamp((y - this.pos.y) * 2.6, -16, 13), damp(5, dt)); this.pos.y = on(this.pos.y + this.up * dt); this.puffs(dt); } else if (this.pos.y > g2 + 0.35) { this.up -= 26 * dt; this.pos.y = on(this.pos.y + this.up * dt); } else { this.up = 0; this.pos.y = Math.min(mix(this.pos.y, g2, damp(14, dt)), this.pos.y + 24 * dt); }
    const to = face ?? (v > 0.4 && sp > 0.1 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw); this.face(to, dt, face === null ? 5 : 8); this.spd = v; this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
  protected face(to: number, dt: number, k: number) { const d = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)); this.yaw += clamp(d * damp(k, dt), -7 * dt, 7 * dt); }
  /** Mây dưới móng lúc chạy trên không. */
  private puffs(dt: number) { this.cloud -= dt; if (this.cloud > 0) return; this.cloud = 0.05; const c = this.hue; this.a.fx.puff(this.pos.clone().add(new V(rnd(-0.6, 0.6), 0, rnd(-0.6, 0.6))), 2, { v: 1, up: 0.4, size: 0.9, a: 0.28, life: 0.9, c: [0.35 + c[0] * 0.3, 0.35 + c[1] * 0.3, 0.35 + c[2] * 0.3] }); this.a.fx.mote(this.pos.clone(), new V(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)), 0.12, 0.6, c); }
  protected yawTo(p: THREE.Vector3) { return Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
  /** Những điệu bộ lúc thảnh thơi của loài này. */ protected readonly moods: Mood[] = ['hit', 'ngap', 'vuon', 'ngo']; private mood: Mood | null = null; private moodT = 0; private gaze = new V();
  /** Lúc dừng chân thì làm gì cho có hồn: đánh hơi, ngáp, vươn vai, tru, cào đất, ngó nghiêng; `u` chạy từ 0 tới 1. */
  private whim(u: number) {
    const A = this.q.act, m = this.mood, on = (a: number, b: number, c: number, d: number) => clamp((u - a) / (b - a), 0, 1) * clamp((d - u) / (d - c), 0, 1), k = on(0.06, 0.2, 0.8, 0.94);
    if (m === 'hit') { A.graze = Math.max(A.graze, k * (0.55 + 0.25 * Math.sin(u * 26))); } else if (m === 'ngap') { A.roar = on(0.3, 0.45, 0.58, 0.72) * 0.52; A.howl = on(0.25, 0.42, 0.55, 0.75) * 0.16; A.crouch = on(0.25, 0.45, 0.6, 0.8) * 0.2; } else if (m === 'vuon') { A.crouch = on(0.15, 0.35, 0.55, 0.7) * 0.95; A.roar = on(0.38, 0.45, 0.55, 0.62) * 0.35; A.rear = on(0.68, 0.76, 0.84, 0.92) * 0.10; }
    else if (m === 'tru') { A.howl = on(0.2, 0.32, 0.68, 0.8); } else if (m === 'cao') { A.paw = k; A.butt = k * 0.3; } else if (m === 'nam') { A.lie = k; } else if (m === 'dam') { A.beat = on(0.3, 0.38, 0.6, 0.66) * 0.8; A.rear = on(0.25, 0.35, 0.62, 0.7) * 0.15; }
    else if (m === 'ngo') { const a = this.yaw + Math.sin(u * 9) * 1.1, y = Math.sin(u * 5 + 1) * 1.2; this.q.look = this.gaze.set(this.pos.x + Math.sin(a) * 14, this.pos.y + this.breed.size * 0.7 + y, this.pos.z + Math.cos(a) * 14); }
  }
  /** Đi dạo quanh ổ, thỉnh thoảng dừng. */
  protected roam(dt: number, pace: number, r: number) { this.q.look = null; if (this.mood && this.spd < 0.5) this.whim(clamp((this.moodT += dt) / Math.max(1, this.wait), 0, 1)); if (this.t > this.wait) { this.t = 0; this.mood = null; if (Math.random() < 0.5) { this.wait = rnd(4, 7.5); this.spot.copy(this.pos); this.moodT = 0; this.mood = this.moods[Math.floor(Math.random() * this.moods.length)]; } else { const a = Math.random() * 6.283, k = r * Math.sqrt(Math.random()); this.spot.copy(this.home).add(new V(Math.cos(a) * k, 0, Math.sin(a) * k)); this.wait = this.spot.distanceTo(this.pos) / pace + 1; } } const d = this.spot.clone().sub(this.pos).setY(0), l = d.length(); this.run(l > 1 ? d.multiplyScalar(pace / l) : d.set(0, 0, 0), 2.5, dt); }
  protected quiet() { const A = this.q.act; A.crouch = A.rear = A.graze = A.roar = A.lie = A.leap = A.swipe = A.howl = A.butt = A.paw = A.tuck = A.beat = A.heave = 0; }
  /** Đứng trụ một chỗ mà diễn tuyệt kỹ, mặt hướng về người chơi. */
  protected stance(dt: number, r: Rite, t: number) { const p = this.a.chest; this.quiet(); this.q.look = p; r.act(t, this.q.act); this.run(new V(), 6, dt, this.fly ? p.y - 1.1 : null, this.yawTo(p)); this.settle(dt, 1); }
  private aura: Presence | null = null;
  show(dt: number, near: boolean) { this.q.group.visible = near; if (!near) return; const ride = this.ride && this.fly > 0; this.q.act.air = ride ? 0 : this.fly; const d = this.pos.distanceTo(this.a.chest); this.q.pose(dt, this.pos, this.yaw, ride ? 0 : this.spd, d < 70 && !ride ? this.a.world : null); (this.aura ??= new Presence(this.a.fx, this.lair.kind as Soul)).update(dt, this.q, d) && this.blare(this.breed.size * 1.25, this.hue, 2); this.tread(d); }
  /** Bụi dưới chân mỗi bước chạy. */
  protected tread(d: number) { if (this.spd > 6 && d < 60) for (const s of this.q.steps) this.a.fx.puff(s, 3, { v: 1.4, up: 0.8, size: 0.4, a: 0.2, life: 0.6 }); }
  /** Gục xuống rồi tan thành linh khí. */
  protected die(dt: number) { const g = this.q.glow; this.quiet(); this.q.act.lie = 1; this.q.look = null; this.vel.multiplyScalar(1 - damp(5, dt)); this.run(new V(), 6, dt); this.fly = 0; g.uDie.value = clamp((this.t - 0.6) / 1.5, 0, 1); if (g.uDie.value > 0 && Math.random() < dt * 70) { const s = this.breed.size; this.a.fx.mote(this.pos.clone().add(new V(rnd(-0.6, 0.6) * s, rnd(0, 0.8) * s, rnd(-0.6, 0.6) * s)), new V(rnd(-0.5, 0.5), rnd(1.5, 4), rnd(-0.5, 0.5)), 0.2, 1.1, this.hue); } if (this.t > 2.2) this.gone = true; }
  private firm = 0; /** Có ngã choáng vì đòn này không: vừa choáng dậy thì trụ vững vài giây, chỉ tuyệt chiêu mới quật ngã được. */
  protected daze(kind: PalmKind) { const top = kind === 5 || kind === 8 || kind === 10 || kind === 11; if (this.state === 'choang' || (this.firm > 0 && !top)) return false; this.firm = 5; return true; }
  /** Gầm gừ được mấy giây rồi, và còn bao lâu nữa mới gầm gừ tiếp; `fury`: đã nổi điên vì sắp gục chưa. */ private snarl = -rnd(1, 3); private fury = false;
  /** Lúc vờn quanh con mồi: cứ vài giây lại nhe nanh gầm gừ, chúi đầu; máu còn ít thì gầm vang một tiếng rồi điên lên hẳn. */
  private menace(dt: number) {
    const A = this.q.act; if (this.dead || !this.angry) { this.fury = this.fury && this.hp < this.max; this.snarl = -rnd(1, 3); return 0; } if (!this.fury && this.hp < this.max * 0.35 && this.state === this.poised) { this.fury = true; this.snarl = 0; this.a.sound.roar(0.8, clamp(1.25 - this.breed.size * 0.09, 0.6, 1.2)); this.blare(this.breed.size * 1.5, this.hue, 3); this.a.fx.burst.petals(this.q.at(2), 26, this.hue, 9, 0.2); this.wait = Math.max(this.wait, this.t + 0.95); }
    if (this.state !== this.poised) return this.fury ? 0.35 : 0; const was = this.snarl; this.snarl += dt; if (this.snarl < 0) return this.fury ? 0.45 : 0.1; if (was < 0 && this.snarl >= 0) { if (this.pos.distanceTo(this.a.chest) < 45) this.a.sound.growl(0.35); } const u = this.snarl / (this.fury ? 0.9 : 0.75), k = Math.sin(Math.PI * clamp(u, 0, 1)); A.roar = Math.max(A.roar, k * (this.fury && this.hp < this.max * 0.35 ? 0.85 : 0.5)); A.crouch = Math.max(A.crouch, k * 0.35); if (u > 1) this.snarl = -rnd(1.6, this.fury ? 2.6 : 4.2); return 0.35 + k * 0.5;
  }
  protected settle(dt: number, rage: number) { this.firm -= dt; rage = Math.max(rage, this.menace(dt)); const g = this.q.glow; g.uRage.value += (rage - g.uRage.value) * damp(10, dt); g.uHit.value *= 1 - damp(9, dt); }
  calm() { if (this.dead) return; this.breakOff(); this.angry = this.danger = false; this.hp = this.max; this.quiet(); this.go('tuan', 1); }
}

export class Ho extends Thu {
  readonly name = 'U Minh Hổ'; protected readonly poised = 'rinh'; readonly hue: Hue = [0.25, 1.35, 1.6]; private way = Math.random() < 0.5 ? 1 : -1; private done = 0; private land = 0; private last = '';
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: QuadArt) { super(lair, home, a, art, BREED.ho); this.max = this.hp = HO.hp; this.go('tuan', 1); }
  think(dt: number) {
    const p = this.a.chest, pl = this.a.player, to = p.clone().sub(this.pos), d = Math.hypot(to.x, to.z), dist = to.length(), q = this.q, A = q.act; this.t += dt; this.danger = false; let rage = 0; const chase = p.y - 1.1;
    if (!this.dead && this.angry && p.distanceTo(this.home) > HO.leash) this.calm();
    switch (this.state) {
      case 'tuan': this.quiet(); this.roam(dt, 1.9, 15); if (this.angry || this.sees(dist, HO.see)) { this.angry = true; this.a.sound.roar(clamp(0.8 - dist / 80, 0.2, 0.7)); this.go('gam', 1.15); } break;
      case 'gam': this.quiet(); q.look = p; A.roar = this.t < 0.9 ? 1 : 0; A.crouch = 0.25; this.run(new V(), 6, dt, chase, this.yawTo(p)); rage = 0.6; if (this.t > this.wait) this.go('rinh', 0.5); break;
      case 'rinh': { // vờn quanh, áp sát dần
        this.quiet(); q.look = p; const r = 9.5, a = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + this.way * 0.55, g = new V(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r).sub(this.pos).setY(0), far = d > 18; if (far) g.copy(to).setY(0); this.run(g.normalize().multiplyScalar(far ? 15 : 7.5).addScaledVector(pl.vel, far ? 0.5 : 0.35), 4, dt, chase); A.crouch = far ? 0 : 0.22;
        if (this.t > this.wait && d < 26 && Math.abs(to.y) < 9) { const k = dist < 5 ? 'tat' : this.last !== 'phun' && Math.random() < 0.38 ? 'phun' : 'ngam'; this.last = k; this.done = 0; this.go(k); if (k === 'phun') this.a.sound.roar(0.6); if (k === 'ngam') this.a.sound.roar(0.25); if (Math.random() < 0.4) this.way = -this.way; } break;
      }
      case 'ngam': // thu mình, mắt khoá vào người
        this.danger = true; rage = clamp(this.t / 0.35, 0, 1); q.look = p; A.crouch = 1; this.run(new V(), 7, dt, chase, this.yawTo(p));
        if (this.t > HO.aim) { const T = clamp(dist / HO.leap, 0.34, 0.8), aim = p.clone().addScaledVector(pl.vel, T * 0.75).setY(p.y - 1 + pl.vel.y * T * 0.4); this.land = T; this.vel.subVectors(aim, this.pos).divideScalar(T); this.vel.y += 0.5 * 24 * T; this.done = 0; this.quiet(); this.a.sound.whoosh(0.8); this.a.fx.puff(this.pos, 12, { v: 4, up: 1, size: 0.8, a: 0.28 }); this.go('vo'); } break;
      case 'vo': { // bay người vồ tới, lửa u minh kéo thành vệt
        this.danger = true; rage = 1; A.leap = this.t < this.land * 0.85 ? 1 : 0; A.crouch = 0; q.look = null; this.vel.y -= 24 * dt; const h = this.a.world.raycast(this.pos.clone().setY(this.pos.y + 1), this.vel.clone().normalize(), this.vel.length() * dt + 1.2); this.pos.addScaledVector(this.vel, dt); const g = this.floor(this.pos); this.face(Math.atan2(this.vel.x, this.vel.z), dt, 12); this.spd = 6;
        for (let i = 0; i < 2; i++) this.a.fx.mote(q.at(2).add(new V(rnd(-0.8, 0.8), rnd(-0.8, 0.8), rnd(-0.8, 0.8))), this.vel.clone().multiplyScalar(0.12), 0.2, 0.5, this.hue);
        if (!this.done && q.at(5).distanceTo(p) < 2.3) { this.done = 1; if (this.a.hit(HO.claw * this.fierce, this.pos, 14)) this.rip(p, 5.5, this.hue); }
        if (this.pos.y <= g || (h && this.t > 0.1) || this.t > this.land + 0.5) { this.pos.y = Math.max(this.pos.y, g); this.vel.multiplyScalar(0.25).setY(0); this.fly = this.pos.y - g > 2 ? 1 : 0; this.quiet(); this.a.fx.puff(this.pos, 20, { v: 6, up: 1.4, size: 0.9, a: 0.3, life: 1 }); this.a.fx.ring(this.pos.clone().setY(this.pos.y + 0.2), 4, undefined, this.hue); if (!this.fly) this.a.brush?.crack(this.pos.clone().setY(this.pos.y + 0.1), 3.2, this.hue); this.a.sound.thud(0.6); this.go('dung', this.done ? 0.7 : HO.rest); } break;
      }
      case 'tat': { // hai cú tát liên tiếp
        this.danger = true; rage = 0.9; q.look = p; const k = this.t < 0.42 ? 0 : 1, u = this.t - k * 0.42, way = k ? -1 : 1; A.swipe = way * (u < 0.2 ? u / 0.2 : u < 0.32 ? 1 - ((u - 0.2) / 0.12) * 2 : 0); A.crouch = 0.15; this.run(to.clone().setY(0).normalize().multiplyScalar(dist > 2.6 ? 8 : 0).addScaledVector(pl.vel, 0.4), 7, dt, chase, this.yawTo(p));
        if (this.done <= k && u > 0.22) { this.done = k + 1; const c = this.pos.clone().addScaledVector(this.dir, 2.4).setY(this.pos.y + 1.4); this.rip(c, 5.6, this.hue, way); this.a.sound.whoosh(0.5); if (dist < 4.2) this.a.hit(HO.swipe * this.fierce, this.pos, 9); } if (this.t > 0.95) { this.quiet(); this.go('dung', 0.6); } break;
      }
      case 'phun': // gầm ra năm đốm quỷ hoả
        this.danger = this.t < 0.75; rage = clamp(this.t / 0.4, 0, 1); q.look = p; A.roar = this.t > 0.35 && this.t < 1.3 ? 0.8 : 0; A.crouch = this.t < 0.4 ? 0.5 : 0.1; this.run(new V(), 7, dt, chase, this.yawTo(p)); { const m = q.mouth; if (this.t < 0.7) for (let i = 0; i < 2; i++) { const o = new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); this.a.fx.mote(m.clone().add(o), o.multiplyScalar(-3), 0.14, 0.3, this.hue); }
          while (this.done < 5 && this.t > 0.7 + this.done * 0.09) { const i = this.done++, v = p.clone().addScaledVector(pl.vel, Math.min(0.8, dist / 22) * 0.6).sub(m).normalize().applyAxisAngle(new V(0, 1, 0), (i - 2) * 0.22); v.y += 0.12; this.a.shots.fire('ma', m.clone().addScaledVector(v, 0.6), v.normalize().multiplyScalar(17), HO.flame * this.fierce); this.a.sound.whoosh(0.3); } }
        if (this.t > 1.6) { this.quiet(); this.go('rinh', rnd(0.9, 1.8)); } break;
      case 'dung': this.quiet(); q.look = p; A.crouch = 0.12; this.run(new V(), 6, dt, this.fly ? chase : null); if (this.t > this.wait) this.go('rinh', rnd(0.7, 1.7)); break;
      case 'choang': this.quiet(); q.look = null; A.crouch = 0.55 * Math.max(0, 1 - this.t / this.wait); A.graze = 0.3 * Math.max(0, 1 - this.t / this.wait); this.vel.x *= 1 - damp(3, dt); this.vel.z *= 1 - damp(3, dt); this.run(new V(), 2.5, dt, this.fly ? this.pos.y - 1 : null, this.yaw); if (this.t > this.wait) this.go('rinh', 0.6); break;
      case 'chet': this.die(dt); break;
    }
    this.settle(dt, rage);
  }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) { this.q.glow.uHit.value = 1; const big = kind === 3 || kind === 5 || kind > 6, open = this.state === 'ngam' || this.state === 'phun'; if (this.state === 'vo') return; if ((big || open) && this.daze(kind)) { this.vel.copy(dir).setY(0).multiplyScalar(kind === 5 ? 15 : 9); this.go('choang', kind === 5 || kind === 8 || kind === 10 ? 1.5 : 0.95); } else this.vel.addScaledVector(dir, 3).setY(0); }
  protected fall() { this.q.glow.uHit.value = 1.4; this.a.sound.roar(0.8); this.vel.multiplyScalar(0.3); }
}

export class Ly extends Thu {
  readonly name = 'Cửu Vĩ Yêu Hồ'; protected readonly poised = 'rinh'; protected readonly moods: Mood[] = ['hit', 'vuon', 'ngo', 'tru', 'ngap']; readonly hue: Hue = [2.1, 0.62, 0.18]; private way = Math.random() < 0.5 ? 1 : -1; private done = 0; private hide = 0; private cool = 0; private next = ''; private to = new V(); private last = '';
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: QuadArt) { super(lair, home, a, art, BREED.ly); this.max = this.hp = LY.hp; this.go('tuan', 1); }
  /** Hoá thành hồ hoả rồi hiện ra chỗ khác. */
  private blink(to: THREE.Vector3, then: string) { this.to.copy(to); this.next = then; this.cool = LY.blink; this.a.sound.whoosh(0.4); this.a.fx.burst.petals(this.q.at(1), 26, this.hue, 6, 0.16); this.go('don'); }
  private lights(i: number) { const a = -1.15 + (i / 8) * 2.3, s = new V(this.dir.z, 0, -this.dir.x); return this.q.at(0).addScaledVector(s, Math.sin(a) * 3).add(new V(0, 0.8 + Math.cos(a) * 2.3, 0)).addScaledVector(this.dir, -0.8); }
  think(dt: number) {
    const p = this.a.chest, pl = this.a.player, to = p.clone().sub(this.pos), d = Math.hypot(to.x, to.z), dist = to.length(), q = this.q, A = q.act, g = q.glow; this.t += dt; this.cool = Math.max(0, this.cool - dt); this.danger = false; let rage = 0; const chase = p.y - 0.6;
    if (!this.dead && this.angry && p.distanceTo(this.home) > LY.leash) this.calm(); if (this.state !== 'don' && !this.dead) g.uDie.value = this.hide = Math.max(0, this.hide - dt * 4);
    switch (this.state) {
      case 'tuan': this.quiet(); if (this.t < this.wait && this.spd < 0.3 && this.wait > 3) A.lie = 0.55; this.roam(dt, 1.7, 11); if (this.angry || this.sees(dist, LY.see)) { this.angry = true; this.a.sound.screech(0.35); this.go('gam', 0.9); } break;
      case 'gam': this.quiet(); q.look = p; A.roar = 0.5; this.run(new V(), 6, dt, chase, this.yawTo(p)); rage = 0.5; if (this.t > this.wait) this.go('rinh', 0.4); break;
      case 'rinh': { // giữ khoảng cách, lượn ngang trước mặt
        this.quiet(); q.look = p; const r = 14, a = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + this.way * 0.5, w = new V(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r).sub(this.pos).setY(0); this.run(w.normalize().multiplyScalar(d > 24 ? 15 : 8.5).addScaledVector(pl.vel, 0.45), 4, dt, chase);
        if (this.t > this.wait && dist < 32) { const k = this.last !== 'cuu' ? (Math.random() < 0.7 ? 'cuu' : 'ao') : Math.random() < 0.65 ? 'ao' : 'cuu'; this.last = k; this.done = 0; if (k === 'ao' && !this.cool) { const b = p.clone().addScaledVector(new V(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)), -5.5).setY(p.y - 1); this.blink(b, 'tap'); } else { this.go('cuu'); this.a.sound.charge(0.6); } if (Math.random() < 0.5) this.way = -this.way; } break;
      }
      case 'cuu': { // chín đốm hồ hoả bốc lên quanh chín đuôi rồi lần lượt bay ra
        const on = 0.95; this.danger = this.t < on + 0.5; rage = clamp(this.t / 0.5, 0, 1) * 0.8; q.look = p; A.roar = 0.25; this.run(pl.vel.clone().multiplyScalar(0.5), 5, dt, chase, this.yawTo(p)); const lit = Math.min(9, Math.floor((this.t / on) * 9) + 1);
        for (let i = this.done; i < lit; i++) if (Math.random() < dt * 60) this.a.fx.mote(this.lights(i), new V(rnd(-0.4, 0.4), rnd(0.6, 1.8), rnd(-0.4, 0.4)), 0.34, 0.32, this.hue);
        while (this.done < 9 && this.t > on + this.done * 0.12) { const i = this.done++, o = this.lights(i), v = p.clone().addScaledVector(pl.vel, Math.min(0.8, dist / 24) * 0.6).sub(o).normalize(); v.x += rnd(-0.12, 0.12); v.y += rnd(0, 0.16); this.a.shots.fire('ho', o, v.normalize().multiplyScalar(20), LY.fire * this.fierce); this.a.sound.whoosh(0.22); } if (this.t > on + 1.3) { this.quiet(); this.go('nghi', LY.rest); } break;
      }
      case 'don': { this.hide = g.uDie.value = clamp(this.t / 0.22, 0, 1); this.vel.multiplyScalar(1 - damp(8, dt)); this.spd = 0; if (this.t > 0.42) { this.pos.copy(this.to); this.pos.y = Math.max(this.floor(this.pos), this.pos.y); this.fly = this.pos.y - this.floor(this.pos) > 2 ? 1 : 0; this.yaw = this.yawTo(p); this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.a.fx.burst.petals(this.pos.clone().setY(this.pos.y + 1), 20, this.hue, 5, 0.16); this.a.fx.burst.flash(this.pos.clone().setY(this.pos.y + 1), 3.4, this.hue, 0.25); this.done = 0; this.quiet(); this.go(this.next, 0.4); } break; }
      case 'tap': // vừa hiện ra sau lưng: nhún một nhịp rồi lao tới táp
        this.danger = true; rage = 1; q.look = p; if (this.t < 0.42) { A.crouch = 1; this.run(pl.vel.clone().multiplyScalar(0.8), 8, dt, chase, this.yawTo(p)); } else { A.crouch = 0; A.leap = this.t < 0.8 ? 0.8 : 0; if (!this.done) { this.done = 1; this.vel.copy(to).normalize().multiplyScalar(23); this.a.sound.whoosh(0.6); } this.pos.addScaledVector(this.vel, dt); this.pos.y = Math.max(this.pos.y, this.floor(this.pos)); this.spd = 8; this.dir.copy(this.vel).setY(0).normalize(); if (this.done === 1 && q.at(5).distanceTo(p) < 1.9) { this.done = 2; if (this.a.hit(LY.bite * this.fierce, this.pos, 10)) this.rip(p, 4.4, this.hue); } } if (this.t > 0.9) { this.quiet(); this.vel.multiplyScalar(0.3); this.go('nghi', LY.rest * 0.8); } break;
      case 'nghi': this.quiet(); q.look = p; this.run(new V(), 4, dt, this.fly ? chase : null); if (this.t > this.wait) this.go('rinh', rnd(0.7, 1.6)); break;
      case 'choang': this.quiet(); q.look = null; A.crouch = 0.6 * Math.max(0, 1 - this.t / this.wait); this.run(new V(), 2.5, dt, this.fly ? this.pos.y - 1 : null, this.yaw); if (this.t > this.wait) this.go('rinh', 0.5); break;
      case 'chet': this.die(dt); break;
    }
    this.settle(dt, rage);
  }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) {
    this.q.glow.uHit.value = 1; if (this.state === 'don') return; const big = kind === 3 || kind === 5 || kind > 6, open = this.state === 'cuu'; if (!big && !open && !this.cool && this.state !== 'tap' && Math.random() < 0.3) { const a = Math.random() * 6.283, p = this.a.chest; this.blink(new V(p.x + Math.sin(a) * 13, Math.max(this.pos.y, p.y - 1), p.z + Math.cos(a) * 13), 'rinh'); return; }
    if ((big || open) && this.daze(kind)) { this.vel.copy(dir).setY(0).multiplyScalar(kind === 5 ? 15 : 9); this.go('choang', kind === 5 || kind === 8 || kind === 10 ? 1.5 : 1); } else this.vel.addScaledVector(dir, 3).setY(0);
  }
  protected fall() { this.q.glow.uHit.value = 1.4; this.q.glow.uDie.value = 0; this.a.sound.screech(0.9); this.vel.multiplyScalar(0.3); }
}
