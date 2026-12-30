import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';

/** Bước đi có trọng lượng: bàn chân đứng yên trên đất ở pha trụ, gối và hông được tính ngược từ vị trí bàn chân. */
const V = THREE.Vector3;
export const THIGH = 0.44, SHIN = 0.42, ANKLE = 0.082;
export type Layer = Record<string, number>;

const curve = (pts: [number, number][]) => (x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x < pts[i][0]) { const [a, p] = pts[i - 1], [b, q] = pts[i]; return mix(p, q, sstep(0, 1, (x - a) / (b - a)) * 0.5 + ((x - a) / (b - a)) * 0.5); }
  return pts[pts.length - 1][1];
};
/** Thời gian một chu kỳ hai bước (giây) theo tốc độ (m/s). Chạy càng nhanh thì sải càng dài chứ không guồng chân nhanh hơn. */
/** Cúi hái một gốc cây rồi đứng lên mất chừng này giây. */
export const PICK = 0.85;
export const cycleTime = curve([[0, 1.12], [1.5, 0.96], [4, 0.66], [8, 0.54], [17, 0.52]]);
const reach = curve([[0, 0.3], [1.5, 0.82], [8, 0.88], [17, 0.90]]);
const drop = curve([[0, -0.012], [1.5, -0.035], [8, -0.095], [17, -0.15]]);
const lift = curve([[0, 0.05], [1.5, 0.085], [8, 0.34], [17, 0.40]]);

const ARMS = ['aLx', 'aLy', 'aLz', 'eL', 'wL', 'wLz', 'aRx', 'aRy', 'aRz', 'eR', 'wR', 'wRz'];

/** turn: mũi chân xoè ra ngoài (radian). */
export interface Foot { x: number; y: number; z: number; pitch: number; plant: number; turn: number }

/** Một vòng xoay hay lộn: vào nhanh mà không giật, ra chậm. `left`: góc còn lại; `u`: đã đi được bao nhiêu phần (0 là không xoay). */
export class Whirl {
  left = 0; u = 0; private a = 0; private t = 1; private T = 1; private k = 0;
  /** Quay góc `a` trong `T` giây; `k` càng lớn thì vào càng gấp. */
  go(a: number, T: number, k = 0.45) { this.a = a + Math.atan2(Math.sin(this.left), Math.cos(this.left)); this.t = 0; this.T = T; this.k = k; this.left = this.a; }
  /** Bị ngắt giữa chừng: về thẳng theo đường ngắn nhất. */
  stop() { if (this.left) this.go(0, 0.24); }
  step(dt: number) { if (!this.left) { this.u = 0; return; } this.t += dt / this.T; const t = Math.min(1, this.t), o = 1 - t; this.u = t < 1 ? t : 0; this.left = t < 1 ? this.a * (1 - mix(t * t * (3 - 2 * t), 1 - o * o * o, this.k)) : 0; }
}

/** Sức nặng của thân: khối vật lý đổi vận tốc tức thì, còn hình vẽ đuổi theo có gia tốc. `e`: còn lệch bao xa, `v`: đang lệch nhanh cỡ nào. Lò xo tắt dần tới hạn, tính đúng cho mọi độ dài bước. */
export class Heft {
  e = 0; v = 0;
  reset() { this.e = this.v = 0; }
  step(k: number, dt: number) { const q = this.v + k * this.e, f = Math.exp(-k * dt); this.e = (this.e + q * dt) * f; this.v = (this.v - k * q * dt) * f; return this.e; }
}

/** Pha lúc cất bước từ thế đứng: chân phải đang trụ sẽ đạp, chân trái nhấc lên trước. */
const START = 0.60, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const foot = (s: number): Foot => ({ x: s * 0.1, y: ANKLE, z: s * 0.05, pitch: 0, plant: 1, turn: 0 });
/** Nhấc gót mà mũi giày vẫn chạm đất (hay ngửa bàn chân mà gót vẫn chạm, `p` âm): cổ chân lên cao bao nhiêu (`up`), dịch tới trước bao nhiêu (`fore`) khi bàn chân chúc xuống góc `p`. */
const BALL = 0.135, HEEL = 0.055, up = (p: number) => (p > 0 ? BALL : -HEEL) * Math.sin(p) - ANKLE * (1 - Math.cos(p)), fore = (p: number) => ANKLE * Math.sin(p) + (p > 0 ? BALL : -HEEL) * (1 - Math.cos(p));
/** Xoay một vòng tại chỗ: chân trụ quay trên mũi, chân kia quét sát đất, tới trước cả người ở `SWEEP` phần thời gian. */
const SWEEP = 0.74, whirlAt = (t: number, k = 0.45) => mix(t * t * (3 - 2 * t), 1 - (1 - t) ** 3, k);
/** Chỗ bàn chân đang đứng trên đất (toạ độ thế giới). `k`: bước dời chân đang dở đi được mấy phần, từ `s` tới `g`; `d`: đứng lệch chỗ đúng bao xa; `hold`: chân trụ lúc cất bước còn đạp tại chỗ (1) hay đã rời đất theo nhịp chạy (0). */
class Stay { x = 0; z = 0; a = 0; k = 0; d = 0; hold = 0; s = [0, 0, 0]; g = [0, 0, 0]; }

/** Chân trụ còn níu ở lại sau được bao xa khi người đã lao đi: gần hết tầm thì bị kéo theo dần, không giật. */
const tether = (d: number) => d < 0.48 ? d : 0.48 + 0.14 * Math.tanh((d - 0.48) / 0.14);

export class Gait {
  phase = START; L = foot(1); R = foot(-1); private m = 0; private v = 0; private h = 0; private k = 0; private brake = 0; private duty = 0.5; /** Biên độ vung tay, độ khép tay: có đà riêng, lên xuống sau chân một nhịp. */ private am = 0; private arm = 0; private bow = 0; private off: Layer = {}; private was: Layer = {}; private seam = false; private fresh = true; /** Đang đi về hướng nào: trên bản đồ (`wx`, `wz`) và so với hướng mặt (`dx`, `dz`); hông quay lệch hướng mặt bao nhiêu. */ private wx = 0; private wz = 1; private dx = 0; private dz = 1; /** Đang đi tới (1) hay lùi (-1) so với hướng hông: tay và hông đổi nhịp thong thả hơn chân. */ private fw = 1; private face = 0; /** Xoay vòng tại chỗ trên mũi chân `i`, mũi ấy đứng yên ở (x, z); `s`: chỗ chân kia lúc nhấc lên, trong hệ của người. */ private pin: { i: number; x: number; z: number; s: number[] } | null = null; private cyc = [foot(1), foot(-1)]; /** Hai bàn chân tính dọc hướng đi (`s`), ngang hông (`l`) và phần lăn trên mũi hay gót (`q`). Chạm đất (`on`) thì ức bàn chân nằm nguyên ở (`x`, `z`) trên bản đồ tới lúc nhấc lên; `ex`, `ez`: vì thế mà lệch khỏi quỹ đạo bao nhiêu. */ private step = [1, -1].map(s => ({ s: 0, l: s * 0.06, q: 0, on: false, x: 0, z: 0, ex: 0, ez: 0 })); private cs = 1; private sn = 0; private stay = [new Stay(), new Stay()]; private st = 0; private busy = 0; private quick = false;
  /** Ra chiêu lúc đang đứng: người lao tới một bước thì chân bước theo thế tấn, không guồng như chạy. */
  rooted = false;
  /** Đang đứng tấn mà trước mặt là tường, lan can: cổ chân trái, cổ chân phải ra trước được tới đâu là cùng. */
  room = [9, 9];
  /** Hai chân đang bị đẩy trượt theo người bao xa trong khung này (phản lực của chưởng mạnh). */
  slip = { x: 0, z: 0 };
  /** Xoay vòng tại chỗ thì cả người dời sang đứng trên chân trụ: dời bao xa, trong hệ của người. */
  over = { x: 0, z: 0 };
  /** Chuyển động cộng thêm lên tư thế nền, không qua lò xo nên không bị trễ nhịp so với chân. */
  add: Layer = {};
  /** Vừa chạm đất: hai chân đặt thẳng vào thế đáp, bỏ chỗ đứng cũ. */
  land(phase: number) { this.phase = phase; this.fresh = this.seam = true; }

  /** `at`, `yaw`: chỗ người đang đứng (trên vách thì không có: chân luôn chạy); `st`: thế tấn, dương là chân phải ra trước; `glide`: người còn lao tới bao xa nữa mới dừng; `brake`: đang hãm; `quick`: đang ra chiêu, hai chân vào tấn cùng lúc; `way`: đang đi về hướng nào so với hướng mặt (0 là tới, ±π là lùi); `face`: hông và hai mũi chân quay lệch hướng mặt bao nhiêu; `spin`: đang xoay vòng tại chỗ tới đâu (0 là không). */
  update(dt: number, h: number, sprint: number, time: number, at: THREE.Vector3 | null, yaw: number, glide: number, st: number, brake: number, quick: boolean, way = 0, face = 0, spin = 0) {
    if (quick && !this.quick) this.rooted = this.m < 0.3; if (!quick || h > 3.6) this.rooted = false; this.quick = quick;
    const go = at ? (this.rooted ? sstep(2.6, 3.6, h) : sstep(0.15, 1.2, h)) : 1, fresh = this.fresh; this.fresh = false;
    const m0 = this.m; this.m = fresh ? go : mix(this.m, go, damp(15, dt)); this.v = fresh ? h : mix(this.v, h, damp(20, dt)); if (!go && this.m < 0.004) this.m = 0;
    this.h = h; this.k = mix(this.k, sprint, damp(10, dt)); this.brake = brake; this.swing(damp(14, dt), this.m); const T = cycleTime(h), turned = fresh || !m0 ? 1 : damp(60 * sstep(0.4, 1.6, h), dt) /* đâm vào tường rồi dội lại một chút thì không phải là đổi hướng đi */; this.face = face; this.wx = mix(this.wx, Math.sin(way + yaw), turned); this.wz = mix(this.wz, Math.cos(way + yaw), turned); { const { wx, wz } = this, c = Math.cos(yaw), s = Math.sin(yaw); this.dx = at ? wx * c - wz * s : 0; this.dz = at ? wx * s + wz * c : 1; } this.fw = mix(this.fw, this.dx * Math.sin(face) + this.dz * Math.cos(face), fresh || !m0 ? 1 : damp(9, dt)); // hướng đi nhớ trên bản đồ, nên thân xoay nhanh mấy chân trụ vẫn nguyên một chỗ
    const lead = this.pin ? (this.pin.i ? -1 : 1) : (this.L.x - this.R.x - 0.2 * Math.cos(face)) * Math.sin(way) + (this.L.z - this.R.z) * Math.cos(way);
    if (!this.m || (!m0 && !fresh)) this.phase = lead > 0.15 ? START - 0.5 : START; if (this.m) this.phase = (this.phase + dt / T) % 1; // chân đang ở phía trước (theo hướng sắp đi) làm trụ, chân sau nhấc lên
    const d = this.cycle(fresh ? 1 : damp(55, dt), dt, at, yaw); this.stay.forEach((q, i) => { const ph = (this.phase + i * 0.5 + 0.018 / T) % 1; q.hold = !at || fresh ? 0 : m0 < 0.1 || this.rooted ? (ph < d ? 1 : 0) : ph < d - 0.02 && q.hold === 1 ? 1 : Math.max(0, q.hold - dt / 0.16); }); // cất bước thì chân trụ đạp nguyên một chỗ tới lúc rời đất, người quay hướng nào chân cũng chỉ xoay trên mũi
    this.stand(dt, at, yaw, st, quick, fresh, this.rooted ? clamp(glide, 0, 0.4) : 0, go > 0.2, spin); return this.sway(dt, time);
  }

  /** Vừa rời đất hay rời vách: chân đạp còn duỗi nốt, tay còn vung nốt theo đà rồi mới vào dáng bay, chứ không khựng lại giữa nhịp. */
  coast(dt: number, time: number) {
    if (this.m) {
      const was = this.cyc.map(g => [g.z, g.y, g.pitch, g.x]); this.phase = (this.phase + dt / cycleTime(this.h)) % 1; this.swing(damp(5, dt), 0); this.cycle(damp(55, dt), dt, null, 0);
      [this.L, this.R].forEach((o, i) => { const g = this.cyc[i], [z, y, p, x] = was[i], w = this.m * (1 - sstep(0, 1, this.stay[i].hold)); o.x += (g.x - x) * w; o.z += (g.z - z) * w; o.y += (g.y - y) * w; o.pitch += (g.pitch - p) * w; });
    }
    return this.sway(dt, time);
  }

  /** Đã bay hẳn: tay chân nghỉ, lần chạm đất sau vào nhịp từ đầu. */
  rest() { this.am = this.arm = this.bow = 0; for (const k of ARMS) this.add[k] = this.off[k] = this.was[k] = 0; return this.add; }

  /** Quỹ đạo hai bàn chân trong một chu kỳ, tính quanh hông; đuổi theo với hệ số `f`. Trả về phần chu kỳ mà một chân đứng trên đất. */
  private cycle(f: number, dt: number, at: THREE.Vector3 | null, yaw: number) {
    const h = this.h, run = sstep(2.2, 6.5, this.v), T = cycleTime(h), len = reach(h) * Math.max(0.15, Math.min(1, h / 1.2)), d = clamp(len / Math.max(0.2, h * T), 0.09, 0.62), high = lift(this.v), top = mix(0.42, 0.38, run);
    const zf = len * mix(0.44, 0.36, run), zr = zf - len, kick = Math.min(1, h * (1 - d) * T * 0.42), strike = mix(-0.30, 0.02, run);
    const { dx, dz } = this, fs = Math.sin(this.face), fc = Math.cos(this.face), c = dx * fs + dz * fc;
    [0, 0.5].forEach((o, i) => { // tính sớm 18 ms rồi lọc trễ đúng chừng ấy: lúc trụ chân vẫn đứng yên, mà lúc rời đất và chạm đất không khựng
      const ph = (this.phase + o + 0.018 / T) % 1, s = i ? -1 : 1, g = this.cyc[i]; let z: number, y = 0, p: number;
      if (ph < d) { const k = ph / d; z = mix(zf, zr, k); p = strike * (1 - sstep(0, 0.22, k)) + mix(0.62, 0.85, run) * sstep(0.48, 1, k) ** 1.3; }
      else { // chân vừa đạp còn trôi về sau một nhịp rồi mới thu lên, vươn quá tầm rồi kéo lại đón đất
        const u = (ph - d) / (1 - d), v = 1 - u; z = zr * (1 + 2 * u) * v * v + zf * u * u * (3 - 2 * u) - kick * u * v * (v - u); y = high * sstep(0, top, u) * (1 - sstep(c < 0 ? mix(top, 0.68, -c) : top, 1, u)); // bước lùi thì mũi chúc xuống nên giữ cao lâu hơn
        p = mix(mix(0.62, 0.85, run) + run * 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.4)), strike, sstep(0.25, 0.97, u));
      }
      if (c < 0) p = ph < d ? 0.34 * (1 - sstep(0, 0.5, ph / d)) - 0.28 * sstep(0.55, 1, ph / d) : mix(-0.28, 0.34, sstep(0.3, 1, (ph - d) / (1 - d))); p *= Math.abs(c); // lùi thì mũi chân chạm đất trước, rời đất bằng gót
      const r = c > 0 ? Math.max(0, p) : p, S = z + this.brake * 0.20, l = s * mix(0.062, 0.045, run), q = fore(r); // gót nhấc thì bàn chân lăn trên mũi
      const b = this.step[i]; b.s = mix(b.s, S, f); b.l = mix(b.l, l, f); b.q = mix(b.q, q, f); g.turn = s * this.face + mix(0.07, 0.03, run); let X = b.s * dx + b.l * fc, Z = b.s * dz - b.l * fs;
      if (at) { // chân trụ bám nguyên một chỗ trên đất, thân quay thì chỉ xoay trên ức bàn chân
        const C = this.cs = Math.cos(yaw), N = this.sn = Math.sin(yaw), a = yaw + s * g.turn, wx = at.x + X * C + Z * N + BALL * Math.sin(a), wz = at.z - X * N + Z * C + BALL * Math.cos(a), on = (this.phase + o) % 1 < d && ph < d;
        if (on) { if (!b.on || f === 1) { b.x = wx + b.ex; b.z = wz + b.ez; } b.ex = b.x - wx; b.ez = b.z - wz; const l = Math.hypot(b.ex, b.ez); if (l > 0.2) { b.ex *= 0.2 / l; b.ez *= 0.2 / l; b.x = wx + b.ex; b.z = wz + b.ez; } } b.on = on;
      } else b.on = false;
      if (!b.on) { const k = Math.exp(-20 * dt); b.ex *= k; b.ez *= k; } X += b.ex * this.cs - b.ez * this.sn; Z += b.ex * this.sn + b.ez * this.cs;
      g.x = X + b.q * fs; g.z = Z + b.q * fc; g.y = mix(g.y, y + up(r), f); g.pitch = mix(g.pitch, p, f); g.plant = mix(g.plant, ph < d ? 1 : 0, f);
    });
    this.duty = d; return d;
  }

  /** Tay vung rộng hẹp theo tốc độ, đuổi theo với hệ số `f`: dừng phắt hay va vào vách thì tay còn văng một chút rồi mới lắng. */
  private swing(f: number, m: number) { const run = sstep(2.2, 6.5, this.v); this.am = mix(this.am, m, f); this.arm = mix(this.arm, mix(0.30, mix(0.64, 0.82, this.k), run) * m, f); this.bow = mix(this.bow, mix(0.10, 0.20, run) * m, f); }

  /** Hông, lưng, đầu và hai tay chuyển động theo nhịp chân. */
  private sway(dt: number, time: number) {
    const m = this.m, am = this.am, h = this.h, k = this.k, run = sstep(2.2, 6.5, this.v), w = this.phase * 6.2832, C = Math.cos, S = Math.sin, mid = this.duty * Math.PI, A = this.add, { fw } = this;
    const idle = 1 - m, br = S(time * 1.55), sway = S(time * 0.43) + 0.5 * S(time * 0.71 + 1.3);
    // chạy thì người thấp nhất lúc chân trụ giữa bước; đi bộ thì ngược lại
    A.hipY = drop(h) * m - C(2 * (w - mid)) * mix(-0.013, mix(0.036, 0.05, k), run) * m + idle * br * 0.004;
    A.hipX = m * C(w - mid) * mix(0.022, 0.008, run) + idle * sway * 0.016;
    A.plY = -C(w) * fw * mix(0.13, 0.24, run) * m; A.plZ = C(w - mid) * mix(0.050, 0.075, run) * m + idle * sway * 0.022;
    A.spY = -A.plY * mix(1.7, 1.75, run); A.spZ = -A.plZ * 0.9; A.spX = m * run * 0.035 * C(2 * (w - mid) - 0.6) + idle * br * 0.014;
    A.lkX = -m * run * 0.02 * C(2 * (w - mid) - 1.1);
    // tay đánh ngược chân, trễ hơn chân một chút. `b`: 1 là khuỷu ra sau hết cỡ, -1 là tay ra trước hết cỡ. Tay ra trước thì khuỷu gập thêm và cẳng tay khép vào giữa ngực; kéo về sau thì khuỷu mở ra lúc bàn tay lướt qua hông; cổ tay lỏng, đuổi theo sau cùng
    const { arm, bow } = this; [w - 0.30, w - 0.30 + Math.PI].forEach((q, i) => {
      const b = C(q) * fw, n = i ? 'R' : 'L', s = i ? -1 : 1; A[`a${n}x`] = arm * (b - mix(0.10, 0.02, run)) + idle * (0.02 * s * sway - 0.006 * br); A[`a${n}y`] = bow * (b - 0.4) * 0.7; A[`a${n}z`] = bow * (0.25 * b + 0.18 * C(2 * q)) + idle * (br * (i ? 0.008 : 0.012) + 0.012 * s * sway);
      A[`e${n}`] = bow * (1.1 * b - 0.9 * S(q) * fw - mix(0.7, 0.3, run)) - idle * (0.02 + 0.02 * br); A[`w${n}`] = mix(0.12, 0.20, run) * am * S(q - 0.9) * fw; A[`w${n}z`] = 0.10 * am * C(q - 1.2);
    });
    // chạm đất thì nhịp chân đặt lại từ đầu; tay thì nối liền từ chỗ đang vung rồi mới bắt vào nhịp mới
    const fade = Math.exp(-11 * dt); for (const n of ARMS) { const q = this.off[n] = this.seam ? (this.was[n] ?? 0) - A[n] : (this.off[n] ?? 0) * fade; A[n] += q; this.was[n] = A[n]; } this.seam = false;
    return A;
  }

  /** Đứng: bàn chân dính vào đất; thân dời hay xoay quá tầm, hoặc đổi thế tấn, thì từng chân một nhấc lên bước tới chỗ mới chứ không lết. */
  private stand(dt: number, at: THREE.Vector3 | null, yaw: number, st: number, quick: boolean, fresh: boolean, glide: number, walk: boolean, spin: number) {
    const m = this.m, c = Math.cos(yaw), s = Math.sin(yaw), Y = this.stay, far = this.rooted ? 0.62 : 0.45; this.busy = fresh || !dt ? 0 : mix(this.busy, Math.abs(st - this.st) / dt, damp(18, dt)); this.st = st;
    const ahead = [1, -1].map(sd => sd * (0.055 - st * 0.33) - 0.01 + glide /* đặt chân đón trước chỗ người sắp dừng */), over = Math.max(0, ...ahead.map((z, i) => z - this.room[i])); // vướng tường thì cả thế tấn lùi lại, chân sau choãi thêm, chứ mũi giày không cắm vào đá
    // bắt đầu xoay: chân nào gần dưới người hơn thì làm trụ
    if (!spin || !at || fresh) this.pin = null; else if (!this.pin && spin < 0.2 && m < 0.3) { const [l, e] = Y.map(q => Math.hypot(q.x - at.x, q.z - at.z)), i = e < l - 0.05 ? 1 : 0, q = Y[i], o = Y[1 - i], X = o.x - at.x, Z = o.z - at.z; this.pin = { i, x: q.x + BALL * Math.sin(q.a), z: q.z + BALL * Math.cos(q.a), s: [X * c - Z * s, X * s + Z * c, wrap(o.a - yaw)] }; q.k = o.k = 0; }
    if (this.pin && m > 0.96 && !Y[this.pin.i].hold) this.pin = null; const { pin } = this; { const w = pin ? sstep(0, 0.22, spin) * (1 - sstep(0.55, 0.96, spin)) * (1 - m) * 0.85 : 0, X = pin && at ? pin.x - at.x : 0, Z = pin && at ? pin.z - at.z : 0, l = Math.hypot(X, Z), n = w * Math.min(1, 0.12 / Math.max(l, 1e-3)); this.over.x = (X * c - Z * s) * n; this.over.z = (X * s + Z * c) * n; }
    [this.L, this.R].forEach((o, i) => {
      const g = this.cyc[i], q = Y[i], sd = i ? -1 : 1, back = Math.max(0, sd * st), lead = Math.max(0, -sd * st); let y = 0, x = g.x, z = g.z, a = sd * g.turn, heel = 0, air = 0;
      if (at) {
        const X = sd * (0.105 + back * 0.06 - lead * 0.065), Z = ahead[i] - over, A = sd * ((i ? 0.14 : 0.05) + back * 0.55) /* chân trước để thẳng, chân sau mở nhẹ */, { slip } = this;
        q.x += slip.x; q.z += slip.z; const dx = q.x - at.x, dz = q.z - at.z; x = dx * c - dz * s; z = dx * s + dz * c; a = q.a - yaw;
        if (pin?.i === i) { a = this.face + A * 0.5; heel = 0.30 * sstep(0, 0.08, spin) * (1 - sstep(0.7, 1, spin)); const X = pin.x - at.x, Z = pin.z - at.z, l = BALL - fore(heel); x = X * c - Z * s - l * Math.sin(a); z = X * s + Z * c - l * Math.cos(a); q.d = 0; } // quay trên mũi: ức bàn chân đứng nguyên một chỗ
        else if (pin && spin < SWEEP) { const v = spin / SWEEP, b = Math.sin(Math.PI * v), e = whirlAt(v) * Math.PI * 2, w = sstep(0, 1, v), n = 1 + 1.1 * b, X1 = mix(pin.s[0], X, w) * n, Z1 = mix(pin.s[1], Z, w) * n, C = Math.cos(e), S = Math.sin(e); x = X1 * C + Z1 * S; z = Z1 * C - X1 * S; a = e - Math.PI * 2 + mix(pin.s[2], A, w); air = sstep(0, 0.10, v) * (1 - sstep(0.86, 1, v)); y = 0.055 * air; heel = 0.40 * air; q.d = 0; } // chân kia quét một vòng sát đất rồi đặt xuống trước, người xoay nốt theo sau
        else if (fresh || Math.hypot(x, z) > 1.2) { x = X; z = Z; a = A; q.k = 0; } else if (m > 0.98 && !q.hold) { x = g.x; z = g.z; a = sd * g.turn; q.k = 0; }
        if (q.k) { // chỗ đặt chân chỉ sửa được lúc mới nhấc chân; đã đưa chân đi nửa đường thì cứ thế mà đặt xuống
          if (q.k < 0.01) q.s = [q.x, q.z, q.a]; else { q.s[0] += slip.x; q.s[1] += slip.z; q.g[0] += slip.x; q.g[1] += slip.z; } if (q.k < 0.4) q.g = [at.x + X * c + Z * s, at.z - X * s + Z * c, yaw + A];
          q.k = Math.min(1, q.k + dt / (quick ? 0.16 : 0.30)); const e = sstep(0.08, 1, q.k), [sx, sz, sa] = q.s, [gx, gz, ga] = q.g, D = Math.hypot(gx - sx, gz - sz), wx = mix(sx, gx, e) - at.x, wz = mix(sz, gz, e) - at.z;
          x = wx * c - wz * s; z = wx * s + wz * c; if (q.hold) { const D = Math.hypot(x - X, z - Z), n = tether(D) / Math.max(D, 1e-4); x = X + (x - X) * n; z = Z + (z - Z) * n; } a = sa + wrap(ga - sa) * e - yaw; air = Math.sin(Math.PI * q.k); y = air * clamp(0.012 + D * 0.11, 0, 0.055); heel = Math.sin(Math.PI * Math.min(1, q.k * 1.3)) * clamp(0.08 + D, 0, 0.32); /* mũi giày rời hẳn mặt đất rồi mới đưa đi */ if (q.k === 1) q.k = 0; q.d = 0;
        } else { let ex = x - X, ez = z - Z; const ea = clamp(wrap(a - A), -0.8, 0.8), D = Math.hypot(ex, ez), n = q.hold ? tether(D) / Math.max(D, 1e-4) : D > far ? far / D : 1; ex *= n; ez *= n; x = X + ex; z = Z + ez; if (q.hold) { x += BALL * (Math.sin(a) - Math.sin(A + ea)); z += BALL * (Math.cos(a) - Math.cos(A + ea)); } a = A + ea; q.d = m > 0.3 || (q.hold && walk) ? 0 : D + Math.abs(ea) * 0.2; }
        q.x = at.x + x * c + z * s; q.z = at.z - x * s + z * c; q.a = yaw + a;
      }
      const tip = heel + back * 0.28, hold = sstep(0, 1, q.hold), w = m * (1 - hold), toe = tip + Math.max(0, g.pitch) * m * hold /* đang đạp: gót nhấc dần, mũi giày vẫn nguyên chỗ */, on = fore(toe) - fore(tip);
      o.x = mix(x + Math.sin(a) * on, g.x, w); o.z = mix(z + Math.cos(a) * on, g.z, w); o.y = ANKLE + mix(y + up(toe), g.y, w); o.pitch = mix(toe, g.pitch, w); o.turn = mix(sd * a, g.turn, w); o.plant = mix(1 - air, g.plant, w);
    });
    // ra chiêu: chân cần đi xa hơn bước trước, chân kia trụ lại; lúc thường: thế tấn đổi xong hẳn mới thu chân, một bước là về đúng chỗ
    if (!pin) Y.forEach((q, i) => { const o = Y[1 - i]; if (!q.k && (quick ? (o.k ? q.d > 0.40 : q.d > 0.09 && q.d >= o.d) : !o.k && q.d >= o.d && q.d > (this.busy > 0.8 ? 0.42 : 0.07))) q.k = 1e-3; });
  }
}

const T = new V(), K = new V(), X = new V(), Y = new V(), Z = new V(), hq = new THREE.Quaternion(), tq = new THREE.Quaternion(), fq = new THREE.Quaternion(), M = new THREE.Matrix4(), E = new THREE.Euler();
const AX = new V(1, 0, 0), lim = (x: number, a: number) => clamp(x, -a, a);
/** Khớp chân hai đoạn: đưa cổ chân tới `goal`, gối mở theo hướng `knee`, bàn chân nằm theo `sole` (đều trong toạ độ thế giới); pha với dáng sẵn có theo `w`. Hông xoay hay lắc thì bàn chân trụ vẫn đứng yên. */
export function legIK(hips: THREE.Object3D, thigh: THREE.Object3D, shin: THREE.Object3D, foot: THREE.Object3D, goal: THREE.Vector3, knee: THREE.Vector3, sole: THREE.Quaternion, w: number) {
  if (w < 0.002) return;
  hips.getWorldQuaternion(hq); hips.worldToLocal(T.copy(goal)).sub(thigh.position);
  let l = Math.max(0.22, T.length()); const soft = THIGH + SHIN - 0.04; if (l > soft) l = soft + 0.036 * (1 - Math.exp((soft - l) / 0.036)); T.normalize(); // gần duỗi hết thì ghìm dần, gối không bật thẳng đánh khục
  K.copy(knee).applyQuaternion(tq.copy(hq).invert()); K.addScaledVector(T, -K.dot(T)).normalize();
  const al = Math.acos(clamp((THIGH * THIGH + l * l - SHIN * SHIN) / (2 * THIGH * l), -1, 1)), be = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - l * l) / (2 * THIGH * SHIN), -1, 1));
  X.crossVectors(K, T); Y.copy(T).multiplyScalar(-Math.cos(al)).addScaledVector(K, -Math.sin(al)); Z.crossVectors(X, Y); tq.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  fq.copy(hq).multiply(tq).multiply(hq.setFromAxisAngle(AX, be)).invert().multiply(sole); E.setFromQuaternion(fq, 'XYZ'); // cổ chân chỉ gập được tới mức này; thứ tự XYZ để gập sâu trên dốc đứng không bị lật
  fq.setFromEuler(E.set(clamp(E.x, -0.75, 1.15), lim(E.y, 0.55), lim(E.z, 0.45), 'XYZ'));
  thigh.quaternion.slerp(tq, w); shin.rotation.x = mix(shin.rotation.x, be, w); foot.quaternion.slerp(fq, w);
}
