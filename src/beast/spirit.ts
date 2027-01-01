import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import type { Foe } from './foe';
import { clamp, damp, mix, sstep } from '../core/noise';
import { save, store, truth } from '../play/save';
import { Quad, loadQuad, type QuadArt } from './quad';
import { Luan, type LuanArt } from './loan';
import { Larder } from '../core/larder';
import { Cry, Presence } from './aura';
import { ease, type Pair } from './spring';
import { loadLuan } from './art';
import { BREED } from './thu';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Linh thú kết duyên được. `at`: nơi ở (mặt đất tìm lại lúc tải); `realm`: cảnh giới nào thì chịu theo; `qi`: khí hồi thêm mỗi giây lúc đi cùng, `heal`: máu hồi thêm mỗi giây (phần trăm); `bite`: ra trận cùng thì mấy giây đánh một đòn (0 là không đánh). */
export interface Kin { id: 'loc' | 'loan' | 'lan'; name: string; at: [number, number, number]; realm: number; hue: Hue; qi: number; heal: number; bite: number; boon: string }
export const KINS: Kin[] = [
  { id: 'loc', name: 'Bạch Ngọc Linh Lộc', at: [-52, 37, 158], realm: 0, hue: [0.75, 1.5, 1.35], qi: 4, heal: 0.8, bite: 0, boon: 'khí huyết và khí tự hồi khi đi cùng' },
  { id: 'loan', name: 'Thanh Loan', at: [-72, 254.5, -564], realm: 1, hue: [0.45, 1.35, 1.9], qi: 9, heal: 0, bite: 0, boon: 'nâng gió cho bạn, khí hồi rất nhanh' },
  { id: 'lan', name: 'Hoả Vân Kỳ Lân', at: [-266, 236.5, -594], realm: 2, hue: [2.1, 1.05, 0.28], qi: 2, heal: 0, bite: 4.5, boon: 'xông trận cùng bạn' },
];
type Mood = 'nha' | 'chay' | 'theo' | 'danh' | 'ket' | 'vuot';
interface One { k: Kin; q: Quad | null; e: Luan | null; home: THREE.Vector3; pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; spot: THREE.Vector3; t: number; wait: number; mood: Mood; air: number; aloft: number; idle: number; cd: number; foe: Foe | null; side: number; drip: number; hid: number; bit: boolean }

interface KinArt { loc: QuadArt; lan: QuadArt; loan: LuanArt }
const LOAD: { [K in keyof KinArt]: () => Promise<KinArt[K]> } = { loc: () => loadQuad('loc'), lan: () => loadQuad('lan'), loan: loadLuan };
/** Còn cách chừng này mét thì bắt đầu tải hình linh thú ở đó. */
const REACH = 600;

/** Linh thú: sống ở chốn riêng, tới gần nhẹ nhàng thì kết duyên được, rồi chạy theo dưới đất và đạp mây theo lên trời. */
export class Spirits {
  group = new THREE.Group(); all: One[] = []; near: One | null = null; private id = -5e6;
  constructor(private world: World, private player: Player, private fx: Effects, private sound: Sound, private cb: { toast(s: string, t: number): void; heal(part: number): void; touch(id: number, p: THREE.Vector3, r: number, kind: PalmKind, d: THREE.Vector3): THREE.Vector3 | null }) {
    for (const k of KINS) { const home = new V(...k.at); home.y = this.floor(home, 40);
      this.all.push({ k, q: null, e: null, home, pos: home.clone(), vel: new V(), yaw: Math.random() * 6, spot: home.clone(), t: 0, wait: 2, mood: save.pet === k.id ? 'theo' : 'nha', air: 0, aloft: 0, idle: 0, cd: 2, foe: null, side: k.id === 'loan' ? -1 : 1, drip: 0, hid: 0, bit: false }); if (save.pet === k.id) this.bring(this.all.at(-1)!); }
  }
  /** Dựng thân linh thú từ hình vừa tải; con mẫu cũng chính là con thật vì mỗi loài chỉ có một. */
  private stock = new Larder<KinArt>(LOAD, (id, a) => { const b = this.body[id] = id === 'loan' ? new Luan(a as LuanArt, 2.9) : new Quad(a as QuadArt, BREED[id as 'loc' | 'lan']); return [b.group]; }, id => { const o = this.all.find(q => q.k.id === id)!, b = this.body[id]!; if (b instanceof Quad) o.q = b; else o.e = b; b.group.visible = false; this.group.add(b.group); if (o === this.pet) { this.bring(o); this.bloom(o, 30); } });
  private body: Partial<Record<Kin['id'], Quad | Luan>> = {}; private look = 0;
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) { this.stock.start({ r, cam, scene, rt }); }
  get pet() { return this.all.find(o => o.k.id === save.pet) ?? null; }
  private floor(p: THREE.Vector3, up = 3) { const h = this.world.raycast(new V(p.x, p.y + up, p.z), DOWN, 160); return h ? Math.max(seaAt(p.x, p.z) + 0.2, h.point.y) : 0.2; }
  private chest(o: One) { return o.q ? o.q.at(2) : o.pos.clone(); }
  private bring(o: One) { const p = this.player, s = new V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)); o.pos.copy(p.pos).addScaledVector(s, 2.6 * o.side).addScaledVector(new V(Math.sin(p.yaw), 0, Math.cos(p.yaw)), -2.5); o.pos.y = o.e ? p.pos.y + 4 : p.mode === 'ground' ? this.floor(o.pos) : p.pos.y; o.vel.copy(p.vel); o.yaw = p.yaw; }
  private bloom(o: One, n = 40) { const c = this.chest(o); this.fx.burst.flash(c, 4, o.k.hue, 0.35); this.fx.burst.petals(c, n >> 1, o.k.hue, 6, 0.16); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283; this.fx.mote(c, new V(Math.cos(a) * 3, rnd(0.5, 5), Math.sin(a) * 3).multiplyScalar(rnd(0.4, 1.2)), rnd(0.07, 0.16), 1.2, o.k.hue); } }
  /** Dòng nhắc khi đứng cạnh. */
  say() { const o = this.near; if (!o) return ''; const has = save.kin.includes(o.k.id); if (o === this.pet) return `G Vuốt ve ${o.k.name}`; if (has) return `G Gọi ${o.k.name} đi cùng`; return truth() < o.k.realm ? `${o.k.name}: ${['', 'Trúc Cơ', 'Kim Đan'][o.k.realm]} mới chịu theo` : `G Kết duyên cùng ${o.k.name}`; }
  /** G khi đứng cạnh. Trả về true nếu đã dùng phím. */
  press() {
    const o = this.near; if (!o) return false; const has = save.kin.includes(o.k.id); if (o === this.pet) { o.mood = 'vuot'; o.t = 0; this.sound.chime(3); this.cb.heal(0.12); return true; } if (!has && truth() < o.k.realm) return true;
    if (!has) save.kin.push(o.k.id); this.follow(o); o.mood = 'ket'; o.t = 0; this.bloom(o, 70); this.fx.burst.rune(o.pos.clone().setY(o.pos.y + 0.12), UP, 3.2, o.k.hue, 1.8, 1); this.sound.ascend(true); this.cb.toast(has ? `${o.k.name} đi cùng bạn` : `Kết duyên cùng ${o.k.name}: ${o.k.boon}. [N] đổi hoặc cho nghỉ`, has ? 2.2 : 5); return true;
  }
  private follow(o: One | null) { const was = this.pet; if (was && was !== o) { this.bloom(was, 30); was.mood = 'nha'; was.pos.copy(was.home); was.spot.copy(was.home); was.vel.set(0, 0, 0); was.air = 0; } save.pet = o?.k.id ?? ''; if (o) { o.mood = 'theo'; o.idle = 0; } store(); }
  /** Phím N: lần lượt gọi từng linh thú đã kết duyên, hết vòng thì cho nghỉ. */
  cycle() {
    const L = this.all.filter(o => save.kin.includes(o.k.id)); if (!L.length) { this.cb.toast('Chưa có linh thú nào theo bạn. Dấu xanh lục trên bản đồ là nơi chúng ở', 3.4); return; }
    const i = L.findIndex(o => o === this.pet), o = L[i + 1] ?? null; this.follow(o); if (o) { this.bring(o); this.bloom(o); this.sound.chime(4); this.cb.toast(`${o.k.name} đi cùng bạn`, 1.8); } else this.cb.toast('Linh thú về núi nghỉ', 1.8);
  }
  reset() { if (this.pet) this.follow(null); save.kin = []; save.pet = ''; store(); }

  update(dt: number, cam: THREE.Vector3, playing: boolean, foe: Foe | null) {
    const p = this.player; this.near = null; let best = 4.2; if ((this.look -= dt) < 0) { this.look = 0.5; this.stock.want(this.all.filter(o => o === this.pet || o.home.distanceTo(p.pos) < REACH).sort((a, b) => +(b === this.pet) - +(a === this.pet) || a.home.distanceTo(p.pos) - b.home.distanceTo(p.pos)).map(o => o.k.id)); }
    for (const o of this.all) {
      if (!o.q && !o.e) { if (o === this.pet && playing) p.qi = Math.min(100, p.qi + o.k.qi * dt); continue; } // hình chưa tải xong
      const d = o.pos.distanceTo(p.pos); o.t += dt; if (o.mood !== 'theo' && o.mood !== 'danh' && o !== this.pet && d > 300) { (o.q ?? o.e)!.group.visible = false; continue; }
      if (o.e) this.bird(o, dt, playing); else this.beast(o, dt, playing, foe); (o.q ?? o.e)!.group.visible = o.pos.distanceTo(cam) < 260 && o.hid < 1;
      const flat = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z), reach = o.e ? 9 : 3.8; if (playing && p.mode === 'ground' && p.speed < 5 && !p.sitting && flat < reach && Math.abs(o.pos.y - p.pos.y) < (o.e ? 9 : 3) && flat < best * (o.e ? 2.2 : 1) && o.mood !== 'ket' && o.mood !== 'vuot' && !(o === this.pet && (o.idle < 1.5 || !!o.e))) { best = flat; this.near = o; }
      if (o === this.pet && playing) { p.qi = Math.min(100, p.qi + o.k.qi * dt); if (o.k.heal) this.cb.heal((o.k.heal / 100) * dt); }
      if (o !== this.pet && !save.kin.includes(o.k.id) && d < 60 && Math.random() < dt * 5) this.fx.mote(this.chest(o).add(new V(rnd(-1, 1), rnd(-0.6, 0.8), rnd(-1, 1))), new V(0, rnd(0.3, 0.9), 0), rnd(0.05, 0.1), 1.6, o.k.hue); // khí lành toả quanh con chưa có chủ, để thấy từ xa
    }
  }
  private go(o: One, want: THREE.Vector3, dt: number, k: number, face: number | null = null) { o.vel.x = mix(o.vel.x, want.x, damp(k, dt)); o.vel.z = mix(o.vel.z, want.z, damp(k, dt)); o.pos.x += o.vel.x * dt; o.pos.z += o.vel.z * dt; const v = Math.hypot(o.vel.x, o.vel.z), to = face ?? (v > 0.5 ? Math.atan2(o.vel.x, o.vel.z) : o.yaw), d = wrap(to - o.yaw); o.yaw += clamp(d * damp(6, dt), -6 * dt, 6 * dt); }
  private land(o: One, dt: number) { const g = this.floor(o.pos); if (o.pos.y > g + 0.4) { o.vel.y -= 22 * dt; o.pos.y = Math.max(g, o.pos.y + o.vel.y * dt); } else { o.vel.y = 0; o.pos.y = mix(o.pos.y, g, damp(14, dt)); } }
  private beast(o: One, dt: number, playing: boolean, foe: Foe | null) {
    const p = this.player, q = o.q!, A = q.act, to = p.pos.clone().sub(o.pos), d = to.length(), yawP = Math.atan2(to.x, to.z); A.crouch = A.rear = A.graze = A.roar = A.lie = A.leap = 0; q.look = d < 14 ? p.pos.clone().setY(p.pos.y + 1.5) : null; let speed = -1; const f = new V(Math.sin(p.yaw), 0, Math.cos(p.yaw)), s = new V(f.z, 0, -f.x);
    switch (o.mood) {
      case 'nha': { // gặm cỏ, dạo quanh, nằm nghỉ; ai xồng xộc chạy tới thì lánh ra
        o.air = 0; const shy = !save.kin.includes(o.k.id) && playing && d < 11 && (p.speed > 8.5 || (p.palm > 0 && d < 9)); if (shy) { o.mood = 'chay'; o.t = 0; const a = yawP + Math.PI + rnd(-0.7, 0.7); o.spot.copy(o.pos).add(new V(Math.sin(a) * 17, 0, Math.cos(a) * 17)); if (o.spot.distanceTo(o.home) > 30) o.spot.copy(o.home); break; }
        if (o.t > o.wait) { o.t = 0; if (Math.random() < 0.55) { o.wait = rnd(5, 11); o.spot.copy(o.pos); o.side = Math.random(); } else { const a = Math.random() * 6.283, r = rnd(3, 10); o.spot.copy(o.home).add(new V(Math.cos(a) * r, 0, Math.sin(a) * r)); o.wait = o.spot.distanceTo(o.pos) / 1.5 + 1; } }
        const w = o.spot.clone().sub(o.pos).setY(0), l = w.length(), stop = l < 0.7 || d < 5; this.go(o, stop ? new V() : w.multiplyScalar(1.6 / l), dt, 3); this.land(o, dt); if (stop && d > 7) { if (o.side < 0.55) A.graze = 1; else if (o.side < 0.8) A.lie = 0.95; } break;
      }
      case 'chay': { const w = o.spot.clone().sub(o.pos).setY(0), l = w.length(); this.go(o, w.multiplyScalar(11 / (l || 1)), dt, 5); this.land(o, dt); q.look = null; if (l < 1.5 || o.t > 2.4) { o.mood = 'nha'; o.t = 0; o.wait = 4; o.spot.copy(o.pos); o.side = 0.95; } break; }
      case 'ket': case 'vuot': // chồm lên mừng, hoặc cúi đầu cho vuốt
        this.go(o, new V(), dt, 6, yawP); this.land(o, dt); if (o.mood === 'ket') { A.rear = o.t > 0.25 && o.t < 1.4 ? 1 : 0; if (o.t > 2.2) o.mood = 'theo'; } else { A.graze = 0.42; if (Math.random() < dt * 26) this.fx.mote(q.at(5).add(new V(rnd(-0.6, 0.6), rnd(-0.3, 0.6), rnd(-0.6, 0.6))), new V(0, rnd(0.5, 1.3), 0), 0.08, 1, o.k.hue); if (o.t > 2) o.mood = 'theo'; } break;
      case 'danh': { // kỳ lân bốc lửa húc thẳng vào yêu thú
        const h = o.foe && !o.foe.dead && !o.foe.gone ? o.foe.heart : null; if (!h || o.t > 1.6) { o.mood = 'theo'; o.cd = o.k.bite; break; } const w = h.clone().sub(this.chest(o)), l = w.length(); o.air = 1; q.look = h;
        if (!o.bit) { w.divideScalar(l || 1); o.vel.lerp(w.clone().multiplyScalar(34), damp(9, dt)); o.pos.addScaledVector(o.vel, dt); o.yaw += clamp(wrap(Math.atan2(w.x, w.z) - o.yaw), -9 * dt, 9 * dt); A.leap = l < 9 ? 0.8 : 0; for (let i = 0; i < 2; i++) this.fx.mote(this.chest(o).add(new V(rnd(-0.7, 0.7), rnd(-0.7, 0.7), rnd(-0.7, 0.7))), o.vel.clone().multiplyScalar(0.1), 0.24, 0.5, o.k.hue);
          if (l < 2.6) { o.bit = true; o.t = 1.1; this.cb.touch(this.id--, h, 2.2, 3, w); this.fx.burst.slash(h, 6, o.k.hue, 0.32); this.fx.burst.petals(h, 18, o.k.hue, 9, 0.2); this.sound.thud(0.7); o.vel.multiplyScalar(-0.35).setY(7); } } else { o.vel.multiplyScalar(1 - damp(2, dt)); o.pos.addScaledVector(o.vel, dt); } break;
      }
      case 'theo': { // dưới đất chạy bên cạnh, lên trời thì đạp mây theo
        const g = this.floor(p.pos), high = p.mode !== 'ground' && p.pos.y - g > 3.5; o.aloft = high ? o.aloft + dt : p.mode === 'ground' ? 0 : o.aloft; const fly = o.aloft > 0.25, still = p.speed < 1.2 && !fly; o.idle = still ? o.idle + dt : 0; if (d > 65) { this.bring(o); this.bloom(o, 24); break; }
        if (fly) { const t = p.pos.clone().addScaledVector(s, 3.4 * o.side).addScaledVector(f, -0.8).add(new V(0, -0.5 + 0.25 * Math.sin(o.t * 1.7), 0)), w = t.sub(o.pos), v = p.vel.clone().add(w.clone().multiplyScalar(2.4).clampLength(0, 26)); o.air = 1; o.vel.lerp(v, damp(5, dt)); const h = this.world.raycast(this.chest(o), o.vel.clone().normalize(), 2 + o.vel.length() * 0.12); if (h) o.vel.y += 30 * dt; o.pos.addScaledVector(o.vel, dt); const hv = Math.hypot(o.vel.x, o.vel.z), y = hv > 2 ? Math.atan2(o.vel.x, o.vel.z) : p.yaw; o.yaw += clamp(wrap(y - o.yaw) * damp(5, dt), -5 * dt, 5 * dt); const g2 = this.floor(o.pos); if (o.pos.y < g2 + 0.3) o.pos.y = g2 + 0.3; this.mist(o, dt); speed = Math.max(7, hv); }
        else {
          const under = this.floor(o.pos), t = p.pos.clone().addScaledVector(s, 2.5 * o.side).addScaledVector(f, still ? -0.4 : 0.7), w = t.sub(o.pos).setY(0), l = w.length(), far = l > (o.idle > 1 ? 3 : 0.8); if (o.pos.y - under > 1.5) { o.vel.y = mix(o.vel.y, -9, damp(4, dt)); o.pos.y = Math.max(under, o.pos.y + o.vel.y * dt); this.mist(o, dt); o.air = 1; } else { o.air = 0; this.land(o, dt); }
          this.go(o, far || !still ? w.multiplyScalar(clamp(l * 2.4, still ? 1.2 : 0, 14) / (l || 1)).addScaledVector(p.vel, still ? 0 : 1).setY(0).clampLength(0, 24) : new V(), dt, 6, far || !still ? null : o.idle > 2.5 ? o.yaw : p.yaw); const up = p.pos.y - o.pos.y; if (up > 2.5 && l < 6) { o.pos.y += dt * 9; o.air = 1; } if (o.idle > 9) A.lie = 0.95; else if (o.idle > 5) A.graze = 0.9;
        }
        o.cd -= dt; if (o.k.bite && o.cd < 0 && foe && !foe.dead && foe.angry && foe.heart.distanceTo(o.pos) < 34) { o.mood = 'danh'; o.t = 0; o.foe = foe; o.bit = false; this.sound.roar(0.35); this.fx.burst.flash(this.chest(o), 3.5, o.k.hue, 0.25); } break;
      }
    }
    A.air = o.air; if (speed < 0) speed = Math.hypot(o.vel.x, o.vel.z);
    { const near = o.mood === 'theo' && !o.air && d < 5 ? 0.35 * (1 - sstep(2, 6, speed)) : 0; q.joy = mix(q.joy, o.mood === 'vuot' ? 1 : o.mood === 'ket' ? 0.9 : near, damp(o.mood === 'vuot' ? 4 : 1.6, dt)); if (o.mood === 'theo' && o.idle > 3 && o.idle < 9 && Math.sin(o.idle * 1.1) < 0) q.look = null; } // đứng cạnh chủ thì vẫy đuôi, được vuốt thì híp mắt; lâu lâu lại nhìn đi chỗ khác
    q.pose(dt, o.pos, o.yaw, speed, o.pos.distanceTo(p.pos) < 50 ? this.world : null, o.air ? clamp(o.vel.y * 0.03, -0.5, 0.5) : 0); (this.auras[o.k.id] ??= new Presence(this.fx, o.k.id as 'loc' | 'lan')).update(dt, q, o.pos.distanceTo(p.pos));
  }
  private auras: Record<string, Presence> = {}; private cry = new Cry(); private song = 12; private sing = 0;
  /** Mây ngũ sắc dưới móng. */
  private mist(o: One, dt: number) { o.drip -= dt; if (o.drip > 0) return; o.drip = 0.045; const c = o.k.hue, q = o.q!, b = [9, 13, 17, 21][Math.floor(Math.random() * 4)], a = q.at(b); this.fx.puff(a, 1, { v: 0.5, up: 0.3, size: 0.6, a: 0.26, life: 0.9, c: [0.45 + c[0] * 0.25, 0.45 + c[1] * 0.25, 0.45 + c[2] * 0.25] }); this.fx.mote(a, new V(rnd(-0.6, 0.6), rnd(-0.6, 0.3), rnd(-0.6, 0.6)), 0.08, 0.9, c); }
  /** Đường bay của Thanh Loan: đang ở bên nào của chủ (trôi êm từ -1 tới 1), bao lâu nữa thì lượn vòng qua đầu sang bên kia; pha của vòng lượn; sức đang gắng; chủ đang chạy đường dài. */
  private sky = { side: [-1, 0] as Pair, swap: 16, a: 0, near: [0, 0] as Pair, run: false, effort: 0.3, was: new V() };
  private bird(o: One, dt: number, playing: boolean) {
    const p = this.player, e = o.e!, w = e.wing, k = this.sky, mate = o.mood === 'theo' || o.mood === 'ket' || o.mood === 'vuot', dear = o.mood === 'ket' || o.mood === 'vuot', curious = !mate && p.mode === 'ground' && o.home.distanceTo(p.pos) < 18; if (dear && o.t > 4.5) o.mood = 'theo'; void playing;
    const g = this.floor(p.pos), fly = mate && p.mode !== 'ground' && p.pos.y - g > 3.5, f = new V(Math.sin(p.yaw), 0, Math.cos(p.yaw)), s = new V(f.z, 0, -f.x), T = o.t; let want: THREE.Vector3;
    if (mate && o.pos.distanceTo(p.pos) > 80) { this.bring(o); this.bloom(o, 24); }
    { const v = Math.hypot(p.vel.x, p.vel.z); k.run = mate && !fly && !dear && v > (k.run ? 2.5 : 6); }
    if (fly || k.run) { // bay sóng đôi, khi gần khi xa, lâu lâu liệng qua đầu chủ sang bên kia; chủ chạy dưới đất thì bay cao hơn một chút mà theo
      k.swap -= dt; if (k.swap < 0) { k.swap = rnd(18, 34); o.side = -o.side; } ease(k.side, o.side, 2.6, dt); const x = k.side[0], over = 1 - x * x;
      const t = p.pos.clone().addScaledVector(s, (4.7 + 0.9 * Math.sin(k.a * 0.31)) * x).addScaledVector(f, 3.4 + 1.3 * Math.sin(k.a * 0.23 + 1) + over * 1.5).add(new V(0, (fly ? 0.7 : 3.4) + 0.7 * Math.sin(k.a * 0.47) + 3.0 * over, 0)); want = p.vel.clone().setY(fly ? p.vel.y : 0).add(t.sub(o.pos).multiplyScalar(1.5).clampLength(0, 24)); k.a += dt;
    } else { // lượn vòng rộng quanh chủ hay quanh chốn ở, lúc cao lúc thấp; đang mừng thì sà xuống gần; con chưa có chủ thấy người lạ tới thì tò mò lượn thấp quanh người ấy mà ngó
      ease(k.near, dear ? 1 : curious ? 0.62 : 0, 1.1, dt); const n = k.near[0], c = mate ? p.pos : o.home.clone().lerp(p.pos, clamp(n / 0.62, 0, 1) * +(o.home.distanceTo(p.pos) < 30)), r = mix(7.6 + 1.5 * Math.sin(k.a * 0.21), 4.4, n), v = mix(5.4, 6.6, n), y = mix((mate ? 5.4 : 6) + 1.3 * Math.sin(k.a * 0.37), 2.9, n); k.a += (dt * v) / r;
      const cx = c.x + 1.8 * Math.cos(k.a * 0.27 + 2), cz = c.z + 1.8 * Math.sin(k.a * 0.27 + 2), t = new V(cx + Math.cos(k.a) * r, c.y + y, cz + Math.sin(k.a) * r); want = new V(-Math.sin(k.a) * v, 0, Math.cos(k.a) * v).add(t.sub(o.pos).multiplyScalar(1.1).clampLength(0, 12));
    }
    k.was.copy(o.vel); o.vel.lerp(want, damp(fly ? 4 : k.run ? 2.8 : 2.2, dt));
    { const v = o.vel.length(), h = v > 1 && this.world.raycast(o.pos, o.vel.clone().divideScalar(v), 4 + v * 0.22); if (h) { const q = o.vel.dot(h.normal); if (q < 0) o.vel.addScaledVector(h.normal, -q * 1.1); o.vel.y += 26 * dt; } } // gặp vách thì liệng dọc theo và vút lên
    o.pos.addScaledVector(o.vel, dt); const low = this.floor(o.pos) + 1.9; if (o.pos.y < low) o.pos.y = mix(o.pos.y, low, damp(6, dt)); const v = o.vel.length();
    // gắng sức khi leo cao, tăng tốc thì đập mạnh; còn lại đập vài nhịp rồi xoè cánh thả mình theo gió
    { const push = clamp((v - k.was.length()) / Math.max(dt, 1e-3), 0, 20), burst = sstep(-0.15, 0.55, Math.sin(T * 0.62) + 0.35 * Math.sin(T * 0.27)); k.effort = mix(k.effort, clamp(0.06 + 0.34 * burst + Math.max(0, o.vel.y) * 0.055 + push * 0.04 + (fly ? 0.12 : 0) + (dear ? 0.2 : 0), 0.05, 0.85), damp(1.8, dt)); w.beat = k.effort; w.rate = 4.0 + 2.0 * k.effort + (v > 20 ? 0.6 : 0); w.fold = clamp((v - 24) / 22, 0, 0.35) + (o.vel.y < -7 ? 0.25 : 0); w.rear = 0; }
    const dir = v > 1 ? o.vel.clone().divideScalar(v) : new V(Math.sin(o.yaw), 0, Math.cos(o.yaw)); dir.y *= 0.75; dir.normalize(); o.yaw = Math.atan2(dir.x, dir.z);
    { const M = e.feel, seen = o.pos.distanceTo(p.pos) < 30; M.look = seen && (dear || Math.sin(T * 0.45) + 0.5 * Math.sin(T * 0.19 + 1) > (mate || curious ? -0.1 : 0.7)) ? p.pos.clone().setY(p.pos.y + 1.5) : null; M.joy = mix(M.joy, dear ? 1 : mate && !fly && M.look ? 0.3 : 0, damp(2, dt)); } // vừa lượn vừa ngoái nhìn chủ
    { // lâu lâu cất tiếng gọi chủ, lúc mới kết duyên thì gọi ngay: mỏ hé, vòng sóng xanh ngọc loang ra
      const near = o.pos.distanceTo(p.pos); this.song -= dt; if (o.mood === 'ket' && o.t < 0.3 && this.sing <= 0) this.song = -1; if (this.song < 0) { this.song = rnd(26, 52); if (near < 45) { this.sing = 1.3; this.sound.trill(clamp(1.2 - near / 45, 0.2, 1)); } } this.sing = Math.max(0, this.sing - dt); e.call = Math.sin(Math.PI * clamp(this.sing / 1.3, 0, 1)); e.pose(dt, o.pos, dir); this.cry.update(dt, this.fx, e.call, e.beak(new V()), dir, 1.3, o.k.hue, 34);
    }
    o.drip -= dt; if (o.drip < 0) { o.drip = 0.07; this.fx.mote(e.tip(new V()).add(new V(rnd(-0.12, 0.12), rnd(-0.12, 0.12), rnd(-0.12, 0.12))), dir.clone().multiplyScalar(0.6).setY(rnd(-0.1, 0.25)), rnd(0.05, 0.11), 1.7, o.k.hue); } // linh quang rơi từ chóp lông đuôi
  }
}
