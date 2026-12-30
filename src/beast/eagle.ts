import * as THREE from 'three';
import { damp, mix, sstep } from '../core/noise';
import { enchant, glow } from './skin';

const V = THREE.Vector3;
/** Nửa sải cánh, mét. Khối gốc có nửa sải bằng 1. */
export const SPAN = 4.2;
export interface EagleArt { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }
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

/** Tư thế bay muốn có: `beat` đập cánh mạnh cỡ nào, `rate` nhịp đập, `fold` cụp cánh ra sau, `rear` ngửa người đập cánh tại chỗ. */
export interface Wing { beat: number; rate: number; fold: number; rear: number }

export class Eagle {
  group = new THREE.Group(); glow = glow(); wing: Wing = { beat: 0.3, rate: 5, fold: 0, rear: 0 }; private now: Wing = { ...this.wing };
  private bones: THREE.Bone[] = []; private ph = Math.random() * 6; private bank = 0; private face = new THREE.Quaternion(); private was = new V(0, 0, 1);
  constructor(art: EagleArt, private span = SPAN) {
    if (!art.geo.getAttribute('skinIndex')) rig(art.geo);
    const B = this.bones, add = (p: THREE.Object3D | null, x: number, z = 0) => { const b = new THREE.Bone(); b.position.set(x, 0, z); p?.add(b); B.push(b); return b; };
    const root = add(null, 0); for (const s of [1, -1]) { let p = root, at = 0; for (const h of HINGE) { p = add(p, s * (h - at)); at = h; } } add(root, 0, TAIL);
    const m = new THREE.SkinnedMesh(art.geo, enchant(art.mat.clone(), this.glow, 'vec3(1.8, 0.55, 0.12)')); m.add(root); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(B)); m.scale.setScalar(span); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new V(), 1.5); this.group.add(m);
  }
  /** `dir`: hướng thân; `spin`: đang rơi xoáy. */
  pose(dt: number, pos: THREE.Vector3, dir: THREE.Vector3, spin = 0) {
    const w = this.now, k = damp(6, dt); for (const q of Object.keys(w) as (keyof Wing)[]) w[q] = mix(w[q], this.wing[q], k); this.ph += dt * w.rate; const s = Math.sin(this.ph), B = this.bones;
    const d = dir.clone().normalize(), turn = (this.was.x * d.z - this.was.z * d.x) / Math.max(dt, 1e-3); this.was.copy(d); this.bank = mix(this.bank, Math.max(-1.1, Math.min(1.1, turn * 0.75)), damp(3.5, dt));
    const back = new V(0, 1, 0).multiplyScalar(w.rear), f = d.clone().multiplyScalar(1 - w.rear * 0.55).add(back).normalize(), up = new V(0, 1, 0).addScaledVector(d, -w.rear * 1.4), x = new V().crossVectors(up, f); if (x.lengthSq() < 1e-3) x.set(1, 0, 0); x.normalize(); up.crossVectors(f, x);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, f)).multiply(new THREE.Quaternion().setFromAxisAngle(new V(0, 0, 1), this.bank + spin)); this.face.slerp(q, spin ? 1 : damp(9, dt));
    this.group.position.copy(pos).addScaledVector(up, -s * 0.16 * w.beat * this.span * 0.4); this.group.quaternion.copy(this.face);
    const lag = (o: number) => Math.sin(this.ph - o), open = 1 - w.fold; // cánh ngoài đi sau cánh trong một nhịp, nên cánh mềm như thật
    for (const [i, e] of [[1, 1], [4, -1]]) {
      B[i].rotation.set(-0.12 * w.beat * Math.cos(this.ph), e * (w.fold * 0.75 + 0.04 * w.beat * s), e * ((0.10 + s * 0.85 * w.beat) * open + 0.12 * w.fold), 'ZYX');
      B[i + 1].rotation.set(0, e * w.fold * -0.35, e * ((-0.02 + lag(0.85) * 0.55 * w.beat) * open - 0.05), 'ZYX'); B[i + 2].rotation.set(0, e * w.fold * 0.85, e * ((0.10 + lag(1.6) * 0.62 * w.beat) * open), 'ZYX');
    }
    B[7].rotation.set(0.10 + w.rear * 0.55 + lag(2) * 0.07 * w.beat, 0, this.bank * 0.25);
  }
}
