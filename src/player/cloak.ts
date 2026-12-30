import * as THREE from 'three';
import { lit } from './herolight';
import { LOOK, regal } from './regalia';
import type { Cap, Gown } from './gown';
import { clamp, mix, sstep } from '../core/noise';

/** Áo choàng và dải lụa bay của các cảnh giới cao. Toạ độ các nút tính từ chỗ người đứng, như tóc. */
const V = THREE.Vector3, COLS = 11, ROWS = 14, W = 31, H = 40, LONG = 1.20, CARRY = 0.62;
/** Khối thân và mặt áo mà áo choàng không được chui vào. */
export interface Frame { chest: THREE.Object3D; hips: THREE.Object3D; legs: [THREE.Object3D, THREE.Object3D, THREE.Object3D][]; arms: Cap[]; gown: Gown }
/** Dáng rủ yên, hệ ngực: ôm vai ở trên, xoè dần xuống gấu. `u` từ -1 tới 1, `k` từ 0 tới 1. */
const rest = (u: number, k: number) => { const a = u * 1.5, w = mix(0.172, 0.44, Math.pow(k, 0.85)), d = mix(0.098, 0.235, Math.pow(k, 0.7)), z = mix(0.012, -0.075, sstep(0, 0.35, k)); return new V(Math.sin(a) * w, 0.398 + 0.062 * Math.cos(a) * (1 - k) - LONG * k, z - Math.cos(a) * d); };
/** Trọng số Catmull-Rom. */
const cr = (t: number): [number, number, number, number] => { const a = t * t, b = a * t; return [(-b + 2 * a - t) / 2, (3 * b - 5 * a + 2) / 2, (-3 * b + 4 * a + t) / 2, (b - a) / 2]; };
/** Bảng nội suy từ `n` nút ra `m` điểm vẽ. */
const table = (n: number, m: number) => Array.from({ length: m }, (_, i) => { const x = (i / (m - 1)) * (n - 1), j = Math.min(n - 2, Math.floor(x)), w = cr(x - j), id = [-1, 0, 1, 2].map(k => clamp(j + k, 0, n - 1)); if (j === 0) { w[1] += 2 * w[0]; w[2] -= w[0]; w[0] = 0; } if (j === n - 2) { w[2] += 2 * w[3]; w[1] -= w[3]; w[3] = 0; } return { id, w }; });

export class Cloak {
  mesh: THREE.Mesh; private P = new Float32Array(COLS * ROWS * 3); private O = new Float32Array(COLS * ROWS * 3); private R: THREE.Vector3[] = []; private fresh = true; private t = 0; private at = new V(); private calm = 1; private tc = table(COLS, W); private tr = table(ROWS, H); private row = new Float32Array(ROWS * W * 3); private uv: { value: number }[];
  private cut = { value: 0 }; /** Khối chặn: gốc, hướng, bình phương dài, bán kính, chênh bán kính. */ private cn = new Float64Array(9 * 16); private lv = Array.from({ length: COLS * ROWS }, () => [0, 0, 0, 0]);
  constructor(private f: Frame) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) this.R.push(rest((c / (COLS - 1)) * 2 - 1, r / (ROWS - 1))); const L = (a: number, b: number) => this.R[a].distanceTo(this.R[b]); this.uv = [];
    this.R.forEach((_, i) => { const c = i % COLS, r = (i / COLS) | 0; this.lv[i] = [r ? L(i, i - COLS) : 0, c ? L(i, i - 1) : 0, r > 1 ? L(i, i - 2 * COLS) : 0, r ? (this.lv[i - COLS]?.[3] ?? 0) + L(i, i - COLS) : 0]; });
    const g = new THREE.BufferGeometry(), n = W * H, uv = new Float32Array(n * 2), I: number[] = []; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = j * W + i; uv[o * 2] = 1 - i / (W - 1); uv[o * 2 + 1] = 1 - j / (H - 1); if (i < W - 1 && j < H - 1) I.push(o, o + 1, o + W, o + 1, o + W + 1, o + W); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(I);
    const m = regal(lit(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.58, sheen: 0.5, sheenRoughness: 0.4, sheenColor: new THREE.Color(0.55, 0.55, 0.7), side: THREE.DoubleSide }), 'silk'), 'cape'), old = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = (s: any, r: any) => { old.call(m, s, r); s.uniforms.uCut = this.cut; s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vCu;\nvoid main() {\nvCu = uv;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec2 vCu; uniform float uCut;\nvoid main() {').replace('float rgE = rgEdge(0.18 + 1.2 * vCu.y, vCu);', 'float rgE = rgEdge(0.18 + 1.2 * vCu.y, vCu); if (uCut * (rgE - uRgWipe) > 0.0) discard;'); }; m.customProgramCacheKey = () => key + '-choang';
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'áo choàng'; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
  reset() { this.fresh = true; }
  /** Khung này không tính vải: cả tấm đi theo ngực. */
  ride(origin: THREE.Vector3) { const M = this.f.chest.matrixWorld.elements; if (!this.fresh) this.mesh.position.set(M[12] - this.at.x, M[13] - this.at.y, M[14] - this.at.z); else this.mesh.position.copy(origin); }
  show(on: boolean, cut: number) { if (on && !this.mesh.visible) this.fresh = true; this.mesh.visible = on; this.cut.value = cut; }

  /** `still`: đứng yên trên đất; `floor`: mặt đất so với chỗ đứng. */
  update(dt: number, origin: THREE.Vector3, air: THREE.Vector3, floor: number, still: boolean) {
    if (!this.mesh.visible) return; const { P, O, R, f, lv } = this, M = f.chest.matrixWorld.elements, home = (i: number, o: THREE.Vector3) => { const { x, y, z } = R[i]; return o.set(M[0] * x + M[4] * y + M[8] * z + M[12] - origin.x, M[1] * x + M[5] * y + M[9] * z + M[13] - origin.y, M[2] * x + M[6] * y + M[10] * z + M[14] - origin.z); }, q = new V(), c0 = new V(M[12] - origin.x, M[13] - origin.y, M[14] - origin.z);
    if (this.fresh) { for (let i = 0; i < R.length; i++) { home(i, q); q.toArray(P, i * 3); q.toArray(O, i * 3); } this.at.copy(c0); this.fresh = false; }
    this.calm = mix(this.calm, still ? 1 : 0, 1 - Math.exp(-(still ? 2.5 : 9) * dt));
    // khối chặn: hai đùi, hai ống chân (đã kể cả vạt áo), hai cánh tay
    const caps: [THREE.Vector3, THREE.Vector3, number, number][] = []; for (const [t, k, a] of f.legs) { const A = t.getWorldPosition(new V()).sub(origin), B = k.getWorldPosition(new V()).sub(origin), C = a.getWorldPosition(new V()).sub(origin); caps.push([A, B, 0.135, 0.115], [B, C, 0.115, 0.10]); } for (const c of f.arms) caps.push([c.a, c.b, c.ra + 0.018, c.rb + 0.018]);
    const inv = new THREE.Matrix4().copy(f.chest.matrixWorld).invert(), E = inv.elements, X = new V(M[0], M[1], M[2]), Y = new V(M[4], M[5], M[6]), Z = new V(M[8], M[9], M[10]), wind = air.clone(), fw = wind.dot(Z); if (fw > 0) wind.addScaledVector(Z, -fw * 0.8); { const u = wind.dot(Y); if (u > 0) wind.addScaledVector(Z, -u * 0.62); } // gió từ sau lưng chỉ ép áo vào người; gió hất từ dưới lên thì hất cả ra sau cho áo bay thẳng, không phồng như bong bóng
    const sp = wind.length(), wd = wind.clone().divideScalar(sp + 1e-3), up = Y.clone().addScaledVector(wd, -Y.dot(wd)), n = dt > 0.012 ? 3 : 2, h = dt / n; if (h <= 0) { this.draw(origin); return; } const step = c0.clone().sub(this.at).divideScalar(n); this.at.copy(c0); this.t += dt * (1.5 + sp * 0.62); const T = this.t, d = new V();
    const { x: ox, y: oy, z: oz } = origin, { x: wx, y: wy, z: wz } = wind, { x: ux, y: uy, z: uz } = up, { x: sx, y: sy, z: sz } = step, cn = this.cn, nc = caps.length, still0 = this.calm, top1 = 1 - Math.exp(-mix(26, 30, still0) * h), top2 = 1 - Math.exp(-mix(9, 30, still0) * h), low3 = 1 - Math.exp(-mix(4, 7, still0) * h), rest4 = 1 - Math.exp(-mix(0.4, 7, still0) * h), D = 3.1;
    caps.forEach(([A, B, ra, rb], k) => { const o = k * 9; cn[o] = A.x; cn[o + 1] = A.y; cn[o + 2] = A.z; d.subVectors(B, A); cn[o + 3] = d.x; cn[o + 4] = d.y; cn[o + 5] = d.z; cn[o + 6] = d.lengthSq() || 1; cn[o + 7] = ra; cn[o + 8] = rb - ra; });
    // tính thẳng trên số, không gọi hàm nhỏ và không tạo vectơ trong vòng lặp: chỗ này chạy mấy vạn lượt mỗi khung hình
    for (let s = 1; s <= n; s++) {
      for (let i = 0; i < P.length; i += 3) { P[i] += sx * CARRY; P[i + 1] += sy * CARRY; P[i + 2] += sz * CARRY; O[i] += sx * CARRY; O[i + 1] += sy * CARRY; O[i + 2] += sz * CARRY; }
      for (let i = 0; i < R.length; i++) {
        const j = i * 3, r = (i / COLS) | 0, c = i % COLS, k = r / (ROWS - 1), g = R[i], qx = M[0] * g.x + M[4] * g.y + M[8] * g.z + M[12] - ox, qy = M[1] * g.x + M[5] * g.y + M[9] * g.z + M[13] - oy, qz = M[2] * g.x + M[6] * g.y + M[10] * g.z + M[14] - oz;
        if (!r) { const m = s === n ? 1 : 1 / (n - s + 1); O[j] = P[j] += (qx - P[j]) * m; O[j + 1] = P[j + 1] += (qy - P[j + 1]) * m; O[j + 2] = P[j + 2] += (qz - P[j + 2]) * m; continue; }
        // sóng chạy từ vai xuống gấu, mạnh dần; gió càng lớn càng phồng
        const ph = c * 0.42, w1 = Math.sin(T * 1.05 - k * 7 + ph) * (0.25 + sp * 1.5) * k, w2 = Math.sin(T * 0.8 - k * 5.4 + ph * 0.6 + 1.7) * (0.12 + sp * 1.0) * k;
        let vx = (P[j] - O[j]) / h, vy = (P[j + 1] - O[j + 1]) / h, vz = (P[j + 2] - O[j + 2]) / h; vx = vx > 26 ? 26 : vx < -26 ? -26 : vx; vy = vy > 26 ? 26 : vy < -26 ? -26 : vy; vz = vz > 26 ? 26 : vz < -26 ? -26 : vz;
        O[j] = P[j]; P[j] += (vx + ((wx * 1.12 - vx) * D + ux * w1 + X.x * w2) * h) * h; O[j + 1] = P[j + 1]; P[j + 1] += (vy + (-9.8 + (wy * 1.12 - vy) * D + uy * w1 + X.y * w2) * h) * h; O[j + 2] = P[j + 2]; P[j + 2] += (vz + ((wz * 1.12 - vz) * D + uz * w1 + X.z * w2) * h) * h;
        const m = r === 1 ? top1 : r === 2 ? top2 : r === 3 ? low3 : rest4; P[j] += (qx - P[j]) * m; P[j + 1] += (qy - P[j + 1]) * m; P[j + 2] += (qz - P[j + 2]) * m;
      }
      for (let it = 0; it < 5; it++) {
        for (let i = COLS; i < R.length; i++) { // giữ khoảng cách với nút trên, nút bên, nút cách hai hàng
          const r = (i / COLS) | 0, c = i % COLS, z0 = lv[i];
          for (let e = 0; e < 3; e++) {
            if ((e === 1 && !c) || (e === 2 && r < 2)) continue; const a = (i - (e === 0 ? COLS : e === 1 ? 1 : 2 * COLS)) * 3, b = i * 3, L = z0[e], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6, g = ((l - L) / l) * (l > L ? (e === 0 ? 1 : e === 1 ? 0.9 : 0) : e === 0 ? 1 : e === 1 ? 0.22 : 0.16); if (!g) continue;
            const wa = e === 0 ? (r === 1 ? 0 : 0.42) : e === 1 ? 0.5 : r === 2 ? 0 : 0.45, wb = e === 0 ? (r === 1 ? 1 : 0.58) : e === 1 ? 0.5 : 0.55; P[a] += x * g * wa; P[a + 1] += y * g * wa; P[a + 2] += z * g * wa; P[b] -= x * g * wb; P[b + 1] -= y * g * wb; P[b + 2] -= z * g * wb;
          }
        }
        if (it % 2) continue;
        for (let i = COLS; i < R.length; i++) {
          const j = i * 3; let x = P[j], y = P[j + 1], z = P[j + 2];
          // luôn ở sau lưng: trong hệ ngực, chỗ ngang thân không được vượt ra trước mặt lưng
          { const ax = x + ox, ay = y + oy, az = z + oz, lx = E[0] * ax + E[4] * ay + E[8] * az + E[12], ly = E[1] * ax + E[5] * ay + E[9] * az + E[13], lz = E[2] * ax + E[6] * ay + E[10] * az + E[14], s2 = 1 - (lx / 0.27) ** 2; if (s2 > 0 && ly < 0.42 && ly > -0.95) { const bk = -0.028 - Math.sqrt(s2) * mix(0.118, 0.150, sstep(0.1, -0.4, ly)); if (lz > bk) { const g = bk - lz; x += Z.x * g; y += Z.y * g; z += Z.z * g; } } }
          for (let o = 0; o < nc * 9; o += 9) { const ax = x - cn[o], ay = y - cn[o + 1], az = z - cn[o + 2], dx = cn[o + 3], dy = cn[o + 4], dz = cn[o + 5]; let t = (ax * dx + ay * dy + az * dz) / cn[o + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t; const rad = cn[o + 7] + cn[o + 8] * t, ex = ax - dx * t, ey = ay - dy * t, ez = az - dz * t, l2 = ex * ex + ey * ey + ez * ez; if (l2 >= rad * rad) continue; const l = Math.sqrt(l2); if (l > 1e-5) { const g = (rad - l) / l; x += ex * g; y += ey * g; z += ez * g; } }
          if (y < floor + 0.012) { y = floor + 0.012; O[j] = mix(O[j], x, 0.5); O[j + 2] = mix(O[j + 2], z, 0.5); } P[j] = x; P[j + 1] = y; P[j + 2] = z;
          const a = (i % COLS) * 3, L = lv[i][3] * 1.02, bx = x - P[a], by = y - P[a + 1], bz = z - P[a + 2], l = Math.sqrt(bx * bx + by * by + bz * bz); if (l > L) { const g = L / l; P[j] = P[a] + bx * g; P[j + 1] = P[a + 1] + by * g; P[j + 2] = P[a + 2] + bz * g; }
        }
      }
    }
    // vạt áo trong phồng tới đâu thì áo choàng nhường tới đó
    const hi = new THREE.Matrix4().copy(f.hips.matrixWorld).invert(), hm = new THREE.Matrix3().setFromMatrix4(f.hips.matrixWorld), p = new V(), o = new V(); for (let i = COLS * 4; i < R.length; i++) { const j = i * 3; p.set(P[j] + origin.x, P[j + 1] + origin.y, P[j + 2] + origin.z).applyMatrix4(hi); if (p.y > 0.12) continue; const g = f.gown.past(p, o) + 0.022; if (g > 0) { o.applyMatrix3(hm).multiplyScalar(Math.min(0.12, g)); P[j] += o.x; P[j + 1] += o.y; P[j + 2] += o.z; O[j] += o.x; O[j + 1] += o.y; O[j + 2] += o.z; } }
    this.draw(origin);
  }
  private draw(origin: THREE.Vector3) {
    const { P, row, tc, tr } = this, g = this.mesh.geometry, A = g.getAttribute('position') as THREE.BufferAttribute, B = g.getAttribute('normal') as THREE.BufferAttribute, p = A.array as Float32Array, q = B.array as Float32Array; this.mesh.position.copy(origin);
    for (let r = 0; r < ROWS; r++) for (let i = 0; i < W; i++) { const { id, w } = tc[i], o = (r * W + i) * 3; for (let a = 0; a < 3; a++) { let s = 0; for (let k = 0; k < 4; k++) s += P[(r * COLS + id[k]) * 3 + a] * w[k]; row[o + a] = s; } }
    for (let j = 0; j < H; j++) { const { id, w } = tr[j]; for (let i = 0; i < W; i++) { const o = (j * W + i) * 3; for (let a = 0; a < 3; a++) { let s = 0; for (let k = 0; k < 4; k++) s += row[(id[k] * W + i) * 3 + a] * w[k]; p[o + a] = s; } } }
    const nor = () => { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const o = (j * W + i) * 3, l = (j * W + Math.max(0, i - 1)) * 3, r = (j * W + Math.min(W - 1, i + 1)) * 3, u = (Math.max(0, j - 1) * W + i) * 3, d = (Math.min(H - 1, j + 1) * W + i) * 3, ax = p[r] - p[l], ay = p[r + 1] - p[l + 1], az = p[r + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2]; let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const m = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); q[o] = x * m; q[o + 1] = y * m; q[o + 2] = z * m; } };
    nor(); for (let j = 1; j < H; j++) { const k = j / (H - 1), a = 0.015 * sstep(0.03, 0.55, k); for (let i = 0; i < W; i++) { const o = (j * W + i) * 3, u = i / (W - 1), s = Math.sin(u * 28.27 + 0.6 + 0.8 * Math.sin(k * 3)) * a * sstep(0, 0.08, Math.min(u, 1 - u)); p[o] += q[o] * s; p[o + 1] += q[o + 1] * s; p[o + 2] += q[o + 2] * s; } } nor();
    A.needsUpdate = B.needsUpdate = true;
  }
}

/** Hai dải lụa tiên: mọc từ sau vai, vòng lên quá đầu rồi trôi xuống, lúc nào cũng bồng bềnh như ở dưới nước. */
const M = 18, D = 64, REACH = 1.75;
const float = (s: number, k: number, t: number) => { const a = k * 2.9 + 0.12 * Math.sin(t * 0.7 + s); return new V(s * (0.15 + 0.46 * Math.sin(Math.min(a, 1.9)) + 0.10 * k * Math.sin(t * 0.9 + k * 4 + s * 2)), 0.36 + 0.30 * Math.sin(a * 0.95) - 0.78 * k * k + 0.05 * Math.sin(t * 1.1 - k * 5 + s), -0.10 - 0.34 * Math.sin(k * 2.2) + 0.07 * Math.sin(t * 0.8 - k * 6 + s * 1.3)); };
export class Sash {
  mesh: THREE.Mesh; private P = new Float32Array(2 * M * 3); private O = new Float32Array(2 * M * 3); private fresh = true; private t = 0; private at = new V(); private tab = table(M, D); private cut = { value: 0 };
  constructor(private chest: THREE.Object3D) {
    const g = new THREE.BufferGeometry(), n = 2 * D * 3, uv = new Float32Array(n * 2), I: number[] = []; for (let s = 0; s < 2; s++) for (let i = 0; i < D; i++) for (let k = 0; k < 3; k++) { const o = (s * D + i) * 3 + k; uv[o * 2] = k / 2; uv[o * 2 + 1] = i / (D - 1); if (i < D - 1 && k < 2) I.push(o, o + 1, o + 3, o + 1, o + 4, o + 3); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(I);
    const m = lit(new THREE.MeshPhysicalMaterial({ roughness: 0.42, sheen: 0.6, sheenRoughness: 0.35, sheenColor: new THREE.Color(0.7, 0.7, 0.8), side: THREE.DoubleSide, transparent: true }), 'silk'), old = m.onBeforeCompile;
    m.onBeforeCompile = (s: any, r: any) => { old.call(m, s, r); Object.assign(s.uniforms, LOOK, { uCut: this.cut }); s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vCu;\nvoid main() {\nvCu = uv;'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'uniform vec3 uRgC[10]; uniform vec4 uRgK[2]; uniform vec3 uRgHue; uniform float uRgWipe, uRgT, uCut; varying vec2 vCu;\nvoid main() {')
      .replace('#include <color_fragment>', '#include <color_fragment>\nint rk = uCut < 0.0 ? 0 : 1; float sx = abs(vCu.x - 0.5) * 2.0, trim = smoothstep(0.80, 0.86, sx); diffuseColor.rgb = mix(mix(uRgC[rk * 5 + 1] * 1.5, uRgC[rk * 5] * 1.1 + uRgC[rk * 5 + 1] * 0.4, vCu.y), uRgC[rk * 5 + 3], trim); diffuseColor.a = smoothstep(0.0, 0.03, vCu.y) * smoothstep(1.0, 0.72, vCu.y) * 0.92 * (uCut == 0.0 ? 1.0 : smoothstep(-0.02, 0.02, uCut * (uRgWipe - 1.35)));')
      .replace('#include <opaque_fragment>', 'outgoingLight += uRgHue * (0.05 + 0.10 * uRgK[rk].w) * (0.5 + trim * 2.0 + 1.2 * pow(0.5 + 0.5 * sin(vCu.y * 22.0 - uRgT * 3.0), 8.0));\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'hero-dai-lua';
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'dải lụa'; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 2;
  }
  reset() { this.fresh = true; }
  show(on: boolean, cut: number) { if (on && !this.mesh.visible) this.fresh = true; this.mesh.visible = on; this.cut.value = cut; }
  update(dt: number, origin: THREE.Vector3, air: THREE.Vector3, floor: number) {
    if (!this.mesh.visible) return; const { P, O } = this, m = this.chest.matrixWorld; this.t += dt; const c0 = new V().setFromMatrixPosition(m).sub(origin), L = REACH / (M - 1), q = new V(), home = (s: number, i: number) => float(s ? -1 : 1, i / (M - 1), this.t).applyMatrix4(m).sub(origin);
    if (this.fresh) { for (let s = 0; s < 2; s++) for (let i = 0; i < M; i++) { q.copy(home(s, i)); q.toArray(P, (s * M + i) * 3); q.toArray(O, (s * M + i) * 3); } this.at.copy(c0); this.fresh = false; }
    const step = c0.clone().sub(this.at).multiplyScalar(0.7); this.at.copy(c0); const sp = air.length(), n = dt > 0.012 ? 2 : 1, h = dt / n, side = new V().setFromMatrixColumn(m, 0), up = new V(0, 1, 0);
    if (h > 0) { for (let i = 0; i < P.length; i++) { const a = step.getComponent(i % 3); P[i] += a; O[i] += a; }
      for (let z = 0; z < n; z++) {
        for (let s = 0; s < 2; s++) for (let i = 0; i < M; i++) {
          const j = (s * M + i) * 3, k = i / (M - 1); q.copy(home(s, i)); if (!i) { q.toArray(P, j); q.toArray(O, j); continue; } const pull = mix(24, 7, k) / (1 + sp * 0.55), w = Math.sin(this.t * (2.2 + sp * 0.3) - k * 9 + s * 2) * (1 + sp * 2.1) * k, w2 = Math.sin(this.t * (1.7 + sp * 0.25) - k * 7 + s) * (1 + sp * 1.7) * k;
          for (let a = 0; a < 3; a++) { const v = clamp((P[j + a] - O[j + a]) / h, -26, 26), g = (air.getComponent(a) * 1.05 - v) * 3.2 + (a === 1 ? -1.2 : 0) + up.getComponent(a) * w + side.getComponent(a) * w2 + (q.getComponent(a) - P[j + a]) * pull; O[j + a] = P[j + a]; P[j + a] += (v + g * h) * h; }
        }
        for (let s = 0; s < 2; s++) for (let i = 1; i < M - 1; i++) for (let a = 0; a < 3; a++) { const j = (s * M + i) * 3 + a, d = ((P[j - 3] + P[j + 3]) / 2 - P[j]) * 0.30; P[j] += d; O[j] += d; } // lụa có độ cứng: vuốt thẳng những khúc gập nhỏ
        for (let it = 0; it < 6; it++) for (let s = 0; s < 2; s++) for (let i = 1; i < M; i++) { const a = (s * M + i - 1) * 3, b = a + 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], w = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + w * w) || 1e-6, g = ((l - L) / l) * (l > L ? 1 : 0), wa = i === 1 ? 0 : 0.45; P[a] += x * g * wa; P[a + 1] += y * g * wa; P[a + 2] += w * g * wa; P[b] -= x * g * (1 - wa); P[b + 1] -= y * g * (1 - wa); P[b + 2] -= w * g * (1 - wa); if (P[b + 1] < floor + 0.03) P[b + 1] = floor + 0.03; }
      } }
    const g = this.mesh.geometry, A = g.getAttribute('position') as THREE.BufferAttribute, B = g.getAttribute('normal') as THREE.BufferAttribute, T = new V(), S = new V(), N = new V(), a = new V(), b = new V(), F = new V(), mid = new V(0, 0.1, 0.05).applyMatrix4(m).sub(origin); this.mesh.position.copy(origin);
    for (let s = 0; s < 2; s++) { const at = (i: number, o: THREE.Vector3) => { const { id, w } = this.tab[i]; o.set(0, 0, 0); for (let k = 0; k < 4; k++) { const j = (s * M + id[k]) * 3; o.x += P[j] * w[k]; o.y += P[j + 1] * w[k]; o.z += P[j + 2] * w[k]; } return o; };
      N.subVectors(at(2, q), mid).normalize(); // hướng mặt lụa dắt dần từ gốc tới ngọn: khúc nào cũng nối tiếp khúc trước nên không gãy nếp
      for (let i = 0; i < D; i++) { const k = i / (D - 1); at(Math.min(D - 1, i + 1), a).sub(at(Math.max(0, i - 1), b)); T.copy(a).normalize(); at(i, q); F.addScaledVector(T, -F.dot(T)).normalize(); if (!i) F.copy(N).addScaledVector(T, -N.dot(T)).normalize(); N.copy(F); S.crossVectors(T, N); const tw = 0.5 * Math.sin(k * 7 - this.t * 1.3 + s) * sstep(0.1, 0.5, k), c = Math.cos(tw), e = Math.sin(tw); a.copy(S).multiplyScalar(c).addScaledVector(N, e); b.copy(N).multiplyScalar(c).addScaledVector(S, -e); const w = 0.058 * sstep(0, 0.12, k) * (1 - 0.55 * sstep(0.6, 1, k)); for (let r = 0; r < 3; r++) { const o = (s * D + i) * 3 + r, x = (r - 1) * w; A.setXYZ(o, q.x + a.x * x + b.x * (r === 1 ? 0.010 : 0), q.y + a.y * x + b.y * (r === 1 ? 0.010 : 0), q.z + a.z * x + b.z * (r === 1 ? 0.010 : 0)); N.copy(b).addScaledVector(a, (r - 1) * 0.35).normalize(); B.setXYZ(o, N.x, N.y, N.z); } } }
    A.needsUpdate = B.needsUpdate = true;
  }
}
