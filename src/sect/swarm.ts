import * as THREE from 'three';
import { uTime } from '../core/shading';
import { swordParts } from '../world/sword';
import { clamp, damp, sstep } from '../core/noise';

const V = THREE.Vector3, Z = new V(0, 0, 1), Y = new V(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), S = new V(), A = new V(), B = new V(), C = new V(), D = new V();
/** Hình con nhạn xếp bằng kiếm, đầu nhạn về +Z, cánh trái về +X. Mỗi thanh: chỗ, hướng mũi kiếm, cỡ, và ra xa thân bao nhiêu trên cánh (0 tới 1, dấu là bên nào). */
interface Quill { p: THREE.Vector3; d: THREE.Vector3; k: number; w: number }
const GOOSE: Quill[] = (() => {
  const o: Quill[] = [], add = (x: number, y: number, z: number, dx: number, dy: number, dz: number, k: number, w = 0) => o.push({ p: new V(x, y, z), d: new V(dx, dy, dz).normalize(), k, w });
  for (let i = 0; i < 4; i++) for (const s of i ? [-1, 1] : [0]) add(s * (0.34 - i * 0.04), 0.10 - Math.abs(s) * 0.12, 1.5 - i * 0.95, s * 0.10, 0.02, -1, 1.25); // mình
  for (let i = 0; i < 5; i++) add(0, 0.12 + i * 0.05, 2.1 + i * 0.52, 0, 0.12, 1, 0.92 - i * 0.05); add(0, 0.30, 4.6, 0, -0.10, 1, 0.62); // cổ và đầu
  for (let i = -2; i <= 2; i++) add(i * 0.16, 0.02, -2.0, i * 0.17, 0.03, -1, 1.15); // đuôi xoè
  for (const s of [-1, 1]) for (let i = 0; i < 15; i++) { // cánh: xương cánh cong tới trước rồi quặt lại, lông mũi kiếm toả dần từ sau ra ngoài
    const u = i / 14, x = 0.55 + u * 6.3, z = 0.95 + Math.sin(u * 2.5) * 1.15 - u * u * 1.35, a = 0.10 + u * 1.12; add(s * x, 0, z - 0.45, s * Math.sin(a), 0, -Math.cos(a), 1.15 + 0.35 * Math.sin(u * 3.0), s * u); if (i % 2 === 0 && i < 13) add(s * (x + 0.1), 0.07, z + 0.12, s * Math.sin(a * 0.8), 0, -Math.cos(a * 0.8), 0.72, s * u);
  }
  return o;
})();
const NG = GOOSE.length, ND = 26, N = NG + ND;
/** Kiếm quang do môn sinh phóng ra: rượt theo `aim`, chạm thì gọi `hit`. */
interface Dart { on: boolean; p: THREE.Vector3; v: THREE.Vector3; t: number; aim: () => THREE.Vector3 | null; hit: (p: THREE.Vector3, d: THREE.Vector3) => boolean }

/** Kiếm trận của tông môn: gần trăm thanh kiếm nhỏ kết thành một con nhạn vỗ cánh lượn quanh núi, lâu lâu tan ra thành vòng kiếm rồi tụ lại. */
export class Swarm {
  mesh: THREE.InstancedMesh; private at = Array.from({ length: NG }, () => new V()); private vel = Array.from({ length: NG }, () => new V()); private dir = Array.from({ length: NG }, () => new V(0, 0, 1)); private t = 0; private a = 0; private first = true; private turn = 0; readonly heart = new V(); private q = new THREE.Quaternion(); private darts: Dart[] = Array.from({ length: ND }, () => ({ on: false, p: new V(), v: new V(), t: 0, aim: () => null, hit: () => true }));
  /** `c`: tâm vòng lượn. */
  constructor(private c: THREE.Vector3, private R = 34, private up = 17) {
    const L = 1.5, w = 0.075, p = swordParts(L, w, 0.014, 0.060), tint = (g: THREE.BufferGeometry, c: number, e: number) => { const n = g.index ? g.toNonIndexed() : g.clone(), k = n.getAttribute('position').count, a = new Float32Array(k * 4), q = new THREE.Color(c); for (let i = 0; i < k; i++) a.set([q.r, q.g, q.b, e], i * 4); if (!n.getAttribute('normal')) n.computeVertexNormals(); return { pos: n.getAttribute('position').array as Float32Array, nor: n.getAttribute('normal').array as Float32Array, t: a }; };
    const parts = [tint(p.blade, 0xbfd8ea, 1), tint(p.guard, 0xcdb67c, 0), tint(p.grip, 0x20304f, 0)], cat = (f: (q: (typeof parts)[0]) => Float32Array) => { const l = parts.map(f), a = new Float32Array(l.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of l) { a.set(x, o); o += x.length; } return a; }, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(cat(q => q.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(cat(q => q.nor), 3)); g.setAttribute('aT', new THREE.BufferAttribute(cat(q => q.t), 4)); g.rotateX(-Math.PI / 2).translate(0, 0, -L * 0.45);
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.2 }); m.onBeforeCompile = s => { s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; varying vec4 vT; varying vec3 vL; varying float vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aT; vL = position; vS = float(gl_InstanceID);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT; varying vec3 vL; varying float vS; uniform float uTime;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vT.rgb;').replace('#include <emissivemap_fragment>', `float x = abs(vL.x) / ${w}, far = smoothstep(30.0, 220.0, length(vViewPosition)); totalEmissiveRadiance += vec3(0.30, 0.78, 1.15) * vT.a * (mix(0.10, 1.1, far) + 0.70 * smoothstep(0.34, 0.10, x) * (0.6 + 0.4 * sin(vL.z * 7.0 - uTime * 7.0 + vS)) + 0.45 * smoothstep(0.6, 0.97, x));`); }; m.customProgramCacheKey = () => 'kiem-nhan';
    this.mesh = new THREE.InstancedMesh(g, m, N); this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.count = 0;
  }
  /** Phóng một thanh kiếm. */
  fire(from: THREE.Vector3, v: THREE.Vector3, aim: Dart['aim'], hit: Dart['hit']) { const d = this.darts.find(q => !q.on); if (!d) return; d.on = true; d.t = 0; d.p.copy(from); d.v.copy(v); d.aim = aim; d.hit = hit; }
  update(dt: number, cam: THREE.Vector3, sing: number) {
    this.t += dt; const t = this.t, near = cam.distanceTo(this.c) < 900; let n = 0;
    if (near) {
      // một chu kỳ 46 giây: 34 giây là con nhạn, rồi tan thành vòng kiếm xoay quanh võ đài, rồi tụ lại; `sing` 1 thì giữ mãi hình nhạn
      const w = t % 46, goose = Math.max(sing, sstep(0, 3.5, w) * (1 - sstep(34, 37, w))); this.a += dt * 0.30; const a = this.a, r = this.R + Math.sin(a * 0.7) * 6; this.heart.set(this.c.x + Math.sin(a) * r, this.c.y + this.up + Math.sin(a * 1.6) * 4, this.c.z + Math.cos(a) * r);
      const yaw = a + Math.PI / 2, climb = Math.cos(a * 1.6) * 0.16; Q.setFromAxisAngle(Y, yaw).multiply(Q2.setFromAxisAngle(A.set(1, 0, 0), -climb)).multiply(Q2.setFromAxisAngle(Z, -0.30)); this.q.copy(Q); this.turn += dt * 0.9;
      for (let i = 0; i < NG; i++) {
        const g = GOOSE[i], u = Math.abs(g.w), s = Math.sign(g.w), beat = t * 3.4, flap = u ? Math.sin(beat - u * 1.5) * (0.34 + u * 0.30) + 0.10 : 0; // cánh vỗ, đầu cánh trễ hơn gốc cánh
        A.copy(g.p); B.copy(g.d); if (u) { const x = Math.abs(A.x), c = Math.cos(flap * 0.75), q = Math.sin(flap * 0.75); A.set(s * x * c, A.y + x * q, A.z); B.set(B.x * c, B.y + Math.abs(B.x) * q, B.z); } A.y += Math.sin(beat + 2.6) * 0.16; A.multiplyScalar(1.25).applyQuaternion(this.q).add(this.heart); B.applyQuaternion(this.q);
        const k = (i / NG) * Math.PI * 2 * 3 + this.turn, ly = (i % 3) * 1.1, rr = 7.5 + (i % 3) * 1.7; C.set(this.c.x + Math.sin(k) * rr, this.c.y + 3.2 + ly + Math.sin(t * 1.3 + i) * 0.25, this.c.z + Math.cos(k) * rr); D.set(Math.cos(k), 0.10, -Math.sin(k)); // vòng kiếm
        const e = clamp(goose * 1.6 - (i % 9) * 0.066, 0, 1); C.lerp(A, sstep(0, 1, e)); D.lerp(B, sstep(0, 1, e)).normalize(); const P = this.at[i], W = this.vel[i]; if (this.first) { P.copy(C); W.set(0, 0, 0); this.dir[i].copy(D); }
        S.subVectors(C, P); if (S.lengthSq() < 0.09 && (e >= 1 || e <= 0)) { P.lerp(C, damp(14, dt)); W.copy(S); } else P.addScaledVector(S, damp(e > 0 && e < 1 ? 2.4 : 6.5, dt)); // đang đổi hình thì bay vòng tới chỗ mới, xong thì bám sát
        const far = S.length(); if (far > 1.2) D.lerp(S.divideScalar(far), sstep(1.2, 4, far)).normalize(); this.dir[i].lerp(D, damp(8, dt)).normalize(); M.compose(P, Q.setFromUnitVectors(Z, this.dir[i]), S.setScalar(g.k * 1.25)); this.mesh.setMatrixAt(n++, M);
      }
      this.first = false;
    } else this.first = true;
    for (const d of this.darts) if (d.on) {
      d.t += dt; const g = d.aim(); if (!g || d.t > 4.5) { d.on = false; continue; } A.subVectors(g, d.p); const l = A.length(), sp = 20 + Math.min(d.t, 1) * 46; A.divideScalar(Math.max(l, 1e-3)); B.copy(d.v).normalize().lerp(A, damp(2 + d.t * 9, dt)).normalize(); d.v.copy(B).multiplyScalar(sp); d.p.addScaledVector(d.v, dt); if (d.hit(d.p, B) || l < 1) { d.on = false; continue; }
      M.compose(d.p, Q.setFromUnitVectors(Z, B), S.setScalar(1.15 * sstep(0, 0.25, d.t))); this.mesh.setMatrixAt(n++, M);
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
