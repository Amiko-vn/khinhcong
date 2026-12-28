import * as THREE from 'three';
import type { World } from '../world/world';
import { clamp, damp, mix } from '../core/noise';
import { Heft, SHIN, THIGH, type Foot } from './motion';

/** Khối va chạm của mái, tường, bậc thềm phẳng hơn hình vẽ: gờ mái nhô nửa mét, bậc thềm có cạnh. Ở đây dò mặt nhìn thấy để bàn chân đặt đúng lên đó và vạt áo không lút xuống. */
const V = THREE.Vector3, A = new V(), D = new V(), M = new V(), N = new V(), W = new V(), HIGH = 0.62, LOW = -0.45;
/** Gót, giữa bàn, mũi: cách cổ chân bao xa. Cổ chân chỉ ngả được tới `TIP` radian. */
export const SOLE = [-0.055, 0.06, 0.16]; const TIP = 0.62;

/** Độ cao của mặt phẳng nghiêng `n` tại điểm (x, z) so với gốc. `slant` dành cho chỗ đặt chân: không vượt quá tầm chân với. */
const far = (n: THREE.Vector3, x: number, z: number) => -(n.x * x + n.z * z) / Math.max(0.4, n.y);
export const slant = (n: THREE.Vector3, x: number, z: number) => clamp(far(n, x, z), -0.5, 0.5);

/** Một bàn chân: mặt đất dưới nó cao hơn mặt phẳng đang đứng bao nhiêu (`e`), cao độ thật (`y`), hướng ngửa (`n`, toạ độ thế giới). */
class Spot { e = 0; y = 0; x = 0; z = 0; n = new V(0, 1, 0); }

export class Footing {
  /** Cả người nhấc lên chừng này thì hai chân vừa tới mặt đất nhìn thấy. */
  rise = 0; spots = [new Spot(), new Spot()]; private want = 0; private seat = new Heft();
  reset() { this.rise = this.want = 0; this.seat.reset(); for (const s of this.spots) { s.e = 0; s.n.set(0, 1, 0); } }

  /** `v`: vận tốc của người; `world`: chỉ có khi đang đứng hay chạy trên đất; `n`: mặt đang đứng, trong hệ của người; `down`: vừa chạm đất; `hip`: khớp háng cách đất bao nhiêu; `still`: đứng yên tới đâu. Trả về quãng vừa nhảy bậc lúc chạm đất, để cú nhún trả lại cho thân. */
  step(dt: number, world: World | null, R: THREE.Object3D, v: THREE.Vector3, n: THREE.Vector3, feet: Foot[], down: boolean, hip: number, still: number) {
    const { x, y, z } = R.position; W.copy(n).applyQuaternion(R.quaternion); let sum = 0, all = 0, reach = 9;
    feet.forEach((f, i) => {
      const s = this.spots[i], sd = i ? -1 : 1, turn = sd * f.turn, plane = slant(n, f.x, f.z), px = A.set(f.x, 0, f.z).applyQuaternion(R.quaternion).x + x, pz = A.z + z; let e = 0, want = 0; M.copy(W);
      if (world) {
        // dò dưới gót, giữa bàn và mũi; đế giày tựa lên chỗ cao nhất, nghiêng theo mặt đất trung bình
        const top = y + Math.max(0, plane) + 0.75, h = [-9, -9, -9]; D.set(Math.sin(turn), 0, Math.cos(turn)).applyQuaternion(R.quaternion); A.set(0, 0, 0);
        SOLE.forEach((k, j) => { const g = world.floor(px + D.x * k, top, pz + D.z * k, 1.7, N) - y, o = g - plane; if (o > LOW && o < HIGH) { h[j] = g; A.add(N); } });
        if (A.y > 0) { M.copy(A).normalize(); const l = Math.hypot(M.x, M.z), a = Math.min(TIP, Math.atan2(l, M.y)); if (l > 1e-4) M.set((M.x / l) * Math.sin(a), Math.cos(a), (M.z / l) * Math.sin(a)); e = Math.max(...h.map((g, j) => g + ((M.x * D.x + M.z * D.z) * SOLE[j]) / M.y)) - plane; }
        want = e;
        // chân đang vung: nhìn trước chỗ sắp bay qua, gờ mái hay bậc thềm chắn ở đó thì nhấc cao từ sớm
        const vx = (px - s.x) / Math.max(dt, 1e-3), vz = (pz - s.z) / Math.max(dt, 1e-3), v = Math.hypot(vx, vz);
        if (f.plant < 0.7 && !down && v > 0.8 && v < 60) for (const t of [0.035, 0.07]) { const X = px + vx * t, Z = pz + vz * t, P = far(W, X - x, Z - z), o = world.floor(X, y + P + 0.8, Z, 1.7) - y - P; if (o > want && o < HIGH) want = o; }
      }
      // chân đang tì giữ nguyên cao độ trên đất dù người nhấp nhô; chân đang vung thì theo mặt phẳng đang đứng
      s.x = px; s.z = pz; if (down) s.e = e; else { s.e = mix(s.e, s.y - y - plane, clamp(f.plant * 2 - 1, 0, 1)); s.e += (want - s.e) * damp(want > s.e ? 34 : mix(9, 40, f.plant), dt); } s.y = y + plane + s.e;
      if (down) s.n.copy(M); else s.n.lerp(M, damp(26, dt)).normalize();
      const w = 0.12 + f.plant, L = THIGH + SHIN - 0.02; sum += s.e * w; all += w;
      if (f.plant > 0.5) reach = Math.min(reach, plane + s.e + Math.max(0, f.y + Math.sqrt(Math.max(0, L * L - (f.x - sd * 0.082) ** 2 - f.z * f.z)) - hip)); // đứng trên dốc hay bậc cao bậc thấp: hạ hông cho chân dưới với tới đất
    });
    let want = world ? sum / all : 0; if (still > 0 && reach < want) want = mix(want, reach, still);
    // sắp băng qua gờ mái cao: người nhún lên sớm một nhịp, chân mới kịp bước lên
    if (world && !still) for (const t of [0.07, 0.14]) { const X = x + v.x * t, Z = z + v.z * t, P = far(W, X - x, Z - z), o = world.floor(X, y + P + 0.8, Z, 1.7) - y - P; if (o > 0.25 && o < HIGH) want = Math.max(want, (o - 0.08) * 0.8); }
    if (down) { const j = want - this.rise; this.rise = this.want = want; this.seat.reset(); return j; }
    this.seat.e -= want - this.want; this.want = want; this.rise = want + this.seat.step(world ? 14 : 8, dt); return 0;
  }
}

const CELL = 0.17, SIZE = 15;
/** Cao độ mặt đất quanh chân, ghi theo từng ô vuông đứng yên trong thế giới: người đi tới đâu chỉ dò thêm ô mới tới đó. Dùng để đỡ vạt áo. */
export class Patch {
  /** Chỗ cao nhất trong vùng, tính từ gốc. */
  top = -9; private h = new Float32Array(SIZE * SIZE); private id = new Int32Array(SIZE * SIZE * 2).fill(1 << 30); private y0 = new Float32Array(SIZE * SIZE); private i0 = 0; private j0 = 0; private o = new V();
  /** `n`: mặt đang đứng; dò từ trên mặt ấy xuống, nên gờ mái phía trên dốc cũng không sót. */
  follow(world: World, o: THREE.Vector3, n: THREE.Vector3) {
    this.o.copy(o); this.i0 = Math.round(o.x / CELL) - (SIZE >> 1); this.j0 = Math.round(o.z / CELL) - (SIZE >> 1); this.top = -9;
    for (let j = this.j0; j < this.j0 + SIZE; j++) for (let i = this.i0; i < this.i0 + SIZE; i++) {
      const k = this.key(i, j), y = o.y + far(n, i * CELL - o.x, j * CELL - o.z); if (this.id[k * 2] !== i || this.id[k * 2 + 1] !== j || Math.abs(this.y0[k] - y) > 0.35) { this.id[k * 2] = i; this.id[k * 2 + 1] = j; this.y0[k] = y; this.h[k] = Math.max(world.floor(i * CELL, y + 0.8, j * CELL, 2.6), y - 1.8); }
      if (this.h[k] - o.y > this.top) this.top = this.h[k] - o.y;
    }
  }
  private key(i: number, j: number) { return (((j % SIZE) + SIZE) % SIZE) * SIZE + (((i % SIZE) + SIZE) % SIZE); }
  /** Cao độ tại (x, z), cả vào lẫn ra đều tính từ gốc. */
  at(x: number, z: number) {
    const u = clamp((x + this.o.x) / CELL - this.i0, 0, SIZE - 1.001), v = clamp((z + this.o.z) / CELL - this.j0, 0, SIZE - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, I = this.i0 + i, J = this.j0 + j, h = this.h;
    return mix(mix(h[this.key(I, J)], h[this.key(I + 1, J)], a), mix(h[this.key(I, J + 1)], h[this.key(I + 1, J + 1)], a), b) - this.o.y;
  }
}
