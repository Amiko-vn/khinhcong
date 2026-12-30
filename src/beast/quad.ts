import * as THREE from 'three';
import type { World } from '../world/world';
import { clamp, damp, mix, sstep } from '../core/noise';
import { uTime } from '../core/shading';
import { shape, image } from './art';
import { enchant, glow } from './skin';

const V = THREE.Vector3, X = new V(1, 0, 0), Z = new V(0, 0, 1), DOWN = new V(0, -1, 0);
/** Thú bốn chân: lưới, vị trí nghỉ của 27 khớp. Thứ tự xương: hông, lưng, ngực, cổ, cổ, đầu; bốn chân (trước trái, trước phải, sau trái, sau phải) mỗi chân bốn khúc; năm khúc đuôi. */
export interface QuadArt { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; head: THREE.Vector3[]; tail: THREE.Vector3[] }
/** Dáng riêng của từng loài. `size`: cao gấp mấy khối gốc; `walk`, `run`: tới tốc độ nào thì đổi sang chạy nước kiệu, phi; `lift`: nhấc chân cao cỡ nào; `sway`: đuôi vẫy; `flex`: lưng cong duỗi lúc phi; `bow`: cúi đầu lúc phi; `soft`: lông đuôi, bờm phất phơ; `tone`: màu đốm tan; `shine`: chỗ nào trên da tự sáng, viết bằng GLSL (`c` là màu da), trả về vec3. */
export interface Breed { size: number; walk: number; run: number; lift: number; sway: number; flex: number; bow: number; soft: number; tone: string; shine: string; rough: number; /** Da sáng gấp mấy ảnh gốc. */ light: number }

const PAR = [-1, 0, 1, 2, 3, 4, 2, 6, 7, 8, 2, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20, 0, 22, 23, 24, 25];
export async function loadQuad(n: string): Promise<QuadArt> {
  const [geo, map, nor, buf] = await Promise.all([shape(`${n}.bin`), image(`${n}.jpg`, true), image(`${n}-n.jpg`, false), fetch(`${import.meta.env.BASE_URL}beast/${n}-xuong.bin`).then(r => r.arrayBuffer())]);
  const [k, m] = new Uint32Array(buf, 0, 2), F = new Float32Array(buf, 8, k * 6), at = (o: number) => Array.from({ length: k }, (_, i) => new V(F[o + i * 3], F[o + i * 3 + 1], F[o + i * 3 + 2])), b = 8 + k * 24;
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, b, m * 4), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, b + m * 4, m * 4), 4, true));
  return { geo, mat: new THREE.MeshStandardMaterial({ map, normalMap: nor, roughness: 0.75, side: THREE.DoubleSide }), head: at(0), tail: at(k * 3) };
}

/** Điều bộ muốn có, 0 tới 1 trừ khi ghi khác. */
export interface Act { /** Thu mình lấy đà. */ crouch: number; /** Chồm hai chân trước. */ rear: number; /** Cúi đầu gặm cỏ, uống nước. */ graze: number; /** Ngẩng đầu gầm. */ roar: number; /** Nằm nghỉ. */ lie: number; /** Vươn người lao đi trên không: chân trước vươn, chân sau duỗi. */ leap: number; /** Tát chân trước: -1 tới 1 theo nhịp vung. */ swipe: number; /** Đang bay: chân chạy trên không, không tìm đất. */ air: number }
const still = (): Act => ({ crouch: 0, rear: 0, graze: 0, roar: 0, lie: 0, leap: 0, swipe: 0, air: 0 });

interface Leg { b: number; top: THREE.Vector3; foot: THREE.Vector3; l: [number, number, number]; a: [number, number, number]; bend: number; front: boolean; side: number; y: number; down: boolean }
const ang = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(b.z - a.z, -(b.y - a.y)); // 0 là chĩa thẳng xuống, dương là ra trước
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Quad {
  group = new THREE.Group(); glow = glow(); act = still(); /** Nhìn vào đâu; null thì nhìn thẳng. */ look: THREE.Vector3 | null = null; mesh: THREE.SkinnedMesh; /** Chân nào vừa đặt xuống đất ở khung này. */ steps: THREE.Vector3[] = [];
  private now = still(); private B: THREE.Bone[] = []; private legs: Leg[] = []; private ph = Math.random(); private yaw = 0; private born = false; private turn = 0; private speed = 0; private tilt = new V(0, 1, 0); private aimY = 0; private aimP = 0; private H: number; private age = Math.random() * 20; private uSoft = { value: 0 }; private uWind = { value: 0 }; private body = new V();
  constructor(private art: QuadArt, private S: Breed) {
    const h = art.head, B = this.B; PAR.forEach((p, i) => { const b = new THREE.Bone(); b.position.copy(h[i]); if (p >= 0) { b.position.sub(h[p]); B[p].add(b); } B.push(b); });
    const mat = art.mat.clone(); mat.roughness = S.rough; mat.onBeforeCompile = s => { // lông đuôi và bờm phất phơ; vân sáng trên da
      s.uniforms.uTime = uTime; s.uniforms.uSoft = this.uSoft; s.uniforms.uWind = this.uWind;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uSoft, uWind;').replace('#include <skinning_vertex>', `#include <skinning_vertex>
        { float t = 0.0; for (int i = 0; i < 4; i++) { float b = skinIndex[i]; if (b > 21.5) t += skinWeight[i] * (b - 21.0) / 5.0; } float g = atan(position.x, position.y) * 3.0 + position.z * 2.0; transformed += vec3(sin(uTime * 2.1 + g + position.z * 4.0), cos(uTime * 1.7 + g * 1.3) * 0.8, sin(uTime * 1.3 + g) * 0.4) * t * t * uSoft * (0.6 + uWind); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ vec3 c = diffuseColor.rgb; totalEmissiveRadiance += ${S.shine}; }`);
    };
    mat.color.setScalar(S.light); enchant(mat, this.glow, S.tone, [0.7, 1.9]); mat.customProgramCacheKey = () => `quad-${S.tone}-${S.shine}`;
    const m = this.mesh = new THREE.SkinnedMesh(art.geo, mat); m.add(B[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(B)); m.scale.setScalar(S.size); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new V(0, 0.5, 0), 1.6); m.frustumCulled = true; this.group.add(m); this.uSoft.value = S.soft; this.H = h[0].y;
    for (let i = 0; i < 4; i++) { const b = 6 + i * 4, p = [h[b], h[b + 1], h[b + 2], h[b + 3]]; this.legs.push({ b, top: p[0], foot: p[3].clone(), l: [p[0], p[1], p[2]].map((q, j) => Math.hypot(p[j + 1].y - q.y, p[j + 1].z - q.z)) as [number, number, number], a: [ang(p[0], p[1]), ang(p[1], p[2]), ang(p[2], p[3])], bend: Math.sign(wrap(ang(p[0], p[1]) - ang(p[0], p[2]))) || 1, front: i < 2, side: Math.sign(p[0].x) || 1, y: 0, down: true }); }
    for (const i of [0, 2]) { const p = this.legs[i].foot, q = this.legs[i + 1].foot, m = (p.z + q.z) / 2; p.z = mix(m, p.z, 0.3); q.z = mix(m, q.z, 0.3); } // khối gốc đứng chân trước chân sau, đưa về gần ngang nhau
  }
  /** Chỗ một khớp đang đứng, toạ độ thế giới. */
  at(i: number, out = new V()) { return this.B[i].getWorldPosition(out); }
  get mouth() { return this.art.tail[5].clone().sub(this.art.head[5]).applyMatrix4(this.B[5].matrixWorld); }
  /** `pos`: chỗ đứng (mặt đất), `yaw`: hướng thân, `v`: tốc độ đi tới, mét mỗi giây; `world`: có thì từng chân tự tìm mặt đất. */
  pose(dt: number, pos: THREE.Vector3, yaw: number, v: number, world: World | null, pitch = 0) {
    const S = this.S, A = this.now, B = this.B, z = S.size, H = this.H; if (!this.born) { this.born = true; this.yaw = yaw; } this.age += dt; for (const k of Object.keys(A) as (keyof Act)[]) A[k] = mix(A[k], this.act[k], damp(k === 'swipe' ? 26 : k === 'leap' ? 12 : k === 'lie' ? 2.6 : 8, dt));
    const dy = wrap(yaw - this.yaw); this.turn = mix(this.turn, clamp(dy / Math.max(dt, 1e-3), -4, 4), damp(5, dt)); this.yaw = yaw; this.speed = mix(this.speed, v, damp(9, dt)); const sp = Math.max(0, this.speed), pivot = Math.min(1, Math.abs(this.turn) * 0.6) * (1 - sstep(0, 1.5, sp)), W = S.walk, R = S.run;
    // ba nước: đi, kiệu, phi. Độ dài sải chân theo tốc độ, nên chân không trượt trên đất
    const tr = sstep(W * 0.8, W * 1.25, sp), ga = Math.max(sstep(R * 0.8, R * 1.2, sp), A.air), go = Math.max(sstep(0.05, 0.6, sp), pivot * 0.8, A.air), rate = Math.max((0.55 + 0.42 * Math.sqrt(sp / (H * z))) * mix(1, 1.25, tr) * mix(1, 0.9, ga), pivot * 0.9) / Math.sqrt(H * z), duty = mix(mix(0.66, 0.5, tr), 0.30, ga);
    this.ph = (this.ph + dt * rate * Math.min(1, go * 2) * (A.air > 0.5 ? 0.62 : 1)) % 1; const stride = mix((sp / rate) * duty / z, 0.62 * H, A.air), off = [mix(mix(0.25, 0.5, tr), 0.50, ga), mix(mix(0.75, 0, tr), 0.62, ga), mix(0, 0, ga), mix(mix(0.5, 0.5, tr), 0.12, ga)];
    // thân: nhấp nhô, nghiêng theo dốc và theo khúc quanh
    this.group.position.copy(pos); const f = new V(Math.sin(yaw), 0, Math.cos(yaw)), s = new V(f.z, 0, -f.x), up = new V(0, 1, 0);
    if (world && A.air < 0.5) { const L = Math.abs(this.legs[0].foot.z - this.legs[2].foot.z) * z * 0.5, q = (d: THREE.Vector3, k: number) => world.raycast(this.body.copy(pos).addScaledVector(d, k).setY(pos.y + 2.2 * z), DOWN, 5 * z)?.point.y ?? pos.y, a = q(f, L), b = q(f, -L), c = clamp((a - b) / (2 * L), -0.8, 0.8); up.copy(f).multiplyScalar(-c).add(new V(0, 1, 0)).normalize(); }
    this.tilt.lerp(up, damp(8, dt)).normalize(); const slope = Math.atan2(-this.tilt.dot(f), this.tilt.y); this.group.quaternion.setFromAxisAngle(new V(0, 1, 0), yaw); this.group.updateMatrixWorld();
    const g = this.ph * 6.283, br = Math.sin(this.age * 1.6), bob = go * mix(mix(0.012 * Math.sin(g * 2 + 0.6), 0.028 * Math.sin(g * 2), tr), 0.075 * Math.sin(g + 1.1), ga) * H, gp = ga * 0.13 * Math.sin(g + 2.6), flex = ga * S.flex * Math.sin(g + 0.4);
    const low = A.crouch * 0.24 + A.lie * 0.62, root = B[0], base = this.art.head[0]; root.position.set(0, base.y + bob - low * H + A.leap * 0.02, base.z - A.crouch * 0.10 * H - A.rear * 0.10);
    const P0 = slope * 0.9 - pitch - A.rear * 0.72 + A.crouch * 0.10 + gp + A.leap * -0.16, roll = clamp(-this.turn * sp * 0.012, -0.28, 0.28) + (1 - ga) * go * 0.025 * Math.sin(g);
    root.rotation.set(P0, clamp(this.turn * -0.05, -0.12, 0.12), roll, 'YXZ'); const bendY = clamp(this.turn * 0.10, -0.32, 0.32) + A.swipe * 0.10;
    B[1].rotation.set(flex * 0.6 - A.leap * 0.05 + br * 0.006, bendY * 0.5, go * (1 - ga) * 0.03 * Math.sin(g + 1), 'YXZ'); B[2].rotation.set(-flex * 0.5 + A.crouch * 0.10 - A.lie * 0.05 + br * 0.012, bendY * 0.5, -A.swipe * 0.08, 'YXZ');
    // đầu và cổ: nhìn theo mục tiêu, giữ thăng bằng khi thân chúc lên chúc xuống
    let ty = clamp(this.turn * 0.22, -0.5, 0.5), tp = 0; if (this.look) { const d = this.look.clone().sub(this.at(5)), l = Math.hypot(d.x, d.z); ty = clamp(wrap(Math.atan2(d.x, d.z) - yaw), -1.25, 1.25); if (Math.abs(wrap(Math.atan2(d.x, d.z) - yaw)) > 2.2) ty *= 0.4; tp = clamp(-Math.atan2(d.y, l), -0.8, 0.7); }
    this.aimY = mix(this.aimY, ty, damp(4.5, dt)); this.aimP = mix(this.aimP, tp, damp(4.5, dt)); const hp = this.aimP * (1 - A.graze) - (P0 + B[1].rotation.x + B[2].rotation.x) * 0.75 + ga * S.bow + A.graze * 2.0 - A.roar * 0.55 + go * (1 - ga) * 0.035 * Math.sin(g * 2) + A.crouch * 0.22;
    B[3].rotation.set(hp * 0.42 - ga * 0.05, this.aimY * 0.34, 0, 'YXZ'); B[4].rotation.set(hp * 0.36, this.aimY * 0.33, 0, 'YXZ'); B[5].rotation.set(hp * 0.22 - A.graze * 0.25 - ga * S.bow * 0.7 - A.roar * 0.1 + Math.sin(this.age * 0.7) * 0.02, this.aimY * 0.33, Math.sin(this.age * 0.43) * 0.05 * (1 - go), 'YXZ');
    // đuôi: sóng chạy dọc, văng ngược chiều quay, phi thì duỗi thẳng ra sau
    for (let i = 0; i < 5; i++) { const w = this.age * (1.5 + ga * 5) - i * 0.75, k = 0.10 + i * 0.05; B[22 + i].rotation.set((i ? 0.4 : 1) * (Math.sin(w * 0.7) * 0.06 * S.sway + (P0 * (i ? 0 : -0.6)) + ga * (i ? 0.02 : 0.18) - A.roar * 0.10), S.sway * k * Math.sin(w) + this.turn * -0.10, 0, 'YXZ'); }
    this.uWind.value = mix(this.uWind.value, clamp(sp * 0.10, 0, 1.4) + A.air * 0.8, damp(3, dt)); this.group.updateMatrixWorld(true);
    // chân: bàn chân đi theo quỹ đạo, rồi giải khớp cho khít
    this.steps.length = 0; const inv = new THREE.Matrix4(), T = new V(), W1 = new V(), ground = !!world && A.air < 0.5 && A.leap < 0.4;
    this.legs.forEach((L, i) => {
      const p = (this.ph + off[i]) % 1, stance = p < duty, u = stance ? p / duty : (p - duty) / (1 - duty), e = u * u * (3 - 2 * u); let zf = stance ? stride * (0.5 - u) : stride * (e - 0.5), y = stance ? 0 : Math.sin(Math.PI * Math.min(1, u * 1.06)) * S.lift * H * mix(1, 1.7, ga), curl = stance ? 0 : Math.sin(Math.PI * u); zf *= go; y *= go; curl *= go;
      T.set(L.foot.x, L.foot.y + y, L.foot.z + zf + pivot * 0.1 * Math.sin(p * 6.283) * L.side * Math.sign(this.turn));
      if (A.leap > 0.01) { T.y = mix(T.y, L.foot.y + H * (L.front ? 0.46 : 0.18), A.leap); T.z = mix(T.z, L.foot.z + H * (L.front ? 0.62 : -0.72), A.leap); curl = mix(curl, 0.25, A.leap); }
      if (A.rear > 0.01 && L.front) { T.y += A.rear * H * (0.62 + 0.10 * Math.sin(this.age * 7 + i * 2)); T.z += A.rear * H * 0.30; curl = Math.max(curl, A.rear * 0.8); }
      if (L.front && Math.abs(A.swipe) > 0.01 && i === 1) { const q = Math.abs(A.swipe); T.y += q * H * 0.62; T.z += q * H * 0.55; T.x += A.swipe * H * 0.42; }
      if (A.lie > 0.01) { T.z = mix(T.z, L.front ? L.top.z + (L.l[0] + L.l[1] + L.l[2]) * 0.90 : L.foot.z + H * 0.42, A.lie); T.x *= 1 + A.lie * (L.front ? 0.15 : 0.5); } // nằm: duỗi hai chân trước, gập hai chân sau dưới bụng
      if (A.air > 0.01) { T.y += A.air * H * 0.08; }
      T.multiplyScalar(z); T.applyMatrix4(this.group.matrixWorld);
      if (ground) { const h = world!.raycast(W1.copy(T).setY(pos.y + 1.6 * z), DOWN, 3.4 * z), want = h ? clamp(h.point.y - pos.y, -0.55 * z * H, 0.55 * z * H) : 0; L.y = mix(L.y, want, damp(16, dt)); } else L.y *= 1 - damp(8, dt); T.y += L.y;
      if (stance && !L.down && go > 0.5) this.steps.push(T.clone()); L.down = stance;
      const par = B[PAR[L.b]]; T.applyMatrix4(inv.copy(par.matrixWorld).invert()).sub(B[L.b].position); // về hệ của xương cha
      const lat = Math.atan2(T.x - (L.foot.x - L.top.x), Math.max(0.05, -T.y)), pr = Math.asin(clamp(new V(0, 1, 0).transformDirection(inv).z, -1, 1)); // độ chúc của thân, để bàn chân vẫn bằng với đất
      const [l1, l2, l3] = L.l, want = L.a[2] - pr * 0.9 + curl * (L.front ? -1.05 : -0.75) + (stance ? (0.5 - u) * 0.30 * go * Math.min(1, stride / H) : 0), ay = T.y + Math.cos(want) * l3, az = T.z - Math.sin(want) * l3, d = clamp(Math.hypot(ay, az), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.998), dir = Math.atan2(az, -ay), c1 = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), t1 = dir + L.bend * c1, ky = -Math.cos(t1) * l1, kz = Math.sin(t1) * l1, ey = -Math.cos(dir) * d, ez = Math.sin(dir) * d, t2 = Math.atan2(ez - kz, -(ey - ky)), t3 = Math.atan2(T.z - ez, -(T.y - ey));
      const r1 = wrap(L.a[0] - t1), r2 = wrap(L.a[1] - t2), r3 = wrap(L.a[2] - t3), rp = pr + curl * (L.front ? 0.9 : 0.7); // quay quanh +x thì mũi chân ra sau, nên dấu ngược lại
      B[L.b].quaternion.setFromAxisAngle(Z, clamp(lat, -0.6, 0.6)).multiply(new THREE.Quaternion().setFromAxisAngle(X, r1)); B[L.b + 1].quaternion.setFromAxisAngle(X, wrap(r2 - r1)); B[L.b + 2].quaternion.setFromAxisAngle(X, wrap(r3 - r2)); B[L.b + 3].quaternion.setFromAxisAngle(X, wrap(rp - r3));
    });
    this.group.updateMatrixWorld(true);
  }
}
