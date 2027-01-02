import * as THREE from 'three';
import { clamp, mix, sstep } from '../core/noise';
import type { Patch } from './footing';

/**
 * Vải của bộ áo. Mỗi mảnh là một lưới điểm điều khiển thưa treo từ đai xuống; các điểm trên cùng một sợi dọc nối nhau bằng đoạn không co không giãn,
 * nên vải chỉ uốn cong được chứ không dồn cục. Mặt áo vẽ ra là mặt cong trơn (B-spline) đi theo lưới đó, có bề dày và mép bo tròn.
 * Mọi phép tính nằm trong hệ toạ độ của hông: x sang trái người, y lên, z ra trước, đơn vị mét.
 */
export type P3 = [number, number, number];
export interface Cut {
  name: string; cols: number; rows: number;
  /** Dáng khi đứng yên. */
  rest: (c: number, r: number) => P3;
  /** 0: mảnh giữa, vắt ngang cả hai chân; 1 hoặc -1: mảnh ôm bên trái hoặc bên phải. */
  own: 0 | 1 | -1;
  /** 1: cột này luôn nằm trước (trên) chân, -1: luôn nằm sau (dưới) chân. */
  face: (c: number) => 1 | -1;
  /** Khoảng hở so với chân, theo cột. */
  pad: (c: number) => number;
  /** Sức bắt gió, độ phồng ra ngoài khi có gió, biên độ (m, ở gấu, khi gió mạnh nhất) và pha của sóng chạy dọc tà. */
  drag: number; flare: number; wave: number; phase: number;
  /** Xếp ly giữa cột c và c + 1 mở thêm được bao nhiêu phần bề ngang khi tà tung ra. */
  open: (c: number) => number;
  /** Góc bốc lên cao nhất so với phương rủ xuống (rad). */
  high: number;
  /** Độ cứng ngang khi bị ép (1 là không gập được) và độ cứng khi uốn dọc. */
  crisp: number; bend: number;
  /** Số cột đầu là dải lót khâu vào mép: nhẹ, chỉ đi theo mép chứ không kéo ngược lại. */
  tag?: number;
  /** Dải lót đó khi đứng yên phải luồn ra sau mảnh nào; mép kia của mảnh nằm áp dưới mảnh nào. */
  veil?: number; hug?: number;
  /** Váy liền: hai mép của mảnh này khâu vào mép mảnh `veil` và mảnh `hug`, chặt cỡ nào (0 tới 1), lúc đi lúc bay cũng không hé. */
  sewn?: number;
  /** Dây đeo có đính ngọc: cả dây đung đưa như một thanh hơi dẻo, không gập khúc. */
  stiff?: number;
}
/** Các cột `cols` của mảnh ngoài luôn nằm ngoài mặt mảnh trong (xét từ cột `from` tới `to`), cách ít nhất `gap`; `share`: phần nhường của mảnh trong. */
export interface Lap { over: number; cols: number[]; under: number; from: number; to: number; gap: number; share: number; /** Các cột ở mép mảnh trong phải nằm dưới mặt mảnh ngoài. */ rim: number[]; /** Ra ngoài mép mảnh trong bao xa (tính theo bề ngang một ô) vẫn còn giữ thứ tự. */ reach?: number; /** Mảnh ngoài là dây đeo: nằm lên mặt áo chứ không bị mặt áo hất văng; giá trị là số hàng của áo ứng với một hàng của dây. */ hang?: number }
/** Một mặt áo vẽ ra từ các cột `from`..`to` của mảnh `cut`. */
export interface Skin {
  cut: number; from: number; to: number; cols: number; rows: number;
  /** Đường gấu: tỉ lệ chiều dài tại mỗi vị trí ngang. */
  hem: (u: number) => number;
  /** Khoảng hở tối thiểu của mặt vẽ so với chân. */
  clear: number;
  /** Chiều pháp tuyến ra ngoài so với chiều cột. */
  out: 1 | -1; lift: number; thick: number;
  /** Khoảng ngang của ô ảnh trong tấm ảnh chung. */
  tile: [number, number];
  /** Màu trơn cho mặt trong (và mặt ngoài nếu `plain`), theo vị trí. */
  lining: (u: number, k: number) => P3; plain?: boolean;
  /** Nếp gấp mềm: độ nhô (m) theo vị trí. */
  fold: (u: number, k: number) => number;
}
/** Tình trạng thân người ở một khung hình. `joint`: hông, gối, cổ chân, mũi, gót của chân trái rồi chân phải. */
export class Stance {
  q = new THREE.Quaternion(); o = new THREE.Vector3(); belt = new THREE.Matrix4(); joint = new Float64Array(30);
  copy(s: Stance) { this.q.copy(s.q); this.o.copy(s.o); this.belt.copy(s.belt); this.joint.set(s.joint); return this; }
}
/** air: gió thổi qua người; push: quán tính khi người tăng giảm tốc; calm: 1 khi đứng yên. */
/** `floor`: mặt sàn phẳng dưới chân (rất thấp là đang bay); `pad`: mặt đất gồ ghề quanh chân, có thì dùng thay sàn phẳng. */
export interface Weather { air: THREE.Vector3; push: THREE.Vector3; floor: number; pad?: Patch; calm: number }

/** Một chân nhìn ngang: chuỗi nút trên hông, hông, gối, cổ chân, mũi chân (hoặc gót), mỗi nút có bán kính riêng. */
class Limb {
  x = new Float64Array(5); y = new Float64Array(5); z = new Float64Array(5); r: Float64Array;
  ey = new Float64Array(4); ez = new Float64Array(4); il = new Float64Array(4); wl = new Float64Array(5); ny = new Float64Array(4); nz = new Float64Array(4);
  /** Ngoài hai mức này theo chiều ngang thì chắc chắn không chạm. */
  hi = 0; lo = 0;
  constructor(private base: number[]) { this.r = new Float64Array(base); }
  /** Lấy các khớp đã pha giữa hai khung hình. */
  set(a: Float64Array, b: Float64Array, t: number, at: number, end: number) {
    const { x, y, z, r, base, ey, ez, il, wl, ny, nz } = this; let wide = 0;
    for (let i = 1; i < 5; i++) { const k = (at + (i === 4 ? end : i - 1)) * 3; x[i] = a[k] + (b[k] - a[k]) * t; y[i] = a[k + 1] + (b[k + 1] - a[k + 1]) * t; z[i] = a[k + 2] + (b[k + 2] - a[k + 2]) * t; }
    x[0] = x[1]; y[0] = y[1] + 0.16; z[0] = z[1];
    for (let i = 0; i < 4; i++) { const dy = y[i + 1] - y[i], dz = z[i + 1] - z[i], l = Math.sqrt(dy * dy + dz * dz) || 1e-6; ey[i] = dy; ez[i] = dz; il[i] = 1 / (l * l); ny[i] = dz / l; nz[i] = -dy / l; const m = (x[i + 1] - x[i]) / l; if (i === 1) wide = sstep(0.55, 1.1, Math.abs(m)); wl[i] = 1 / (LAT * Math.min(2, Math.sqrt(1 + m * m))); } // chân dang ra thì lát cắt ngang rộng hơn
    wl[4] = wl[3]; for (let i = 3; i > 0; i--) wl[i] = (wl[i] + wl[i - 1]) * 0.5; // tính theo nút để không nhảy bậc giữa hai đoạn
    { const up = sstep(-0.65, 0.05, -nz[1]); r[0] = base[0] + 0.045 * up; r[1] = base[1] + 0.010 * up + 0.010 * wide; r[2] = base[2] + 0.008 * wide; } // đùi co cao thì bắp đùi độn lên sát đai, dang rộng thì ống quần căng ra
    this.hi = -9; this.lo = 9; for (let i = 0; i < 5; i++) { const e = (r[i] + 0.03) / wl[i]; this.hi = Math.max(this.hi, x[i] + e); this.lo = Math.min(this.lo, x[i] - e); }
  }
}

/** Bán kính chân kể cả quần và ủng, đo trên hero.glb: trên hông, hông, gối, cổ chân, mũi chân (gót); mặt trước và mặt sau. Quần rộng hơn thì sửa ở đây. `LAT`: bề ngang so với bề trước sau. */
export const LEG = { fore: [0.032, 0.080, 0.073, 0.072, 0.045], rear: [0.032, 0.080, 0.078, 0.073, 0.045] }; const LAT = 0.95;
/** Kết quả của `touch`: quãng cần dời, độ sâu tính về phía đúng, độ lệch ngang, bán kính, hướng về phía đúng. */
/** Kết quả của `touch` và vài số truyền vào nó: 0-2 đoạn đẩy ra, 3 `ts`, 4 `tw`, 5 `tr`, 6-7 hướng ra khỏi mặt chân, 8 `soft`, 9 bề dày đệm, 10 phần tốc độ được truyền, 11-13 một điểm nháp.
 * Để trong một mảng số thực chứ không để biến rời: mỗi khung hình gọi mấy vạn lần, biến rời và tham số số thực làm máy đẻ ra hàng MB rác rồi phải dừng để dọn. */
const HIT = new Float64Array(14), PAD = 9, CALM = 10, DOT = 11; /** Đang xét dải lót: phía trong chân chỉ chắn đúng bề rộng của chân, không chắn cả khoảng giữa hai chân. */ let slim = false;
/**
 * Điểm (x, y, z) có chạm chân không; nếu có thì (mx, my, mz) là quãng cần dời. Nửa "tường" của chân (w <= 0) chỉ cho vải ở đúng phía `face`,
 * nửa kia tròn nên vải trượt qua được; `face` = 0: phía nào gần thì ra phía đó. Trả về 0: không chạm, 1: chạm, 2: đang ở sai phía, cần đưa về từ từ.
 */
function touch(L: Limb, A: Float64Array, i: number, face: number, o: number, mid: boolean): number {
  const x = A[i], y = A[i + 1], z = A[i + 2], pad = HIT[PAD];
  HIT[3] = 1; if (o > 0 ? x > L.hi : x < L.lo) return 0;
  let b = 1e9, bs = 0, bt = 0, by = 0, bz = 0, w = 0, q0 = 1, near = 1e9;
  for (let s = 0; s < 4; s++) { // đoạn chân gần nhất; phía ngoài chân thì tính cả độ lệch ngang, vì đùi có thể dang ra
    const wy = y - L.y[s], wz = z - L.z[s]; let t = (wy * L.ey[s] + wz * L.ez[s]) * L.il[s]; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dy = wy - t * L.ey[s], dz = wz - t * L.ez[s], d = dy * dy + dz * dz, q = L.wl[s] + (L.wl[s + 1] - L.wl[s]) * t, v = o * (x - L.x[s] - (L.x[s + 1] - L.x[s]) * t) * q, e = v > 0 ? d + v * v : d;
    if (e < near) { near = e; b = d; bs = s; bt = t; by = dy; bz = dz; w = v; q0 = q; }
  }
  const r = HIT[5] = L.r[bs] + (L.r[bs + 1] - L.r[bs]) * bt + pad; HIT[4] = w; if (w >= r) return 0;
  const d = Math.sqrt(b) || 1e-6;
  if (bs === 3 && bt >= 1) { // qua khỏi mũi chân hoặc gót: chỉ là một đầu tròn
    const e = w > 0 ? Math.sqrt(b + w * w) : d; if (e >= r) return 0; const q = (r - e) / e; HIT[0] = w > 0 ? o * w * q / q0 : 0; HIT[1] = by * q; HIT[2] = bz * q; return 1;
  }
  let ny = L.ny[bs], nz = L.nz[bs]; if (bt <= 0 && bs > 0) { ny += L.ny[bs - 1]; nz += L.nz[bs - 1]; } else if (bt >= 1 && bs < 3) { ny += L.ny[bs + 1]; nz += L.nz[bs + 1]; }
  const sg = !face ? 1 : by * ny + bz * nz >= 0 ? face : -face, s = HIT[3] = sg * d; HIT[6] = by * sg / d; HIT[7] = bz * sg / d;
  if (w > 0 && (s > 0 || !mid)) {
    const e = Math.sqrt(w * w + b); if (e >= r) return 0; const q = (r - e) / e; HIT[0] = o * w * q / q0; HIT[1] = by * q; HIT[2] = bz * q;
    if (HIT[8] > 0 && s > 0.3 * e) { const v = HIT[8] * sstep(0.3, 0.9, s / e), f = (Math.sqrt(r * r - w * w) - s) * v, u = 1 - v; HIT[0] *= u; HIT[1] = HIT[1] * u + HIT[6] * f; HIT[2] = HIT[2] * u + HIT[7] * f; } // đứng yên: vải vắt thẳng qua gối, không trượt sang bên
    return 1;
  }
  if (s >= r) return 0;
  if (slim && w <= 0) { if (w <= -r) return 0; const f = Math.sqrt(r * r - w * w) - s; if (f <= 0) return 0; HIT[0] = 0; HIT[1] = HIT[6] * f; HIT[2] = HIT[7] * f; return s < 0 ? 2 : 1; }
  if (s < 0) { const side = r - w; if (w > 0 || side < r - s) { HIT[0] = o * side / q0; HIT[1] = HIT[2] = 0; return 2; } }
  HIT[0] = 0; HIT[1] = HIT[6] * (r - s); HIT[2] = HIT[7] * (r - s); return s < 0 ? 2 : 1;
}

/** Trọng số B-spline bậc ba tại x trên n điểm; hai đầu đi đúng qua điểm biên. */
function basis(x: number, n: number): [number, number, number, number, number] {
  const i = Math.max(0, Math.min(n - 2, Math.floor(x))), t = x - i, u = 1 - t, w = [u * u * u / 6, (3 * t * t * t - 6 * t * t + 4) / 6, (3 * u * u * u - 6 * u * u + 4) / 6, t * t * t / 6];
  if (n < 4) { // ba cột: gộp về ba điểm đầu
    const a = [0, 0, 0, 0]; const add = (k: number, v: number) => { if (k < 0) { add(0, 2 * v); add(1, -v); } else if (k > n - 1) { add(n - 1, 2 * v); add(n - 2, -v); } else a[k] += v; };
    for (let k = 0; k < 4; k++) add(i - 1 + k, w[k]); return [0, a[0], a[1], a[2], 0];
  }
  if (i === 0) return [0, w[1] + 2 * w[0], w[2] - w[0], w[3], 0];
  if (i === n - 2) return [n - 4, 0, w[0], w[1] - w[3], w[2] + 2 * w[3]];
  return [i - 1, w[0], w[1], w[2], w[3]];
}

/** Vóc người mặc áo. `belt`: nửa rộng, nửa dày, tâm z, mép dưới của đai (hệ của đai); `hip`: bầu hông rx, ry, rz, tâm y, tâm z; `stand`: các khớp chân khi đứng thẳng, cùng thứ tự với `Stance.joint`. */
export interface Girth { belt: readonly number[]; hip: readonly number[]; fore: number[]; rear: number[]; stand: ArrayLike<number> }
interface Face extends Skin { at: number; iu: Int32Array; wu: Float64Array; ir: Int32Array; wr: Float64Array; ks: Float64Array; us: Float64Array; fd: Float64Array; B: Float64Array; M: Float64Array; N: Float64Array }

/** Mấy sợi dọc ở ngay bên hông: sát đai thì nằm trên hay dưới đùi đều được. */
const aside = (q: Cut, c: number) => q.own !== 0 && Math.abs(c - q.cols * 0.61) < 1.8;
/** Các khớp chân khi đứng thẳng, cùng thứ tự với `Stance.joint`. */
const STAND = [1, -1].flatMap(s => [[0.082, -0.02, 0.026], [0.088, -0.46, 0], [0.095, -0.88, 0], [0.10, -0.93, 0.18], [0.095, -0.92, -0.055]].flatMap(p => [p[0] * s, p[1], p[2]]));
/** Vóc của nhân vật chính. */
export const HERO: Girth = { belt: [0.150, 0.107, 0.046, 0.098], hip: [0.124, 0.15, 0.080, 0.01, 0.030], ...LEG, stand: STAND };
const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0);
export class Drape {
  /** Vị trí và pháp tuyến (hướng ra ngoài) của các điểm điều khiển. */
  P: Float64Array; N: Float64Array; private V: Float64Array; private Q: Float64Array; private R: Float64Array; private n = 0;
  at: number[] = []; mesh: THREE.Mesh;
  private ca: Int32Array; private cb: Int32Array; private cl: Float64Array; private ke: Float64Array; private kc: Float64Array; private wa: Float64Array; private wb: Float64Array;
  private ta: Int32Array; private tk: Float64Array; private far: Float64Array; private kind: Uint8Array; private RN: Float64Array; private mul = new Float64Array(8); private wid: Float64Array; private T: Float64Array; private S: Float64Array; private swing = 0; private ope = 0; private wide = 1; follow = 0.6; kick = [0.95, 0.9]; dull = 0.97; sag = 0.25; firm = 6; sail = 0.32; fan = 3.6; curl = 0.6; ease = 0.002; tack = 0.4; press = 22; private loft = 0; private stiff = 1;
  private fore: Limb[]; private rear: Limb[]; private GB: Float64Array; private GH: Float64Array; private stand: ArrayLike<number>; /** Mỗi bước nhỏ dài nhiều nhất bao nhiêu giây, và nhiều nhất mấy bước một khung. */ pace = 0.0022; most = 14; least = 3; /** Dồn vải lại còn mấy phần chiều dài: lúc quỳ, ngồi bệt thì tà không trải ra quá xa. */ gather = 1; /** Riêng từng mảnh được dài thêm mấy phần so với `gather`; không ghi thì như nhau. */ spare: number[] | null = null; private pan: Uint8Array = new Uint8Array(0);
  private was = new Stance(); private fresh = true; private faces: Face[] = []; private pos: Float32Array; private nor: Float32Array;

  constructor(private cuts: Cut[], private laps: Lap[], skins: Skin[], mat: THREE.Material, G: Girth = HERO) {
    this.fore = [new Limb(G.fore), new Limb(G.fore)]; this.rear = [new Limb(G.rear), new Limb(G.rear)]; this.GB = Float64Array.from(G.belt); this.GH = Float64Array.from(G.hip); this.stand = G.stand;
    for (const q of cuts) { this.at.push(this.n); this.n += q.cols * q.rows; } this.pan = new Uint8Array(this.n); for (let m = 0; m < cuts.length; m++) this.pan.fill(m, this.at[m], this.at[m] + cuts[m].cols * cuts[m].rows);
    const n = this.n, F = () => new Float64Array(n * 3); this.RN = F(); this.P = F(); this.N = F(); this.V = F(); this.Q = F(); this.R = F(); this.T = F(); this.S = F(); this.far = new Float64Array(n);
    const { R } = this, links: number[][] = [], bends: number[][] = [];
    cuts.forEach((q, m) => {
      const a = this.at[m], id = (c: number, r: number) => a + r * q.cols + c, len = (i: number, j: number) => Math.hypot(R[i * 3] - R[j * 3], R[i * 3 + 1] - R[j * 3 + 1], R[i * 3 + 2] - R[j * 3 + 2]);
      for (let r = 0; r < q.rows; r++) for (let c = 0; c < q.cols; c++) R.set(q.rest(c, r), id(c, r) * 3);
      const T = q.tag ?? 0, tag = (i: number) => (i - a) % q.cols < T, link = (i: number, j: number, ke: number, kc: number, kind: number) => { const ti = tag(i), tj = tag(j); links.push([i, j, len(i, j), ke, ti || tj ? Math.min(kc, 0.12) : kc, i - a < q.cols || (tj && !ti) ? 0 : 1, j - a < q.cols || (ti && !tj) ? 0 : 1, kind, 0]); };
      for (let r = 1; r < q.rows; r++) {
        for (let c = 0; c < q.cols; c++) { link(id(c, r - 1), id(c, r), 1, 1, 0); this.far[id(c, r)] = this.far[id(c, r - 1)] + len(id(c, r), id(c, r - 1)); }
        for (let c = 0; c + 1 < q.cols; c++) { link(id(c, r), id(c + 1, r), 0.9, q.crisp, 1); links[links.length - 1][8] = q.open(c) * r / (q.rows - 1); link(id(c, r - 1), id(c + 1, r), 0.12, 0.12, 2); link(id(c + 1, r - 1), id(c, r), 0.12, 0.12, 2); }
        for (let s = 2; s < Math.min(5, q.cols); s++) for (let c = T; c + s < q.cols; c++) { link(id(c, r), id(c + s, r), 0.05, q.crisp * 0.8, 3); let o = 0; for (let e = 0; e < s; e++) o += q.open(c + e) / s; links[links.length - 1][8] = o * r / (q.rows - 1); }
        if (q.stiff) for (const s of [2, 3, 5]) if (r >= s) { link(id(0, r - s), id(0, r), 1, q.stiff, 0); }
        if (r + 1 < q.rows) for (let c = 0; c < q.cols; c++) bends.push([id(c, r - 1), id(c, r), id(c, r + 1), q.bend, r === 1 ? 0 : 1]);
      }
    });
    const I = (k: number) => new Int32Array(links.map(l => l[k])), D = (k: number) => new Float64Array(links.map(l => l[k])); this.ca = I(0); this.cb = I(1); this.cl = D(2); this.ke = D(3); this.kc = D(4); this.kind = new Uint8Array(links.map(l => l[7])); this.wid = D(8);
    this.wa = new Float64Array(links.map(l => (l[5] ? (l[6] ? 0.5 : 1) : 0))); this.wb = new Float64Array(links.map(l => (l[6] ? (l[5] ? 0.5 : 1) : 0)));
    this.ta = new Int32Array(bends.flatMap(b => b.slice(0, 3))); this.tk = new Float64Array(bends.map(b => b[3]));

    // --- lưới vẽ ---
    let vn = 0; const idx: number[] = [], uv: number[] = [], tone: number[] = [];
    for (const s of skins) {
      const { cols, rows } = cuts[s.cut], W = s.cols, H = s.rows, E = 2 * H + W - 2, f = { ...s, at: vn, iu: new Int32Array(W * 4), wu: new Float64Array(W * 4), ir: new Int32Array(W * H), wr: new Float64Array(W * H * 4), us: new Float64Array(W), ks: new Float64Array(H), fd: new Float64Array(W * H), B: new Float64Array(rows * W * 3), M: new Float64Array(W * H * 3), N: new Float64Array(W * H * 3) } as Face;
      for (let i = 0; i < W; i++) { const u = f.us[i] = i / (W - 1), b = basis(mix(s.from, s.to, u), cols); for (let k = 0; k < 4; k++) { f.iu[i * 4 + k] = Math.min(cols - 1, b[0] + k); f.wu[i * 4 + k] = b[k + 1]; } }
      for (let j = 0; j < H; j++) { f.ks[j] = j / (H - 1); for (let i = 0; i < W; i++) { const k = f.ks[j] * s.hem(f.us[i]), b = basis(k * (rows - 1), rows), v = j * W + i; f.ir[v] = b[0]; for (let e = 0; e < 4; e++) f.wr[v * 4 + e] = b[e + 1]; f.fd[v] = s.fold(f.us[i], k); } }
      const put = (i: number, j: number, inner: boolean) => { const k = f.ks[j]; uv.push(mix(s.tile[0], s.tile[1], f.us[i]), 1 - k); tone.push(...s.lining(f.us[i], k * s.hem(f.us[i])), inner || s.plain ? 1 : 0); };
      for (const inner of [false, true]) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) put(i, j, inner);
      const flip = s.out < 0, tri = (a: number, b: number, c: number) => (flip ? idx.push(a, c, b) : idx.push(a, b, c));
      for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const a = vn + j * W + i, b = a + W, o = W * H; tri(a, b, a + 1); tri(a + 1, b, b + 1); tri(a + o, a + o + 1, b + o); tri(a + o + 1, b + o + 1, b + o); }
      // viền bo quanh mép: xuống mép trái, ngang gấu, lên mép phải
      const rim: number[] = []; for (let j = 0; j < H; j++) rim.push(j * W); for (let i = 1; i < W; i++) rim.push((H - 1) * W + i); for (let j = H - 2; j >= 0; j--) rim.push(j * W + W - 1);
      const base = vn + W * H * 2; for (let q = 0; q < 3; q++) for (const v of rim) put(v % W, (v / W) | 0, q > 0); // sống mép cùng màu mặt trong, nhìn nghiêng không thành nét đen đứt quãng
      const ring = (q: number, e: number) => (q === 0 ? vn + rim[e] : q === 4 ? vn + W * H + rim[e] : base + (q - 1) * E + e);
      for (let q = 0; q < 4; q++) for (let e = 0; e < E - 1; e++) { const a = ring(q, e), b = ring(q, e + 1), c = ring(q + 1, e), d = ring(q + 1, e + 1); tri(a, c, b); tri(b, c, d); }
      vn += W * H * 2 + E * 3; this.faces.push(f);
    }
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(vn * 3); this.nor = new Float32Array(vn * 3);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 4)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
  }

  reset() { this.fresh = true; this.ope = 0; }
  /** Người vừa được dời sang chỗ khác: vải đi theo nguyên vẹn, không bị quăng. */ moved = false;

  /** Tiến một khung hình: thân trượt dần từ tư thế trước tới tư thế này qua các bước nhỏ. */
  step(dt: number, now: Stance, w: Weather) {
    { const up = w.floor < -1 ? 1 : 0; this.loft = this.fresh ? up : mix(this.loft, up, 1 - Math.exp(-4 * dt)); } // rời đất một lúc thì tà mới bung hết
    if (this.moved) { this.moved = false; this.was.q.copy(now.q); this.was.o.copy(now.o); this.was.belt.copy(now.belt); }
    if (this.fresh) { // vừa đặt vào chỗ mới: áo mặc vào lúc chân còn đứng thẳng, rồi chân mới co dần tới tư thế này, nên vải luôn nằm đúng phía của chân; rủ xong mới vẽ
      this.fresh = false; this.was.copy(now); this.was.joint.set(this.stand); this.P.set(this.R); this.V.fill(0); this.normals(); this.RN.set(this.N); this.aim(now, w); this.S.set(this.T); for (let i = 1; i <= 100; i++) { this.sub(0.004, now, Math.min(1, i / 50), w, 0.86); if (i % 8 === 0) this.normals(); }
    } else if (dt > 0) { this.aim(now, w); const n = Math.max(this.least, Math.min(this.most, Math.ceil(dt / this.pace))); for (let i = 1; i <= n; i++) this.sub(dt / n, now, i / n, w, 1, 1 / n); }
    this.was.copy(now); this.normals();
  }

  /**
   * Dáng mà mỗi sợi dọc muốn nằm theo ở khung hình này: ở đai theo độ xoè của áo, rồi uốn dần sang hướng của hợp lực giữa sức nặng và gió, có sóng chạy từ đai xuống gấu.
   * Vì đường này luôn trơn và không bao giờ quá góc `high` nên tà không nhàu, không lật lên mặt. Kết quả là toạ độ so với điểm buộc ở đai.
   */
  private aim(now: Stance, w: Weather) {
    const { cuts, R, RN, T, S, va, vb, vc } = this; S.set(T);
    const inv = this.qa.copy(now.q).invert(), up = va.set(0, 1, 0).applyQuaternion(inv), A = vb.copy(w.air).applyQuaternion(inv), lean = sstep(0.45, 1.1, Math.acos(clamp(up.y, -1, 1)));
    // người đứng thẳng: áo rủ theo phương đứng; người nghiêng nhiều (đang bay, lộn vòng): áo nằm dọc theo người
    const e = this.m.makeRotationFromQuaternion(this.qd.setFromUnitVectors(UP, up).slerp(inv.identity(), lean)).elements, dx = -e[4], dy = -e[5], dz = -e[6];
    const sp = A.length(), blow = sstep(1.5, 7, sp), au = -(A.x * dx + A.y * dy + A.z * dz), hx = A.x + dx * au, hy = A.y + dy * au, hz = A.z + dz * au, free = 1 - w.calm, loft = this.loft * free;
    // gối bên nào co lên thì tà trước dạt về phía chân kia, rủ dọc chân trụ
    const J = now.joint, bent = (j: number) => sstep(0.12, 0.38, J[j * 15 + 5] - J[j * 15 + 2]), dodge = 0.075 * (bent(1) - bent(0)), b1 = now.belt.elements; for (let j = 0; j < 2; j++) this.fore[j].set(J, J, 0, j * 5, 3); HIT[8] = 0; slim = false;
    cuts.forEach((q, m) => {
      const a = this.at[m], C = q.cols, kap = (0.15 + this.sail * loft) * q.drag * sp, G = Math.max(3.4, 9.8 - kap * au), mid = q.rows >> 1, web = !q.own && q.face(0) > 0, aside = web ? dodge : 0, amp = q.wave * (0.08 + 0.92 * sstep(1, 11, sp)) * free;
      for (let c = 0; c < C; c++) {
        const o = (a + mid * C + c) * 3; let ox = RN[o], oy = RN[o + 1], oz = RN[o + 2]; { const x = e[0] * ox + e[4] * oy + e[8] * oz, y = e[1] * ox + e[5] * oy + e[9] * oz, z = e[2] * ox + e[6] * oy + e[10] * oz, d = x * dx + y * dy + z * dz; ox = x - d * dx; oy = y - d * dy; oz = z - d * dz; const l = 1 / (Math.sqrt(ox * ox + oy * oy + oz * oz) || 1); ox *= l; oy *= l; oz *= l; }
        const fl = q.flare * ((1.6 + this.fan * loft) * blow + 0.09 * sp * Math.max(0, au)), gs = 2.5 * lean; let fx = dx * G + hx * kap + ox * fl - up.x * gs, fy = dy * G + hy * kap + oy * fl - up.y * gs, fz = dz * G + hz * kap + oz * fl - up.z * gs;
        // góc bốc lên tiến dần tới `high` chứ không dừng đột ngột
        let cx = 0, cy = 0, cz = 0; { const d = fx * dx + fy * dy + fz * dz, px = fx - d * dx, py = fy - d * dy, pz = fz - d * dz, p = Math.sqrt(px * px + py * py + pz * pz) || 1e-6, t = q.high * Math.tanh(Math.atan2(p, d) / q.high), s = Math.sin(t) / p, k = Math.cos(t), b = this.curl * loft * blow * q.drag; fx = dx * k + px * s; fy = dy * k + py * s; fz = dz * k + pz * s; cx = (px / p * k - dx * s * p) * b; cy = (py / p * k - dy * s * p) * b; cz = (pz / p * k - dz * s * p) * b; } // c: trên không, càng về gấu tà càng cong vút lên
        // hướng ra ngoài mặt tà khi đã bốc lên
        const nd = ox * fx + oy * fy + oz * fz; let nx = ox - nd * fx, ny = oy - nd * fy, nz = oz - nd * fz; { const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l; }
        let x = 0, y = 0, z = 0; const h = (a + c) * 3, tx = b1[0] * R[h] + b1[4] * R[h + 1] + b1[8] * R[h + 2] + b1[12], ty = b1[1] * R[h] + b1[5] * R[h + 1] + b1[9] * R[h + 2] + b1[13], tz = b1[2] * R[h] + b1[6] * R[h + 1] + b1[10] * R[h + 2] + b1[14], pad = q.pad(c) + 0.004;
        for (let r = 1; r < q.rows; r++) {
          const i = (a + r * C + c) * 3, j = i - C * 3, k = r / (q.rows - 1), rx = R[i] - R[j], ry = R[i + 1] - R[j + 1], rz = R[i + 2] - R[j + 2], l0 = Math.sqrt(rx * rx + ry * ry + rz * rz), l = l0 * this.gather * (this.spare?.[m] ?? 1), s = sstep(0, 0.5, k) * free, v0 = k * 1.7 - 0.8;
          let ux = (e[0] * rx + e[4] * ry + e[8] * rz) / l0, uy = (e[1] * rx + e[5] * ry + e[9] * rz) / l0, uz = (e[2] * rx + e[6] * ry + e[10] * rz) / l0; ux += (fx + cx * v0 - ux) * s; uy += (fy + cy * v0 - uy) * s; uz += (fz + cz * v0 - uz) * s; const g = l / (Math.sqrt(ux * ux + uy * uy + uz * uz) || 1); ux *= g; uy *= g; uz *= g;
          if (web && !q.stiff) for (let n = 0; n < 3; n++) { // gặp đùi co lên: trườn theo mặt đùi về phía gối, qua khỏi gối mới rủ tiếp, chứ không dồn đống trên đùi
            let deep = 0, hy = 0, hz = 0; HIT[PAD] = pad; HIT[DOT] = tx + x + ux; HIT[DOT + 1] = ty + y + uy; HIT[DOT + 2] = tz + z + uz; for (let j = 0; j < 2; j++) if (touch(this.fore[j], HIT, DOT, 1, j ? 1 : -1, true)) { const d = (HIT[4] > 0 ? Math.sqrt(Math.max(0, HIT[5] * HIT[5] - HIT[4] * HIT[4])) : HIT[5]) - HIT[3]; if (d > deep) { deep = d; hy = HIT[6]; hz = HIT[7]; } }
            if (deep < 1e-4) break; const h = clamp(uy * hy + uz * hz + deep, -l, l), t = Math.sqrt(Math.max(0, l * l - h * h - ux * ux)); uy = hy * h - hz * t; uz = hz * h + hy * t;
          }
          x += ux; y += uy; z += uz;
          const v = amp * k * (0.35 + 0.65 * k) * (Math.sin(TAU * (k * 0.8 - this.swing) + q.phase + c * 0.22) + 0.18 * Math.sin(TAU * (k * 1.3 - this.swing * 1.6) + q.phase * 2 - c * 0.3)), b = aside * Math.min(1, k * 2.2);
          T[i] = x + nx * v + b; T[i + 1] = y + ny * v; T[i + 2] = z + nz * v;
        }
      }
    });
    if (this.lay > 0) this.spread(now, w, e);
  }

  /** Người đang quỳ, ngồi bệt tới mức nào (0 tới 1): các mảnh áo (`sheets` mảnh đầu) vắt qua đùi, gối, mông, bàn chân rồi toả ra trên đất, chứ không rủ thẳng xuống rồi dồn cục dưới người. */
  lay = 0; sheets = 4; private caps = new Float64Array(63); private lens = [1, 1, 1, 1];
  private spread(now: Stance, w: Weather, e: ArrayLike<number>) {
    const { cuts, R, RN, T, caps: L, GH } = this, k = this.lay, J = now.joint, b = now.belt.elements, D0 = 0.016, soil = w.floor - now.o.y + 0.012; let n = 0;
    // mọi thứ tính trong hệ đứng thẳng: x, z nằm ngang, h là chiều cao so với hông
    const X = (x: number, y: number, z: number) => x * e[0] + y * e[1] + z * e[2], H = (x: number, y: number, z: number) => x * e[4] + y * e[5] + z * e[6], Z = (x: number, y: number, z: number) => x * e[8] + y * e[9] + z * e[10];
    const cap = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number) => { L[n++] = X(ax, ay, az); L[n++] = H(ax, ay, az); L[n++] = Z(ax, ay, az); L[n++] = X(bx, by, bz); L[n++] = H(bx, by, bz); L[n++] = Z(bx, by, bz); L[n++] = r; };
    const q = (j: number, p: number, r: number) => { const a = (j * 5 + p) * 3, c = a + 3; cap(J[a], J[a + 1], J[a + 2], J[c], J[c + 1], J[c + 2], r); }, m = (p: number, r: number) => { const a = p * 3, c = a + 3, o = 15; cap((J[a] + J[a + o]) / 2, (J[a + 1] + J[a + o + 1]) / 2, (J[a + 2] + J[a + o + 2]) / 2, (J[c] + J[c + o]) / 2, (J[c + 1] + J[c + o + 1]) / 2, (J[c + 2] + J[c + o + 2]) / 2, r); };
    for (let j = 0; j < 2; j++) { q(j, 0, 0.092); q(j, 1, 0.080); q(j, 2, 0.052); } m(0, 0.084); m(1, 0.072); m(2, 0.046);
    const high = (x: number, z: number, pad: number) => { let h = soil; { const u = x / (GH[0] + pad), v = (z - GH[4]) / (GH[2] + pad), d = 1 - u * u - v * v; if (d > 0) h = Math.max(h, GH[3] + (GH[1] + pad) * Math.sqrt(d)); } for (let i = 0; i < n; i += 7) { const ax = L[i + 3] - L[i], az = L[i + 5] - L[i + 2], u = clamp(((x - L[i]) * ax + (z - L[i + 2]) * az) / (ax * ax + az * az || 1e-6), 0, 1), dx = x - L[i] - ax * u, dz = z - L[i + 2] - az * u, r = L[i + 6] + pad, d = r * r - dx * dx - dz * dz; if (d > 0) h = Math.max(h, L[i + 1] + (L[i + 4] - L[i + 1]) * u + Math.sqrt(d)); } return h; };
    this.spare = this.lens;
    for (let p = 0; p < this.sheets; p++) {
      const c_ = cuts[p], C = c_.cols, a = this.at[p], tag = c_.tag ?? 0; let size = 0;
      for (const c of [tag + ((C - tag) >> 1), ...Array.from({ length: C }, (_, i) => i)].slice()) {
        const probe = !size, h = (a + c) * 3, o = (a + (c_.rows >> 1) * C + Math.max(c, tag)) * 3, tx = b[0] * R[h] + b[4] * R[h + 1] + b[8] * R[h + 2] + b[12], ty = b[1] * R[h] + b[5] * R[h + 1] + b[9] * R[h + 2] + b[13], tz = b[2] * R[h] + b[6] * R[h + 1] + b[10] * R[h + 2] + b[14], pad = 0.014 + (c < tag ? 0 : c_.own ? 0.014 : 0.024);
        let dx = RN[o], dz = RN[o + 2]; { const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; } const x0 = X(tx, ty, tz), y0 = H(tx, ty, tz), z0 = Z(tx, ty, tz); let x = x0, y = y0, z = z0, s = 0, r = 1, full = 0, want = 0;
        const step = (i: number) => { const u = (a + i * C + c) * 3, v = u - C * 3; return Math.hypot(R[u] - R[v], R[u + 1] - R[v + 1], R[u + 2] - R[v + 2]); }; for (let i = 1; i < c_.rows; i++) full += step(i); const g = probe ? 1 : size; if (!probe) want = step(1) * g;
        const put = (r: number, x: number, y: number, z: number) => { const i = (a + r * C + c) * 3, u = x - x0, v = y - y0, t = z - z0; T[i] += (u * e[0] + v * e[4] + t * e[8] - T[i]) * k; T[i + 1] += (u * e[1] + v * e[5] + t * e[9] - T[i + 1]) * k; T[i + 2] += (u * e[2] + v * e[6] + t * e[10] - T[i + 2]) * k; };
        for (let i = 0; i < 90; i++) { // trườn ra xa người: gặp đùi, gối thì vắt lên, hết thì đổ xuống, chạm đất thì nằm dài ra
          const nx = x + dx * D0, nz = z + dz * D0, ny = Math.max(high(nx, nz, pad), y - D0 * 3.4), l = Math.hypot(D0, ny - y); if (probe && y <= soil + 0.01 && ny <= soil + 0.01) break;
          if (!probe) while (r < c_.rows && s + l >= want) { const f = (want - s) / l; put(r, x + dx * D0 * f, y + (ny - y) * f + (c_.own ? 0 : 0.004), z + dz * D0 * f); if (++r < c_.rows) want += step(r) * g; } if (!probe && r >= c_.rows) break; x = nx; y = ny; z = nz; s += l;
        }
        if (probe) { size = mix(1, clamp((s + 0.13) / full, 0.55, 1), k); this.lens[p] = size / this.gather; }
      }
    }
  }

  private ex = new THREE.Vector3(); private ez = new THREE.Vector3(); private qa = new THREE.Quaternion(); private qb = new THREE.Quaternion(); private qd = new THREE.Quaternion(); private m = new THREE.Matrix4(); private va = new THREE.Vector3(); private vb = new THREE.Vector3(); private vc = new THREE.Vector3(); private vd = new THREE.Vector3();
  private sub(h: number, now: Stance, t: number, w: Weather, keep: number, dtf = 0) {
    const { P, V, Q, R, N, n, was, cuts, va, vb, vc, vd } = this, qb = this.qb.copy(was.q).slerp(now.q, t); let ox = 0, oy = 0, oz = 0, om = 0;
    // hông xoay, nhún thì vải đuổi theo: sát đai đi liền với người, càng về gấu càng trễ; xoay càng gắt (lộn vòng) càng quay theo người nhiều hơn để tà không quấn, bù lại lực ly tâm làm tà xoè ra
    if (dtf) {
      const qa = this.qa.copy(was.q).slerp(now.q, t - dtf), d = this.qd.copy(qb).invert().multiply(qa), sn = Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z), rate = 2 * Math.asin(Math.min(1, sn)) / h, turn = mix(0.75, 0.07, sstep(3, 13, rate));
      if (sn > 1e-7) { ox = d.x / sn; oy = d.y / sn; oz = d.z / sn; om = Math.min(rate, 13); om *= om * 0.42; }
      va.copy(was.o).lerp(now.o, t - dtf).sub(vb.copy(was.o).lerp(now.o, t)).applyQuaternion(qa.copy(qb).invert()); const e = this.m.makeRotationFromQuaternion(d).elements;
      cuts.forEach((q, m) => {
        for (let r = 1; r < q.rows; r++) {
          const k = r / (q.rows - 1), f = turn * Math.min(1, k * 1.5), g = 0.6 * k; let i = (this.at[m] + r * q.cols) * 3;
          for (let c = 0; c < q.cols; c++, i += 3) { let x = P[i], y = P[i + 1], z = P[i + 2]; P[i] += (e[0] * x + e[4] * y + e[8] * z - x) * f + va.x * g; P[i + 1] += (e[1] * x + e[5] * y + e[9] * z - y) * f + va.y * g; P[i + 2] += (e[2] * x + e[6] * y + e[10] * z - z) * f + va.z * g; x = V[i]; y = V[i + 1]; z = V[i + 2]; V[i] += (e[0] * x + e[4] * y + e[8] * z - x) * f; V[i + 1] += (e[1] * x + e[5] * y + e[9] * z - y) * f; V[i + 2] += (e[2] * x + e[6] * y + e[10] * z - z) * f; }
        }
      });
    }
    for (let j = 0; j < 2; j++) { this.fore[j].set(was.joint, now.joint, t, j * 5, 3); this.rear[j].set(was.joint, now.joint, t, j * 5, 4); }
    const { T, S } = this, calm = w.calm, inv = this.qa.copy(qb).invert(), up = vc.set(0, 1, 0).applyQuaternion(inv), lay = sstep(0.2, 0.65, up.z), J = vd.copy(w.push).applyQuaternion(inv), wy = mix(was.o.y, now.o.y, t), sp = w.air.length(), blow = sstep(1.5, 7, sp), dn = 1 - 1 / (1 + h * 5 * (1 - calm)); HIT[8] = mix(w.floor < -1 ? 0.15 : 0.5, 1, calm);
    this.ope += (Math.max(sstep(2, 8, sp), sstep(12, 50, om)) * (1 - calm) - this.ope) * (1 - Math.exp(-7 * h)); this.swing += h * (1.0 + 0.09 * sp); if (this.swing > 1e4) this.swing -= 1e4;
    // --- lực: lò xo kéo về dáng của `aim`, gấu mềm hơn đai nên luôn theo sau một nhịp; ngả người ra sau (chạy lên vách) thì gió và sức nặng cùng ép tà trước xuống chân ---
    for (let m = 0; m < cuts.length; m++) {
      const q = cuts[m], a = this.at[m], C = q.cols, b0 = was.belt.elements, b1 = now.belt.elements;
      for (let c = 0; c < C; c++) { const i = (a + c) * 3, x = R[i], y = R[i + 1], z = R[i + 2]; for (let k = 0; k < 3; k++) { const p0 = b0[k] * x + b0[k + 4] * y + b0[k + 8] * z + b0[k + 12], p1 = b1[k] * x + b1[k + 4] * y + b1[k + 8] * z + b1[k + 12]; P[i + k] = Q[i + k] = p0 + (p1 - p0) * t; } } // hàng đầu nằm trong đai
      for (let r = 1; r < q.rows; r++) {
        const k = r / (q.rows - 1), web = !q.own && q.face(0) > 0, wf = mix(mix(14, mix(9, web ? 10 : 6.5, blow), k), this.press, web && !q.stiff ? lay : 0), sit = m < this.sheets ? this.lay : 0, ks = mix(mix(wf * wf, 170, calm), 700, sit), den = 1 / (1 + h * mix(mix(mix(1.6, 1.15, blow) * wf, 16, calm), 46, sit)), jk = k * k * (q.own ? 0.8 : q.face(0) > 0 ? 0.4 : 0.7), jx = J.x * jk, jy = J.y * jk, jz = J.z * jk, own = mix(this.follow, this.sag, calm);
        for (let c = 0; c < C; c++) {
          const i = (a + r * C + c) * 3, j = (a + c) * 3, u = i - C * 3, x = P[i], y = P[i + 1], z = P[i + 2], nx = N[i], ny = N[i + 1], nz = N[i + 2], od = ox * x + oy * y + oz * z, wu = r > 1 ? own : 0;
          // một phần theo hàng ngay trên: chỗ nào bị gối đội lên thì phần dưới rủ tiếp từ đó, không bị kéo gập về dưới đai
          const gx = S[i] + (T[i] - S[i]) * t, gy = S[i + 1] + (T[i + 1] - S[i + 1]) * t, gz = S[i + 2] + (T[i + 2] - S[i + 2]) * t, ex = P[j] + gx + (P[u] - P[j] - S[u] - (T[u] - S[u]) * t) * wu, ey = P[j + 1] + gy + (P[u + 1] - P[j + 1] - S[u + 1] - (T[u + 1] - S[u + 1]) * t) * wu, ez = P[j + 2] + gz + (P[u + 2] - P[j + 2] - S[u + 2] - (T[u + 2] - S[u + 2]) * t) * wu;
          let vx = V[i] + h * (jx + om * (x - ox * od) + ks * (ex - x)), vy = V[i + 1] + h * (jy + om * (y - oy * od) + ks * (ey - y)), vz = V[i + 2] + h * (jz + om * (z - oz * od) + ks * (ez - z));
          const f = (vx * nx + vy * ny + vz * nz) * dn; vx = (vx - nx * f) * den; vy = (vy - ny * f) * den; vz = (vz - nz * f) * den; // vải mỏng bạt gió: đi ngang mặt vải bị cản nhiều hơn đi dọc
          Q[i] = x; Q[i + 1] = y; Q[i + 2] = z; P[i] = x + vx * h; P[i + 1] = y + vy * h; P[i + 2] = z + vz * h;
        }
      }
    }
    // đứng yên thì vải được giãn ngang chút ít để vắt qua gối mà không kéo lệch mép áo
    this.mul[0] = this.mul[4] = 1; this.mul[1] = mix(1, 0.10, w.calm); this.mul[5] = mix(1, 0.25, w.calm); this.mul[2] = this.mul[6] = 1; this.mul[3] = this.mul[7] = mix(1, 0.3, w.calm);
    this.stiff = mix(1, this.firm, w.calm); this.solve(); this.solve(); // đứng yên: vải uốn thoải qua hông, đường viền ngoài không gãy góc
    const wide = this.wide = w.calm < 0.02 ? 0 : w.calm; for (let m = 0; m < cuts.length; m++) if (cuts[m].tag) this.trail(m, wide, w.calm);
    // --- va chạm ---
    const soil = w.pad, floor = (soil ? soil.top + 0.02 : w.floor) + 0.006 - wy, tie = now.belt.elements, wx = mix(was.o.x, now.o.x, t), wz = mix(was.o.z, now.o.z, t), ex = this.ex.set(1, 0, 0).applyQuaternion(inv), ez = this.ez.set(0, 0, 1).applyQuaternion(inv);
    for (let m = 0; m < cuts.length; m++) {
      const q = cuts[m], a = this.at[m];
      for (let c = 0; c < q.cols; c++) {
        const side = q.face(c), pad = q.pad(c), L = side > 0 ? this.fore : this.rear, hip = aside(q, c) ? 3 : 0; slim = c < (q.tag ?? 0); HIT[PAD] = pad; HIT[CALM] = q.stiff ? 1 : mix(this.kick[0], this.kick[1], blow);
        for (let r = 1; r < q.rows; r++) {
          const i = (a + r * q.cols + c) * 3, face = r > hip ? side : 0; if (!q.stiff) this.tuck(P, i, tie, Q); this.push(i, q.own, face, L); // chân nói sau cùng: đùi co cao hơn vành đai thì vải vắt lên theo đùi
          const x = P[i], y = P[i + 1], z = P[i + 2]; let g = x * up.x + y * up.y + z * up.z - floor; if (soil && g < 0) g += soil.top - soil.at(x * ex.x + y * ex.y + z * ex.z + wx, x * ez.x + y * ez.y + z * ez.z + wz); if (g < 0) { P[i] -= up.x * g; P[i + 1] -= up.y * g; P[i + 2] -= up.z * g; for (let k = 0; k < 3; k++) Q[i + k] += (P[i + k] - Q[i + k]) * 0.4; }
        }
      }
    }
    for (const l of this.laps) { this.lap(l.over, l.cols, l.under, l.from, l.to, l.gap, l.share, l.reach, l.hang ? tie : undefined, l.hang); if (l.rim.length) this.lap(l.under, l.rim, l.over, 0, cuts[l.over].cols - 1, -l.gap, 1 - l.share); }
    for (let m = 0; m < cuts.length; m++) if (cuts[m].sewn) this.sew(m);
    const on = Math.max(lay, sstep(0.4, 0.75, Math.abs(up.x))) * (1 - calm); if (on > 0) for (const l of this.laps) if (l.hang && !cuts[l.under].own) this.lie(l, on * 0.35);
    // không điểm nào cách đai xa hơn chiều dài vải
    for (let m = 0; m < cuts.length; m++) { const { cols, rows } = cuts[m], a = this.at[m]; for (let r = 2; r < rows; r++) for (let c = 0; c < cols; c++) { const i = (a + r * cols + c) * 3, j = (a + c) * 3, x = P[i] - P[j], y = P[i + 1] - P[j + 1], z = P[i + 2] - P[j + 2], l = Math.sqrt(x * x + y * y + z * z), f = this.far[a + r * cols + c] * 1.004 * this.gather * (this.spare?.[m] ?? 1); if (l > f) { const s = f / l; P[i] = P[j] + x * s; P[i + 1] = P[j + 1] + y * s; P[i + 2] = P[j + 2] + z * s; } } }
    const ih = keep / h, top = 8; for (let i = 0; i < n * 3; i += 3) { let x = (P[i] - Q[i]) * ih, y = (P[i + 1] - Q[i + 1]) * ih, z = (P[i + 2] - Q[i + 2]) * ih; const l = x * x + y * y + z * z; if (l > top * top) { const s = top / Math.sqrt(l); x *= s; y *= s; z *= s; } V[i] = x; V[i + 1] = y; V[i + 2] = z; }
  }

  /** Đoạn nối và chống gập: đi từ đai xuống gấu. */
  private solve() {
    const { P, ca, cb, cl, ke, kc, wa, wb, ta, tk, kind, mul, wid, ope, stiff, gather, spare: longer, pan } = this;
    for (let k = 0; k < ca.length; k++) {
      const i = ca[k] * 3, j = cb[k] * 3, x = P[j] - P[i], y = P[j + 1] - P[i + 1], z = P[j + 2] - P[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6, L = kind[k] ? cl[k] : cl[k] * gather * (longer ? longer[pan[i / 3]] ?? 1 : 1), o = L * wid[k] * ope, s = l - L, d = s > o ? s - o : s < o * 0.45 ? s - o * 0.45 : 0; if (d === 0) continue; // xếp ly: khi bay bề ngang tự do trong khoảng từ mở một nửa tới mở hết
      const e = d * (d > 0 ? ke[k] * mul[kind[k]] : kc[k] * mul[kind[k] + 4]) / l, a = e * wa[k], b = e * wb[k];
      P[i] += x * a; P[i + 1] += y * a; P[i + 2] += z * a; P[j] -= x * b; P[j + 1] -= y * b; P[j + 2] -= z * b;
    }
    for (let k = 0, t = 0; k < tk.length; k++, t += 3) {
      const i = ta[t] * 3, j = ta[t + 1] * 3, l = ta[t + 2] * 3, s = Math.min(0.8, tk[k] * stiff), x = ((P[i] + P[l]) * 0.5 - P[j]) * s, y = ((P[i + 1] + P[l + 1]) * 0.5 - P[j + 1]) * s, z = ((P[i + 2] + P[l + 2]) * 0.5 - P[j + 2]) * s;
      P[j] += x * 0.5; P[j + 1] += y * 0.5; P[j + 2] += z * 0.5; P[l] -= x * 0.5; P[l + 1] -= y * 0.5; P[l + 2] -= z * 0.5;
    }
  }

  /** Dải lót: đứng yên thì căng từ mép tà bên vào sau lưng tà trước; cử động thì gấp hẳn vào sau mép tà bên, không vẽ ra nữa. */
  private trail(m: number, wide: number, calm: number) {
    const { P, Q, N, R, cuts } = this, tack = this.tack * calm * calm, { cols: C, rows, tag: T = 0, veil = 0, hug = 0, own } = cuts[m], a = this.at[m], K = cuts[veil].cols, v = this.at[veil], s = own > 0 ? K - 1 : 0, rate = mix(0.16, 1, calm);
    if (tack > 0) for (let r = 1, B = cuts[hug].cols, b = this.at[hug] + (own > 0 ? 0 : B - 1); r < rows; r++) { // đứng yên: mép sau của tà bên và mép vạt sau không rời nhau
      const i = (a + r * C + C - 1) * 3, j = (b + r * B) * 3, x = P[j] + R[i] - R[j] - P[i], y = P[j + 1] + R[i + 1] - R[j + 1] - P[i + 1], z = P[j + 2] + R[i + 2] - R[j + 2] - P[i + 2], l = Math.sqrt(x * x + y * y + z * z); if (l < 0.006) continue;
      const f = (1 - 0.006 / l) * tack * 0.6, h = -(1 - 0.006 / l) * tack * 0.4; P[i] += x * f; P[i + 1] += y * f; P[i + 2] += z * f; Q[i] += x * f; Q[i + 1] += y * f; Q[i + 2] += z * f; P[j] += x * h; P[j + 1] += y * h; P[j + 2] += z * h; Q[j] += x * h; Q[j + 1] += y * h; Q[j + 2] += z * h;
    }
    for (let r = 1; r < rows; r++) {
      const e = (a + r * C + T) * 3, g = e + 3, p = (v + r * K + s) * 3, q = p - own * 3;
      if (tack > 0) { // đứng yên: chân bước rộng cũng không kéo khe áo hở hơn bản vẽ
        const x = P[q] - P[p], y = P[q + 1] - P[p + 1], z = P[q + 2] - P[p + 2], l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1), d = (R[p] - R[e]) * own - ((P[e] - P[p]) * x + (P[e + 1] - P[p + 1]) * y + (P[e + 2] - P[p + 2]) * z) * l;
        if (d > 0) { const f = d * l * tack; P[e] += x * f; P[e + 1] += y * f; P[e + 2] += z * f; Q[e] += x * f; Q[e + 1] += y * f; Q[e + 2] += z * f; }
      }
      let x = P[e] - P[g], y = P[e + 1] - P[g + 1], z = P[e + 2] - P[g + 2]; const l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); x *= l; y *= l; z *= l;
      const wx = P[q] - P[p], wy = P[q + 1] - P[p + 1], wz = P[q + 2] - P[p + 2], ww = wx * wx + wy * wy + wz * wz + 1e-9;
      for (let c = 0; c < T; c++) {
        const i = (a + r * C + c) * 3, d = Math.hypot(R[i] - R[e], R[i + 1] - R[e + 1], R[i + 2] - R[e + 2]), k = (T - c) / T, hx = (P[p] + wx * 1.7 - P[e]) * k, hy = (P[p + 1] + wy * 1.7 - P[e + 1]) * k, hz = (P[p + 2] + wz * 1.7 - P[e + 2]) * k;
        const far = Math.min(1, (d * 1.6) / (Math.sqrt(hx * hx + hy * hy + hz * hz) || 1)) * calm * wide, near = d * (1 - calm) * wide; // không kéo giãn quá khổ vải
        let X = P[e] + x * near + hx * far, Y = P[e + 1] + y * near + hy * far, Z = P[e + 2] + z * near + hz * far;
        // phần nằm dưới tà trước phải lùi sau đúng mặt cong của tà ít nhất 14 mm
        const t = ((X - P[p]) * wx + (Y - P[p + 1]) * wy + (Z - P[p + 2]) * wz) / ww, o = sstep(-0.35, 0, t);
        if (o > 0) {
          const h = t < 1 ? 0 : 1, f = clamp(t - h, 0, 1), u = 1 - f, j = p - own * 3 * h, n = j - own * 3, nx = N[j] * u + N[n] * f, ny = N[j + 1] * u + N[n + 1] * f, nz = N[j + 2] * u + N[n + 2] * f, v2 = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
          const over = ((X - P[j] * u - P[n] * f) * nx + (Y - P[j + 1] * u - P[n + 1] * f) * ny + (Z - P[j + 2] * u - P[n + 2] * f) * nz) * v2 + 0.014; if (over > 0) { const w = over * v2 * o * mix(1 - sstep(0.04, 0.08, over), 1, calm); X -= nx * w; Y -= ny * w; Z -= nz * w; }
        }
        P[i] += (X - P[i]) * rate; P[i + 1] += (Y - P[i + 1]) * rate; P[i + 2] += (Z - P[i + 2]) * rate;
      }
    }
  }

  /** Khâu hai mép của tà bên vào tà trước và vạt sau: hai mép nhường nhau nửa này nửa kia, chỉ dời vải chứ không thêm tốc độ. */
  private sew(m: number) {
    const { P, Q, R, cuts } = this, { cols: C, rows, tag: T = 0, veil = 0, hug = 0, own, sewn = 0 } = cuts[m], a = this.at[m], f = sewn * 0.5;
    for (let e = 0; e < 2; e++) {
      const n = e ? hug : veil, K = cuts[n].cols, b = this.at[n] + ((own > 0) !== !!e ? K - 1 : 0), c = a + (e ? C - 1 : T);
      for (let r = 1; r < rows; r++) { const i = (c + r * C) * 3, j = (b + r * K) * 3; for (let k = 0; k < 3; k++) { const d = (P[j + k] + R[i + k] - R[j + k] - P[i + k]) * f; P[i + k] += d; Q[i + k] += d; P[j + k] -= d; Q[j + k] -= d; } }
    }
  }

  /** Đẩy một điểm điều khiển ra khỏi hông và chân. */
  private push(i: number, own: number, face: number, L: Limb[]) {
    const { P } = this, pad = HIT[PAD];
    { const { GH } = this, ax = GH[0] + pad, ay = GH[1] + pad, az = GH[2] + pad, x = P[i] / ax, y = (P[i + 1] - GH[3]) / ay, z = (P[i + 2] - GH[4]) / az, q = x * x + y * y + z * z; if (q < 1 && q > 1e-6) { const s = 1 / Math.sqrt(q) - 1; P[i] += P[i] * s; P[i + 1] += (P[i + 1] - GH[3]) * s; P[i + 2] += (P[i + 2] - GH[4]) * s; } }
    if (own) { let k = touch(L[own > 0 ? 1 : 0], P, i, face, own, true); if (k) this.back(i, k); k = touch(L[own > 0 ? 0 : 1], P, i, face, own, false); if (k) this.back(i, k); return; } // chân kia trước, chân cùng bên sau
    const k0 = touch(L[0], P, i, face, -1, true), s0 = HIT[3], r0 = HIT[5], y0 = HIT[6], z0 = HIT[7], x0 = HIT[0], a0 = HIT[1], b0 = HIT[2], k1 = touch(L[1], P, i, face, 1, true);
    if (k0 === 2 && k1 === 2) { // lọt ra sau cả hai chân: đưa thẳng về trước chân gần hơn
      if (s0 > HIT[3]) { HIT[0] = 0; HIT[1] = y0 * (r0 - s0); HIT[2] = z0 * (r0 - s0); } else { HIT[0] = 0; HIT[1] = HIT[6] * (HIT[5] - HIT[3]); HIT[2] = HIT[7] * (HIT[5] - HIT[3]); } this.back(i, 2); return;
    }
    if (k1) this.back(i, k1); if (k0) { HIT[0] = x0; HIT[1] = a0; HIT[2] = b0; this.back(i, k0); }
  }
  /** Chân đẩy vải đi nhưng chỉ truyền một phần tốc độ, nên đá gối không hất tung tà lên. */
  private back(i: number, k: number) {
    const { P, Q } = this, x = HIT[0], y = HIT[1], z = HIT[2]; let e = 1, g = HIT[CALM]; if (k === 2) { e = Math.min(1, 0.018 / Math.sqrt(x * x + y * y + z * z)); g = 1; }
    P[i] += x * e; P[i + 1] += y * e; P[i + 2] += z * e; e *= g; Q[i] += x * e; Q[i + 1] += y * e; Q[i + 2] += z * e;
  }

  /** Đai thắt ngoài áo: vải ra khỏi đai phải luồn xuống dưới vành đai, đi xa thân rồi mới được bốc lên cao hơn, nên không bao giờ phủ lên mặt đai. */
  private tuck(A: Float64Array, i: number, e: ArrayLike<number>, B?: Float64Array) {
    const { GB } = this, x = A[i] - e[12], y = A[i + 1] - e[13], z = A[i + 2] - e[14], b = x * e[4] + y * e[5] + z * e[6] - GB[3]; if (b <= 0) return;
    const p = (x * e[0] + y * e[1] + z * e[2]) / GB[0], q = (x * e[8] + y * e[9] + z * e[10] - GB[2]) / GB[1], d = b - Math.max(0, (Math.sqrt(p * p + q * q) - 1) * 0.125 - 0.05) * 0.7; if (d <= 0) return;
    for (let k = 0; k < 3; k++) { A[i + k] -= e[4 + k] * d; if (B) B[i + k] -= e[4 + k] * d * 0.7; }
  }

  /** Giữ thứ tự hai mảnh ở chỗ chồng mép: các điểm thuộc cột `cols` của mảnh `over` nằm ngoài mặt mảnh `under` một khoảng `gap` (âm: nằm phía trong). */
  private lap(over: number, cols: number[], under: number, from: number, to: number, gap: number, share: number, reach = 0.3, tie?: ArrayLike<number>, pace = 1) {
    const { P, Q, N, cuts } = this, A = cuts[over], B = cuts[under], a = this.at[over], b = this.at[under], end = B.cols - 1, lead = from === 0 || from === B.tag;
    for (let r = 1; r < A.rows; r++) for (const c of cols) {
      const i = (a + r * A.cols + c) * 3, px = P[i], py = P[i + 1], pz = P[i + 2]; let best = 0.0144, bj = -1, bt = 0, bs = 0;
      for (let m = Math.round(r * pace), q = Math.max(1, m - 1), hi = Math.min(B.rows - 1, m + 1); q <= hi; q++) for (let s = from; s < to; s++) {
        const j = (b + q * B.cols + s) * 3, ex = P[j + 3] - P[j], ey = P[j + 4] - P[j + 1], ez = P[j + 5] - P[j + 2], wx = px - P[j], wy = py - P[j + 1], wz = pz - P[j + 2], u = (wx * ex + wy * ey + wz * ez) / (ex * ex + ey * ey + ez * ez + 1e-9), t = u < 0 ? 0 : u > 1 ? 1 : u, x = wx - ex * t, y = wy - ey * t, z = wz - ez * t, d = x * x + y * y + z * z;
        if (d < best) { best = d; bj = j; bt = u; bs = s; }
      }
      if (bj < 0) continue;
      const past = lead && bs === from && bt < 0 ? -bt : bs === end - 1 && bt > 1 ? bt - 1 : 0, hold = 1 - sstep(tie ? reach * 0.6 : 0, reach, past); if (hold <= 0) continue; // ra khỏi mép thì nhả dần; nhả đột ngột thì hai lớp giật nhau
      const t = bt < 0 ? 0 : bt > 1 ? 1 : bt, u = 1 - t, j = bj; let nx = N[j] * u + N[j + 3] * t, ny = N[j + 1] * u + N[j + 4] * t, nz = N[j + 2] * u + N[j + 5] * t;
      if (tie) { nx = nx * 0.6 + tie[8]; ny = ny * 0.6 + tie[9]; nz = nz * 0.6 + tie[10]; const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l; } // mép tà cong ra sau: xét theo phía trước của đai
      const h = (px - P[j] * u - P[j + 3] * t) * nx + (py - P[j + 1] * u - P[j + 4] * t) * ny + (pz - P[j + 2] * u - P[j + 5] * t) * nz; if (gap > 0 ? h >= gap : h <= gap) continue;
      const s = Math.max(-0.006, Math.min(gap - h, 0.006)) * hold, f = s * (1 - share), g = -s * share, e = tie ? 1 : this.dull; // chỗ chồng lớp chỉ dời vải đi, hầu như không truyền tốc độ: nếu không, hai lớp cứ hất nhau ra xa
      for (let v = 0; v < 3; v++) { const k = v === 0 ? i : v === 1 ? j : j + 3, w = v === 0 ? f : v === 1 ? g * u : g * t, x = nx * w, y = ny * w, z = nz * w; P[k] += x; P[k + 1] += y; P[k + 2] += z; Q[k] += x * e; Q[k + 1] += y * e; Q[k + 2] += z * e; }
    }
  }

  /** Ngả hẳn người ra sau hoặc sang bên (chạy trên vách): dây đeo nằm áp lên mép tà trước và đi cùng với tà, không dựng lên. */
  private lie(l: Lap, w: number) {
    const { P, Q, N, cuts } = this, B = cuts[l.under], a = this.at[l.over], b = this.at[l.under], m = B.cols * 3;
    for (let r = 1; r < cuts[l.over].rows; r++) {
      const e = r * l.hang!, q = Math.floor(e), t = e - q, u = 1 - t, j = (b + q * B.cols + l.to) * 3, i = (a + r) * 3, g = w * Math.min(1, r / 3), up = l.gap + 0.004;
      for (let k = 0; k < 3; k++) { const d = ((P[j + k] + N[j + k] * up) * u + (P[j + m + k] + N[j + m + k] * up) * t - P[i + k]) * g; P[i + k] += d; Q[i + k] += d * 0.8; }
    }
  }

  /** Pháp tuyến ra ngoài của lưới điều khiển. */
  private normals() {
    const { P, N, cuts } = this;
    cuts.forEach((q, m) => {
      const a = this.at[m], out = q.own < 0 ? -1 : 1;
      for (let r = 0; r < q.rows; r++) for (let c = 0; c < q.cols; c++) {
        const l = (a + r * q.cols + Math.max(0, c - 1)) * 3, e = (a + r * q.cols + Math.min(q.cols - 1, c + 1)) * 3, u = (a + Math.max(0, r - 1) * q.cols + c) * 3, d = (a + Math.min(q.rows - 1, r + 1) * q.cols + c) * 3;
        const ax = P[d] - P[u], ay = P[d + 1] - P[u + 1], az = P[d + 2] - P[u + 2], bx = P[e] - P[l], by = P[e + 1] - P[l + 1], bz = P[e + 2] - P[l + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, s = out / (Math.sqrt(x * x + y * y + z * z) || 1), i = (a + r * q.cols + c) * 3;
        N[i] = x * s; N[i + 1] = y * s; N[i + 2] = z * s;
      }
    });
  }

  /** Đưa một điểm của mặt vẽ ra khỏi chân. Còn ở phía bên kia chân thì chỉ lách ngang cho khỏi lún. */
  private clear(M: Float64Array, o: number, own: number, face: number, L: Limb[]) {
    for (let g = 0; g < 2; g++) { const sd = g ? -1 : 1, k = touch(L[g], M, o, face, own || -sd, own !== sd); if (k === 1) { M[o] += HIT[0]; M[o + 1] += HIT[1]; M[o + 2] += HIT[2]; } else if (k && !HIT[1] && !HIT[2]) { const l = (Math.sqrt(Math.max(0, HIT[5] * HIT[5] - HIT[3] * HIT[3])) - HIT[4]) / (HIT[5] - HIT[4]); if (l > 0) M[o] += HIT[0] * l * (1 - sstep(0.03, 0.06, Math.abs(HIT[0] * l))); } }
  }

  /** Dựng mặt áo từ lưới điều khiển. */
  sync(time: number, sp: number) {
    const { P, pos, nor, cuts } = this, tie = this.was.belt.elements;
    for (const f of this.faces) {
      if (f.plain && !this.wide) { pos.fill(0, f.at * 3, (f.at + f.cols * f.rows * 2 + (2 * f.rows + f.cols - 2) * 3) * 3); continue; } // dải lót đang gấp kín
      const q = cuts[f.cut], a = this.at[f.cut], W = f.cols, H = f.rows, { iu, wu, ir, wr, B, M, N, fd } = f, own = q.own;
      for (let r = 0; r < q.rows; r++) for (let i = 0; i < W; i++) { let x = 0, y = 0, z = 0; for (let k = i * 4; k < i * 4 + 4; k++) { const j = (a + r * q.cols + iu[k]) * 3, w = wu[k]; x += P[j] * w; y += P[j + 1] * w; z += P[j + 2] * w; } const o = (r * W + i) * 3; B[o] = x; B[o + 1] = y; B[o + 2] = z; }
      // gạt chân ngay trên lưới thưa: đường cong tự uốn vòng qua gối, không lồi thành cục
      slim = !!f.plain; HIT[PAD] = f.clear + this.ease;
      for (let i = 0; i < W; i++) { const c = mix(f.from, f.to, f.us[i]), side = q.face(Math.round(c)), L = side > 0 ? this.fore : this.rear, hip = aside(q, c) ? 3 : 0; for (let r = 1; r < q.rows; r++) this.clear(B, (r * W + i) * 3, own, r > hip ? side : 0, L); }
      const fk = 1 + 1.1 * this.ope, rip = f.plain ? 0 : 0.0005 * Math.min(9, sp) * sstep(2.5, 7, sp);
      for (let j = 0, v = 0; j < H; j++) for (let i = 0; i < W; i++, v++) {
        const b = (ir[v] * W + i) * 3, s = W * 3, w = v * 4, w0 = wr[w], w1 = wr[w + 1], w2 = wr[w + 2], w3 = wr[w + 3], o = v * 3, k = f.ks[j], e = f.lift + fd[v] * fk + (rip ? rip * k * Math.sin(TAU * (k * 3.1 - time * 3.4) + f.us[i] * 5 + q.phase * 2) : 0);
        M[o] = B[b] * w0 + B[b + s] * w1 + B[b + 2 * s] * w2 + (w3 ? B[b + 3 * s] * w3 : 0) + N[o] * e; M[o + 1] = B[b + 1] * w0 + B[b + s + 1] * w1 + B[b + 2 * s + 1] * w2 + (w3 ? B[b + 3 * s + 1] * w3 : 0) + N[o + 1] * e; M[o + 2] = B[b + 2] * w0 + B[b + s + 2] * w1 + B[b + 2 * s + 2] * w2 + (w3 ? B[b + 3 * s + 2] * w3 : 0) + N[o + 2] * e;
      }
      if (f.plain && this.wide < 0.99) for (let j = 0; j < H; j++) { const e = (j * W + W - 1) * 3; for (let i = 0; i < W - 1; i++) { const o = (j * W + i) * 3, s = this.wide; M[o] = M[e] + (M[o] - M[e]) * s; M[o + 1] = M[e + 1] + (M[o + 1] - M[e + 1]) * s; M[o + 2] = M[e + 2] + (M[o + 2] - M[e + 2]) * s; } }
      // lần cuối: mặt áo không lún vào chân
      for (let i = 0; i < W; i++) {
        const c = mix(f.from, f.to, f.us[i]), side = q.face(Math.round(c)), L = side > 0 ? this.fore : this.rear, hip = aside(q, c) ? H * 0.26 : 0; HIT[PAD] = f.clear;
        for (let j = 1; j < H; j++) { const o = (j * W + i) * 3; if (j < H * 0.45) this.tuck(M, o, tie); this.clear(M, o, own, j > hip ? side : 0, L); }
      }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const l = (j * W + (i ? i - 1 : 0)) * 3, e = (j * W + (i < W - 1 ? i + 1 : i)) * 3, u = ((j ? j - 1 : 0) * W + i) * 3, d = ((j < H - 1 ? j + 1 : j) * W + i) * 3, o = (j * W + i) * 3;
        const ax = M[d] - M[u], ay = M[d + 1] - M[u + 1], az = M[d + 2] - M[u + 2], bx = M[e] - M[l], by = M[e + 1] - M[l + 1], bz = M[e + 2] - M[l + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, s = f.out / (Math.sqrt(x * x + y * y + z * z) || 1);
        N[o] = x * s; N[o + 1] = y * s; N[o + 2] = z * s;
      }
      const WH = W * H, t = f.thick * 0.5; let o = f.at * 3;
      for (let g = 1; g >= -1; g -= 2) for (let i = 0; i < WH * 3; i++, o++) { pos[o] = M[i] + N[i] * t * g; nor[o] = N[i] * g; }
      // viền bo
      const E = 2 * H + W - 2;
      for (let e = 0; e < E; e++) {
        const left = e < H, right = e >= H + W - 1, v = left ? e * W : right ? (H - 2 - (e - H - W + 1)) * W + W - 1 : (H - 1) * W + (e - H + 1), i = v % W, j = (v / W) | 0; let x = 0, y = 0, z = 0;
        if (i === 0) { const p = v * 3, s = p + 3; x += M[p] - M[s]; y += M[p + 1] - M[s + 1]; z += M[p + 2] - M[s + 2]; } if (i === W - 1) { const p = v * 3, s = p - 3; x += M[p] - M[s]; y += M[p + 1] - M[s + 1]; z += M[p + 2] - M[s + 2]; }
        if (j === H - 1) { let l = Math.sqrt(x * x + y * y + z * z); if (l > 0) { x /= l; y /= l; z /= l; } const p = v * 3, s = p - W * 3, X = M[p] - M[s], Y = M[p + 1] - M[s + 1], Z = M[p + 2] - M[s + 2]; l = Math.sqrt(X * X + Y * Y + Z * Z) || 1; x += X / l; y += Y / l; z += Z / l; }
        const p = v * 3, dn = x * N[p] + y * N[p + 1] + z * N[p + 2]; x -= dn * N[p]; y -= dn * N[p + 1]; z -= dn * N[p + 2]; const l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); x *= l; y *= l; z *= l;
        for (let g = 0; g < 3; g++) { const s = g === 0 ? 0.72 : g === 1 ? 0 : -0.72, c = g === 1 ? 1 : 0.694, w = (f.at + WH * 2 + g * E + e) * 3; for (let k = 0; k < 3; k++) { const b = k === 0 ? x : k === 1 ? y : z, nn = N[p + k] * s + b * c; nor[w + k] = nn; pos[w + k] = M[p + k] + nn * t; } }
      }
    }
    const g = this.mesh.geometry; g.getAttribute('position').needsUpdate = g.getAttribute('normal').needsUpdate = true;
  }
}
