import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';

/** Năm thế chưởng. Mỗi thế là vài mốc tư thế tay; tay bám mốc bằng lò xo nên chiêu nọ nối chiêu kia không khựng. */
const V = THREE.Vector3;
export type PalmKind = 1 | 2 | 3 | 4 | 5;
export const PALMS: Record<PalmKind, { name: string; hit: number; dur: number; next: number; qi: number; slow: number }> = {
  1: { name: 'Thôi Vân', hit: 0.17, dur: 0.56, next: 0.27, qi: 2, slow: 0.35 },
  2: { name: 'Phất Liễu', hit: 0.17, dur: 0.60, next: 0.29, qi: 2, slow: 0.35 },
  3: { name: 'Song Hạc Chưởng', hit: 0.33, dur: 0.92, next: 0.62, qi: 5, slow: 0.15 },
  4: { name: 'Hồi Phong Chưởng', hit: 0.24, dur: 0.86, next: 0.6, qi: 10, slow: 0.3 },
  5: { name: 'Phá Vân Chưởng', hit: 0.74, dur: 1.45, next: 1.2, qi: 22, slow: 0.06 },
};

type N3 = [number, number, number];
/** p: vị trí cổ tay tính từ giữa hai vai; f: hướng ngón; n: hướng lòng bàn tay. x dương là bên trái người. */
interface Hand { p: N3; f: N3; n: N3 }
interface Mark { t: number; L: Hand; R: Hand; turn: number; lean: number; sink: number; step: number }
const H = (p: N3, f: N3, n: N3): Hand => ({ p, f, n });
const push = (s: number, x: number, y: number, z = 0.53) => H([s * x, y, z], [-s * 0.22, 0.95, 0.1], [0, 0.05, 1]);
const waist = (s: number, z = -0.02) => H([s * 0.24, -0.31, z], [-s * 0.15, 0, 1], [0, 1, 0.1]);
const guard = (s: number) => H([s * 0.09, -0.10, 0.33], [-s * 0.45, 0.85, 0.25], [-s * 0.7, 0, 0.7]);
const M = (t: number, L: Hand, R: Hand, turn: number, lean: number, sink: number, step: number): Mark => ({ t, L, R, turn, lean, sink, step });
const ball = (a: number, z: number): [Hand, Hand] => {
  const c = Math.cos(a), s = Math.sin(a);
  return [H([0.15 * c, -0.24 - 0.13 * s, z + 0.05 * s], [-0.8 * s - 0.2, 0.1, 0.6], [-c, s, 0]), H([-0.15 * c, -0.24 + 0.13 * s, z - 0.05 * s], [0.8 * s + 0.2, 0.1, 0.6], [c, -s, 0])];
};
const MARKS: Record<PalmKind, Mark[]> = {
  1: [M(0, waist(1, -0.10), guard(-1), 0.42, 0.02, 0.10, 0.4), M(0.10, push(1, 0.02, 0.0), waist(-1), -0.50, 0.12, 0.17, 1), M(0.36, push(1, 0.03, -0.01, 0.50), waist(-1), -0.42, 0.10, 0.15, 1)],
  2: [M(0, guard(1), H([-0.30, -0.36, -0.06], [0, -0.2, 1], [0, 1, 0]), -0.45, 0.10, 0.18, 0.75), M(0.10, waist(1), push(-1, 0.0, 0.10), 0.52, 0.02, 0.12, 0.55), M(0.38, waist(1), push(-1, 0.02, 0.07, 0.50), 0.44, 0.02, 0.12, 0.55)],
  3: [M(0, H([0.44, 0.16, 0.22], [0.5, 0.8, 0.2], [0.3, 0, 1]), H([-0.44, 0.16, 0.22], [-0.5, 0.8, 0.2], [-0.3, 0, 1]), 0, -0.10, 0.03, 0.35), M(0.13, waist(1, -0.04), waist(-1, -0.04), 0, 0.02, 0.18, 0.6), M(0.25, push(1, 0.11, 0, 0.53), push(-1, 0.11, 0, 0.53), 0, 0.17, 0.20, 1), M(0.62, push(1, 0.12, -0.01, 0.50), push(-1, 0.12, -0.01, 0.50), 0, 0.13, 0.18, 1)],
  4: [M(0, H([-0.10, -0.12, 0.30], [-0.9, 0.2, 0.3], [0, -1, 0.2]), H([0.08, -0.26, 0.30], [0.9, 0, 0.3], [0, 1, 0]), 0.3, 0.10, 0.18, 0), M(0.13, H([0.56, 0.04, 0.12], [0.45, 0.85, 0.1], [0.95, 0, 0.3]), H([-0.52, -0.10, -0.12], [-0.45, 0.8, 0], [-0.95, 0, -0.2]), -0.1, 0, 0.12, 0), M(0.56, H([0.50, -0.02, 0.18], [0.45, 0.85, 0.2], [0.9, 0, 0.4]), H([-0.50, -0.06, 0.10], [-0.45, 0.85, 0.2], [-0.9, 0, 0.4]), 0, 0, 0.08, 0)],
  5: [M(0, ...ball(0.2, 0.30), 0.15, 0, 0.10, 0.2), M(0.62, waist(1, -0.09), waist(-1, -0.09), 0, -0.08, 0.22, 0.5), M(0.70, push(1, 0.08, 0.02, 0.54), push(-1, 0.08, 0.02, 0.54), 0, 0.24, 0.22, 1), M(1.16, push(1, 0.09, 0, 0.51), push(-1, 0.09, 0, 0.51), 0, 0.18, 0.20, 1)],
};
/** Lúc tụ khí của thế thứ năm: hai tay ôm cầu xoay tròn. */
const gathering = (k: PalmKind, t: number) => k === 5 && t < 0.62;
const POLE: N3 = [0.75, -0.65, -0.35], UP = 0.27, FORE = 0.27;
const basis = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));

const flip = (q: THREE.Quaternion) => q.set(-q.x, -q.y, -q.z, -q.w);
/** Nội suy góc xoay đúng theo chiều của hai đầu, không tự nhảy sang đường ngắn như `slerp`. */
function arc(p: THREE.Quaternion, q: THREE.Quaternion, w: number) {
  const t = Math.acos(clamp(p.dot(q), -0.999, 1)), s = Math.sin(t), a = s < 1e-3 ? 1 - w : Math.sin((1 - w) * t) / s, b = s < 1e-3 ? w : Math.sin(w * t) / s;
  return p.set(p.x * a + q.x * b, p.y * a + q.y * b, p.z * a + q.z * b, p.w * a + q.w * b).normalize();
}
/** Pha khớp `o` sang `q`: hai đầu luôn nối tiếp khung trước nên lệch quá nửa vòng cũng không lật chiều giữa chừng; đã vào hẳn thế chưởng thì chọn lại lối ngắn cho lúc buông tay. */
class Bind {
  private a = new THREE.Quaternion(); private b = new THREE.Quaternion();
  to(o: THREE.Object3D, q: THREE.Quaternion, w: number, fresh: boolean) { const p = o.quaternion; if (!fresh && p.dot(this.a) < 0) flip(p); if (q.dot(fresh ? p : this.b) < 0) flip(q); if (w > 0.98 && p.dot(q) < 0) flip(p); this.a.copy(p); this.b.copy(q); arc(p, q, w); }
}
/** Hướng bàn tay từ hướng ngón và lòng bàn tay. */
const facing = (s: number, h: Hand) => { const y = new V(...h.f).normalize().negate(), x = new V(...h.n).multiplyScalar(-s); x.addScaledVector(y, -x.dot(y)).normalize(); return basis(x, y, new V().crossVectors(x, y)); };
/** Xoay dần tới `to`. Ngửa ở eo rồi dựng lên đẩy là nửa vòng, hai lối đều dài như nhau: chọn lối lòng bàn tay quay vào trong, đúng chiều vặn của cẳng tay. */
function roll(q: THREE.Quaternion, to: THREE.Quaternion, k: number) {
  const d = q.dot(to), out = (e: number) => ((q.y + e * to.y) ** 2 + (q.z + e * to.z) ** 2) / (2 + 2 * e * d), e = Math.abs(d) < 0.35 ? (out(1) < out(-1) ? 1 : -1) : d < 0 ? -1 : 1; if (e < 0) flip(q); arc(q, to, k);
}
class HandState { p = new V(); v = new V(); q = new THREE.Quaternion(); g = new THREE.Quaternion(); arm = new Bind(); hand = new Bind(); }

export class PalmPose {
  w = 0; turn = 0; lean = 0; sink = 0; step = 0; private w1 = 0; private fresh = true; private L = new HandState(); private R = new HandState(); private frame = new THREE.Quaternion();
  /** Điểm giữa hai lòng bàn tay, để đặt hiệu ứng. */
  mid = new V();

  /** `rush`: người đang lộn hay lướt thì buông tay khỏi thế chưởng cho nhanh. */
  update(dt: number, k: PalmKind | 0, t: number, rush = false) {
    const on = k !== 0 && t < PALMS[k].dur - 0.22, q = damp(on ? 46 : rush ? 22 : 13, dt); if (!this.w) this.fresh = true; // lọc hai lần: vào thế và buông tay đều khởi động êm
    this.w1 = mix(this.w1, on ? 1 : 0, q); this.w = mix(this.w, this.w1, q); if (!on && this.w < 0.003) this.w = this.w1 = 0;
    let m: Mark | null = null;
    if (k) { for (const q of MARKS[k]) if (t >= q.t) m = q; }
    if (m && gathering(k as PalmKind, t)) { const [L, R] = ball(0.2 + t * 7.5, 0.30 - t * 0.12); m = { ...m, L, R, turn: Math.sin(t * 7) * 0.18, sink: 0.10 + t * 0.16 }; }
    const fresh = this.w < 0.12, r = damp(24, dt), r2 = damp(40, dt), slow = damp(15, dt), a = m ?? { turn: 0, lean: 0, sink: 0, step: 0 };
    this.turn = mix(this.turn, a.turn, r); this.lean = mix(this.lean, a.lean, slow); this.sink = mix(this.sink, a.sink, slow); this.step = mix(this.step, a.step, damp(12, dt));
    if (m) for (const [s, h] of [[this.L, m.L], [this.R, m.R]] as [HandState, Hand][]) {
      const g = new V(...h.p), to = facing(s === this.L ? 1 : -1, h); if (fresh) { s.p.copy(g); s.v.set(0, 0, 0); s.q.copy(s.g.copy(to)); continue; }
      const f = 34, z = 0.78; s.v.addScaledVector(g.sub(s.p), f * f * dt).divideScalar(1 + 2 * z * f * dt); s.p.addScaledVector(s.v, dt);
      roll(s.g, to, r2); roll(s.q, s.g, r2);
    }
  }

  /** Đặt hai cánh tay theo mốc; gọi sau khi thân đã có tư thế và ma trận đã cập nhật. */
  apply(yaw: number, aim: number, spine: THREE.Object3D, arms: [THREE.Object3D, THREE.Object3D, THREE.Object3D][]) {
    if (!this.w) return;
    this.frame.setFromEuler(new THREE.Euler(-aim * 0.8, yaw, 0, 'YXZ'));
    const sq = spine.getWorldQuaternion(new THREE.Quaternion()), inv = sq.clone().invert(), c = spine.localToWorld(new V(0, 0.368, 0));
    arms.forEach(([a, e, h], i) => {
      const s = i ? -1 : 1, st = i ? this.R : this.L, toSpine = (v: THREE.Vector3) => v.applyQuaternion(this.frame).applyQuaternion(inv);
      const t = st.p.clone().applyQuaternion(this.frame).add(c); spine.worldToLocal(t).sub(a.position);
      const d = clamp(t.length(), 0.12, UP + FORE - 0.004), T = t.normalize(), flex = Math.PI - Math.acos(clamp((UP * UP + FORE * FORE - d * d) / (2 * UP * FORE), -1, 1));
      const pole = toSpine(new V(s * POLE[0], POLE[1], POLE[2])); pole.addScaledVector(T, -pole.dot(T)).normalize();
      const u = new V(0, -UP - FORE * Math.cos(flex), FORE * Math.sin(flex)).normalize(), X = new V(1, 0, 0);
      const q = basis(new V().crossVectors(T, pole), T, pole).multiply(basis(X, u, new V().crossVectors(X, u)).invert());
      st.arm.to(a, q, this.w, this.fresh); e.rotation.x = mix(e.rotation.x, -flex, this.w);
      st.hand.to(h, a.quaternion.clone().multiply(e.quaternion).invert().multiply(inv).multiply(this.frame).multiply(st.q), this.w, this.fresh);
    });
    this.fresh = false;
    spine.updateMatrixWorld(true); const p = new V(); arms[0][2].localToWorld(this.mid.set(0, -0.05, 0)); arms[1][2].localToWorld(p.set(0, -0.05, 0)); this.mid.lerp(p, 0.5);
  }
  get stance() { return this.step * sstep(0, 1, this.w); }
}
