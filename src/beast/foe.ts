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

const V = THREE.Vector3, DOWN = new V(0, -1, 0);
/** Những thứ yêu thú cần để đánh nhau. `hit`: đánh vào người chơi, trả về true nếu trúng. */
export interface Arena { world: World; player: Player; fx: Effects; sound: Sound; shots: Shots; chest: THREE.Vector3; /** Cọ vẽ chiêu thức và đồ nghề của phe ác, yêu thú miền xa mượn dùng; chưa dựng xong thì chưa có. */ brush?: Brush; perils?: Perils; /** Hố đen của Hỗn Độn. */ abyss?(): Hole; /** Chiêu lớn đang làm trời tối cỡ nào, tự sáng lại. */ gloom: number; hit(dmg: number, from: THREE.Vector3, push: number): boolean }
/** Một chỗ yêu thú ở: tên, loài, toạ độ mặt đất, cảnh giới tối thiểu nên có, tu vi cho khi hạ, và mấy giây thì có con khác tới. */
/** Bốn loài của bốn miền ngoài khơi: hình chỉ tải khi người chơi tới gần. */
export type Far = 'lang' | 'hung' | 'nguu' | 'xa';
/** Tứ Đại Hung Thú (`tuhung.ts`): chưa tới cảnh giới của chúng thì chúng còn bị phong ấn, không thấy đâu. */
export type Tu = 'cungky' | 'daongot' | 'thaothiet' | 'hondon';
export interface Lair { kind: 'dieu' | 'giao' | 'ma' | 'ho' | 'ly' | Far | Tu; at: [number, number, number]; realm: number; gain: number; back: number; /** Khoẻ gấp mấy đồng loại; không ghi là 1. */ k?: number; /** Ở miền nào ngoài khơi: phải đợi miền ấy dựng xong mới có đất mà đứng. */ land?: Theme; /** To gấp mấy đồng loại: con đầu đàn. */ big?: number; /** Cùng số thì cùng một bầy. */ pack?: number }

/** Bí thuật làm yêu thú choáng như pháp thuật nào: chưởng của Pháp Tướng chỉ như kiếm khí, chứ không thì nó đứng khựng mãi. */
const LIKE: Partial<Record<PalmKind, PalmKind>> = { 12: 6, 13: 6, 14: 9, 15: 7, 17: 6, 18: 7 };
/** Phần chung của mọi yêu thú: máu, choáng, tan xác, bay tránh núi. */
export abstract class Foe {
  abstract readonly name: string; abstract readonly group: THREE.Object3D; pos = new V(); vel = new V(); dir = new V(0, 0, 1);
  hp = 1; max = 1; state = 'nghi'; t = 0; wait = 0; /** Đã phát hiện người chơi. */ angry = false; /** Đang lấy đà hoặc đang ra đòn: màn hình báo hướng. */ danger = false; dead = false; gone = false; private marks = new Set<number>();
  /** Người nhà đang tỉ thí với mình: linh thú và đồng môn không xen vào. */ readonly friendly: boolean = false;
  constructor(readonly lair: Lair, readonly home: THREE.Vector3, protected a: Arena) {}
  /** Đòn nặng gấp mấy, theo cảnh giới người chơi. */ fierce = 1;
  /** Đặt lại máu và sức đánh; đang đánh dở thì giữ nguyên phần máu đã mất. */
  scale(hp: number, fierce: number) { const part = this.hp / this.max; this.max = hp; this.hp = hp * part; this.fierce = fierce; }
  /** Thế đã lung lay mấy phần; đầy thì vỡ thế, đứng choáng. Âm là loài này không có thế. */ strain = -1; /** Vừa trúng chỗ hiểm hay lúc đang lấy đà. */ soft = false; /** Còn bị đóng băng mấy giây. */ ice = 0;
  protected go(s: string, wait = 0) { this.state = s; this.t = 0; this.wait = wait; }
  /** Các hình cầu để xét trúng chưởng: tâm, bán kính, sát thương nhân mấy. */
  abstract balls(): [THREE.Vector3, number, number][];
  /** Chỗ pháp thuật nhắm vào. */
  get heart() { return this.balls()[0][0].clone(); }
  abstract think(dt: number): void; abstract show(dt: number, near: boolean, far?: number): void; abstract calm(): void;
  protected abstract flinch(kind: PalmKind, dir: THREE.Vector3, weak: boolean): void; protected abstract fall(): void;
  /** Luồng chưởng số `id` lướt qua `p`, bán kính `r`. Mỗi luồng chỉ trúng một lần. */
  touch(id: number, p: THREE.Vector3, r: number, dmg: number, kind: PalmKind, dir: THREE.Vector3): THREE.Vector3 | null {
    if (this.dead || this.marks.has(id)) return null; let b: [THREE.Vector3, number, number] | null = null;
    for (const q of this.balls()) if (q[0].distanceTo(p) < q[1] + r && (!b || q[2] > b[2])) b = q; if (!b) return null;
    this.marks.add(id); const k = kind > 5 ? 1 : b[2]; /* pháp thuật tự tìm tới đầu nên không được nhân chỗ hiểm */ this.soft = k > 1 || this.danger; if (this.marks.size > 40) this.marks.clear(); this.hp -= dmg * k; this.angry = true; const at = b[0].clone().lerp(p, Math.min(0.9, b[1] / Math.max(0.01, b[0].distanceTo(p))));
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.danger = false; this.go('chet'); this.fall(); } else if (this.ice <= 0) this.flinch(LIKE[kind] ?? kind, dir, b[2] > 1); return at;
  }
  /** Bẻ dần vận tốc về phía muốn bay, tránh đất và vách. */
  protected steer(want: THREE.Vector3, turn: number, dt: number, low = 3.5) {
    const w = this.a.world, h = w.raycast(new V(this.pos.x, this.pos.y + 2, this.pos.z), DOWN, 40), floor = Math.max(1, h ? h.point.y : -99); if (this.pos.y < floor + low) want.y = Math.max(want.y, (floor + low - this.pos.y) * 4);
    const sp = this.vel.length(); if (sp > 1) { const f = w.raycast(this.pos, this.vel.clone().divideScalar(sp), 5 + sp * 0.7); if (f) { const n = f.normal.clone(); if (n.dot(this.vel) > 0) n.negate(); const k = 1 - f.distance / (5 + sp * 0.7); want.addScaledVector(n, sp * 1.8 * k); want.y += sp * 1.2 * k; } }
    this.vel.lerp(want, damp(turn, dt)); this.pos.addScaledVector(this.vel, dt); if (this.pos.y < floor + low * 0.4) this.pos.y = floor + low * 0.4;
  }
}
