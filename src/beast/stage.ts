import * as THREE from 'three';
import type { World } from '../world/world';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Hue } from '../core/burst';
import type { Brush, Card } from '../ma/brush';
import { ripen } from '../core/larder';
import { clamp, damp, mix, sstep } from '../core/noise';
import { Quad, type Breed, type QuadArt } from './quad';
import type { Luan } from './loan';
import type { Drifter } from './drift';
import { spectre, type Shade } from './spectre';
import { plumage, spread, type Bit, type Flow, type FlowLook, type Form, type Sheet, type Solid, type Wings } from './forms';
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
  /** Khối của chiêu thức. */ protected get F() { return this.h.brush()!.forms; }
  /** Gắn một khối với con đang diễn: chiêu bị phá thì khối ấy tan theo. */
  private mind<T>(tick: (o: T, x: number, dt: number) => boolean | void, fade: (o: T, gone: number) => void) { const tok = this.tok; let gone = 0; return (o: T, x: number, dt: number) => { if (tok?.dead && (gone += dt * 4) >= 1) return false; if (tick(o, x, dt) === false) return false; if (gone) fade(o, gone); }; }
  protected flow(s: Sheet, life: number, o: FlowLook, tick: NonNullable<Flow['tick']>) { return this.F.flow(s, life, o, this.mind(tick, (f, g) => { f.u.uA.value *= 1 - g; f.u.uGone.value = Math.max(f.u.uGone.value, g); })); }
  protected bit(k: Form, life: number, c: Hue, tick: NonNullable<Bit['tick']>) { return this.F.bit(k, life, c, this.mind(tick, (b, g) => { b.gone = Math.max(b.gone, g); })); }
  protected solid(k: Form, life: number, c: Hue, tick: NonNullable<Solid['tick']>) { return this.F.solid(k, life, c, this.mind(tick, (q, g) => { q.u.uGone.value = Math.max(q.u.uGone.value, g); })); }
  /** Lốc xoáy, cột lửa, vòi rồng: ba lớp vỏ tròn xoay lồng nhau, trong cùng là lõi sáng, dưới chân là vành gió cuốn sát đất. `at`: chân cột, `r`: bán kính miệng. */
  protected vortex(s: Sheet, at: () => THREE.Vector3, h: number, r: number, life: number, o: { a?: number; c?: Hue; hot?: Hue; rad?: number[]; skirt?: number; core?: number; out?: number } = {}) {
    const fire = s === 'lua', wet = s === 'nuoc', a = o.a ?? 1, rad = o.rad ?? (fire ? [0.62, 0.50, 0.46, 0.52, 0.66, 0.84] : wet ? [0.52, 0.30, 0.28, 0.40, 0.66, 1.0] : [0.20, 0.25, 0.36, 0.54, 0.78, 1.06]), out = o.out ?? 0.82, put = (f: Flow, x: number, H: number, k: number, quick: number) => { const up = sstep(0, quick, f.t); f.m.position.copy(at()); f.u.uLen.value = H * (0.55 + 0.45 * up); f.u.uK.value = up * 1.05; f.u.uA.value = k * (1 - sstep(out + (1 - out) * 0.5, 1, x)); f.u.uGone.value = sstep(out, 1, x) * 0.95; };
    this.flow(s, life, fire ? { rad: rad.map(k => k * r), len: h, along: true, rep: [0.9, 2], run: [1.15, 0.35], climb: 1.1, spin: 4, ridge: 0.10, twist: 6, rough: 0.6, wob: [h * 0.045, 4.2, 2.6], layers: [1, 0.62, 1.30], c: o.c, hot: o.hot, dark: 0.9, ends: [0.02, 0.5] } : { rad: rad.map(k => k * r), len: h, rep: wet ? [2, 1.6] : [1, 1.5], run: wet ? [1.5, 0.35] : [0.95, 0.2], climb: wet ? 2 : 2, spin: 5, ridge: 0.09, twist: 7, rough: wet ? 0.5 : 0.35, wob: [h * 0.05, 4.2, 2.3], layers: [1, 0.60, wet ? 1.22 : 1.34], c: o.c, hot: o.hot, mono: o.c && !wet ? 1 : o.c ? 0.45 : 0, dark: wet ? 0.95 : 0.72, solid: wet ? 0.8 : 0, ends: [0.03, 0.3] }, (f, x) => put(f, x, h, a, 0.55));
    if (o.core !== 0) this.flow(s, life, { rad: rad.map(k => k * r * 0.34), len: h * 0.9, along: true, rep: [0.7, 2], run: [1.6, 0.9], climb: 2.4, spin: 9, ridge: 0.16, twist: 9, rough: 0.4, wob: [h * 0.05, 4.2, 2.3], layers: [1, 0, 1.5], c: o.c, hot: o.hot, mono: o.c ? (wet ? 0.45 : 1) : 0, dark: 0.6, order: 10.9, ends: [0.03, 0.35] }, (f, x) => { put(f, x, h * 0.9, a * (o.core ?? 0.8), 0.4); });
    const k = o.skirt ?? 1; if (k) this.flow(s === 'lua' ? 'lua' : s, life, { rad: [1.55, 1.08, 0.78, 0.56, 0.42, 0.34].map(q => q * r * k * (fire ? 1 : 0.8)), len: h * 0.13, rep: [2, 1], run: [1.3, -0.5], climb: 2, spin: 4, ridge: 0.05, twist: 3, rough: 0.5, layers: [1, 0.74, 1.35], c: o.c, hot: o.hot, mono: o.c ? (wet ? 0.45 : 1) : 0, dark: 0.6, solid: wet ? 0.4 : 0, ends: [0.25, 0.5], order: 10.8 }, (f, x) => { put(f, x, h * 0.13, a * 0.9, 0.35); f.u.uK.value = 1.3; f.m.scale.setScalar(0.5 + 0.5 * sstep(0, 0.5, f.t)); });
  }
  protected floor(p: THREE.Vector3, up = 6) { const q = this.h.world.raycast(new V(p.x, p.y + up, p.z), DOWN, 60); return Math.max(seaAt(p.x, p.z) + 0.15, q ? q.point.y : p.y - 1.2); }
  /** Mặt đất dưới mục tiêu; mục tiêu bay cao thì trận đồ nở ngay dưới chân nó. */
  protected foot(p: THREE.Vector3) { const y = this.floor(p); return p.clone().setY(p.y - y > 7 ? p.y - 2.2 : y + 0.12); }
  protected motes(p: THREE.Vector3, n: number, r: number, v: (d: THREE.Vector3) => THREE.Vector3, size: number, life: number, c: Hue) { for (let i = 0; i < n; i++) { const d = new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); this.h.fx.mote(p.clone().addScaledVector(d, r * Math.random()), v(d), size * rnd(0.6, 1.4), life * rnd(0.7, 1.3), c); } }

  /** Mặt đất trong vòng `r` mét quanh `p` nghiêng ra sao: trả về pháp tuyến, và nâng `p` lên cho tranh khỏi chìm vào sườn dốc. */
  protected lay(p: THREE.Vector3, r: number, n: THREE.Vector3) { const R = r * 0.62, [a, b, c, d] = [[R, 0], [-R, 0], [0, R], [0, -R]].map(([x, z]) => { const y = this.floor(new V(p.x + x, p.y, p.z + z), R * 0.7 + 1.5); return Math.abs(y - p.y) < R * 0.75 ? y : p.y; }); const tilt = (u: number, w: number) => (u - p.y) * (w - p.y) < 0 ? clamp(Math.sign(w - u) * Math.min(Math.abs(u - p.y), Math.abs(w - p.y)) / R, -0.6, 0.6) : 0, cap = (y: number) => clamp(y - p.y, -0.15 * R, 0.15 * R); /* chỉ nghiêng theo dốc thật, hai bên cùng chiều; một bên là vách hay gò thì trận nằm phẳng, vùi mép vào đất */ n.set(tilt(a, b), 1, tilt(c, d)).normalize(); p.y += Math.max(0, (cap(a) + cap(b) + cap(c) + cap(d)) / 4 + 0.14); return n; }
  /** Trận đồ nở trên đất rồi xoay chậm, nằm nghiêng theo sườn dốc. `c`: nhuộm lại màu. */
  protected seal(art: string, at: () => THREE.Vector3, r: number, life: number, spin: number, c?: Hue, a0 = 0.72) { const n = new V(0, 1, 0), last = new V(1e9, 0, 0), put = new V(), lift = new V(), Z = new V(0, 0, 1), gap = new V(), q0 = new THREE.Quaternion(), qn = new THREE.Quaternion(), q1 = new THREE.Quaternion(); let a = Math.random() * 6; const k0 = this.card(art, life, 'flat', { mode: 2, dark: 0.55, order: 7.5, mono: c ? 1 : 0, c }, (k, x, dt) => { a += dt * spin; const p = at(); if (last.distanceToSquared(p) > 0.16) { const first = last.x > 1e8; last.copy(p); put.copy(p); this.lay(put, r, n); qn.setFromUnitVectors(Z, n); lift.set(0, put.y - p.y, 0); if (first) q0.copy(qn); } q0.slerp(qn, damp(6, dt)); k.m.position.copy(p).add(lift); k.m.quaternion.copy(q0).multiply(q1.setFromAxisAngle(Z, a)); k.u.uK.value = Math.min(1, k.t / 0.5); k.u.uA.value = a0 * (1 - sstep(0.80, 1, x)) * (0.12 + 0.88 * sstep(0.15, 1.1, Z.set(0, 0, 1).applyQuaternion(q0).dot(gap.subVectors(this.h.eye, k.m.position)))); Z.set(0, 0, 1); // ống kính tụt sát hay xuống dưới mặt trận thì trận mờ đi, khỏi loá cả màn hình
      k.u.uGone.value = sstep(0.82, 1, x) * 0.8; }); k0.m.scale.set(r * 2.25, r * 2.25, 1); return k0; }
  /** Sen lửa nở trên mặt đất, cánh thật mở ra từng lớp; `r`: bán kính lúc nở hết. */
  protected lotus(p: THREE.Vector3, r: number, life: number, quick = 0.34) { const a = Math.random() * 6.283, q = p.clone(); this.bit('sen', life, [1, 1, 1], (b, x) => { b.p.copy(q).setY(q.y - r * 0.05); b.q.setFromAxisAngle(UP, a + b.t * 0.35); b.s.setScalar(r * (0.55 + 0.45 * sstep(0, quick, b.t)) * (1 + 0.06 * x)); b.open = 0.12 + 0.88 * sstep(0, quick * 1.5, b.t); b.heat = Math.exp(-b.t * 5) * 1.4; b.gone = sstep(0.60, 1, x); }); }
  /** Cột khí phụt lên khỏi đất rồi xẹp xuống: suối độc, vòi lửa, cột nước. */
  protected geyser(s: Sheet, p: THREE.Vector3, h: number, r: number, life: number, c?: Hue, hot?: Hue) { const q = p.clone(); this.flow(s, life, { rad: [0.62, 0.42, 0.46, 0.62, 0.90, 1.05].map(k => k * r), len: h, along: true, rep: [0.7, 2], run: [1.5, 0.15], climb: 0.5, spin: 2, ridge: 0.10, twist: 5, rough: 0.9, wob: [r * 0.5, 5, 4], layers: [1, 0.55, 1.35], c, hot, dark: 0.85, solid: s === 'nuoc' ? 0.5 : 0, ends: [0.03, 0.6] }, (f, x) => { const up = 1 - (1 - clamp(x / 0.28, 0, 1)) ** 3; f.m.position.copy(q); f.u.uLen.value = h * (0.25 + 0.75 * up) * (1 - 0.35 * sstep(0.6, 1, x)); f.u.uK.value = 0.2 + up; f.u.uA.value = 1 - sstep(0.8, 1, x); f.u.uGone.value = sstep(0.42, 1, x) * 0.95; }); }
  /** Màn sáng mỏng dựng quanh mép trận đồ. */
  protected rim(at: () => THREE.Vector3, r: number, life: number, c: Hue, a = 0.55) { if (!this.F.has('gio')) return; const h = clamp(r * 0.24, 1.2, 3.4); this.flow('gio', life, { rad: [1, 1.005, 1.015, 1.03, 1.05, 1.08].map(k => k * r), len: h, rep: [3, 0.45], run: [0.10, 0.05], climb: 0, spin: 0.6, ridge: 0.006, twist: 2, rough: 0.05, layers: [1, 0, 0], c, dark: 0.55, order: 7.7, ends: [0.02, 0.9] }, (f, x) => { f.m.position.copy(at()); f.m.position.y -= 0.25; f.u.uK.value = 1.3; f.m.scale.set(1, sstep(0.05, 0.6, f.t), 1); f.u.uA.value = a * sstep(0, 0.5, f.t) * (1 - sstep(0.82, 1, x)); f.u.uGone.value = sstep(0.8, 1, x) * 0.8; }); }
  /** Vòm sóng âm: vành khí cong như cái chén, đi khỏi `p` theo `d`, xa dần thì lớn dần. `far`: đi mấy mét, `r0`, `r1`: bán kính lúc đầu, lúc cuối. */
  protected dome(p: THREE.Vector3, d: THREE.Vector3, r0: number, r1: number, far: number, life: number, c: Hue, a = 0.8) { if (!this.F.has('gio')) return; const o = p.clone(), e = d.clone().normalize(); this.flow('gio', life, { rad: [1.08, 1.0, 0.90, 0.70, 0.42, 0.10], len: 0.46, rep: [2, 1.2], run: [0.25, -0.5], climb: 0, spin: 1, ridge: 0.02, twist: 2, rough: 0.14, layers: [1, 0.82, 0], c, dark: 0.55, order: 10.5, ends: [0.35, 0.1] }, (f, x) => { const y = 1 - (1 - x) ** 1.7; f.m.position.copy(o).addScaledVector(e, far * y); this.F.aim(f.m, e); f.m.scale.setScalar(mix(r0, r1, y)); f.u.uA.value = a * sstep(0, 0.10, x) * (1 - x) ** 0.8; f.u.uGone.value = x * 0.55; }); }
  /** Ngọn lửa, luồng gió bọc quanh một thân đang lao: đầu tròn ở mũi, đuôi kéo về sau. */
  protected sheath(s: Sheet, at: () => THREE.Vector3, dir: () => THREE.Vector3, on: () => boolean, life: number, size: number, c?: Hue, a = 0.85, /** Mũi lửa nhô ra trước tâm bao nhiêu phần cỡ. */ lead = 0.34) { let out = 0; const d = new V(); for (let i = 0; i < 2; i++) this.flow(s, life, { rad: (i ? [0.10, 0.62, 0.70, 0.52, 0.30, 0.12] : [0.10, 0.80, 1.0, 0.86, 0.62, 0.34]).map(k => k * size * 0.27), len: size * (i ? 1.35 : 1), along: true, rep: [0.8, 2], run: [1.9, 0.3], climb: 0.6, spin: 5, ridge: 0.10, twist: 6, rough: 0.8, wob: [size * 0.05, 4, 6], layers: [1, i ? 0 : 0.7, 1.3], c, dark: 0.6, ends: [0.03, 0.75] }, (f, _x, dt) => { if (!on()) out += dt * (i ? 2.5 : 5); if (out >= 1) return false; d.copy(dir()); f.m.position.copy(at()).addScaledVector(d, size * lead); this.F.aim(f.m, d.negate()); f.u.uNear.value = 7 + size; f.u.uK.value = 1.25 * sstep(0, 0.14, f.t) + 0.1; f.u.uA.value = a * sstep(0, 0.08, f.t) * (1 - out); f.u.uGone.value = out * 0.9; }); }
  /** Đôi cánh kết từ lông thật, xoè ra quanh `at`. */
  protected pinions(k: 'long' | 'longlua', at: () => THREE.Vector3, face: () => THREE.Vector3, span: number, life: number, out = 0.72) { const bits = plumage((l, c) => this.bit(k, l, c, () => {}), life), w: Wings = { open: 0, flap: 0, gone: 0, heat: 0.5, at: new V(), face: new V(0, 0, 1), span }; if (!bits.length) return; this.run(life, (t, _dt, x) => { w.at.copy(at()); w.face.copy(face()); w.open = sstep(0.02, 0.5, t) * 1.15; w.flap = Math.sin(t * 5.6) * 0.20 * sstep(0.35, 0.7, t); w.gone = sstep(out, 0.99, x); w.heat = 0.55 + 0.5 * Math.exp(-t * 3); w.span = span * (0.7 + 0.3 * sstep(0, 0.45, t)); spread(this.F, bits, w); }); }
  /** Một chưởng nổ: chớp, vòng sóng, cánh hoa, bụi, máy rung. */
  protected blast(p: THREE.Vector3, r: number, c: Hue, c2: Hue) { const { fx } = this.h, g = this.foot(p); fx.burst.flash(p, r < 8 ? r * 1.1 : 6.5 + r * 0.29, c, 0.3); fx.burst.petals(p, Math.round(r * 9), c2, r * 1.5, 0.26); for (const k of [0.8, 1.5]) fx.ring(g, r * k, UP, c); fx.puff(g, 16, { v: r * 0.9, up: 1.4, size: 1.1, a: 0.3, life: 1.1, r: r * 0.4 }); }
  /** Hư ảnh tan hẳn sau `s` giây. */
  protected end(o: Ghost, s: number) { this.at(s, () => { o.g.visible = false; }); }
  /** Bỏ mọi chiêu đang dở. */
  clear() { this.runs.length = 0; for (const L of Object.values(this.ghosts)) for (const o of L!) o.g.visible = false; }
  get busy() { return this.runs.length > 0; }
  /** Hư ảnh khổng lồ đang hiện rõ cỡ nào. */ protected get loom() { for (const L of Object.values(this.ghosts)) for (const o of L!) if (o.g.visible && o.size > 6) return o.u.uGA.value; return 0; }
  protected tick(dt: number) { for (const r of [...this.runs]) { if (r.tok?.dead) { this.runs.splice(this.runs.indexOf(r), 1); continue; } r.t += dt; this.tok = r.tok; if (r.f(r.t, dt, clamp(r.t / r.len, 0, 1)) === false || r.t >= r.len) this.runs.splice(this.runs.indexOf(r), 1); } this.tok = null; }
}
