import { axes } from './frame';
import type { Hull } from './hull';

/** Hình viên thuốc để vải không chui qua: hai đầu và bán kính. */
export type Pill = [number, number, number, number, number, number, number];
export interface Feel {
  /** Vải bị gió giữ lại mạnh cỡ nào (mỗi giây); kéo về dáng gốc mạnh cỡ nào; tắt dần so với thân. */ drag: number; keep: number; calm: number; /** Co ngang được tới mấy phần; nếp gấp mở ra thêm được mấy phần ở gấu. */ fold: number; open: number; /** Dày bao nhiêu mét. */ skin: number; /** Cứng cỡ nào: 1 là không uốn được, 0 là gập đôi được. */ stiff: number; /** Hất lên cao hơn chỗ buộc được nhiều nhất mấy phần chiều dài: tóc không lật ngược qua đầu. */ lift?: number; /** Phất phơ mạnh bằng mấy phần vải thường. */ wave?: number; /** Chống xẹp: hai điểm chéo nhau được lại gần tới mấy phần. Không có thì tay buông xuống là vạt tay áo trượt xẹp thành một dải. */ shear?: number; /** Các cột giữ đúng thứ tự dọc theo cánh tay, cách nhau ít nhất mấy phần lúc dáng gốc. */ rank?: number;
}
const T = new Float64Array(9);
/** Một tấm vải treo: `C` cột, `R` hàng, hàng trên buộc vào người. Vị trí tính theo trục thế giới, gốc ở chân người. */
export class Sheet {
  readonly n: number; readonly p: Float64Array; private v: Float64Array; private q: Float64Array; private down: Float64Array; private wide: Float64Array; private F0: Float64Array; private far: Float64Array; private out: Float64Array; /** Riêng tóc: tốc độ của từng điểm trước khi bị kéo đẩy; chỗ buộc lần trước ở đâu, vừa vung nhanh cỡ nào. */ private got: Float64Array; private held = new Float64Array(3); private whip = 0; /** Riêng tay áo: chỗ buộc của từng cột lần trước, và nó vừa đi nhanh cỡ nào. */ private hung: Float64Array; private reel: Float64Array; /** Từ chỗ buộc xuống tới mỗi điểm dài bao nhiêu. */ private run: Float64Array; fresh = true;
  constructor(readonly C: number, readonly R: number, readonly ring: boolean, private rest: Float64Array, private tie0: Float64Array, private k: Feel) {
    const n = (this.n = C * R); this.p = new Float64Array(n * 3); this.v = new Float64Array(n * 3); this.q = new Float64Array(n * 3); this.down = new Float64Array(n); this.wide = new Float64Array(n); this.F0 = new Float64Array(n * 9); this.far = new Float64Array(n * 9); this.out = new Float64Array(n * 3); this.run = new Float64Array(n); this.got = new Float64Array(n); this.hung = new Float64Array(C * 3); this.reel = new Float64Array(C);
    for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const i = c * R + r, a = r ? rest : tie0, j = r ? i - 1 : c, m = ((c + 1) % C) * R + r; this.down[i] = Math.hypot(rest[i * 3] - a[j * 3], rest[i * 3 + 1] - a[j * 3 + 1], rest[i * 3 + 2] - a[j * 3 + 2]); this.wide[i] = Math.hypot(rest[i * 3] - rest[m * 3], rest[i * 3 + 1] - rest[m * 3 + 1], rest[i * 3 + 2] - rest[m * 3 + 2]); }
    for (let i = 0; i < n; i++) this.run[i] = this.down[i] + (i % R ? this.run[i - 1] : 0); this.p.set(rest); this.base(null);
  }
  /** Riêng tay áo, mỗi cột sáu số: hướng về phía dưới của khúc tay (vải không được lọt qua tay sang phía bên kia, không thì mặt lót lộn ra ngoài), rồi hướng dọc theo cánh tay, nằm ngang. */ under: Float64Array | null = null;
  /** Riêng tay áo của người đứng gần: thân và váy thật, và mỗi điểm phải cách thân bao xa. */ shell: { hull: Hull; gap: ArrayLike<number>; from: number; side: number } | null = null;
  /** Ghi nhớ hệ trục lúc ở dáng gốc; `ref`: trục ngang của từng cột, không có thì đo theo hai cột bên cạnh. */
  base(ref: Float64Array | null) { this.frames(this.rest, this.tie0, ref, this.F0); }
  /** Hệ trục của từng điểm: xuôi theo thớ vải, ngang theo hàng. */
  private frames(p: Float64Array, tie: Float64Array, ref: Float64Array | null, out: Float64Array) {
    const { C, R } = this; for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) {
      const i = c * R + r, a = r ? p : tie, j = (r ? i - 1 : c) * 3, b = (r < R - 1 ? i + 1 : i) * 3; let tx = 1, ty = 0, tz = 0;
      if (ref) { tx = ref[c * 3]; ty = ref[c * 3 + 1]; tz = ref[c * 3 + 2]; } else if (C > 1) { const l = (this.ring ? (c + 1) % C : Math.min(C - 1, c + 1)) * R + r, m = (this.ring ? (c + C - 1) % C : Math.max(0, c - 1)) * R + r; tx = p[l * 3] - p[m * 3]; ty = p[l * 3 + 1] - p[m * 3 + 1]; tz = p[l * 3 + 2] - p[m * 3 + 2]; }
      const dx = p[b] - a[j], dy = p[b + 1] - a[j + 1], dz = p[b + 2] - a[j + 2];
      if (ref && C === 1) { // mái tóc: xoay trục ngang theo đúng phép quay ngắn nhất đưa "rủ xuống" thành hướng của khúc ấy. Chiếu thẳng trục vai thì lúc tóc bay dọc theo vai trục ngang mất hẳn, tóc vặn thắt lại như ruy băng
        const l = Math.hypot(dx, dy, dz) || 1e-6, x = dx / l, y = dy / l, z = dz / l, w = Math.max(0.08, 1 - y), m = (x * tx + (y - 1) * ty + z * tz) / w, k = -2 * ty; tx += -m * x + k * x; tz += -m * z + k * z; ty += -m * (y - 1) + k * y;
      }
      axes(dx, dy, dz, tx, ty, tz, out, i * 9);
    }
  }
  /** Bày lại từ đầu theo dáng gốc `goal`. */
  lay(goal: Float64Array) { this.p.set(goal); this.v.fill(0); this.whip = 0; this.reel.fill(0); this.fresh = false; }
  /** Người ở xa: vải nằm ngay ở dáng gốc, riêng váy thì được chân đẩy ra cho khỏi lòi chân. */
  cover(goal: Float64Array, face: Float64Array, pills: Pill[]) {
    this.lay(goal); const { p, R, n } = this; for (let i = 0; i < n; i++) { const o = i * 3, c = (i / R) | 0, nx = face[c * 2], nz = face[c * 2 + 1]; for (let g = 0; g < pills.length; g++) { const s = pills[g], ex = s[3] - s[0], ey = s[4] - s[1], ez = s[5] - s[2], len = Math.hypot(ex, ey, ez) || 1e-6, u = ((p[o] - s[0]) * ex + (p[o + 1] - s[1]) * ey + (p[o + 2] - s[2]) * ez) / (len * len); if (u < -0.15 || u > 1.15) continue; const x = p[o] - s[0] - ex * u, z = p[o + 2] - s[2] - ez * u, r = s[6] + this.k.skin + 0.02, side = x * nz - z * nx, rr = r * r - side * side; if (rr <= 0) continue; const e = Math.sqrt(rr) - (x * nx + z * nz); if (e > 0) { p[o] += nx * e; p[o + 2] += nz * e; } } }
  }
  /** Dời cả tấm: người vừa đi `(x, y, z)` mà vị trí thì tính từ chân người. */
  drift(x: number, y: number, z: number) { const p = this.p; for (let i = 0; i < p.length; i += 3) { p[i] -= x; p[i + 1] -= y; p[i + 2] -= z; } }
  get vel() { return this.v; }
  /** Từ chỗ buộc xuống tới điểm hàng `r` của cột `c` dài bao nhiêu. */
  length(c: number, r: number) { return this.run[c * this.R + r]; }
  /** Khúc vải ngay trên điểm ấy dài bao nhiêu. */
  link(c: number, r: number) { return this.down[c * this.R + r]; }
  /** Một bước `h` giây. `hold`: 1 là vải nằm yên ở `goal` (váy trải quanh người lúc quỳ); `roof`: mặt vải bên dưới cao tới đâu ở chỗ (x, z), để tay áo và tóc nằm lên trên; `desk`: cái bàn trước mặt. `goal`: chỗ của vải nếu cứng theo thân; `(bx, by, bz)`: vận tốc của thân; `(wx, wy, wz)`: gió; `bell`: cách trục hông ít nhất bao xa ở hướng (x, z), độ cao y, để tay áo không chui vào váy; `face`: mỗi cột quay mặt ra phía nào, để váy luôn trùm ngoài chân dù chân bước nhanh tới đâu; `back`: mặt phẳng sau lưng (điểm, hướng, rồi mỗi khúc tóc cách bao xa), để tóc không vắt ra trước ngực. */
  step(h: number, tie: Float64Array, goal: Float64Array, bx: number, by: number, bz: number, wx: number, wy: number, wz: number, pills: Pill[], floor: number, t: number, bell: ((x: number, y: number, z: number) => number) | null = null, ox = 0, oz = 0, face: Float64Array | null = null, back: Float64Array | null = null, hold = 0, roof: ((x: number, z: number) => number) | null = null, desk: Float64Array | null = null) {
    const { C, R, p, v, q, n, k, down, wide, out } = this;
    if (hold > 0.98) { // váy đã trải yên trên đất: chỉ theo chỗ đã bày, mép vải hơi phập phồng
      for (let i = 0; i < n; i++) { const o = i * 3, u = ((i % R) + 1) / R, a = t * 1.7 + i * 1.3; for (let e = 0; e < 3; e++) { const b = e ? (e > 1 ? bz : by) : bx; v[o + e] += ((goal[o + e] - p[o + e]) * 150 - (v[o + e] - b) * 21) * h; p[o + e] += v[o + e] * h; } p[o + 1] += Math.max(0, Math.sin(a)) * 0.012 * u * h; if (p[o + 1] < floor) p[o + 1] = floor; } return;
    }
    const bl = back ? Math.hypot(back[3], back[5]) || 1 : 1, sx = back ? back[5] / bl : 0, sz = back ? -back[3] / bl : 0, yank = back ? 1 - Math.exp(-9 * h) : 0; // tóc: hướng ngang vai
    const air = 1 - Math.exp(-k.drag * h), calm = 1 - Math.exp(-k.calm * h), sp = Math.hypot(wx - bx, wy - by, wz - bz), fl = Math.min(9, sp * 0.55 + 0.25);
    for (let i = 0; i < n; i++) {
      const o = i * 3, r = i % R, c = (i / R) | 0, u = (r + 1) / R, a = t * (3.1 + Math.min(9, sp * 0.8)) - r * 1.5 + c * 1.9, g = fl * u * (k.wave ?? 1); let vx = v[o], vy = v[o + 1], vz = v[o + 2];
      vx += (wx - vx) * air + (bx - vx) * calm + (goal[o] - p[o]) * k.keep * h; vy += (wy - vy) * air + (by - vy) * calm + (goal[o + 1] - p[o + 1]) * k.keep * h * 0.6 - 9.8 * h; vz += (wz - vz) * air + (bz - vz) * calm + (goal[o + 2] - p[o + 2]) * k.keep * h;
      if (back) { /* người nhún lên xuống làm mái tóc dài tự đưa ngang mỗi lúc một mạnh như con lắc: ghìm riêng chiều ngang vai lại */ const d = (goal[o] - p[o]) * sx + (goal[o + 2] - p[o + 2]) * sz, w = (vx - bx) * sx + (vz - bz) * sz, e = d * 34 * h - w * yank; vx += sx * e; vz += sz * e; }
      vx += Math.sin(a) * g * h * 2.4; vz += Math.cos(a * 0.83 + 1.3) * g * h * 2.4; vy += Math.sin(a * 1.21 + c) * g * h * 1.3; if (back || this.under) this.got[i] = Math.hypot(vx - bx, vy - by, vz - bz); q[o] = p[o] + vx * h; q[o + 1] = p[o + 1] + vy * h; q[o + 2] = p[o + 2] + vz * h;
    }
    if (back) { const a = this.held, leap = Math.hypot(tie[0] - a[0], tie[1] - a[1], tie[2] - a[2]) / h; this.whip = Math.max(leap < 60 ? leap : 0, this.whip * Math.exp(-12 * h)); a[0] = tie[0]; a[1] = tie[1]; a[2] = tie[2]; } const low = k.fold; out.fill(0);
    if (this.under) for (let c = 0; c < C; c++) { /* tay áo: chỗ buộc đang đi nhanh cỡ nào so với thân */ const a = c * 3, e = this.hung, l = Math.hypot(tie[a] - e[a], tie[a + 1] - e[a + 1], tie[a + 2] - e[a + 2]) / h; this.reel[c] = Math.max(l < 60 ? l : 0, this.reel[c] * Math.exp(-14 * h)); e[a] = tie[a]; e[a + 1] = tie[a + 1]; e[a + 2] = tie[a + 2]; }
    for (let it = 0; it < 4; it++) {
      for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const i = c * R + r, o = i * 3; if (!r) { const a = c * 3, x = q[o] - tie[a], y = q[o + 1] - tie[a + 1], z = q[o + 2] - tie[a + 2], l = Math.hypot(x, y, z) || 1e-6, L = down[i], e = l > L ? L / l : l < L * 0.86 ? (L * 0.86) / l : 1; if (e !== 1) { q[o] = tie[a] + x * e; q[o + 1] = tie[a + 1] + y * e; q[o + 2] = tie[a + 2] + z * e; } }
        else { const a = o - 3, x = q[o] - q[a], y = q[o + 1] - q[a + 1], z = q[o + 2] - q[a + 2], l = Math.hypot(x, y, z) || 1e-6, L = down[i], e = l > L ? (l - L) / l : l < L * 0.86 ? (l - L * 0.86) / l : 0; if (e) { const w = 0.24; q[a] += x * e * w; q[a + 1] += y * e * w; q[a + 2] += z * e * w; q[o] -= x * e * (1 - w); q[o + 1] -= y * e * (1 - w); q[o + 2] -= z * e * (1 - w); } } }
      // vải cong chứ không gập đôi: hai điểm cách nhau một điểm thì không được lại gần quá
      for (let c = 0; c < C; c++) for (let r = 1; r < R; r++) { const o = (c * R + r) * 3, a = o - 6, T = r === 1, L = (down[c * R + r] + down[c * R + r - 1]) * k.stiff, x = q[o] - (T ? tie[c * 3] : q[a]), y = q[o + 1] - (T ? tie[c * 3 + 1] : q[a + 1]), z = q[o + 2] - (T ? tie[c * 3 + 2] : q[a + 2]), l = Math.hypot(x, y, z) || 1e-6; if (l < L) { const e = (L / l - 1) * (T ? 0.7 : 0.45); q[o] += x * e; q[o + 1] += y * e; q[o + 2] += z * e; if (!T) { q[a] -= x * e * 0.55; q[a + 1] -= y * e * 0.55; q[a + 2] -= z * e * 0.55; }  } }
      if (C > 1) for (let c = 0; c < (this.ring ? C : C - 1); c++) for (let r = 0; r < R; r++) { const i = c * R + r, m = ((c + 1) % C) * R + r, o = i * 3, a = m * 3, x = q[a] - q[o], y = q[a + 1] - q[o + 1], z = q[a + 2] - q[o + 2], l = Math.hypot(x, y, z) || 1e-6, L = wide[i], top = 1.02 + (k.open * (r + 1)) / R, e = l > L * top ? (l - L * top) / l : l < L * low ? ((l - L * low) / l) * 0.5 : 0; if (e) { const w = e * 0.5; q[o] += x * w; q[o + 1] += y * w; q[o + 2] += z * w; q[a] -= x * w; q[a + 1] -= y * w; q[a + 2] -= z * w; } }
      if (k.shear) for (let c = 0; c < C - 1; c++) for (let r = 0; r < R; r++) for (let d = -1; d < 2; d += 2) { const e = r + d; if (e < 0 || e >= R) continue; const o = (c * R + r) * 3, a = ((c + 1) * R + e) * 3, s = this.rest, L = Math.hypot(s[a] - s[o], s[a + 1] - s[o + 1], s[a + 2] - s[o + 2]) * k.shear, x = q[a] - q[o], y = q[a + 1] - q[o + 1], z = q[a + 2] - q[o + 2], l = Math.hypot(x, y, z) || 1e-6; if (l < L) { const w = (L / l - 1) * 0.22; q[o] -= x * w; q[o + 1] -= y * w; q[o + 2] -= z * w; q[a] += x * w; q[a + 1] += y * w; q[a + 2] += z * w; } }
      if (this.under && !roof) { const U = this.under, e0 = k.rank ?? 0;
        for (let c = 0; c < C; c++) { const g = c * 6, a = c * 3; for (let r = 0; r < R; r++) { const o = (c * R + r) * 3, e = Math.min(this.run[c * R + r] * 0.28, 0.055) - ((q[o] - tie[a]) * U[g] + (q[o + 1] - tie[a + 1]) * U[g + 1] + (q[o + 2] - tie[a + 2]) * U[g + 2]); if (e > 0) for (let d = 0; d < 3; d++) { const w = U[g + d] * e * 0.7; q[o + d] += w; out[o + d] += w; } } }
        for (let c = 0; c < C - 1; c++) { const g = c * 6, x = U[g + 3] + U[g + 9], z = U[g + 5] + U[g + 11], l = Math.hypot(x, z) || 1, ax = x / l, az = z / l, s = this.rest; for (let r = 0; r < R; r++) { const o = (c * R + r) * 3, b = ((c + 1) * R + r) * 3, e = Math.abs(s[b] - s[o]) * e0 - ((q[b] - q[o]) * ax + (q[b + 2] - q[o + 2]) * az); if (e > 0) { const w = e * 0.36; q[o] -= ax * w; q[o + 2] -= az * w; q[b] += ax * w; q[b + 2] += az * w; } } } }
      for (let i = 0; i < n; i++) { const o = i * 3;
        if (face) { // váy luôn phủ ngoài chân: cột vải quay mặt về đâu thì xoay theo khúc chân ấy, rồi chỉ bị đẩy ra đúng phía mình. Chân nhấc cao thì vạt trước vắt trên đùi, vạt sau nằm dưới đùi
          const c = (i / R) | 0, nx = face[c * 2], nz = face[c * 2 + 1]; for (let g = 0; g < pills.length; g++) { const s = pills[g], ex = s[3] - s[0], ey = s[4] - s[1], ez = s[5] - s[2], len = Math.hypot(ex, ey, ez) || 1e-6; if (g > 1) { const w = pills[g - 2]; if (this.run[i] < Math.hypot(w[3] - w[0], w[4] - w[1], w[5] - w[2]) + 0.05) continue; }
            const dx = ex / len, dy = ey / len, dz = ez / len, px = q[o] - s[0], py = q[o + 1] - s[1], pz = q[o + 2] - s[2], al = px * dx + py * dy + pz * dz, r = s[6] + k.skin, over = al < 0 ? -al : al > len ? al - len : 0; if (over >= r) continue;
            // quay (0, -1, 0) thành hướng của khúc chân thì (nx, 0, nz) thành hướng này
            const w = 1 / Math.max(0.05, 1 - dy), hn = dx * nx + dz * nz, ax = nx - dx * hn * w, ay = hn, az = nz - dz * hn * w, h = px * ax + py * ay + pz * az, side = px * (dy * az - dz * ay) + py * (dz * ax - dx * az) + pz * (dx * ay - dy * ax), rr = r * r - over * over - side * side; if (rr <= 0) continue;
            let e = Math.sqrt(rr) - h; if (e > 0) { if (e > 0.08) e = 0.08; q[o] += ax * e; q[o + 1] += ay * e; q[o + 2] += az * e; out[o] += ax * e; out[o + 1] += ay * e; out[o + 2] += az * e; }
          } }
        else if (!this.shell || roof) for (const s of pills) { const ex = s[3] - s[0], ey = s[4] - s[1], ez = s[5] - s[2], e2 = ex * ex + ey * ey + ez * ez || 1e-6; let u = ((q[o] - s[0]) * ex + (q[o + 1] - s[1]) * ey + (q[o + 2] - s[2]) * ez) / e2; u = u < 0 ? 0 : u > 1 ? 1 : u; const x = q[o] - s[0] - ex * u, y = q[o + 1] - s[1] - ey * u, z = q[o + 2] - s[2] - ez * u, l = Math.hypot(x, y, z) || 1e-6, w = s[6] + k.skin; if (l < w) { const e = (w - l) / l; q[o] += x * e; q[o + 1] += y * e; q[o + 2] += z * e; out[o] += x * e; out[o + 1] += y * e; out[o + 2] += z * e; } }
        if (k.lift !== undefined) { const c = (i / R) | 0, e = q[o + 1] - tie[c * 3 + 1] - this.run[i] * k.lift; if (e > 0) { q[o + 1] -= e; out[o + 1] -= e; } }
        if (back) { const e = back[6 + i] - ((q[o] - back[0]) * back[3] + (q[o + 1] - back[1]) * back[4] + (q[o + 2] - back[2]) * back[5]); if (e > 0) { q[o] += back[3] * e; q[o + 1] += back[4] * e; q[o + 2] += back[5] * e; out[o] += back[3] * e; out[o + 1] += back[4] * e; out[o + 2] += back[5] * e; } }
        if (this.shell && !roof) { const s = this.shell; s.hull.push(q, o, s.gap[s.from + i], s.side, out); }
        else if (bell) { const x = q[o] - ox, z = q[o + 2] - oz, l = Math.hypot(x, z) || 1e-6; let w = bell(x, q[o + 1], z); if (w > 0) w += k.skin + 0.024; if (l < w && back) { /* tóc chỉ được đẩy thẳng ra sau lưng: đẩy toả ra quanh hông thì tóc trượt sang hai bên rồi quất ngang */ const b = Math.hypot(back[3], back[5]) || 1, bx = back[3] / b, bz = back[5] / b, side = x * bz - z * bx, e = Math.min(0.06, Math.sqrt(Math.max(0, w * w - side * side)) - (x * bx + z * bz)); if (e > 0) { q[o] += bx * e; q[o + 2] += bz * e; out[o] += bx * e; out[o + 2] += bz * e; } } else if (l < w) { const e = w / l - 1; q[o] += x * e; q[o + 2] += z * e; out[o] += x * e; out[o + 2] += z * e; } }
        if (back) { const d = (q[o] - goal[o]) * sx + (q[o + 2] - goal[o + 2]) * sz, m = this.run[i] * 0.34, e = Math.abs(d) > m * 0.5 ? Math.sign(d) * (m * 0.5 + m * 0.5 * Math.tanh((Math.abs(d) - m * 0.5) / (m * 0.5))) - d : 0; if (e) { q[o] += sx * e; q[o + 2] += sz * e; } }
        if (desk) { const x = q[o] * desk[1] - q[o + 2] * desk[0], z = q[o] * desk[0] + q[o + 2] * desk[1], a = z - desk[4] + 0.012, e = desk[6] - q[o + 1]; if (x > desk[2] && x < desk[3] && a > 0 && z < desk[5] && e > 0) { q[o] -= desk[0] * a; q[o + 2] -= desk[1] * a; out[o] -= desk[0] * a; out[o + 2] -= desk[1] * a; } }
        if (roof) { const w = roof(q[o], q[o + 2]) + k.skin; if (q[o + 1] < w) { out[o + 1] += w - q[o + 1]; q[o + 1] = w; } } if (q[o + 1] < floor) q[o + 1] = floor; }
    }
    if (hold > 0) { const e = Math.min(1, hold * hold * h * 34); for (let o = 0; o < n * 3; o++) q[o] += (goal[o] - q[o]) * e; }
    const inv = 1 / h; let cap = 14; for (let o = 0; o < n * 3; o += 3) { let x = (q[o] - p[o] - out[o] * 0.9) * inv - bx, y = (q[o + 1] - p[o + 1] - out[o + 1] * 0.9) * inv - by, z = (q[o + 2] - p[o + 2] - out[o + 2] * 0.9) * inv - bz; const l = Math.hypot(x, y, z); if (back) cap = Math.min(14, Math.max(this.got[o / 3], this.whip * 1.2)); else if (this.under) cap = Math.min(14, Math.max(this.got[o / 3], this.reel[(o / 3 / R) | 0] * 1.15)); /* tay áo cũng vậy: thân đẩy, vải duỗi chỉ đổi hướng chứ không tự sinh tốc độ, không thì tay áo quất như vòi nước dù tay vung khẽ */ /* lưng đẩy, lọn tóc duỗi chỉ đổi hướng bay chứ không sinh thêm tốc độ: không thì tóc tự bốc lên dù người đứng yên. Chỉ cái đầu vung mới quất tóc đi */ if (l > cap) { x *= cap / l; y *= cap / l; z *= cap / l; } v[o] = x + bx; v[o + 1] = y + by; v[o + 2] = z + bz; p[o] = q[o]; p[o + 1] = q[o + 1]; p[o + 2] = q[o + 2]; }
  }
  /** Ghi ma trận 3×4 của từng điểm vào `row`, bắt đầu từ khúc `b`. */
  write(row: Float32Array, b: number, tie: Float64Array, ref: Float64Array | null, grow: number) {
    const F = this.far, G = this.F0, p = this.p, s = this.rest; this.frames(p, tie, ref, F);
    for (let i = 0; i < this.n; i++) { const o = i * 9, w = (b + i) * 12, x = s[i * 3], y = s[i * 3 + 1], z = s[i * 3 + 2]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) T[r * 3 + c] = F[o + r * 3] * G[o + c * 3] + F[o + r * 3 + 1] * G[o + c * 3 + 1] + F[o + r * 3 + 2] * G[o + c * 3 + 2]; for (let r = 0; r < 3; r++) { row[w + r * 4] = T[r * 3] * grow; row[w + r * 4 + 1] = T[r * 3 + 1] * grow; row[w + r * 4 + 2] = T[r * 3 + 2] * grow; row[w + r * 4 + 3] = (p[i * 3 + r] - T[r * 3] * x - T[r * 3 + 1] * y - T[r * 3 + 2] * z) * grow; } }
  }
  get tied() { return this.tie0; }
}
