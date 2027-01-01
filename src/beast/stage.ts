import * as THREE from 'three';
import type { World } from '../world/world';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Hue } from '../core/burst';
import type { Brush, Card } from '../ma/brush';
import { ripen } from '../core/larder';
import { clamp, damp, sstep } from '../core/noise';
import { Quad, type Breed, type QuadArt } from './quad';
import type { Luan } from './loan';
import type { Drifter } from './drift';
import { spectre, type Shade } from './spectre';
import { rnd } from './spring';
import { seaAt } from '../world/wild/regions';


const V = THREE.Vector3; export const UP = new V(0, 1, 0), DOWN = new V(0, -1, 0);
/** Những gì sân khấu chiêu thức cần: đất trời, cọ vẽ, tiếng động, máy rung, mây tối. */
export interface Props { world: World; fx: Effects; sound: Sound; brush(): Brush | null; /** Ống kính đang ở đâu. */ eye: THREE.Vector3; /** Kéo mây tối. */ dim(k: number): void; kick(k: number): void }
/** Một chiêu còn sống không: con thú bị đánh gãy chiêu thì mọi nét đang dở tắt theo. */
export interface Tok { dead: boolean }
interface Run { t: number; len: number; tok: Tok | null; f: (t: number, dt: number, x: number) => void | false }
/** Một hư ảnh khổng lồ: thân thật của chính loài ấy, da thịt hoá linh quang. */
export interface Ghost { g: THREE.Object3D; u: Shade; q: Quad | null; e: Luan | null; /** Rồng, côn. */ d?: Drifter; size: number }

/** Sân khấu của muôn thú: hẹn giờ cho từng nhịp của chiêu, trải trận đồ, dựng tranh, gọi hư ảnh. Linh thú (`kinarts.ts`) và yêu thú (`feats.ts`) cùng diễn trên đây. */
export class Stage<H extends Props = Props> {
  group = new THREE.Group(); protected runs: Run[] = []; protected ghosts: Record<string, Ghost[] | undefined> = {}; protected asked = new Set<string>();
  constructor(protected h: H) {}
  /** Hư ảnh đã dựng xong, dùng được chiêu lớn. */
  able(id: string) { return !!this.ghosts[id]; }
  /** Dựng một hư ảnh cao chừng `size` từ hình của một loài bốn chân. */
  protected quad(art: QuadArt, S: Breed, size: number, body: Hue, rim: Hue, tall = 1.0): Ghost { const q = new Quad(art, { ...S, size, walk: S.walk * 2, run: S.run * 2 }); return { g: q.group, u: spectre(q.group, body, rim, 0, tall), q, e: null, size }; }
  /** Cất dàn hư ảnh của `id`, vẽ nháp trước một con cho lúc ra chiêu khỏi khựng. */
  protected async keep(id: string, L: Ghost[]) { for (const o of L) { o.g.visible = false; this.group.add(o.g); o.u.uGA.value = 1; if (o === L[0]) await ripen(o.g); } this.ghosts[id] = L; }
  /** Chiêu của con nào đang diễn: mọi nét gọi từ đây gắn với con ấy. */ protected tok: Tok | null = null;
  protected run(len: number, f: Run['f']) { this.runs.push({ t: 0, len, f, tok: this.tok }); }
  protected at(s: number, f: () => void) { let done = false; this.run(s + 0.02, t => { if (!done && t >= s) { done = true; f(); } }); }
  /** Lấy một tấm tranh; chiêu bị phá thì tấm ấy tan ngay. */
  protected card(art: string, life: number, look: Parameters<Brush['card']>[2], o: Parameters<Brush['card']>[3], tick: NonNullable<Card['tick']>) { const c = this.h.brush()!.card(art, life, look, o), tok = this.tok; let gone = 0; c.tick = (k, x, dt) => { if (tok?.dead && (gone += dt * 4) >= 1) return false; if (tick(k, x, dt) === false) return false; if (gone) { k.u.uA.value *= 1 - gone; k.u.uGone.value = Math.max(k.u.uGone.value, gone); } }; return c; }
  protected floor(p: THREE.Vector3, up = 6) { const q = this.h.world.raycast(new V(p.x, p.y + up, p.z), DOWN, 60); return Math.max(seaAt(p.x, p.z) + 0.15, q ? q.point.y : p.y - 1.2); }
  /** Mặt đất dưới mục tiêu; mục tiêu bay cao thì trận đồ nở ngay dưới chân nó. */
  protected foot(p: THREE.Vector3) { const y = this.floor(p); return p.clone().setY(p.y - y > 7 ? p.y - 2.2 : y + 0.12); }
  protected motes(p: THREE.Vector3, n: number, r: number, v: (d: THREE.Vector3) => THREE.Vector3, size: number, life: number, c: Hue) { for (let i = 0; i < n; i++) { const d = new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); this.h.fx.mote(p.clone().addScaledVector(d, r * Math.random()), v(d), size * rnd(0.6, 1.4), life * rnd(0.7, 1.3), c); } }

  /** Mặt đất trong vòng `r` mét quanh `p` nghiêng ra sao: trả về pháp tuyến, và nâng `p` lên cho tranh khỏi chìm vào sườn dốc. */
  protected lay(p: THREE.Vector3, r: number, n: THREE.Vector3) { const R = r * 0.62, [a, b, c, d] = [[R, 0], [-R, 0], [0, R], [0, -R]].map(([x, z]) => { const y = this.floor(new V(p.x + x, p.y, p.z + z), R * 0.7 + 1.5); return Math.abs(y - p.y) < R * 0.75 ? y : p.y; }); const tilt = (u: number, w: number) => (u - p.y) * (w - p.y) < 0 ? clamp(Math.sign(w - u) * Math.min(Math.abs(u - p.y), Math.abs(w - p.y)) / R, -0.6, 0.6) : 0, cap = (y: number) => clamp(y - p.y, -0.15 * R, 0.15 * R); /* chỉ nghiêng theo dốc thật, hai bên cùng chiều; một bên là vách hay gò thì trận nằm phẳng, vùi mép vào đất */ n.set(tilt(a, b), 1, tilt(c, d)).normalize(); p.y += Math.max(0, (cap(a) + cap(b) + cap(c) + cap(d)) / 4 + 0.14); return n; }
  /** Trận đồ nở trên đất rồi xoay chậm, nằm nghiêng theo sườn dốc. `c`: nhuộm lại màu. */
  protected seal(art: string, at: () => THREE.Vector3, r: number, life: number, spin: number, c?: Hue, a0 = 0.72) { const n = new V(0, 1, 0), last = new V(1e9, 0, 0), put = new V(), lift = new V(), Z = new V(0, 0, 1), gap = new V(), q0 = new THREE.Quaternion(), qn = new THREE.Quaternion(), q1 = new THREE.Quaternion(); let a = Math.random() * 6; const k0 = this.card(art, life, 'flat', { mode: 2, dark: 0.55, order: 7.5, mono: c ? 1 : 0, c }, (k, x, dt) => { a += dt * spin; const p = at(); if (last.distanceToSquared(p) > 0.16) { const first = last.x > 1e8; last.copy(p); put.copy(p); this.lay(put, r, n); qn.setFromUnitVectors(Z, n); lift.set(0, put.y - p.y, 0); if (first) q0.copy(qn); } q0.slerp(qn, damp(6, dt)); k.m.position.copy(p).add(lift); k.m.quaternion.copy(q0).multiply(q1.setFromAxisAngle(Z, a)); k.u.uK.value = Math.min(1, k.t / 0.5); k.u.uA.value = a0 * (1 - sstep(0.80, 1, x)) * (0.12 + 0.88 * sstep(0.15, 1.1, Z.set(0, 0, 1).applyQuaternion(q0).dot(gap.subVectors(this.h.eye, k.m.position)))); Z.set(0, 0, 1); // ống kính tụt sát hay xuống dưới mặt trận thì trận mờ đi, khỏi loá cả màn hình
      k.u.uGone.value = sstep(0.82, 1, x) * 0.8; }); k0.m.scale.set(r * 2.25, r * 2.25, 1); return k0; }
  /** Một tấm tranh đứng mọc lên từ đất. `w` trên `h` là khổ tranh, `foot`: gốc hình nằm ở phần nào từ dưới lên. */
  protected rise(art: string, p: THREE.Vector3, w: number, h: number, foot: number, life: number, o: { warp?: number; flip?: number; a?: number; order?: number; quick?: number; swell?: number; c?: Hue; dark?: number } = {}) { return this.card(art, life, 'stand', { mode: 4, warp: o.warp ?? 0.02, dark: o.dark ?? 0.7, order: o.order ?? 11, mono: o.c ? 1 : 0, c: o.c }, (k, x) => { const up = sstep(0, o.quick ?? 0.25, k.t), s = (0.72 + 0.28 * up) * (1 + (o.swell ?? 0.08) * x); k.m.position.set(p.x, p.y + h * s * (0.5 - foot), p.z); k.m.scale.set(w * s * (o.flip ?? 1), h * s, 1); k.u.uK.value = Math.min(1, up + 0.1); k.u.uA.value = (o.a ?? 0.72) * (1 - sstep(0.62, 1, x)); k.u.uGone.value = sstep(0.55, 1, x) * 0.95; }); }
  /** Một chưởng nổ: chớp, vòng sóng, cánh hoa, bụi, máy rung. */
  protected blast(p: THREE.Vector3, r: number, c: Hue, c2: Hue) { const { fx } = this.h, g = this.foot(p); fx.burst.flash(p, r < 8 ? r * 1.1 : 6.5 + r * 0.29, c, 0.3); fx.burst.petals(p, Math.round(r * 9), c2, r * 1.5, 0.26); for (const k of [0.8, 1.5]) fx.ring(g, r * k, UP, c); fx.puff(g, 16, { v: r * 0.9, up: 1.4, size: 1.1, a: 0.3, life: 1.1, r: r * 0.4 }); }
  /** Hư ảnh tan hẳn sau `s` giây. */
  protected end(o: Ghost, s: number) { this.at(s, () => { o.g.visible = false; }); }
  /** Cả thân cháy thành một cái đầu thú đang lao: tranh `art` bọc quanh `at`, kéo đuôi về sau. */
  comet(art: string, at: () => THREE.Vector3, dir: () => THREE.Vector3, on: () => boolean, life: number, size: number, c?: Hue, a = 1) { if (!this.h.brush()?.has(art)) return; for (let i = 0; i < 2; i++) { let out = 0; this.card(art, life, 'axis', { warp: i ? 0.05 : 0.026, dark: i ? 0.2 : 0.35, order: 11, mono: c ? 1 : 0, c }, (k, _x, dt) => { if (!on()) out += dt * 5; if (out >= 1) return false; const d = dir(), s = (i ? size * 1.2 : size) * (0.55 + 0.45 * sstep(0, 0.16, k.t)); k.d.copy(d); k.m.position.copy(at()).addScaledVector(d, -s * (i ? 0.10 : 0.02)); k.m.scale.set(s, s * 0.6, 1); k.u.uA.value = a * (i ? 0.45 : 0.85) * sstep(0, 0.10, k.t) * (1 - out); k.u.uGone.value = out * 0.9; }); } }
  /** Lốc xoáy, vòi rồng, cột lửa: ba lớp tranh đứng xoay lệch nhịp nhau. `at`: chân cột. */
  twister(art: string, at: () => THREE.Vector3, h: number, w: number, life: number, o: { a?: number; dark?: number; c?: Hue; layers?: number } = {}) { const a = o.a ?? 0.46; for (let i = 0; i < (o.layers ?? 3); i++) this.card(art, life, 'stand', { mode: 4, warp: 0.035 + i * 0.02, dark: i ? 0.6 : o.dark ?? 1.3, order: 11 + i * 0.1, mono: o.c ? 1 : 0, c: o.c }, (k, x) => { const H = (i ? h * 0.82 : h) * (0.5 + 0.5 * sstep(0, 0.5, k.t)), turn = k.t * 7 + i * 2.1, b = at(); k.m.position.set(b.x + Math.sin(k.t * 2.3 + i) * 0.035 * h, b.y + H * 0.47, b.z + Math.cos(k.t * 2.3 + i) * 0.035 * h); k.m.scale.set(H * w * (i === 1 ? -1 : 1) * (1 + 0.10 * Math.sin(turn)), H, 1); k.u.uK.value = sstep(0, 0.4, k.t); k.u.uA.value = (i ? a * (0.35 + 0.26 * Math.sin(turn)) : a) * (1 - sstep(0.84, 1, x)); k.u.uGone.value = sstep(0.82, 1, x) * 0.95; }); }
  /** Bỏ mọi chiêu đang dở. */
  clear() { this.runs.length = 0; for (const L of Object.values(this.ghosts)) for (const o of L!) o.g.visible = false; }
  get busy() { return this.runs.length > 0; }
  /** Hư ảnh khổng lồ đang hiện rõ cỡ nào. */ protected get loom() { for (const L of Object.values(this.ghosts)) for (const o of L!) if (o.g.visible && o.size > 6) return o.u.uGA.value; return 0; }
  protected tick(dt: number) { for (const r of [...this.runs]) { if (r.tok?.dead) { this.runs.splice(this.runs.indexOf(r), 1); continue; } r.t += dt; this.tok = r.tok; if (r.f(r.t, dt, clamp(r.t / r.len, 0, 1)) === false || r.t >= r.len) this.runs.splice(this.runs.indexOf(r), 1); } this.tok = null; }
}
