import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';

/** Năm thế chưởng. Mỗi thế là vài mốc tư thế nối nhau bằng một đường cong trơn: tay vòng qua mốc chứ không dừng ở từng mốc; hông xoay trước, vai theo, tay đi sau cùng. */
const V = THREE.Vector3;
export type PalmKind = 1 | 2 | 3 | 4 | 5;
export const PALMS: Record<PalmKind, { name: string; hit: number; dur: number; next: number; qi: number; slow: number }> = {
  1: { name: 'Thôi Vân', hit: 0.19, dur: 0.58, next: 0.28, qi: 2, slow: 0.35 },
  2: { name: 'Phất Liễu', hit: 0.19, dur: 0.62, next: 0.30, qi: 2, slow: 0.35 },
  3: { name: 'Song Hạc Chưởng', hit: 0.37, dur: 0.96, next: 0.66, qi: 5, slow: 0.15 },
  4: { name: 'Hồi Phong Chưởng', hit: 0.24, dur: 0.86, next: 0.6, qi: 10, slow: 0.3 },
  5: { name: 'Phá Vân Chưởng', hit: 0.74, dur: 1.45, next: 1.2, qi: 22, slow: 0.06 },
};

type N3 = [number, number, number];
/** p: vị trí cổ tay tính từ giữa hai vai; f: hướng ngón; n: hướng lòng bàn tay. x dương là bên trái người. */
interface Hand { p: N3; f: N3; n: N3 }
/** `t`: lúc tới mốc; `stop`: tay đẩy hết tầm, dừng ở đó. */
interface Mark { t: number; L: Hand; R: Hand; turn: number; lean: number; sink: number; step: number; stop: boolean }
const H = (p: N3, f: N3, n: N3): Hand => ({ p, f, n });
const push = (s: number, x: number, y: number, z = 0.53) => H([s * x, y, z], [-s * 0.22, 0.95, 0.1], [0, 0.05, 1]);
const waist = (s: number, z = -0.02) => H([s * 0.24, -0.31, z], [-s * 0.15, 0, 1], [0, 1, 0.1]);
const guard = (s: number) => H([s * 0.09, -0.10, 0.33], [-s * 0.45, 0.85, 0.25], [-s * 0.7, 0, 0.7]);
const M = (t: number, L: Hand, R: Hand, turn: number, lean: number, sink: number, step: number, stop = false): Mark => ({ t, L, R, turn, lean, sink, step, stop });
/** Hai tay ôm cầu khí mà vần: `a` từ âm sang dương là tay trái từ trên vòng qua bên trái xuống dưới, tay phải ngược lại, nên hai tay không bắt chéo. */
const ball = (a: number, z: number): [Hand, Hand] => {
  const c = Math.cos(a), s = Math.sin(a);
  return [H([0.15 * c, -0.24 - 0.13 * s, z + 0.05 * s], [-0.8 * s - 0.2, 0.1, 0.6], [-c, s, 0]), H([-0.15 * c, -0.24 + 0.13 * s, z - 0.05 * s], [0.8 * s + 0.2, 0.1, 0.6], [c, -s, 0])];
};
const wide = (s: number, y: number, z: number) => H([s * 0.44, y, z], [s * 0.5, 0.8, 0.2], [s * 0.3, 0, 1]);
const MARKS: Record<PalmKind, Mark[]> = {
  1: [M(0, waist(1, -0.06), guard(-1), 0.34, 0.02, 0.08, 0.4), M(0.07, waist(1, -0.11), guard(-1), 0.42, 0.02, 0.11, 0.5), M(0.205, push(1, 0.02, 0.0), waist(-1), -0.50, 0.12, 0.17, 1, true), M(0.46, push(1, 0.03, -0.01, 0.50), waist(-1), -0.42, 0.10, 0.15, 1)],
  2: [M(0, guard(1), H([-0.28, -0.35, -0.04], [0, -0.2, 1], [0, 1, 0]), -0.38, 0.09, 0.17, 0.8), M(0.07, guard(1), H([-0.30, -0.36, -0.08], [0, -0.2, 1], [0, 1, 0]), -0.45, 0.08, 0.18, 0.75), M(0.205, waist(1), push(-1, 0.0, 0.10), 0.52, 0.03, 0.12, 0.55, true), M(0.48, waist(1), push(-1, 0.02, 0.07, 0.50), 0.44, 0.02, 0.12, 0.55)],
  3: [M(0, wide(1, 0.08, 0.20), wide(-1, 0.08, 0.20), 0, -0.05, 0.05, 0.35), M(0.10, wide(1, 0.14, 0.16), wide(-1, 0.14, 0.16), 0, -0.10, 0.03, 0.35), M(0.24, waist(1, -0.06), waist(-1, -0.06), 0, 0.0, 0.17, 0.6), M(0.385, push(1, 0.11, 0, 0.53), push(-1, 0.11, 0, 0.53), 0, 0.17, 0.20, 1, true), M(0.74, push(1, 0.12, -0.01, 0.50), push(-1, 0.12, -0.01, 0.50), 0, 0.13, 0.18, 1)],
  4: [M(0, H([-0.08, -0.12, 0.31], [-0.9, 0.2, 0.3], [0, -1, 0.2]), H([0.07, -0.25, 0.31], [0.9, 0, 0.3], [0, 1, 0]), 0.24, 0.10, 0.16, 0), M(0.08, H([-0.10, -0.12, 0.30], [-0.9, 0.2, 0.3], [0, -1, 0.2]), H([0.08, -0.26, 0.30], [0.9, 0, 0.3], [0, 1, 0]), 0.3, 0.10, 0.18, 0), M(0.27, H([0.56, 0.04, 0.12], [0.45, 0.85, 0.1], [0.95, 0, 0.3]), H([-0.52, -0.10, -0.12], [-0.45, 0.8, 0], [-0.95, 0, -0.2]), -0.1, 0, 0.12, 0), M(0.62, H([0.50, -0.02, 0.18], [0.45, 0.85, 0.2], [0.9, 0, 0.4]), H([-0.50, -0.06, 0.10], [-0.45, 0.85, 0.2], [-0.9, 0, 0.4]), 0, 0, 0.08, 0)],
  5: [...[0, 1, 2, 3, 4, 5].map(i => M(i * 0.1, ...ball(-1.25 * Math.cos(i * 1.047), 0.30 - i * 0.012), Math.sin(i * 1.047) * 0.16, 0, 0.10 + i * 0.016, 0.2)), M(0.61, waist(1, -0.10), waist(-1, -0.10), 0, -0.08, 0.22, 0.5), M(0.755, push(1, 0.08, 0.02, 0.54), push(-1, 0.08, 0.02, 0.54), 0, 0.24, 0.22, 1, true), M(1.2, push(1, 0.09, 0, 0.51), push(-1, 0.09, 0, 0.51), 0, 0.18, 0.20, 1)],
};
/** Ba thế đầu, đứng trên đất thì cả người lao tới (m/s) ngay lúc tay bắt đầu đẩy. */
export const LUNGE = 2.4, lungeAt = (k: PalmKind) => (k <= 3 ? PALMS[k].hit - 0.13 : 9);
/** Từ chỗ tay đang ở về tới đường đi của thế mới mất bao lâu (giây). */
const JOIN: Record<PalmKind, number> = { 1: 0.18, 2: 0.18, 3: 0.24, 4: 0.20, 5: 0.34 };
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
/** Mỗi tư thế gồm 11 số: cổ tay trái, cổ tay phải, vai xoay, lưng ngả, hông hạ, bước chân, hông xoay. `AHEAD`: mỗi số chạy trước tay bao lâu (giây). */
const SIZE = 11, AHEAD = [0, 0, 0, 0, 0, 0, 0.03, 0.02, 0.03, 0.12, 0.055];
interface Key { t: number; x: number[]; v: number[]; q: THREE.Quaternion[] }
const KEYS = Object.fromEntries(Object.entries(MARKS).map(([k, L]) => {
  const x = L.map(m => [...m.L.p, ...m.R.p, m.turn, m.lean, m.sink, m.step, m.turn * 0.38]);
  // đi qua mốc với vận tốc nào: theo hai mốc kề bên; mốc đầu, mốc cuối và lúc đẩy hết tay thì dừng
  return [k, L.map((m, i): Key => ({ t: m.t, x: x[i], v: x[i].map((_, j) => (i && L[i + 1] && !m.stop ? (x[i + 1][j] - x[i - 1][j]) / (L[i + 1].t - L[i - 1].t) : 0)), q: [facing(1, m.L), facing(-1, m.R)] }))];
})) as unknown as Record<PalmKind, Key[]>;
/** Ba đường cơ bản của một quãng đi êm, gia tốc hai đầu bằng không: phần quãng đường, phần do vận tốc đầu, phần do vận tốc cuối. */
const way = (k: number) => k * k * k * (10 - 15 * k + 6 * k * k), out = (k: number) => k - k * k * k * (6 - 8 * k + 3 * k * k), into = (k: number) => k * k * k * (-4 + 7 * k - 3 * k * k);
const seat = (L: Key[], t: number) => { let i = 0; while (i < L.length - 1 && t >= L[i + 1].t) i++; return i; };
function trace(L: Key[], t: number, j: number) {
  const i = seat(L, t), a = L[i], b = L[i + 1]; if (!b) return a.x[j]; const T = b.t - a.t, k = clamp((t - a.t) / T, 0, 1);
  return a.x[j] + (b.x[j] - a.x[j]) * way(k) + a.v[j] * T * out(k) + b.v[j] * T * into(k);
}
class HandState { q = new THREE.Quaternion(); g = new THREE.Quaternion(); h = new THREE.Quaternion(); arm = new Bind(); hand = new Bind(); }

export class PalmPose {
  /** Hai tay theo thế chưởng tới đâu (0 đến 1). */
  w = 0; private ws = [0, 0, 0, 0]; private fresh = true; private grab = false; private L = new HandState(); private R = new HandState(); private frame = new THREE.Quaternion();
  /** `x`: tư thế khung này, `v`: vận tốc; `e`, `u`: lúc vào thế còn lệch đường đi bao xa, đang lệch nhanh cỡ nào. */
  private x = new Array<number>(SIZE).fill(0); private v = new Array<number>(SIZE).fill(0); private e = new Array<number>(SIZE).fill(0); private u = new Array<number>(SIZE).fill(0);
  private k: PalmKind | 0 = 0; private t = 0; private s = 0; private aim = 0; private aim1 = 0;
  /** Điểm giữa hai lòng bàn tay, để đặt hiệu ứng. */
  mid = new V();
  get turn() { return this.x[6]; } get lean() { return this.x[7]; } get sink() { return this.x[8]; } get hip() { return this.x[10]; }
  get stance() { return this.x[9] * sstep(0, 1, this.w); }

  /** `rush`: người đang lộn hay lướt thì buông tay khỏi thế chưởng cho nhanh. */
  update(dt: number, k: PalmKind | 0, t: number, rush = false) {
    const on = k !== 0 && t < PALMS[k].dur - 0.22, r = damp(on ? 75 : rush ? 44 : 26, dt), rest = !this.w; let a = on ? 1 : 0; // lọc bốn lần: vào thế và buông tay đều khởi động êm
    this.ws = this.ws.map(w => (a = mix(w, a, r))); this.w = a; if (!on && a < 0.003) { this.w = 0; this.ws.fill(0); }
    if (k && (k !== this.k || t < this.t)) { // thế mới: nối liền từ chỗ tay đang ở, đang vung nhanh cỡ nào thì đi tiếp cỡ ấy
      this.k = k; this.s = 0; this.fresh = this.grab = rest; AHEAD.forEach((a, j) => { this.e[j] = rest ? 0 : this.x[j] - trace(KEYS[k], t + a, j); this.u[j] = rest ? 0 : this.v[j]; });
    } else this.s += dt;
    if (!this.k) return; this.t = k ? t : this.t + dt; const L = KEYS[this.k], T = JOIN[this.k], c = Math.min(1, this.s / T), far = 1 - way(c), run = out(c) * T;
    for (let j = 0; j < SIZE; j++) { const x = trace(L, this.t + AHEAD[j], j) + this.e[j] * far + this.u[j] * run; this.v[j] = rest || !dt ? 0 : (x - this.x[j]) / dt; this.x[j] = x; }
    const to = L[Math.min(L.length - 1, seat(L, this.t) + 1)].q, f = damp(62, dt); [this.L, this.R].forEach((s, i) => { roll(s.g, to[i], f); roll(s.h, s.g, f); roll(s.q, s.h, f); });
  }

  /** Đặt hai cánh tay theo mốc; gọi sau khi thân đã có tư thế và ma trận đã cập nhật. */
  apply(dt: number, yaw: number, aim: number, spine: THREE.Object3D, arms: [THREE.Object3D, THREE.Object3D, THREE.Object3D][]) {
    if (!this.w) return; const x = this.x, f = damp(34, dt); if (this.grab) this.aim = this.aim1 = aim; this.aim1 = mix(this.aim1, aim, f); this.aim = mix(this.aim, this.aim1, f);
    this.frame.setFromEuler(new THREE.Euler(-this.aim * 0.8, yaw, 0, 'YXZ'));
    const sq = spine.getWorldQuaternion(new THREE.Quaternion()), inv = sq.clone().invert(), c = spine.localToWorld(new V(0, 0.368, 0)), back = this.frame.clone().invert();
    arms.forEach(([a, e, h], i) => {
      const s = i ? -1 : 1, st = i ? this.R : this.L, o = i * 3, toSpine = (v: THREE.Vector3) => v.applyQuaternion(this.frame).applyQuaternion(inv);
      if (this.grab) { // đang buông tay mà ra chiêu: xuất phát đúng từ chỗ bàn tay đang ở
        const p = h.getWorldPosition(new V()).sub(c).applyQuaternion(back); [p.x, p.y, p.z].forEach((y, j) => { this.e[o + j] = y - x[o + j]; x[o + j] = y; }); h.getWorldQuaternion(st.q).premultiply(back); st.g.copy(st.q); st.h.copy(st.q);
      }
      const t = new V(x[o], x[o + 1], x[o + 2]).applyQuaternion(this.frame).add(c); spine.worldToLocal(t).sub(a.position);
      const l = Math.max(0.12, t.length()), d = l > 0.49 ? 0.49 + 0.046 * Math.tanh((l - 0.49) / 0.046) : l /* gần thẳng tay thì chậm dần, không khựng */, T = t.normalize(), flex = Math.PI - Math.acos(clamp((UP * UP + FORE * FORE - d * d) / (2 * UP * FORE), -1, 1));
      const pole = toSpine(new V(s * POLE[0], POLE[1], POLE[2])); pole.addScaledVector(T, -pole.dot(T)).normalize();
      const u = new V(0, -UP - FORE * Math.cos(flex), FORE * Math.sin(flex)).normalize(), X = new V(1, 0, 0);
      const q = basis(new V().crossVectors(T, pole), T, pole).multiply(basis(X, u, new V().crossVectors(X, u)).invert());
      st.arm.to(a, q, this.w, this.fresh); e.rotation.x = mix(e.rotation.x, -flex, this.w);
      st.hand.to(h, a.quaternion.clone().multiply(e.quaternion).invert().multiply(inv).multiply(this.frame).multiply(st.q), this.w, this.fresh);
    });
    this.fresh = this.grab = false;
    spine.updateMatrixWorld(true); const p = new V(); arms[0][2].localToWorld(this.mid.set(0, -0.05, 0)); arms[1][2].localToWorld(p.set(0, -0.05, 0)); this.mid.lerp(p, 0.5);
    p.copy(this.mid).sub(c).applyQuaternion(back); const z = 0.27 + 0.05 * Math.log(1 + Math.exp((p.z - 0.27) / 0.05)); this.mid.add(p.set(0, 0, z - p.z).applyQuaternion(this.frame)); // hai tay thu về eo thì khối khí vẫn ở trước bụng, không lọt ra sau lưng
  }
}
