import * as THREE from 'three';
import type { Hole } from '../play/hole';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { PalmKind } from '../player/palm';
import type { Shots } from './shots';
import type { Theme } from '../world/wild/regions';
import type { Brush } from '../ma/brush';
import type { Perils } from '../ma/perils';
import { damp } from '../core/noise';
import { blow, bulk, gapOf, RANK, realmOf, wrath } from '../play/rank';
import { seaAt } from '../world/wild/regions';
import type { Cast, Feats, Rite } from './feats';
import type { Hue } from '../core/burst';

const V = THREE.Vector3, DOWN = new V(0, -1, 0);
/** Những thứ yêu thú cần để đánh nhau. `hit`: đánh vào người chơi, trả về true nếu trúng. */
export interface Arena { world: World; player: Player; fx: Effects; sound: Sound; shots: Shots; chest: THREE.Vector3; /** Cọ vẽ chiêu thức và đồ nghề của phe ác, yêu thú miền xa mượn dùng; chưa dựng xong thì chưa có. */ brush?: Brush; perils?: Perils; /** Nét vẽ chung của muôn thú: vuốt cào, sóng gầm. */ art?: Feats; /** Hố đen của Hỗn Độn. */ abyss?(): Hole; /** Chiêu lớn đang làm trời tối cỡ nào, tự sáng lại. */ gloom: number; hit(dmg: number, from: THREE.Vector3, push: number): boolean }
/** Bốn loài của bốn miền ngoài khơi: hình chỉ tải khi người chơi tới gần. */
export type Far = 'lang' | 'hung' | 'nguu' | 'xa' | Van;
/** Bốn loài ở bốn chỗ xưa nay vắng thú: rùa núi ở Linh Dược Cốc, vượn trắng ở Vạn Kiếm Phong, sư tử vàng ở Cửu Thiên Thiên Cung, Côn ngoài biển khơi. */
export type Van = 'quy' | 'vien' | 'nghe' | 'con';
/** Tứ Đại Hung Thú (`tuhung.ts`): chưa tới cảnh giới của chúng thì chúng còn bị phong ấn, không thấy đâu. */
export type Tu = 'cungky' | 'daongot' | 'thaothiet' | 'hondon';
/** Một chỗ yêu thú ở: loài, toạ độ mặt đất, cảnh giới của nó (cách viết ở `src/play/rank.ts`; không ghi là luôn ngang người chơi: Tâm Ma, người nhà tỉ thí), tu vi cho khi hạ, và mấy giây thì có con khác tới. */
export interface Lair { kind: 'dieu' | 'giao' | 'ma' | 'ho' | 'ly' | Far | Tu; at: [number, number, number]; rank?: number; gain: number; back: number; /** Khoẻ gấp mấy đồng loại; không ghi là 1. */ k?: number; /** Ở miền nào ngoài khơi: phải đợi miền ấy dựng xong mới có đất mà đứng. */ land?: Theme | `d${string}`; /** To gấp mấy đồng loại: con đầu đàn. */ big?: number; /** Cùng số thì cùng một bầy. */ pack?: number; /** Hung thú còn bị phong ấn tới khi người chơi đạt cảnh giới này; không ghi là cảnh giới của chính nó. */ seal?: number; /** Đòn nặng gấp mấy đồng bậc. */ hit?: number }

/** Đòn nặng cỡ nào: chớp to, hình khựng và máy rung theo; hơn hẳn cảnh giới thì cũng theo đây mà đè. */
/** Tuyệt kỹ đã thành hình rồi vẫn còn chừng này giây phá được: chưởng nặng bay tới nơi cũng mất gần một giây. */
export const LATE = 0.3;
export const WEIGHT: Record<PalmKind, number> = { 1: 0.9, 2: 0.9, 3: 1.5, 4: 1.2, 5: 2.2, 6: 0.6, 7: 1.4, 8: 3, 9: 1.7, 10: 3.6, 11: 1.6, 12: 1.3, 13: 1.4, 14: 1.6, 15: 1, 16: 3.6, 17: 1, 18: 1.2, 19: 2.2 };
/** Bí thuật làm yêu thú choáng như pháp thuật nào: chưởng của Pháp Tướng chỉ như kiếm khí, chứ không thì nó đứng khựng mãi. */
const LIKE: Partial<Record<PalmKind, PalmKind>> = { 12: 6, 13: 6, 14: 9, 15: 7, 17: 6, 18: 7 };
/** Phần chung của mọi yêu thú: máu, choáng, tan xác, bay tránh núi. */
export abstract class Foe {
  abstract readonly name: string; abstract readonly group: THREE.Object3D; pos = new V(); vel = new V(); dir = new V(0, 0, 1);
  hp = 1; max = 1; state = 'nghi'; t = 0; wait = 0; /** Đã phát hiện người chơi. */ angry = false; /** Đang lấy đà hoặc đang ra đòn: màn hình báo hướng. */ danger = false; dead = false; gone = false; private marks = new Set<number>();
  /** Người nhà đang tỉ thí với mình: linh thú và đồng môn không xen vào. */ readonly friendly: boolean = false;
  constructor(readonly lair: Lair, readonly home: THREE.Vector3, protected a: Arena) {}
  /** Đòn nặng gấp mấy, theo cảnh giới của nó và chênh với người chơi bao nhiêu. */ fierce = 1; /** Kẻ to: hơn hẳn cảnh giới cũng phải vài chưởng mới hạ. */ grand = false; /** Người chơi mạnh hơn quá xa: thấy mặt là lảng đi, đánh nó thì nó mới chống. */ private cowed = false;
  /** Định khí huyết và sức đòn theo cảnh giới của nó. `hp`: khí huyết gốc của loài; `hit`: loài này đánh nặng nhẹ cỡ nào; `plain`: sát thương tính thẳng theo khí huyết nên không nhân thêm. Người chơi đổi cảnh giới thì gọi lại, chỉ phần chênh lệch đổi theo. */
  match(hp: number, hit = 1, plain = false) { const r = this.lair.rank; if (r === undefined) return; this.scale(hp * bulk(r), hit * (plain ? 1 : RANK.hard[realmOf(r)]) * wrath(r)); this.cowed = gapOf(r) >= RANK.awe; }
  /** Người chơi cách `d` mét thì có xông ra không, tầm nhìn `far` mét. */
  protected sees(d: number, far: number) { return d < far && !(this.cowed && this.hp >= this.max); }
  /** Đặt lại máu và sức đánh; đang đánh dở thì giữ nguyên phần máu đã mất. */
  scale(hp: number, fierce: number) { const part = this.hp / this.max; this.max = hp; this.hp = hp * part; this.fierce = fierce; }
  /** Thế đã lung lay mấy phần; đầy thì vỡ thế, đứng choáng. Âm là loài này không có thế. */ strain = -1; /** Vừa trúng chỗ hiểm hay lúc đang lấy đà. */ soft = false; /** Còn bị đóng băng mấy giây. */ ice = 0;
  protected go(s: string, wait = 0) { this.state = s; this.t = 0; this.wait = wait; }
  /** Tuyệt kỹ đang diễn, đã diễn mấy giây, và còn mấy giây nữa mới ra lại. */ rite: Rite | null = null; riteT = 0; riteCd = 7 + Math.random() * 7; cast: Cast | null = null;
  /** Đang rảnh tay, ra tuyệt kỹ được: loài nào thì thế vờn của loài ấy. */ protected readonly poised: string = ''; get spare() { return this.angry && !this.dead && !this.friendly && this.ice <= 0 && this.state === this.poised; }
  /** Vừa bị phá tuyệt kỹ. */ snapped = false;
  invoke(r: Rite, c: Cast) { this.rite = r; this.riteT = 0; this.cast = c; this.danger = true; }
  /** Bị đánh gãy chiêu, gục hay bỏ cuộc: mọi nét của chiêu tắt theo. */ breakOff() { if (this.cast) this.cast.dead = true; this.cast = null; this.rite = null; }
  /** Một khung của tuyệt kỹ; diễn xong trả về true. */
  chant(dt: number) { const r = this.rite!; this.riteT += dt; this.t += dt; this.danger = this.riteT < r.wind + 0.4; this.stance(dt, r, this.riteT); if (this.riteT < r.len) return false; this.rite = null; this.riteCd = r.rest[0] + Math.random() * (r.rest[1] - r.rest[0]); this.go(this.poised, 1.3); return true; }
  /** Miệng, cỡ thân, hướng thân: để chiêu thức biết bắt đầu từ đâu. */ get maw() { return this.heart; } get girth() { return 4; } get facing() { return Math.atan2(this.dir.x, this.dir.z); }
  /** Vệt vuốt cào qua `p`; `way`: từ trái hay từ phải sang. */ protected rip(p: THREE.Vector3, size: number, c: Hue, way = 1, d: THREE.Vector3 = this.dir) { if (this.a.art) this.a.art.claw(p.clone(), d, size, c, way); else this.a.fx.burst.slash(p.clone(), size, c, 0.28); }
  /** Tiếng gầm đẩy một chùm sóng khí ra trước miệng. */ protected blare(size: number, c: Hue, n = 2) { const f = this.dir.clone(); this.a.art?.howl(() => this.maw, () => f, size, c, n); }
  /** Con thú làm gì trong lúc diễn. */ protected stance(_dt: number, _r: Rite, _t: number) {}
  /** Các hình cầu để xét trúng chưởng: tâm, bán kính, sát thương nhân mấy. */
  abstract balls(): [THREE.Vector3, number, number][];
  /** Chỗ pháp thuật nhắm vào. */
  get heart() { return this.balls()[0][0].clone(); }
  get rank() { return this.lair.rank; } get away() { return this.dead; }
  /** Chỗ treo bảng tên: ngay trên đầu. */
  get top() { const [p, r] = this.balls()[0]; return p.clone().setY(p.y + r + 0.55); }
  abstract think(dt: number): void; abstract show(dt: number, near: boolean, far?: number): void; abstract calm(): void;
  protected abstract flinch(kind: PalmKind, dir: THREE.Vector3, weak: boolean): void; protected abstract fall(): void;
  /** Luồng chưởng số `id` lướt qua `p`, bán kính `r`. Mỗi luồng chỉ trúng một lần. */
  touch(id: number, p: THREE.Vector3, r: number, dmg: number, kind: PalmKind, dir: THREE.Vector3): THREE.Vector3 | null {
    if (this.dead || this.marks.has(id)) return null; let b: [THREE.Vector3, number, number] | null = null;
    for (const q of this.balls()) if (q[0].distanceTo(p) < q[1] + r && (!b || q[2] > b[2])) b = q; if (!b) return null;
    this.marks.add(id); const k = kind > 5 ? 1 : b[2]; /* pháp thuật tự tìm tới đầu nên không được nhân chỗ hiểm */ this.soft = k > 1 || this.danger; if (this.marks.size > 40) this.marks.clear(); this.hp -= this.lair.rank === undefined ? dmg * k : blow(dmg * k, this.lair.rank, this.max, WEIGHT[kind], this.grand); this.angry = true; const at = b[0].clone().lerp(p, Math.min(0.9, b[1] / Math.max(0.01, b[0].distanceTo(p))));
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.danger = false; this.go('chet'); this.breakOff(); this.fall(); } else if (this.ice <= 0) { const K = LIKE[kind] ?? kind, r = this.rite; if (!r) this.flinch(K, dir, b[2] > 1); else { const s = this.state, t = this.t, w = this.wait, v = this.vel.clone(); this.flinch(K, dir, b[2] > 1); if (this.riteT < r.wind + LATE && (WEIGHT[kind] >= 1.5 || (k > 1 && kind < 6))) { this.snapped = true; this.breakOff(); this.riteCd = 9; if (this.state !== 'choang') this.go('choang', 1.8); } else { this.state = s; this.t = t; this.wait = w; this.vel.copy(v); } } } return at;
  }
  /** Bẻ dần vận tốc về phía muốn bay, tránh đất và vách. */
  protected steer(want: THREE.Vector3, turn: number, dt: number, low = 3.5) {
    const w = this.a.world, h = w.raycast(new V(this.pos.x, this.pos.y + 2, this.pos.z), DOWN, 40), floor = Math.max(seaAt(this.pos.x, this.pos.z, this.pos.y) + 1, h ? h.point.y : -99); if (this.pos.y < floor + low) want.y = Math.max(want.y, (floor + low - this.pos.y) * 4);
    const sp = this.vel.length(); if (sp > 1) { const f = w.raycast(this.pos, this.vel.clone().divideScalar(sp), 5 + sp * 0.7); if (f) { const n = f.normal.clone(); if (n.dot(this.vel) > 0) n.negate(); const k = 1 - f.distance / (5 + sp * 0.7); want.addScaledVector(n, sp * 1.8 * k); want.y += sp * 1.2 * k; } }
    this.vel.lerp(want, damp(turn, dt)); this.pos.addScaledVector(this.vel, dt); if (this.pos.y < floor + low * 0.4) this.pos.y = floor + low * 0.4;
  }
}
