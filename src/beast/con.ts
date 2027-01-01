import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import { uTime } from '../core/shading';
import { Foe, type Arena, type Lair } from './foe';
import type { Rite } from './feats';
import { enchant, glow } from './skin';
import { Face, mood, type FaceSpec } from './face';

const V = THREE.Vector3, Q = THREE.Quaternion, UP = new V(0, 1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Bắc Minh Côn: cá voi khổng lồ ngoài khơi. Hiền, chỉ đánh kẻ tới quá gần; còn nửa khí huyết thì rời biển mà bơi trên trời. `len`: dài mấy mét; `ram`, `leap`, `tail`, `jet`, `spout`, `rain`: sát thương húc, vọt lên khỏi biển, sóng đuôi, thuỷ châu, cột nước, mưa sao. */
export const CON = { hp: 470, see: 46, leash: 280, len: 36, ram: 27, leap: 33, tail: 22, jet: 9, spout: 19, rain: 9, rest: 1.7 };
const SEA: Hue = [0.35, 1.45, 2.1], STAR: Hue = [0.8, 1.9, 2.3], FOAM: [number, number, number] = [0.90, 0.96, 0.98], MIST: [number, number, number] = [0.72, 0.84, 0.92];

/** Số khớp sống lưng; khối gốc dài 1, mõm ở z = 0,5, chót đuôi ở z = -0,5. */
const J = 13, STEP = 1 / (J - 1), GRAVITY = 21;
/** Số đo trên khối gốc: nửa bề dày thân dọc từ mõm tới đuôi, chỗ lỗ phun nước, gốc và chót vây bên trái (+x), vây chiếm khoảng z nào. */
export interface KunForm { thick: number[]; blow: [number, number, number]; fin: { root: [number, number, number]; tip: [number, number, number]; z: [number, number]; x: number }; face: FaceSpec }
export interface ConArt { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; form: KunForm }
/** Gắn khối vào xương: sống lưng chia theo z, vây chia theo quãng từ gốc tới chót. Chạy một lần lúc tải. */
export function rig(g: THREE.BufferGeometry, F: KunForm) {
  const P = g.getAttribute('position'), n = P.count, I = new Uint8Array(n * 4), W = new Float32Array(n * 4), f = F.fin, r = new V(...f.root), a = new V(...f.tip).sub(r), L = a.lengthSq(), v = new V();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i); const k = clamp((0.5 - v.z) / STEP, 0, J - 1), b = Math.min(J - 2, Math.floor(k)), u = sstep(0, 1, k - b), side = v.x > 0 ? 0 : 1; v.x = Math.abs(v.x);
    const inZ = sstep(f.z[0] - 0.03, f.z[0], v.z) * sstep(f.z[1] + 0.03, f.z[1], v.z), fin = inZ * sstep(f.x, f.x * 1.45, v.x), t = clamp(v.sub(r).dot(a) / L, 0, 1), far = sstep(0.30, 0.66, t);
    I.set([b, b + 1, J + side * 2, J + side * 2 + 1], i * 4); W.set([(1 - u) * (1 - fin), u * (1 - fin), fin * (1 - far), fin * far], i * 4);
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); return g;
}

/** Thân Côn: mõm đi tới đâu các khớp sau theo tới đó, cộng nhịp quạt đuôi lên xuống. */
export class Kun {
  readonly group = new THREE.Group(); readonly glow = glow(); readonly chain: THREE.Vector3[] = []; readonly joints: THREE.Vector3[] = []; private bones: THREE.Bone[] = []; private ups: THREE.Vector3[] = []; private mesh: THREE.SkinnedMesh; readonly face: Face; private mood = mood(); private ball = new THREE.Sphere(new V(), 1); /** Khớp mang gương mặt. */ get brow() { return this.bones[1]; } /** Đang vui cỡ nào. */ joy = 0;
  private up = new V(0, 1, 0); private beat = Math.random() * 6; private strong = 1; private was = new V(0, 0, 1); private bank = 0; private flap = Math.random() * 6; private spread = 0; private T: THREE.Vector3[] = []; private u = { uStar: { value: 0.5 }, /** Chỗ nào trên da đủ xanh sáng thì thành sao. */ uEdge: { value: new THREE.Vector2(0.055, 0.26) } }; private tail = 0; private tip: THREE.Vector3;
  /** Lật quanh trục thân, radian. */ twist = 0; /** Cong đuôi lên (1) hay quật xuống (-1). */ lash = 0; /** Xoè vây cỡ nào: 0 bơi thường, 1 dang rộng. */ wide = 0; /** Đang bơi trên trời. */ sky = 0; /** Tinh tú trên lưng sáng cỡ nào. */ star = 0.5; look: THREE.Vector3 | null = null; rest = 0; roar = 0; dead = 0;
  constructor(private art: ConArt, readonly len: number) {
    for (let i = 0; i < J; i++) { const b = new THREE.Bone(); b.position.set(0, 0, 0.5 - i * STEP); this.bones.push(b); this.group.add(b); this.chain.push(new V(0, 0, -i * STEP * len)); this.joints.push(new V()); this.ups.push(new V(0, 1, 0)); this.T.push(new V(0, 0, 1)); }
    const f = art.form.fin; this.tip = new V(...f.tip).sub(new V(...f.root)); this.finAt = Math.round((0.5 - f.root[2]) / STEP);
    for (const s of [1, -1]) { const a = new THREE.Bone(), b = new THREE.Bone(), spine = this.bones[this.finAt]; a.position.set(f.root[0] * s, f.root[1], f.root[2] - spine.position.z); b.position.set(this.tip.x * 0.48 * s, this.tip.y * 0.48, this.tip.z * 0.48); spine.add(a); a.add(b); this.bones.push(a, b); }
    this.face = new Face(art.form.face); this.face.origin.set(0, 0, 0.5 - STEP); const m = enchant(art.mat.clone(), this.glow, 'vec3(0.4, 1.5, 2.0)', [3, 9]), old = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => { old.call(m, s, r); Object.assign(s.uniforms, this.u, { uTime }); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform float uStar, uTime; uniform vec2 uEdge;\nvoid main() {').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 c = diffuseColor.rgb; float s = smoothstep(uEdge.x, uEdge.y, c.g - c.r) * smoothstep(0.13, 0.42, c.b), w = 0.72 + 0.28 * sin(uTime * 1.7 + vWas.x * 5.0 + vWas.y * 7.0); totalEmissiveRadiance += vec3(0.25, 1.25, 1.75) * s * w * uStar; }'); };
    const key = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => `kun-${key()}`; this.face.dress(m);
    this.group.updateMatrixWorld(true); const q = this.mesh = new THREE.SkinnedMesh(art.geo, m); this.group.add(q); q.updateMatrixWorld(true); q.bind(new THREE.Skeleton(this.bones), new THREE.Matrix4()); q.castShadow = true; q.receiveShadow = true; q.boundingSphere = this.ball;
  }
  private finAt: number;
  /** Nửa bề dày thân ở khớp `i`, mét. */
  thick(i: number) { return this.art.form.thick[i] * this.len; }
  /** Da sáng màu thì nâng ngưỡng lên, kẻo cả thân hoá thành sao. */ starry(a: number, b: number) { this.u.uEdge.value.set(a, b); }
  /** Đặt cả thân nằm thẳng sau mõm theo hướng `d`. */
  lay(nose: THREE.Vector3, d: THREE.Vector3) { const f = d.clone().normalize(); this.chain.forEach((c, i) => c.copy(nose).addScaledVector(f, -i * STEP * this.len)); this.was.copy(f); this.up.copy(UP).addScaledVector(f, -f.y); if (this.up.lengthSq() < 0.05) this.up.set(f.z, 0, -f.x).cross(f).normalize(); if (this.up.lengthSq() < 0.05) this.up.set(1, 0, 0); this.up.normalize(); }
  /** Một điểm trên khối gốc thuộc khúc thân `i` giờ ở đâu. */
  at(i: number, p: [number, number, number]) { const k = (i: number) => this.ups[i], t = this.T[i], x = new V().crossVectors(k(i), t); return this.joints[i].clone().addScaledVector(x, p[0] * this.len).addScaledVector(k(i), p[1] * this.len).addScaledVector(t, (p[2] - (0.5 - i * STEP)) * this.len); }
  get blow() { const p = this.art.form.blow; return this.at(Math.round((0.5 - p[2]) / STEP), p); }
  /** `nose`: chỗ mõm; `fwd`: hướng bơi; `spd`: nhanh cỡ nào; `stiff`: thân cứng hay mềm. */
  pose(dt: number, nose: THREE.Vector3, fwd: THREE.Vector3, spd: number) {
    const C = this.chain, L = this.len * STEP, d = new V(), t = new V(); C[0].copy(nose); t.copy(fwd);
    for (let i = 1; i < J; i++) { d.subVectors(C[i], C[i - 1]).normalize().negate(); d.lerp(t, damp(i < 4 ? 9 : i < 7 ? 2.6 : 1.4, dt)).normalize(); const a = d.dot(t), lim = i < 4 ? 0.992 : 0.95; if (a < lim) d.addScaledVector(t, (lim - a) * 2.2).normalize(); C[i].copy(C[i - 1]).addScaledVector(d, -L); t.copy(d); }
    // hướng lưng: mang theo từ khung trước, rồi từ từ quay về phía trời; rẽ thì nghiêng mình
    const u = this.up; u.addScaledVector(fwd, -u.dot(fwd)).normalize(); const sky = d.copy(UP).addScaledVector(fwd, -fwd.y), l = sky.length(); if (l > 0.12) u.lerp(sky.divideScalar(l), damp(2.6 * l, dt)).addScaledVector(fwd, -u.dot(fwd)).normalize();
    const turn = (this.was.z * fwd.x - this.was.x * fwd.z) / Math.max(dt, 1e-3); this.was.copy(fwd); this.bank = mix(this.bank, clamp(turn * 0.8, -0.75, 0.75), damp(1.8, dt));
    // quạt đuôi: càng về đuôi càng rộng, bơi nhanh thì quạt mau
    this.strong = mix(this.strong, clamp(0.45 + spd * 0.045, 0.4, 1.35), damp(1.5, dt)); this.beat += dt * clamp(0.9 + spd * 0.13, 0.9, 4.6) * (36 / this.len) ** 0.5; this.tail = mix(this.tail, this.lash, damp(this.lash < 0 ? 16 : 4.5, dt)); u.normalize();
    const X = new V(), q = new Q(); for (let i = 0; i < J; i++) { const s = i * STEP, tw = this.twist * (1 - 0.3 * s) + this.bank * (1 - 0.35 * s), o = this.ups[i]; t.subVectors(C[Math.max(0, i - 1)], C[Math.min(J - 1, i + 1)]).normalize(); o.copy(i ? this.raw : u).addScaledVector(t, -(i ? this.raw : u).dot(t)).normalize(); this.raw.copy(o); o.applyQuaternion(q.setFromAxisAngle(t, -tw)); const k = Math.sin(this.beat - s * 3.1), amp = (0.005 + 0.062 * s * s) * this.strong, up = Math.max(0, s - 0.45); this.joints[i].copy(C[i]).addScaledVector(o, this.len * (k * amp + this.tail * up * up * 1.15)); }
    for (let i = 0; i < J; i++) { const T = this.T[i].subVectors(this.joints[Math.max(0, i - 1)], this.joints[Math.min(J - 1, i + 1)]).normalize(), o = this.ups[i]; o.addScaledVector(T, -o.dot(T)).normalize(); X.crossVectors(o, T); const b = this.bones[i]; b.position.copy(this.joints[i]); b.quaternion.setFromRotationMatrix(this.m.makeBasis(X, o, T)); b.scale.setScalar(this.len); }
    // chót đuôi còn vẫy thêm một nhịp, trễ hơn thân
    this.bones[J - 1].quaternion.multiply(q.setFromAxisAngle(X.set(1, 0, 0), Math.sin(this.beat - 4.1) * 0.42 * this.strong - this.tail * 0.5)); this.bones[J - 2].quaternion.multiply(q.setFromAxisAngle(X, Math.sin(this.beat - 3.6) * 0.14 * this.strong));
    // vây: bơi dưới nước thì lái nhẹ, trên trời thì vỗ như cánh
    this.spread = mix(this.spread, this.wide, damp(3.5, dt)); this.flap += dt * mix(0.9, 2.0, this.sky) * (36 / this.len) ** 0.5; const f = Math.sin(this.flap), g = Math.sin(this.flap - 0.9), A = mix(0.13, 0.42, this.sky), back = 0.28 * clamp(spd / 30, 0, 1) * (1 - this.spread) * (1 - this.sky * 0.5);
    for (const s of [1, -1]) { const a = this.bones[J + (s > 0 ? 0 : 2)], b = this.bones[J + (s > 0 ? 1 : 3)]; a.rotation.set(-0.14 * g * A * 2, s * (back + this.bank * 0.2), s * (f * A + this.spread * 0.42 - 0.06 + this.bank * s * 0.25), 'YZX'); b.rotation.set(-0.1 * g, s * back * 0.7, s * (g * A * 1.25 + this.spread * 0.12), 'YZX'); }
    this.u.uStar.value = mix(this.u.uStar.value, this.star, damp(2.5, dt)); this.ball.center.copy(this.joints[6]); this.ball.radius = this.len * 0.72; const M = this.mood; M.rage = this.glow.uRage.value; M.roar = this.roar; M.hit = Math.min(1, this.glow.uHit.value); M.rest = this.rest; M.joy = this.joy; M.dead = this.dead; M.look = this.look; this.bones[1].updateMatrixWorld(true); this.face.update(dt, this.bones[1], M);
  }
  private raw = new V(); private m = new THREE.Matrix4();
}

export class Con extends Foe {
  readonly hue = SEA; protected readonly poised = 'vong'; get maw() { return this.body.joints[0].clone(); } get girth() { return 9; } get facing() { return Math.atan2(this.fwd.x, this.fwd.z); } readonly body: Kun; private L: number; private fwd = new V(0, 0, 1); private om = new V(); private spd = 5; private way = Math.random() < 0.5 ? 1 : -1; private a0 = Math.random() * 6.283; private done = 0; private last = ''; private air = 0; private spoutT = rnd(5, 14); private jetT = 0; private show0 = rnd(25, 60); private goal = new V(); private hitT = 0; private wet: boolean[] = []; private bow = 0; private calmT = 0; private chain = 0; private high = 0; private rollTo = 0;
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: ConArt) { super(lair, home, a); this.L = CON.len * (lair.big ?? 1); this.body = new Kun(art, this.L); this.max = this.hp = CON.hp; this.fwd.set(Math.cos(this.a0) * this.way, 0, -Math.sin(this.a0) * this.way); this.pos.copy(home).add(new V(Math.sin(this.a0) * 50, 0, Math.cos(this.a0) * 50)).setY(this.keel); this.body.lay(this.pos, this.fwd); this.wet = this.body.chain.map(() => true); this.go('boi'); }
  get name() { const k = (this.lair.big ?? 1) > 1.15; return this.sky ? (k ? 'Côn Hoá Bằng Vương' : 'Côn Hoá Bằng') : k ? 'Bắc Minh Côn Vương' : 'Bắc Minh Côn'; }
  get group() { return this.body.group; }
  /** Đang rời biển, bơi trên trời. */ private get sky() { return this.air > 0; }
  /** Bơi nổi: trục thân ở độ cao này thì lưng nhô khỏi nước chừng nửa. */
  private get keel() { return -this.body.thick(4) * 0.30; }
  balls(): [THREE.Vector3, number, number][] { const B = this.body, o: [THREE.Vector3, number, number][] = []; for (const i of [3, 1, 5, 7, 9]) { const p = B.joints[i], r = B.thick(i); if (p.y > -r * 0.75) o.push([p.clone(), r * 1.06, i === 1 ? 1.5 : 1]); } if (!o.length) o.push([B.joints[3].clone().setY(0.4), 0.01, 1]); return o; }
  get top() { const B = this.body, p = B.joints[2]; return p.clone().setY(Math.max(p.y, 0) + B.thick(2) + 1.6); }
  /** Lặn khuất dưới nước thì không khoá, không đánh tới. */
  private get under() { return this.body.joints[3].y < -this.body.thick(3) * 1.2 && this.body.joints[0].y < -1; }
  calm() { if (this.dead) return; this.breakOff(); this.angry = this.danger = false; this.hp = this.max; this.calmT = 0; this.body.lash = this.body.wide = 0; this.go('ve'); }
  private splash(p: THREE.Vector3, r: number, h: number) { this.a.fx.splash(p, r, h); if (p.distanceTo(this.a.chest) < 260) { this.a.sound.thud(clamp(1.2 - p.distanceTo(this.a.chest) / 220, 0.1, 1)); this.a.sound.whoosh(clamp(1 - p.distanceTo(this.a.chest) / 200, 0.1, 0.9)); } this.quake(h / 14, p); }
  private quake(k: number, p = this.pos) { const P = this.a.perils; if (P) P.kick = Math.max(P.kick, k * clamp(1.3 - p.distanceTo(this.a.chest) / 70, 0, 1)); }
  /** Bơi về phía `to`: bẻ hướng nhanh nhất `turn` radian mỗi giây, có đà. */
  private swim(to: THREE.Vector3, v: number, turn: number, dt: number) {
    const d = to.clone().sub(this.pos); if (d.lengthSq() > 0.01) d.normalize(); else d.copy(this.fwd); const ax = new V().crossVectors(this.fwd, d), s = ax.length(), an = Math.atan2(s, this.fwd.dot(d)); if (s < 1e-4) ax.copy(UP); else ax.divideScalar(s); this.om.lerp(ax.multiplyScalar(clamp(an * 1.7, 0, turn)), damp(3.2, dt)); const w = this.om.length(); if (w > 1e-4) this.fwd.applyAxisAngle(this.om.clone().divideScalar(w), w * dt).normalize(); this.spd = mix(this.spd, v, damp(1.6, dt)); this.pos.addScaledVector(this.fwd, this.spd * dt); this.vel.copy(this.fwd).multiplyScalar(this.spd); this.dir.copy(this.fwd).setY(0).normalize();
  }
  /** Rơi tự do sau khi vọt lên. */
  private fall1(dt: number, g = GRAVITY) { this.vel.y -= g * dt; this.pos.addScaledVector(this.vel, dt); this.spd = this.vel.length(); this.fwd.copy(this.vel).normalize(); this.om.set(0, 0, 0); this.dir.copy(this.fwd).setY(0).normalize(); }
  /** Vòng quanh `c`, cách `r`, ở độ cao `y`. */
  private orbit(c: THREE.Vector3, r: number, y: number, v: number, turn: number, dt: number) { const a = Math.atan2(this.pos.x - c.x, this.pos.z - c.z) + this.way * 0.55; this.swim(this.goal.set(c.x + Math.sin(a) * r, y, c.z + Math.cos(a) * r), v, turn, dt); }
  /** Mặt nước quanh thân: bọt hai bên mạn, khớp nào vừa ra vào nước thì tung nước. */
  private surf(dt: number, d: number) {
    if (d > 400) return; const B = this.body, fx = this.a.fx; this.bow -= dt; const spray = this.bow <= 0; if (spray) this.bow = 0.07;
    for (let i = 0; i < J; i++) { const p = B.joints[i], r = Math.max(0.5, B.thick(i)), wet = p.y < 0; if (wet !== this.wet[i]) { this.wet[i] = wet; const v = Math.abs(this.vel.y); if (v > 9 && i % 2 === 0) this.splash(p.clone().setY(0), r * 0.9, clamp(v * 0.32, 2.5, 12) * (i < 8 ? 1 : 0.6)); }
      if (!spray || Math.abs(p.y) > r) continue; const half = Math.sqrt(Math.max(0, r * r - p.y * p.y)), T = this.fwd, s = new V(T.z, 0, -T.x).normalize(); if (d < 220 && Math.random() < 0.5) for (const k of [1, -1]) fx.puff(p.clone().addScaledVector(s, half * k).setY(0.15), 1, { v: 0.9, up: 0.9 + this.spd * 0.09, size: 1.1 + r * 0.16, a: 0.30, life: 1.5, c: FOAM, dir: s.clone().multiplyScalar(k * (0.8 + this.spd * 0.10)) }); }
    // thở: cột nước vọt từ lỗ phun trên lưng
    if (this.jetT > 0) { this.jetT -= dt; const b = B.blow; if (b.y > -0.3) { const h = this.L * 0.26; if (Math.random() < dt * 26) fx.splash(b, 0.35, h * rnd(0.75, 1.1), 2); fx.puff(b, 2, { v: 0.8, up: h * 0.75, size: 1.5, a: 0.26, life: 1.5, g: 4, c: FOAM }); } }
  }
  private blowNow(loud = 0.7) { this.jetT = 1.1; const d = this.pos.distanceTo(this.a.chest); if (d < 320) { this.a.sound.whoosh(clamp(1 - d / 260, 0.08, loud)); this.a.sound.bellow(clamp(0.7 - d / 340, 0.05, 0.6)); } }
  /** Thân quét trúng người. */
  private bump(dmg: number, push: number) { if (this.hitT > 0) return false; const c = this.a.chest, B = this.body; for (let i = 0; i < 10; i += 1) { const p = B.joints[i]; if (p.distanceTo(c) < B.thick(i) + 1.0) { this.hitT = 0.9; if (this.a.hit(dmg * this.fierce, p.clone(), push)) { this.a.fx.burst.flash(c.clone(), 6, SEA, 0.22); this.quake(1.1, c); } return true; } } return false; }
  private choose(d: number, high: number) {
    const near = d < this.L * 0.75, pool = this.sky ? (high > 16 ? ['huc', 'mua', 'huc', 'giang'] : ['giang', 'huc', 'mua', 'quat']) : high > 10 ? ['vot', 'vot', 'phun'] : near ? ['quat', 'vot', 'cot', 'xoay'] : ['huc', 'vot', 'cot', 'phun', 'xoay'], ok = pool.filter(k => k !== this.last); return ok[Math.floor(Math.random() * ok.length)];
  }
  think(dt: number) {
    const A = this.a, p = A.chest, pl = A.player, fx = A.fx, P = A.perils, S = A.sound, B = this.body, L = this.L, to = p.clone().sub(this.pos), d = Math.hypot(to.x, to.z), dist = to.length(), flat = to.clone().setY(0).normalize(); this.t += dt; this.danger = false; this.hitT = Math.max(0, this.hitT - dt); let rage = this.sky ? 0.25 : 0; const wild = this.hp < this.max * 0.5; B.look = dist < 130 ? p : null; B.roar = 0; B.star = this.sky ? 1.9 : this.angry ? 1.0 : 0.55; const once = (t: number) => this.t >= t && this.t - dt < t;
    if (!this.dead && this.angry && p.distanceTo(this.home) > CON.leash) this.calm();
    switch (this.state) {
      case 'boi': { // bơi một vòng quanh vùng biển nhà, chốc chốc lặn xuống rồi nổi lên thở
        const dip = sstep(0.55, 0.9, Math.sin(this.a0 + this.t * 0.16)), y = mix(this.keel, -B.thick(4) * 2.6, dip); this.orbit(this.home, 58, y, 6.5, 0.32, dt); B.wide = 0; B.twist = mix(B.twist, 0, damp(1, dt)); if ((this.spoutT -= dt) < 0 && dip < 0.05 && B.blow.y > 0.1) { this.spoutT = rnd(13, 24); this.blowNow(); }
        if ((this.show0 -= dt) < 0) { this.show0 = rnd(45, 100); this.go('choi'); this.done = 0; break; } if (this.angry || this.sees(dist, CON.see * (L / CON.len))) { this.angry = true; this.go('hat', 2.2); } break;
      }
      case 'choi': { // vui thì vọt lên khỏi biển một cái rồi thôi
        if (!this.done) { this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 20).setY(-L * 0.55), 15, 0.9, dt); if (this.pos.y < -L * 0.42) this.done = 1; } else if (this.done === 1) { this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 9).setY(30), 25, 1.5, dt); if (this.pos.y > 0) { this.done = 2; this.rollTo = this.way * 1.5; this.vel.setLength(Math.max(24, this.spd)); } } else if (this.done === 2) { this.fall1(dt); B.wide = 1; B.twist = mix(B.twist, this.rollTo, damp(1.1, dt)); if (this.pos.y < -3 && this.vel.y < 0) this.done = 3; } else { B.wide = 0; B.twist = mix(B.twist, 0, damp(1.2, dt)); this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 30).setY(-7), 9, 0.8, dt); if (this.pos.y < -6 || this.t > 14) this.go('boi'); } if (this.angry && this.done !== 2) this.go('hat', 1.6); break;
      }
      case 've': { // thôi đánh: trên trời thì đáp xuống biển rồi bơi về
        this.calmT += dt; B.lash = B.wide = 0; B.twist = mix(B.twist, 0, damp(1.5, dt)); if (this.sky && this.pos.y < 6) this.air = 0; this.swim(this.goal.copy(this.home).setY(this.pos.y > 8 ? 2 : this.keel), 15, 0.7, dt); if (this.pos.y < 3 && Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) < 70) { this.air = 0; this.go('boi'); } if (this.angry) this.go('vong', 1); break;
      }
      case 'hat': { // cất tiếng hát trầm vang cả mặt biển
        rage = 0.5; B.roar = 1; B.wide = 0.5; this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 20).addScaledVector(flat, 9).setY(this.sky ? this.pos.y + 6 : this.keel + 0.8), 5, 0.6, dt); if (once(0.15)) { S.bellow(1); S.roar(0.8, 0.42); S.toll(0.5); if (!this.sky) this.blowNow(1); } if (once(0.25) || once(0.85) || once(1.45)) { fx.ring(B.joints[0].clone(), L * 0.5, this.fwd.clone(), STAR); this.quake(0.6); } if (this.t > this.wait) this.go('vong', 0.5); break;
      }
      case 'vong': { // lượn quanh, mắt dõi theo
        B.lash = 0; B.wide = this.sky ? 0.3 : 0; B.twist = mix(B.twist, 0, damp(1.6, dt)); if (wild && !this.sky) { this.done = 0; this.go('hoa'); break; } const y = this.sky ? Math.max(p.y + 1.5 + Math.sin(this.t) * 2, B.thick(4) + 1.5) : this.keel; this.orbit(p, d > L * 1.6 ? 8 : L * 0.72, y, clamp(13 + pl.speed * 0.55 + (d > L * 1.6 ? 8 : 0), 13, 30), this.sky ? 1.1 : 0.85, dt);
        if (this.t > this.wait && dist < L * 2.4) { this.last = this.choose(d, p.y); this.done = 0; this.chain = 0; if (Math.random() < 0.45) this.way = -this.way; this.go(this.last); } break;
      }
      case 'huc': { // quay đầu lấy đà rồi húc thẳng, trên biển thì đội theo một con sóng
        const y = this.sky ? Math.max(p.y, B.thick(3) * 0.9) : this.keel + 0.6; if (!this.done) { this.danger = this.t > 0.4; rage = clamp(this.t, 0, 1); this.swim(this.goal.copy(p).setY(y), 11, 1.5, dt); if (once(0.3)) S.bellow(0.8); if (Math.random() < dt * 60) fx.mote(B.joints[1].clone().add(new V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(B.thick(2) * 1.4)), this.vel.clone().multiplyScalar(0.3), 0.3, 0.6, STAR); const face = this.fwd.dot(this.goal.clone().sub(this.pos).normalize()); if ((this.t > 0.9 && face > 0.95) || this.t > 2.6) { this.done = 1; this.t = 0; S.whoosh(1); S.roar(0.6, 0.5); this.spd = 26; if (!this.sky) P?.tide(this.pos.clone().addScaledVector(this.dir, 3).setY(0), this.dir.clone(), L * 0.62, 31, CON.tail * 0.7 * this.fierce, SEA, 'hai'); } }
        else { this.danger = this.t < 1.3; rage = 1; const T = clamp(dist / 40, 0, 0.6); this.swim(this.goal.copy(p).addScaledVector(pl.vel, T * 0.7).setY(y), this.sky ? 41 : 35, this.fwd.dot(to) > 0 ? 0.75 : 0, dt); this.bump(CON.ram, 24); if (this.sky) for (let i = 0; i < 2; i++) fx.puff(B.joints[2 + i * 3].clone(), 1, { v: 3, up: 1, size: 2.2, a: 0.25, life: 1, c: MIST }); if (this.t > 1.9) { if (this.sky && this.chain++ < 1) { this.done = 0; this.go('huc'); } else this.go('luot', CON.rest); } } break;
      }
      case 'vot': { // lặn mất, mặt biển sủi bọt ngay dưới chân người rồi cả con vọt thẳng lên
        if (this.done === 0) { this.danger = false; B.wide = 0; this.swim(this.goal.set(p.x, -L * 0.7, p.z), 27, 1.5, dt); if ((this.pos.y < -L * 0.3 && d < 26) || this.t > 3.2) { this.done = 1; this.t = 0; this.goal.copy(p).addScaledVector(pl.vel, 0.55).setY(0); S.charge(0.95); A.brush?.sigil('hai', this.goal.clone().setY(0.35), B.thick(3) * 2.1, SEA, 1.25); } }
        else if (this.done === 1) { this.danger = true; rage = 1; const c = this.goal; this.pos.set(c.x, -B.thick(3) * 2.2, c.z); this.fwd.copy(flat.lengthSq() > 0.1 ? flat : this.dir).multiplyScalar(0.16).setY(1).normalize(); B.lay(this.pos, this.fwd); this.wet.fill(true); this.vel.set(0, 0, 0); for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * B.thick(3) * 1.9; fx.puff(new V(c.x + Math.cos(a) * r, 0.1, c.z + Math.sin(a) * r), 1, { v: 0.6, up: 2 + this.t * 5, size: 1.2, a: 0.34, life: 0.8, c: FOAM }); } this.quake(0.35, c);
          if (this.t > 0.95) { this.done = 2; this.t = 0; const h = clamp(p.y + L * 0.24, L * 0.55, 62); this.vel.copy(this.fwd).setY(0).multiplyScalar(4 / 0.16 * 0.9).clampLength(0, 5); this.vel.y = Math.sqrt(2 * GRAVITY * (h + B.thick(3) * 2)); this.rollTo = this.way * rnd(1.3, 2.6); S.roar(1, 0.5); S.thunder(0.35, 0.05); this.splash(c.clone(), B.thick(3) * 1.5, L * 0.36); P?.ring(c.clone().setY(0.25), L * 0.55, 15, CON.tail * 0.7 * this.fierce, SEA); } }
        else if (this.done === 2) { const rise = this.vel.y > 0; this.danger = true; rage = 1; this.fall1(dt); B.wide = 1; B.twist = mix(B.twist, this.rollTo, damp(1.2, dt)); this.bump(CON.leap * (rise ? 1 : 0.9), rise ? 26 : 20); if (Math.random() < dt * 60) fx.puff(B.joints[3 + Math.floor(Math.random() * 7)].clone(), 2, { v: 2, up: 0, size: 0.9, a: 0.3, g: 12, life: 1.2, c: FOAM });
          if (!rise && this.pos.y < 0) { this.done = 3; this.t = 0; const c = this.pos.clone().setY(0); this.splash(c, B.thick(3) * 2.2, L * 0.42); S.thud(1); this.quake(1.7, c); for (const s of [0, 1, -1]) P?.tide(c.clone().addScaledVector(flat, 2), flat.clone().applyAxisAngle(UP, s * 1.0), L * 0.5, 23, CON.tail * this.fierce, SEA, 'hai'); P?.ring(c.clone().setY(0.25), L * 0.9, 21, CON.tail * 0.8 * this.fierce, STAR); } }
        else { B.wide = 0; B.twist = mix(B.twist, 0, damp(1.1, dt)); this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 25).setY(-B.thick(4) * 2.2), 13, 1, dt); if (this.t > 1.7) this.go('luot', CON.rest); } break;
      }
      case 'quat': { // quay lưng, giương đuôi lên cao rồi quật xuống
        const T = 1.5, tail = this.sky ? p.y : this.keel; if (this.done < 2) { this.danger = this.t > 0.5; rage = clamp(this.t / T, 0, 1); this.swim(this.goal.copy(this.pos).addScaledVector(flat, -30).setY(this.sky ? Math.max(tail, B.thick(4) + 1) : this.keel - 1), 9, 1.9, dt); B.lash = this.t > 0.5 ? 1 : 0; if (this.t > T && !this.done) { this.done = 1; B.lash = -0.5; S.whoosh(1); } if (this.t > T + 0.15) { this.done = 2; const c = B.joints[J - 1].clone(); this.quake(1.4, c); S.thud(1); if (this.sky) { const v = p.clone().sub(c).normalize(); for (const r of [0, 0.9, -0.9]) P?.wave(c.clone().addScaledVector(v, 2), v.clone().applyAxisAngle(UP, r * 0.22), L * 0.3, 32, CON.tail * this.fierce, r ? SEA : STAR, r * 0.7); fx.ring(c, L * 0.4, v, STAR); } else { c.setY(0); this.splash(c, L * 0.13, L * 0.30); const w = p.clone().sub(c).setY(0).normalize(); P?.tide(c.clone().addScaledVector(w, 2), w, L * 0.85, 25, CON.tail * this.fierce, SEA, 'hai'); this.chain++; } if (B.joints[J - 1].distanceTo(p) < L * 0.2) A.hit(CON.tail * 1.3 * this.fierce, c, 24); } }
        else { this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 20).setY(this.sky ? this.pos.y : this.keel), 7, 0.6, dt); B.lash = 0; if (this.t > T + 0.9) { if (this.chain === 1 && !this.sky && this.hp < this.max * 0.75) { this.chain = 2; this.done = 0; this.t = 0.7; } else this.go('luot', CON.rest * 0.8); } } break;
      }
      case 'cot': { // phun nước lên trời; nước rơi xuống chỗ nào thì chỗ ấy dựng cột
        const T = 0.7, n = 9, gap = 0.2; this.danger = this.t < T + n * gap; rage = 0.6; this.orbit(p, L * 0.8, this.keel + 0.5, 9, 0.7, dt); if (once(0.1)) this.blowNow(1); if (this.jetT < 0.3 && this.t < T + n * gap) this.jetT = 0.5; while (this.done < n && this.t > T + this.done * gap) { const i = this.done++, a = rnd(0, 6.283), r = i % 3 ? rnd(3, 9) : 0, c = p.clone().addScaledVector(pl.vel, 0.55).add(new V(Math.cos(a) * r, 0, Math.sin(a) * r)).setY(0.2); P?.zone('cot', c, L * 0.085, 0.75, CON.spout * this.fierce, SEA, null, 'hai'); } if (this.t > T + n * gap + 0.9) this.go('luot', CON.rest * 0.7); break;
      }
      case 'phun': { // thuỷ châu bắn lên từ lưng, vòng lại đuổi theo người
        const T = 0.6, n = wild ? 12 : 9; this.danger = this.t < T + n * 0.12; rage = 0.5; this.orbit(p, L * 0.8, this.keel + 0.5, 10, 0.7, dt); if (once(0.1)) this.blowNow(0.9); while (this.done < n && this.t > T + this.done * 0.12) { const i = this.done++, b = B.blow, a = i * 2.4; b.y = Math.max(b.y, 0.6); const v = new V(Math.cos(a) * 0.5, 1.1, Math.sin(a) * 0.5).addScaledVector(p.clone().sub(b).normalize(), 0.9).normalize(); A.shots.fire('thuy', b, v.multiplyScalar(19), CON.jet * this.fierce); if (i % 3 === 0) S.whoosh(0.5); } if (this.t > T + n * 0.12 + 1) this.go('luot', CON.rest * 0.7); break;
      }
      case 'xoay': { // quây tròn thật nhanh thành xoáy nước kéo người vào giữa, rồi từ giữa vọt lên
        const T = 3.1; if (!this.done) { this.done = 1; this.goal.copy(p).setY(0); this.spot.copy(this.goal); S.charge(1.4); A.brush?.sigil('hai', this.spot.clone().setY(0.35), L * 0.5, SEA, T + 0.3); P?.drag(() => this.spot.clone().setY(1), T, 21, L, STAR); } this.danger = this.t > 0.5; rage = clamp(this.t / T, 0, 1); const a = Math.atan2(this.pos.x - this.spot.x, this.pos.z - this.spot.z) + this.way * 0.8, r = L * 0.46; this.swim(new V(this.spot.x + Math.sin(a) * r, this.keel - 0.6, this.spot.z + Math.cos(a) * r), 32, 2.6, dt); this.bump(CON.ram * 0.7, 14);
        for (let i = 0; i < 2; i++) { const b = Math.random() * 6.283, q = rnd(0.15, 1) * L * 0.5, c = this.spot.clone().add(new V(Math.sin(b) * q, 0.15, Math.cos(b) * q)); fx.puff(c, 1, { v: 0.4, up: 0.6, size: 1.5, a: 0.30, life: 0.9, c: FOAM, dir: new V(Math.cos(b), 0, -Math.sin(b)).multiplyScalar(this.way * 11).addScaledVector(c.clone().sub(this.spot).setY(0).normalize(), -5) }); } if (this.t > T) { this.done = 0; this.go('vot'); this.pos.y = Math.min(this.pos.y, -2); } break;
      }
      case 'hoa': { // Côn hoá Bằng: lặn sâu, trời sầm lại, rồi vọt khỏi biển và không rơi xuống nữa
        if (this.done === 0) { this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 12).setY(-L), 24, 1.4, dt); A.gloom = Math.max(A.gloom, clamp(this.t / 1.5, 0, 0.75)); if (this.pos.y < -L * 0.5 || this.t > 2.6) { this.done = 1; this.t = 0; this.goal.copy(this.pos).lerp(p, 0.35).setY(0); S.charge(1.5); A.brush?.sigil('hai', this.goal.clone().setY(0.35), L * 0.5, STAR, 1.9); } }
        else if (this.done === 1) { this.danger = true; A.gloom = Math.max(A.gloom, 0.8); const c = this.goal; this.pos.set(c.x, -B.thick(3) * 2.2, c.z); this.fwd.copy(this.dir).multiplyScalar(0.25).setY(1).normalize(); B.lay(this.pos, this.fwd); this.wet.fill(true); this.vel.set(0, 0, 0); this.quake(0.5, c); for (let i = 0; i < 4; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * L * 0.4; fx.mote(new V(c.x + Math.cos(a) * r, 0.2, c.z + Math.sin(a) * r), new V(0, rnd(3, 11), 0), 0.34, 1.3, STAR); } if (this.t > 1.5) { this.done = 2; this.t = 0; this.air = 1; this.spd = 30; S.roar(1, 0.42); S.bellow(1); S.thunder(0.8, 0.05); S.toll(1); this.splash(c.clone(), B.thick(3) * 1.8, L * 0.45); fx.burst.pillar(c.clone(), L * 2, B.thick(3) * 1.5, STAR, 1.6); fx.burst.flash(c.clone(), L * 0.7, STAR, 0.4); P?.ring(c.clone().setY(0.25), L, 20, CON.tail * this.fierce, STAR); } }
        else { A.gloom = Math.max(A.gloom, 0.6); rage = 0.6; B.wide = 1; B.sky = 1; B.roar = this.t > 0.8 ? 1 : 0; this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 20).setY(Math.max(34, p.y + 22)), 20, 0.9, dt); this.bump(CON.leap, 24); for (let i = 0; i < 2; i++) fx.mote(B.joints[Math.floor(Math.random() * J)].clone().add(new V(rnd(-2, 2), rnd(-2, 2), rnd(-2, 2))), new V(0, -3, 0), 0.3, 1.1, STAR); if (this.t > 2.6) this.go('vong', 0.6); } break;
      }
      case 'giang': { // lên cao rồi bổ nhào xuyên qua người, đập xuống biển thành vòng sóng
        if (!this.done) { this.danger = this.t > 0.8; rage = clamp(this.t / 1.5, 0, 1); this.swim(this.goal.copy(p).addScaledVector(flat, -8).setY(p.y + L * 0.95), 28, 2, dt); if (this.pos.y > p.y + L * 0.7 || this.t > 3) { this.done = 1; this.t = 0; S.roar(0.9, 0.5); this.goal.copy(p).addScaledVector(pl.vel, 0.6); A.brush?.sigil('hai', this.goal.clone().setY(Math.max(0.35, this.floorY(this.goal) + 0.3)), B.thick(3) * 2.4, STAR, 1.3); this.spot.copy(this.goal); } }
        else if (this.done === 1) { this.danger = true; rage = 1; const low = this.floorY(this.pos); this.swim(this.goal.copy(this.spot).setY(low - 8), this.t < 0.35 ? 16 : 52, this.t < 0.5 ? 4.5 : 1.5, dt); this.bump(CON.leap * 1.1, 26); for (let i = 0; i < 2; i++) fx.puff(B.joints[1 + i * 3].clone(), 1, { v: 2, up: 1, size: 2, a: 0.28, life: 0.9, c: MIST }); if (this.pos.y < low + 1.5 || this.t > 3) { this.done = 2; this.t = 0; const c = this.pos.clone().setY(low); this.splash(c, B.thick(3) * 2, low < 1 ? L * 0.4 : 5); S.thud(1); this.quake(1.8, c); fx.burst.flash(c.clone().setY(low + 2), L * 0.5, STAR, 0.26); P?.ring(c.clone().setY(low + 0.25), L * 0.9, 24, CON.tail * this.fierce, STAR); P?.ring(c.clone().setY(low + 0.25), L * 0.6, 13, CON.tail * this.fierce, SEA); } }
        else { this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 30).setY(Math.max(p.y + 10, 16)), 25, 2.4, dt); if (this.t > 1.5) this.go('luot', CON.rest); } break;
      }
      case 'mua': { // tinh tú trên lưng rụng xuống như mưa
        const T = 0.9, n = 16; this.danger = this.t < T + n * 0.11; rage = 0.7; B.star = 3.2; this.orbit(p, L * 0.62, Math.max(p.y + L * 0.3, 14), 15, 1, dt); B.roar = this.t < T ? 1 : 0; if (once(0.1)) { S.shimmer(true); S.bellow(0.7); } while (this.done < n && this.t > T + this.done * 0.11) { const i = this.done++, j = 2 + (i * 5) % 9, o = B.joints[j].clone().addScaledVector(UP, B.thick(j)), v = p.clone().addScaledVector(pl.vel, 0.35).sub(o).normalize().add(new V(rnd(-0.3, 0.3), rnd(0.1, 0.5), rnd(-0.3, 0.3))).normalize(); A.shots.fire(i % 4 === 3 ? 'thuy' : 'sao', o, v.multiplyScalar(i % 4 === 3 ? 18 : 25), CON.rain * this.fierce); if (i % 4 === 0) S.chime(i % 5); } if (this.t > T + n * 0.11 + 0.8) this.go('luot', CON.rest * 0.8); break;
      }
      case 'luot': B.lash = B.wide = 0; B.twist = mix(B.twist, 0, damp(1.4, dt)); this.orbit(p, L * 0.85, this.sky ? Math.max(p.y, B.thick(4) + 1.5) : this.keel, 10, 0.7, dt); if (!this.sky && once(0.4) && B.blow.y > 0) this.blowNow(0.5); if (this.t > this.wait) this.go('vong', rnd(0.3, 1)); break;
      case 'choang': B.lash = 0; B.wide = 0.7; this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 20).setY(this.sky ? Math.max(this.pos.y - 3, B.thick(4) + 1) : this.keel + 0.5), 3, 0.3, dt); B.twist = Math.sin(this.t * 2.2) * 0.35 * Math.max(0, 1 - this.t / this.wait); if (this.t > this.wait) this.go('vong', 0.3); break;
      case 'chet': { // lật ngửa, nổi trên mặt biển rồi tan thành sao trời
        B.dead = 1; B.star = 2.6; B.wide = 0.4; B.twist = mix(B.twist, this.way * Math.PI * 0.8, damp(1.0, dt)); const sea = this.pos.y < 1; if (!sea) { this.vel.multiplyScalar(1 - damp(0.5, dt)); this.fall1(dt, 9); } else { if (!this.done) { this.done = 1; if (this.high > 4) this.splash(this.pos.clone().setY(0), B.thick(3) * 2, L * 0.35); } this.swim(this.goal.copy(this.pos).addScaledVector(this.dir, 20).setY(this.keel), 1.6, 0.4, dt); } this.high = Math.max(this.high, this.pos.y); this.air = 0;
        B.glow.uDie.value = clamp((this.t - 1.6) / 2.4, 0, 1); if (B.glow.uDie.value > 0) for (let i = 0; i < 3; i++) { const j = Math.floor(Math.random() * J), r = B.thick(j); fx.mote(B.joints[j].clone().add(new V(rnd(-r, r), rnd(-r, r), rnd(-r, r))), new V(rnd(-0.6, 0.6), rnd(3, 9), rnd(-0.6, 0.6)), 0.34, 1.9, i ? STAR : SEA); } if (this.t > 4.2) this.gone = true; break;
      }
    }
    B.sky = mix(B.sky, this.sky ? 1 : 0, damp(1.5, dt)); const g = B.glow; g.uRage.value += (rage - g.uRage.value) * damp(6, dt); g.uHit.value *= 1 - damp(8, dt); if (this.sky && !this.dead && Math.random() < dt * 30) fx.mote(B.joints[Math.floor(rnd(2, J))].clone().add(new V(rnd(-3, 3), rnd(-2, 2), rnd(-3, 3))), new V(0, -1.2, 0), 0.22, 1.4, STAR);
  }
  private spot = new V();
  /** Gọi Đại Côn: lượn quanh người chơi, hát, sao trên lưng rực lên. */
  protected stance(dt: number, _r: Rite, t: number) { const B = this.body, p = this.a.chest; B.look = p; B.lash = 0; B.wide = 0.8; B.roar = t > 0.4 && t < 2.4 ? 1 : 0; B.star = 3; B.twist = mix(B.twist, 0, damp(1.6, dt)); this.hitT = Math.max(0, this.hitT - dt); this.orbit(p, this.L * 1.1, this.sky ? Math.max(p.y + 4, B.thick(4) + 1.5) : this.keel, 9, 0.8, dt); B.sky = mix(B.sky, this.sky ? 1 : 0, damp(1.5, dt)); B.glow.uRage.value += (0.9 - B.glow.uRage.value) * damp(5, dt); B.glow.uHit.value *= 1 - damp(8, dt); if (!this.sky && t < dt * 1.5 && B.blow.y > 0) this.blowNow(1); }
  private floorY(p: THREE.Vector3) { const h = this.a.world.raycast(new V(p.x, p.y + 2, p.z), new V(0, -1, 0), 160); return Math.max(0, h ? h.point.y : 0); }
  show(dt: number, near: boolean, far = 0) { const on = near || far < 1500; this.body.group.visible = on && !this.ghost; if (!on) return; this.body.pose(dt, this.pos, this.fwd, this.spd); this.surf(dt, far); }
  /** Cả thân nằm dưới nước thì khỏi vẽ. */
  private get ghost() { return this.body.joints.every((p, i) => p.y < -this.body.thick(i) * 1.5 - 0.5); }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) { this.body.glow.uHit.value = 1; const top = kind === 5 || kind === 8 || kind === 10; if (this.state === 'boi' || this.state === 'choi') return; if (this.state === 'hoa' || (this.state === 'vot' && this.done) || this.under) return; const open = ['cot', 'phun', 'mua', 'quat'].includes(this.state); if (top && (open || Math.random() < 0.4) && this.a.player) { if (this.firm > performance.now()) return; this.firm = performance.now() + 7000; this.a.sound.bellow(1); this.body.twist += dir.x * 0.2; this.go('choang', 1.9); } }
  private firm = 0;
  protected fall() { this.done = 0; this.high = 0; this.body.glow.uHit.value = 1.4; this.a.sound.bellow(1); this.a.sound.roar(0.9, 0.4); }
}
