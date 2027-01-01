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
import { kinRank, titleOf } from '../play/rank';
import type { Brush } from '../ma/brush';
import { KinArts, TONES, type Aim } from './kinarts';
import { RITES, type Cast, type Feats } from './feats';
import { Calf, Drake, type Drifter } from './drift';
import type { ConArt } from './con';
import type { DragonArt } from './dragon';
import { GREAT, KINS, LOAD, type Aid, type Kin, type KinArt, type KinId, type Move, type Paw } from './kin';
export { GREAT, KINS, kinOf, type Kin, type KinId } from './kin';
import { REALMS } from '../play/realm';
import { Quad, type QuadArt } from './quad';
import { Luan, type LuanArt } from './loan';
import { Larder } from '../core/larder';
import { Cry, Presence } from './aura';
import { ease, type Pair } from './spring';
import { BREED } from './thu';
import { seaAt } from '../world/wild/regions';

/** Mắt cháy màu gì: phượng vàng ngọc, chu tước vàng đỏ, rồng vàng kim, côn lam sao. */
const WINK: Partial<Record<KinId, Hue>> = { loan: [0.55, 1.5, 1.7], tuoc: [2.2, 1.0, 0.18], tlong: [2.0, 1.35, 0.35], con: [0.5, 1.4, 2.2] };
const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
type Mood = 'nha' | 'chay' | 'theo' | 'danh' | 'ket' | 'vuot';
/** Lúc chủ đứng yên thì làm gì cho khuây: ngó quanh, đi dạo, gặm cỏ, dụi vào chủ, nhảy cẫng, nằm nghỉ. */
type Whim = '' | 'ngo' | 'dao' | 'gam' | 'nung' | 'nhay' | 'nam';
/** Đường bay, đường bơi: đang ở bên nào của chủ (trôi êm từ -1 tới 1), bao lâu nữa thì lượn vòng qua đầu sang bên kia; pha của vòng lượn; sức đang gắng; chủ đang chạy đường dài; cất tiếng gọi. */
interface Sky { side: Pair; swap: number; a: number; near: Pair; run: boolean; effort: number; was: THREE.Vector3; last: THREE.Vector3; song: number; sing: number; cry: Cry; /** Đang lộn vòng, và lộn được mấy phần. */ roll: number; feel: { look: THREE.Vector3 | null; joy: number; roar: number }; wet: boolean }
interface One { k: Kin; q: Quad | null; e: Luan | null; /** Thân bơi giữa trời: Thanh Long, Tiểu Côn. */ d: Drifter | null; sky: Sky; /** Đã tìm lại mặt đất thật ở chỗ nó sống. */ set: boolean; /** Niết bàn còn bao lâu nữa mới dùng lại được. */ rest: number; home: THREE.Vector3; pos: THREE.Vector3; vel: THREE.Vector3; yaw: number; spot: THREE.Vector3; t: number; wait: number; mood: Mood; air: number; aloft: number; idle: number; cd: number; foe: Foe | null; side: number; hid: number; drip: number; bit: number;
  move: Move; turn: number; /** Chỗ nhắm khi ra chiêu mà không có địch. */ mark: THREE.Vector3 | null; /** Tuyệt kỹ còn bao lâu nữa; cây hồi xuân còn bao lâu nữa. */ big: number; mend: number; whim: Whim; wt: number; seed: number; race: number; lead: Pair; hop: number; drop: number; up: boolean; wrath: number; peek: number; eye: THREE.Vector3; paw: number }

/** Linh thú chạm tới ngoài đời qua đây. `ward`: đỡ bớt đòn cho chủ mấy giây. */
export interface Bond { toast(s: string, t: number): void; heal(part: number): void; ward(s: number): void; /** Khí huyết của chủ còn mấy phần. */ hp(): number; brush(): Brush | null; strike(p: THREE.Vector3, r: number, kind: PalmKind, power: number, d: THREE.Vector3): THREE.Vector3 | null; dim(k: number): void; kick(k: number): void; suck(p: THREE.Vector3, r: number, k: number, dt: number): void }

/** Còn cách chừng này mét thì bắt đầu tải hình linh thú ở đó. */
const REACH = 600;

/** Linh thú: sống ở chốn riêng, tới gần nhẹ nhàng thì kết duyên được, rồi chạy theo dưới đất và đạp mây theo lên trời. */
export class Spirits {
  group = new THREE.Group(); all: One[] = []; near: One | null = null; arts: KinArts; private cam = new V(); private gl: THREE.WebGLRenderer | null = null; private art: Partial<KinArt> = {};
  constructor(private world: World, private player: Player, private fx: Effects, private sound: Sound, private cb: Bond) {
    this.arts = new KinArts({ world, player, fx, sound, eye: this.cam, ...cb }); this.group.add(this.arts.group);
    for (const k of KINS) { const home = new V(...k.at);
      this.all.push({ k, q: null, e: null, d: null, sky: { side: [-1, 0], swap: 16, a: Math.random() * 6, near: [0, 0], run: false, effort: 0.3, was: new V(), last: new V(1e9, 0, 0), song: 12, sing: 0, cry: new Cry(), roll: 0, feel: { look: null, joy: 0, roar: 0 }, wet: false }, set: false, rest: 0, home, pos: home.clone(), vel: new V(), yaw: Math.random() * 6, spot: home.clone(), t: 0, wait: 2, mood: save.pet === k.id ? 'theo' : 'nha', air: 0, aloft: 0, idle: 0, cd: 2, foe: null, side: k.build === 'chim' ? -1 : 1, drip: 0, hid: 0, bit: 0, move: 'xung', turn: 0, mark: null, big: 0, mend: 0, whim: '', wt: 0, seed: Math.random() * 20, race: rnd(6, 12), lead: [0, 0], hop: 0, drop: 0, up: false, wrath: 0, peek: 0, eye: new V(), paw: 0 }); if (save.pet === k.id) this.bring(this.all.at(-1)!); }
  }
  /** Dựng thân linh thú từ hình vừa tải; con mẫu cũng chính là con thật vì mỗi loài chỉ có một. */
  private stock = new Larder<KinArt>(LOAD, (id, a) => { const b = this.body[id] = this.make(id, a); return [b.group]; }, (id, a) => { const o = this.all.find(q => q.k.id === id)!, b = this.body[id]!; this.art[id] = a as never; if (b instanceof Quad) o.q = b; else if (b instanceof Luan) o.e = b; else o.d = b; b.group.visible = false; this.group.add(b.group); if (o === this.pet) { this.bring(o); this.bloom(o, 30); } });
  private make(id: KinId, a: KinArt[KinId]) { switch (id) { case 'loan': return new Luan(a as LuanArt, 2.9); case 'tuoc': return new Luan(a as LuanArt, 3.3); case 'tlong': return new Drake(a as DragonArt, this.world, 0.42); case 'con': return new Calf(a as ConArt, 3.6); default: return new Quad(a as QuadArt, BREED[id as Paw]); } }
  private body: Partial<Record<KinId, Quad | Luan | Drifter>> = {}; private look = 0;
  /** Thân của con ấy, null khi hình chưa tải xong. */
  private hull(o: One) { return (o.q ?? o.e ?? o.d)?.group ?? null; }
  /** Phúc lành đang hưởng từ con đi cùng. */
  get aid(): Aid { return this.pet?.k.aid ?? {}; }
  /** Chủ sắp gục: Chu Tước hoá lửa niết bàn cứu dậy, nếu đã hồi đủ. */
  rebirth() { const o = this.pet, n = o?.k.aid?.rise; if (!o || !n || o.rest > 0 || !this.hull(o)) return false; o.rest = n; this.arts.rebirth(); this.cb.toast('Chu Tước niết bàn: bạn sống lại từ lửa', 3); return true; }
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) { this.gl = r; this.stock.start({ r, cam, scene, rt }); }
  get pet() { return this.all.find(o => o.k.id === save.pet) ?? null; }
  private floor(p: THREE.Vector3, up = 3) { const h = this.world.raycast(new V(p.x, p.y + up, p.z), DOWN, 160); return h ? Math.max(seaAt(p.x, p.z) + 0.2, h.point.y) : 0.2; }
  private chest(o: One) { return o.q ? o.q.at(2) : o.d ? o.d.along(0.25) : o.pos.clone(); }
  private bring(o: One) { const p = this.player, s = new V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)); o.pos.copy(p.pos).addScaledVector(s, 2.6 * o.side).addScaledVector(new V(Math.sin(p.yaw), 0, Math.cos(p.yaw)), -2.5); o.pos.y = !o.q ? p.pos.y + 4 : p.mode === 'ground' ? this.floor(o.pos) : p.pos.y; o.vel.copy(p.vel); o.yaw = p.yaw; }
  private bloom(o: One, n = 40) { const c = this.chest(o); this.fx.burst.flash(c, 4, o.k.hue, 0.35); this.fx.burst.petals(c, n >> 1, o.k.hue, 6, 0.16); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283; this.fx.mote(c, new V(Math.cos(a) * 3, rnd(0.5, 5), Math.sin(a) * 3).multiplyScalar(rnd(0.4, 1.2)), rnd(0.07, 0.16), 1.2, o.k.hue); } }
  /** Dòng nhắc khi đứng cạnh. */
  say() { const o = this.near; if (!o) return ''; const has = save.kin.includes(o.k.id); if (o === this.pet) return `G Vuốt ve ${o.k.name}`; if (has) return `G Gọi ${o.k.name} đi cùng`; return truth() < o.k.realm ? `${o.k.name}: ${REALMS[o.k.realm].name} mới chịu theo` : `G Kết duyên cùng ${o.k.name}`; }
  /** G khi đứng cạnh. Trả về true nếu đã dùng phím. */
  press() {
    const o = this.near; if (!o) return false; const has = save.kin.includes(o.k.id); if (o === this.pet) { o.mood = 'vuot'; o.t = 0; this.sound.chime(3); this.cb.heal(0.12); return true; } if (!has && truth() < o.k.realm) return true;
    if (!has) save.kin.push(o.k.id); this.follow(o); o.mood = 'ket'; o.t = 0; this.bloom(o, 70); this.fx.burst.rune(o.pos.clone().setY(o.pos.y + 0.12), UP, 3.2, o.k.hue, 1.8, 1); this.sound.ascend(true); this.cb.toast(has ? `${o.k.name} đi cùng bạn` : `Kết duyên cùng ${o.k.name}: ${o.k.boon}. [Y] gọi tuyệt kỹ, [N] đổi linh thú`, has ? 2.2 : 5); return true;
  }
  private follow(o: One | null) { const was = this.pet; if (was && was !== o) { this.bloom(was, 30); was.mood = 'nha'; was.pos.copy(was.home); was.spot.copy(was.home); was.vel.set(0, 0, 0); was.air = 0; was.hid = 0; } if (was !== o) this.arts.clear(); save.pet = o?.k.id ?? ''; if (o) { o.mood = 'theo'; o.idle = 0; o.whim = ''; } store(); }
  /** Con chưa kết duyên mà người chơi đang muốn tìm: dấu vàng chỉ tới chỗ nó ở. */ seek: KinId | null = null;
  goal() { const k = this.seek && !save.kin.includes(this.seek) ? this.all.find(o => o.k.id === this.seek) : null; return k ? { p: k.pos, name: k.k.name, far: true } : null; }
  /** Chọn một con trong bảng linh thú: đã kết duyên thì gọi tới, chưa thì chỉ đường; `null`: cho con đang đi cùng về nghỉ. */
  choose(id: KinId | null) {
    const o = this.all.find(q => q.k.id === id); if (!o) { if (this.pet) { this.follow(null); this.cb.toast('Linh thú về núi nghỉ', 1.8); } return; }
    if (!save.kin.includes(o.k.id)) { this.seek = this.seek === id ? null : id; this.cb.toast(this.seek ? `Dấu vàng chỉ tới ${o.k.name} ở ${o.k.place}${truth() < o.k.realm ? `. Tới ${REALMS[o.k.realm].name} nó mới chịu theo` : ''}` : 'Thôi chỉ đường', 3.4); return; }
    if (o === this.pet) { o.mood = 'vuot'; o.t = 0; this.bring(o); this.sound.chime(3); return; } this.follow(o); this.bring(o); this.bloom(o); this.sound.chime(4); this.cb.toast(`${o.k.name}, ${titleOf(kinRank())}, đi cùng bạn. [Y] gọi tuyệt kỹ`, 2.6);
  }
  /** Phím Y: gọi tuyệt kỹ của linh thú đi cùng. `mark`: chỗ nhắm khi quanh đây không có địch. */
  unleash(foe: Foe | null, mark: THREE.Vector3) {
    const o = this.pet; if (!o) { this.cb.toast(save.kin.length ? 'Chưa gọi linh thú nào. [N] gọi linh thú' : 'Chưa có linh thú nào theo bạn', 1.8); return; } const G = GREAT[o.k.id]; if (!this.hull(o) || !this.arts.able(o.k.id)) { this.cb.toast(`${o.k.name} còn đang tới`, 1.2); return; }
    if (o.big > 0) { this.cb.toast(`${o.k.name} đang hồi linh lực, còn ${Math.ceil(o.big)} giây`, 1.2); return; } if (this.player.qi < G.qi) { this.cb.toast('Không đủ khí', 1); return; } if (o.pos.distanceTo(this.player.pos) > 40) this.bring(o);
    this.player.qi -= G.qi; o.big = G.wait; o.foe = foe; o.mark = foe ? foe.heart : mark.clone(); this.begin(o, G.move); this.cb.toast(G.name, 1.8);
  }
  /** Tuyệt kỹ còn phải đợi mấy phần, và có đủ khí không: để vẽ ô chiêu trên màn hình. */
  get wane() { const o = this.pet; return o ? { id: o.k.id, name: GREAT[o.k.id].name, part: o.big / GREAT[o.k.id].wait, dry: this.player.qi < GREAT[o.k.id].qi, /** Đang diễn tuyệt kỹ. */ live: o.mood === 'danh' && o.move === GREAT[o.k.id].move } : null; }
  private begin(o: One, m: Move) { o.hid = 0; o.mood = 'danh'; o.move = m; o.t = 0; o.bit = 0; o.whim = ''; o.turn++; }
  /** Chiêu thường kế tiếp, tuỳ con và tuỳ thế trận. */
  private next(o: One, foe: Foe): Move {
    const l = foe.heart.distanceTo(o.pos), n = o.turn % 3; switch (o.k.id) {
      case 'lan': return o.turn % 2 && l > 5 && l < 17 ? 'tho' : 'xung'; case 'loan': case 'tuoc': return n === 2 ? 'tram' : 'vu'; case 'bho': return n === 2 && l < 16 ? 'gam' : 'vo'; case 'tho': return n === 2 ? 'ao' : 'hoho';
      case 'hvu': return 'son'; case 'tlong': return n === 2 ? 'loi' : 'chau'; case 'con': return n === 2 ? 'luon' : 'phun'; default: return 'hoa';
    }
  }
  /** Lúc nguy thì đỡ chủ trước, đánh sau: linh lộc trồng cây hồi xuân, huyền vũ dựng mai ngọc. */
  private aidOr(o: One, foe: Foe) { const hp = this.cb.hp(); if (o.mend <= 0 && (o.k.id === 'loc' && hp < 0.55 || o.k.id === 'hvu' && hp < 0.65)) { o.mend = o.k.id === 'loc' ? 26 : 20; this.begin(o, o.k.id === 'loc' ? 'xuan' : 'thuan'); } else this.begin(o, this.next(o, foe)); }
  /** Mục tiêu của chiêu đang ra; địch gục rồi thì giữ nguyên chỗ cuối. */
  private aim(o: One): Aim { const at = o.mark?.clone() ?? o.pos.clone(), on = () => !!o.foe && !o.foe.dead && !o.foe.gone; return { at: () => { if (on()) at.copy(o.foe!.heart); return at.clone(); }, vel: () => (on() ? o.foe!.vel.clone() : new V()), from: () => (o.d ? o.d.mouth() : o.q ? (o.k.id === 'loc' ? o.q.tip([0.055, 0.93, 0.36]) : o.q.mouth) : o.pos.clone().add(new V(0, 0.5, 0))), live: on }; }
  /** Tuyệt kỹ diễn chung sân khấu với yêu thú. */
  private stage(o: One, a: Aim, force: number, go: (F: Feats, c: Cast) => void) { this.arts.act(o.k.id, a, { pos: o.pos, heart: () => this.chest(o), mouth: () => a.from(), yaw: () => o.yaw, size: o.q?.size ?? 3 }, o.k.hue, o.k.pale, force, go); }
  reset() { if (this.pet) this.follow(null); save.kin = []; save.pet = ''; store(); }

  update(dt: number, cam: THREE.Vector3, playing: boolean, foe: Foe | null) { this.cam.copy(cam);
    const p = this.player; this.near = null; let best = 4.2; if ((this.look -= dt) < 0) { this.look = 0.5; this.stock.want(this.all.filter(o => o === this.pet || o.home.distanceTo(p.pos) < REACH).sort((a, b) => +(b === this.pet) - +(a === this.pet) || a.home.distanceTo(p.pos) - b.home.distanceTo(p.pos)).map(o => o.k.id)); }
    const pet = this.pet; if (pet && this.gl && this.art[pet.k.id]) void this.arts.ready(pet.k.id, this.art[pet.k.id] as KinArt[KinId], this.gl); if (this.was.distanceTo(p.pos) > 300 || !playing) this.arts.clear(); this.was.copy(p.pos); this.arts.update(dt);
    for (const o of this.all) {
      o.big = Math.max(0, o.big - dt); o.mend = Math.max(0, o.mend - dt); o.rest = Math.max(0, o.rest - dt); const hull = this.hull(o); if (!hull) { if (o === this.pet && playing) p.qi = Math.min(100, p.qi + o.k.qi * dt); continue; } // hình chưa tải xong
      const d = o.pos.distanceTo(p.pos); o.t += dt; if (o.mood !== 'theo' && o.mood !== 'danh' && o !== this.pet && d > 300) { hull.visible = false; continue; } if (!o.set) this.settle(o);
      if (o.e) this.bird(o, dt, playing, foe); else if (o.d) this.swim(o, dt, foe); else this.beast(o, dt, playing, foe); hull.visible = o.pos.distanceTo(cam) < 260 && o.hid < 1;
      const flat = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z), loose = !o.q, reach = loose ? 9 : Math.max(3.8, o.q!.size * 1.5); if (playing && p.mode === 'ground' && p.speed < 5 && !p.sitting && flat < reach && Math.abs(o.pos.y - p.pos.y) < (loose ? 9 : 3) && flat < best * (reach / 4) && o.mood !== 'ket' && o.mood !== 'vuot' && o.mood !== 'danh' && !(o === this.pet && (o.idle < 1.5 || loose))) { best = flat; this.near = o; }
      if (o === this.pet && playing) { p.qi = Math.min(100, p.qi + o.k.qi * dt); if (o.k.heal) this.cb.heal((o.k.heal / 100) * dt); }
      if (o !== this.pet && !save.kin.includes(o.k.id) && d < 60 && Math.random() < dt * 5) this.fx.mote(this.chest(o).add(new V(rnd(-1, 1), rnd(-0.6, 0.8), rnd(-1, 1))), new V(0, rnd(0.3, 0.9), 0), rnd(0.05, 0.1), 1.6, o.k.hue); // khí lành toả quanh con chưa có chủ, để thấy từ xa
    }
  }
  /** Tới gần chỗ nó ở, đất đã tải xong: đặt nó đứng đúng mặt đất. */
  private settle(o: One) { if (o.home.distanceTo(this.player.pos) > 160) return; if (o.k.build === 'boi') { o.set = true; return; } const h = this.world.raycast(new V(o.home.x, o.k.at[1] + 14, o.home.z), DOWN, 40); if (!h) return; o.set = true; const y = Math.max(seaAt(o.home.x, o.home.z) + 0.2, h.point.y); if (o.mood === 'nha') { o.pos.y = o.spot.y = o.q ? y : y + 6; } o.home.y = y; }
  private go(o: One, want: THREE.Vector3, dt: number, k: number, face: number | null = null) { o.vel.x = mix(o.vel.x, want.x, damp(k, dt)); o.vel.z = mix(o.vel.z, want.z, damp(k, dt)); this.skirt(o, want); o.pos.x += o.vel.x * dt; o.pos.z += o.vel.z * dt; const v = Math.hypot(o.vel.x, o.vel.z), to = face ?? (v > 0.5 ? Math.atan2(o.vel.x, o.vel.z) : o.yaw), d = wrap(to - o.yaw); o.yaw += clamp(d * damp(6, dt), -6 * dt, 6 * dt); }
  /** Gặp cột, đỉnh đồng, tường thì lách dọc theo chứ không đi xuyên qua; dốc thoai thoải thì cứ bước lên. */
  private skirt(o: One, want: THREE.Vector3) {
    const v = Math.hypot(o.vel.x, o.vel.z); if (v < 0.4 || !o.q) return; const d = new V(o.vel.x / v, 0, o.vel.z / v), z = o.q.size, h = this.world.raycast(new V(o.pos.x, o.pos.y + 0.52 * z, o.pos.z), d, 0.55 * z + v * 0.24); if (!h || h.normal.y > 0.55) return;
    const n = h.normal.setY(0); if (n.lengthSq() < 0.01) return; n.normalize(); const q = o.vel.x * n.x + o.vel.z * n.z; if (q >= 0) return; const t = new V(-n.z, 0, n.x), s = t.x * want.x + t.z * want.z >= 0 ? 1 : -1, w = Math.max(1.6, v * 0.85); o.vel.x = t.x * s * w + n.x * 0.5; o.vel.z = t.z * s * w + n.z * 0.5;
  }
  private land(o: One, dt: number) { const g = this.floor(o.pos); if (o.pos.y > g + 0.4) { o.vel.y -= 22 * dt; o.pos.y = Math.max(g, o.pos.y + o.vel.y * dt); } else { o.vel.y = 0; o.pos.y = mix(o.pos.y, g, damp(14, dt)); } }
  /** Địch đang đánh nhau với chủ, đủ gần để linh thú nhập cuộc. */
  private duel(foe: Foe | null) { return foe && !foe.dead && !foe.gone && foe.angry && foe.heart.distanceTo(this.player.pos) < 42 ? foe : null; }
  private beast(o: One, dt: number, playing: boolean, foe: Foe | null) {
    const p = this.player, q = o.q!, A = q.act, to = p.pos.clone().sub(o.pos), d = to.length(), yawP = Math.atan2(to.x, to.z), face = p.pos.clone().setY(p.pos.y + 1.5); A.crouch = A.rear = A.graze = A.roar = A.lie = A.leap = A.howl = A.butt = A.paw = 0; q.look = d < 14 ? face : null; let speed = -1, rage = 0, joy = 0; const f = new V(Math.sin(p.yaw), 0, Math.cos(p.yaw)), s = new V(f.z, 0, -f.x); foe = this.duel(foe);
    switch (o.mood) {
      case 'nha': { // gặm cỏ, dạo quanh, nằm nghỉ; ai xồng xộc chạy tới thì lánh ra
        o.air = 0; const shy = !save.kin.includes(o.k.id) && playing && d < 11 && (p.speed > 8.5 || (p.palm > 0 && d < 9)); if (shy) { o.mood = 'chay'; o.t = 0; const a = yawP + Math.PI + rnd(-0.7, 0.7); o.spot.copy(o.pos).add(new V(Math.sin(a) * 17, 0, Math.cos(a) * 17)); if (o.spot.distanceTo(o.home) > 30) o.spot.copy(o.home); break; }
        if (o.t > o.wait) { o.t = 0; if (Math.random() < 0.55) { o.wait = rnd(5, 11); o.spot.copy(o.pos); o.side = Math.random(); } else { const a = Math.random() * 6.283, r = rnd(3, 10); o.spot.copy(o.home).add(new V(Math.cos(a) * r, 0, Math.sin(a) * r)); o.wait = o.spot.distanceTo(o.pos) / 1.5 + 1; } }
        const w = o.spot.clone().sub(o.pos).setY(0), l = w.length(), stop = l < 0.7 || d < Math.max(5, q.size * 1.9); this.go(o, stop ? new V() : w.multiplyScalar(1.6 / l), dt, 3); this.land(o, dt); if (stop && d > 7) { if (o.side < 0.55) A.graze = 1; else if (o.side < 0.8) A.lie = 0.95; } break;
      }
      case 'chay': { const w = o.spot.clone().sub(o.pos).setY(0), l = w.length(); this.go(o, w.multiplyScalar(11 / (l || 1)), dt, 5); this.land(o, dt); q.look = null; if (l < 1.5 || o.t > 2.4) { o.mood = 'nha'; o.t = 0; o.wait = 4; o.spot.copy(o.pos); o.side = 0.95; } break; }
      case 'ket': case 'vuot': // chồm lên mừng, hoặc cúi đầu cho vuốt
        joy = o.mood === 'vuot' ? 1 : 0.9; this.go(o, new V(), dt, 6, yawP); this.land(o, dt); if (o.mood === 'ket') { A.rear = o.t > 0.25 && o.t < 1.4 ? 1 : 0; if (o.t > 2.2) o.mood = 'theo'; } else { A.graze = 0.42; if (Math.random() < dt * 26) this.fx.mote(q.at(5).add(new V(rnd(-0.6, 0.6), rnd(-0.3, 0.6), rnd(-0.6, 0.6))), new V(0, rnd(0.5, 1.3), 0), 0.08, 1, o.k.hue); if (o.t > 2) o.mood = 'theo'; } break;
      case 'danh': { rage = 1; this.fight(o, dt, A); speed = Math.hypot(o.vel.x, o.vel.z); break; }
      case 'theo': { // dưới đất chạy bên cạnh, lên trời thì đạp mây theo
        const g = this.floor(p.pos), high = p.mode !== 'ground' && p.pos.y - g > 3.5; o.aloft = high ? o.aloft + dt : p.mode === 'ground' ? 0 : o.aloft; const fly = o.aloft > 0.12, still = p.speed < 1.2 && !fly && !foe; o.idle = still ? o.idle + dt : 0; if (d > 65) { this.bring(o); this.bloom(o, 24); break; }
        if (fly !== o.up) { o.up = fly; if (fly) { o.hop = 0.42; o.vel.y = Math.max(o.vel.y, 7); this.fx.ring(o.pos.clone().setY(o.pos.y + 0.2), 2.4, UP, o.k.hue); this.fx.puff(o.pos, 8, { v: 2.4, up: 0.8, size: 0.5, a: 0.3, life: 0.8, r: 0.6 }); } } // chủ vừa bay lên: nhún một cái rồi phóng theo
        o.hop = Math.max(0, o.hop - dt); o.drop = Math.max(0, o.drop - dt); if (!still) o.whim = '';
        // chạy bên chủ mà không dính vào chủ: lúc sát lúc xa, lâu lâu phóng lên trước rồi ngoái lại đợi
        { const swift = Math.hypot(p.vel.x, p.vel.z); o.race -= dt; if (o.race < -3.2 || swift < 4) o.race = Math.max(o.race, 0) || rnd(9, 17); const ahead = o.race < 0 && !foe ? (fly ? 9 : 6.5) : 0; ease(o.lead, ahead, 1.1, dt); }
        const n1 = Math.sin(o.t * 0.31 + o.seed), n2 = Math.sin(o.t * 0.23 + o.seed * 2.3), n3 = Math.sin(o.t * 0.47 + o.seed * 1.7);
        if (fly) {
          const ring = foe ? foe.heart.clone().sub(p.pos).setY(0).normalize() : f, t = p.pos.clone().addScaledVector(s, (3.5 + 0.9 * n1) * o.side).addScaledVector(ring, foe ? 1.5 : -0.5 + 1.6 * n2 + o.lead[0]).add(new V(0, -0.4 + 0.7 * n3, 0)), w = t.sub(o.pos), v = p.vel.clone().add(w.clone().multiplyScalar(1.9).clampLength(0, 24)); o.air = 1; o.vel.lerp(v, damp(3.6, dt)); this.skim(o, dt);
          const hv = Math.hypot(o.vel.x, o.vel.z), y = foe ? Math.atan2(ring.x, ring.z) : hv > 2 ? Math.atan2(o.vel.x, o.vel.z) : p.yaw; this.face(o, y, 4.5, 5, dt); this.mist(o, dt); speed = Math.max(7, hv); A.leap = o.hop > 0 ? 0.9 : 0;
        } else {
          const under = this.floor(o.pos); if (o.pos.y - under > 1.5) { o.vel.y = mix(o.vel.y, -11, damp(4, dt)); o.pos.y = Math.max(under, o.pos.y + o.vel.y * dt); this.mist(o, dt); if (o.pos.y - under < 1.6) { o.drop = 0.3; this.fx.puff(o.pos.clone().setY(under + 0.1), 10, { v: 2.8, up: 0.9, size: 0.55, a: 0.34, life: 0.9, r: 0.7 }); this.fx.ring(o.pos.clone().setY(under + 0.15), 1.9, UP, o.k.hue); } o.air = 1; } else { o.air = 0; this.land(o, dt); }
          if (o.drop > 0) A.crouch = 0.85; // chạm đất thì nhún xuống cho êm
          if (foe) { // thủ thế chắn bên chủ: mình hạ thấp, đầu cúi, mắt không rời địch, lâu lâu cào đất
            const h = foe.heart, r = h.clone().sub(p.pos).setY(0).normalize(), c = new V(r.z, 0, -r.x), t = p.pos.clone().addScaledVector(r, 1.6 + 0.8 * n2).addScaledVector(c, (2.9 + 0.5 * n1) * o.side), w = t.sub(o.pos).setY(0), l = w.length(), run = l > 2.5; this.go(o, l > 0.5 ? w.multiplyScalar(Math.min(run ? 13 : 2.2, l * (run ? 2.2 : 1.2)) / l).addScaledVector(p.vel, run ? 0.8 : 0).setY(0) : new V(), dt, 4.5, run ? null : Math.atan2(h.x - o.pos.x, h.z - o.pos.z));
            rage = 0.5; q.look = h; A.crouch = Math.max(A.crouch, run ? 0.1 : 0.34); o.paw -= dt; if (o.paw < 0) { if (o.paw < -1.2) o.paw = rnd(2, 4); else if (!run) A.paw = 1; }
          } else if (still) this.loaf(o, dt, q, d, yawP, face, n => { joy = n; });
          else { const t = p.pos.clone().addScaledVector(s, (2.5 + 0.5 * n1) * o.side).addScaledVector(f, 0.7 + 1.1 * n2 + o.lead[0]), w = t.sub(o.pos).setY(0), l = w.length(); this.go(o, w.multiplyScalar(Math.min(l * 1.9, 11) / (l || 1)).addScaledVector(p.vel, 1).setY(0).clampLength(0, 25), dt, 4.2); const up = p.pos.y - o.pos.y; if (up > 2.5 && l < 6) { o.pos.y += dt * 9; o.air = 1; A.leap = 0.7; } }
        }
        if (!still && !foe) { o.peek -= dt; if (o.peek < -1.3) o.peek = rnd(3, 7); q.look = o.peek < 0 || (o.lead[0] > 3 && o.race < 0) ? face : null; } // đang chạy thì nhìn đường, lâu lâu liếc sang chủ
        o.cd -= dt; if (o.cd < 0 && foe && foe.heart.distanceTo(o.pos) < 36) { o.cd = o.k.bite * rnd(0.85, 1.25); o.foe = foe; o.mark = foe.heart; this.aidOr(o, foe); } break;
      }
    }
    A.air = o.air; if (speed < 0) speed = Math.hypot(o.vel.x, o.vel.z); o.wrath = mix(o.wrath, rage, damp(rage > o.wrath ? 7 : 2.2, dt)); q.glow.uRage.value = o.wrath; q.joy = mix(q.joy, joy, damp(joy > 0.9 ? 4 : 1.6, dt));
    q.pose(dt, o.pos, o.yaw, speed, o.pos.distanceTo(p.pos) < 50 ? this.world : null, o.air ? clamp(o.vel.y * 0.03, -0.5, 0.5) : 0); (this.auras[o.k.id] ??= new Presence(this.fx, o.k.id as Paw)).update(dt, q, o.pos.distanceTo(p.pos));
  }
  private face(o: One, y: number, k: number, max: number, dt: number) { o.yaw += clamp(wrap(y - o.yaw) * damp(k, dt), -max * dt, max * dt); }
  /** Bay theo vận tốc, gặp vách thì vọt lên, không chui xuống đất. */
  private skim(o: One, dt: number) { const v = o.vel.length(), h = v > 1 && this.world.raycast(this.chest(o), o.vel.clone().divideScalar(v), 2 + v * 0.12); if (h) o.vel.y += 30 * dt; o.pos.addScaledVector(o.vel, dt); const g = this.floor(o.pos); if (o.pos.y < g + 0.3) { o.pos.y = g + 0.3; o.vel.y = Math.max(0, o.vel.y); } }
  /** Chủ đứng yên: mỗi lúc một ý, không lặp lại y hệt. */
  private loaf(o: One, dt: number, q: Quad, d: number, yawP: number, face: THREE.Vector3, glad: (k: number) => void) {
    const p = this.player, A = q.act; o.wt -= dt; const w = o.spot.clone().sub(o.pos).setY(0), l = w.length();
    if (!o.whim || o.wt < 0) {
      const first = !o.whim, r = Math.random(); o.whim = first ? 'ngo' : o.idle > 16 && r < 0.34 ? 'nam' : r < 0.52 ? 'dao' : r < 0.66 ? 'gam' : r < 0.80 ? 'nung' : r < 0.90 ? 'nhay' : 'ngo'; o.wt = { '': 1, ngo: first ? 1.6 : rnd(3, 5), dao: 7, gam: rnd(4, 7), nung: 5.5, nhay: 1.9, nam: rnd(9, 16) }[o.whim]; o.peek = 0;
      if (o.whim === 'dao') { let ok = false; for (let i = 0; i < 6 && !ok; i++) { const a = Math.random() * 6.283, m = rnd(2.4, 6); o.spot.set(p.pos.x + Math.cos(a) * m, p.pos.y, p.pos.z + Math.sin(a) * m); const c = this.chest(o), e = o.spot.clone().sub(o.pos).setY(0), n = e.length(); ok = n > 1.5 && Math.abs(this.floor(o.spot) - p.pos.y) < 0.8 && !this.world.raycast(c, e.divideScalar(n), n + 1); } if (!ok) { o.whim = 'ngo'; o.wt = 3; } }
      if (o.whim === 'nung') { const e = o.pos.clone().sub(p.pos).setY(0).normalize(); o.spot.copy(p.pos).addScaledVector(e, 0.72 * q.size); } if (o.whim === 'nhay') { o.turn++; this.sound.chime(o.turn % 5); }
    }
    const calm = d < 1.3 || d > 9; switch (o.whim) {
      case 'dao': { const go = l > 0.5; this.go(o, go ? w.multiplyScalar(1.7 / l) : new V(), dt, 3); if (!go) o.wt = Math.min(o.wt, 1.2); q.look = Math.sin(o.t * 0.9) > 0.4 ? face : null; break; }
      case 'gam': this.go(o, new V(), dt, 5, o.yaw); A.graze = 0.92; q.look = null; break;
      case 'nung': { const go = l > 0.35 && o.wt > 3; this.go(o, go ? w.multiplyScalar(Math.min(2.2, l * 2) / l) : new V(), dt, 3.5, go ? null : yawP); if (!go) { A.graze = 0.34 + 0.05 * Math.sin(o.t * 3.1); glad(0.95); if (Math.random() < dt * 9) this.fx.mote(q.at(5).add(new V(rnd(-0.4, 0.4), rnd(0, 0.5), rnd(-0.4, 0.4))), new V(0, rnd(0.4, 0.9), 0), 0.06, 1, o.k.hue); } break; } // tới dụi đầu vào chủ
      case 'nhay': { const u = 1.9 - o.wt, a = o.yaw + (o.turn % 2 ? 1 : -1) * 2.4 * dt; o.yaw = a; A.rear = u < 0.38 ? 0.8 : 0; if (u > 0.38 && u < 1.55) { const hop = (u - 0.38) % 0.58; if (hop < dt && o.pos.y - this.floor(o.pos) < 0.5) { o.vel.y = 5.2; o.pos.y += 0.45; } A.leap = hop < 0.3 ? 0.75 : 0; this.go(o, new V(Math.sin(a) * 3.4, 0, Math.cos(a) * 3.4), dt, 6, a); } else this.go(o, new V(), dt, 6, a); glad(1); break; } // nhảy cẫng lên mừng
      case 'nam': this.go(o, new V(), dt, 5, o.yaw); A.lie = 0.95; q.look = Math.sin(o.t * 0.5) > 0.2 ? face : null; break;
      default: this.go(o, d > 4.5 ? p.pos.clone().sub(o.pos).setY(0).normalize().multiplyScalar(2.6) : new V(), dt, 4, d > 4.5 ? null : d < 3.5 ? yawP : o.yaw); o.peek -= dt; if (o.peek < 0) { o.peek = rnd(1, 2.2); if (Math.random() < 0.45) o.eye.copy(face); else { const a = o.yaw + rnd(-1.3, 1.3); o.eye.copy(o.pos).add(new V(Math.sin(a) * 14, rnd(0.5, 6), Math.cos(a) * 14)); } } q.look = o.eye.distanceTo(face) < 2 ? face : o.eye; glad(d < 5 ? 0.35 : 0); // ngó trời, ngó chủ
    }
    if (calm && d < 1.3) o.pos.addScaledVector(p.pos.clone().sub(o.pos).setY(0).normalize(), -dt * 0.8); this.land(o, dt);
  }
  /** Thân linh thú lúc ra chiêu. Hình của chiêu ở `kinarts.ts`. */
  private fight(o: One, dt: number, A: Quad['act']) {
    const q = o.q!, a = this.aim(o), h = a.at(), c = this.chest(o), w = h.clone().sub(c), l = w.length() || 1, flat = Math.atan2(w.x, w.z), p = this.player, t = o.t, was = t - dt, high = o.up || p.mode !== 'ground' && p.pos.y - this.floor(p.pos) > 3.5, hit = (s: number) => was < s && t >= s; q.look = h; w.divideScalar(l);
    /** Đứng (hay treo mình trên mây) tại chỗ, quay mặt về địch. */
    const hold = (back = 0) => { if (high || o.pos.y - this.floor(o.pos) > 1.5) { o.air = 1; o.vel.lerp(p.vel.clone().addScaledVector(w, -back).add(new V(0, Math.sin(t * 5) * 0.5, 0)), damp(5, dt)); this.skim(o, dt); this.mist(o, dt); } else { o.air = 0; this.go(o, new V(-w.x * back, 0, -w.z * back), dt, 5, flat); this.land(o, dt); } this.face(o, flat, 10, 8, dt); }, over = () => { o.mood = 'theo'; o.t = rnd(0, 20); };
    switch (o.move) {
      case 'xung': { // thu mình lấy đà, cào đất, rồi cả thân cháy thành lửa mà húc tới
        if (t < 0.5) { hold(1.6); A.crouch = 0.95; A.paw = 1; if (Math.random() < dt * 60) { const e = Math.random() * 6.283; this.fx.mote(c.clone().add(new V(Math.cos(e) * 2, rnd(-0.6, 1), Math.sin(e) * 2)), new V(-Math.cos(e) * 4, rnd(0, 1.5), -Math.sin(e) * 4), 0.14, 0.45, o.k.hue); } if (was <= 0) this.sound.growl(0.5); break; }
        if (hit(0.5)) { this.sound.roar(0.55); this.sound.whoosh(1); this.fx.ring(c, 3, w, o.k.hue); this.fx.puff(o.pos, 14, { v: 4, up: 1.2, size: 0.7, a: 0.36, life: 0.9, r: 0.5 }); const go = o.turn; this.arts.wrap(() => this.chest(o), () => (o.vel.lengthSq() > 1 ? o.vel.clone().normalize() : w.clone()), () => o.mood === 'danh' && o.move === 'xung' && !o.bit && o.turn === go, 1.9); o.vel.addScaledVector(w, 12); }
        if (!o.bit) { o.air = 1; o.vel.lerp(w.clone().multiplyScalar(40), damp(8, dt)); o.pos.addScaledVector(o.vel, dt); { const g = this.floor(o.pos); if (o.pos.y < g) o.pos.y = g; } this.face(o, flat, 14, 12, dt); A.leap = l < 8 ? 0.9 : 0.2; A.butt = l < 9 ? 1 : 0; for (let i = 0; i < 3; i++) this.fx.mote(c.clone().add(new V(rnd(-0.8, 0.8), rnd(-0.8, 0.8), rnd(-0.8, 0.8))), o.vel.clone().multiplyScalar(0.08).setY(rnd(0.5, 3)), rnd(0.16, 0.32), rnd(0.4, 0.8), i ? o.k.hue : [2.4, 1.7, 0.6]); if (l < 2.9) { o.bit = t; this.arts.gore(h, w.clone()); o.vel.copy(w).multiplyScalar(13).setY(7); } else if (t > 2.3) over(); break; }
        { const u = t - o.bit; A.howl = u < 0.3 ? 0.9 : 0; o.air = 1; o.vel.x *= 1 - damp(2.2, dt); o.vel.z *= 1 - damp(2.2, dt); o.vel.y -= 14 * dt; o.pos.addScaledVector(o.vel, dt); const g = this.floor(o.pos); if (o.pos.y <= g) { o.pos.y = g; o.vel.y = 0; o.air = 0; A.crouch = 0.6; } this.face(o, flat, 5, 6, dt); if (u > 0.85) over(); } break; // hất sừng, lướt qua rồi trượt chân quay đầu lại
      }
      case 'tho': hold(l < 5 ? 3 : 0); if (t < 0.5) { A.howl = 0.7; if (Math.random() < dt * 70) { const m = q.mouth, e = new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); this.fx.mote(m.clone().addScaledVector(e, 1.8), e.multiplyScalar(-4), 0.12, 0.42, o.k.hue); } } else { A.roar = 1; A.crouch = 0.35; } if (hit(0.5)) this.arts.breath(a, 1.3); if (t > 2.1) over(); break; // hít sâu, lửa tụ vào họng, rồi phun
      case 'dap': hold(); A.rear = (t > 0.25 && t < 1.05) || (t > 1.55 && t < 2.0) ? 1 : 0; A.roar = t > 0.3 && t < 1.5 ? 1 : 0; A.crouch = t > 2.03 && t < 2.4 ? 0.9 : 0; if (was <= 0) this.arts.trample(a); if (hit(2.05)) { this.fx.ring(o.pos.clone().setY(o.pos.y + 0.2), 4, UP, o.k.hue); this.fx.puff(o.pos, 12, { v: 4, up: 1, size: 0.7, a: 0.3, life: 0.9, r: 0.6 }); } if (t > 2.8) over(); break; // chủ thân giậm vó cùng nhịp với hư ảnh
      case 'hoa': hold(l < 5 ? 2.4 : 0); A.graze = t < 0.38 ? 0.55 : 0; A.howl = t > 0.38 && t < 0.9 ? 0.75 : 0; if (was <= 0) this.arts.crown(() => { const h = q.at(5); return h.setY(h.y + 0.9); }, 3.8, 1.2); if (hit(0.4)) { this.arts.blossom(a, 3); this.sound.chime(2); } if (t > 1.4) over(); break; // cúi đầu lấy đà, hất gạc lên tung hoa
      case 'xuan': hold(); q.look = p.pos.clone().setY(p.pos.y + 1.2); A.rear = t > 0.15 && t < 0.95 ? 0.85 : 0; A.graze = t > 1.2 ? 0.5 : 0; if (was <= 0) this.arts.crown(() => { const h = q.at(5); return h.setY(h.y + 0.9); }, 4.2, 1.6); if (hit(0.55)) this.arts.spring(); if (t > 2) over(); break;
      case 'vo': { // thu mình, lắc hông, phóng vút tới, hai vuốt tát chéo rồi lộn người đáp xuống
        const T = TONES.bho; if (t < 0.42) { hold(1.2); A.crouch = 1; if (was <= 0) this.sound.growl(0.6); if (Math.random() < dt * 40) this.fx.mote(q.at([9, 13][Math.floor(Math.random() * 2)]), new V(rnd(-1, 1), rnd(0, 1), rnd(-1, 1)), 0.1, 0.5, o.k.hue); break; }
        if (hit(0.42)) { this.sound.roar(0.5, 1.15); this.sound.whoosh(1); this.fx.puff(o.pos, 12, { v: 4, up: 1, size: 0.6, a: 0.34, life: 0.8, r: 0.5 }); this.fx.ring(c, 2.4, w, o.k.hue); o.vel.copy(w).multiplyScalar(26); o.vel.y += 3; o.peek = 0; }
        if (!o.bit) { o.air = 1; o.vel.lerp(w.clone().multiplyScalar(36), damp(7, dt)); o.pos.addScaledVector(o.vel, dt); { const g = this.floor(o.pos); if (o.pos.y < g) o.pos.y = g; } this.face(o, flat, 14, 12, dt); A.leap = 1; A.roar = l < 7 ? 0.9 : 0.2; for (let i = 0; i < 2; i++) this.fx.mote(c.clone().add(new V(rnd(-0.6, 0.6), rnd(-0.6, 0.6), rnd(-0.6, 0.6))), o.vel.clone().multiplyScalar(0.06), rnd(0.08, 0.18), rnd(0.3, 0.6), i ? o.k.hue : o.k.pale); if (l < 3) { o.bit = t; o.vel.multiplyScalar(0.12); this.arts.rip(h, w.clone(), 1, T, 6, 0.6); } else if (t > 1.9) over(); break; }
        const u = t - o.bit, tat = (s: number) => Math.sin(Math.PI * clamp((u - s + 0.1) / 0.26, 0, 1)); A.swipe = tat(0) - tat(0.26) + tat(0.54); A.roar = 0.6; A.rear = 0.35 * (1 - sstep(0.6, 0.8, u)); for (const [s, way] of [[0.26, -1], [0.54, 1]]) if (o.bit + s > was && o.bit + s <= t) this.arts.rip(h, w.clone(), way, T, s > 0.5 ? 7.5 : 6, s > 0.5 ? 0.75 : 0.5);
        if (u < 0.7) { o.air = 1; o.vel.lerp(h.clone().addScaledVector(w, -2.1).setY(h.y - 0.5 * q.size).sub(o.pos).multiplyScalar(6).clampLength(0, 16), damp(9, dt)); o.pos.addScaledVector(o.vel, dt); { const g = this.floor(o.pos); if (o.pos.y < g) { o.pos.y = g; o.air = 0; } } this.face(o, flat, 12, 10, dt); } else { if (o.bit + 0.7 > was && o.bit + 0.7 <= t) o.vel.copy(w).multiplyScalar(-9).setY(7); o.air = 1; o.vel.y -= 20 * dt; o.pos.addScaledVector(o.vel, dt); const g = this.floor(o.pos); if (o.pos.y <= g) { o.pos.y = g; o.vel.y = 0; o.air = 0; A.crouch = 0.7; } A.leap = o.air ? 0.5 : 0; this.face(o, flat, 8, 8, dt); } // bật ngược ra, đáp bằng bốn chân
        if (u > 1.25) over(); break;
      }
      case 'gam': hold(l < 6 ? 2 : 0); A.crouch = t < 0.45 ? 0.8 * sstep(0, 0.3, t) : 0.25; A.roar = sstep(0.42, 0.55, t) * (1 - sstep(1.25, 1.5, t)); A.rear = 0.18 * A.roar; if (was <= 0) this.sound.growl(0.7); if (hit(0.5)) { this.arts.quake(a, () => q.mouth, TONES.bho); this.fx.puff(o.pos, 16, { v: 6, up: 1, size: 0.7, a: 0.3, life: 0.9, r: 0.6 }); } if (t > 1.7) over(); break; // dồn hơi rồi gầm, cỏ đá dạt ra
      case 'liet': hold(); RITES.ho!.act(t, A); if (was <= 0) this.stage(o, a, 8.5, (F, k) => F.tiger(k, 'bho-tran')); if (t > RITES.ho!.len) over(); break; // thân thật vờn theo đúng nhịp của hư ảnh
      case 'hoho': { hold(l < 5 ? 2.4 : 0); A.crouch = t < 0.5 ? 0.35 : 0; A.howl = t > 0.45 && t < 1.25 ? 0.7 : 0; if (was <= 0) this.arts.volley({ ...a, from: () => { const y = o.yaw; return q.at(1).add(new V(-Math.sin(y) * 0.5, 0.5 * q.size, -Math.cos(y) * 0.5)); } }, () => a.at().sub(o.pos).normalize(), 9, 0.68, TONES.tho, 0.6, 0.95); if (t > 1.9) over(); break; } // mỗi chóp đuôi bung ra một đốm hồ hoả
      case 'ao': { // tan thành cánh hoa lửa, hiện ra sau lưng địch, vồ một nhát rồi lại tan
        const T = TONES.tho, back = (r: number, up: number) => { const d = h.clone().sub(p.pos).setY(0).normalize(); return h.clone().addScaledVector(d, r).setY(h.y + up); };
        if (t < 0.34) { hold(); A.crouch = 1; A.graze = 0.3; break; } if (hit(0.34)) { this.arts.vanish(c, T); o.hid = 1; } if (t < 0.66) { o.vel.set(0, 0, 0); break; }
        if (hit(0.66)) { o.pos.copy(back(4.2, 0.6)); o.hid = 0; o.yaw = Math.atan2(h.x - o.pos.x, h.z - o.pos.z); this.arts.vanish(o.pos.clone().setY(o.pos.y + 1), T); this.sound.screech(0.3); o.vel.copy(h).sub(o.pos).normalize().multiplyScalar(17); }
        if (t < 1.25) { o.air = 1; o.vel.multiplyScalar(1 - damp(1.6, dt)); o.pos.addScaledVector(o.vel, dt); { const g = this.floor(o.pos); if (o.pos.y < g) o.pos.y = g; } A.leap = t < 0.95 ? 1 : 0.3; A.swipe = Math.sin(Math.PI * clamp((t - 0.72) / 0.26, 0, 1)) - Math.sin(Math.PI * clamp((t - 0.92) / 0.26, 0, 1)); A.roar = 0.5; if (hit(0.80)) this.arts.rip(h, o.vel.clone().normalize(), 1, T, 5.5, 1.25); if (hit(1.0)) { this.arts.rip(h, o.vel.clone().normalize(), -1, T, 6.5, 1.25); this.fx.burst.petals(h, 26, T.pale, 9, 0.2); } break; }
        if (hit(1.25)) { this.arts.vanish(c, T); o.hid = 1; } if (t < 1.5) { o.vel.set(0, 0, 0); break; } if (hit(1.5)) { const s = new V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)); o.pos.copy(p.pos).addScaledVector(s, 2.9 * o.side); o.pos.y = high ? p.pos.y : this.floor(o.pos); o.vel.copy(p.vel); o.hid = 0; o.yaw = flat; this.arts.vanish(o.pos.clone().setY(o.pos.y + 1), T); } hold(); if (t > 1.8) over(); break;
      }
      case 'nguyet': hold(); RITES.ly!.act(t, A); if (was <= 0) this.stage(o, a, 8.2, (F, k) => F.foxes(k, 'ly-tran', k.hue)); if (t > RITES.ly!.len) over(); break;
      case 'son': hold(l < 5 ? 1.5 : 0); A.rear = t > 0.15 && t < 0.72 ? 0.75 : 0; A.roar = t > 0.25 && t < 0.9 ? 0.7 : 0; A.crouch = t > 0.74 && t < 1.3 ? 0.9 : 0; if (was <= 0) this.sound.bellow(0.4); if (hit(0.78)) { this.fx.puff(o.pos, 14, { v: 5, up: 1, size: 0.8, a: 0.34, life: 0.9, r: 0.7 }); this.arts.spire({ ...a, from: () => o.pos.clone() }, TONES.hvu); } if (t > 1.7) over(); break; // nhấc hai chân trước giậm xuống
      case 'thuan': hold(); q.look = p.pos.clone().setY(p.pos.y + 1.2); A.rear = t > 0.2 && t < 0.7 ? 0.5 : 0; A.roar = t > 0.2 && t < 0.8 ? 0.6 : 0; A.crouch = t > 0.75 && t < 1.4 ? 1 : 0; if (hit(0.6)) { this.arts.bulwark(7, TONES.hvu); this.cb.ward(7); } if (t > 1.6) over(); break;
      case 'nhac': hold(); RITES.quy!.act(t, A); if (was <= 0) { this.stage(o, a, 9, (F, k) => F.peaks(k, 'quy-tran', true, 8)); this.arts.bulwark(6, TONES.hvu); this.cb.ward(6); } if (t > RITES.quy!.len) over(); break;
      default: hold(); A.howl = t > 0.1 && t < 1.1 ? 1 : 0; A.rear = t > 1.3 && t < 2.1 ? 0.9 : 0; if (was <= 0) { this.arts.crown(() => { const h = q.at(5); return h.setY(h.y + 0.9); }, 4.6, 2.2); this.arts.stampede(a); } if (t > 2.8) over(); // ngửa mặt gọi trăng
    }
  }
  private auras: Record<string, Presence> = {};
  /** Mây ngũ sắc dưới móng. */
  private mist(o: One, dt: number) { o.drip -= dt; if (o.drip > 0) return; o.drip = 0.045; const c = o.k.hue, q = o.q!, b = [9, 13, 17, 21][Math.floor(Math.random() * 4)], a = q.at(b); this.fx.puff(a, 1, { v: 0.5, up: 0.3, size: 0.6, a: 0.26, life: 0.9, c: [0.45 + c[0] * 0.25, 0.45 + c[1] * 0.25, 0.45 + c[2] * 0.25] }); this.fx.mote(a, new V(rnd(-0.6, 0.6), rnd(-0.6, 0.3), rnd(-0.6, 0.6)), 0.08, 0.9, c); }
  private el = new V(); private er = new V(); private was = new V();
  /** Loài chim lúc ra chiêu: sửa vận tốc muốn bay, trả về hướng mặt, ngửa người bao nhiêu, khép cánh bao nhiêu. */
  private swoop(o: One, dt: number, want: THREE.Vector3): { dir: THREE.Vector3; rear: number; fold: number; k: number } {
    const a = this.aim(o), h = a.at(), w = h.clone().sub(o.pos), l = w.length() || 1, p = this.player, t = o.t, was = t - dt, fire = o.k.id === 'tuoc', T = fire ? TONES.tuoc : undefined, over = () => { o.mood = 'theo'; o.t = rnd(0, 20); o.hid = 0; }; w.divideScalar(l); const flat = w.clone().setY(0).normalize(), side = new V(flat.z, 0, -flat.x);
    if (o.move === 'vu') { const t0 = p.pos.clone().addScaledVector(side, 2.6 * o.side).addScaledVector(flat, -0.6).add(new V(0, 4.4 + 0.3 * Math.sin(t * 6), 0)); want.copy(p.vel).add(t0.sub(o.pos).multiplyScalar(2.6).clampLength(0, 20)); if (was <= 0) this.arts.volley(a, () => a.at().sub(o.pos).normalize(), 9, 0.75, T, fire ? 0.7 : 0.62); if (t > 2.1) over(); return { dir: w, rear: t < 1.7 ? 0.62 : 0, fold: 0, k: 5 }; } // treo mình giữa trời, xoè cánh mà phóng lông vũ
    if (o.move === 'tram') {
      if (o.bit) { want.copy(o.vel).multiplyScalar(0.96).setY(Math.max(o.vel.y, 9)); if (t - o.bit > 0.8) over(); return { dir: o.vel.clone().normalize(), rear: 0, fold: 0, k: 3 }; }
      if (t < 0.7) { want.copy(h).addScaledVector(flat, -10).add(new V(0, 9, 0)).sub(o.pos).multiplyScalar(2.6).clampLength(0, 26); if (was <= 0) this.sound.screech(0.45); return { dir: w, rear: 0, fold: 0, k: 5 }; } // vút lên cao
      want.copy(w).multiplyScalar(44); for (let i = 0; i < 2; i++) this.fx.mote(o.pos.clone().add(new V(rnd(-1.6, 1.6), rnd(-0.4, 0.4), rnd(-1.6, 1.6))), o.vel.clone().multiplyScalar(0.1), rnd(0.08, 0.18), 0.5, o.k.hue); if (l < 3.4) { o.bit = t; this.arts.reap(h, w.clone(), T); } else if (t > 2.6) over(); return { dir: w, rear: 0, fold: 0.85, k: 9 }; // khép cánh bổ nhào
    }
    if (o.move === 'phan') { // vút lên, khép cánh lao vào trận đồ, hoá thành lửa; chu tước lớn tan rồi mới hiện lại
      if (was <= 0) { this.arts.phoenix(a); this.sound.screech(0.6); } if (t < 0.5) { want.copy(h).addScaledVector(flat, -7).add(new V(0, 11, 0)).sub(o.pos).multiplyScalar(4).clampLength(0, 34); return { dir: w, rear: 0, fold: 0, k: 7 }; }
      if (!o.bit) { want.copy(h).sub(o.pos).setLength(42); for (let i = 0; i < 3; i++) this.fx.mote(o.pos.clone().add(new V(rnd(-1.2, 1.2), rnd(-0.4, 0.4), rnd(-1.2, 1.2))), o.vel.clone().multiplyScalar(0.1), rnd(0.12, 0.26), 0.6, i ? o.k.hue : o.k.pale); if (l < 2.5 || t > 1.25) { o.bit = t; o.hid = 1; this.fx.burst.flash(o.pos, 5, o.k.hue, 0.25); this.fx.burst.petals(o.pos, 30, o.k.pale, 8, 0.2); } return { dir: w, rear: 0, fold: 0.9, k: 10 }; }
      want.copy(h).setY(h.y + 12).sub(o.pos).multiplyScalar(3).clampLength(0, 20); if (o.hid && t > 5) { o.hid = 0; this.bloom(o, 40); } if (t > 5.5) over(); return { dir: o.vel.clone().setY(0.1).normalize(), rear: 0.5, fold: 0, k: 5 };
    }
    if (was <= 0) this.arts.tempest(a); const c = t * 3.2; want.copy(p.pos).add(new V(Math.cos(c) * 3.6, 3 + t * 3, Math.sin(c) * 3.6)).sub(o.pos).multiplyScalar(4).clampLength(0, 22); if (t > 2.4) over(); return { dir: o.vel.clone().normalize(), rear: 0, fold: 0, k: 5 }; // xoắn ốc bay vút quanh chủ gọi gió
  }
  private bird(o: One, dt: number, playing: boolean, foe: Foe | null) {
    foe = this.duel(foe); if (o.mood === 'theo' && foe) { o.cd -= dt; if (o.cd < 0 && foe.heart.distanceTo(o.pos) < 40) { o.cd = o.k.bite * rnd(0.85, 1.25); o.foe = foe; o.mark = foe.heart; this.aidOr(o, foe); } } const cast = o.mood === 'danh'; o.wrath = mix(o.wrath, cast ? 1 : o.mood === 'theo' && foe ? 0.5 : 0, damp(cast ? 7 : 2.2, dt)); o.e!.glow.uRage.value = o.wrath;
    const p = this.player, e = o.e!, w = e.wing, k = o.sky, mate = o.mood === 'theo' || o.mood === 'ket' || o.mood === 'vuot' || cast, dear = o.mood === 'ket' || o.mood === 'vuot', curious = !mate && p.mode === 'ground' && o.home.distanceTo(p.pos) < 18; if (dear && o.t > 4.5) o.mood = 'theo'; void playing;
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
    let strike: THREE.Vector3 | null = null, rear = 0, fold = 0, swift = 0; if (cast) { const r = this.swoop(o, dt, want); strike = r.dir; rear = r.rear; fold = r.fold; swift = r.k; }
    k.was.copy(o.vel); o.vel.lerp(want, damp(swift || (fly ? 4 : k.run ? 2.8 : 2.2), dt));
    { const v = o.vel.length(), h = v > 1 && !fold && this.world.raycast(o.pos, o.vel.clone().divideScalar(v), 4 + v * 0.22); if (h) { const q = o.vel.dot(h.normal); if (q < 0) o.vel.addScaledVector(h.normal, -q * 1.1); o.vel.y += 26 * dt; } } // gặp vách thì liệng dọc theo và vút lên
    o.pos.addScaledVector(o.vel, dt); const low = this.floor(o.pos) + 1.9; if (o.pos.y < low) o.pos.y = mix(o.pos.y, low, damp(6, dt)); const v = o.vel.length();
    // gắng sức khi leo cao, tăng tốc thì đập mạnh; còn lại đập vài nhịp rồi xoè cánh thả mình theo gió
    { const push = clamp((v - k.was.length()) / Math.max(dt, 1e-3), 0, 20), burst = sstep(-0.15, 0.55, Math.sin(T * 0.62) + 0.35 * Math.sin(T * 0.27)); k.effort = mix(k.effort, clamp(0.06 + 0.34 * burst + Math.max(0, o.vel.y) * 0.055 + push * 0.04 + (fly ? 0.12 : 0) + (dear ? 0.2 : 0), 0.05, 0.85), damp(1.8, dt)); w.beat = k.effort; w.rate = 4.0 + 2.0 * k.effort + (v > 20 ? 0.6 : 0); w.fold = clamp((v - 24) / 22, 0, 0.35) + (o.vel.y < -7 ? 0.25 : 0); w.rear = 0; if (cast) { w.beat = fold ? 0.06 : 0.62; w.rate = 6.2; w.fold = fold; w.rear = rear; } }
    const dir = v > 1 ? o.vel.clone().divideScalar(v) : new V(Math.sin(o.yaw), 0, Math.cos(o.yaw)); if (strike) dir.lerp(strike, rear ? 0.9 : 0.4).normalize(); else { dir.y *= 0.75; dir.normalize(); } o.yaw = Math.atan2(dir.x, dir.z);
    { const M = e.feel, seen = o.pos.distanceTo(p.pos) < 30; M.look = seen && (dear || Math.sin(T * 0.45) + 0.5 * Math.sin(T * 0.19 + 1) > (mate || curious ? -0.1 : 0.7)) ? p.pos.clone().setY(p.pos.y + 1.5) : null; if (foe || cast) M.look = (o.foe && !o.foe.dead ? o.foe : foe)?.heart ?? o.mark; M.joy = mix(M.joy, dear ? 1 : mate && !fly && M.look ? 0.3 : 0, damp(2, dt)); } // vừa lượn vừa ngoái nhìn chủ
    { // lâu lâu cất tiếng gọi chủ, lúc mới kết duyên thì gọi ngay: mỏ hé, vòng sóng xanh ngọc loang ra
      const near = o.pos.distanceTo(p.pos); k.song -= dt; if (o.mood === 'ket' && o.t < 0.3 && k.sing <= 0) k.song = -1; if (k.song < 0) { k.song = rnd(26, 52); if (near < 45) { k.sing = 1.3; this.sound.trill(clamp(1.2 - near / 45, 0.2, 1)); } } k.sing = Math.max(0, k.sing - dt); e.call = Math.sin(Math.PI * clamp(k.sing / 1.3, 0, 1)); if (cast && (o.move === 'phong' || o.move === 'phan')) e.call = Math.max(e.call, o.t < 1.4 ? Math.sin(Math.PI * clamp(o.t / 1.4, 0, 1)) : 0); e.pose(dt, o.pos, dir); this.fx.gaze.feed(o, e.eye(0, this.el), e.eye(1, this.er), e.blaze, e.eyeWide, WINK[o.k.id]!); k.cry.update(dt, this.fx, e.call, e.beak(new V()), dir, 1.3, o.k.hue, 34);
    }
    o.drip -= dt; if (o.drip < 0) { o.drip = 0.07; this.fx.mote(e.tip(new V()).add(new V(rnd(-0.12, 0.12), rnd(-0.12, 0.12), rnd(-0.12, 0.12))), dir.clone().multiplyScalar(0.6).setY(rnd(-0.1, 0.25)), rnd(0.05, 0.11), 1.7, o.k.hue); } // linh quang rơi từ chóp lông đuôi
  }

  /** Rồng, côn lúc ra chiêu: sửa vận tốc muốn bơi; trả về hướng mặt, há miệng bao nhiêu, bám sát cỡ nào. */
  private lunge(o: One, dt: number, want: THREE.Vector3): { dir: THREE.Vector3; roar: number; k: number } {
    const a = this.aim(o), h = a.at(), w = h.clone().sub(o.pos), l = w.length() || 1, p = this.player, t = o.t, was = t - dt, big = o.k.id === 'tlong', T = big ? TONES.tlong : TONES.con, over = () => { o.mood = 'theo'; o.t = rnd(0, 20); o.hid = 0; }, hit = (s: number) => was < s && t >= s; w.divideScalar(l); const flat = w.clone().setY(0).normalize(), side = new V(flat.z, 0, -flat.x), bell = (x: number, y: number) => sstep(x, x + 0.2, t) * (1 - sstep(y - 0.25, y, t));
    /** Uốn mình tại chỗ bên trên chủ, đầu chúc về địch. */ const poise = (up: number, out: number) => { const c = p.pos.clone().addScaledVector(side, out * o.side + Math.sin(t * 2.6) * (big ? 1.6 : 0.7)).addScaledVector(flat, big ? 1.2 : 0.4).add(new V(0, up + Math.sin(t * 3.4) * 0.5, 0)); want.copy(p.vel).add(c.sub(o.pos).multiplyScalar(2.6).clampLength(0, 20)); };
    switch (o.move) {
      case 'chau': case 'phun': poise(big ? 4.6 : 3, big ? 3.4 : 2.2); if (was <= 0) this.arts.volley(a, () => a.at().sub(o.pos).normalize(), big ? 7 : 8, big ? 0.98 : 0.84, T, big ? 0.8 : 0.62, big ? 1.1 : 0.8); if (t > 2) over(); return { dir: w, roar: bell(0.35, 1.5), k: 5 };
      case 'loi': poise(7.5, 2); if (hit(0.35)) { this.sound.roar(0.7, 1.2); this.arts.levin(a, T); } if (t < 0.5 && Math.random() < dt * 50) this.fx.mote(a.from().add(new V(rnd(-1.5, 1.5), rnd(-1.5, 1.5), rnd(-1.5, 1.5))), new V(0, 1, 0), 0.14, 0.4, o.k.pale); if (t > 1.9) over(); return { dir: w.setY(w.y * 0.5 + (t < 0.5 ? 0.5 : 0)).normalize(), roar: bell(0.15, 1.4), k: 5 };
      case 'luon': { // lùi lấy đà, rồi cuộn tròn cả thân mà lao tới
        if (o.bit) { want.copy(o.vel).multiplyScalar(0.97).setY(Math.max(o.vel.y, 7)); o.sky.roll = Math.max(0, o.sky.roll - dt * 1.3); if (t - o.bit > 0.9) over(); return { dir: o.vel.clone().normalize(), roar: 0, k: 3 }; }
        if (t < 0.55) { want.copy(p.pos).addScaledVector(flat, -3).add(new V(0, 4.5, 0)).sub(o.pos).multiplyScalar(3.4).clampLength(0, 16); if (was <= 0) this.sound.song(0.5, 1.9); return { dir: w, roar: 0.4, k: 5 }; } if (hit(0.55)) { this.sound.whoosh(1); this.fx.ring(o.pos, 2.4, w, o.k.hue); }
        want.copy(w).multiplyScalar(36); o.sky.roll += dt * 2.2; for (let i = 0; i < 3; i++) this.fx.mote(o.pos.clone().add(new V(rnd(-0.9, 0.9), rnd(-0.9, 0.9), rnd(-0.9, 0.9))), o.vel.clone().multiplyScalar(0.1), rnd(0.08, 0.2), 0.6, i ? o.k.hue : o.k.pale); if (Math.random() < dt * 40) this.fx.puff(o.pos, 1, { v: 1, up: 0.3, size: 0.7, a: 0.3, life: 0.7, c: [0.75, 0.95, 1] }); if (l < 2.8) { o.bit = t; this.arts.surf(h, w.clone(), T); } else if (t > 2.4) over(); return { dir: w, roar: 0.6, k: 9 };
      }
      default: { // tuyệt kỹ: cuộn quanh chủ mà bay vút lên, ngửa mặt gọi
        if (was <= 0) this.stage(o, a, big ? 3.9 : 3.3, (F, c) => (big ? F.azure(c, 'long-tran') : F.deep(c, 'con-tran'))); const c = t * (big ? 2.1 : 2.7), R = big ? 4.6 : 3.2; want.copy(p.pos).add(new V(Math.cos(c) * R, 2.5 + Math.min(t, 2.2) * (big ? 3 : 2), Math.sin(c) * R)).sub(o.pos).multiplyScalar(3.6).clampLength(0, 20); if (!big && t > 0.5) o.sky.roll = Math.min(1, o.sky.roll + dt * 0.55); if (t > (big ? 3.6 : 3)) over(); return { dir: o.vel.clone().normalize(), roar: bell(0.2, 1.8), k: 5 };
      }
    }
  }
  /** Rồng và côn bơi giữa trời: đầu đi trước, cả thân uốn theo đường ấy. Tiểu Côn lúc chưa có chủ thì bơi trong hồ, chốc chốc phóng vọt lên khỏi mặt nước. */
  private swim(o: One, dt: number, foe: Foe | null) {
    foe = this.duel(foe); if (o.mood === 'theo' && foe) { o.cd -= dt; if (o.cd < 0 && foe.heart.distanceTo(o.pos) < 42) { o.cd = o.k.bite * rnd(0.85, 1.25); o.foe = foe; o.mark = foe.heart; this.aidOr(o, foe); } } const cast = o.mood === 'danh'; o.wrath = mix(o.wrath, cast ? 1 : o.mood === 'theo' && foe ? 0.5 : 0, damp(cast ? 7 : 2.2, dt)); const e = o.d!, k = o.sky, p = this.player; e.glow.uRage.value = o.wrath;
    const big = o.k.id === 'tlong', mate = o.mood === 'theo' || o.mood === 'ket' || o.mood === 'vuot' || cast, dear = o.mood === 'ket' || o.mood === 'vuot', away = Math.hypot(o.home.x - p.pos.x, o.home.z - p.pos.z), curious = !mate && p.mode === 'ground' && away < (big ? 36 : 74); if (dear && o.t > 5) o.mood = 'theo';
    const g = this.floor(p.pos), fly = mate && p.mode !== 'ground' && p.pos.y - g > 3.5, f = new V(Math.sin(p.yaw), 0, Math.cos(p.yaw)), s = new V(f.z, 0, -f.x), T = o.t; let want: THREE.Vector3, pool = false; if (mate && o.pos.distanceTo(p.pos) > 85) { this.bring(o); this.bloom(o, 24); }
    { const v = Math.hypot(p.vel.x, p.vel.z); k.run = mate && !fly && !dear && v > (k.run ? 2.5 : 6); }
    if (fly || k.run) { // song hành: lượn từ bên này qua đầu chủ sang bên kia
      k.swap -= dt; if (k.swap < 0) { k.swap = rnd(14, 26); o.side = -o.side; } ease(k.side, o.side, 3.2, dt); const x = k.side[0], over = 1 - x * x; k.a += dt;
      const t = p.pos.clone().addScaledVector(s, ((big ? 5.6 : 3.3) + 0.9 * Math.sin(k.a * 0.33)) * x).addScaledVector(f, (big ? 6 : 2.6) + 1.5 * Math.sin(k.a * 0.27 + 1) + over * 1.5).add(new V(0, (fly ? (big ? 1.4 : 0.7) : big ? 4.4 : 2.7) + 1.0 * Math.sin(k.a * 0.9) + 2.8 * over, 0)); want = p.vel.clone().setY(fly ? p.vel.y : 0).add(t.sub(o.pos).multiplyScalar(1.5).clampLength(0, 24));
    } else if (!mate && !curious && !big) { // trong hồ: lặn dưới nước, cứ một quãng lại phóng vọt lên thành hình cánh cung
      pool = true; const r = 13 + 4 * Math.sin(k.a * 0.17), v = 5.2, u = (k.a * 2.6) % 6.283; k.a += (dt * v) / r; const y = u < 2.4 ? -0.9 + 4.4 * Math.sin((Math.PI * u) / 2.4) : -0.9 - 0.4 * Math.sin((Math.PI * (u - 2.4)) / 3.883), t = new V(o.home.x + Math.cos(k.a) * r, o.home.y + y, o.home.z + Math.sin(k.a) * r); want = new V(-Math.sin(k.a) * v, 0, Math.cos(k.a) * v).add(t.sub(o.pos).multiplyScalar(2.2).clampLength(0, 12)); ease(k.near, 0, 1.1, dt);
    } else {
      ease(k.near, dear ? 1 : curious ? 0.62 : 0, 1.2, dt); const n = k.near[0], c = mate ? p.pos : o.home.clone().lerp(p.pos, clamp(n / 0.62, 0, 1)), r = mix((big ? 8.6 : 5.2) + 1.4 * Math.sin(k.a * 0.21), big ? 5.8 : 3.2, n), v = mix(big ? 6.4 : 3.9, big ? 6 : 3.7, n), y = mix((mate ? (big ? 5.6 : 3.4) : big ? 4 : 2.6) + (big ? 1.5 : 0.9) * Math.sin(k.a * 1.37), big ? 3.4 : 2, n); k.a += (dt * v) / r;
      const cx = c.x + 1.6 * Math.cos(k.a * 0.27 + 2), cz = c.z + 1.6 * Math.sin(k.a * 0.27 + 2), t = new V(cx + Math.cos(k.a) * r, c.y + y, cz + Math.sin(k.a) * r); want = new V(-Math.sin(k.a) * v, 0, Math.cos(k.a) * v).add(t.sub(o.pos).multiplyScalar(1.1).clampLength(0, 12));
    }
    let face: THREE.Vector3 | null = null, roar = 0, swift = 0; if (cast) { const r = this.lunge(o, dt, want); face = r.dir; roar = r.roar; swift = r.k; }
    o.vel.lerp(want, damp(swift || (fly ? 4 : k.run ? 2.8 : 2.4), dt)); { const v = o.vel.length(), h = v > 1 && !(cast && o.move === 'luon') && this.world.raycast(o.pos, o.vel.clone().divideScalar(v), 3.5 + v * 0.24); if (h) { const q = o.vel.dot(h.normal); if (q < 0) o.vel.addScaledVector(h.normal, -q * 1.1); o.vel.y += 24 * dt; } }
    o.pos.addScaledVector(o.vel, dt); if (!pool) { const low = this.floor(o.pos) + (big ? 1.7 : 1.2); if (o.pos.y < low) o.pos.y = mix(o.pos.y, low, damp(6, dt)); } const v = o.vel.length();
    if (pool) { const wet = o.pos.y < o.home.y - 0.1; if (wet !== k.wet && v > 1) { const c = o.pos.clone().setY(o.home.y + 0.05); this.fx.ring(c, 2.2, UP, o.k.hue); this.fx.puff(c, 12, { v: 2.6, up: 2.6, size: 0.55, a: 0.42, life: 0.9, c: [0.80, 0.95, 1], r: 0.5 }); for (let i = 0; i < 14; i++) { const w = Math.random() * 6.283; this.fx.mote(c, new V(Math.cos(w) * rnd(0.5, 2.5), rnd(2, 5.5), Math.sin(w) * rnd(0.5, 2.5)), rnd(0.04, 0.1), rnd(0.5, 0.9), i % 3 ? [0.9, 1.3, 1.5] : o.k.hue); } if (wet && o.pos.distanceTo(p.pos) < 50) this.sound.whoosh(0.25); } k.wet = wet; }
    const dir = v > 0.6 ? o.vel.clone().divideScalar(v) : new V(Math.sin(o.yaw), 0, Math.cos(o.yaw)); if (face) dir.lerp(face, 0.75).normalize(); else { dir.y *= pool ? 1 : 0.8; dir.normalize(); } o.yaw = Math.atan2(dir.x, dir.z);
    // vừa lượn vừa ngoái nhìn chủ; lâu lâu lộn một vòng cho vui, cất một tiếng gọi
    { const M = k.feel, seen = o.pos.distanceTo(p.pos) < 32, watch = dear || Math.sin(T * 0.45) + 0.5 * Math.sin(T * 0.19 + 1) > (mate || curious ? -0.1 : 0.7); M.look = (foe || cast) ? (o.foe && !o.foe.dead ? o.foe : foe)?.heart ?? o.mark : seen && watch ? p.pos.clone().setY(p.pos.y + 1.5) : null; M.joy = mix(M.joy, dear ? 1 : curious ? 0.5 : mate && !fly && M.look ? 0.3 : 0, damp(2, dt)); k.song -= dt; if (o.mood === 'ket' && o.t < 0.3 && k.sing <= 0) k.song = -1; const near = o.pos.distanceTo(p.pos), L = big ? 1.8 : 2.4; if (k.song < 0) { k.song = rnd(24, 48); if (near < 50) { k.sing = L; if (big) this.sound.roar(clamp(0.5 - near / 110, 0.1, 0.4), 1.35); else this.sound.song(clamp(0.9 - near / 60, 0.15, 0.7), 1.6); } } k.sing = Math.max(0, k.sing - dt); M.roar = Math.max(roar, 0.7 * Math.sin(Math.PI * clamp(k.sing / L, 0, 1)));
      if (!cast) { if (k.roll > 0) { k.roll += dt * 0.62; if (k.roll >= 1) k.roll = 0; } else if (!big && (dear ? Math.random() < dt * 0.8 : Math.random() < dt * 0.05)) k.roll = 0.001; } else if (o.move !== 'luon' && o.move !== 'minh') k.roll = 0; e.twist = 6.283 * (k.roll % 1 ? (k.roll > 1 ? k.roll : sstep(0, 1, k.roll)) : 0);
      if (k.last.distanceTo(o.pos) > 14) e.place(o.pos, dir); k.last.copy(o.pos); e.pose(dt, o.pos, dir, v, M); const [z, wide] = e.eyes(this.el, this.er); this.fx.gaze.feed(o, this.el, this.er, z, wide, WINK[o.k.id]!); k.cry.update(dt, this.fx, M.roar, e.mouth(), dir, big ? 1.8 : 1.2, o.k.hue, 34); }
    o.drip -= dt; if (o.drip < 0) { o.drip = big ? 0.05 : 0.06; const q = e.along(Math.random()); this.fx.mote(q.clone().add(new V(rnd(-0.3, 0.3), rnd(-0.3, 0.3), rnd(-0.3, 0.3))), new V(rnd(-0.3, 0.3), rnd(-0.5, 0.2), rnd(-0.3, 0.3)), rnd(0.04, 0.10), 1.5, Math.random() < 0.3 ? o.k.pale : o.k.hue); if (big && Math.random() < 0.35) this.fx.puff(q, 1, { v: 0.4, up: 0.1, size: 0.9, a: 0.16, life: 1.4, c: [0.80, 0.94, 0.95] }); }
  }
}
