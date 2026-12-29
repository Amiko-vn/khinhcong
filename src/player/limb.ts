import * as THREE from 'three';
import { clamp } from '../core/noise';

/**
 * Cánh tay người vặn đều dọc theo chiều dài: da sát vai gần như đứng yên, càng xuống khuỷu càng xoay theo; cẳng tay cũng vậy, sát khuỷu đứng yên, tới cổ tay mới xoay hết.
 * Nếu cả góc vặn dồn vào một khớp thì ống tay thắt nhỏ lại như vỏ kẹo. Ở đây mỗi đoạn tay có thêm vài đốt xương phụ, mỗi đốt chỉ xoay một phần.
 */
const N = 3, Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), D = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), S = new THREE.Quaternion();
/** Góc xoay quanh trục dọc của khúc xương. */
export const twist = (q: THREE.Quaternion) => 2 * Math.atan2(q.y, q.w), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Góc `raw` viết sao cho liền với khung trước, để tay xoay quá nửa vòng cũng không bật ngược. */
const near = (raw: number, last: number) => { const a = last + wrap(raw - last); return Math.abs(a) > 3.6 ? wrap(raw) : a; };
interface Side { a: THREE.Object3D; e: THREE.Object3D; h: THREE.Object3D; up: THREE.Object3D[]; fore: THREE.Object3D[]; dir: THREE.Vector3; base: THREE.Quaternion; tau: number; psi: number }

export class Limbs {
  private sides: Side[] = [];
  constructor(meshes: THREE.SkinnedMesh[], chest: THREE.Object3D, arms: [THREE.Object3D, THREE.Object3D, THREE.Object3D][]) {
    const sk = meshes[0].skeleton, inv = [...sk.boneInverses], p = new THREE.Vector3(), split: { from: number; to: number[]; inv: THREE.Matrix4; at: (y: number) => number }[] = [];
    for (const [a, e, h] of arms) {
      const ia = sk.bones.indexOf(a as THREE.Bone), ie = sk.bones.indexOf(e as THREE.Bone), base = new THREE.Quaternion().setFromRotationMatrix(inv[ia].clone().invert());
      const make = (of: number) => Array.from({ length: N + 1 }, () => { const o = new THREE.Object3D(); chest.add(o); sk.bones.push(o as THREE.Bone); inv.push(inv[of].clone()); return o; }), up = make(ia), fore = make(ie), id = (o: THREE.Object3D) => sk.bones.indexOf(o as THREE.Bone);
      split.push({ from: ia, to: up.map(id), inv: inv[ia], at: y => clamp((-y - 0.015) / 0.185, 0, 1) }, { from: ie, to: fore.map(id), inv: inv[ie], at: y => clamp((-y - 0.045) / 0.195, 0, 1) });
      this.sides.push({ a, e, h, up, fore, dir: new THREE.Vector3(0, -1, 0).applyQuaternion(base), base, tau: 0, psi: 0 });
    }
    sk.boneInverses = inv; sk.init(); const done = new Set<unknown>();
    for (const { geometry: { attributes: { position: P, skinIndex: I, skinWeight: W } } } of meshes) {
      if (done.has(W)) continue; done.add(W);
      for (let i = 0; i < P.count; i++) for (const s of split) for (let k = 0; k < 4; k++) {
        const w = W.getComponent(i, k); if (I.getComponent(i, k) !== s.from || w < 0.002) continue;
        const f = s.at(p.fromBufferAttribute(P, i).applyMatrix4(s.inv).y) * N, j = Math.min(N - 1, Math.floor(f)), t = f - j; I.setComponent(i, k, s.to[t > 0.99 ? j + 1 : j]); if (t < 0.01 || t > 0.99) break;
        let m = k ? 0 : 1; for (let q = 0; q < 4; q++) if (q !== k && W.getComponent(i, q) < W.getComponent(i, m)) m = q; // ô nhẹ nhất nhường chỗ cho đốt kế bên
        const lost = W.getComponent(i, m); I.setComponent(i, m, s.to[j + 1]); W.setComponent(i, m, (w + lost) * t); W.setComponent(i, k, (w + lost) * (1 - t)); break;
      }
    }
  }
  /** Gọi sau khi tay đã vào vị trí cuối cùng của khung hình này. */
  update() {
    for (const s of this.sides) {
      const { a, e, h, up, fore } = s; D.set(0, -1, 0).applyQuaternion(a.quaternion); Q.setFromUnitVectors(s.dir, D).multiply(s.base); // hướng bắp tay khi chưa vặn: đi thẳng từ dáng gốc tới
      s.tau = near(twist(R.copy(Q).invert().multiply(a.quaternion)), s.tau); up.forEach((b, i) => { b.position.copy(a.position); b.quaternion.copy(Q).multiply(R.setFromAxisAngle(Y, s.tau * i / N)); });
      S.setFromAxisAngle(X, e.rotation.x); s.psi = near(twist(R.copy(S).invert().multiply(e.quaternion).multiply(h.quaternion)), s.psi); Q.copy(a.quaternion).multiply(S); D.copy(e.position).applyQuaternion(a.quaternion).add(a.position);
      fore.forEach((b, i) => { b.position.copy(D); b.quaternion.copy(Q).multiply(R.setFromAxisAngle(Y, s.psi * i / N)); });
    }
  }
}
