import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';
import { enchant, glow } from './skin';
import { Face, mood, type FaceSpec } from './face';
import { ease, type Pair } from './spring';
import type { World } from '../world/world';

const V = THREE.Vector3;
/** Thân giao long: dài bao nhiêu mét, mấy đốt, mặt cắt mấy cạnh, mấy vòng, và chỗ to nhất bán kính bao nhiêu. */
export const LONG = { len: 30, joints: 52, sides: 22, rings: 132, girth: 0.92 };
/** Hai đốt liền nhau gập quá chừng này (cô-sin của góc) thì kéo khúc ấy về giữa hai đốt bên cạnh, cho thân cong chứ không gãy. */
const BEND = Math.cos(0.32);
/** Thân to nhỏ theo chiều dài: cổ thon, bụng nở, đuôi vuốt nhọn. */
const girthGiao = (k: number) => LONG.girth * (0.62 + 0.38 * sstep(0, 0.26, k)) * (1 - 0.93 * sstep(0.36, 1, k) ** 1.15);

/** Gương mặt Bích Thuỷ Giao, đo trên khối đầu (`~/.cache/khingcong-honthu/khoi/domat.py`). */
const FACE: FaceSpec = {
  eyes: [{ at: [0.46, 0.79, 1.985], out: [0.94, 0.02, 0.34], w: 0.128, h: 0.10, tilt: 0.25 }], nose: [0, 0.4, 3.2], iris: [0.95, 0.56, 0.06], core: [1.0, 0.86, 0.30], lid: [0.05, 0.30, 0.24], glow: [1.0, 0.55, 0.10], pupil: 1, fill: 0.95, lit: [0.35, 2.6],
  jaw: { at: [0.31, 1.60], shut: -0.17, wide: 0.36, rest: 0.10 }, ears: { at: [[0.85, 1.05, 1.12], [-0.85, 1.05, 1.12]], back: 0.55 }, soft: 0.10, fierce: 0.8,
};

export interface SerpentArt { head: THREE.BufferGeometry; headMat: THREE.MeshStandardMaterial; skin: THREE.MeshStandardMaterial }
export interface DragonArt extends SerpentArt { leg: THREE.BufferGeometry; legMat: THREE.MeshStandardMaterial; hair: THREE.MeshStandardMaterial }
/** Hình dáng của một loài thân dài. `girth`: bán kính ở chỗ `k` (0 là cổ, 1 là chót đuôi); `drop`: thân nối vào đầu thấp hơn tâm đầu mấy mét; `crawl`: loài bò sát đất, thân nặng rơi xuống nằm trên đất chứ không lượn giữa trời; `mouth`: chỗ miệng trên khối đầu. */
export interface Form { len: number; joints: number; sides: number; rings: number; turn: number; girth(k: number): number; face: FaceSpec; tone: string; drop: number; crawl: boolean; mouth: THREE.Vector3; /** Khối đầu phóng to gấp mấy; không ghi là 1. */ z?: number }
export const GIAO_FORM: Form = { ...LONG, turn: 2 * Math.PI * LONG.girth, girth: girthGiao, face: FACE, tone: 'vec3(0.25, 1.5, 1.2)', drop: 0.95, crawl: false, mouth: new V(0, 0, 2.9) };

/** Một lọn bờm: gốc ở đâu trên thân, chĩa ra góc nào quanh thân, dài rộng bao nhiêu, xoay mặt bao nhiêu. */
interface Lock { k: number; a: number; len: number; w: number; roll: number; lift: number; ph: number }
const SEG = 5;

/** Mỗi đốt râu chia nhỏ mấy khúc lúc vẽ, để sợi râu cong mềm chứ không gãy khúc. */
const FINE = 3;
/** Điểm trên đường cong đi qua b và c, cách b một đoạn `t` (0 tới 1). */
const curve = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, t: number, o: THREE.Vector3) => { const f = (p: number, q: number, r: number, s: number) => q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))); return o.set(f(a.x, b.x, c.x, d.x), f(a.y, b.y, c.y, d.y), f(a.z, b.z, c.z, d.z)); };

/** Hình của một con giao long. Đầu đi tới đâu, các đốt sau trườn theo tới đó; cộng thêm sóng uốn chạy dọc thân. */
export class Dragon {
  group = new THREE.Group(); glow = glow(); head = new THREE.Group();
  /** Các đốt thật (chưa uốn) và các đốt sau khi uốn, dùng để vẽ và để xét trúng chưởng. */
  chain: THREE.Vector3[] = []; joints: THREE.Vector3[] = [];
  private T: THREE.Vector3[] = []; private N: THREE.Vector3[] = []; private B: THREE.Vector3[] = [];
  private body: THREE.Mesh; private mane: THREE.Mesh | null = null; private legs: { m: THREE.Mesh; k: number; s: number }[] = []; private locks: Lock[] = []; private whisk: THREE.Mesh | null = null; private wp: THREE.Vector3[][] = [[], []];
  /** Chỗ mỗi đốt nằm ở khung hình trước khi uốn, luôn ở ngoài đá; hướng uốn ngang; và biên độ uốn còn được phép. */
  private kept: THREE.Vector3[] = []; private side: THREE.Vector3[] = []; private room: Float32Array; /** Mặt đất dưới từng đốt (loài bò). */ private gy: Float32Array;
  private t = Math.random() * 20; private look = new THREE.Quaternion(); face: Face; private mood = mood(); private eye = new V();
  /** Uốn mạnh hay nhẹ; đầu quay nhanh cỡ nào; đầu nghiêng theo khúc lượn; cả thân oằn khi trúng đòn; nhịp thở; khí dồn từ bụng lên họng. */
  private coilA: Pair = [1, 0]; private av = 0; private bankS: Pair = [0, 0]; private wince: Pair = [0, 0]; private wasHit = 0; private breath = Math.random() * 6; private gulp = 0; private wasDir = new V(0, 0, 1);
  /** Há miệng cỡ nào; để số âm thì há theo cơn giận. */ gape = -1; /** Nhìn ai (toạ độ trong thế giới); để trống thì lúc giận nhìn theo hướng lao tới. */ gaze: THREE.Vector3 | null = null; /** Đang vui cỡ nào. */ joy = 0; /** Đang chui dưới đất: đốt nào còn ở dưới thì mặc cho đi xuyên. */ under = false;
  constructor(art: DragonArt | SerpentArt, private world: World, private F: Form = GIAO_FORM) {
    const { joints: J, sides: S, rings: R } = F, STEP = F.len / (J - 1); this.room = new Float32Array(J); this.gy = new Float32Array(J).fill(-1e4); this.face = new Face(F.face);
    const tone = F.tone, own = (m: THREE.MeshStandardMaterial) => enchant(m.clone(), this.glow, tone);
    for (let i = 0; i < J; i++) { this.chain.push(new V(0, 0, -i * STEP)); this.joints.push(new V()); this.kept.push(new V()); this.side.push(new V()); this.T.push(new V()); this.N.push(new V(0, 1, 0)); this.B.push(new V()); }
    const g = new THREE.BufferGeometry(), I: number[] = [], uv = new Float32Array((R + 1) * (S + 1) * 2), turn = F.turn;
    for (let r = 0; r <= R; r++) for (let s = 0; s <= S; s++) { const o = r * (S + 1) + s; uv[o * 2] = s / S; uv[o * 2 + 1] = -(r / R) * F.len / turn; if (r < R && s < S) I.push(o, o + S + 1, o + 1, o + 1, o + S + 1, o + S + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(uv.length / 2 * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(I);
    this.body = new THREE.Mesh(g, own(art.skin));
    const hm = new THREE.Mesh(art.head, this.face.dress(enchant(art.headMat.clone(), this.glow, tone))); this.head.add(hm); this.head.scale.setScalar(F.z ?? 1);
    this.group.add(this.body, this.head); if ('leg' in art) this.trim(art, own);
    this.group.traverse(o => { if ((o as THREE.Mesh).isMesh) { o.castShadow = o.receiveShadow = true; } }); for (const m of [this.body, this.mane, this.whisk]) if (m) m.geometry.boundingSphere = this.ball; // thân uốn mỗi khung nên tự lo khối bao; ngoài tầm nhìn thì khỏi vẽ
  }
  /** Chân, bờm, râu: rồng mới có. */
  private trim(art: DragonArt, own: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial) {
    const tone = this.F.tone;
    const lm = own(art.legMat); for (const [k, s] of [[0.2, 1], [0.2, -1], [0.52, 1], [0.52, -1]]) { const m = new THREE.Mesh(art.leg, lm); m.scale.set(s, 1, 1); this.legs.push({ m, k, s }); }
    // bờm: hai hàng dọc sống lưng, một vành quanh cổ che chỗ nối đầu, một chùm ở đuôi
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 92; i++) { const k = 0.012 + (i / 92) * 0.955, big = 1 - 0.62 * sstep(0.1, 0.8, k); this.locks.push({ k, a: Math.PI / 2 + (rnd() - 0.5) * 0.34, len: (1.75 + rnd() * 0.7) * big, w: 0.62 * big, roll: (i % 2 ? 1 : -1) * (0.25 + rnd() * 0.5), lift: 0.55 + rnd() * 0.3, ph: rnd() * 6 }); }
    for (let i = 0; i < 46; i++) this.locks.push({ k: 0.002 + rnd() * 0.026, a: (i / 46) * Math.PI * 2, len: 1.25 + rnd() * 0.8, w: 0.55, roll: Math.PI / 2 + (rnd() - 0.5) * 0.9, lift: 0.10 + rnd() * 0.16, ph: rnd() * 6 });
    for (let i = 0; i < 16; i++) this.locks.push({ k: 0.955 + rnd() * 0.04, a: rnd() * 6.283, len: 1.7 + rnd() * 1.1, w: 0.5, roll: rnd() * 3, lift: 0.2 + rnd() * 0.2, ph: rnd() * 6 });
    const n = this.locks.length, mg = new THREE.BufferGeometry(), mu = new Float32Array(n * SEG * 4), mi: number[] = [];
    for (let l = 0; l < n; l++) for (let j = 0; j < SEG; j++) { const o = l * SEG * 2 + j * 2; mu.set([j / (SEG - 1), 0, j / (SEG - 1), 1], o * 2); if (j < SEG - 1) mi.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * SEG * 6), 3)); mg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * SEG * 6), 3)); mg.setAttribute('uv', new THREE.BufferAttribute(mu, 2)); mg.setIndex(mi);
    this.mane = new THREE.Mesh(mg, own(art.hair));
    // râu: hai sợi vàng mảnh trôi theo đầu
    const W = 17 * FINE + 1, wg = new THREE.BufferGeometry(), wi: number[] = []; for (let s = 0; s < 2; s++) for (let j = 0; j < W; j++) { if (j % FINE === 0) this.wp[s].push(new V()); if (j < W - 1) for (let q = 0; q < 4; q++) { const o = (s * W + j) * 4, a = o + q, b = o + ((q + 1) % 4); wi.push(a, a + 4, b, b, a + 4, b + 4); } }
    wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * W * 12), 3)); wg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(2 * W * 12), 3)); wg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(2 * W * 8), 2)); wg.setIndex(wi);
    this.whisk = new THREE.Mesh(wg, enchant(new THREE.MeshStandardMaterial({ color: 0xd0a050, roughness: 0.35, metalness: 0.5 }), this.glow, tone));
    this.group.add(this.mane, this.whisk, ...this.legs.map(l => l.m));
  }
  /** Đặt cả thân nằm thành vòng xoắn quanh `at`, đầu ở phía `yaw`, đang lượn theo chiều `way`; chỗ nào vướng đất đá thì nằm vắt lên trên. */
  coil(at: THREE.Vector3, yaw: number, r = 8, way = 1) { const J = this.F.joints, STEP = this.F.len / (J - 1); for (let i = 0; i < J; i++) { const a = yaw - (way * i * STEP) / r, x = at.x + Math.sin(a) * r, z = at.z + Math.cos(a) * r; this.chain[i].set(x, Math.max(at.y - i * 0.05, this.world.floor(x, at.y + 40, z, 80) + 2.4), z); } this.pose(0.016, new V(Math.cos(yaw) * way, 0, -Math.sin(yaw) * way), 0, true); }

  /** `dir`: đầu nhìn về đâu; `speed`: tốc độ, để biết uốn mạnh hay nhẹ. */
  private ball = new THREE.Sphere(new V(), 60);
  pose(dt: number, dir: THREE.Vector3, speed: number, snap = false) {
    const { joints: J, girth, crawl } = this.F, STEP = this.F.len / (J - 1), C = this.chain, P = this.joints, { T, N, B } = this, d = new V(), up = new V(0, 1, 0); this.t += dt * (0.8 + Math.min(1.4, speed * 0.05)); const t = this.t, G = this.glow, h0 = Math.min(dt, 1 / 30);
    const amp = ease(this.coilA, mix(1, 0.5, sstep(14, 34, speed)) * (crawl ? sstep(0.3, 5, speed) : 1), 0.35, dt); this.breath += dt * (1.1 + Math.min(3.5, speed * 0.08)); this.gulp = G.uRage.value > 0.12 ? (this.gulp + dt * 1.5) % 1.25 : 0; // lao nhanh thì thân duỗi thẳng ra, lượn thong thả thì uốn sâu
    if (G.uHit.value > this.wasHit + 0.25) this.wince[1] += 6; this.wasHit = G.uHit.value; this.wince[1] += (-95 * this.wince[0] - 9 * this.wince[1]) * h0; this.wince[0] += this.wince[1] * h0;
    const hy = new V(0, 1, 0).applyQuaternion(this.look), low = (i: number) => -this.F.drop * (1 - Math.exp(-i * STEP / 1.1)), K = this.kept, q0 = new V(), e0 = new V(); // cổ đi xuống rồi mới ngả ra sau, khớp với mặt cắt của khối đầu
    // đốt sau trườn theo đốt trước; vướng đất đá thì vòng qua mặt đá, và chỗ chật thì uốn ít lại
    for (let i = 0; i < J; i++) {
      if (i) { d.subVectors(C[i], C[i - 1]); C[i].copy(C[i - 1]).addScaledVector(d, STEP / (d.length() || 1)); }
      const w = girth(i / (J - 1)), a = (crawl ? 0.95 : 1.35) * sstep(crawl ? 0.10 : 0.02, crawl ? 0.36 : 0.42, i / (J - 1)), o = low(i);
      if (crawl) { // thân nặng: đốt nào không được cổ nâng thì rơi xuống nằm trên đất
        const g = this.world.floor(C[i].x, C[i].y + 4, C[i].z, 60) + w * 0.92, deep = this.under && C[i].y < g - 0.3; this.gy[i] = g; this.room[i] = a; if (snap) { K[i].copy(C[i]); continue; } if (deep || g < -1e3) { K[i].copy(C[i]); continue; }
        if (i) { C[i].y = C[i].y > g ? Math.max(g, C[i].y - (3 + 15 * sstep(0, 9, i * STEP)) * dt) : Math.min(g, C[i].y + 14 * dt); d.subVectors(C[i], C[i - 1]); C[i].copy(C[i - 1]).addScaledVector(d, STEP / (d.length() || 1)); } q0.copy(C[i]); this.world.keep(K[i], q0, w * 0.86); K[i].copy(q0); C[i].copy(q0); continue;
      } q0.copy(C[i]).addScaledVector(hy, o); if (snap) K[i].copy(q0);
      const gap = this.world.keep(K[i], q0, w + 0.15, w + 0.3 + a * 1.18); K[i].copy(q0); if (i) C[i].copy(q0).addScaledVector(hy, -o); this.room[i] = Math.min(a, Math.max(0, gap - w - 0.15) / 1.18);
    }
    for (let i = 1; i < J; i++) this.room[i] = Math.min(this.room[i], this.room[i - 1] + 0.11); for (let i = J - 2; i >= 0; i--) this.room[i] = Math.min(this.room[i], this.room[i + 1] + 0.11);
    const fore = new V().subVectors(C[0], C[1]).normalize();
    // sóng uốn chạy từ cổ xuống đuôi: ngang là chính, thêm chút lên xuống
    for (let i = 0; i < J; i++) { const k = i / (J - 1); d.subVectors(C[Math.max(0, i - 1)], C[Math.min(J - 1, i + 1)]).normalize(); const side = this.side[i], e = new V().crossVectors(up, d); if (e.lengthSq() > 0.03) { e.normalize(); if (snap) side.copy(e); else side.lerp(e, damp(9, dt)); } const a = this.room[i]; P[i].copy(C[i]).addScaledVector(side, (Math.sin(k * 15 - t * 2.6) * amp + this.wince[0] * Math.sin(k * 26 - t * 6) * 0.6) * a); if (crawl) { const g = this.gy[i]; if (i > 2 && g > -1e3 && !(this.under && C[i].y < g - 0.3)) { const f = this.world.floor(P[i].x, P[i].y + 2.5, P[i].z, 12) + girth(k) * 0.9; if (f > -1e3) P[i].y = P[i].y < f || C[i].y - g < 0.25 ? f : P[i].y; } continue; } P[i].y += (Math.sin(k * 11 - t * 2.1 + 1) * amp + this.wince[0] * Math.cos(k * 21 - t * 5) * 0.4) * a * 0.62; P[i].addScaledVector(hy, low(i)); }
    for (let n = 0; n < 6; n++) for (let i = 2; i < J - 1; i++) { const u = d.subVectors(P[i], P[i - 1]).normalize().dot(e0.subVectors(P[i + 1], P[i]).normalize()); if (u < BEND) P[i].lerp(d.addVectors(P[i - 1], P[i + 1]).multiplyScalar(0.5), clamp((BEND - u) * 2.2, 0, 0.6)); }
    for (let i = 0; i < J; i++) {
      T[i].subVectors(P[Math.max(0, i - 1)], P[Math.min(J - 1, i + 1)]).normalize(); const n = N[i]; if (i) n.copy(N[i - 1]);
      d.copy(up).addScaledVector(T[i], -T[i].y); n.addScaledVector(d, i ? 0.22 : 0.08); n.addScaledVector(T[i], -n.dot(T[i])); if (n.lengthSq() < 1e-4) n.set(0, 0, 1).addScaledVector(T[i], -T[i].z); n.normalize(); B[i].crossVectors(n, T[i]);
    }
    // đầu: nhìn theo `dir`, nhưng cổ chỉ bẻ được chừng nào thôi
    d.copy(dir).normalize(); const c = d.dot(fore); if (c < 0.35) d.addScaledVector(fore, 0.6 - c).normalize(); const h = new THREE.Matrix4(), hn = up.clone().addScaledVector(d, -d.y); if (hn.lengthSq() < 0.03) hn.copy(N[0]).addScaledVector(d, -N[0].dot(d)); hn.normalize(); const hb = new V().crossVectors(hn, d); h.makeBasis(hb, hn, d);
    const flat = (this.wasDir.x * d.z - this.wasDir.z * d.x) / Math.max(dt, 1e-3); this.wasDir.copy(d); ease(this.bankS, snap ? 0 : clamp(flat * 0.22, -0.45, 0.45) + this.wince[0] * 0.35, 0.3, dt);
    const q = new THREE.Quaternion().setFromRotationMatrix(h); q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(this.breath) * 0.022 - this.wince[0] * 0.25, Math.sin(t * 0.61) * 0.05, this.bankS[0] + Math.sin(t * 0.47 + 1) * 0.04)));
    if (snap) { this.look.copy(q); this.av = 0; } else { const a = this.look.angleTo(q); this.av = mix(this.av, Math.min(a * 8, 7), damp(13, dt)); this.look.rotateTowards(q, this.av * dt); } // đầu quay có đà: khởi động êm, dừng êm
    this.head.quaternion.copy(this.look); this.head.position.copy(P[0]);
    { const b = this.ball; b.center.set(0, 0, 0); for (const p of P) b.center.addScaledVector(p, 1 / J); b.radius = 0; for (const p of P) b.radius = Math.max(b.radius, p.distanceTo(b.center)); b.radius += 5; }
    this.skin(); if (this.mane) this.hair(this.mane, t, speed); if (this.whisk) this.whiskers(this.whisk, dt, t, snap);
    { const M = this.mood, g = this.glow, r = g.uRage.value; M.rage = r; M.roar = this.gape >= 0 ? this.gape : sstep(0.55, 1, r); M.hit = clamp(g.uHit.value, 0, 1); M.dead = g.uDie.value; M.pant = clamp(speed / 40, 0, 0.6); M.joy = this.joy; if (this.group.scale.x !== 1) this.group.updateMatrixWorld(); M.look = this.gaze ?? (r > 0.04 ? this.eye.copy(dir).multiplyScalar(40).add(this.head.position).applyMatrix4(this.group.matrixWorld) : null); this.head.updateMatrixWorld(); this.face.update(dt, this.head, M); } // mắt nhìn theo hướng sắp lao tới, đi trước cái đầu một nhịp
    for (const l of this.legs) { const f = this.at(l.k), sw = Math.sin(t * 2.2 + l.k * 9 + (l.s > 0 ? 0 : 1.9)) * (0.16 + 0.16 * sstep(3, 16, speed) * (1 - 0.6 * sstep(22, 36, speed))) - G.uRage.value * 0.35 * (l.k < 0.3 ? 1 : 0.3), back = 0.55 + clamp(speed * 0.022, 0, 0.55); // chân thả xuôi về sau, đạp gió nhè nhẹ
      const m = new THREE.Matrix4().makeBasis(f.b, f.n, f.t); l.m.quaternion.setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(back + sw, 0, l.s * 0.42, 'ZXY'))); l.m.position.copy(f.p).addScaledVector(f.b, l.s * f.r * 0.62).addScaledVector(f.n, -f.r * 0.2); }
  }
  /** Vị trí, khung trục và bán kính ở chỗ `k` (0 là cổ, 1 là chót đuôi). */
  at(k: number) { const { joints: J, girth } = this.F, x = clamp(k, 0, 1) * (J - 1), i = Math.min(J - 2, Math.floor(x)), f = x - i, L = (a: THREE.Vector3[]) => new V().lerpVectors(a[i], a[i + 1], f); return { p: L(this.joints), t: L(this.T).normalize(), n: L(this.N).normalize(), b: L(this.B).normalize(), r: girth(k) }; }
  private skin() {
    const { joints: J, rings: R, sides: S, girth } = this.F, p = this.body.geometry.getAttribute('position') as THREE.BufferAttribute, q = this.body.geometry.getAttribute('normal') as THREE.BufferAttribute, P = this.joints, a = p.array as Float32Array, b = q.array as Float32Array; let o = 0;
    for (let r = 0; r <= R; r++) {
      const k = r / R, x = k * (J - 1), i = Math.min(J - 2, Math.floor(x)), f = x - i, w = girth(k) * (1 + 0.028 * Math.sin(this.breath) * sstep(0.03, 0.14, k) * (1 - sstep(0.32, 0.5, k)) + (this.gulp ? 0.20 * Math.exp(-(((k - 0.30 * (1 - this.gulp)) / 0.028) ** 2)) * Math.min(1, this.gulp * 4) : 0)), p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(J - 1, i + 2)], f2 = f * f, f3 = f2 * f;
      const c = (u: 'x' | 'y' | 'z') => 0.5 * (2 * p1[u] + (p2[u] - p0[u]) * f + (2 * p0[u] - 5 * p1[u] + 4 * p2[u] - p3[u]) * f2 + (3 * p1[u] - p0[u] - 3 * p2[u] + p3[u]) * f3), cx = c('x'), cy = c('y'), cz = c('z');
      const n0 = this.N[i], n1 = this.N[i + 1], b0 = this.B[i], b1 = this.B[i + 1], nx = mix(n0.x, n1.x, f), ny = mix(n0.y, n1.y, f), nz = mix(n0.z, n1.z, f), bx = mix(b0.x, b1.x, f), by = mix(b0.y, b1.y, f), bz = mix(b0.z, b1.z, f);
      for (let s = 0; s <= S; s++) { // u = 0 ở giữa bụng, 0,5 ở sống lưng; mặt cắt hơi cao, sống lưng gồ nhẹ
        const e = (s / S) * Math.PI * 2, sn = Math.sin(e), cs = -Math.cos(e), h = cs > 0 ? 1.08 + 0.10 * cs ** 8 : 0.94, X = sn, Y = cs * h; a[o] = cx + (bx * X + nx * Y) * w; a[o + 1] = cy + (by * X + ny * Y) * w; a[o + 2] = cz + (bz * X + nz * Y) * w; b[o] = bx * sn + nx * cs; b[o + 1] = by * sn + ny * cs; b[o + 2] = bz * sn + nz * cs; o += 3;
      }
    }
    p.needsUpdate = q.needsUpdate = true;
  }
  private hair(mane: THREE.Mesh, t: number, speed: number) {
    const pa = mane.geometry.getAttribute('position') as THREE.BufferAttribute, na = mane.geometry.getAttribute('normal') as THREE.BufferAttribute, dir = new V(), out = new V(), w = new V(), p = new V(), lay = clamp(speed / 26, 0, 1);
    this.locks.forEach((l, i) => {
      const f = this.at(l.k); out.copy(f.b).multiplyScalar(Math.cos(l.a)).addScaledVector(f.n, Math.sin(l.a)); p.copy(f.p).addScaledVector(out, f.r * 0.86); const lift = l.lift * (1 - 0.45 * lay);
      dir.copy(f.t).multiplyScalar(-1).addScaledVector(out, lift * 1.6).normalize(); w.crossVectors(dir, out).normalize(); const face = new V().crossVectors(w, dir); w.multiplyScalar(Math.cos(l.roll + Math.PI / 2)).addScaledVector(face, Math.sin(l.roll + Math.PI / 2)); const flap = new V().crossVectors(dir, w);
      for (let j = 0; j < SEG; j++) { const k = j / (SEG - 1), o = (i * SEG + j) * 2, sway = Math.sin(t * 4.2 - k * 3 + l.ph + l.k * 20) * 0.17 * k * k * l.len, hw = l.w * 0.5; if (j) p.addScaledVector(dir, l.len / (SEG - 1)); dir.addScaledVector(f.t, -0.10).normalize();
        const x = p.x + flap.x * sway, y = p.y + flap.y * sway, z = p.z + flap.z * sway; pa.setXYZ(o, x - w.x * hw, y - w.y * hw, z - w.z * hw); pa.setXYZ(o + 1, x + w.x * hw, y + w.y * hw, z + w.z * hw); const nx = out.x * 0.8 + f.n.x * 0.4, ny = out.y * 0.8 + f.n.y * 0.4, nz = out.z * 0.8 + f.n.z * 0.4; na.setXYZ(o, nx, ny, nz); na.setXYZ(o + 1, nx, ny, nz); }
    });
    pa.needsUpdate = na.needsUpdate = true;
  }
  /** Gốc hai sợi râu trên khối đầu, và chỗ miệng phun; đo trên khối đã dựng. */
  static SNOUT = new V(0.35, 0.32, 3.0); static EYE = new V(0.40, 0.81, 1.94);
  mouth(o = new V()) { return o.copy(this.F.mouth).applyQuaternion(this.head.quaternion).add(this.head.position); }
  private whiskers(whisk: THREE.Mesh, dt: number, t: number, snap: boolean) {
    const g = whisk.geometry, pa = g.getAttribute('position') as THREE.BufferAttribute, na = g.getAttribute('normal') as THREE.BufferAttribute, W = this.wp[0].length, L = 0.17, X = new V(1, 0, 0).applyQuaternion(this.head.quaternion), Y = new V(0, 1, 0).applyQuaternion(this.head.quaternion), Z = new V(0, 0, 1).applyQuaternion(this.head.quaternion), d = new V();
    this.wp.forEach((p, s) => {
      const sg = s ? -1 : 1; p[0].copy(Dragon.SNOUT).setX(Dragon.SNOUT.x * sg).applyQuaternion(this.head.quaternion).add(this.head.position); const rest = new V();
      for (let j = 1; j < W; j++) { const k = j / W; rest.copy(p[j - 1]).addScaledVector(X, sg * L * (0.95 - k * 0.75)).addScaledVector(Z, L * (0.35 - 1.5 * k)).addScaledVector(Y, L * (Math.sin(t * 3 - j * 0.45 + s) * 0.55 + 0.2)); if (snap) p[j].copy(rest); else p[j].lerp(rest, damp(16 - 11 * k, dt)); d.subVectors(p[j], p[j - 1]); p[j].copy(p[j - 1]).addScaledVector(d, L / (d.length() || 1)); }
      for (let j = 0, M = (W - 1) * FINE + 1; j < M; j++) { const r = 0.034 * (1 - (j / M) * 0.85), i = Math.min(W - 2, Math.floor(j / FINE)), c = curve(p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(W - 1, i + 2)], j / FINE - i, d); [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([a, b], q) => { const o = (s * M + j) * 4 + q, nx = Y.x * a + Z.x * b, ny = Y.y * a + Z.y * b, nz = Y.z * a + Z.z * b; pa.setXYZ(o, c.x + nx * r, c.y + ny * r, c.z + nz * r); na.setXYZ(o, nx, ny, nz); }); }
    });
    pa.needsUpdate = na.needsUpdate = true;
  }
}
