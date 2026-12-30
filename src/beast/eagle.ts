import * as THREE from 'three';
import { damp, mix, sstep } from '../core/noise';
import { enchant, glow } from './skin';
import { Face, mood, type FaceSpec } from './face';
import { ease, type Pair } from './spring';
import { uTime } from '../core/shading';

const V = THREE.Vector3;
/** Nửa sải cánh, mét. Khối gốc có nửa sải bằng 1. */
export const SPAN = 4.2;
export interface EagleArt { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; /** Gương mặt: mắt biết nhìn, chớp, trừng. */ face?: FaceSpec; /** Khối đầu riêng, đã đặt đúng chỗ trên thân; cổ thân và cổ đầu cùng uốn theo gương mặt. */ head?: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial } }
/** Chỗ khớp dọc cánh, tính theo phần nửa sải: vai, khuỷu, cổ cánh. */
const HINGE = [0.115, 0.42, 0.72];
/** Đuôi bắt đầu từ đây (z, theo phần nửa sải), và khớp đuôi. */
const TAIL = -0.20;

/** Gắn trọng số xương theo vị trí: cánh ba khớp mỗi bên, một khớp đuôi, còn lại là thân. */
function rig(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), a = Math.abs(x), z = p.getZ(i), side = x > 0 ? 1 : 4, tail = sstep(TAIL + 0.03, TAIL - 0.07, z) * (1 - sstep(0.30, 0.36, a)), wing = 1 - sstep(TAIL + 0.04, TAIL - 0.05, z) * (1 - sstep(0.22, 0.30, a));
    const w1 = sstep(HINGE[0] - 0.05, HINGE[0] + 0.06, a) * wing, w2 = sstep(HINGE[1] - 0.08, HINGE[1] + 0.08, a), w3 = sstep(HINGE[2] - 0.08, HINGE[2] + 0.08, a);
    const W = [[0, (1 - w1) * (1 - tail)], [7, (1 - w1) * tail], [side, w1 * (1 - w2)], [side + 1, w1 * w2 * (1 - w3)], [side + 2, w1 * w2 * w3]].sort((q, r) => r[1] - q[1]).slice(0, 4), s = W.reduce((q, r) => q + r[1], 0);
    W.forEach(([b, w], j) => { si[i * 4 + j] = b; sw[i * 4 + j] = w / s; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
}

/** Lông đuôi dài trôi thành sóng phía sau, đầu lông cánh rung trong gió: thêm vào chất liệu (sau `enchant`). `u` = (biên độ đuôi, nhịp sóng, độ rung đầu cánh). */
function flow<T extends THREE.MeshStandardMaterial>(m: T, u: { value: THREE.Vector3 }): T {
  const old = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => {
    old.call(m, s, r); s.uniforms.uFlow = u; s.uniforms.uFlowT = uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uFlow; uniform float uFlowT;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float tl = max(0.0, ${TAIL.toFixed(2)} - position.z), k = tl * tl * uFlow.x, ph = uFlowT * uFlow.y - tl * 6.5 + position.x * 4.0; transformed.y += sin(ph) * k; transformed.x += cos(ph * 0.83 + 1.7) * k * 0.55;
        float tip = max(0.0, abs(position.x) - 0.55); transformed.y += sin(uFlowT * 14.0 + position.x * 23.0 + position.z * 11.0) * tip * tip * uFlow.z; }`);
  };
  m.customProgramCacheKey = () => `flow-${key()}`; return m;
}

/** Tư thế bay muốn có: `beat` đập cánh mạnh cỡ nào, `rate` nhịp đập, `fold` cụp cánh ra sau, `rear` ngửa người đập cánh tại chỗ. */
export interface Wing { beat: number; rate: number; fold: number; rear: number }

export class Eagle {
  group = new THREE.Group(); glow = glow(); wing: Wing = { beat: 0.3, rate: 5, fold: 0, rear: 0 }; private now: Wing = { ...this.wing };
  /** Tâm trạng báo cho gương mặt: ai nuôi con chim này thì đặt `joy`, `look`, `rest`. */ feel = mood(); /** Đang cất tiếng to cỡ nào (0 tới 1): mỏ há theo. */ call = 0; private eyes: Face | null = null; private mesh: THREE.SkinnedMesh;
  private uFlow = { value: new V(0.14, 5, 0.03) }; private wS: Record<keyof Wing, Pair> = { beat: [0.3, 0], rate: [5, 0], fold: [0, 0], rear: [0, 0] }; private av = 0; private born = false; private lastP = new V(); private v = 0; private t = Math.random() * 9;
  private bones: THREE.Bone[] = []; private ph = Math.random() * 6; private bank = 0; private face = new THREE.Quaternion(); private was = new V(0, 0, 1);
  constructor(art: EagleArt, private span = SPAN) {
    if (!art.geo.getAttribute('skinIndex')) rig(art.geo);
    const B = this.bones, add = (p: THREE.Object3D | null, x: number, z = 0) => { const b = new THREE.Bone(); b.position.set(x, 0, z); p?.add(b); B.push(b); return b; };
    const root = add(null, 0); for (const s of [1, -1]) { let p = root, at = 0; for (const h of HINGE) { p = add(p, s * (h - at)); at = h; } } add(root, 0, TAIL);
    const skin = flow(enchant(art.mat.clone(), this.glow, 'vec3(1.8, 0.55, 0.12)'), this.uFlow); if (art.face) { this.eyes = new Face(art.face); this.eyes.dress(skin); }
    const m = this.mesh = new THREE.SkinnedMesh(art.geo, skin); m.add(root); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(B)); m.scale.setScalar(span); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new V(), 1.5); this.group.add(m);
    if (art.head && this.eyes) { const h = new THREE.Mesh(art.head.geo, this.eyes.dress(enchant(art.head.mat.clone(), this.glow, 'vec3(0.5, 1.6, 1.8)'))); h.castShadow = h.receiveShadow = true; m.add(h); }
  }
  /** Chỗ mỏ trong thế giới (theo khối gốc: `y`, `z`). */
  beak(out: THREE.Vector3, y = 0.20, z = 0.36) { return out.set(0, y, z).multiplyScalar(this.span).applyQuaternion(this.group.quaternion).add(this.group.position); }
  /** `dir`: hướng thân; `spin`: đang rơi xoáy. */
  pose(dt: number, pos: THREE.Vector3, dir: THREE.Vector3, spin = 0) {
    const w = this.now, jump = !this.born || this.lastP.distanceToSquared(pos) > 100; for (const q of Object.keys(w) as (keyof Wing)[]) w[q] = ease(this.wS[q], this.wing[q], q === 'rate' ? 0.3 : 0.2, dt); this.ph += dt * w.rate; this.t += dt; const s = Math.sin(this.ph), B = this.bones;
    // hướng thân đổi có đà: không khựng khi đổi ý giữa chừng
    const d0 = dir.clone().normalize(), d = this.was.clone(); if (jump) { this.born = true; d.copy(d0); this.was.copy(d0); this.av = 0; this.v = 0; } else this.v = mix(this.v, this.lastP.distanceTo(pos) / Math.max(dt, 1e-3), damp(4, dt)); this.lastP.copy(pos);
    { const a = d.angleTo(d0); this.av = mix(this.av, Math.min(a * 9, 6.5), damp(12, dt)); if (a > 1e-4) { const x = new V().crossVectors(d, d0); if (x.lengthSq() < 1e-3) x.set(0, 1, 0); d.applyAxisAngle(x.normalize(), Math.min(a, this.av * dt)).normalize(); } } // quay theo cung tròn, có trần tốc độ, nên quay ngoắt cũng thành một vòng liệng
    const turn = (this.was.x * d.z - this.was.z * d.x) / Math.max(dt, 1e-3); this.was.copy(d); this.bank = mix(this.bank, Math.max(-1.1, Math.min(1.1, turn * 0.75)), damp(3.5, dt));
    { const k = Math.min(1, this.v / 30), glide = 1 - Math.min(1, w.beat * 1.6); this.uFlow.value.set(0.11 + 0.10 * k + 0.05 * w.beat, 3.5 + 6 * k + 2.5 * w.beat, 0.012 + 0.05 * k * glide); } // bay càng nhanh lông đuôi càng trôi dài, đầu cánh càng rung
    const back = new V(0, 1, 0).multiplyScalar(w.rear), f = d.clone().multiplyScalar(1 - w.rear * 0.55).add(back).normalize(), up = new V(0, 1, 0).addScaledVector(d, -w.rear * 1.4), x = new V().crossVectors(up, f); if (x.lengthSq() < 1e-3) x.set(1, 0, 0); x.normalize(); up.crossVectors(f, x);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, f)).multiply(new THREE.Quaternion().setFromAxisAngle(new V(0, 0, 1), this.bank + spin)); this.face.slerp(q, spin || jump ? 1 : damp(16, dt));
    this.group.position.copy(pos).addScaledVector(up, -s * 0.16 * w.beat * this.span * 0.4); this.group.quaternion.copy(this.face);
    const glide = (1 - Math.min(1, w.beat * 1.6)) * (1 - w.fold), sway = Math.sin(this.t * 0.83) * 0.035 + Math.sin(this.t * 2.1 + 1) * 0.012; // lúc lượn: đầu cánh vểnh lên đón gió, hai cánh khẽ chỉnh lệch nhau
    const lag = (o: number) => Math.sin(this.ph - o), open = 1 - w.fold; // cánh ngoài đi sau cánh trong một nhịp, nên cánh mềm như thật
    for (const [i, e] of [[1, 1], [4, -1]]) {
      B[i].rotation.set(-0.12 * w.beat * Math.cos(this.ph), e * (w.fold * 0.75 + 0.04 * w.beat * s), e * ((0.10 + s * 0.85 * w.beat) * open + 0.12 * w.fold), 'ZYX');
      B[i + 1].rotation.set(0, e * w.fold * -0.35, e * ((-0.02 + lag(0.85) * 0.55 * w.beat) * open - 0.05), 'ZYX'); B[i + 2].rotation.set(0, e * w.fold * 0.85, e * ((0.10 + lag(1.6) * 0.62 * w.beat) * open + glide * (0.10 + e * sway)), 'ZYX');
    }
    B[7].rotation.set(0.10 + w.rear * 0.55 + lag(2) * 0.07 * w.beat, -this.bank * 0.18, this.bank * 0.25 + glide * sway * 0.8); // đuôi làm bánh lái: vặn theo khúc lượn
    if (this.eyes) { const M = this.feel, g = this.glow; M.rage = g.uRage.value; M.roar = this.call; M.hit = Math.min(1, g.uHit.value); M.dead = g.uDie.value; this.eyes.update(dt, this.mesh, M); }
  }
}
