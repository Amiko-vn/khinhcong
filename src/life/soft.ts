import { axes } from './frame';

/** Hình viên thuốc để vải không chui qua: hai đầu và bán kính. */
export type Pill = [number, number, number, number, number, number, number];
export interface Feel {
  /** Vải bị gió giữ lại mạnh cỡ nào (mỗi giây); kéo về dáng gốc mạnh cỡ nào; tắt dần so với thân. */ drag: number; keep: number; calm: number; /** Co ngang được tới mấy phần; nếp gấp mở ra thêm được mấy phần ở gấu. */ fold: number; open: number; /** Dày bao nhiêu mét. */ skin: number; /** Cứng cỡ nào: 1 là không uốn được, 0 là gập đôi được. */ stiff: number;
}
const T = new Float64Array(9);
/** Một tấm vải treo: `C` cột, `R` hàng, hàng trên buộc vào người. Vị trí tính theo trục thế giới, gốc ở chân người. */
export class Sheet {
  readonly n: number; readonly p: Float64Array; private v: Float64Array; private q: Float64Array; private down: Float64Array; private wide: Float64Array; private F0: Float64Array; private far: Float64Array; private out: Float64Array; /** Từ chỗ buộc xuống tới mỗi điểm dài bao nhiêu. */ private run: Float64Array; fresh = true;
  constructor(readonly C: number, readonly R: number, readonly ring: boolean, private rest: Float64Array, private tie0: Float64Array, private k: Feel) {
    const n = (this.n = C * R); this.p = new Float64Array(n * 3); this.v = new Float64Array(n * 3); this.q = new Float64Array(n * 3); this.down = new Float64Array(n); this.wide = new Float64Array(n); this.F0 = new Float64Array(n * 9); this.far = new Float64Array(n * 9); this.out = new Float64Array(n * 3); this.run = new Float64Array(n);
    for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const i = c * R + r, a = r ? rest : tie0, j = r ? i - 1 : c, m = ((c + 1) % C) * R + r; this.down[i] = Math.hypot(rest[i * 3] - a[j * 3], rest[i * 3 + 1] - a[j * 3 + 1], rest[i * 3 + 2] - a[j * 3 + 2]); this.wide[i] = Math.hypot(rest[i * 3] - rest[m * 3], rest[i * 3 + 1] - rest[m * 3 + 1], rest[i * 3 + 2] - rest[m * 3 + 2]); }
    for (let i = 0; i < n; i++) this.run[i] = this.down[i] + (i % R ? this.run[i - 1] : 0); this.p.set(rest); this.base(null);
  }
  /** Ghi nhớ hệ trục lúc ở dáng gốc; `ref`: trục ngang của từng cột, không có thì đo theo hai cột bên cạnh. */
  base(ref: Float64Array | null) { this.frames(this.rest, this.tie0, ref, this.F0); }
  /** Hệ trục của từng điểm: xuôi theo thớ vải, ngang theo hàng. */
  private frames(p: Float64Array, tie: Float64Array, ref: Float64Array | null, out: Float64Array) {
    const { C, R } = this; for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) {
      const i = c * R + r, a = r ? p : tie, j = (r ? i - 1 : c) * 3, b = (r < R - 1 ? i + 1 : i) * 3; let tx = 1, ty = 0, tz = 0;
      if (ref) { tx = ref[c * 3]; ty = ref[c * 3 + 1]; tz = ref[c * 3 + 2]; } else if (C > 1) { const l = (this.ring ? (c + 1) % C : Math.min(C - 1, c + 1)) * R + r, m = (this.ring ? (c + C - 1) % C : Math.max(0, c - 1)) * R + r; tx = p[l * 3] - p[m * 3]; ty = p[l * 3 + 1] - p[m * 3 + 1]; tz = p[l * 3 + 2] - p[m * 3 + 2]; }
      axes(p[b] - a[j], p[b + 1] - a[j + 1], p[b + 2] - a[j + 2], tx, ty, tz, out, i * 9);
    }
  }
  /** Bày lại từ đầu theo dáng gốc `goal`. */
  lay(goal: Float64Array) { this.p.set(goal); this.v.fill(0); this.fresh = false; }
  /** Dời cả tấm: người vừa đi `(x, y, z)` mà vị trí thì tính từ chân người. */
  drift(x: number, y: number, z: number) { const p = this.p; for (let i = 0; i < p.length; i += 3) { p[i] -= x; p[i + 1] -= y; p[i + 2] -= z; } }
  get vel() { return this.v; }
  /** Một bước `h` giây. `goal`: chỗ của vải nếu cứng theo thân; `(bx, by, bz)`: vận tốc của thân; `(wx, wy, wz)`: gió; `bell`: cách trục hông ít nhất bao xa ở hướng (x, z), độ cao y, để tay áo không chui vào váy; `face`: mỗi cột quay mặt ra phía nào, để váy luôn trùm ngoài chân dù chân bước nhanh tới đâu. */
  step(h: number, tie: Float64Array, goal: Float64Array, bx: number, by: number, bz: number, wx: number, wy: number, wz: number, pills: Pill[], floor: number, t: number, bell: ((x: number, y: number, z: number) => number) | null = null, ox = 0, oz = 0, face: Float64Array | null = null) {
    const { C, R, p, v, q, n, k, down, wide, out } = this, air = 1 - Math.exp(-k.drag * h), calm = 1 - Math.exp(-k.calm * h), sp = Math.hypot(wx - bx, wy - by, wz - bz), fl = Math.min(9, sp * 0.55 + 0.25);
    for (let i = 0; i < n; i++) {
      const o = i * 3, r = i % R, c = (i / R) | 0, u = (r + 1) / R, a = t * (3.1 + Math.min(9, sp * 0.8)) - r * 1.5 + c * 1.9, g = fl * u; let vx = v[o], vy = v[o + 1], vz = v[o + 2];
      vx += (wx - vx) * air + (bx - vx) * calm + (goal[o] - p[o]) * k.keep * h; vy += (wy - vy) * air + (by - vy) * calm + (goal[o + 1] - p[o + 1]) * k.keep * h * 0.6 - 9.8 * h; vz += (wz - vz) * air + (bz - vz) * calm + (goal[o + 2] - p[o + 2]) * k.keep * h;
      vx += Math.sin(a) * g * h * 2.4; vz += Math.cos(a * 0.83 + 1.3) * g * h * 2.4; vy += Math.sin(a * 1.21 + c) * g * h * 1.3; q[o] = p[o] + vx * h; q[o + 1] = p[o + 1] + vy * h; q[o + 2] = p[o + 2] + vz * h;
    }
    const low = k.fold; out.fill(0);
    for (let it = 0; it < 4; it++) {
      for (let c = 0; c < C; c++) for (let r = 0; r < R; r++) { const i = c * R + r, o = i * 3; if (!r) { const a = c * 3, x = q[o] - tie[a], y = q[o + 1] - tie[a + 1], z = q[o + 2] - tie[a + 2], l = Math.hypot(x, y, z) || 1e-6, L = down[i], e = l > L ? L / l : l < L * 0.86 ? (L * 0.86) / l : 1; if (e !== 1) { q[o] = tie[a] + x * e; q[o + 1] = tie[a + 1] + y * e; q[o + 2] = tie[a + 2] + z * e; } }
        else { const a = o - 3, x = q[o] - q[a], y = q[o + 1] - q[a + 1], z = q[o + 2] - q[a + 2], l = Math.hypot(x, y, z) || 1e-6, L = down[i], e = l > L ? (l - L) / l : l < L * 0.86 ? (l - L * 0.86) / l : 0; if (e) { const w = 0.24; q[a] += x * e * w; q[a + 1] += y * e * w; q[a + 2] += z * e * w; q[o] -= x * e * (1 - w); q[o + 1] -= y * e * (1 - w); q[o + 2] -= z * e * (1 - w); } } }
      // vải cong chứ không gập đôi: hai điểm cách nhau một điểm thì không được lại gần quá
      for (let c = 0; c < C; c++) for (let r = 1; r < R; r++) { const o = (c * R + r) * 3, a = o - 6, T = r === 1, L = (down[c * R + r] + down[c * R + r - 1]) * k.stiff, x = q[o] - (T ? tie[c * 3] : q[a]), y = q[o + 1] - (T ? tie[c * 3 + 1] : q[a + 1]), z = q[o + 2] - (T ? tie[c * 3 + 2] : q[a + 2]), l = Math.hypot(x, y, z) || 1e-6; if (l < L) { const e = (L / l - 1) * (T ? 0.7 : 0.45); q[o] += x * e; q[o + 1] += y * e; q[o + 2] += z * e; if (!T) { q[a] -= x * e * 0.55; q[a + 1] -= y * e * 0.55; q[a + 2] -= z * e * 0.55; } } }
      if (C > 1) for (let c = 0; c < (this.ring ? C : C - 1); c++) for (let r = 0; r < R; r++) { const i = c * R + r, m = ((c + 1) % C) * R + r, o = i * 3, a = m * 3, x = q[a] - q[o], y = q[a + 1] - q[o + 1], z = q[a + 2] - q[o + 2], l = Math.hypot(x, y, z) || 1e-6, L = wide[i], top = 1.02 + (k.open * (r + 1)) / R, e = l > L * top ? (l - L * top) / l : l < L * low ? ((l - L * low) / l) * 0.5 : 0; if (e) { const w = e * 0.5; q[o] += x * w; q[o + 1] += y * w; q[o + 2] += z * w; q[a] -= x * w; q[a + 1] -= y * w; q[a + 2] -= z * w; } }
      for (let i = 0; i < n; i++) { const o = i * 3;
        if (face) { // váy luôn phủ ngoài chân. Chân đang đứng hay chếch: đẩy ngang ra phía cột vải ấy quay mặt. Đùi nhấc gần ngang: vải vắt trên đùi rồi rủ xuống trước gối
          const c = (i / R) | 0, nx = face[c * 2], nz = face[c * 2 + 1]; for (let g = 0; g < pills.length; g++) { const s = pills[g], up_ = g > 1 ? pills[g - 2] : null, L = this.run[i] - (up_ ? Math.hypot(up_[3] - up_[0], up_[4] - up_[1], up_[5] - up_[2]) + 0.05 : 0); if (L <= 0) continue;
            const ex = s[3] - s[0], ey = s[4] - s[1], ez = s[5] - s[2], len = Math.hypot(ex, ey, ez) || 1e-6, fy = ey / len, r = s[6] + k.skin, px = q[o] - s[0], py = q[o + 1] - s[1], pz = q[o + 2] - s[2], fh = Math.hypot(ex, ez) || 1e-6, al = (ex * nx + ez * nz) / fh; let e = 0, y = 0;
            if (fy < -0.35) { const u = py / ey; if (u > -0.10 && u < 1.10) { const uu = u < 0 ? 0 : u > 1 ? 1 : u, x = px - ex * uu, z = pz - ez * uu, a = x * nz - z * nx; if (a < r && a > -r) { const t = Math.min(2.2, fh / -ey); e = Math.sqrt(r * r - a * a) * Math.sqrt(1 + t * t * al * al) - (x * nx + z * nz); } } }
            else if (al > 0.35) { const u = Math.min(1, L / (len + 0.04)), x = px - ex * u, z = pz - ez * u, a = x * nz - z * nx; if (a < r * 1.2 && a > -r * 1.2) { if (L < len + 0.04) { y = s[1] + ey * u + r - q[o + 1]; if (py - ey * u < r) e = -0.02 - (x * nx + z * nz); } else if (py < ey + r) e = r - (x * nx + z * nz); } }
            else if (al > -0.35) { const u = Math.max(0, Math.min(1, (px * ex + pz * ez) / (fh * fh))), dy = py - ey * u; if (dy < r && dy > -r) e = Math.sqrt(r * r - dy * dy) - ((px - ex * u) * nx + (pz - ez * u) * nz); }
            if (e > 0) { if (e > 0.08) e = 0.08; q[o] += nx * e; q[o + 2] += nz * e; out[o] += nx * e; out[o + 2] += nz * e; } if (y > 0) { if (y > 0.08) y = 0.08; q[o + 1] += y; out[o + 1] += y; }
          } }
        else for (const s of pills) { const ex = s[3] - s[0], ey = s[4] - s[1], ez = s[5] - s[2], e2 = ex * ex + ey * ey + ez * ez || 1e-6; let u = ((q[o] - s[0]) * ex + (q[o + 1] - s[1]) * ey + (q[o + 2] - s[2]) * ez) / e2; u = u < 0 ? 0 : u > 1 ? 1 : u; const x = q[o] - s[0] - ex * u, y = q[o + 1] - s[1] - ey * u, z = q[o + 2] - s[2] - ez * u, l = Math.hypot(x, y, z) || 1e-6, w = s[6] + k.skin; if (l < w) { const e = (w - l) / l; q[o] += x * e; q[o + 1] += y * e; q[o + 2] += z * e; out[o] += x * e; out[o + 1] += y * e; out[o + 2] += z * e; } }
        if (bell) { const x = q[o] - ox, z = q[o + 2] - oz, l = Math.hypot(x, z) || 1e-6; let w = bell(x, q[o + 1], z); if (w > 0) w += k.skin + 0.024; if (l < w) { const e = w / l - 1; q[o] += x * e; q[o + 2] += z * e; out[o] += x * e; out[o + 2] += z * e; } }
        if (q[o + 1] < floor) q[o + 1] = floor; }
    }
    const inv = 1 / h, cap = 14; for (let o = 0; o < n * 3; o += 3) { let x = (q[o] - p[o] - out[o] * 0.9) * inv - bx, y = (q[o + 1] - p[o + 1] - out[o + 1] * 0.9) * inv - by, z = (q[o + 2] - p[o + 2] - out[o + 2] * 0.9) * inv - bz; const l = Math.hypot(x, y, z); if (l > cap) { x *= cap / l; y *= cap / l; z *= cap / l; } v[o] = x + bx; v[o + 1] = y + by; v[o + 2] = z + bz; p[o] = q[o]; p[o + 1] = q[o + 1]; p[o + 2] = q[o + 2]; }
  }
  /** Ghi ma trận 3×4 của từng điểm vào `row`, bắt đầu từ khúc `b`. */
  write(row: Float32Array, b: number, tie: Float64Array, ref: Float64Array | null, grow: number) {
    const F = this.far, G = this.F0, p = this.p, s = this.rest; this.frames(p, tie, ref, F);
    for (let i = 0; i < this.n; i++) { const o = i * 9, w = (b + i) * 12, x = s[i * 3], y = s[i * 3 + 1], z = s[i * 3 + 2]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) T[r * 3 + c] = F[o + r * 3] * G[o + c * 3] + F[o + r * 3 + 1] * G[o + c * 3 + 1] + F[o + r * 3 + 2] * G[o + c * 3 + 2]; for (let r = 0; r < 3; r++) { row[w + r * 4] = T[r * 3] * grow; row[w + r * 4 + 1] = T[r * 3 + 1] * grow; row[w + r * 4 + 2] = T[r * 3 + 2] * grow; row[w + r * 4 + 3] = (p[i * 3 + r] - T[r * 3] * x - T[r * 3 + 1] * y - T[r * 3 + 2] * z) * grow; } }
  }
  get tied() { return this.tie0; }
}
