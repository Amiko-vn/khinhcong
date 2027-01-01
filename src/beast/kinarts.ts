import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import type { Brush } from '../ma/brush';
import { clamp, damp, mix, sstep } from '../core/noise';
import type { ConArt } from './con';
import type { DragonArt } from './dragon';
import { Calf, Drake } from './drift';
import { Feats, type Cast } from './feats';
import type { KinArt, KinId } from './kin';
import type { QuadArt } from './quad';
import { Luan, type LuanArt } from './loan';
import { spectre } from './spectre';
import { DOWN, Stage, UP, type Ghost, type Props } from './stage';
import { rnd } from './spring';
import { TAIL_CELLS, WING_CELLS, type Bit } from './forms';
import { BREED } from './thu';

const V = THREE.Vector3;
const FIRE: Hue = [2.2, 0.95, 0.22], EMBER: Hue = [2.4, 1.7, 0.6], JADE: Hue = [0.75, 1.6, 1.35], ROSE: Hue = [2.0, 0.95, 1.25], WIND: Hue = [0.35, 1.45, 1.95], PALE: Hue = [1.3, 1.9, 2.0];
/** Chưởng thường (loại 1) nhẹ hơn chưởng mạnh (loại 3) chừng này lần, nên nhân lên cho bằng. */ const LIGHT = 2.2;
/** Những gì một chiêu cần chạm tới ngoài đời. */
export interface Hand extends Props {
  player: Player;
  /** Đánh mọi kẻ địch trong `r` mét quanh `p`; `power`: gấp mấy một đòn cùng loại của người chơi. */ strike(p: THREE.Vector3, r: number, kind: PalmKind, power: number, d: THREE.Vector3): THREE.Vector3 | null;
  heal(part: number): void; /** Hút kẻ địch về giữa. */ suck(p: THREE.Vector3, r: number, k: number, dt: number): void;
}
/** Con đang ra chiêu và mục tiêu của nó, hỏi lại mỗi khung vì cả hai đều chạy. */
export interface Aim { at(): THREE.Vector3; /** Mục tiêu đang chạy nhanh cỡ nào, về đâu. */ vel(): THREE.Vector3; /** Chỗ miệng, gạc hay ngực của linh thú. */ from(): THREE.Vector3; /** Còn đánh được không. */ live(): boolean }
interface Bolt { kind: string; hue: Hue; p: THREE.Vector3; v: THREE.Vector3; t: number; wait: number; a: number; size: number; power: number; to: () => THREE.Vector3; hold: (() => [THREE.Vector3, THREE.Vector3]) | null; fixed: boolean; done: (p: THREE.Vector3) => void; /** Sợi lông thật của viên đạn này. */ quill?: Bit | null }

/** Bộ màu và tranh của hai loài chim: Thanh Loan dùng gió, Chu Tước dùng lửa. */
export interface Tone { hue: Hue; pale: Hue; bolt: string; cry: (s: Sound) => void }
const GALE: Tone & { seal: string } = { hue: WIND, pale: PALE, bolt: 'vu', cry: s => s.trill(0.5), seal: 'loan-tran' };
/** Màu, đạn và tiếng của các con khác. */
export const TONES = {
  tuoc: { hue: FIRE, pale: EMBER, bolt: 'lua', cry: s => s.screech(0.35) }, tho: { hue: [1.5, 1.0, 2.3], pale: [2.2, 1.35, 1.9], bolt: 'ho', cry: s => s.shimmer(true) },
  tlong: { hue: [0.30, 1.55, 1.75], pale: [1.5, 2.1, 1.7], bolt: 'thuy', cry: s => s.roar(0.35, 1.25) }, con: { hue: [0.40, 1.35, 2.2], pale: [1.2, 1.9, 2.3], bolt: 'sao', cry: s => s.song(0.5, 1.5) }, bho: { hue: [1.25, 1.55, 1.95], pale: [2.2, 1.75, 0.85], bolt: 'sao', cry: s => s.roar(0.5, 1.1) }, hvu: { hue: [0.35, 1.35, 1.45], pale: [1.5, 1.9, 1.6], bolt: 'thuy', cry: s => s.toll(0.5) },
} satisfies Record<string, Tone>;
/** Thân của linh thú lúc đứng trên sân khấu. */
export interface Poser { pos: THREE.Vector3; heart(): THREE.Vector3; mouth(): THREE.Vector3; yaw(): number; size: number }

/** Tuyệt kỹ của linh thú. Kỳ lân: xông lửa, phun hồng liên, Đạp Thiên. Linh lộc: hoa vũ, cây hồi xuân, Bôn Nguyệt. Thanh loan: vũ tiễn, trảm phong, Cửu Thiên Loan Vũ. Các con khác diễn trên sân khấu của yêu thú (`rites`), nhưng đánh vào địch của chủ. */
export class KinArts extends Stage<Hand> {
  private bolts: Bolt[] = []; readonly rites: Feats; private fit = new Set<string>();
  constructor(h: Hand) { super(h); this.rites = new Feats(h); this.group.add(this.rites.group); }
  /** Tranh và hư ảnh đã sẵn, gọi tuyệt kỹ được. */
  override able(id: string) { return this.fit.has(id); }
  /** Linh thú vừa theo chủ: dựng sẵn hư ảnh và tải tranh chiêu, để lúc ra chiêu khỏi khựng. */
  async ready(id: KinId, art: KinArt[KinId], gl: THREE.WebGLRenderer) {
    if (this.asked.has(id)) return; this.asked.add(id);
    try {
      const B = this.h.brush(); await B?.load(id === 'lan' || id === 'loc' || id === 'loan' ? id : `k-${id}`, gl); await B?.load('thu', gl); const L: Ghost[] = [];
      if (id === 'lan') L.push(this.quad(art as QuadArt, BREED.lan, 12.5, [1.7, 0.50, 0.07], [1.15, 0.50, 0.10])); else if (id === 'loc') for (const s of [4.6, 3.7, 3.7, 3.1, 3.1]) L.push(this.quad(art as QuadArt, BREED.loc, s, [0.62, 1.0, 0.95], [0.42, 0.80, 0.72], 1.05));
      else if (id === 'loan' || id === 'tuoc') { const e = new Luan(art as LuanArt, id === 'loan' ? 13 : 14); L.push({ g: e.group, u: id === 'loan' ? spectre(e.group, [0.30, 0.90, 1.25], [0.25, 0.80, 0.95], -0.2, 0.45) : spectre(e.group, [2.5, 0.74, 0.10], [2.3, 1.05, 0.22], -0.2, 0.45), q: null, e, size: 13 }); }
      else if (id === 'tlong') await this.rites.summon(id, new Drake(art as DragonArt, null, 1.15)); else if (id === 'con') await this.rites.summon(id, new Calf(art as ConArt, 17)); else await this.rites.ready(id, art as QuadArt, BREED[id]);
      if (L.length) await this.keep(id, L); this.fit.add(id);
    } catch (e) { this.asked.delete(id); console.warn(e); }
  }
  /** Hướng nằm ngang từ người xem tới `p`. */
  private ahead(p: THREE.Vector3) { const P = this.h.player, d = p.clone().sub(this.h.eye).setY(0); if (d.lengthSq() < 9) d.copy(p).sub(P.pos).setY(0); if (d.lengthSq() < 1) d.set(Math.sin(P.yaw), 0, Math.cos(P.yaw)); return d.normalize(); }

  // ——— Hoả Vân Kỳ Lân
  /** Liệt Vân Xung: cả thân cháy thành đầu kỳ lân lửa. Gọi lúc bắt đầu lao, `on` còn đúng thì lửa còn bám. */
  wrap(at: () => THREE.Vector3, dir: () => THREE.Vector3, on: () => boolean, life: number) {
    this.sheath('lua', at, dir, on, life, 5.6, undefined, 0.8, 0.10);
  }
  /** Cú húc trúng: sen lửa nhỏ bật lên, đất nứt. */
  gore(p: THREE.Vector3, d: THREE.Vector3) { const { fx, sound, kick } = this.h, B = this.h.brush(), g = this.foot(p); this.h.strike(p, 2.6, 3, 1.15, d); this.blast(p, 4, FIRE, EMBER); fx.burst.slash(p, 7, FIRE, 0.34); this.lotus(g, 2.8, 1.2, 0.24); B?.crack(g, 4.2, FIRE); this.at(0.18, () => this.h.strike(p, 3.2, 6, 2.4, UP)); sound.thud(0.9); kick(0.45); }
  /** Hồng Liên Thổ Tức: luồng lửa từ miệng, quét theo mục tiêu. */
  breath(a: Aim, len: number) {
    const { fx, sound } = this.h; let hit = 0; sound.whoosh(1); sound.charge(0.5); const d = new V(), q = new V();
    for (let i = 0; i < 2; i++) this.flow('lua', len + 0.4, { rad: (i ? [0.10, 0.22, 0.42, 0.62, 0.80, 0.70] : [0.16, 0.46, 0.95, 1.50, 2.05, 2.15]), len: 1, along: true, rep: [i ? 1.3 : 0.9, 2], run: [i ? 3.2 : 2.3, 0.4], climb: 0.4, spin: 5, ridge: 0.12, twist: 8, rough: 1.1, wob: [0.5, 7, 9], layers: [1, 0.62, i ? 0 : 1.32], dark: i ? 0.6 : 0.95, order: 11 + i * 0.1, ends: [0.01, 0.55] }, f => { const m = a.from(); d.subVectors(a.at(), m); const l = Math.min(21, d.length() + 3.5); d.normalize(); f.m.position.copy(m); this.F.aim(f.m, d); const out = sstep(len, len + 0.38, f.t), g = l / 14; f.m.scale.set(0.55 + 0.45 * g, 1, 0.55 + 0.45 * g); f.u.uLen.value = l; f.u.uNear.value = 3; f.u.uK.value = sstep(0, 0.28, f.t) * 1.25; f.u.uA.value = 1 - sstep(0.5, 1, out); f.u.uGone.value = out * 0.95; });
    this.run(len, (t, dt) => { const m = a.from(), e = a.at(); d.subVectors(e, m).normalize(); if (Math.random() < dt * 55) fx.mote(m.clone().addScaledVector(d, rnd(0.5, 9)), q.copy(d).multiplyScalar(rnd(8, 18)).add(new V(rnd(-2.5, 2.5), rnd(-0.5, 3.5), rnd(-2.5, 2.5))), rnd(0.10, 0.24), rnd(0.35, 0.7), Math.random() < 0.4 ? EMBER : FIRE); if (t > 0.18 + hit * 0.21 && hit < 5) { hit++; this.h.strike(e, 2.4, 6, 1.6, d.clone()); if (hit % 2) fx.burst.flash(e, 1.5, FIRE, 0.14); } });
  }
  /** Kỳ Lân Đạp Thiên: hư ảnh kỳ lân lửa cao hơn mười mét chồm lên sau lưng địch rồi giáng hai vó, sen lửa nở tung. */
  trample(a: Aim) {
    const o = this.ghosts.lan?.[0], B = this.h.brush(); if (!o || !B) return; const { fx, sound } = this.h, q = o.q!, c0 = a.at(), away = this.ahead(c0);
    let foe = c0.clone(), base = this.foot(c0), hit = false, burn = 0; const DOWN_AT = 2.05, pos = new V(); this.seal('lan-tran', () => base, 11.5, 4.6, 0.5); this.rim(() => base, 11.7, 4.6, FIRE); B.crack(base, 5, FIRE); sound.charge(1.6); sound.roar(0.55, 0.8); fx.burst.pillar(base.clone().setY(base.y - 2), 34, 7, FIRE, 1.4);
    this.at(0.55, () => { sound.roar(1, 0.62); this.h.kick(0.35); });
    this.run(4.4, (t, dt) => {
      if (t < 1.7) { foe.lerp(a.at(), damp(5, dt)); base.lerp(this.foot(foe), damp(5, dt)); away.lerp(this.ahead(foe), damp(4, dt)).normalize(); } const yaw = Math.atan2(-away.x, -away.z); this.h.dim(t < 3 ? 0.55 : 0); o.g.visible = true; const land = sstep(1.72, DOWN_AT, t), leap = Math.sin(Math.PI * clamp((t - 1.45) / (DOWN_AT - 1.45), 0, 1)); pos.copy(base).addScaledVector(away, mix(11.5, 7.2, land)); pos.y = base.y + leap * 4.2;
      q.act.rear = t > 0.75 && t < 1.78 ? 1.15 : 0; q.act.roar = t > 0.5 && t < 1.7 ? 1 : t > 2.5 ? 0.3 : 0; q.act.crouch = t < 0.6 ? 0.5 : t > DOWN_AT && t < 2.45 ? 0.9 : 0; q.act.leap = t > 1.5 && t < DOWN_AT - 0.1 ? 0.5 : 0; q.glow.uRage.value = 1; q.look = foe; q.pose(dt, pos, yaw, 0, null); o.u.uGK.value = sstep(0.1, 0.95, t); o.u.uGA.value = 1.0 * (1 - sstep(2.9, 4.2, t)); if (t > 2.9) o.u.uGK.value = 1 - sstep(2.9, 4.4, t) * 0.9;
      if (t < 2.1 && Math.random() < dt * 70) { const e = Math.random() * 6.283, r = rnd(6, 12); fx.mote(base.clone().add(new V(Math.cos(e) * r, rnd(0, 1), Math.sin(e) * r)), new V(-Math.cos(e) * r * 0.5, rnd(3, 10), -Math.sin(e) * r * 0.5), rnd(0.14, 0.3), rnd(0.6, 1.2), Math.random() < 0.3 ? EMBER : FIRE); }
      if (!hit && t >= DOWN_AT) { // hai vó giáng xuống
        hit = true; this.h.strike(foe, 11, 3, 6.5, DOWN); this.blast(foe, 11, FIRE, EMBER); this.lotus(base, 7.5, 2.4, 0.5); this.vortex('lua', () => base, 17, 4.5, 1.6, { a: 0.8 }); B.crack(base, 12, FIRE); fx.ring(base, 15, UP, FIRE); fx.burst.pillar(base.clone().setY(base.y - 4), 60, 11, EMBER, 1.2); this.motes(foe, 70, 3, e => e.multiplyScalar(rnd(6, 17)).setY(Math.abs(e.y) + rnd(3, 9)), 0.24, 1.2, FIRE); sound.thunder(0.9, 0); sound.thud(1); this.h.kick(1); this.h.dim(0.9);
      } else if (hit && burn < 4 && t > DOWN_AT + 0.35 + burn * 0.38) { burn++; this.h.strike(foe, 8, 6, 2.6, UP); for (let i = 0; i < 3; i++) { const e = Math.random() * 6.283, r = rnd(2, 8), s = rnd(2.2, 4); this.lotus(this.foot(base.clone().add(new V(Math.cos(e) * r, 0, Math.sin(e) * r))), s * 0.5, 1.0, 0.2); } sound.thud(0.35); }
    }); this.end(o, 4.4);
  }

  // ——— Bạch Ngọc Linh Lộc
  /** Gạc sáng lên: gió ngọc cuốn quanh đôi gạc thành một vành miện. */
  crown(at: () => THREE.Vector3, size: number, life: number) { if (!this.F.has('gio')) return; this.flow('gio', life, { rad: [0.10, 0.20, 0.30, 0.36, 0.40, 0.46].map(k => k * size), len: size * 0.5, rep: [1, 1], run: [0.8, 0.15], climb: 2, spin: 3, ridge: 0.06, twist: 4, rough: 0.3, layers: [1, 0.6, 0], c: JADE, hot: [1.1, 1.2, 1.0], dark: 0.3, order: 10.6, ends: [0.15, 0.6] }, (f, x) => { f.m.position.copy(at()); f.m.position.y -= size * 0.18; f.u.uK.value = sstep(0, 0.5, x) * 1.3; f.u.uNear.value = 3; f.u.uA.value = 0.8 * Math.sin(Math.PI * Math.min(1, x * 1.05)); f.u.uGone.value = sstep(0.6, 1, x) * 0.8; }); this.run(life * 0.8, (_t, dt) => { for (let i = 0; i < 2; i++) if (Math.random() < dt * 45) { const e = Math.random() * 6.283, r = size * 0.35; this.h.fx.mote(at().add(new V(Math.cos(e) * r, rnd(-0.2, 0.9), Math.sin(e) * r)), new V(-Math.sin(e) * 2, rnd(0.5, 1.6), Math.cos(e) * 2), rnd(0.05, 0.11), 0.7, i ? ROSE : JADE); } }); }
  /** Cây đào ngọc mọc lên: thân cành hoa lá thật. `h`: cao mấy mét. */
  private tree(at: () => THREE.Vector3, h: number, life: number, quick: number) { const y = Math.random() * 6.283; this.bit('cay', life, [0.95, 1.05, 1.02], (b, x) => { const up = 1 - (1 - clamp(b.t / quick, 0, 1)) ** 3, k = (h / 5.6) * (0.15 + 0.85 * up); b.p.copy(at()); b.q.setFromAxisAngle(UP, y + up * 0.8); b.s.set(k * (0.6 + 0.4 * up), k, k * (0.6 + 0.4 * up)); b.gone = Math.max(1 - sstep(0, 0.35, b.t), sstep(0.80, 1, x)); }); }
  /** Ngọc Giác Hoa Vũ: `n` dải gió hoa đào bay vòng cung tới mục tiêu, trúng thì nở hoa và hồi chút khí huyết cho chủ. */
  blossom(a: Aim, n: number, power = 0.8) { const { fx, sound } = this.h; sound.shimmer(true); for (let i = 0; i < n; i++) { const s = i - (n - 1) / 2, v0 = a.at().sub(a.from()).normalize(), side = new V().crossVectors(UP, v0).normalize(); this.bolts.push({ kind: 'gio', hue: JADE, p: a.from(), v: v0.multiplyScalar(13).addScaledVector(side, s * 13).add(new V(0, 9 - Math.abs(s) * 3, 0)), t: 0, wait: i * 0.13, a: 1, size: 0.62, power, to: () => a.at(), hold: () => [a.from(), UP], fixed: false, done: p => { fx.burst.flash(p, 3, ROSE, 0.25); fx.burst.petals(p, 22, ROSE, 7, 0.20); this.h.heal(0.012); } }); } }
  /** Vạn Mộc Hồi Xuân: trận hoa nở dưới chân chủ, cây ngọc mọc lên sau lưng, mưa cánh hoa đưa khí huyết về. */
  spring(len = 4.6) {
    const B = this.h.brush(); if (!B) return; const { fx, sound, player } = this.h, g = () => { const p = player.pos; return p.clone().setY(player.mode === 'ground' ? p.y + 0.1 : p.y - 0.4); }; this.seal('loc-tran', g, 4.6, len, 0.35); const root = g(), back = new V(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)); root.addScaledVector(back, 2.4); sound.ascend(false); sound.shimmer(true); let n = 0;
    this.tree(() => root.lerp(g().addScaledVector(back, 2.4), 0.08), 9.5, len + 0.8, 1.1); this.rim(g, 4.7, len, JADE, 0.5);
    this.run(len, (t, dt) => { if (t > 0.5 + n * 0.5 && n < 8) { n++; this.h.heal(0.032); fx.ring(g(), 2.6, UP, JADE); } if (Math.random() < dt * 30) { const e = Math.random() * 6.283, r = rnd(0.6, 4); fx.mote(root.clone().add(new V(Math.cos(e) * r, rnd(3, 8), Math.sin(e) * r)), new V(rnd(-0.6, 0.6), rnd(-1.8, -0.8), rnd(-0.6, 0.6)), rnd(0.07, 0.14), 2.2, Math.random() < 0.55 ? ROSE : JADE); } if (Math.random() < dt * 26) { const e = Math.random() * 6.283; fx.mote(g().add(new V(Math.cos(e) * 2.6, 0.1, Math.sin(e) * 2.6)), new V(-Math.cos(e) * 1.6, rnd(0.8, 2), -Math.sin(e) * 1.6), 0.10, 1.3, JADE); } }); fx.burst.petals(g().setY(g().y + 2), 40, ROSE, 6, 0.2);
  }
  /** Vạn Lộc Bôn Nguyệt: trăng ngọc dâng lên sau lưng địch, năm hư ảnh linh lộc từ sau lưng chủ phi qua, xuyên địch mà chạy về trăng. */
  stampede(a: Aim) {
    const L = this.ghosts.loc, B = this.h.brush(); if (!L || !B) return; const { fx, sound, player } = this.h, c0 = a.at(), f = this.ahead(c0), s = new V(f.z, 0, -f.x), foe = c0.clone(), yaw = Math.atan2(f.x, f.z), start = player.pos.clone().addScaledVector(f, -9);
    sound.toll(0.8); sound.shimmer(true); this.moon = 4.4; const moon = B.card('loc-trang', 6.2, 'stand', { warp: 0.003, dark: 1.3, order: 7.2 }), m0 = c0.clone().addScaledVector(f, 52); moon.tick = (k, x) => { const up = sstep(0, 1.6, k.t); k.m.position.set(m0.x, c0.y + mix(2, 19, up), m0.z); k.m.scale.set(46, 46, 1); k.u.uA.value = 0.46 * sstep(0, 0.9, k.t) * (1 - sstep(0.82, 1, x)); k.u.uGone.value = (1 - up) * 0.45 + sstep(0.82, 1, x) * 0.5; };
    this.seal('loc-tran', () => this.foot(foe), 8, 5.2, 0.4);
    L.forEach((o, i) => { // con đầu đàn chạy giữa, bốn con toả hai bên
      const lane = [0, -3.4, 3.4, -6.4, 6.4][i], late = 0.75 + [0.34, 0, 0.16, 0.30, 0.46][i], v = 27, q = o.q!, p = start.clone().addScaledVector(s, lane).addScaledVector(f, -Math.abs(lane) * 0.6), reach = foe.clone().sub(p).setY(0).dot(f), T0 = reach / v, pos = new V(), was = p.clone(); let hit = false; const d = f.clone();
      this.at(late, () => this.sheath('gio', () => pos.clone().setY(pos.y + o.size * 0.5), () => d, () => true, T0 + 1.3, o.size * 1.8, JADE, 0.5, 0.05));
      this.run(late + T0 + 1.5, (t0, dt) => {
        const t = t0 - late; if (t < 0) return; if (t < T0 * 0.7) foe.lerp(a.at(), damp(1.2, dt)); const along = v * t, near = clamp(along / Math.max(1, reach), 0, 1); pos.copy(p).addScaledVector(f, along).addScaledVector(s, -lane * 0.72 * sstep(0.2, 1, near) * (1 - sstep(1.05, 1.6, along / Math.max(1, reach)))); const gy = this.floor(pos, 4); pos.y = Math.max(gy, mix(Math.max(gy, player.pos.y), Math.max(gy, foe.y - o.size * 0.42), sstep(0.15, 0.95, near))) + Math.max(0, along - reach) * 0.34; // vượt qua địch rồi thì chạy chếch lên trăng
        d.subVectors(pos, was); if (d.lengthSq() > 1e-6) d.normalize(); else d.copy(f); was.copy(pos); o.g.visible = true; q.act.air = 1; q.act.butt = Math.abs(along - reach) < 5 ? 1 : 0; q.glow.uRage.value = 1; q.look = near < 1 ? foe : null; q.pose(dt, pos, yaw, v, null, clamp(d.y * 0.8, -0.5, 0.5)); o.u.uGK.value = sstep(0, 0.35, t); o.u.uGA.value = 1 - sstep(T0 + 0.75, T0 + 1.45, t);
        for (let j = 0; j < 2; j++) if (Math.random() < dt * 55) fx.mote(q.at([9, 13, 17, 21][Math.floor(Math.random() * 4)]), new V(rnd(-1, 1), rnd(0, 1.5), rnd(-1, 1)), rnd(0.10, 0.2), rnd(0.6, 1.3), j ? ROSE : JADE);
        if (!hit && along > reach - 1.5) { hit = true; const e = a.at(); if (i) { this.h.strike(e, 3.6, 3, 0.95, f); fx.burst.flash(e, 5, JADE, 0.25); fx.burst.petals(e, 26, ROSE, 10, 0.24); fx.burst.slash(e, 7, JADE, 0.3); sound.thud(0.55); this.h.kick(0.3); } }
      }); this.end(o, late + T0 + 1.5);
      if (!i) this.at(late + T0 + 0.28, () => { const e = a.at(); this.h.strike(e, 8, 3, 3.4, f); this.blast(e, 8, JADE, ROSE); fx.burst.petals(e, 90, ROSE, 15, 0.3); { const g = this.foot(e); this.tree(() => g, 12, 2.6, 0.5); } for (let j = 0; j < 3; j++) fx.ring(e, 6 + j * 5, j ? UP : f, JADE); this.h.heal(0.18); sound.ascend(true); sound.thunder(0.4, 0); this.h.kick(0.8); });
    });
    this.run(3, t => { this.h.dim(t < 2.6 ? 0.45 : 0); });
  }

  // ——— Thanh Loan
  /** Thanh Vũ Tiễn: lông vũ ánh sáng xoè thành quạt sau lưng, rồi lần lượt phóng đi. */
  volley(a: Aim, face: () => THREE.Vector3, n: number, power = 0.75, T: Tone = GALE, size = 0.62, wide = 1) { const { fx, sound } = this.h; T.cry(sound); for (let i = 0; i < n; i++) { const x = n > 1 ? i / (n - 1) - 0.5 : 0, wait = 0.55 + Math.abs(x) * 0.5 + (i % 2) * 0.05; this.bolts.push({ kind: T.bolt, hue: T.hue, p: a.from(), v: new V(), t: 0, wait, a: 0, size, power, to: () => a.at(), fixed: false, hold: () => { const f = face(), s = new V().crossVectors(UP, f).normalize(), u = new V().crossVectors(f, s), g = x * 2.5; return [a.from().addScaledVector(s, Math.sin(g) * 2.3 * wide).addScaledVector(u, Math.cos(g) * 1.9 * wide - 0.4).addScaledVector(f, -0.7), f.clone().multiplyScalar(0.72).addScaledVector(s, Math.sin(g) * 0.75).addScaledVector(u, Math.cos(g) * 0.55).normalize()]; }, done: p => { fx.burst.flash(p, 2.2, T.hue, 0.18); this.motes(p, 9, 0.3, e => e.multiplyScalar(rnd(3, 8)), 0.10, 0.5, T.hue); if (i % 3 === 0) fx.burst.petals(p, 6, T.hue, 6, 0.18); sound.thud(0.22); } }); } }
  /** Liệt Phong Trảm: loan bổ nhào lướt qua, để lại một vành nguyệt khổng lồ cắt ngang mục tiêu. */
  reap(p: THREE.Vector3, d: THREE.Vector3, T: Tone = GALE) { const { fx, sound } = this.h, B = this.h.brush(); this.h.strike(p, 3.4, 3, 1.3, d); const side = new V().crossVectors(UP, d).normalize(); B?.arc(() => p.clone().addScaledVector(d, -1), Math.atan2(d.x, d.z), 0, 6.5, 'quet', T.hue); B?.arc(() => p.clone(), Math.atan2(d.x, d.z), 0, 5, 'bo', T.pale); fx.burst.slash(p, 9, T.hue, 0.36); fx.burst.flash(p, 5, T.hue, 0.22); for (let i = 0; i < 26; i++) fx.mote(p, d.clone().multiplyScalar(rnd(2, 12)).addScaledVector(side, rnd(-13, 13)).setY(rnd(-2, 5)), rnd(0.08, 0.16), rnd(0.4, 0.8), i % 3 ? T.hue : T.pale); fx.burst.petals(p, 16, T.hue, 9, 0.2); sound.whoosh(1); sound.thud(0.7); this.h.kick(0.35); }
  /** Cửu Thiên Loan Vũ: thanh loan khổng lồ xoè cánh ngay trước mặt chủ, bổ xuống địch rồi lượn vòng mà cuốn lên một cơn lốc; lông vũ thật xoáy quanh lốc, lông khác từ trời rơi cắm xuống đất. */
  tempest(a: Aim) {
    const T = GALE, o = this.ghosts.loan?.[0], B = this.h.brush(); if (!o || !B) return; const { fx, sound, player } = this.h, e = o.e!, c0 = a.at(), f = this.ahead(c0), s = new V(f.z, 0, -f.x), foe = c0.clone(), base = this.foot(c0), OPEN = 0.92, SPIN = 1.3, END = 4.6, H = 20, R = 7.6; let n = 0, rain = 0; this.seal(T.seal, () => base, 9.5, 5, 0.7); sound.screech(0.5); sound.charge(1.2);
    const hang = (t: number, v: THREE.Vector3) => v.copy(player.pos).addScaledVector(f, 10.5 + t * 1.5).setY(player.pos.y + mix(1.5, 6.6, sstep(0, 0.8, t))), P = (t: number, out: THREE.Vector3) => { if (t < OPEN) return hang(t, out); const k = (t - OPEN) / 0.95; if (k < 1) { const g = 1 - k, A = hang(OPEN, new V()); return out.copy(A).multiplyScalar(g * g).addScaledVector(foe.clone().addScaledVector(f, -3).setY(foe.y + 0.5), 2 * g * k).addScaledVector(foe.clone().addScaledVector(f, 14).addScaledVector(s, -7).setY(foe.y + 9), k * k); } const t1 = t - OPEN - 0.95, w = t1 * 1.55, r = mix(15.7, 12, sstep(0, 2.5, t1)), a0 = Math.atan2(-7, 14); return out.copy(foe).addScaledVector(f, Math.cos(w + a0) * r).addScaledVector(s, Math.sin(w + a0) * r).setY(foe.y + 9 + t1 * 3.4); }, pos = new V(), nxt = new V(), dir = f.clone(), want = new V();
    this.run(5.3, (t, dt) => {
      if (t < SPIN) { foe.lerp(a.at(), damp(4, dt)); base.lerp(this.foot(foe), damp(4, dt)); } this.h.dim(t < END ? 0.5 : 0); o.g.visible = true; P(t, pos); P(t + 0.03, nxt); want.subVectors(nxt, pos).normalize(); if (t < OPEN) want.copy(f).setY(0.42 * (1 - sstep(0.55, OPEN, t))).normalize(); dir.lerp(want, t < 0.02 ? 1 : damp(13, dt)).normalize(); // xoè cánh tại chỗ, rồi mới chúi đầu lao
      e.wing.fold = 0.92 * (1 - sstep(0.05, 0.6, t)) + 0.45 * sstep(OPEN, OPEN + 0.2, t) * (1 - sstep(SPIN + 0.1, SPIN + 0.5, t)); e.wing.rear = 0.75 * (1 - sstep(0.6, OPEN, t)); e.wing.beat = t < OPEN ? 0.55 * sstep(0.35, 0.7, t) : t < SPIN + 0.3 ? 0.12 : 0.55; e.wing.rate = t < OPEN ? 4.5 : 3; e.glow.uRage.value = 1; e.call = t > 0.15 && t < 1.2 ? 1 : 0; e.feel.look = foe; e.pose(dt, pos, dir); o.u.uGK.value = sstep(0, 0.4, t); o.u.uGA.value = 1 - sstep(4.2, 5.2, t);
      for (let i = 0; i < 2; i++) if (Math.random() < dt * 60) fx.mote(e.tip(new V()), dir.clone().multiplyScalar(2).add(new V(rnd(-1.5, 1.5), rnd(-1.5, 1.5), rnd(-1.5, 1.5))), rnd(0.14, 0.3), rnd(0.8, 1.6), i ? T.hue : T.pale);
      if (t > SPIN && t < END) { this.h.suck(foe, 16, 7, dt); if (Math.random() < dt * 70) { const w = Math.random() * 6.283, y = rnd(0, 16), r = 1.8 + y * 0.36; fx.mote(base.clone().add(new V(Math.cos(w) * r, y, Math.sin(w) * r)), new V(Math.sin(w) * 16, rnd(2, 6), -Math.cos(w) * 16), rnd(0.10, 0.22), 0.55, Math.random() < 0.4 ? T.pale : T.hue); } }
      if (t > SPIN + 0.1 + n * 0.33 && n < 9) { n++; this.h.strike(foe, 6.5, 6, 2.2, UP); fx.burst.slash(foe.clone().add(new V(rnd(-1, 1), rnd(-0.5, 2), rnd(-1, 1))), rnd(5, 8), T.hue, 0.26); if (n % 3 === 1) sound.whoosh(0.8); }
      if (t > SPIN + 0.15 && rain < 30 && t > SPIN + 0.15 + rain * 0.095) { rain++; const w = Math.random() * 6.283, r = 2 + Math.sqrt(Math.random()) * 9, to = base.clone().add(new V(Math.cos(w) * r, 0, Math.sin(w) * r)); to.y = this.floor(to.setY(to.y + 2)); const p0 = to.clone().add(new V(-f.x * 5 + rnd(-3, 3), 19, -f.z * 5 + rnd(-3, 3))); this.bolts.push({ kind: T.bolt, hue: T.hue, p: p0, v: to.clone().sub(p0).normalize().multiplyScalar(40), t: 0, wait: 0, a: 1, size: rnd(0.8, 1.35), power: 0.5, to: () => to, hold: null, fixed: true, done: p => { fx.burst.flash(p, 1.6, T.hue, 0.16); fx.ring(p, 1.8, UP, T.hue); } }); }
    });
    this.at(SPIN, () => { sound.thunder(0.35, 0); sound.whoosh(1); this.h.kick(0.6); this.h.strike(foe, 7, 3, 1.4, f); this.blast(foe, 7, T.hue, T.pale); const L = END - SPIN + 0.7; this.vortex('gio', () => base, H, R, L, { c: T.hue, hot: [0.95, 1.15, 1.2] }); this.whirl(() => base, 'long', 64, H * 0.95, R, L, END - SPIN); });
    this.at(END, () => { this.h.strike(foe, 9, 3, 2.6, UP); this.blast(foe, 9, T.hue, T.pale); for (const r of [10, 17, 25]) fx.ring(foe, r, UP, T.hue); B.crack(base, 8, T.hue); sound.thunder(0.7, 0); sound.screech(0.9); this.h.kick(0.9); }); this.end(o, 5.25);
  }
  /** Lông vũ thật xoáy quanh cơn lốc: chân lốc quay nhanh, lên cao toả rộng; tới giây `out` thì văng ra bốn phía rồi lả tả rơi. */
  private whirl(at: () => THREE.Vector3, k: 'long' | 'longlua', n: number, h: number, r: number, life: number, out: number) {
    const F = this.F, d = new V(), p = new V(), m = new V(); for (let i = 0; i < n; i++) { let w = Math.random() * 6.283, y = Math.random(), born = false; const v = new V(), wide = rnd(0.72, 1.12), L = rnd(1.0, 2.0), late = Math.random() * 0.5, tip = rnd(0.1, 0.5), roll = rnd(-0.6, 0.6), rise = rnd(0.16, 0.34), C = i % 4 ? WING_CELLS : TAIL_CELLS, b = this.bit(k, life + 0.9, [1, 1, 1], (q, _x, dt) => {
      if (q.t < out) { y += rise * dt; if (y > 1) y -= 1; const g = r * (0.24 + 0.84 * y * y + 0.06) * wide, om = 15 / (1.6 + g * 0.75); w -= om * dt; p.set(Math.cos(w) * g, y * h + 0.5, Math.sin(w) * g); d.set(Math.sin(w), tip, -Math.cos(w)).normalize(); m.set(Math.cos(w), roll, Math.sin(w)).normalize(); v.copy(d).multiplyScalar(om * g); const e = sstep(0, 0.08, y) * (1 - sstep(0.9, 1, y)) * sstep(late, late + 0.4, q.t); q.p.copy(at()).add(p); F.lay(q, q.p, d, m, L * (0.4 + 0.6 * e) * (e > 0.01 ? 1 : 0), L * 0.17); q.heat = 0.5; q.bend = 0.5; return; }
      if (!born) { born = true; v.set(Math.cos(w) * rnd(7, 15), rnd(3, 11), Math.sin(w) * rnd(7, 15)).addScaledVector(d.set(Math.sin(w), 0, -Math.cos(w)), 9); } v.multiplyScalar(1 - 1.6 * dt); v.y -= 7 * dt; q.p.addScaledVector(v, dt); d.copy(v).normalize(); m.set(Math.cos(w + q.t * 5), 0.6, Math.sin(w + q.t * 5)).normalize(); F.lay(q, q.p.clone(), d, m, L, L * 0.17); q.gone = sstep(out + 0.35, life + 0.85, q.t); }); if (!b) return; b.cell = C[i % C.length]; }
  }

  // ——— Nam Phương Chu Tước
  /** Chu Tước Phần Thiên: chim lao vào trận đồ hoá thành lửa; một nhịp im phăng phắc, rồi chu tước khổng lồ từ tro tàn vút thẳng lên, xoè đôi cánh che nửa trời. Mỗi nhịp đập cánh là một vòng sen lửa nở ra, lông lửa trút xuống như mưa. */
  phoenix(a: Aim) {
    const o = this.ghosts.tuoc?.[0], B = this.h.brush(); if (!o || !B) return; const { fx, sound } = this.h, e = o.e!, foe = a.at(), base = this.foot(foe), away = this.ahead(foe), RISE = 1.35, TOP = 2.15, END = 4.9, pos = new V(), dir = new V(), T = TONES.tuoc; let n = 0, rain = 0, up = false; this.seal('tuoc-tran', () => base, 10.5, 5.4, 0.8); sound.charge(1.2); this.h.dim(0.4);
    this.run(5.8, (t, dt) => {
      if (t < RISE - 0.2) { foe.lerp(a.at(), damp(5, dt)); base.lerp(this.foot(foe), damp(5, dt)); away.lerp(this.ahead(foe), damp(4, dt)).normalize(); } this.h.dim(t < END ? 0.6 : 0);
      if (t < RISE) { for (let i = 0; i < 3; i++) if (Math.random() < dt * 60) { const w = Math.random() * 6.283, r = rnd(5, 12); fx.mote(base.clone().add(new V(Math.cos(w) * r, rnd(0.1, 2), Math.sin(w) * r)), new V(-Math.cos(w) * r * 1.3, rnd(0, 1.5), -Math.sin(w) * r * 1.3), rnd(0.12, 0.26), 0.7, i ? T.hue : T.pale); } return; }
      const k = sstep(RISE, TOP, t), bob = Math.sin((t - TOP) * 2.9); pos.copy(base).addScaledVector(away, 5.5 * k).setY(base.y + mix(-5, 7.4, 1 - (1 - k) ** 2) + (t > TOP ? bob * 0.7 : 0)); dir.copy(away).negate().multiplyScalar(k).add(new V(0, 1.4 * (1 - k) + 0.05, 0)).normalize();
      o.g.visible = true; o.u.uGK.value = sstep(RISE, RISE + 0.35, t); o.u.uGA.value = 1 - sstep(END, 5.7, t); e.wing.fold = 0.9 * (1 - sstep(RISE + 0.25, TOP, t)); e.wing.beat = t < TOP ? 0.1 : 0.85; e.wing.rate = 2.9; e.wing.rear = 0.9 * k; e.glow.uRage.value = 1; e.call = sstep(RISE, RISE + 0.3, t) * (1 - sstep(3, 3.5, t)); e.feel.look = foe; e.pose(dt, pos, dir);
      for (let i = 0; i < 3; i++) if (Math.random() < dt * 60) fx.mote(i ? e.tip(new V()) : pos.clone().add(new V(rnd(-6, 6), rnd(-1, 1), rnd(-6, 6))), new V(rnd(-1.5, 1.5), rnd(-4, 0.5), rnd(-1.5, 1.5)), rnd(0.14, 0.32), rnd(0.7, 1.5), i === 1 ? T.pale : T.hue);
      if (!up) { up = true; this.h.strike(foe, 7, 3, 3.2, UP); this.blast(foe, 9, T.hue, T.pale); this.vortex('lua', () => base, 19, 5, 2); this.lotus(base, 6.5, 2.2, 0.45); B.crack(base, 11, T.hue); fx.burst.pillar(base.clone().setY(base.y - 3), 50, 8, T.hue, 1.2); sound.screech(1); sound.thunder(0.7, 0); this.h.kick(1); }
      if (t > TOP + 0.15 + n * 0.75 && n < 4) { const r = 3.4 + n * 2.6; n++; sound.whoosh(1); this.h.kick(0.4); this.h.strike(foe, 8, 3, 1.15, DOWN); fx.ring(base, r + 3, UP, T.hue); for (let i = 0; i < 5 + n; i++) { const w = (i / (5 + n)) * 6.283 + n, s = rnd(3.2, 4.6); this.lotus(this.foot(base.clone().add(new V(Math.cos(w) * r, 0, Math.sin(w) * r))), s * 0.5, 1.15, 0.22); } }
      if (t > TOP && t < END - 0.3 && t > TOP + rain * 0.11) { rain++; const w = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 9, to = base.clone().add(new V(Math.cos(w) * r, 0, Math.sin(w) * r)), p0 = pos.clone().add(new V(rnd(-7, 7), rnd(-1, 2), rnd(-3, 3))); this.bolts.push({ kind: 'lua', hue: T.hue, p: p0, v: to.clone().sub(p0).normalize().multiplyScalar(34), t: 0, wait: 0, a: 1, size: rnd(0.8, 1.2), power: 0.45, to: () => to, hold: null, fixed: true, done: p => { fx.burst.flash(p, 2.4, T.hue, 0.16); fx.ring(p, 2, UP, T.hue); } }); }
    }); this.at(END, () => { this.h.strike(foe, 9, 3, 2.2, UP); this.blast(foe, 9, T.pale, T.hue); sound.thud(0.9); this.h.kick(0.6); this.motes(pos, 90, 7, d => d.multiplyScalar(rnd(3, 9)), 0.26, 1.5, T.hue); }); this.end(o, 5.75);
  }
  /** Niết Bàn: chủ sắp gục thì lửa phượng bọc lấy, hai cánh mở ra, khí huyết sống lại. */
  rebirth() { const { fx, sound, player } = this.h, T = TONES.tuoc, p = () => player.pos.clone().setY(player.pos.y + 1); sound.screech(0.9); sound.ascend(true); this.h.kick(0.7); fx.burst.pillar(player.pos.clone().setY(player.pos.y - 2), 34, 5, T.hue, 1.3); this.blast(p(), 6, T.hue, T.pale); if (this.F.has('longlua', 'sen')) { this.seal('tuoc-tran', () => player.pos.clone().setY(player.pos.y + 0.1), 5, 2.6, 1.4); this.pinions('longlua', () => player.pos.clone().setY(player.pos.y + 1.4).add(new V(-Math.sin(player.yaw) * 0.5, 0, -Math.cos(player.yaw) * 0.5)), () => new V(Math.sin(player.yaw), 0, Math.cos(player.yaw)), 5.5, 2.2, 0.62); this.lotus(player.pos.clone(), 2.8, 1.8, 0.4); } this.h.strike(p(), 6, 3, 1.2, UP); }

  // ——— Bạch Hổ, Thiên Hồ
  /** Một vuốt xé qua `p`. */
  rip(p: THREE.Vector3, d: THREE.Vector3, way: number, T: Tone, size = 6, power = 1.15) { const { fx, sound } = this.h; this.rites.claw(p, d, size, T.hue, way, 0.4); this.rites.claw(p, d, size * 0.7, T.pale, way, 0.3); this.h.strike(p, 2.8, 3, power, d); fx.burst.flash(p, 3.4, T.hue, 0.16); this.motes(p, 14, 0.5, e => e.multiplyScalar(rnd(4, 11)), 0.12, 0.5, T.hue); sound.whoosh(0.7); sound.thud(0.6); this.h.kick(0.28); }
  /** Chấn Sơn Hống: ba đợt sóng âm, đất dưới chân địch nứt ra từng đợt. */
  quake(a: Aim, m: () => THREE.Vector3, T: Tone) { const { fx, sound } = this.h, d = () => a.at().sub(m()).normalize(); sound.roar(1, 0.85); this.rites.howl(m, d, 9, T.hue, 3, 0.7); for (let i = 0; i < 3; i++) this.at(0.18 + i * 0.22, () => { const p = a.at(), g = this.foot(p); this.h.strike(p, 3.6, i === 2 ? 3 : 6, i === 2 ? 1.0 : 1.5, d()); fx.ring(p, 2.5 + i * 1.6, d(), T.hue); fx.puff(g, 9, { v: 5, up: 1.4, size: 0.8, a: 0.3, life: 0.9, dir: d().multiplyScalar(5) }); if (i === 2) this.h.brush()?.crack(g, 4.5, T.hue); this.h.kick(0.25); }); }
  /** Bóng hồ tan thành cánh hoa lửa. */
  vanish(p: THREE.Vector3, T: Tone) { const { fx, sound } = this.h; fx.burst.flash(p, 3, T.hue, 0.22); fx.burst.petals(p, 24, T.pale, 6, 0.2); this.motes(p, 26, 0.9, e => e.multiplyScalar(rnd(1, 5)).setY(Math.abs(e.y) * 2 + 0.6), 0.16, 0.8, T.hue); sound.shimmer(false); }

  // ——— Huyền Vũ
  /** Địa Mạch Thạch Phong: đất chạy rạn tới chân địch rồi đội lên một ngọn đá. */
  spire(a: Aim, T: Tone) { const { fx, sound } = this.h, s = this.foot(a.from()), e = this.foot(a.at()), B = this.h.brush(), N = clamp(Math.round(s.distanceTo(e) / 2.2), 2, 8); sound.thud(1); this.h.kick(0.35); fx.ring(s, 4, UP, T.hue); for (let i = 1; i < N; i++) this.at(i * 0.05, () => { const g = s.clone().lerp(this.foot(a.at()), i / N).add(new V(rnd(-0.7, 0.7), 0, rnd(-0.7, 0.7))); g.y = Math.max(this.floor(g), g.y - 2); this.rites.crag(g, rnd(1.4, 2.4), T, 0.9); B?.crack(g, 2, T.hue); }); this.at(N * 0.05 + 0.08, () => { const p = a.at(), g = this.foot(p); this.rites.crag(g, 8.5, T, 1.5); for (let i = 0; i < 4; i++) { const w = i * 1.571 + 0.5; this.rites.crag(g.clone().add(new V(Math.cos(w) * 2.3, 0, Math.sin(w) * 2.3)), rnd(3.4, 4.8), T, 1.3); } this.h.strike(p, 3.6, 3, 2.1, UP); this.blast(p, 4, T.hue, T.pale); B?.crack(g, 5, T.hue); sound.thud(1); sound.thunder(0.25, 0); this.h.kick(0.6); }); }
  /** Mai ngọc che cho chủ `len` giây. */
  bulwark(len: number, T: Tone) { const { fx, sound, player } = this.h, b = { heart: () => player.pos.clone().setY(player.pos.y + 1), size: 1.75 }; this.rites.ward(b, len, 0.5); sound.toll(0.8); fx.ring(player.pos.clone().setY(player.pos.y + 0.1), 3, UP, T.hue); this.motes(b.heart(), 30, 1.6, e => e.multiplyScalar(rnd(0.5, 2)), 0.1, 1.2, T.hue); }

  // ——— Thanh Long, Tiểu Côn
  /** Thanh Long Dẫn Lôi: râu rồng dẫn sét, hai tia giáng trúng chỗ địch sắp tới. */
  levin(a: Aim, T: Tone) { const { fx, sound } = this.h; for (let i = 0; i < 2; i++) this.at(i * 0.42, () => { const g = this.foot(a.at().addScaledVector(a.vel(), 0.3)); this.rites.sealing('loi-tran', g, 3, 0.8, T.hue); this.run(0.42, (_t, dt) => { if (Math.random() < dt * 30) fx.burst.arc(a.from(), g.clone().setY(g.y + rnd(5, 12)), 0.05, T.hue, 0.12, 0.2, 1); }); this.at(0.42, () => { this.rites.smite(g, 20, T, 1.1, T.pale); this.h.strike(g.clone().setY(clamp(a.at().y, g.y, g.y + 9)), 3.2, 3, 1.35, DOWN); this.h.brush()?.crack(g, 3.8, T.hue); sound.thud(0.6); this.h.kick(0.35); }); }); }
  /** Phiên Lãng: côn con cuộn mình lao qua, kéo theo một cột nước xoáy. */
  surf(p: THREE.Vector3, d: THREE.Vector3, T: Tone) { const { fx, sound } = this.h, g = this.foot(p), B = this.h.brush(); this.h.strike(p, 3.4, 3, 1.5, d); if (this.F.has('nuoc')) this.vortex('nuoc', () => g, 8.5, 3, 1.1, { c: T.hue }); B?.arc(() => p.clone(), Math.atan2(d.x, d.z), 0, 5, 'quet', T.hue); fx.burst.flash(p, 4, T.hue, 0.2); fx.puff(p, 22, { v: 7, up: 2.5, size: 0.9, a: 0.4, c: [0.75, 0.95, 1], life: 1 }); this.motes(p, 26, 0.6, e => e.multiplyScalar(rnd(4, 12)).setY(Math.abs(e.y) * 3 + 2), 0.14, 0.9, T.pale); this.at(0.3, () => this.h.strike(p, 3.4, 6, 1.6, UP)); sound.whoosh(1); sound.thud(0.5); this.h.kick(0.3); }

  /** Diễn tuyệt kỹ chung với yêu thú. `force`: sức cả chiêu, tính theo chưởng mạnh của chủ. */
  act(id: KinId, a: Aim, b: Poser, hue: Hue, pale: Hue, force: number, go: (F: Feats, c: Cast) => void) {
    const c: Cast = { id, dead: false, at: () => a.at(), vel: () => a.vel(), pos: b.pos, heart: b.heart, mouth: b.mouth, yaw: b.yaw, size: b.size, hue, pale, hit: (p, r, k, _push, tall = 9) => { const e = a.at(), q = p.clone().setY(clamp(e.y, p.y, p.y + tall)), d = e.sub(b.pos).setY(0.2).normalize(); return !!this.h.strike(q, r, k >= 0.5 ? 3 : 1, k * force * (k >= 0.5 ? 1 : LIGHT), d); } }; this.rites.play(c, go);
  }

  /** Bỏ mọi chiêu đang dở: đổi linh thú, về chùa, vào màn tập. */
  override clear() { super.clear(); this.rites.clear(); this.moon = 0; for (const b of this.bolts) if (b.quill) b.quill.on = false; this.bolts.length = 0; }
  /** Hư ảnh đang hiện trên cao: máy quay lùi ra, ngẩng lên. */ get awe() { return Math.max(this.loom, this.rites.awe, this.moon > 0 ? 0.8 : 0); } private moon = 0;

  /** Vẽ một viên đạn: loài chim thì là sợi lông thật, cuống nhọn bay trước. */
  private show(b: Bolt, v: THREE.Vector3, size: number, a: number) { const k = b.kind === 'vu' ? 'long' : null; if (!k) { this.h.brush()!.bolt(b.kind, b.p, v, size, a); return; } const F = this.F; let q = b.quill; if (!q?.on) { q = b.quill = F.bit(k, 9, b.hue, () => {}); if (!q) return; q.cell = WING_CELLS[Math.floor(Math.random() * 3)]; q.heat = 0.75; } const d = v.clone().normalize().negate(), L = 2.3 * size, n = new V().crossVectors(d, UP); if (n.lengthSq() < 1e-4) n.set(1, 0, 0); n.applyAxisAngle(d, b.t * 9 + q.seed); F.lay(q, b.p.clone().addScaledVector(d, -0.3), d, n, L * a, L * 0.17); q.bend = 0.18; }
  /** Lông cắm xuống đất, rung một cái, sáng thêm một lúc rồi tan; trúng địch thì tan ngay. */
  private stick(b: Bolt) { const q = b.quill; if (!q) return; const q0 = q.q.clone(), ax = new V(1, 0, 0), sw = new THREE.Quaternion(), hold = b.fixed ? 0.9 : 0.02; q.t = 0; q.life = hold + 0.6; q.p.copy(b.p).setY(b.p.y - (b.fixed ? 0.25 : 0)); q.tick = o => { o.q.copy(q0).multiply(sw.setFromAxisAngle(ax, Math.sin(o.t * 38) * 0.16 * Math.exp(-o.t * 6))); o.heat = 0.75 * Math.exp(-o.t * 2) + 0.15; o.gone = sstep(hold, hold + 0.58, o.t); }; }

  update(dt: number) {
    this.moon = Math.max(0, this.moon - dt); this.tick(dt); this.rites.update(dt);
    const B = this.h.brush(), d = new V(); if (!B) return;
    for (const b of [...this.bolts]) {
      b.t += dt; const fly = b.t - b.wait;
      if (fly < 0) { if (b.hold) { const [p, v] = b.hold(); b.p.copy(p); if (b.kind !== 'gio') { b.a = Math.min(1, b.t / 0.25); this.show(b, v, b.size * (0.4 + 0.6 * sstep(0, 0.35, b.t)), b.a); b.v.copy(v).multiplyScalar(20); } } continue; }
      const to = b.to(); d.subVectors(to, b.p); const l = d.length(); if (!b.fixed) { const sp = mix(24, 46, sstep(0, 0.7, fly)); b.v.lerp(d.divideScalar(l || 1).multiplyScalar(sp), damp(3 + fly * 11, dt)); } b.p.addScaledVector(b.v, dt);
      if (l < Math.max(1.3, b.v.length() * dt * 1.5) || fly > 2.4) { this.bolts.splice(this.bolts.indexOf(b), 1); this.stick(b); this.h.strike(b.p, b.kind === 'gio' ? 2.4 : 1.7, b.kind === 'gio' ? 3 : 6, b.kind === 'gio' ? b.power * 0.5 : b.power, b.v.clone().normalize()); b.done(b.p.clone()); continue; }
      this.show(b, b.v, b.size * (b.kind === 'gio' ? 0.5 + 0.5 * sstep(0, 0.3, fly) : 1), Math.min(1, fly * 8 + (b.kind !== 'gio' ? 1 : 0))); if (Math.random() < dt * 40) this.h.fx.mote(b.p, new V(rnd(-0.8, 0.8), rnd(-0.8, 0.8), rnd(-0.8, 0.8)), rnd(0.06, 0.13), 0.7, b.kind === 'gio' ? (Math.random() < 0.6 ? ROSE : JADE) : b.hue);
    }
  }
}
