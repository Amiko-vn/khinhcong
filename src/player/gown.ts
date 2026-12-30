import * as THREE from 'three';
import { Drape, Stance, type Cut, type P3, type Skin } from './drape';
import type { Patch } from './footing';
import type { Looks } from './looks';
import { cord, Tassel } from './tassel';
import { clamp, damp, mix, sstep } from '../core/noise';

/** Khối va chạm: viên nhộng thon từ `a` tới `b`, bán kính `ra` và `rb`. */
export interface Cap { a: THREE.Vector3; b: THREE.Vector3; ra: number; rb: number }
/** Khung xương và khối va chạm mà váy áo, tóc cần tới. Mỗi khối `Cap` theo đúng xương của nó; toạ độ đã trừ vị trí người chơi. */
export interface Rig {
  hips: THREE.Object3D; spine: THREE.Object3D; head: THREE.Object3D;
  /** Đùi, ống chân, bàn chân: trái rồi phải. */
  legs: [THREE.Object3D, THREE.Object3D, THREE.Object3D][];
  trunk: Cap[]; skull: Cap[]; arms: Cap[];
}

/*
 * Số đo lấy từ bản vẽ (mét, hệ hông): miệng áo nằm trong đai ở y 0,130; tà dài nhất tới y -0,698. Áo xoè thẳng như hình nón từ đai xuống gấu.
 * `k` là phần đường đi từ đai xuống mũi tà dài nhất.
 */
const TOP = 0.130, DROP = 0.828, ROWS = 15;
const ringA = (k: number) => mix(0.131, 0.302, k), ringB = (k: number) => mix(0.096, 0.186, k), ringZ = (k: number) => mix(0.046, -0.005, k);
/** Điểm trên hình nón ở hoành độ x, mặt trước hoặc mặt sau, nới ra ngoài `out`. */
const cone = (x: number, k: number, front: boolean, out: number): P3 => { const a = ringA(k) + out, b = ringB(k) + out, c = Math.sqrt(Math.max(0, 1 - (x / a) ** 2)); return [x, TOP - DROP * k, ringZ(k) + (front ? b : -b) * c]; };
const around = (t: number, k: number, out: number): P3 => { const a = ringA(k) + out, b = ringB(k) + out; return [Math.sin(t) * a, TOP - DROP * k, ringZ(k) + Math.cos(t) * b]; };
/** Nửa bề ngang của tà trước và vạt sau, mép trước và mép sau của tà bên. */
export const frontW = (k: number) => 0.0885 + 0.0275 * k, backW = (k: number) => 0.078 + 0.048 * k, foreX = (k: number) => 0.0888 + 0.0722 * k, rearX = (k: number) => 0.052 + 0.051 * k;
const foreT = (k: number) => Math.asin(foreX(k) / ringA(k)), rearT = (k: number) => Math.PI - Math.asin(rearX(k) / ringA(k));
/** Đường gấu. */
export const HEM = {
  front: (u: number) => 1 - 0.035 * Math.abs(u * 2 - 1), back: (u: number) => 1 - 0.023 * Math.abs(u * 2 - 1),
  side: (u: number) => 0.945 - 0.052 * Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.8, lining: () => 0.9155,
};
const FLAP = 2, SIDE = 7;

export class Gown {
  private drape: Drape; private tassel: Tassel; private now = new Stance(); private inv = new THREE.Matrix4(); private tie = new THREE.Matrix4(); private m = new THREE.Matrix4(); private calm = 0; private fresh = true; private vel = new THREE.Vector3(); private shove = new THREE.Vector3(); private v = new THREE.Vector3();
  group = new THREE.Group();
  constructor(private rig: Rig, L: Looks) {
    const side = (s: 1 | -1): Cut => ({
      name: s > 0 ? 'tà trái' : 'tà phải', cols: FLAP + SIDE, rows: ROWS, own: s, face: c => (c < FLAP + SIDE * 0.5 ? 1 : -1), pad: c => (c < FLAP ? 0.005 : c === FLAP ? 0.026 : c === FLAP + 1 ? 0.014 : 0.010), tag: FLAP, veil: 0, hug: 1, drag: 1, flare: 1, wave: 0.078, phase: s > 0 ? 0 : 2.1, crisp: 0.5, bend: 0.04, high: 1.1, open: c => (c <= FLAP || c >= FLAP + SIDE - 2 ? 0.1 : 1.1),
      rest: (c, r) => { const k = r / (ROWS - 1); if (c >= FLAP) { const p = around(mix(foreT(k), rearT(k), (c - FLAP) / (SIDE - 1)), k, 0); p[0] *= s; return p; } const p = cone(mix(foreX(k), mix(0.058, 0.050, k), (FLAP - c) / FLAP), k, true, -0.006); p[0] *= s; return p; },
    });
    const flat = (name: string, cols: number, front: boolean, w: (k: number) => number, out: number, o: Partial<Cut>): Cut => ({ name, cols, rows: ROWS, own: 0, face: () => (front ? 1 : -1), pad: () => 0.018, drag: 0.45, flare: 0, wave: 0.020, phase: 1, crisp: 0.35, bend: 0.03, high: 0.75, open: () => 0, rest: (c, r) => { const k = r / (ROWS - 1), u = (c / (cols - 1)) * 2 - 1; return cone((front ? u : -u) * w(k), k, front, out * sstep(0, 0.12, k)); }, ...o });
    const cuts = [flat('tà trước', 5, true, frontW, 0.013, {}), flat('vạt sau', 7, false, backW, 0.011, { drag: 1.15, flare: 0.7, wave: 0.086, bend: 0.04, high: 1.2, open: () => 0.18, phase: 3.4, crisp: 0.5, pad: () => 0.016 }), side(1), side(-1), cord(cone)];
    // lót xám: phần khe hẹp phía trên tối và ngả lam như bản vẽ, xuống dưới sáng dần, có vài nếp dọc nhẹ
    const grey = (u: number, k: number): P3 => { const s = sstep(0.24, 0.62, k), e = 1 - 0.30 * Math.exp(-(((1 - u) / 0.22) ** 2)) - 0.12 * Math.sin(u * 9 + k * 2) ** 2; return [mix(0.09, 0.27, s) * e, mix(0.17, 0.275, s) * e, mix(0.25, 0.305, s) * e]; }, grad = (_: number, k: number): P3 => { const S: [number, P3][] = [[0, [0.62, 0.70, 0.76]], [0.35, [0.44, 0.62, 0.72]], [0.65, [0.20, 0.42, 0.60]], [1, [0.085, 0.21, 0.40]]]; let i = 0; while (i < S.length - 2 && k > S[i + 1][0]) i++; const t = clamp((k - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1); return S[i][1].map((x, j) => mix(x, S[i + 1][1][j], t)) as P3; };
    // nếp mềm chỉ rõ dần về phía gấu
    const pleat = (a: number, n: number, p: number) => (u: number, k: number) => a * sstep(0.25, 1, k) * Math.sin(u * Math.PI * n + p) * sstep(0.04, 0.34, Math.min(u, 1 - u)); // sát mép thì phẳng để hai lớp chồng nhau không cắt nhau
    const S = (s: Partial<Skin> & Pick<Skin, 'cut' | 'from' | 'to' | 'cols' | 'hem' | 'tile' | 'clear'>): Skin => ({ rows: 34, out: 1, lift: 0, thick: 0.0032, lining: grad, fold: () => 0, ...s });
    const skins = [
      S({ cut: 0, from: 0, to: 4, cols: 15, hem: HEM.front, clear: 0.011, tile: [0, 0.25], lift: 0.001, fold: pleat(0.004, 3, 0.4) }),
      S({ cut: 1, from: 0, to: 6, cols: 17, hem: HEM.back, clear: 0.010, tile: [0.25, 0.5], fold: pleat(0.007, 3, 1.2) }),
      S({ cut: 2, from: FLAP, to: FLAP + SIDE - 1, cols: 25, hem: HEM.side, clear: 0.006, tile: [0.5, 0.75], fold: pleat(0.009, 6, 0.6) }),
      S({ cut: 3, from: FLAP, to: FLAP + SIDE - 1, cols: 25, hem: HEM.side, clear: 0.006, tile: [0.75, 1], out: -1, fold: pleat(0.009, 6, 0.6) }),
      S({ cut: 2, from: 0, to: FLAP + 0.4, cols: 8, rows: 24, hem: HEM.lining, clear: 0.003, tile: [0, 0], lift: -0.007, thick: 0.002, lining: grey, plain: true }),
      S({ cut: 3, from: 0, to: FLAP + 0.4, cols: 8, rows: 24, hem: HEM.lining, clear: 0.003, tile: [0, 0], lift: -0.007, thick: 0.002, lining: grey, plain: true, out: -1 }),
    ];
    const last = FLAP + SIDE - 1, lap = (over: number, cols: number[], under: number, from: number, to: number, share: number, rim: number[]) => ({ over, cols, under, from, to, gap: 0.010, share, rim });
    this.drape = new Drape(cuts, [lap(1, [0, 1, 2], 2, last - 3, last, 0.4, [last, last - 1]), lap(1, [6, 5, 4], 3, last - 3, last, 0.4, [last, last - 1]), lap(0, [4, 3, 2], 2, FLAP, FLAP + 2, 0.6, [FLAP, FLAP + 1]), lap(0, [0, 1, 2], 3, FLAP, FLAP + 2, 0.6, [FLAP, FLAP + 1]), lap(0, [], 2, 0, FLAP, 1, [0, 1]), lap(0, [], 3, 0, FLAP, 1, [0, 1]), { ...lap(4, [0], 2, 0, FLAP + 3, 0.05, []), gap: 0.013, hang: 0.51 }, { ...lap(4, [0], 0, 1, 4, 0.05, []), gap: 0.013, reach: 1.6, hang: 0.51 }], skins, L.gown);
    this.tassel = new Tassel(this.drape.at[4], L.tassel); this.tie.makeTranslation(0, -0.06, 0);
    this.group.add(this.drape.mesh, this.tassel.mesh);
  }
  /** Mặt vải lấn quá điểm `p` (hệ hông) bao xa, đo với nút vải gần nhất; `n` nhận hướng từ trục hông ra ngoài. Âm là điểm nằm ngoài áo. */
  past(p: THREE.Vector3, n: THREE.Vector3) {
    const P = this.drape.P, { x: px, y: py, z: pz } = p; let s = 0.0144, k = -1; for (let i = 0; i < P.length; i += 3) { const y = P[i + 1] - py; if (y * y >= s) continue; const x = P[i] - px, z = P[i + 2] - pz, d = x * x + y * y + z * z; if (d < s) { s = d; k = i; } } if (k < 0) return -1;
    const l = Math.hypot(P[k], P[k + 2] - 0.02) || 1; n.set(P[k] / l, 0, (P[k + 2] - 0.02) / l); return l - p.x * n.x - (p.z - 0.02) * n.z;
  }
  reset() { this.drape.reset(); this.shove.set(0, 0, 0); this.fresh = true; }
  /** Khung này không tính vải: vải đi liền với hông. */
  ride() { for (const o of this.group.children) o.matrix.copy(this.rig.hips.matrixWorld); }
  hold() { this.drape.moved = true; this.shove.set(0, 0, 0); this.fresh = true; }

  /** Thân người trong hệ hông. Các điểm đo trên chân nằm giữa bề dày ống quần, không nằm đúng trục xương. */
  private read(o: THREE.Vector3) {
    const { hips, spine, legs } = this.rig, { now, inv, m, v } = this; now.q.setFromRotationMatrix(m.extractRotation(hips.matrixWorld)); now.o.setFromMatrixPosition(hips.matrixWorld).sub(o); inv.copy(hips.matrixWorld).invert(); now.belt.multiplyMatrices(inv, spine.matrixWorld).multiply(this.tie);
    legs.forEach(([t, k, f], j) => { const put = (i: number, b: THREE.Object3D, y: number, z: number, x = 0) => { v.set(j ? -x : x, y, z).applyMatrix4(b.matrixWorld).applyMatrix4(inv); now.joint.set([v.x, v.y, v.z], (j * 5 + i) * 3); }; put(0, t, 0, 0.026); put(1, k, 0, -0.004); put(2, k, -0.40, 0.002); put(3, f, -0.03, 0.17, 0.042); put(4, f, -0.030, -0.058, 0.004); });
  }

  /** Gọi sau khi mọi khớp xương đã vào vị trí của khung hình này. `rest`: đứng yên trên đất. */
  update(dt: number, origin: THREE.Vector3, vel: THREE.Vector3, air: THREE.Vector3, floor: number, time: number, rest: boolean, pad?: Patch) {
    const first = this.fresh; if (first) { this.vel.copy(vel); this.fresh = false; } else if (dt > 0) { const a = this.v.copy(this.vel).sub(vel).multiplyScalar(0.4 / dt); a.clampLength(0, 9); this.shove.lerp(a, damp(26, dt)); } this.vel.copy(vel);
    this.read(origin);
    // chỉ khi đứng thẳng chân áo mới xếp về đúng dáng bản vẽ; còn khuỵu gối, dạng chân thì vẫn để rủ tự nhiên
    const J = this.now.joint, bent = (j: number) => Math.max(J[j + 5] - J[j + 2], (Math.abs(J[j + 3]) - 0.082) * 1.2), still = rest ? 1 - sstep(0.15, 0.25, Math.max(bent(0), bent(15))) : 0; this.calm = first ? still : mix(this.calm, still, damp(still > this.calm ? 4 : 12, dt));
    this.drape.step(dt, this.now, { air, push: this.shove, floor, pad, calm: this.calm }); this.drape.sync(time, air.length());
    this.tassel.sync(this.drape.P, this.now.belt); for (const o of this.group.children) o.matrix.copy(this.rig.hips.matrixWorld);
  }
}
