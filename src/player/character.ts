import * as THREE from 'three';
import { makeLooks } from './looks';
import { dress, type Body } from './body';
import type { Mane } from './hair';
import { HeroShadow } from './herolight';
import type { Player } from './controller';
import { clamp, damp, mix, sstep } from '../core/noise';
import { Limbs } from './limb';
import { ANKLE, Gait, Heft, legIK, Whirl, type Foot } from './motion';
import { Footing, Patch, slant, SOLE } from './footing';
import { LUNGE, lungeAt, PalmPose } from './palm';
import { KEYS, WAIST, WIND, posture, type Mood, type Pose } from './pose';
import { Gown, type Cap, type Rig } from './gown';
import { makeMane } from './mane';
import { LIFT } from './hair';
import { Wardrobe } from './regalia';
import { Cloak, Sash } from './cloak';

const V = THREE.Vector3, UP = new V(0, 1, 0), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), E1 = new THREE.Euler(), A1 = new V(), A2 = new V();
const v = (x: number, y: number, z: number) => new V(x, y, z), lim = (x: number, a: number) => clamp(x, -a, a);
const [KL, KR] = ['L', 'R'].map(k => [`a${k}x`, `a${k}y`, `a${k}z`, `e${k}`, `v${k}`, `w${k}`, `w${k}z`]);
/** Chia phần da bám `spine` cho hai khớp, càng lên cao càng theo `chest`: lưng cong đều thay vì gập ở đai. */
function arch(meshes: THREE.SkinnedMesh[], spine: THREE.Object3D, chest: THREE.Object3D) {
  const sk = meshes[0].skeleton, a = sk.bones.indexOf(spine as THREE.Bone), b = sk.bones.push(chest as THREE.Bone) - 1, done = new Set<unknown>(); sk.boneInverses = [...sk.boneInverses, sk.boneInverses[a].clone()]; sk.init();
  for (const { geometry: { attributes: { position: P, skinIndex: I, skinWeight: W } } } of meshes) {
    if (done.has(W)) continue; done.add(W);
    for (let i = 0; i < P.count; i++) for (let k = 0; k < 4; k++) {
      const w = W.getComponent(i, k); if (I.getComponent(i, k) !== a || w < 0.004) continue;
      const up = sstep(1.17, 1.37, P.getY(i)); if (up > 0.996) { I.setComponent(i, k, b); break; } if (up < 0.004) break;
      let m = k ? 0 : 1; for (let j = 0; j < 4; j++) if (j !== k && W.getComponent(i, j) < W.getComponent(i, m)) m = j; // ô nhẹ nhất nhường chỗ cho khớp mới
      const lost = W.getComponent(i, m); I.setComponent(i, m, b); W.setComponent(i, m, (w + lost) * up); W.setComponent(i, k, (w + lost) * (1 - up)); break;
    }
  }
}
/** Hiệp khách áo trắng: thân là khối 3D (`body.ts`) khoác lên bộ xương dựng bằng code, tư thế pha trộn theo trạng thái, váy và tóc dài mô phỏng vải. */
/** Cổ chân `a` phải thấp hơn khớp háng `h` ít nhất chừng này thì chân mới gập nổi mà không lật. */
const tight = (a: THREE.Vector3, h: THREE.Vector3) => Math.max(0.12, Math.sqrt(Math.max(0, 0.0625 - (a.x - h.x) ** 2 - (a.z - h.z) ** 2)));

export class Character {
  root = new THREE.Group();
  
  handL = new THREE.Object3D(); handR = new THREE.Object3D();
  private tilt = new THREE.Group(); private hips = new THREE.Group(); private spine = new THREE.Group(); private head = new THREE.Group();
  private aL = new THREE.Group(); private aR = new THREE.Group(); private eL = new THREE.Group(); private eR = new THREE.Group();
  private tL = new THREE.Group(); private tR = new THREE.Group(); private kL = new THREE.Group(); private kR = new THREE.Group();
  fL = new THREE.Group(); fR = new THREE.Group();
  /** Khớp giữa lưng: `chest` mang ngực, vai, đầu và giữ nguyên toạ độ của `spine`, nên thân uốn thành đường cong chứ không gập một chỗ ở thắt lưng. */
  private bend = new THREE.Group(); private chest = new THREE.Group();
  private cur: Pose = {}; private curV: Pose = {}; private goal: Pose = {}; private drag = [0, 0, 0, 0]; private sole = new V(0, 1, 0); private mood: Mood = { t: 0, lead: 1, side: 1, impact: 0, air: 0, still: 9, brake: 0, spin: 0, flip: 0, roll: 0, bank: 0, wave: 0, dive: 0, sit: 0, load: new V() }; private swap = 5; private lazy = 0; private veer = 0; private bankV = 0; private path = 0; private loft = 0; private flip = new Whirl(); private spin = new Whirl(); private roll = new Whirl();
  private gait = new Gait(); /** Hướng đang đi so với hướng mặt; hông xoay theo hướng đi lúc vừa đi vừa ra chưởng; đang xoay vòng trên đất. */ private way = 0; private skew = 0; private climb = 0; /** Tường giữ người lại, không cho trôi thêm theo đà. */ private held = new V(); private heldV = new V(); private twirl = false; private armK = 0; private palm = new PalmPose(); private vel0 = new V(); private acc = new V(); private wallK = 0; /** Đã đứng vững trên kiếm được mấy phần, và mũi kiếm đang chúc xuống cỡ nào. */ private rideK = 0; private nose = 0; private yaw0 = 0; private veerBy = new Heft(); private wallQ = new THREE.Quaternion(); private wallG = new THREE.Quaternion(); private yr0 = 0; private pos0 = new V(); private fallV = 0; private eta0 = 9; private time = 0;
  /** Bật nhảy, lướt, đạp cây: thân tăng tốc dần như có chân đẩy (`lag` theo x, y, z). Chạm đất: hông còn chìm tiếp rồi mới dừng (`dip`). `vis`: vận tốc của hình vẽ. */
  private lag = [new Heft(), new Heft(), new Heft()]; private push = false; private dip = new Heft(); private dipK = 17; private vis = new V(); private stood = false; private lift0 = 0; /** Vận tốc đang đổi nhiều cỡ nào mỗi khung lúc bay, nguội dần. */ private sway = 0; private hit = 0; private arc0: object | null = null;
  /** Bàn chân dò mặt đất nhìn thấy (gờ mái, bậc thềm, ngói ống); `patch` là cùng mặt đất ấy cho vạt áo. */
  private foot = new Footing(); private bed = 0; private rest = 0; private crouch = 0; private prop = [0, 0]; private hoist = [0, 0]; private patch = new Patch(); private wide = [new V(), new V()]; private wideV = [new V(), new V()]; private fold = [new V(), new V()]; private foldV = [new V(), new V()]; private tuck = [new V(), new V()]; private tuckV = [new V(), new V()]; private skirt = [new V(), new V()]; private skirtV = [new V(), new V()]; private reach = [0, 1].map(() => [new V(), new V(), new V()]);
  /** Chỗ người đang đứng, đo tới đúng mặt nhìn thấy. */
  stand = new V();
  /** Mọi thứ thuộc nhân vật, gom một nhóm để dựng bóng riêng. */
  group = new THREE.Group(); private shadow = new HeroShadow(this.group);
  private air = new V(); private skins: THREE.SkinnedMesh[]; private lids: { value: number }; private blink = 2; private jumpPose = true;
  private mane: Mane; private gown: Gown; private limbs: Limbs; /** Trang phục theo cảnh giới. */ robe: Wardrobe; private cloak: Cloak; private sash: Sash;
  /** Khối va chạm của cơ thể; mỗi mảnh vải chỉ xét những khối nó chạm tới. */
  /** Tính áo và tóc so le mỗi khung một phần, cho người khổng lồ đi kèm. */ thrift = false; private beat = false; private dtRobe = 0; private dtHair = 0;
  private bodies: { cap: Cap; a: THREE.Object3D; pa: THREE.Vector3; b: THREE.Object3D; pb: THREE.Vector3; a0: THREE.Vector3; b0: THREE.Vector3; a1: THREE.Vector3; b1: THREE.Vector3 }[] = [];

  constructor(scene: THREE.Scene, body: Body) {
    const L = makeLooks();
    const cap = (a: THREE.Object3D, pa: THREE.Vector3, ra: number, pb: THREE.Vector3, rb: number, b = a) => { const c: Cap = { a: new V(), b: new V(), ra, rb }; this.bodies.push({ cap: c, a, pa, b, pb, a0: new V(), b0: new V(), a1: new V(), b1: new V() }); return c; };

    scene.add(this.group); this.group.add(this.root); this.root.add(this.tilt);
    this.tilt.add(this.hips); this.hips.add(this.spine); this.spine.position.y = 0.06;
    this.spine.add(this.bend); this.bend.position.y = 0.26; this.bend.add(this.chest); this.chest.position.y = -0.26; this.chest.add(this.head); this.head.position.set(0, 0.522, 0.014);
    for (const o of [this.hips, this.spine, this.bend, this.head, this.handL, this.handR]) o.rotation.order = 'YXZ'; this.tilt.rotation.order = 'YZX'; this.tL.rotation.order = this.tR.rotation.order = 'XZY';

    // --- chân ---
    for (const [s, t, k, f] of [[1, this.tL, this.kL, this.fL], [-1, this.tR, this.kR, this.fR]] as [number, THREE.Group, THREE.Group, THREE.Group][]) {
      this.hips.add(t); t.position.set(s * 0.082, -0.02, 0); t.add(k); k.position.y = -0.44; k.add(f); f.position.y = -0.42;
    }
    const trunk = [1, -1].map(q => cap(this.spine, v(q * 0.045, -0.1, 0), 0.096, v(q * 0.078, 0.35, -0.002), 0.112, this.chest)); trunk.push(cap(this.chest, v(-0.130, 0.374, 0), 0.070, v(0.130, 0.374, 0), 0.070), cap(this.chest, v(0, 0.42, -0.002), 0.088, v(0, 0.56, 0.004), 0.060));
    const skull = [cap(this.head, v(0, 0.128, -0.008), 0.101, v(0, 0.085, -0.004), 0.092), cap(this.head, v(0, 0.10, 0.026), 0.077, v(0, 0.035, 0.036), 0.060)];
    // --- tay ---
    const arms: Cap[] = [];
    for (const [s, a, e, h] of [[1, this.aL, this.eL, this.handL], [-1, this.aR, this.eR, this.handR]] as [number, THREE.Group, THREE.Group, THREE.Object3D][]) {
      this.chest.add(a); a.position.set(s * 0.170, 0.368, -0.004); a.add(e); e.position.y = -0.27; e.add(h); h.position.y = -0.27; a.rotation.order = 'ZXY';
      // ống tay bồng ở khuỷu rồi túm vào hộ uyển
      arms.push(cap(a, v(0, -0.05, 0), 0.062, v(0, -0.25, 0), 0.078), cap(e, v(0, 0, 0), 0.074, v(0, -0.23, 0), 0.050), cap(h, v(0, 0.02, 0), 0.046, v(-s * 0.012, -0.12, 0.004), 0.040));
    }
    const { hips, spine, head, aL, eL, handL, aR, eR, handR, tL, kL, fL, tR, kR, fR } = this;
    const { meshes, shut } = dress(body, { hips, spine, head, aL, eL, handL, aR, eR, handR, tL, kL, fL, tR, kR, fR }); this.lids = shut; this.skins = meshes; for (const m of meshes) this.root.add(m); arch(meshes, spine, this.chest); this.limbs = new Limbs(meshes, this.chest, [[aL, eL, handL], [aR, eR, handR]]);

    const rig: Rig = { hips, spine, head, legs: [[tL, kL, fL], [tR, kR, fR]], trunk, skull, arms };
    this.gown = new Gown(rig, L); this.group.add(this.gown.group);
    this.mane = makeMane({ ...rig, spine: this.chest }, L, meshes.find(m => m.name === 'Face')?.geometry); this.group.add(this.mane.mesh);
    this.robe = new Wardrobe([L.hair, L.hairLong, L.fuzz, L.comb].map(m => ({ m, base: m.color.clone() }))); this.cloak = new Cloak({ chest: this.chest, hips, legs: rig.legs, arms, gown: this.gown }); this.sash = new Sash(this.chest); this.group.add(this.cloak.mesh, this.sash.mesh);

    for (const k of KEYS) this.cur[k] = this.curV[k] = this.goal[k] = 0;
  }

  /** Vào thẳng tư thế đúng và thả lại vải, dùng khi dịch chuyển tức thời. */
  /** `keep`: giữ tà áo đang rủ (vải nằm trong hệ hông nên dời đi đâu, quay hướng nào cũng đúng), khỏi rủ lại từ đầu mất mấy chục mili giây. */
  snap(keep = false) { this.jumpPose = true; this.wallK = this.mood.brake = 0; for (const q of [...this.lag, this.dip]) q.reset(); for (const q of [this.flip, this.spin, this.roll]) q.left = 0; this.foot.reset(); for (const w of [...this.wide, ...this.wideV, ...this.fold, ...this.foldV, ...this.tuck, ...this.tuckV, ...this.skirt, ...this.skirtV, ...this.reach.flat()]) w.set(0, 0, 0); if (keep) this.gown.hold(); else this.gown.reset(); this.mane.reset(); this.cloak.reset(); this.sash.reset(); }

  /** Dựng bóng riêng trước khi vẽ cảnh. */
  prepare(r: THREE.WebGLRenderer, view: THREE.Camera) { { const b = A1.set(0, 0, -1).transformDirection(this.chest.matrixWorld), e = A2.copy(view.position).sub(this.root.position).normalize(); LIFT.value = this.cloak.mesh.visible ? 0.055 * sstep(-0.1, 0.35, b.dot(e)) : 0; } this.shadow.render(r, new V().copy(this.root.position).setY(this.root.position.y + 0.9), view); }

  onEvent(e: string) {
    const g = this.mood, h = Math.hypot(this.vel0.x, this.vel0.z), T = Math.PI * 2;
    if (e === 'jump' && h > 1) g.lead = this.gait.L.plant >= this.gait.R.plant ? 1 : -1; // chân đang đạp thành chân duỗi sau, chân kia nhấc gối dẫn lên
    else if (e === 'jump' || e === 'air1' || e === 'air2' || e === 'air3' || e === 'leap' || e === 'tree') g.lead = -g.lead; // mỗi lần đạp mây là một lần đổi chân
    if (e === 'jump' || e === 'air1' || e === 'air2' || e === 'air3' || e === 'leap' || e === 'dash' || e === 'tree' || e === 'vault') this.push = true;
    if (e === 'air1') this.spin.go(T, 0.74); if (e === 'leap') this.spin.go(T, 1.05); if (e === 'air3') this.spin.go(T * 2, 1.05); if (e === 'palm4') { this.spin.go(T, 0.62); this.twirl = this.stood; }
    if (e === 'air2' || e === 'tree') this.flip.go(T, 0.76, 0.12);
    if (e === 'mount') this.push = true; if (e === 'dash' || e === 'kick' || e === 'glide' || e === 'mount' || e === 'soar') { this.flip.stop(); this.spin.stop(); } if (e === 'kick' || e === 'lunge' || e.startsWith('hit')) this.push = true;
    if (e === 'land' || e === 'hardland') { this.flip.stop(); this.spin.stop(); g.impact = clamp((this.fallV - 5) / 26, 0.08, 1); this.gait.land(g.lead > 0 ? 0.52 : 0.02); if (e === 'hardland' && h > 7) this.roll.go(T, 0.64, 0.25); const v = Math.min(this.fallV, 30); this.hit = v; } // rơi mạnh mà đang có đà thì lộn vai cho tan lực
    if (e === 'drown') this.snap();
  }

  /** Các lưới tạo nên hình người, cho pháp tướng và bóng ảnh vẽ lại. */
  get likeness() { return { skins: this.skins, cloth: [...this.gown.group.children, this.cloak.mesh, this.sash.mesh] as THREE.Mesh[], mane: this.mane }; }
  /** Khớp đầu và khớp ngực: chỗ gắn hào quang. */
  get skull() { return this.head; } get torso() { return this.chest; }
  /** Bên tay đang dẫn: 1 phải, -1 trái, ở giữa khi đang đổi. */
  get side() { return this.mood.side; }
  /** Chỗ hai bàn chân đứng và hướng của cả người: phi kiếm nằm đúng ở đây. */
  get base() { return this.root; }
  /** Gốc cổ, và đỉnh búi tóc, tính từ chỗ đứng. */
  get crown() { const y = this.head.getWorldPosition(new V()).y - this.root.position.y; return { y, top: y + 0.36 }; }
  /** Điểm giữa hai lòng bàn tay (toạ độ thế giới). */
  get palmAt() { return this.palm.mid; }

  /** Nhịp riêng của người: bên nào đang dẫn, xoay hay lộn tới đâu. Lượn thẳng thì thong thả đổi bên như trượt băng trên mây; vào cua thì tay phía trong vòng lên dẫn. */
  private stir(dt: number, p: Player) {
    const g = this.mood, fly = p.mode === 'glide' && !p.palm, land = p.mode === 'ground', y = p.yawRate, into = y > 0.55 ? -1 : y < -0.55 ? 1 : 0; g.t = this.time; for (const q of [this.flip, this.spin, this.roll]) q.step(dt);
    g.sit = clamp(g.sit + (p.sitting ? 1.1 : land ? -1.9 : -4) * dt, 0, 1);
    g.dive = clamp(g.dive + (p.mode === 'dive' ? 5 : -2.4) * dt, 0, 1); g.flip = this.flip.u; g.spin = this.spin.u; g.roll = this.roll.u; g.air = fly ? g.air + dt : 0; g.still = land && !p.palm && Math.hypot(p.vel.x, p.vel.z) < 2.4 ? g.still + dt : 0; g.brake = mix(g.brake, land ? sstep(10, 30, -this.acc.z) : 0, damp(12, dt));
    this.veer = fly && into && into !== g.lead ? this.veer + dt : 0; if (!fly) { this.swap = 4.5 + Math.random() * 2; this.lazy = 0; }
    else if (this.veer > 0.12) { this.veer = 0; this.swap = g.air + 5; g.lead = into; this.lazy = 1.1; }
    else if (g.air > this.swap && Math.abs(y) < 0.35) { this.swap = g.air + 5.5 + Math.random() * 3; g.lead = -g.lead; this.lazy = 2.4; }
    g.side = this.lazy ? clamp(g.side + g.lead * dt * 2 / this.lazy, -1, 1) : g.lead;
    // nghiêng vào cua như chim: vòng càng gắt, bay càng nhanh thì càng nghiêng
    const want = p.mode === 'glide' || p.mode === 'dive' ? -clamp(Math.atan(p.speed * mix(y, p.helm, 0.7) * 0.056), -0.95, 0.95) : p.mode === 'sword' ? -clamp(Math.atan((p.speed + 2) * mix(y, p.helm, 0.7) * 0.036), -0.72, 0.72) : p.mode === 'fly' ? -clamp(Math.atan(p.speed * y * 0.050), -0.85, 0.85) : 0; this.bankV = (this.bankV + (want - g.bank) * 56 * dt) / (1 + 14 * dt); g.bank += this.bankV * dt; // nghiêng trước rồi đường bay mới cong theo
    g.wave += dt * (1.9 + (p.mode === 'air' ? clamp(-p.vel.y, 0, 34) * 0.07 : 0)) * (1 + 0.18 * Math.sin(this.time * 0.37)); // rơi càng nhanh gió giật càng dày
    const c = Math.cos(g.bank), s = Math.sin(g.bank), a = this.acc; g.load.set(a.x * c + a.y * s, a.y * c - a.x * s, a.z);
  }
  /** Hình vẽ còn trôi theo đà so với khối vật lý bao xa. Phía ấy có tường hay cột thì trôi chậm dần rồi dừng khi ngực áp tới mặt đá; đang chúi tới trước mà tường ở ngay trước mặt thì cả người lùi lại chừng ấy, đầu không chui vào trong. */
  private drift(dt: number, p: Player, snap: boolean) {
    const o = new V(this.lag[0].e, 0, this.lag[2].e), to = new V(), turn = this.flip.u || this.roll.u, lean = turn ? new V() : this.head.getWorldPosition(new V()).sub(this.root.position).setY(0).multiplyScalar(1 - Math.min(1, this.wallK * 4)), d = o.clone().add(lean), l = d.length();
    if (l > 0.04 && !p.arc) {
      const h = p.world.raycast(A1.copy(p.pos).setY(p.pos.y + 1.15), d.divideScalar(l), l * 3 + 0.45); if (h && Math.abs(h.normal.y) < 0.6) { const n = h.normal.clone().setY(0).normalize(), c = -d.dot(n), x = l * c, room = Math.max(0.02, h.distance * c - 0.16 - 0.18 * this.palm.w /* ra chưởng thì chừa thêm một gang cho tay */); if (c > 0.05) to.copy(n).multiplyScalar(x - room * Math.tanh(x / room)); }
    }
    const f = to.lengthSq() > this.held.lengthSq() ? 44 : 15; if (snap) { this.held.copy(to); this.heldV.set(0, 0, 0); } else { this.heldV.addScaledVector(to.sub(this.held), f * f * dt).divideScalar(1 + 2 * f * dt + f * f * dt * dt); this.held.addScaledVector(this.heldV, dt); } // tia dò gặp mép cột rồi tới tường: chỗ cần lùi đổi đột ngột, người vẫn lùi êm
    return o.add(this.held);
  }
  /** Bật nhảy hay lướt sang hướng khác là đổi hướng tức thời; hình vẽ xoay theo trong chớp mắt, có lấy đà và hãm lại, chứ không nhảy cóc. Trả về góc còn lệch. */
  private face(dt: number, yaw: number, snap: boolean) {
    const w = Math.PI * 2, d = yaw - this.yaw0 - Math.round((yaw - this.yaw0) / w) * w; this.yaw0 = yaw; const o = this.veerBy; if (snap) { o.reset(); return 0; } if (Math.abs(d) > 0.06 + 12 * dt) { o.e -= d; o.e -= Math.round(o.e / w) * w; }
    return o.step(17, dt);
  }
  /** Tay không đi xuyên thân: cẳng tay, lòng bàn tay hay đầu ngón lọt vào trong thì đẩy ra mặt ngoài, cả cánh tay xoay theo từ vai. Từ trước ngực ra sau lưng thì vòng qua sườn bên mình. */
  private clear(s: number, a: THREE.Object3D, e: THREE.Object3D, h: THREE.Object3D) {
    for (const l of [0, 0.05, 0.11, 0.05]) {
      const w = (l ? A1.set(0, -l, 0).applyQuaternion(h.quaternion).add(h.position) : A1.set(0, -0.13, 0)).applyQuaternion(e.quaternion).add(e.position).applyQuaternion(a.quaternion).add(a.position), k = sstep(-0.32, -0.22, w.y) * sstep(0.42, 0.32, w.y), d = Math.hypot(w.x / 0.195, w.z / 0.152); if (d >= 1 || k <= 0) continue;
      const x = w.x / 0.195 + s * (1 - d) * 0.9, z = w.z / 0.152, o = 1 / Math.max(Math.hypot(x, z), 0.05); A2.set(mix(w.x, x * o * 0.195, k), w.y, mix(w.z, z * o * 0.152, k)).sub(a.position).normalize(); a.quaternion.premultiply(Q3.setFromUnitVectors(w.sub(a.position).normalize(), A2));
    }
  }

  /** Tay buông cạnh hông thì nằm ngoài tà áo: mặt vải khung trước lấn vào tay bao nhiêu thì cả cánh tay dạt ra bấy nhiêu, êm chứ không nảy. */
  private aside(dt: number, k: number) {
    const M = new THREE.Matrix4(), p = new V(), n = new V(), to = new V(), at = new V(); for (const o of [this.spine, this.bend, this.chest]) { o.updateMatrix(); M.multiply(o.matrix); } const back = new THREE.Quaternion().setFromRotationMatrix(M).invert();
    [[this.aL, this.eL, this.handL], [this.aR, this.eR, this.handR]].forEach(([a, e, h], i) => {
      const w = this.wide[i], v = this.wideV[i], f = 24, joint = (l: number, y: number) => (y ? p.set(0, y, 0) : p.set(0, -l, 0).applyQuaternion(h.quaternion).add(h.position)).applyQuaternion(e.quaternion).add(e.position).applyQuaternion(a.quaternion).add(a.position); let deep = 0; to.set(0, 0, 0);
      if (k > 0.05) for (const [l, y] of [[0, -0.12], [0, -0.20], [0.03, 0], [0.09, 0], [0.15, 0]]) { joint(l, y).applyMatrix4(M); if (p.y > 0.05 || p.y < -0.75) continue; const d = Math.min(0.10, this.gown.past(p, n) + 0.02) * k; if (d > deep) { deep = d; to.copy(n).multiplyScalar(d); } }
      v.addScaledVector(to.sub(w), f * f * dt).divideScalar(1 + 2 * f * dt); w.addScaledVector(v, dt); if (w.lengthSq() < 1e-7) return;
      joint(0.08, 0).sub(a.position); at.copy(w).applyQuaternion(back).add(p).normalize(); a.quaternion.premultiply(Q3.setFromUnitVectors(p.normalize(), at));
    });
  }

  /** Sát tường, sát cột, sát lan can thì tay thu vào: khuỷu, cổ tay hay đầu ngón sắp chạm mặt đá thì cả cánh tay ép dần về dọc theo mặt ấy, qua khỏi rồi lại giang ra. Dò từ trục người ra, ngang đúng tầm từng khớp (tường thấp ngang hông cũng thấy), cả ở chỗ tay sắp vung tới; phía trước có cột thì khép tay vào trong bề ngang của thân mà lách qua. */
  private shy(dt: number, p: Player, k: number) {
    const C = this.chest, at = C.getWorldQuaternion(new THREE.Quaternion()), back = at.clone().invert(), mid = new V(0, 0.36, 0).applyMatrix4(C.matrixWorld), S = new V(), d = new V(), n = new V(), t = new V(), o = new V(), w = new V(), u = p.vel, sp = u.length(), PAD = [0.10, 0.075, 0.05], ahead = k > 0.01 && sp > 2 ? p.world.raycast(mid, d.copy(u).divideScalar(sp), sp * 0.18 + 0.5) : null; // cả người sắp đâm vào đâu
    ([[1, this.aL, this.eL, this.handL], [-1, this.aR, this.eR, this.handR]] as [number, THREE.Object3D, THREE.Object3D, THREE.Object3D][]).forEach(([s, a, e, h], i) => {
      const r = this.fold[i], q1 = this.foldV[i], was = this.reach[i], P = [new V(), new V(), new V()], R = new THREE.Quaternion(), need = new V(); let most = 0;
      P[0].copy(e.position); P[1].copy(h.position).applyQuaternion(e.quaternion).add(e.position); P[2].set(0, -0.16, 0).applyQuaternion(h.quaternion).add(h.position).applyQuaternion(e.quaternion).add(e.position); for (const q of P) q.applyQuaternion(a.quaternion); // khuỷu, cổ tay, đầu ngón: tính từ vai, hệ ngực, lúc chưa thu tay
      S.copy(a.position).applyMatrix4(C.matrixWorld); const soon = P.map((q, j) => { w.copy(q).applyQuaternion(at).add(S).sub(mid); const x = was[j].lengthSq() && dt > 0 ? d.subVectors(w, was[j]).multiplyScalar(0.12 / dt).clampLength(0, 0.45).add(w).add(mid).sub(S).applyQuaternion(back).clone().setLength(q.length()) : q.clone(); was[j].copy(w); return x; }); // chỗ tay sắp vung tới, kể cả vì thân đang xoay
      if (k > 0.01) {
        const walls: { q: THREE.Vector3; n: THREE.Vector3; room: number }[] = [];
        /** Mặt chắn đi qua `x`, ngửa theo `N`: khớp `q` không được lấn qua. */
        const wall = (q: THREE.Vector3, j: number, x: THREE.Vector3, N: THREE.Vector3, v: number) => { walls.push({ q, n: N.clone().applyQuaternion(back), room: Math.max(0, d.subVectors(S, x).dot(N) + Math.min(0, v) * 0.14 - PAD[j]) }); };
        if (ahead) for (const j of [1, 2]) wall(P[j], j, ahead.point, ahead.normal, u.dot(ahead.normal));
        for (const [j, q] of [...P, soon[1], soon[2]].entries()) {
          const m = j > 2 ? j - 2 : j; w.copy(q).applyQuaternion(at).add(S); o.set(mid.x, w.y, mid.z); t.subVectors(w, o).setY(0); const l = t.length(); if (l < 0.12) continue; t.divideScalar(l);
          const g = p.world.raycast(o, t, l + PAD[m] + Math.max(0, u.dot(t)) * 0.14); if (g) wall(q, m, g.point, g.normal, u.dot(g.normal));
          if (!j || sp < 2) continue; const G = p.world.raycast(w, n.copy(u).divideScalar(sp), sp * 0.18); if (!G) continue; // tay sắp quệt vào vật phía trước
          w.copy(n); t.multiplyScalar(l); n.setY(0); if (n.lengthSq() < 0.01) continue; t.addScaledVector(n.normalize(), -t.dot(n)); const side = t.length(); if (side > 1e-3) t.divideScalar(side); const B = p.world.raycast(o.addScaledVector(t, Math.min(side, 0.2)), w, sp * 0.18 + 0.3); // vai cũng vướng vật ấy thì áp tay dọc theo mặt nó, còn thân qua lọt thì chỉ cần khép tay
          if (B) wall(q, m, B.point, B.normal, u.dot(B.normal)); else if (side > 0.30) wall(q, m, o.addScaledVector(t, 0.14), t.negate(), 0);
        }
        for (let c = 0; c < 4; c++) { // thu cho qua mặt vướng nhất trước, rồi xem còn mặt nào vướng nữa
          let O = 0; for (const { q, n, room } of walls) {
            w.copy(q).applyQuaternion(R); const l = w.length(), c = w.dot(n) / l, c1 = -room / l; if (c >= c1 - 1e-3) continue;
            d.copy(w).divideScalar(l); t.copy(d).addScaledVector(n, -c); t.x += s * 0.15; t.y -= 0.25; t.z += 0.35; /* ép xuôi xuống và ra trước, nên tay từ trên cao hạ xuống cũng vòng ra trước chứ không lật */ t.addScaledVector(n, -t.dot(n)); if (t.lengthSq() < 0.01) t.set(0, -1, 0).addScaledVector(n, n.y); t.normalize();
            const f = Math.acos(clamp(d.dot(t), -1, 1)), x = Math.min(1.6, f - Math.asin(clamp((c1 / c) * Math.sin(f), 0, 1))); if (x > O) { O = x; need.crossVectors(d, t).normalize(); }
          }
          if (O < 0.01) break; R.premultiply(Q3.setFromAxisAngle(need, O));
        }
        if (R.w < 0) R.set(-R.x, -R.y, -R.z, -R.w); most = Math.min(2, 2 * Math.acos(clamp(R.w, -1, 1))); need.set(R.x, R.y, R.z); if (most > 1e-3) need.setLength(most * k); else need.set(0, 0, 0);
      }
      const f = most * k > r.length() ? 56 : 12, rest = R.copy(a.quaternion).invert(), pull = (x: THREE.Vector3, v: THREE.Vector3, to: THREE.Vector3, f: number) => { v.addScaledVector(d.subVectors(to, x), f * f * dt).divideScalar(1 + 2 * f * dt + f * f * dt * dt); x.addScaledVector(v, dt); };
      pull(r, q1, need, f); let l = r.length(); const o1 = this.tuck[i], o2 = this.tuckV[i]; if (l < 1e-3 && o1.lengthSq() < 1e-6) { o1.set(0, 0, 0); o2.set(0, 0, 0); return; }
      const b0 = a.quaternion.clone(); if (l > 1e-3) { a.quaternion.premultiply(Q3.setFromAxisAngle(A1.copy(r).divideScalar(l), l)); this.clear(s, a, e, h); }
      Q3.copy(a.quaternion).multiply(rest); if (Q3.w < 0) Q3.set(-Q3.x, -Q3.y, -Q3.z, -Q3.w); need.set(Q3.x, Q3.y, Q3.z); l = 2 * Math.acos(Math.min(1, Q3.w)); if (l > 1e-4) need.setLength(l); // cả cú né tường lẫn chỗ lách qua thân mình cùng đi êm: tay có sức nặng, không nhảy vọt
      pull(o1, o2, need, 50); l = o1.length(); a.quaternion.copy(b0); if (l > 1e-4) a.quaternion.premultiply(Q3.setFromAxisAngle(A1.copy(o1).divideScalar(l), l));
    });
  }

  /** Bàn chân nào thấp hơn mặt đất nhìn thấy thì tì ngay trên đất, gối gập đón sức nặng: lúc vừa chạm đất mà chân chưa vào nhịp, hay lúc sắp đáp xuống gờ mái nhô cao hơn khối va chạm. */
  private brace(dt: number, p: Player, land: boolean, w: number, slack = 0) {
    const at = new V(), knee = new V(), r = this.root.position, N = p.groundN; this.root.updateMatrixWorld(true); this.rest = 0;
    for (const [i, [t, k, o]] of [[this.tL, this.kL, this.fL], [this.tR, this.kR, this.fR]].entries()) {
      o.getWorldPosition(at); let g = land ? r.y + ANKLE - (N.x * (at.x - r.x) + N.z * (at.z - r.z)) / Math.max(0.4, N.y) : -1e3, seen = false;
      if (!p.onWater) for (const q of SOLE) { const s = o.localToWorld(A2.set(0, -ANKLE, q)), top = (land ? Math.max(s.y, r.y) : s.y) + 0.8, y = p.world.floor(s.x, top, s.z, top - s.y); if (y > -1e3) { g = seen ? Math.max(g, y - s.y + at.y) : y - s.y + at.y; seen = true; } }
      t.getWorldPosition(A2); if (g > -1e2) this.rest = Math.max(this.rest, (g + tight(at, A2) - A2.y + this.crouch + 0.54) * mix(0.25, 1, (i ? this.gait.R : this.gait.L).plant)); g = Math.min(g, A2.y - tight(at, A2)); // gờ cao gần ngang hông (sống nóc bên cạnh) thì thôi, gập nữa là chân lật
      const need = Math.max(0, g - at.y - slack) * w; this.prop[i] = clamp(need, this.prop[i] - 5 * dt, this.prop[i] + 14 * dt); if (this.prop[i] < 1e-3) continue; g = Math.min(at.y + this.prop[i], Math.max(at.y, A2.y - tight(at, A2))); // vướng mép gờ bất ngờ thì chân co lên nhanh, chứ không nhảy vọt trong một khung hình
      k.getWorldPosition(knee).addScaledVector(at, -0.5).addScaledVector(t.getWorldPosition(A2), -0.5).add(A2.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)).multiplyScalar(0.05)).normalize(); legIK(this.hips, t, k, o, at.setY(g), knee, o.getWorldQuaternion(Q2), 1);
    }
  }

  /** Thế tấn lúc đứng yên của Pháp Tướng: hai bàn chân ở đâu, hạ hông bao nhiêu. Người chơi để trống, chân đi theo nhịp. */
  brawn: { L: Partial<Foot>; R: Partial<Foot>; sink: number } | null = null; private firm: Character['brawn'] = null; private firmK = 0;
  /** Bước vào, bước ra thế tấn: bàn chân nhấc lên dời qua chứ không trượt. */
  private footfall(f: Foot, i: number): Foot { const b = this.firm?.[i ? 'R' : 'L']; if (!b || !this.firmK) return f; const u = clamp(this.firmK * 1.7 - i * 0.7, 0, 1), k = sstep(0, 1, u), o = { ...f }; for (const n in b) o[n as keyof Foot] = mix(f[n as keyof Foot], b[n as keyof Foot]!, k); o.y += Math.sin(u * Math.PI) * 0.09; o.plant = Math.min(o.plant, 1 - Math.sin(u * Math.PI) * 0.7); return o; }
  update(dt: number, p: Player) {
    this.time += dt; if (this.brawn) this.firm = this.brawn; if (this.firm) this.firmK = clamp(this.firmK + (this.brawn ? 1.5 : -3.2) * dt, 0, 1);
    // gia tốc trong hệ của người: đổ người theo đà khi tăng tốc, ngả lại khi dừng, chân tay đuổi theo trên không
    const yw = p.yaw, land = p.mode === 'ground', down = land && !this.stood, snap = this.jumpPose, old = this.vis.clone(), vel = this.vis;
    // khối vật lý nhích tức thời khi lên xuống bậc, đổi vận tốc tức thời khi bật nhảy; hình vẽ nối liền cả chỗ đứng lẫn vận tốc rồi mới đuổi kịp
    const went = A2.subVectors(p.pos, this.pos0), jump = A1.copy(went).addScaledVector(p.vel, -dt), far = snap || jump.length() > 1.6, was = this.vel0; if (p.arc && p.arc.t > 0 && p.arc !== this.arc0) { this.arc0 = p.arc; this.push = true; if (p.arc.way) this.flip.go(Math.PI * 2, p.arc.T * 1.04, 0.12); /* nhào quanh rìa mái: lộn đúng một vòng thì vừa tới mặt mái */ } if (this.push && this.eta0 < 9) was.y = Math.max(was.y, -30 * this.eta0 * this.fallV); // sát đất thì khỏi chìm tiếp
    // khối đá đẩy người ra một gang trong đúng một khung (hết cung nhào mà còn lấn vào áo tượng), hay vừa chạm gờ hẹp đã bị nâng lên: hình vẽ ở yên chỗ cũ rồi trôi theo
    const jolt = new V(), dip0 = this.dip.v, shove = p.arc ? 0 : sstep(0.04, 0.09, Math.hypot(jump.x, land ? 0 : jump.y, jump.z)), heave = down && !far && !p.arc ? went.y - p.lift : 0, sag = sstep(0.12, 0.2, heave); this.lag[1].e -= heave * sag; this.dip.e -= Math.max(0, heave) * (1 - sag); // nâng cỡ một gang (mái ngói, sườn đá) thì chân lên theo ngay, gối chùng xuống đỡ lấy, hông vẫn liền mạch
    const hop = land && this.stood && !this.push && Math.abs(jump.y) > 0.03 ? jump.y : 0, climb = land && this.stood && dt > 0 ? (went.y - hop - p.lift + this.lift0) / dt : p.vel.y; /* mặt đứng dưới chân đang lên hay xuống nhanh cỡ nào */ this.lag[1].e -= hop; if (!land && this.stood) { this.lag[1].e -= this.lift0; this.push = true; } this.stood = land; this.lift0 = land ? p.lift : 0; const own = this.push, dv = Math.hypot(p.vel.x - was.x, land ? 0 : p.vel.y - was.y, p.vel.z - was.z), wing = p.mode === 'sword' || p.mode === 'fly' || p.mode === 'glide' || p.mode === 'dive', bump = wing && dv < 2.5 * this.sway ? 0 : dv /* bay càng nhanh thì ngoặt cua thường cũng đổi cả chục mét mỗi giây trong một khung, mà đổi liên tục; va thật thì đổi vọt lên đúng một khung. Lẫn hai thứ là hình vẽ trôi khỏi màn hình */, keep = own && p.mode !== 'wall' ? (p.arc?.way ? 0.8 : 1) : bump > 3 ? Math.min(1, (land && this.hit ? 13 : 5) / bump) : own ? 1 : 0; /* va vào vách hay ghìm lại lúc đáp: người còn trôi tới một chút rồi mới dừng; vào vách thì chỉ chừng một gang tay để không lún vào đá; phần dọc lúc chạm đất đã có cú nhún lo */ (['x', 'y', 'z'] as const).forEach((a, i) => { const q = this.lag[i]; if (far) q.reset(); else if (keep && (own || a !== 'y' || !land)) { q.e += (was[a] + q.v) * dt - went[a]; const k = a === 'y' && own && p.arc?.way ? 0.7 : keep; /* sắp đụng gầm mái: đà bay lên tan trong hai gang còn hở phía trên đầu, vừa kịp để không cộc vào mái mà cũng không khựng */ q.v -= (p.vel[a] - was[a]) * k; jolt[a] -= (p.vel[a] - was[a]) * k; } /* khung này vẫn đi tiếp bằng tốc độ cũ */ else { if (a !== 'y' || !land) q.e -= jump[a] * shove; q.step(19, dt); } vel[a] = p.vel[a] + q.v; }); this.sway = far || !wing ? 0 : Math.max(dv, this.sway * Math.exp(-9 * dt));
    // chạm đất giữa khung hình: thân đã rơi được một phần quãng, phần thời gian còn lại mới là lúc nhún
    let rest = dt; if (this.hit) { const v = clamp(this.hit + Math.min(0, vel.y), 0.1, 30); /* đáp xuống dốc thì chỉ phần đâm vào mặt dốc mới thành cú nhún */ this.dip.v -= v; this.dipK = Math.max(17, v / (Math.E * 0.40)); rest *= 1 - clamp((this.pos0.y - p.pos.y) / Math.max(1e-4, this.fallV * dt), 0, 1); this.hit = 0; }
    else if (land && !down && !own && !far) { const q = climb - this.climb, l = Math.abs(q); if (l > 0.5) { this.dip.v -= q; this.dipK = Math.max(14, l / (Math.E * 0.13)); } } // đang chạy mà dốc đổi đột ngột (đầu và cuối bậc thềm, gờ đá): thân đi tiếp theo đà cũ, gối duỗi ra hay chùng xuống đỡ lấy, chứ cả người không gãy hướng trong một khung hình
    if (p.mode === 'wall') { const v = p.vel.dot(p.wallN) - was.dot(p.wallN); if (v > 3) { this.dip.v -= Math.min(v, 14) * 0.6; this.dipK = 17; } } // đạp vào vách: gối cũng chùng một nhịp rồi mới chạy lên
    if (!far) this.mane.jolt(jolt.x, jolt.y + this.dip.v - dip0, jolt.z); this.dip.step(this.dipK, rest); this.push = false; this.climb = climb; this.pos0.copy(p.pos); was.copy(p.vel);
    const ax = dt > 0 && !far ? (vel.x - old.x) / dt : 0, ay = dt > 0 && !far ? (vel.y - old.y) / dt : 0, az = dt > 0 && !far ? (vel.z - old.z) / dt : 0;
    const wall = p.mode === 'wall', wk = this.wallK = mix(this.wallK, wall ? 1 : 0, damp(wall ? 9 : 7, dt));
    this.acc.lerp(new V(clamp(ax * Math.cos(yw) - az * Math.sin(yw), -40, 40), clamp(ay, -40, 40), clamp(ax * Math.sin(yw) + az * Math.cos(yw), -40, 40)), damp(7, dt));
    this.stir(dt, p); const [P, rate] = posture(p, this.mood), c = this.cur, vc = this.curV, k = snap ? 1 : damp(rate, dt), go = this.goal, ease = damp(36, dt); this.jumpPose = false;
    // lò xo có trễ: thân đi trước, tay rồi cổ tay theo sau và lố nhẹ, như người treo dây chứ không khựng từng dáng
    for (const n of KEYS) {
      if (k === 1) { c[n] = go[n] = P[n]; vc[n] = 0; continue; }
      go[n] = mix(go[n], P[n], n === 'ik' ? 1 : ease); // đích cũng dời êm: khớp khởi động từ từ, không giật khi trạng thái đổi đột ngột
      const q = n[0], arm = q === 'w' || q === 'e' || q === 'v' || q === 'a', f = n === 'ik' ? 30 : (arm && land ? Math.min(rate, 10.5) : rate) * (q === 'w' ? 1.0 : q === 'e' || q === 'v' ? 1.15 : q === 'a' ? 1.3 : 1.7), z = arm && q !== 'v' ? 0.72 : 0.95; // chạm đất thì gối chùng ngay, còn tay buông xuống thong thả theo sau
      vc[n] = (vc[n] + (go[n] - c[n]) * f * f * dt) / (1 + 2 * z * f * dt); c[n] += vc[n] * dt;
    }
    const pm = this.palm; pm.update(dt, p.palm, p.palmT, p.dash > 0 || this.flip.u > 0 || this.roll.u > 0); const pw = pm.w, hv = Math.hypot(vel.x, vel.z) /* nhịp chân theo tốc độ của hình vẽ, không theo khối vật lý vốn dừng tức thì */, st = land ? pm.stance * (this.gait.rooted ? 1 : 1 - sstep(0.8, 3.5, hv)) + P.stp : 0;
    const off = this.drift(dt, p, snap), at0 = this.root.position.set(p.pos.x + off.x, p.pos.y + this.lag[1].e - this.lift0, p.pos.z + off.z), yr = p.yaw + this.face(dt, p.yaw, snap); this.root.rotation.set(0, yr, 0);
    { const w = Math.PI * 2, d = yr - this.yr0; this.yr0 = yr; if (p.mode !== 'wall' && wk > 0.01 && !snap) { Q1.setFromAxisAngle(A1.set(0, 1, 0), d - Math.round(d / w) * w); this.wallQ.premultiply(Q1); this.wallG.premultiply(Q1); } } // vừa rời vách mà xoay lưng lại: dáng ngả trên vách quay theo người rồi mới tan, kẻo cả thân lật sang bên kia trong một khung hình
    // bàn chân dính vào đất theo chỗ của hình vẽ chứ không theo khối vật lý: người còn trôi tới sau cú đáp thì chân vẫn đứng yên
    const back = land && p.palm === 5 ? Math.min(0, vel.x * p.palmDir.x + vel.z * p.palmDir.z) * dt : 0; this.gait.slip.x = back * p.palmDir.x; this.gait.slip.z = back * p.palmDir.z; // chưởng mạnh đẩy lùi: hai chân ghì xuống mà trượt
    if (land && hv > 0.3) this.way = Math.atan2(vel.x * Math.cos(yr) - vel.z * Math.sin(yr), vel.x * Math.sin(yr) + vel.z * Math.cos(yr)); if (!land || !this.spin.u) this.twirl = false;
    const sidle = Math.abs(this.way) > 1.75 ? this.way - Math.PI * Math.sign(this.way) : this.way; this.skew = mix(this.skew, land && p.palm && !this.spin.u ? clamp(sidle, -0.8, 0.8) * sstep(0.8, 2.4, hv) : 0, damp(11, dt)); // vừa đánh vừa đi ngang hay lùi: mặt và vai vẫn hướng về đòn, hông quay theo chân
    const soon = p.palm && land && p.palmT < lungeAt(p.palm) && p.palmT > lungeAt(p.palm) - 0.06 ? LUNGE : 0, glide = (p.pos.x - at0.x + p.vel.x * 0.14) * Math.sin(yr) + (p.pos.z - at0.z + p.vel.z * 0.14) * Math.cos(yr) + soon * 0.14; // chân trước đặt đón chỗ người sẽ dừng
    { const room = this.gait.room, s = Math.sin(yr), q = Math.cos(yr), f = new V(s, 0, q); room.forEach((_, i) => { // thấp hơn đầu gối thì bàn chân bước lên được, không kể; lan can có khe hở thì dò thêm một tia dưới khe, rồi xem đỉnh nó cao tới đâu
      room[i] = 9; if (!land || !st) return; const x = i ? -0.1 : 0.1, o = A1.set(at0.x + x * q, p.pos.y + 0.66, at0.z - x * s); let h = p.world.raycast(o, f, 1.2);
      if (!h) { o.y -= 0.24; h = p.world.raycast(o, f, 1.2); if (h && p.world.floor(h.point.x + f.x * 0.06, p.pos.y + 1.4, h.point.z + f.z * 0.06, 0.78) - p.pos.y < 0.62) h = null; }
      if (h && Math.abs(h.normal.y) < 0.6) room[i] = h.distance - 0.19 - 0.05 / Math.max(0.35, -h.normal.dot(f));
    }); }
    const gt = land || wall ? this.gait.update(dt, land ? hv : vel.length(), land ? p.sprint : 1, this.time, land ? at0 : null, yr, glide, st, this.mood.brake, p.palm > 0 && !p.going, land ? this.way : 0, land ? this.skew - (this.twirl ? this.spin.left : 0) : 0, this.twirl ? this.spin.u : 0) : c.ik > 0.002 || this.armK > 0.01 ? this.gait.coast(dt, this.time) : this.gait.rest(), ik = clamp(c.ik, 0, 1), ak = this.armK = snap ? ik : mix(this.armK, ik, damp(ik < this.armK ? 8 : 16, dt)) /* nhịp tay tắt chậm hơn nhịp chân */, G = (k: string, w = ik) => (gt[k] ?? 0) * w;
    if (wall) { // đứng trên vách: người ngả ra ngoài, mặt hướng theo chiều chạy
      const U = p.wallN.clone().multiplyScalar(0.80).add(new V(0, 0.60, 0)).normalize(), F = p.vel.clone().addScaledVector(p.wallN, -p.vel.dot(p.wallN)); F.addScaledVector(p.wallDir, 9 + Math.max(0, -F.dot(p.wallDir))); /* vừa chạm vách thì đà cũ còn chéo ngang, có khi còn đang rơi: nhìn theo hướng sắp chạy, kẻo cả người ngoặt sang bên hay chúc đầu xuống rồi lật lại */ if (F.lengthSq() < 4) F.set(0, 1, 0); F.addScaledVector(U, -F.dot(U)).normalize();
      Q1.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new V().crossVectors(U, F), U, F)); if (wk < 0.12) { this.wallQ.copy(Q1); this.wallG.copy(Q1); } else this.wallQ.slerp(this.wallG.slerp(Q1, damp(16, dt)), damp(16, dt)); // đổi hướng chạy trên vách: xoay có lấy đà
    }
    // ngự kiếm: cả kiếm lẫn người xoay quanh bàn chân, nên đế giày luôn áp trên thân kiếm
    const sword = p.mode === 'sword', rk = this.rideK = snap ? +sword : clamp(this.rideK + (sword ? 5.5 : -6) * dt, 0, 1), rs = sstep(0, 1, rk);
    if (rk > 0) { const go = sstep(4, 30, vel.length()), t = this.time; if (sword) this.nose = mix(this.nose, -p.glidePitch * 0.75 - clamp(this.acc.z * 0.006, -0.10, 0.12), damp(10, dt)); this.root.position.y += rs * (1 - go * 0.7) * 0.055 * Math.sin(t * 1.55); this.root.quaternion.multiply(Q1.setFromEuler(E1.set((this.nose + (1 - go) * 0.018 * Math.sin(t * 1.1)) * rs, 0, (this.mood.bank + (1 - go) * 0.022 * Math.sin(t * 0.9 + 1)) * rs, 'YXZ'))); }
    if (wk > 0.01) { this.root.quaternion.slerp(this.wallQ, wk); this.root.position.addScaledVector(p.wallN, -0.40 * wk); this.root.position.y += 0.30 * wk; }
    // pháp tuyến mặt đang giẫm, tính trong hệ của người: dùng chung cho mặt đất, mái dốc và vách; rời mặt đất thì giữ nguyên mặt vừa giẫm cho tới khi chân thả hết
    const n = this.sole; if (land || wall) n.lerp(A1.copy(wall ? p.wallN : p.groundN).applyQuaternion(Q1.copy(this.root.quaternion).invert()), ik < 0.1 ? 1 : damp(26, dt)).normalize();
    this.dip.e -= this.foot.step(dt, land && !p.onWater ? p.world : null, this.root, vel, n, [this.gait.L, this.gait.R], down || snap, 0.91 + Math.min(0, c.hipY + this.dip.e), land ? 1 - sstep(0.3, 2, hv) : 0); this.root.position.y += this.foot.rise; this.stand.copy(p.pos).y += this.foot.rise;
    { const h = land && !p.onWater ? Math.min(0.45, Math.max(0, this.rest, ...[this.gait.L, this.gait.R].map((f, i) => (slant(n, f.x, f.z) + this.foot.spots[i].e - this.foot.rise + tight(A1.set(f.x, 0, f.z), A2.set(i ? -0.082 : 0.082, 0, 0)) - 0.25) * mix(0.25, 1, f.plant)))) : 0; this.bed = down || snap ? h : mix(this.bed, h, damp(30, dt)); } // chỗ cao nhất dưới hai bàn chân: đáp xuống sườn dốc thì ngồi thấp tới đó là cùng, thấp nữa thì chân lút vào đất
    const roll = Math.sin(this.roll.u * Math.PI), af = clamp(this.acc.z * 0.010, -0.24, 0.20) * (1 - wk), as = clamp(this.acc.x * 0.008, -0.16, 0.16) * (1 - wk), air = 1 - ik, sink = c.hipY + this.dip.e - roll * 0.42, seat = -0.4 + this.bed * (1 - roll), low = sink < seat ? seat - 0.14 * (1 - Math.exp((sink - seat) / 0.14)) : sink /* ngồi thấp hết cỡ thì ghìm lại */, lean = c.pitch + af * ik - (sword ? this.nose * 0.55 * rs : 0), bank = c.bank - as * ik;
    this.tilt.position.set(c.hipX + G('hipX') + this.gait.over.x * ik, 0.93 + low + G('hipY') - pm.sink * pw * ik - (this.firm?.sink ?? 0) * sstep(0, 1, this.firmK), Math.abs(c.stp + pm.stance * ik) * 0.05 + this.gait.over.z * ik);
    this.tilt.rotation.set(lean - this.flip.left - this.roll.left, -this.spin.left, bank); /* ngả tới trước rồi mới nghiêng quanh đường bay, nên người nằm ngang vẫn nghiêng cánh đúng chiều */ this.hips.rotation.set(c.hpX, c.hpY * (1 - pw) + G('plY') + pm.hip * pw + this.skew * ik, c.hpZ + G('plZ'));
    const bx = c.spX * (1 - pw * 0.5) + pm.lean * pw + G('spX') - af * 0.3 * ik, by = c.spY * (1 - pw) + G('spY') + (pm.turn - pm.hip) * pw - this.skew * ik, bz = c.spZ + G('spZ'), up = 1 - WAIST;
    this.spine.rotation.set(bx * WAIST, by * WAIST, bz * WAIST); this.bend.rotation.set(bx * up, by * up, bz * up);
    // mắt giữ hướng nhìn trong hệ của người dù thân nghiêng hay vặn; lúc lộn và xoay thì đầu đi theo thân
    Q1.setFromEuler(E1.set(lean, 0, bank, 'YZX')).multiply(this.hips.quaternion).multiply(this.spine.quaternion).multiply(this.bend.quaternion).invert().multiply(Q2.setFromEuler(E1.set(c.lkX + G('lkX'), c.lkY + G('lkY'), c.lkZ + bank * 0.55, 'YXZ')));
    E1.setFromQuaternion(Q1, 'YXZ'); this.head.rotation.set(clamp(E1.x, -1.0, 0.75), clamp(E1.y, -1.15, 1.15), clamp(E1.z, -0.45, 0.45));
    const sw = ak * (1 - 0.65 * Math.min(1, Math.abs(p.wallSide)) * wk); // chạy ngang vách thì hai tay giang giữ thăng bằng, chỉ nhún nhẹ theo chân; rời vách thì nhịp tay trở lại từ từ
    for (const [s, K, a, e, h] of [[1, KL, this.aL, this.eL, this.handL], [-1, KR, this.aR, this.eR, this.handR]] as [number, string[], THREE.Object3D, THREE.Object3D, THREE.Object3D][]) {
      const [kx, ky, kz, ke, kv, kw, kf] = K, free = 1 - Math.abs(clamp(c[ky], -1, 1)) * 0.6, X = c[kx] + G(kx, sw) + af * 0.8 * free, Z = c[kz] + G(kz, sw), up = -Math.cos(X) * Math.cos(Z), fw = -Math.sin(X);
      a.rotation.set(X, s * (c[ky] + G(ky, sw)), s * Z); a.position.set(s * (0.170 - 0.014 * sstep(-0.1, 0.9, up)), 0.368 + 0.030 * sstep(-0.35, 0.9, up), -0.004 + 0.022 * fw); // tay vươn tới đâu, bả vai rướn theo tới đó
      e.rotation.set(Math.min(0, c[ke] + G(ke, sw)), -s * c[kv] * 0.5 * (1 - pw), 0);
      const d = this.drag, i = s > 0 ? 0 : 2, f = damp(13, dt); d[i] = mix(d[i], lim(vc[kx] * 0.05, 0.3), f); d[i + 1] = mix(d[i + 1], lim(vc[kz] * 0.05, 0.35), f);
      h.rotation.set(c[kw] + G(kw, sw) - d[i], -s * c[kv] * 0.5, -s * (c[kf] + G(kf, sw) + d[i + 1])); this.clear(s, a, e, h); // bàn tay trễ theo cánh tay như lông vũ
    }
    this.tL.rotation.set(c.tLx + af * air, c.tLy, c.tLz); this.tR.rotation.set(c.tRx + af * air, -c.tRy, -c.tRz); this.kL.rotation.x = c.kL; this.kR.rotation.x = c.kR;
    this.fL.rotation.set(c.fL, 0, 0); this.fR.rotation.set(c.fR, 0, 0);
    if (ik > 0.002) {
      this.root.updateMatrixWorld(true); const w = ik * (1 - sstep(0, 0.3, roll)) * (1 - sstep(0.3, 1.2, Math.acos(clamp(Math.min(this.twirl ? 1 : Math.cos(this.spin.left), Math.cos(this.flip.left)), -1, 1)))), at = new V(), knee = new V(), back = new THREE.Quaternion().copy(this.root.quaternion).invert(); // đang xoay dở trên không mà chạm đất thì chân theo người, xoay xong mới bám đất
      ([[this.footfall(this.gait.L, 0), this.tL, this.kL, this.fL], [this.footfall(this.gait.R, 1), this.tR, this.kR, this.fR]] as [Foot, THREE.Object3D, THREE.Object3D, THREE.Object3D][]).forEach(([f, t, k2, o], i) => {
        const s = this.foot.spots[i], m = land ? A1.copy(s.n).applyQuaternion(back) : A1.copy(n); Q2.setFromUnitVectors(UP, m); const tip = 2 * Math.acos(clamp(Q2.w, -1, 1)); if (tip > 0.7) Q1.identity().slerp(Q2, 0.7 / tip); else Q1.copy(Q2);
        const turn = i ? -f.turn : f.turn, slope = slant(n, f.x, f.z) + s.e - this.foot.rise + ANKLE * (1 / Math.max(0.7, m.y) - 1) * f.plant, hi = this.tilt.position.y - 0.30 + 0.08 * f.plant * sstep(0.2, 0.45, s.e), y = hi - Math.log(1 + Math.exp((hi - f.y - slope) / 0.04)) * 0.04; this.root.localToWorld(at.set(f.x, y, f.z)); /* hạ thấp người thì chân vung cũng thấp theo, không vượt hông */ knee.set(Math.sin(turn), 0, Math.cos(turn)).applyQuaternion(this.root.quaternion);
        Q2.identity().slerp(Q1, f.plant).multiply(Q3.setFromEuler(E1.set(f.pitch, turn, 0, 'YXZ'))).premultiply(this.root.quaternion); const t0 = t.quaternion.clone(), k0 = k2.rotation.x, o0 = o.quaternion.clone(); legIK(this.hips, t, k2, o, at, knee, Q2, w);
        // cổ chân gập hết cỡ mà mũi giày vẫn cắm vào sườn gờ thì nhấc cả bàn chân lên, đứng bằng mũi
        if (!land || p.onWater || f.plant <= 0.2) this.hoist[i] = 0; else { o.updateWorldMatrix(true, false); let d = 0; for (const q of SOLE) { const e = o.localToWorld(A2.set(0, -ANKLE, q)); d = Math.max(d, Math.min(0.4, p.world.floor(e.x, e.y + 0.5, e.z, 0.5) - e.y) - 0.035); } t.getWorldPosition(A2); d = this.hoist[i] = Math.min(clamp(d, this.hoist[i] - 6 * dt, this.hoist[i] + 9 * dt), Math.max(0, A2.y - at.y - tight(at, A2))); /* cao tới sát háng thì thôi, nhấc nữa là cẳng chân lật ngược */ if (d > 0) { at.y += d * sstep(0.2, 0.8, f.plant); t.quaternion.copy(t0); k2.rotation.x = k0; o.quaternion.copy(o0); /* đặt lại từ dáng gốc, kẻo pha hai lần làm bàn chân nháy tới lui */ legIK(this.hips, t, k2, o, at, knee, Q2, w); } }
      });
      const under = land ? sstep(0.7, 0.9, Math.cos(this.flip.left)) * (this.roll.u ? sstep(0, 0.25, Math.cos(this.roll.left)) : 1) : 0, firm = Math.max(1 - sstep(0.9, 0.98, w), sstep(0, 0.05, seat - sink)); this.crouch = low; if (under > 0.01 || this.prop[0] || this.prop[1]) this.brace(dt, p, land, under, 0.05 * (1 - firm)); // vừa chạm đất chân chưa vào nhịp, ngồi thấp quá, vừa chúi xuống lộn vai, hay đang vung chân trên sườn dốc đứng: bàn nào còn chìm thì kê lên mặt đất
    } else if (rk > 0) { // hai chân ghim trên thân kiếm: chân trái trước, mũi hơi xoè; chân sau xoay ngang
      this.root.updateMatrixWorld(true); const at = new V(), knee = new V();
      for (const [t, k, o, x, z, turn] of [[this.tL, this.kL, this.fL, 0.012, 0.25, -0.42], [this.tR, this.kR, this.fR, -0.012, -0.27, -1.02]] as [THREE.Object3D, THREE.Object3D, THREE.Object3D, number, number, number][]) {
        this.root.localToWorld(at.set(x, ANKLE, z)); knee.set(Math.sin(turn * 0.75), 0, Math.cos(turn * 0.75)).applyQuaternion(this.root.quaternion); legIK(this.hips, t, k, o, at, knee, Q2.copy(this.root.quaternion).multiply(Q3.setFromAxisAngle(UP, turn)), rs);
      }
    } else if (p.mode === 'air' && p.vel.y < 0 && p.eta < 0.12) this.brace(dt, p, false, (1 - sstep(0.09, 0.12, p.eta)) * sstep(0.7, 0.9, Math.cos(this.flip.left)));
    if (pw) { this.root.updateMatrixWorld(true); pm.apply(dt, yr - this.spin.left, Math.asin(clamp(p.palmDir.y, -1, 1)), this.chest, [[this.aL, this.eL, this.handL], [this.aR, this.eR, this.handR]], (o, d, far) => (p.arc ? null : p.world.raycast(o, d, far)), p.vel); ([[1, this.aL, this.eL, this.handL], [-1, this.aR, this.eR, this.handR]] as [number, THREE.Object3D, THREE.Object3D, THREE.Object3D][]).forEach(([s, a, e, h], i) => { // bàn tay vung sát ngực thì lách qua, có đà chứ không nảy ra
      const b = a.quaternion.clone(), o = this.skirt[i], v = this.skirtV[i], f = 65; this.clear(s, a, e, h); Q3.copy(b).invert().premultiply(a.quaternion); if (Q3.w < 0) Q3.set(-Q3.x, -Q3.y, -Q3.z, -Q3.w); const l = 2 * Math.acos(Math.min(1, Q3.w)), to = A1.set(Q3.x, Q3.y, Q3.z); if (l > 1e-4) to.setLength(l);
      v.addScaledVector(to.sub(o), f * f * dt).divideScalar(1 + 2 * f * dt + f * f * dt * dt); o.addScaledVector(v, dt); const r = o.length(); a.quaternion.copy(b); if (r > 1e-4) a.quaternion.premultiply(Q3.setFromAxisAngle(A1.copy(o).divideScalar(r), r));
    }); }
    if (dt > 0) { this.chest.updateWorldMatrix(true, false); this.shy(dt, p, p.arc || pm.held ? 0 : 1); /* vừa buông chưởng là né tường ngay, để kịp trên đường hạ tay */ this.aside(dt, ik); } this.limbs.update();
    this.fallV = land ? this.fallV * 0.9 : Math.max(0, -p.vel.y); this.eta0 = p.eta;
    this.root.updateMatrixWorld(true);

    // gió tương đối, nén lại để vải không bị kéo thẳng đơ ở tốc độ cao; lúc bay thì gió tạt xiên về phía sau tay dẫn và hất nhẹ lên, đổi chiều thong thả nên nhìn từ sau vẫn thấy tà và tóc uốn lượn
    const s = p.speed, m = s > 0.01 ? (9.5 * Math.tanh(s / 15)) / s : 0, gust = 0.9 + Math.sin(this.time * 0.7) * 0.5, t = this.time;
    this.loft = mix(this.loft, p.mode === 'glide' ? 1 : p.mode === 'air' ? 0.35 : sword ? 0.5 : p.mode === 'fly' ? 0.75 : 0, damp(3, dt)); const cross = this.loft * m * s * (this.mood.side * WIND.side + WIND.sway * Math.sin(t * 0.95) + WIND.gust * Math.sin(t * 1.7 + 1)), lift = this.loft * m * s * (WIND.lift + WIND.swell * Math.sin(t * 1.23 + 0.6));
    this.air.lerp(new V(-vel.x * m + gust * 0.9 + Math.cos(yw) * cross, -vel.y * m * 0.85 + lift, -vel.z * m + gust * 0.35 - Math.sin(yw) * cross), damp(14, dt));
    // hình lớn đi kèm (`thrift`): khung này tính tà áo, khung sau tính tóc và áo choàng; phần nghỉ vẫn bám theo hông, theo đầu nên không rời ra
    const even = this.beat = !this.beat, robeT = !this.thrift || snap || even, hairT = !this.thrift || snap || !even; this.dtRobe += dt; this.dtHair += dt;
    if (hairT) for (const b of this.bodies) {
      b.a0.copy(b.a1); b.b0.copy(b.b1); b.a1.copy(b.pa).applyMatrix4(b.a.matrixWorld).sub(p.pos); b.b1.copy(b.pb).applyMatrix4(b.b.matrixWorld).sub(p.pos);
      if (snap) { b.a0.copy(b.a1); b.b0.copy(b.b1); } b.cap.a.copy(b.a1); b.cap.b.copy(b.b1);
    }
    if (land) this.patch.follow(p.world, p.pos, p.groundN); const solid = land && !p.onWater, floor = land ? (solid ? this.patch.at(0, 0) : 0) + 0.02 : -9;
    if (!robeT) this.gown.ride(); else this.gown.update(this.dtRobe, p.pos, A1.copy(vel).setY(vel.y + this.dip.v), this.air, floor, this.time, land && !p.palm && Math.hypot(p.vel.x, p.vel.z) < 0.9, solid ? this.patch : undefined);
    if (robeT) this.dtRobe = 0; this.robe.update(dt); this.cloak.show(this.robe.has('cape'), this.robe.cut('cape')); this.sash.show(this.robe.has('sash'), this.robe.cut('sash')); if (!hairT) { this.cloak.ride(p.pos); this.mane.ride(p.pos); } else {
    const h = this.dtHair, N = h > 0.012 ? 2 : 1; this.dtHair = 0; this.cloak.update(h, p.pos, this.air, floor, land && !p.palm && Math.hypot(p.vel.x, p.vel.z) < 0.9); if (!this.thrift) this.sash.update(h, p.pos, this.air, floor);
    // khối cơ thể trượt dần từ vị trí khung trước tới khung này, để tay và vai vung nhanh không nhảy cóc qua mặt tóc
    for (let i = 1; i <= N; i++) { for (const b of this.bodies) { b.cap.a.lerpVectors(b.a0, b.a1, i / N); b.cap.b.lerpVectors(b.b0, b.b1, i / N); } this.mane.step(h / N, p.pos, this.air, floor, 1 / (N + 1 - i)); }
    this.mane.sync(p.pos); }
    // chớp mắt
    this.blink -= dt; if (this.blink < -0.16) this.blink = 1.8 + Math.random() * 3.6;
    this.lids.value = this.blink < 0 ? sstep(0, 0.055, -this.blink) * sstep(0.16, 0.08, -this.blink) : 0; this.lids.value = Math.max(this.lids.value, sstep(0.45, 1, this.mood.sit)); // khép nhanh, mở chậm hơn
  }
}
