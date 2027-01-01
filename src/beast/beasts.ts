import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { PalmKind } from '../player/palm';
import type { Vital } from '../play/vital';
import { save, store, truth } from '../play/save';
import { bold, realmOf, tame } from '../play/rank';
import { haloTex } from '../world/orbs';
import { FIRE, GOLD, JADE, VIOLET, type Hue } from '../core/burst';
import { clamp } from '../core/noise';
import { LOAD, type Art } from './art';
import { chips, Larder } from '../core/larder';
import { Foe, WEIGHT, type Arena, type Far, type Lair, type Tu } from './foe';
import { isTu, TU_BREED, TuHung } from './tuhung';
import type { DragonArt } from './dragon';
import { Shots } from './shots';
import { Feats, RITES, type Cast } from './feats';
import { Dieu, DIEU } from './dieu';
import { Giao, GIAO } from './giao';
import { BREED, Ho, HO, Ly, LY } from './thu';
import { FAR, FAR_BRUSH, FAR_HP, FAR_PULL, FAR_TONE, huge, isFar } from './far';
import { Lang } from './lang';
import { Con, type ConArt } from './con';
import { Calf } from './drift';
import { Hung } from './hung';
import { Nghe } from './nghe';
import { Nguu } from './nguu';
import { Quy } from './quy';
import { Vien } from './vien';
import { Xa } from './xa';
import { GLADES, gladeY } from '../world/lands';
import { LAM_LAIRS, nest } from './nest';
import { HOLE, Hole } from '../play/hole';
import type { Brush, Folio } from '../ma/brush';
import type { QuadArt } from './quad';
import type { Perils } from '../ma/perils';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3;
const glade = (i: number): [number, number, number] => [GLADES[i].x, gladeY(i), GLADES[i].z];
/** Ổ yêu thú. Điêu ở những linh mạch xa chùa, giao canh bốn linh nhãn. Thêm ổ mới thì viết vào cuối, vì giờ hồi sinh được lưu theo thứ tự. */
export const LAIRS: Lair[] = ([
  { kind: 'dieu', at: [-151.5, 75, 2], rank: 0.15, gain: 12, back: 240 }, { kind: 'dieu', at: [-33.5, 47, 313], rank: 0.25, gain: 12, back: 240 }, { kind: 'dieu', at: [405, 96.5, 11.5], rank: 0.4, gain: 14, back: 240 },
  { kind: 'dieu', at: [81, 148.6, -154.5], rank: 0.5, gain: 14, back: 240 }, { kind: 'dieu', at: [-354.5, 92.5, -173], rank: 0.7, gain: 16, back: 240 }, { kind: 'dieu', at: [315, 59.7, 369], rank: 0.85, gain: 16, back: 240 },
  { kind: 'giao', at: [-409, 103.7, 20], rank: 1.2, gain: 60, back: 420 }, { kind: 'giao', at: [228, 102.6, 236], rank: 1.4, gain: 60, back: 420 }, { kind: 'giao', at: [130, 69.9, 332], rank: 1.6, gain: 60, back: 420 }, { kind: 'giao', at: [-246, 40.9, 335], rank: 1.8, gain: 60, back: 420 },
  // Vạn Thú Lâm: trảng chính là giao già, năm trảng quanh là điêu lớn, hổ, hồ ly đã tu tới Trúc Cơ
  { kind: 'giao', at: glade(0), rank: 2.5, gain: 130, back: 600, k: 1.4 }, ...([['dieu', 1.1], ['ho', 1.3], ['dieu', 1.4], ['ly', 1.5], ['ho', 1.8]] as const).map(([kind, rank], i): Lair => ({ kind, at: glade(i + 1), rank, gain: 28, back: 300, k: 1.3 })),
  // hổ và hồ ly ở quần đảo cũ và trên đảo treo; thêm ổ mới thì nối vào cuối, giờ hồi sinh được lưu theo thứ tự
  { kind: 'ho', at: [62, 41.7, -6], rank: 0.1, gain: 14, back: 240 }, { kind: 'ho', at: [-103, 39.5, 39], rank: 0.35, gain: 14, back: 240 }, { kind: 'ly', at: [114, 36.6, 129], rank: 0.6, gain: 14, back: 240 }, { kind: 'ly', at: [16, 229.3, -480], rank: 1.6, gain: 30, back: 300, k: 1.3 },
  // bốn miền ngoài khơi
  ...FAR,
  // phần nới của Vạn Thú Lâm
  ...LAM_LAIRS,
] as Lair[]).map(l => ({ ...l, rank: tame(l.rank ?? 0) }));
/** Khí huyết gốc từng loài; cảnh giới của mỗi con nhân thêm bao nhiêu thì ở `RANK`, `src/play/rank.ts`. */
const HP = { dieu: DIEU.hp, giao: 440, ho: HO.hp, ly: LY.hp, ...FAR_HP }, TONE = { dieu: FIRE, giao: JADE, ho: [0.3, 1.5, 1.8], ly: [2.2, 0.7, 0.5], ...FAR_TONE } as const;
/** Sát thương từng thế chưởng ở Luyện Khí (6: mỗi thanh kiếm, 7: mỗi tia sét, 8: cú đè); cảnh giới sau nhân thêm `might` trong `src/play/vital.ts`. */
export const BITE: Record<PalmKind, number> = { 1: 10, 2: 10, 3: 22, 4: 18, 5: 48, 6: 5, 7: 19, 8: 150, 9: 36, 10: 320, 11: 44, 12: 18, 13: 32, 14: 32, 15: 20, 16: 105, 17: 34, 18: 36, 19: 96 };
const HUES: Partial<Record<PalmKind, Hue>> = { 7: VIOLET, 12: GOLD, 13: [0.75, 1.55, 2.25], 14: FIRE, 15: [0.85, 1.25, 2.3] };
/** Màu sáng thứ hai của từng loài, cho nét điểm trong tuyệt kỹ. */
const PALE: Partial<Record<string, Hue>> = { ho: [0.9, 1.9, 2.1], ly: [2.3, 1.5, 0.7], lang: [2.3, 0.9, 0.7], hung: [1.5, 2.1, 2.4], nguu: [1.9, 1.6, 2.5], xa: [1.2, 2.2, 0.9], giao: [1.2, 2.2, 2.2], dieu: [2.4, 1.5, 0.5], quy: [1.9, 1.9, 0.9], vien: [1.8, 2.1, 2.4], nghe: [2.4, 2.0, 1.1], con: [1.3, 2.1, 2.4], cungky: [1.7, 2.1, 1.2], daongot: [2.4, 1.6, 0.6], thaothiet: [1.4, 2.0, 2.4], hondon: [2.2, 1.5, 0.9] };
/** Mỗi cảnh giới, chưởng thường nặng thêm chừng này phần nữa, để không bị pháp thuật bỏ xa. */
const FIST = 0.12;
/** Đòn chỉ lấy chưa tới chừng này phần khí huyết thì tan trên hộ thể cương khí: không đau, không khựng. */
const SHRUG = 0.012;
/** Chưởng tự bắt mục tiêu trong tầm `far` mét, lệch hướng nhìn không quá `wide` radian. */
export const LOCK = { far: 34, wide: 0.5, hold: 75 };

/** Hung thú còn bị phong ấn cho tới khi người chơi đạt cảnh giới của nó. */
export const sealOf = (l: Lair) => l.seal ?? realmOf(l.rank!);
const awake = (l: Lair) => !isTu(l.kind) || truth() >= sealOf(l);
/** Ổ còn cách người chơi chừng này mét thì bắt đầu tải hình loài ấy. */
const REACH = 700;
/** Thú trên đảo lẻ chỉ có mặt khi người chơi ở trong tầm này. */
const WAKE = 620;
const fiend = (l: Lair, h: THREE.Vector3, a: Arena, g: Art['cungky']) => new TuHung(l, h, a, g);
/** Mỗi loài sinh ra thế nào. */
const BORN: { [K in keyof Art]: (l: Lair, home: THREE.Vector3, a: Arena, art: Art[K]) => Foe } = { dieu: (l, h, a, g) => new Dieu(l, h, a, g), giao: (l, h, a, g) => new Giao(l, h, a, g), ho: (l, h, a, g) => new Ho(l, h, a, g), ly: (l, h, a, g) => new Ly(l, h, a, g), lang: (l, h, a, g) => new Lang(l, h, a, g), hung: (l, h, a, g) => new Hung(l, h, a, g), nguu: (l, h, a, g) => new Nguu(l, h, a, g), xa: (l, h, a, g) => new Xa(l, h, a, g), quy: (l, h, a, g) => new Quy(l, h, a, g), vien: (l, h, a, g) => new Vien(l, h, a, g), nghe: (l, h, a, g) => new Nghe(l, h, a, g), con: (l, h, a, g) => new Con(l, h, a, g), cungky: fiend, daongot: fiend, thaothiet: fiend, hondon: fiend };

interface Pill { great?: boolean; g: THREE.Group; t: number; v: THREE.Vector3; gain: number; name: string }

/** Đám kẻ địch khác (phe ác) cùng chịu ngắm, khoá, trúng chưởng như yêu thú. */
export interface Also { list(): Foe[]; fell(f: Foe): void; calm(): void; sweep(p: THREE.Vector3, r: number): number }
export class Beasts {
  also: Also | null = null; private get all(): Foe[] { const l = this.foes.filter((f): f is Foe => !!f); return this.also ? l.concat(this.also.list()) : l; }
  group = new THREE.Group(); foes: (Foe | null)[] = []; shots: Shots; /** Yêu thú người chơi đang khoá mắt (phím V). */ lock: Foe | null = null; private last: Foe | null = null; private realm = -1; private pills: Pill[] = []; private arena: Arena; private chest = new V();
  /** Hình các loài, tới gần ổ mới tải. */
  private stock = new Larder<Art>(LOAD, (k, a) => { const l = LAIRS.find(q => q.kind === k)!, f = BORN[k](l, new V(...l.at), this.arena, a as never); f.show(0.016, true); if (f instanceof Lang) f.leave(); /* con mẫu không thuộc bầy nào */ if (k === 'giao') this.twins = this.loong(a as DragonArt); return [f.group, ...(k === 'giao' ? this.twins.map(t => t.g) : []), ...(k === 'hondon' ? [this.arena.abyss!().group] : [])]; }, k => { if (k === 'giao') for (const t of this.twins) t.on(); if (this.gl) for (const q of FAR_BRUSH[k as Far | Tu] ?? []) void this.arena.brush?.load(q, this.gl); if (k === 'hung' || k === 'thaothiet') void this.arena.perils?.icy(); if (RITES[k]) { if (this.gl) void this.arena.brush?.load(`t-${k}` as Folio, this.gl); if (k === 'con') void this.feats.summon(k, new Calf(this.stock.got.con as ConArt, 32)); else { const S = BREED[k as keyof typeof BREED] ?? TU_BREED[k as Tu]; void this.feats.ready(k, S ? (this.stock.got[k] as QuadArt) : null, S); } } });
  private gl: THREE.WebGLRenderer | null = null; private pit: Hole | null = null; private dig() { const h = new Hole(this.fx); this.world.scene.add(h.group); return h; }
  /** Chiêu lớn của linh thú cũng kéo mây tối lại. */ dim(k: number) { this.arena.gloom = Math.max(this.arena.gloom, k); }
  /** Chiêu lớn của hung thú kéo mây đen tới cỡ nào. */ get gloom() { return Math.min(1, this.arena.gloom); }
  /** Có hình giao long rồi thì dựng luôn hai con rồng của pháp thuật và thiên kiếp: `g` là vật cần vẽ nháp, `on` gọi khi dùng được. */ loong: (a: DragonArt) => { g: THREE.Object3D; on(): void }[] = () => []; private twins: { g: THREE.Object3D; on(): void }[] = [];
  /** Cần hình giao long ngay (đã học phép gọi rồng, hay sắp độ kiếp) dù quanh đây không có ổ nào. */ urge = false; private fresh = LAIRS.map(() => true); /** Các ổ cố định, rồi tới ổ trên những đảo lẻ đã ghé. */ private lairs: Lair[] = [...LAIRS]; /** Ổ của từng đảo lẻ nằm ở đâu trong `lairs`, và giờ hồi sinh của chúng (không lưu). */ private nests = new Map<string, { from: number; n: number; x: number; z: number }>(); private later = new Map<number, number>(); private was = new V(); private eye = new V(0, 0, 1); private look = 0;
  constructor(private world: World, private player: Player, private fx: Effects, private sound: Sound, private vital: Vital, private cb: { hurt(down: boolean): void; dodged(): void; feast(gain: number, name: string, great: boolean): void; /** Vừa đánh trúng: nặng cỡ nào, có hạ được không. */ struck(k: number, dead: boolean): void; /** Một hung thú vừa tỉnh giấc. */ wake(name: string, title: string, say: string): void; /** Yêu thú vừa bắt đầu tuyệt kỹ, hoặc vừa bị phá (`null`). */ feat(f: Foe, name: string | null): void }) {
    this.shots = new Shots(world.scene, world, fx); this.arena = { world, player, fx, sound, shots: this.shots, chest: this.chest, gloom: 0, abyss: () => this.pit ??= this.dig(), hit: (n, from, push) => this.hit(n, from, push) };
    this.feats = new Feats({ world, fx, sound, brush: () => this.arena.brush ?? null, eye: this.lens, dim: k => this.dim(k), kick: k => { const P = this.arena.perils; if (P) P.kick = Math.max(P.kick, k); } }); this.group.add(this.feats.group); this.arena.art = this.feats;
    LAIRS.forEach(() => this.foes.push(null)); this.group.add(...chips());
    const halo = haloTex(); for (let i = 0; i < 5; i++) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.5, 0.5), fog: false })), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: 0xffb35a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); h.scale.setScalar(2.4); g.add(m, h); g.visible = false; this.group.add(g); this.pills.push({ g, t: -1, v: new V(), gain: 0, name: '' }); }
  }
  /** Tuyệt kỹ của yêu thú. */ feats: Feats; private lens = new V(); private lull = 0;
  /** Xem con thú này đã tới lúc ra tuyệt kỹ chưa: bị thương, hoặc đánh nhau đã lâu. Mỗi lúc chỉ một con ra chiêu. */
  private cue(f: Foe, d: number, dt: number) {
    if (!f.angry || f.friendly) return; f.riteCd -= dt * (f.hp < f.max * 0.4 ? 1.35 : 1); const R = RITES[f.lair.kind]; if (!R || f.riteCd > 0 || this.lull > 0 || !f.spare || d < R.far[0] || d > R.far[1] || (f.hp > f.max * 0.72 && f.riteCd > -9) || !this.arena.brush?.whole(`t-${f.lair.kind}`) || !this.feats.free(f.lair.kind)) return; this.conjure(f);
  }
  /** Cho con `f` diễn tuyệt kỹ của loài nó, nhắm vào người chơi. */
  conjure(f: Foe) {
    const k = f.lair.kind, R = RITES[k]!, me = this.chest, p = this.player, hue = [...(TONE[k as keyof typeof TONE] ?? GOLD)] as Hue, c: Cast = { dead: false, id: k, at: () => me.clone(), vel: () => p.vel, pos: f.pos, heart: () => f.heart, mouth: () => f.maw, yaw: () => f.facing, size: f.girth, hue, pale: PALE[k] ?? GOLD, hit: (q, r, n, push, tall) => { const y = me.y - q.y; if (Math.hypot(me.x - q.x, me.z - q.z) > r || y < -3 || y > (tall ?? Math.max(4, r))) return false; return this.hit(R.force * f.fierce * n, Math.hypot(me.x - q.x, me.z - q.z) < 1 ? f.pos : q, push); }, pull: (q, t, n, r) => this.arena.perils?.drag(q, t, n, r, hue) };
    this.lull = R.len + 2.5; f.invoke(R, c); this.feats.play(c, R.go); this.cb.feat(f, R.name);
  }
  /** Từ lúc này thú được tải dần và thả ra. */
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) { this.gl = r; this.stock.start({ r, cam, scene, rt }); }
  /** Nhìn quanh xem loài nào ở gần mà chưa có hình, và ổ nào thả thú được rồi. */
  private scout(now: number) {
    this.roost(); const near = this.lairs.map((l, i) => [i, Math.hypot(l.at[0] - this.chest.x, l.at[2] - this.chest.z)] as const).filter(q => q[1] < REACH && awake(this.lairs[q[0]])).sort((a, b) => a[1] - b[1]), all = near.map(([i]) => this.lairs[i].kind as keyof Art); if (this.urge) all.unshift('giao'); this.stock.want(all);
    this.lairs.forEach((l, i) => {
      if (this.foes[i] || !awake(l) || !(l.kind in this.stock.got)) return; if ((i < LAIRS.length ? save.slain[i] ?? 0 : this.later.get(i) ?? 0) > now) { this.fresh[i] = false; return; }
      if (l.land && !this.world.bodies.some(b => b.id === l.land)) { this.fresh[i] = true; return; } // miền ấy chưa dựng xong
      const d = new V(...l.at).sub(this.chest), far = d.length(); if (i >= LAIRS.length && far > WAKE) return; if (far > 60 || (this.fresh[i] && far > 22 && d.dot(this.eye) < far * 0.35)) this.spawn(i); // con mới không hiện ra ngay trước mắt
    });
  }
  /** Đảo lẻ nào vừa dựng xong thì xếp yêu thú lên đó; đảo ở xa quá thì cất chúng đi. */
  private roost() {
    for (const s of this.world.wild.near()) { const n = this.nests.get(s.id); if (n) { if (Math.hypot(n.x - s.at.x, n.z - s.at.z) > 1) { for (let i = n.from; i < n.from + n.n; i++) { const a = this.lairs[i].at; a[0] += s.at.x - n.x; a[2] += s.at.z - n.z; } n.x = s.at.x; n.z = s.at.z; } continue; } const l = nest(s.isle, s.id, s.dens.map(([x, y, z]) => [s.at.x + x, y, s.at.z + z])), from = this.lairs.length; this.nests.set(s.id, { from, n: l.length, x: s.at.x, z: s.at.z }); for (const q of l) { q.rank = tame(q.rank!); this.lairs.push(q); this.foes.push(null); this.fresh.push(true); } }
    this.foes.forEach((f, i) => { if (f && i >= LAIRS.length && !f.dead && f.home.distanceTo(this.chest) > WAKE * 1.25) { if (this.lock === f) this.lock = null; if (this.last === f) this.last = null; this.clear(i); } });
  }
  private clear(i: number) { const f = this.foes[i]!; this.group.remove(f.group); if (f instanceof Lang) f.leave(); f.group.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const k of [m.material].flat()) k.dispose(); (m as THREE.SkinnedMesh).skeleton?.dispose(); if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose(); if ((f instanceof Giao || f instanceof Xa) && m.geometry.getAttribute('position').array instanceof Float32Array && (m === f.body.group.children[0] || m === f.body.group.children[2] || m === f.body.group.children[3])) m.geometry.dispose(); }); this.foes[i] = null; }
  private spawn(i: number) { const l = this.lairs[i], k = l.kind as keyof Art, at = new V(...l.at); if (l.land) { const h = this.world.raycast(at.clone().setY(at.y + 60), new V(0, -1, 0), 200); if (!h) return; at.y = h.point.y; } const f = BORN[k](l, at, this.arena, this.stock.got[k] as never); this.fresh[i] = false; this.tune(f); this.foes[i] = f; this.group.add(f.group); f.show(0.016, true); f.group.visible = false; if (this.gl && !this.shoal) { this.shoal = true; void this.arena.brush?.load('thu', this.gl); } return f; } /** Đã tải tranh đạn của yêu thú. */ private shoal = false;
  private tune(f: Foe) { const l = f.lair; f.grand = isTu(l.kind) || l.kind === 'giao' || !!l.big; f.match(HP[l.kind as keyof typeof HP] * (l.k ?? 1), l.hit ?? (l.kind === 'giao' ? 0.68 : 1)); }
  /** Thú miền xa mượn cọ vẽ chiêu thức và vùng đánh của phe ác. */
  lend(brush: Brush, perils: Perils) { this.arena.brush = brush; this.arena.perils = perils; this.shots.art = brush; }
  hit(n: number, from: THREE.Vector3, push: number) {
    if (this.vital.dodging) { this.cb.dodged(); return false; } if (n < this.vital.max * SHRUG) { const d = new V().subVectors(from, this.chest).normalize(), q = this.chest.clone().addScaledVector(d, 0.7); for (let i = 0; i < 9; i++) this.fx.mote(q, new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(6).addScaledVector(d, 2), 0.1, 0.35, GOLD); this.sound.thud(0.2); return true; } const p = this.player, r = this.vital.hurt(n); if (r === 'miss') return false; if (r === 'ward') return true;
    const d = new V().subVectors(this.chest, from).setY(0).normalize(); p.sitting = false; if (p.mode === 'ground') { p.vel.x += d.x * push; p.vel.z += d.z * push; } else p.vel.multiplyScalar(0.5).addScaledVector(d, push).setY(Math.max(p.vel.y * 0.5, 3)); if (p.palm && p.palm < 6) p.palm = 0; /* đang bắt quyết thì không bị ngắt */
    for (let i = 0; i < 16; i++) this.fx.mote(this.chest, new V(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(9).addScaledVector(d, 5), 0.12, 0.5, [2, 0.5, 0.3]); this.sound.thud(); this.cb.hurt(r === 'down'); return true;
  }
  /** Mọi con trở về ổ, đạn tan hết: lúc người chơi gục, về chùa, vào màn tập hay độ kiếp. */
  calm() { this.feats.clear(); this.shots.clear(); this.lock = this.last = null; for (const f of this.foes) if (f?.angry) f.calm(); this.also?.calm(); }
  /** Con đáng để ý nhất: đang khoá, vừa đánh trúng, hoặc gần nhất trong đám đang đuổi. */
  get focus() { const on = (f: Foe | null) => f && !f.dead && f.angry; if (on(this.lock)) return this.lock; if (on(this.last) && this.last!.pos.distanceTo(this.player.pos) < 60) return this.last; let b: Foe | null = null, d = 90; for (const f of this.all) if (f && on(f)) { const q = f.pos.distanceTo(this.player.pos); if (q < d) { d = q; b = f; } } return b; }
  /** Con sắp hoặc đang ra đòn gần nhất. */
  get threat() { let b: Foe | null = null, d = 70; for (const f of this.all) if (f?.danger) { const q = f.pos.distanceTo(this.player.pos); if (q < d) { d = q; b = f; } } return b; }
  /** Chỗ nên nhắm trên thân một con: đầu nếu là giao, cộng thêm phần nó sẽ bay tới lúc chưởng đến nơi. */
  private spot(f: Foe) { const p = f.balls()[0][0].clone(), d = p.distanceTo(this.chest); return p.addScaledVector(f.vel, Math.min(0.7, d / 26)); }
  /** Mục tiêu của chưởng: con đang khoá, không thì con gần hướng nhìn nhất. */
  aim(look: THREE.Vector3): THREE.Vector3 | null {
    if (this.lock && !this.lock.dead && this.lock.pos.distanceTo(this.player.pos) < LOCK.far * 1.4) return this.spot(this.lock);
    let b: THREE.Vector3 | null = null, s = 1e9; for (const f of this.all) if (f && !f.dead) for (const [q] of f.balls()) { const d = new V().subVectors(q, this.chest), l = d.length(); if (l > LOCK.far) continue; const a = d.angleTo(look), w = LOCK.wide + clamp(1 - l / 9, 0, 1) * 0.6; if (a < w && a + l * 0.02 < s) { s = a + l * 0.02; b = q.clone().addScaledVector(f.vel, Math.min(0.7, l / 26)); } } return b;
  }
  /** Con mà pháp thuật sẽ đánh: đang khoá, không thì gần hướng nhìn nhất, không nữa thì con đang đuổi. */
  prey(look: THREE.Vector3) {
    if (this.lock && !this.lock.dead) return this.lock; let b: Foe | null = null, s = 1.25; for (const f of this.all) if (f && !f.dead) { const d = new V().subVectors(f.pos, this.chest), l = d.length(), a = d.angleTo(look) + l * 0.008; if (l < 58 && a < s) { s = a; b = f; } } if (b) return b; const q = this.focus; return q && q.pos.distanceTo(this.chest) < 40 ? q : null;
  }
  /** Những con có phần thân nằm trong hình cầu. */
  within(c: THREE.Vector3, r: number) { return this.foes.filter((f): f is Foe => !!f && !f.dead && f.balls().some(([p, q]) => p.distanceTo(c) < r + q)); }
  /** Mọi kẻ còn sống trong tầm `r` mét quanh người chơi, kể cả phe ác. */
  near(r: number) { return this.all.filter(f => !f.dead && f.group.visible && f.pos.distanceTo(this.chest) < r); }
  /** Như `within` nhưng kể cả phe ác. */
  every(c: THREE.Vector3, r: number) { return this.all.filter(f => !f.dead && f.balls().some(([p, q]) => p.distanceTo(c) < r + q)); }
  /** Thời gian còn đứng lại mấy giây (Vạn Cổ Trường Hà): đạn và vùng đánh của địch treo giữa chừng. */ still = 0;
  /** Khoá hoặc bỏ khoá con gần hướng nhìn nhất; trả về tên con vừa khoá. */
  toggle(look: THREE.Vector3) {
    if (this.lock) { this.lock = null; return ''; } let s = 1.2; for (const f of this.all) if (f && !f.dead) { const d = new V().subVectors(f.pos, this.chest), l = d.length(), a = d.angleTo(look) + l * 0.006; if (l < LOCK.hold && a < s) { s = a; this.lock = f; } } this.lock ??= this.focus; /* đang bị đuổi thì khoá được cả con ở sau lưng */ return this.lock?.name ?? '';
  }
  /** Ra đòn mà yêu thú đang đánh mình lại nằm ngoài tầm nhìn: tự khoá vào nó. Trả về tên nếu vừa khoá. */
  grab(look: THREE.Vector3) { const f = this.focus; if (this.lock || !f) return ''; const d = f.heart.sub(this.chest); if (d.length() > 45 || d.angleTo(look) < 0.55) return ''; this.lock = f; return f.name; }
  /** Một luồng chưởng đang bay: trúng con nào thì trả về chỗ trúng. */
  touch(id: number, p: THREE.Vector3, r: number, kind: PalmKind, dir: THREE.Vector3, /** Nặng gấp mấy một đòn cùng loại của người chơi. */ power = 1) {
    if (this.shots.sweep(p, r) + (this.also?.sweep(p, r) ?? 0)) this.sound.thud(0.35); let at: THREE.Vector3 | null = null;
    for (const f of this.all) if (f && !f.dead && f.pos.distanceTo(p) < r + 36) { const q = f.touch(id, p, r, BITE[kind] * power * this.vital.might * (kind < 6 ? 1 + FIST * save.realm : 1), kind, dir); if (!q) continue; at = q; this.last = f; const w = WEIGHT[kind], c = HUES[kind] ?? (this.vital.might >= 3 || kind === 8 ? GOLD : JADE); this.sound.thud(clamp(w * 0.55, 0.35, 1)); if (kind < 7) this.fx.burst.hit(q, w, c, f.soft); for (let i = 0; i < 8 + w * 9; i++) this.fx.mote(q, new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(16).addScaledVector(dir, 7), 0.2, 0.5, c); this.cb.struck(w, f.dead); if (f.dead) this.slain(f); else if (kind < 6 && this.vital.bolt > 0 && this.spark < performance.now()) this.thunder(f, q); }
    return at;
  }
  private spark = 0; private seal = -1e9;
  /** Lôi ấn của Lôi Trạch Chân Quân: chưởng trúng đâu thì sét giáng xuống đó. */
  private thunder(f: Foe, at: THREE.Vector3) { this.spark = performance.now() + 420; const B = this.fx.burst, top = at.clone().add(new V((Math.random() - 0.5) * 16, 42, (Math.random() - 0.5) * 16)); B.arc(top, at.clone(), 0.5, [0.5, 1.5, 2.6], 0.32, 0.13, 3); B.arc(top, at.clone(), 0.2, [2.4, 2.8, 3.2], 0.2, 0.16, 1); B.flash(at.clone(), 6, [0.5, 1.5, 2.6], 0.24); this.sound.thunder(0.3, 0); f.touch(this.seal--, at, 3, BITE[7] * 1.2 * this.vital.might, 6, new V(0, -1, 0)); if (f.dead) this.slain(f); }
  /** Hố đen hút mọi kẻ địch quanh `p` vào giữa; con to thì ghì chậm hơn. */
  suck(p: THREE.Vector3, r: number, k: number, dt: number) { const d = new V(); for (const f of this.all) if (!f.dead) { d.subVectors(p, f.heart); const l = d.length(); if (l > r || l < 1) continue; const s = (f.lair.kind === 'giao' ? 0.25 : isFar(f.lair) ? FAR_PULL[f.lair.kind] : f.lair.gain > 60 ? 0.45 : 1) * k * (1.25 - l / r); f.pos.addScaledVector(d.divideScalar(l), Math.min(l * 0.9, s * dt)); f.vel.multiplyScalar(1 - Math.min(0.9, 2.5 * dt)); } }
  private slain(f: Foe) {
    const i = this.foes.indexOf(f), l = f.lair; if (i < 0) { if (this.lock === f) this.lock = null; if (this.last === f) this.last = null; this.also?.fell(f); return; } if (i < LAIRS.length) { save.slain[i] = Date.now() + l.back * 1000; for (let k = 0; k < LAIRS.length; k++) save.slain[k] ??= 0; store(); } else this.later.set(i, Date.now() + l.back * 1000); if (this.lock === f) this.lock = null; if (this.last === f) this.last = null; this.shots.clear();
    const q = this.pills.find(q => q.t < 0) ?? this.pills[0]; q.t = 0; q.gain = Math.round(l.gain * bold(l.rank!)); q.name = f.name; q.great = isTu(l.kind); q.g.position.copy(f.balls()[0][0]); q.v.set(0, 5, 0); q.g.visible = true; const c = f.pos.clone(), B = this.fx.burst, big = huge(l); for (const r of big ? [6, 12, 20] : [4, 8]) this.fx.ring(c, r, undefined, true); B.flash(c, big ? 24 : 13, GOLD, 0.5); B.rune(c, new V(0, 1, 0), big ? 11 : 6, GOLD, 1.7, 1.2); B.pillar(c.clone().setY(c.y - (big ? 14 : 8)), big ? 80 : 46, big ? 13 : 7, GOLD, 1.5); B.petals(c, big ? 110 : 50, [...TONE[l.kind as keyof typeof TONE]] as [number, number, number], big ? 13 : 9, 0.26);
  }
  step(dt: number, peace: boolean) {
    this.chest.copy(this.player.pos).setY(this.player.pos.y + 1); const now = Date.now(); if (this.was.distanceTo(this.chest) > 6000) for (let i = LAIRS.length; i < this.foes.length; i++) if (this.foes[i]) this.clear(i); /* vừa vòng qua mép thế giới */ this.was.copy(this.chest); if (this.realm !== save.realm) { this.realm = save.realm; for (const f of this.foes) if (f && !f.dead) this.tune(f); } // người chơi đột phá, giấu tu vi hay bộc phát: chúng vẫn thế, chỉ mức chênh là đổi
    if ((this.look -= dt) < 0) { this.look = 0.5; this.scout(now); }
    this.arena.gloom = Math.max(0, this.arena.gloom - dt * 1.2); const pit = this.pit; if (pit?.busy) { if (pit.state !== 'fall' && !this.foes.some(f => f instanceof TuHung && f.folding)) { pit.state = 'fall'; pit.t = 0.12; } pit.step(dt, pit.at.clone().setY(pit.at.y - HOLE.high)); } // đánh nó choáng thì hố đen tan
    this.foes.forEach((f, i) => {
      if (!f) return;
      const d = f.pos.distanceTo(this.chest); if (f.dead) f.ice = 0; else if (f.ice > 0) { f.ice -= dt; f.breakOff(); f.vel.set(0, 0, 0); f.danger = false; return; } if (d < 480 || f.angry || f.dead) { const was = f.angry; if (f.cast && (!f.angry || f.dead || peace)) f.breakOff(); if (f.snapped) { f.snapped = false; this.lull = 2; this.cb.feat(f, null); } if (f.rite) f.chant(dt); else { f.think(dt); this.cue(f, d, dt); } if (!was && f.angry && !f.dead && f instanceof TuHung) this.cb.wake(f.name, f.lore.title, f.lore.say); if (peace && f.angry && !f.dead) f.calm(); }
      if (f.gone) this.clear(i);
    });
    if (this.lock && (this.lock.dead || this.lock.pos.distanceTo(this.chest) > LOCK.hold)) this.lock = null;
    this.lull -= dt; if (!this.still) this.feats.update(dt);
    this.still = Math.max(0, this.still - dt); if (peace) this.shots.clear(); else if (!this.still) this.shots.step(dt, this.chest, (n, from) => this.hit(n, from, 7));
    for (const q of this.pills) if (q.t >= 0) { // yêu đan: nảy lên, lơ lửng một nhịp rồi bay về phía người
      q.t += dt; const d = new V().subVectors(this.chest, q.g.position), l = d.length(); if (q.t < 0.9) q.v.multiplyScalar(1 - 3 * dt); else q.v.lerp(d.divideScalar(l || 1).multiplyScalar(14 + (q.t - 0.9) * 40), Math.min(1, dt * 6)); q.g.position.addScaledVector(q.v, dt);
      if (Math.random() < dt * 40) this.fx.mote(q.g.position, new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5), 0.14, 0.6, [2, 1.1, 0.4]); if (q.t > 0.9 && l < 1.4) { q.t = -1; q.g.visible = false; this.cb.feast(q.gain, q.name, !!q.great); }
    }
  }
  /** Phần nhìn; chạy cả khi đang ở bảng mở đầu. */
  update(dt: number, cam: THREE.Vector3, ahead?: THREE.Vector3) { this.lens.copy(cam); if (ahead) this.eye.copy(ahead); if (this.pit?.busy || this.pit?.group.visible) this.pit.update(dt, cam, this.eye, Math.max(seaAt(this.pit.at.x, this.pit.at.z), this.world.floor(this.pit.at.x, this.pit.at.y, this.pit.at.z, 60))); for (const f of this.foes) if (f) { const d = f.pos.distanceTo(cam); f.show(f.ice > 0 ? dt * 0.02 : dt, d < 420, d); } }
}
