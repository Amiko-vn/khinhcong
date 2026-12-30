import * as THREE from 'three';
import type { World } from '../world/world';
import type { Body } from './body';
import type { Player } from './controller';
import { Character } from './character';
import { Echo } from './echo';
import { ANKLE, type Foot } from './motion';
import { PALMS, type PalmKind } from './palm';

const V = THREE.Vector3, SEA = 0.4;
/** Thân thứ hai dùng chung lưới, chỉ chép riêng phần trọng số xương vì `Character` sửa thẳng vào đó. Phải chép trước khi dựng `Character` đầu tiên. */
export const twin = (b: Body): Body => ({ ...b, parts: new Map([...b.parts].map(([n, m]) => { const g = new THREE.BufferGeometry(); g.setIndex(m.geometry.index); for (const [k, a] of Object.entries(m.geometry.attributes)) g.setAttribute(k, k === 'skinIndex' || k === 'skinWeight' ? a.clone() : a); const s = new THREE.SkinnedMesh(g, m.material); s.name = n; s.skeleton = m.skeleton; return [n, s]; })) });
/** Thế tấn lúc đứng yên: hai bàn chân ở đâu, hạ hông bao nhiêu. */
const STANCE: { L: Partial<Foot>; R: Partial<Foot>; sink: number } = { L: { x: 0.27, z: 0.07, turn: 0.5, pitch: 0, plant: 1, y: ANKLE }, R: { x: -0.27, z: -0.05, turn: 0.6, pitch: 0, plant: 1, y: ANKLE }, sink: 0.07 };

/** Người thật cử động được, phóng to: một `Character` nữa, đi đứng, vào tấn, vung chưởng, áo tóc bay y như người chơi, nhưng do game điều khiển thay cho bàn phím.
 * Tính ở cỡ người thường (toạ độ thế giới chia cho `k`) rồi phóng lên khi vẽ, nên sức nặng, bước chân, vải đều đúng như người. */
export class Puppet {
  group: THREE.Group; private hero: Character; private echo: Echo; private k = 8; private at = new V(); private was = new V(); private born = true; private kind: PalmKind | 0 = 0; private t = 0; private yaw0 = 0; /** Đứng yên được bao lâu. */ private calm = 0; /** Còn mấy bước cho áo tóc rủ xuống. */ private settle = 0;
  private world = { raycast: () => null, floor: (x: number, top: number, z: number, far: number, n?: THREE.Vector3) => { const k = this.k, y = this.real.floor(x * k, top * k, z * k, far * k, n); if (y < SEA && top * k >= SEA && (top - far) * k <= SEA) { n?.set(0, 1, 0); return SEA / k; } return y / k; } };
  private p = { world: this.world, pos: new V(), vel: new V(), yaw: 0, mode: 'ground', palm: 0, palmT: 0, palmDir: new V(0, 0, 1), speed: 0, yawRate: 0, steer: 0, helm: 0, sprint: 0, eta: 9, lift: 0, landT: 9, airT: 1, jumps: 1, glidePitch: 0, urge: 0, dash: 0, dashDir: new V(0, 0, 1), pick: 0, aloft: true, sitting: false, going: false, onWater: false, arc: null, wallN: new V(0, 0, 1), wallDir: new V(0, 1, 0), wallSide: 0, groundN: new V(0, 1, 0) };
  constructor(private real: World, body: Body, main: Character, mat: (src?: THREE.Mesh) => THREE.ShaderMaterial, order: number) {
    this.hero = new Character(new THREE.Group() as unknown as THREE.Scene, body); this.hero.thrift = true; this.hero.robe = { has: (k: 'cape' | 'sash') => k === 'cape' && main.robe.has(k), cut: () => 0, update() {} } as unknown as Character['robe']; // mặc theo người chơi, khỏi nạp ảnh áo lần nữa
    this.echo = new Echo(this.hero, mat, true, order); this.group = this.echo.group; this.group.visible = false;
  }
  /** Hiện ra ở chỗ mới. `k`: to gấp mấy người thật. */
  place(at: THREE.Vector3, yaw: number, k: number) { this.k = k; this.at.copy(at); this.was.copy(at); this.yaw0 = yaw; this.kind = 0; this.calm = 9; this.born = true; }
  /** Mặc áo, cho vải rủ sẵn lúc nạp game. */
  dress() { this.place(new V(0, 60, 0), 0, 8); this.p.pos.copy(this.at).divideScalar(8); this.p.vel.set(0, 0, 0); this.hero.snap(); for (let i = 0; i < 14; i++) this.hero.update(1 / 30, this.p as unknown as Player); }
  /** Ra chiêu `kind`, bàn tay đẩy hết tầm sau `lead` giây (giờ của người khổng lồ). */
  cast(kind: PalmKind, lead: number) { this.kind = kind; this.t = Math.max(0, PALMS[kind].hit - lead); }
  get busy() { return this.kind !== 0; }
  /** Bàn tay bên `side` (1 trái, -1 phải) đang ở đâu trong thế giới. */
  hand(side: number, out: THREE.Vector3) { return (side > 0 ? this.hero.handL : this.hero.handR).getWorldPosition(out).multiplyScalar(this.k); }
  /** Khớp ngực: chỗ và hướng trong thế giới, để thứ đeo sau lưng đi theo. */
  back(p: THREE.Vector3, q: THREE.Quaternion) { this.hero.torso.matrixWorld.decompose(p, q, S0); p.multiplyScalar(this.k); }
  /** `pos`: chỗ bàn chân đứng; `soar`: đang lơ lửng; `aim`: hướng đánh; `rate`: người càng to cử động càng chậm. */
  update(dt: number, pos: THREE.Vector3, yaw: number, soar: boolean, aim: THREE.Vector3, rate: number) {
    const p = this.p, k = this.k, d = dt * rate; if (d <= 0) return; if (this.was.distanceTo(pos) > k * 2) this.born = true; if (this.born) this.was.copy(pos);
    p.vel.subVectors(pos, this.was).divideScalar(k * d); this.was.copy(pos); p.pos.copy(pos).divideScalar(k); const land = p.mode === 'ground'; p.mode = soar ? 'fly' : 'ground'; if (!soar) { p.vel.y = 0; if (!land && !this.born) this.hero.onEvent('land'); }
    p.speed = p.vel.length(); p.glidePitch = soar && p.speed > 0.5 ? Math.asin(Math.max(-1, Math.min(1, p.vel.y / p.speed))) * Math.min(1, p.speed / 6) : 0; p.yaw = yaw; const w = Math.atan2(Math.sin(yaw - this.yaw0), Math.cos(yaw - this.yaw0)); p.yawRate = this.born ? 0 : w / d; this.yaw0 = yaw; p.palmDir.copy(aim);
    if (this.kind) { this.t += d; if (this.t > PALMS[this.kind].dur) this.kind = 0; } p.palm = this.kind; p.palmT = this.t; this.calm = this.kind || p.speed > 0.35 ? 0 : this.calm + d; this.hero.brawn = !soar && this.calm > 0.35 ? STANCE : null;
    const step = (t: number) => this.hero.update(t, p as unknown as Player); if (this.born) { this.born = false; this.hero.snap(true); p.vel.set(0, 0, 0); this.settle = 12; } if (this.settle > 0) { this.settle--; step(1 / 30); } // áo tóc rủ dần trong lúc hình còn mờ, chia ra nhiều khung cho khỏi khựng
    step(Math.min(d, 1 / 30)); this.hero.group.updateMatrixWorld(true); this.echo.take(); this.group.matrix.makeScale(k, k, k); this.group.matrixWorldNeedsUpdate = true;
  }
}
const S0 = new V();
