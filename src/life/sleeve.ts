import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';
import { CHEST, FORE, HAND, UPPER, type Rest } from './frame';
import type { Hull } from './hull';

/**
 * Ống tay áo rộng may rời của đạo hữu. Ngoài đời đó là một cái túi vải dẹt luồn qua cánh tay: mép trên nằm trên tay, phần còn lại buông theo sức nặng.
 * Máy tính một tấm vải thưa (`C` cột dọc cánh tay, `R` hàng từ tay xuống đáy), card đồ hoạ dựng mặt cong trơn từ tấm ấy rồi tách ra hai lớp trước, sau dày mỏng theo số đo `Tay`.
 * Cột đầu gắn cứng vào bắp tay, khít với vành vai trên thân; hàng đầu nằm dọc trục cánh tay; các điểm khác là vải thật.
 */
export interface Tay {
  /** Vành nối cách khớp vai bao xa; miệng tay áo cách khuỷu bao xa; tính dọc theo cánh tay (mét). */ from: number; to: number;
  /** Từ trục cánh tay xuống đáy tay áo rộng bao nhiêu mét, ở từng cột. */ wide: readonly number[];
  /** Nửa bề dày của túi vải ở giữa thân tay áo, ở từng cột. */ thick: readonly number[];
  /** Bán kính ống quanh cánh tay ở vai và ở cổ tay. */ arm: readonly [number, number];
  /** Vành cắt trên thân, tay trái rồi tay phải: bán kính (mi-li-mét) theo `RIM` hướng quanh tâm `mid` (xuống dưới, ra trước), bắt đầu từ đỉnh vai rồi vòng ra phía trước. */ rim: readonly [readonly number[], readonly number[]]; mid: readonly [readonly [number, number], readonly [number, number]];
  /** Nếp vải sâu cỡ nào (mét). */ fold?: number; /** Lớp lót trong tay áo: màu ở trong sâu, màu ở mép miệng (sRGB). */ lining: readonly [number, number, number]; /** Dải voan mỏng nhìn xuyên được ở miệng tay áo: bắt đầu từ mấy phần chiều dài, dày đặc mấy phần. */ sheer?: readonly [number, number]; /** Vải nặng (dạ, gấm) thì ít bay hơn: 1 là lụa. */ light?: number;
}
export const C = 6, R = 5, RIM = 24;
/** Đường may ở nách: đáy vành nối đi theo thân mấy phần, lên đến đỉnh vai thì theo hẳn bắp tay. Cùng một số với `MAY` trong xưởng dựng thân (than3.py), đổi thì phải đổi cả hai. */
export const SEW = 0.5;
/** Số điểm ảnh của một ống tay trong tấm số liệu: chỗ, hướng mặt vải, rồi hướng rủ ở trục tay. */
export const SPAN = C * R * 2 + C;
const V = THREE.Vector3, N = C * R, ITER = 6, a_ = new V(), b_ = new V(), c_ = new V();
/** Các cặp điểm buộc nhau: hai đầu, dài nhất và ngắn nhất mấy phần, đầu nào nhẹ hơn. */
interface Tie { i: number; j: number; l: number; max: number; min: number; soft: number }

export class Sleeve {
  readonly p = new Float64Array(N * 3); private v = new Float64Array(N * 3); private q = new Float64Array(N * 3); private out = new Float64Array(N * 3); private got = new Float64Array(N);
  /** Mặt vải quay về phía lớp trước; hướng rủ ở từng cột. */ private n = new Float64Array(N * 3); private g = new Float64Array(C * 3); private m = new Float64Array(C * 3); /** Chỗ buộc lần trước, và nó vừa đi nhanh cỡ nào. */ private hung = new Float64Array(N * 3); private reel = new Float64Array(C);
  private ties: Tie[] = []; private along: number[]; private gap: Float64Array; private la: number; private a0: [THREE.Vector3, THREE.Vector3]; private g0: THREE.Vector3; private n0: THREE.Vector3; private s: number; fresh = true; private light: number; /** Cột nào là ống hẹp thì cứng: 1 là không gập. */ private stiff: number[]; /** Hướng rủ của vai áo lúc này. */ private root = new V(); /** Các điểm của cột đầu tính từ khớp ngực lúc dựng; hướng mặt vải ở đó lúc này. */ private hem: THREE.Vector3[]; private seam = new Float64Array(R * 3);
  constructor(private rest: Rest, readonly side: 0 | 1, private cut: Tay) {
    const J = rest.j.map(p => new V(...p)), i = side, s = (this.s = i ? -1 : 1), U = J[UPPER + i], E = J[FORE + i], W = J[HAND + i]; this.a0 = [E.clone().sub(U).normalize(), W.clone().sub(E).normalize()]; this.la = U.distanceTo(E); this.light = cut.light ?? 1; this.stiff = cut.wide.map((w, c) => Math.max(1 - sstep(0.105, 0.17, w), c === 1 ? 0.6 : 0));
    const a = this.a0[0]; this.g0 = new V(0, -1, 0).addScaledVector(a, a.y).normalize(); this.n0 = new V().crossVectors(a, this.g0).multiplyScalar(-s).normalize();
    const x0 = cut.from, x1 = this.la + cut.to; this.along = Array.from({ length: C }, (_, c) => mix(x0, x1, c / (C - 1))); this.gap = new Float64Array(N); for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) this.gap[c * R + r] = cut.thick[c] * mix(1, 0.55, (r / (R - 1)) ** 3) + 0.010;
    this.hem = Array.from({ length: R }, (_, r) => U.clone().sub(J[CHEST]).addScaledVector(a, x0).addScaledVector(this.g0, (cut.wide[0] * r) / (R - 1)));
    // tấm rập phẳng: x dọc theo tay, y xuống đáy
    const at = (c: number, r: number) => [this.along[c], (cut.wide[c] * r) / (R - 1)], tie = (c: number, r: number, d: number, e: number, max: number, min: number, soft: number) => { if (c < 0 || d < 0 || c >= C || d >= C || r >= R || e >= R || (r === 0 && e === 0) || (!c && !d)) return; const A = at(c, r), B = at(d, e); this.ties.push({ i: c * R + r, j: d * R + e, l: Math.hypot(A[0] - B[0], A[1] - B[1]), max, min, soft }); };
    for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { tie(c, r, c, r + 1, 1.0, 0.84, 1); tie(c, r, c, r + 2, 9, 0.86, 0.6); tie(c, r, c + 1, r, 1.02, 0.74, 0.9); tie(c, r, c + 2, r, 9, 0.84, 0.6); tie(c, r, c + 1, r + 1, 1.05, 0.66, 0.6); tie(c, r + 1, c + 1, r, 1.05, 0.66, 0.6); }
  }
  /** Thu dọn chỗ buộc theo cánh tay lúc này rồi trả về hướng dọc tay ở từng cột. */
  private axis = new Float64Array(C * 3); private held = new Float64Array(N * 3); private back = new V(); private was = new V(0, 0, 1);
  private bind(dt: number, q: THREE.Quaternion[], j: THREE.Vector3[]) {
    const { side: i, s, along, la, held, g, m, axis, cut } = this, u = a_.copy(this.a0[0]).applyQuaternion(q[UPPER + i]), f = b_.copy(this.a0[1]).applyQuaternion(q[FORE + i]), U = j[UPPER + i], E = j[FORE + i], bk = this.back.set(0, 0, -1).applyQuaternion(q[CHEST]);
    // người xoay thì hướng rủ xoay theo, khỏi phải đuổi
    const yaw = Math.atan2(bk.x, bk.z) - Math.atan2(this.was.x, this.was.z), cy = Math.cos(yaw), sy = Math.sin(yaw); this.was.copy(bk); const e = this.fresh ? 1 : damp(11, dt);
    for (let c = 0; c < C; c++) {
      const x = along[c], o = c * 3, k = c * R * 3, w = sstep(la - 0.05, la + 0.05, x), ax = u.x + (f.x - u.x) * w, ay = u.y + (f.y - u.y) * w, az = u.z + (f.z - u.z) * w, al = Math.hypot(ax, ay, az) || 1, A0 = ax / al, A1 = ay / al, A2 = az / al; axis[o] = A0; axis[o + 1] = A1; axis[o + 2] = A2;
      if (x < la) { held[k] = U.x + u.x * x; held[k + 1] = U.y + u.y * x; held[k + 2] = U.z + u.z * x; } else { const y = x - la; held[k] = E.x + f.x * y; held[k + 1] = E.y + f.y * y; held[k + 2] = E.z + f.z * y; }
      // hướng rủ: chiều xuống của đất, thêm một chút về sau lưng cho lúc tay buông thẳng; cột đầu theo đúng bắp tay
      let gx = bk.x * 0.34, gy = -1 + bk.y * 0.34, gz = bk.z * 0.34; const r0 = this.root.copy(this.g0).applyQuaternion(q[UPPER + i]), h = c ? 0.75 * Math.exp(-((c / (C - 1)) * 3.2)) : 1; gx += (r0.x - gx) * h; gy += (r0.y - gy) * h; gz += (r0.z - gz) * h;
      let t = gx * A0 + gy * A1 + gz * A2; gx -= A0 * t; gy -= A1 * t; gz -= A2 * t; let l = Math.hypot(gx, gy, gz) || 1e-6; gx /= l; gy /= l; gz /= l;
      if (c && !this.fresh) { const px = g[o] * cy + g[o + 2] * sy, py = g[o + 1], pz = -g[o] * sy + g[o + 2] * cy, k2 = e * sstep(0.02, 0.30, l); gx = px + (gx - px) * k2; gy = py + (gy - py) * k2; gz = pz + (gz - pz) * k2; t = gx * A0 + gy * A1 + gz * A2; gx -= A0 * t; gy -= A1 * t; gz -= A2 * t; l = Math.hypot(gx, gy, gz) || 1e-6; gx /= l; gy /= l; gz /= l; }
      g[o] = gx; g[o + 1] = gy; g[o + 2] = gz; m[o] = -s * (A1 * gz - A2 * gy); m[o + 1] = -s * (A2 * gx - A0 * gz); m[o + 2] = -s * (A0 * gy - A1 * gx);
    }
    for (let r = 1; r < R; r++) { const d = (cut.wide[0] * r) / (R - 1); held[r * 3] = held[0] + g[0] * d; held[r * 3 + 1] = held[1] + g[1] * d; held[r * 3 + 2] = held[2] + g[2] * d; }
    // nách áo may liền vào thân: càng xuống đáy càng theo thân, tay vung ra sau thì góc ống tay không chìa ra khỏi lưng
    const Q = q[CHEST], B = j[CHEST], n = this.seam, N = c_.copy(this.n0).applyQuaternion(Q); for (let r = 0; r < R; r++) { const o = r * 3, w = (SEW * r) / (R - 1), P = a_.copy(this.hem[r]).applyQuaternion(Q).add(B); held[o] += (P.x - held[o]) * w; held[o + 1] += (P.y - held[o + 1]) * w; held[o + 2] += (P.z - held[o + 2]) * w; const x = m[0] + (N.x - m[0]) * w, y = m[1] + (N.y - m[1]) * w, z = m[2] + (N.z - m[2]) * w, l = Math.hypot(x, y, z) || 1; n[o] = x / l; n[o + 1] = y / l; n[o + 2] = z / l; }
  }
  /** Bày lại: mỗi cột rủ thẳng xuống từ cánh tay. */
  private lay() { const { p, held, g, cut } = this; for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const o = (c * R + r) * 3, k = c * R * 3, d = (cut.wide[c] * r) / (R - 1); if (!c || !r) { p[o] = held[o]; p[o + 1] = held[o + 1]; p[o + 2] = held[o + 2]; } else { const gx = g[c * 3] * 0.5, gy = g[c * 3 + 1] * 0.5 - 0.5, gz = g[c * 3 + 2] * 0.5, l = Math.hypot(gx, gy, gz) || 1; p[o] = held[k] + (gx / l) * d; p[o + 1] = held[k + 1] + (gy / l) * d; p[o + 2] = held[k + 2] + (gz / l) * d; } } this.v.fill(0); this.reel.fill(0); this.hung.set(held); this.fresh = false; }
  /** Một khung hình. `(dx, dy, dz)`: người vừa dời đi bao nhiêu (chỗ của vải tính từ chân người); `body`: vận tốc của người; `hull`: thân và váy; `floor`: mặt đất so với chân; `desk`: mặt bàn trước mặt. */
  step(dt: number, q: THREE.Quaternion[], j: THREE.Vector3[], dx: number, dy: number, dz: number, body: readonly [number, number, number], wind: readonly [number, number, number], hull: Hull | null, floor: number, time: number, fine: number, desk: Float64Array | null) {
    this.bind(dt, q, j); if (this.fresh) this.lay(); const { p, held, hung } = this; for (let i = 0; i < N * 3; i += 3) { p[i] -= dx; p[i + 1] -= dy; p[i + 2] -= dz; hung[i] -= dx; hung[i + 1] -= dy; hung[i + 2] -= dz; }
    const n = clamp(Math.round((dt / 0.0102) * fine), 1, 6), h = dt / n, was = this.start; was.set(hung); for (let k = 1; k <= n; k++) { const w = k / n, t = this.tie; for (let i = 0; i < N * 3; i++) t[i] = was[i] + (held[i] - was[i]) * w; this.sub(h, t, body, wind, hull, floor, time + k * h, desk); } this.face();
  }
  private flat = new Float64Array(N * 3); private start = new Float64Array(N * 3); private tie = new Float64Array(N * 3);
  private sub(h: number, t: Float64Array, B: readonly [number, number, number], W: readonly [number, number, number], hull: Hull | null, floor: number, time: number, desk: Float64Array | null) {
    const { p, v, q, out, n, got, reel, hung, g, cut, axis } = this, side = this.s, L = this.light, wx = W[0] - B[0], wy = W[1] - B[1], wz = W[2] - B[2], sp = Math.hypot(wx, wy, wz), kn = 1 - Math.exp(-5.2 * L * h), kt = 1 - Math.exp(-0.9 * L * h), calm = 1 - Math.exp(-2.6 * h), fl = Math.min(7, sp * 0.55 + 0.22) * L; out.fill(0);
    for (let c = 1; c < C; c++) { const a = c * R * 3, l = Math.hypot((t[a] - hung[a]) / h - B[0], (t[a + 1] - hung[a + 1]) / h - B[1], (t[a + 2] - hung[a + 2]) / h - B[2]); reel[c] = Math.max(l < 60 ? l : 0, reel[c] * Math.exp(-14 * h)); }
    for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) {
      const i = c * R + r, o = i * 3; if (!c || !r) { q[o] = t[o]; q[o + 1] = t[o + 1]; q[o + 2] = t[o + 2]; continue; }
      // vận tốc so với thân; gió cản mạnh theo chiều mặt vải, lướt nhẹ theo chiều thớ vải
      const a = c * R * 3, tx = (t[a] - hung[a]) / h - B[0], ty = (t[a + 1] - hung[a + 1]) / h - B[1], tz = (t[a + 2] - hung[a + 2]) / h - B[2], k = calm * (1 - r / (R + 1)); let x = v[o] - B[0], y = v[o + 1] - B[1], z = v[o + 2] - B[2]; x += (clamp(tx, -8, 8) - x) * k; y += (clamp(ty, -8, 8) - y) * k; z += (clamp(tz, -8, 8) - z) * k;
      const rx = wx - x, ry = wy - y, rz = wz - z, e = rx * n[o] + ry * n[o + 1] + rz * n[o + 2]; x += n[o] * e * (kn - kt) + rx * kt; y += n[o + 1] * e * (kn - kt) + ry * kt - 9.8 * h; z += n[o + 2] * e * (kn - kt) + rz * kt;
      const u = r / (R - 1), A = time * (2.6 + Math.min(7, sp * 0.8)) - r * 1.3 + c * 1.1 + side, f = fl * u * h * 1.5 * (Math.sin(A) * 0.65 + Math.sin(A * 1.73 + 2.1) * 0.35); x += n[o] * f; y += n[o + 1] * f; z += n[o + 2] * f;
      got[i] = Math.hypot(x, y, z); q[o] = p[o] + (x + B[0]) * h; q[o + 1] = p[o + 1] + (y + B[1]) * h; q[o + 2] = p[o + 2] + (z + B[2]) * h;
    }
    for (let it = 0; it < ITER; it++) {
      for (const k of this.ties) {
        const a = k.i * 3, b = k.j * 3, x = q[b] - q[a], y = q[b + 1] - q[a + 1], z = q[b + 2] - q[a + 2], l = Math.hypot(x, y, z) || 1e-6, goal = l > k.l * k.max ? k.l * k.max : l < k.l * k.min ? k.l * k.min : l; if (goal === l) continue;
        const fa = k.i < R || k.i % R === 0, fb = k.j < R || k.j % R === 0; if (fa && fb) continue; /* hàng trên kéo hàng dưới nhiều hơn là bị kéo lại */ const e = ((l - goal) / l) * k.soft, wa = fa ? 0 : fb ? 1 : k.j === k.i + 1 ? 0.28 : 0.5, wb = fb ? 0 : 1 - wa; q[a] += x * e * wa; q[a + 1] += y * e * wa; q[a + 2] += z * e * wa; q[b] -= x * e * wb; q[b + 1] -= y * e * wb; q[b + 2] -= z * e * wb;
      }
      for (let c = 1; c < C; c++) { const o = c * 3, a = c * R * 3; for (let r = 1; r < R; r++) {
        const b = a + r * 3, d = (cut.wide[c] * r) / (R - 1), e = Math.min(d * 0.30, 0.050) - ((q[b] - t[a]) * g[o] + (q[b + 1] - t[a + 1]) * g[o + 1] + (q[b + 2] - t[a + 2]) * g[o + 2]); if (e > 0) for (let w = 0; w < 3; w++) { const x = g[o + w] * e * 0.7; q[b + w] += x; out[b + w] += x; }
        const top = q[b + 1] - t[a + 1] + d * 0.16; if (top > 0) { q[b + 1] -= top; out[b + 1] -= top; } // vải không lật ngược lên quá cánh tay
        if (hull && it > 1) hull.push(q, b, this.gap[c * R + r], side, out);
        if (desk) { const x = q[b] * desk[1] - q[b + 2] * desk[0], z = q[b] * desk[0] + q[b + 2] * desk[1], w = z - desk[4] + 0.012, e2 = desk[6] - q[b + 1]; if (x > desk[2] && x < desk[3] && w > 0 && z < desk[5] && e2 > 0) { q[b] -= desk[0] * w; q[b + 2] -= desk[1] * w; out[b] -= desk[0] * w; out[b + 2] -= desk[1] * w; } }
        if (q[b + 1] < floor) { out[b + 1] += floor - q[b + 1]; q[b + 1] = floor; }
      } }
    }
    // ống tay hẹp ôm tròn cánh tay thì không gập được như tà vải: giữ mỗi cột thẳng, và xoay dần theo vai áo chứ không vặn ngay ở nách
    const r0 = this.root; for (let c = 1; c < C; c++) {
      const k = this.stiff[c]; if (!k) continue; const a = c * R * 3, o = c * 3, e = r0.x * axis[o] + r0.y * axis[o + 1] + r0.z * axis[o + 2], w = k * (1 - (c / (C - 1)) * 0.75); let x = 0, y = 0, z = 0; for (let r = 1; r < R; r++) { x += q[a + r * 3] - t[a]; y += q[a + r * 3 + 1] - t[a + 1]; z += q[a + r * 3 + 2] - t[a + 2]; }
      let l = Math.hypot(x, y, z) || 1e-6; x /= l; y /= l; z /= l; x += (r0.x - axis[o] * e - x) * w; y += (r0.y - axis[o + 1] * e - y) * w; z += (r0.z - axis[o + 2] * e - z) * w; l = (cut.wide[c] / (R - 1) / (Math.hypot(x, y, z) || 1e-6)) * k;
      for (let r = 1; r < R; r++) { const b = a + r * 3; q[b] += (t[a] - q[b]) * k + x * l * r; q[b + 1] += (t[a + 1] - q[b + 1]) * k + y * l * r; q[b + 2] += (t[a + 2] - q[b + 2]) * k + z * l * r; }
    }
    const inv = 1 / h; for (let c = 1; c < C; c++) for (let r = 1; r < R; r++) { const i = c * R + r, o = i * 3; let x = (q[o] - p[o] - out[o] * 0.9) * inv - B[0], y = (q[o + 1] - p[o + 1] - out[o + 1] * 0.9) * inv - B[1], z = (q[o + 2] - p[o + 2] - out[o + 2] * 0.9) * inv - B[2]; const l = Math.hypot(x, y, z), cap = Math.min(14, Math.max(got[i], reel[c] * 1.12)), k = l > cap ? cap / l : 1; v[o] = x * k + B[0]; v[o + 1] = y * k + B[1]; v[o + 2] = z * k + B[2]; }
    p.set(q); hung.set(t);
  }
  /** Mặt vải quay về đâu, tính lần lượt từ cánh tay xuống nên không bao giờ lộn mặt. */
  private face() {
    const { p, n, m, s } = this; for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) {
      const o = (c * R + r) * 3, l = Math.max(0, c - 1) * R + r, k = Math.min(C - 1, c + 1) * R + r, u = c * R + Math.max(0, r - 1), d = c * R + Math.min(R - 1, r + 1), sx = p[k * 3] - p[l * 3], sy = p[k * 3 + 1] - p[l * 3 + 1], sz = p[k * 3 + 2] - p[l * 3 + 2], ex = p[d * 3] - p[u * 3], ey = p[d * 3 + 1] - p[u * 3 + 1], ez = p[d * 3 + 2] - p[u * 3 + 2];
      const up = r ? o - 3 : -1, ux = r ? n[up] : m[c * 3], uy = r ? n[up + 1] : m[c * 3 + 1], uz = r ? n[up + 2] : m[c * 3 + 2]; if (!c) { n[o] = this.seam[o]; n[o + 1] = this.seam[o + 1]; n[o + 2] = this.seam[o + 2]; continue; } if (!r) { n[o] = m[c * 3]; n[o + 1] = m[c * 3 + 1]; n[o + 2] = m[c * 3 + 2]; continue; }
      let x = -s * (sy * ez - sz * ey), y = -s * (sz * ex - sx * ez), z = -s * (sx * ey - sy * ex); const w = 1 / ((Math.hypot(sx, sy, sz) || 1) * (Math.hypot(ex, ey, ez) || 1)); x *= w; y *= w; z *= w; const t = x * ux + y * uy + z * uz; if (t < 0) { x -= 2 * t * ux; y -= 2 * t * uy; z -= 2 * t * uz; }
      x += ux * 0.45; y += uy * 0.45; z += uz * 0.45; const a = Math.hypot(x, y, z) || 1; n[o] = x / a; n[o + 1] = y / a; n[o + 2] = z / a;
    }
  }
  /** Ghi vào tấm số liệu từ điểm ảnh `at` (tính theo số thực), theo trục thế giới, gốc ở chân người. */
  write(out: Float32Array, at: number, grow: number) {
    const { p, n, g, flat } = this; for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) for (let k = 0; k < 3; k++) { /* là phẳng chỗ vải dồn gợn dọc theo tay */ const o = (c * R + r) * 3 + k, s = R * 3; flat[o] = !c || !r ? p[o] : c < C - 1 ? p[o] * 0.44 + (p[o - s] + p[o + s]) * 0.28 : p[o]; }
    for (let i = 0; i < N; i++, at += 4) { out[at] = flat[i * 3] * grow; out[at + 1] = flat[i * 3 + 1] * grow; out[at + 2] = flat[i * 3 + 2] * grow; out[at + 3] = grow; } for (let i = 0; i < N; i++, at += 4) { out[at] = n[i * 3]; out[at + 1] = n[i * 3 + 1]; out[at + 2] = n[i * 3 + 2]; } for (let c = 0; c < C; c++, at += 4) { out[at] = g[c * 3]; out[at + 1] = g[c * 3 + 1]; out[at + 2] = g[c * 3 + 2]; } }
}

/** Trị số ở `u` (0..1) trong dãy cách đều nhau, nối cong trơn. */
const curve = (a: readonly number[], u: number) => { const x = clamp(u, 0, 1) * (a.length - 1), i = Math.min(a.length - 2, Math.floor(x)), t = x - i, P = (k: number) => a[clamp(k, 0, a.length - 1)], p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2); return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); };
/** Rập của hai ống tay: từng đỉnh nằm ở cột nào, hàng nào, cách tấm vải giữa bao xa (mét). `put` nhận: chỗ, pháp tuyến trong hệ của tấm rập, uv, bên nào; `tri` nhận chỉ số. */
export function bag(cut: Tay, len: number, fine: number, put: (x: number, y: number, z: number, n: THREE.Vector3, u: number, v: number, side: 0 | 1) => number, tri: (a: number, b: number, c: number) => void) {
  const nu = Math.max(9, Math.round(26 * fine)), nt = Math.max(14, Math.round(26 * fine)) * 2, W = (u: number) => curve(cut.wide, u), T = (u: number) => curve(cut.thick, u), fold = cut.fold ?? 0.011;
  for (const side of [0, 1] as const) {
    const rim = cut.rim[side], mid = cut.mid[side], ring = (k: number): [number, number] => { const x = (((k % 1) + 1) % 1) * RIM, i = Math.floor(x), t = x - i, P = (q: number) => rim[((q % RIM) + RIM) % RIM] / 1000, r = 0.5 * (2 * P(i) + (P(i + 1) - P(i - 1)) * t + (2 * P(i - 1) - 5 * P(i) + 4 * P(i + 1) - P(i + 2)) * t * t + (3 * P(i) - P(i - 1) - 3 * P(i + 1) + P(i + 2)) * t * t * t), a = k * Math.PI * 2; return [mid[0] - Math.cos(a) * r, mid[1] + Math.sin(a) * r]; };
    /** Một điểm của túi vải: `u` dọc tay, `k` quanh ống (0 đỉnh tay, ½ đáy); trả về (xuống bao nhiêu mét, lệch ra trước bao nhiêu). */
    const at = (u: number, k: number): [number, number] => {
      const f = k < 0.5 ? 1 : -1, t = f > 0 ? k * 2 : 2 - k * 2, ra = mix(cut.arm[0], cut.arm[1], sstep(0, 0.7, u)), D = W(u), e = (1 - Math.cos(Math.PI * t)) / 2, d = -ra + (D + ra) * e, x = clamp(d / D, 0, 1); let h = d < 0 ? Math.sqrt(Math.max(0, ra * ra - d * d)) : mix(ra, T(u), sstep(0, 0.45, x)); const tail = clamp((x - 0.72) / 0.28, 0, 1); h *= Math.sqrt(Math.max(0, 1 - tail * tail));
      // nếp vải: xoè từ vành vai ra miệng tay, càng ra ngoài càng rõ; hai lớp có nếp riêng, mép miệng lượn nhẹ
      const g = sstep(0.10, 0.40, x) * sstep(0.08, 0.60, u), psi = x * (1.05 - 0.22 * u) + u * 0.10, w = Math.sin(psi * 15 + side * 0.8) * 0.62 + Math.sin(psi * 26 + 1.5 + side) * 0.30, own = Math.sin(psi * 19 + f * 1.9 + 0.6); let z = f * h + fold * g * w * Math.sqrt(Math.max(0, 1 - tail ** 4)) + fold * 0.45 * g * own * (1 - tail); z += fold * 0.7 * sstep(0.70, 1, u) * sstep(0.1, 0.5, x) * Math.sin(x * 7.5 + 0.4) * (1 - tail);
      const m = sstep(0.03, 0.36, u); if (m < 1) { const [rd, rz] = ring(k); return [rd + (d - rd) * m, rz + (z - rz) * m]; } return [d, z];
    };
    const ids: number[] = [], e = 2e-3, P = (u: number, k: number, o: THREE.Vector3) => { const [d, z] = at(u, k); return o.set(u * len, d, z); }, A = new V(), B = new V(), S = new V(), K = new V();
    for (let i = 0; i <= nu; i++) { const u = i / nu, D = W(u), top = mix(cut.arm[0], cut.arm[1], sstep(0, 0.7, u)); for (let j = 0; j <= nt; j++) {
      const k = j / nt, [d, z] = at(u, k); S.subVectors(P(Math.min(1, u + e), k, A), P(Math.max(0, u - e), k, B)); const ka = k; K.subVectors(P(u, ka + e > 1 ? ka + e - 1 : ka + e, A), P(u, ka - e < 0 ? ka - e + 1 : ka - e, B)); S.cross(K).normalize(); /* hướng ra ngoài: dọc × vòng quanh */ ids.push(put(u * (C - 1), d >= 0 ? (d / D) * (R - 1) : d, z, S, u, clamp((d + top) / (D + top), 0, 1), side)); } }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nt; j++) { const a = ids[i * (nt + 1) + j], b = a + nt + 1; if (side === 1) { tri(a, b, a + 1); tri(a + 1, b, b + 1); } else { tri(a, a + 1, b); tri(a + 1, b + 1, b); } }
  }
}
/** Dựng đỉnh tay áo trên card: `start` là điểm ảnh đầu của ống tay; cần sẵn `bs`, `bd` và `uCloth` của tà áo. */
export const SLEEVE_GLSL = /* glsl */ `
void tayAo(int start, float hand, int y, out vec3 P, out vec3 Nn){
  float u = position.x, v = max(position.y, 0.0), i = min(floor(u), ${C - 2}.0), k = min(floor(v), ${R - 2}.0); vec4 a = bs(u - i, i, ${C}.0), da = bd(u - i, i, ${C}.0), b = bs(v - k, k, ${R}.0), db = bd(v - k, k, ${R}.0); vec3 Du = vec3(0.0), Dv = vec3(0.0), H = vec3(0.0), G = vec3(0.0); P = vec3(0.0);
  for (int n = 0; n < 4; n++) { int c = int(i) + n - 1; if (a[n] == 0.0 && da[n] == 0.0) continue; G += texelFetch(uCloth, ivec2(start + ${N * 2} + c, y), 0).xyz * a[n];
    for (int m = 0; m < 4; m++) { if (b[m] == 0.0 && db[m] == 0.0) continue; int e = start + c * ${R} + int(k) + m - 1; vec3 p = texelFetch(uCloth, ivec2(e, y), 0).xyz; P += p * (a[n] * b[m]); Du += p * (da[n] * b[m]); Dv += p * (a[n] * db[m]); H += texelFetch(uCloth, ivec2(e + ${N}, y), 0).xyz * (a[n] * b[m]); } }
  H = normalize(H); G = normalize(G); float gr = texelFetch(uCloth, ivec2(start, y), 0).w; if (position.y < 0.0) { P += G * position.y * gr; Dv = G; } P += H * position.z * gr; vec3 S = normalize(Du), D = normalize(mix(Dv, G, position.y < 0.0 ? 1.0 : 0.0)); Nn = normalize(normal.x * cross(D, H) + normal.y * cross(H, S) + normal.z * cross(S, D)) * hand;
}
`;
