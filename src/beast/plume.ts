import * as THREE from 'three';
import { clamp, mix } from '../core/noise';
import { uTime } from '../core/shading';
import { farLit } from '../world/plant';
import { enchant, type Glow } from './skin';

const V = THREE.Vector3;
/** Ô của một sợi lông trên tấm ảnh lông: mép trái, hàng cuống, mép phải, hàng chóp (0 tới 1, gốc ở góc trên trái). */
export type Cell = [number, number, number, number];
export type RGB = [number, number, number];
/** Xương và phần theo xương ấy. */
export type Pull = [number, number][];

/** Một sợi lông: cuống ở `o`, mọc theo `d`, mặt phải ngửa theo `n`. */
export interface Quill {
  o: THREE.Vector3; d: THREE.Vector3; n: THREE.Vector3; len: number; wide: number; cell: Cell; seg: number;
  /** Cong cụp xuống, quặt ngang, khum lòng máng, nghiêng quanh sống lông (radian; khum tính theo nửa bề ngang). */ droop?: number; sweep?: number; cup?: number; roll?: number;
  /** Màu nhân vào cuống và vào chóp. */ tint: RGB; tip?: RGB; /** Đầu lông uốn theo gió dễ cỡ nào. */ flex?: number; /** 1 cánh trái, -1 cánh phải, 0 thân. */ side?: number; phase?: number; /** Phần khuất dưới lông khác, tính từ cuống. */ hide?: number;
  pull: Pull | ((p: THREE.Vector3) => Pull); /** Bắt sáng theo mặt da bên dưới cỡ nào: lông tơ thì 1, lông cánh thì 0. */ skin?: THREE.Vector3;
}

/** Gom nhiều sợi lông thành một lưới có xương. */
export class Coat {
  private P: number[] = []; private N: number[] = []; private T: number[] = []; private C: number[] = []; private Q: number[] = []; private S: number[] = []; private W: number[] = []; private I: number[] = [];
  vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: RGB, q: [number, number, number, number], pull: Pull) {
    this.P.push(p.x, p.y, p.z); this.N.push(n.x, n.y, n.z); this.T.push(u, 1 - v); this.C.push(...c); this.Q.push(...q); for (let k = 0; k < 4; k++) { this.S.push(pull[k]?.[0] ?? 0); this.W.push(pull[k]?.[1] ?? 0); } return this.P.length / 3 - 1;
  }
  face(...i: number[]) { this.I.push(...i); }
  quill(f: Quill) {
    const n = f.n.clone().normalize(), d = f.d.clone().normalize(), s = new V().crossVectors(n, d).normalize(); n.crossVectors(d, s); if (f.roll) { n.applyAxisAngle(d, f.roll); s.applyAxisAngle(d, f.roll); }
    const p = f.o.clone(), [u0, v0, u1, v1] = f.cell, flex = f.flex ?? 0, cup = f.cup ?? 0, ph = f.phase ?? 0, tip = f.tip ?? f.tint, a = new V(), m = new V(); let base = 0;
    for (let j = 0; j <= f.seg; j++) {
      const k = j / f.seg, col = [0, 1, 2].map(i => mix(f.tint[i], tip[i], k)) as RGB;
      for (let i = -1; i <= 1; i++) {
        a.copy(p).addScaledVector(s, i * f.wide * 0.5).addScaledVector(n, -Math.abs(i) * cup * f.wide * 0.5); m.copy(n).addScaledVector(s, i * cup * 0.8).normalize(); if (f.skin) m.lerp(f.skin, 0.72).normalize();
        const at = this.vert(a, m, mix(u0, u1, (i + 1) / 2), mix(v0, v1, k), col, [flex * k * k * f.len, ph, f.side ?? 0, clamp(k / Math.max(f.hide ?? 0.001, 0.001), 0, 1)], typeof f.pull === 'function' ? f.pull(a) : f.pull); if (!j && i < 0) base = at;
      }
      if (j < f.seg) { p.addScaledVector(d, f.len / f.seg); if (f.sweep) { d.applyAxisAngle(n, f.sweep / f.seg); s.applyAxisAngle(n, f.sweep / f.seg); } if (f.droop) { d.applyAxisAngle(s, f.droop / f.seg); n.applyAxisAngle(s, f.droop / f.seg); } }
    }
    for (let j = 0; j < f.seg; j++) for (let i = 0; i < 2; i++) { const q = base + j * 3 + i; this.I.push(q, q + 1, q + 4, q, q + 4, q + 3); }
  }
  build() {
    const g = new THREE.BufferGeometry(), A = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); A('position', this.P, 3); A('normal', this.N, 3); A('uv', this.T, 2); A('color', this.C, 3); A('aQ', this.Q, 4); A('skinWeight', this.W, 4); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.S, 4)); g.setIndex(this.I); return g;
  }
}

/** Lông bắt sáng: rìa sáng tối mềm, nắng lọt qua phiến lông mỏng khi nhìn ngược sáng, ánh tơ đổi màu theo góc nhìn. */
const LIGHT = /* glsl */ `
float pfThin = 0.6, pfAO = 1.0; vec3 pfGlow = vec3(1.0);
void RE_Plume(const in IncidentLight L, const in vec3 gp, const in vec3 N, const in vec3 Vd, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight o) {
  float nl = dot(N, L.direction), w = clamp((nl + 0.42) / 1.42, 0.0, 1.0), vl = clamp(dot(Vd, -L.direction), 0.0, 1.0), back = (pow(vl, 4.0) * 1.1 + vl * 0.2 + clamp(-nl, 0.0, 1.0) * 0.45) * pfThin;
  o.directDiffuse += L.color * RECIPROCAL_PI * (m.diffuseContribution * w * w * mix(0.35, 1.0, pfAO) + pfGlow * back * mix(0.4, 1.0, pfAO));
  vec3 H = normalize(L.direction + Vd); float nh = max(dot(N, H), 0.0), f = pow(1.0 - max(dot(N, Vd), 0.0), 3.0);
  o.directSpecular += L.color * pfAO * (pow(nh, 16.0) * 0.055 * mix(vec3(0.55, 1.0, 0.95), vec3(0.65, 0.60, 1.0), f) + pow(nh, 90.0) * 0.05);
}
void RE_PlumeSky(const in vec3 irr, const in vec3 gp, const in vec3 N, const in vec3 Vd, const in vec3 cn, const in PhysicalMaterial m, inout ReflectedLight o) {
  float f = pow(1.0 - max(dot(N, Vd), 0.0), 3.0); o.indirectDiffuse += irr * RECIPROCAL_PI * (m.diffuseContribution * 1.30 + vec3(0.02, 0.07, 0.09) * f) * mix(0.5, 1.0, pfAO);
}
#undef RE_Direct
#undef RE_IndirectDiffuse
#undef RE_IndirectSpecular
#define RE_Direct RE_Plume
#define RE_IndirectDiffuse RE_PlumeSky
`;
/** Gió trên lông: uốn của cánh trái, cánh phải (dương là đầu lông vểnh lên), độ rung đầu lông, độ xù lông thân. */
export type Air = { value: THREE.Vector4 };

/** Cho một chất liệu bắt sáng như lông tơ (gọi trước `enchant`). */
export function silky<T extends THREE.MeshStandardMaterial>(m: T, set = 'pfAO = 1.0; pfThin = 0.12;'): T {
  const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${LIGHT}`).replace('#include <color_fragment>', `#include <color_fragment>\n${set} pfGlow = diffuseColor.rgb * (diffuseColor.rgb / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.05) * 0.6 + 0.4) * 1.5;`); farLit(s); };
  const key = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => `to-${key()}`; return m;
}

/** Chất liệu lông: `size` là cỡ tấm ảnh, để bù độ đặc khi nhìn từ xa. */
export function plumeMaterial(map: THREE.Texture, normalMap: THREE.Texture | null, air: Air, g: Glow, size: number, thin = 0.6, /** Lông lửa: than hồng chạy dọc sợi lông từ cuống ra chóp. */ fire = false) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap, side: THREE.DoubleSide, roughness: 0.7, alphaTest: 0.35, vertexColors: true }); m.alphaToCoverage = true; if (normalMap) m.normalScale.set(0.7, 0.7);
  m.onBeforeCompile = s => {
    s.uniforms.uAir = air; s.uniforms.uAirT = uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aQ; uniform vec4 uAir; uniform float uAirT; varying vec2 vQ;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vQ = vec2(aQ.w, abs(aQ.z)); { float w = aQ.z > 0.5 ? uAir.x : aQ.z < -0.5 ? uAir.y : 0.0, r = aQ.z == 0.0 ? uAir.w * (0.6 + 0.4 * sin(uAirT * 2.3 + aQ.y * 20.0 + position.z * 9.0)) : 0.0;
      transformed += normal * aQ.x * (w + r + sin(uAirT * (8.0 + aQ.y * 3.0) + aQ.y * 41.0) * uAir.z); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 a = dFdx(vMapUv * ${size.toFixed(1)}), b = dFdy(vMapUv * ${size.toFixed(1)}); diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(a, a), dot(b, b)))) * 0.22; } // ảnh thu nhỏ ở xa thì mép lông thưa đi: bù lại`)
      .replace('#include <alphatest_fragment>', 'diffuseColor.a = smoothstep(alphaTest, alphaTest + max(fwidth(diffuseColor.a), 0.02), diffuseColor.a); if (diffuseColor.a <= 0.004) discard;');
    if (fire) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ vec3 c = diffuseColor.rgb; float hot = smoothstep(0.10, 0.60, c.g) * smoothstep(0.35, 0.95, c.r), lick = 0.5 + 0.5 * sin(vMapUv.y * 46.0 + vMapUv.x * 9.0 - uAirT * 5.2) * sin(vMapUv.y * 19.0 + uAirT * 2.3); totalEmissiveRadiance += (vec3(1.5, 0.42, 0.05) * hot + vec3(0.30, 0.02, 0.0) * smoothstep(0.1, 0.5, c.r)) * (0.16 + 0.62 * lick * lick); }`).replace('varying vec2 vQ;', 'varying vec2 vQ; uniform float uAirT;');
  };
  silky(m, `pfAO = mix(vQ.y > 0.5 ? 0.44 : 0.52, 1.0, smoothstep(0.0, 1.0, vQ.x)); pfThin = ${thin.toFixed(2)} * mix(0.25, 1.0, vQ.y);`); enchant(m, g, fire ? 'vec3(2.3, 0.75, 0.12)' : 'vec3(0.5, 1.6, 1.8)'); const key = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => `long-${size}-${thin}-${!!normalMap}-${fire}-${key()}`; return m;
}

/** Một dải lông dài mọc từ `bone`: vị trí, hướng, mặt trên trong hệ của xương; dài và rộng tính theo mét. */
export interface Strand { bone: THREE.Object3D; at: THREE.Vector3; dir: THREE.Vector3; up: THREE.Vector3; len: number; wide: number; cell: Cell; /** Giữ dáng ở gốc và ở ngọn, 0 tới 1. */ hold: [number, number]; /** Cong lên (dương) dọc theo dải lúc nghỉ, radian. */ arc: number; tint?: RGB; /** Sóng chạy dọc dải mạnh cỡ nào. */ wave: number }

const NODE = 12, RIB = 30;
/** Bảng Catmull-Rom từ NODE nút ra RIB điểm vẽ. */
const TAB = Array.from({ length: RIB }, (_, i) => { const x = (i / (RIB - 1)) * (NODE - 1), j = Math.min(NODE - 2, Math.floor(x)), t = x - j, a = t * t, b = a * t; return { j: [Math.max(0, j - 1), j, j + 1, Math.min(NODE - 1, j + 2)], w: [(-b + 2 * a - t) / 2, (3 * b - 5 * a + 2) / 2, (-3 * b + 4 * a + t) / 2, (b - a) / 2] }; });

/** Lông đuôi và lông mào dài: mỗi sợi là một dây mềm bị kéo đi trong không khí, nên lượn vòng thì đuôi vẽ lại đúng đường vừa bay. Tính trong toạ độ thế giới. */
export class Streamers {
  mesh: THREE.Mesh; private p: Float64Array; private o: Float64Array; private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private fresh = true; private t = Math.random() * 50; private at = new V(); private s = new Float64Array(24); private m = new THREE.Matrix4();
  constructor(private L: Strand[], mat: THREE.Material) {
    const n = L.length, v = n * RIB * 3, uv = new Float32Array(v * 2), col = new Float32Array(v * 3), q = new Float32Array(v * 4), I: number[] = []; this.p = new Float64Array(n * NODE * 3); this.o = new Float64Array(n * NODE * 3);
    L.forEach((l, k) => { for (let r = 0; r < RIB; r++) for (let c = 0; c < 3; c++) { const i = (k * RIB + r) * 3 + c, a = r / (RIB - 1); uv[i * 2] = mix(l.cell[0], l.cell[2], c / 2); uv[i * 2 + 1] = 1 - mix(l.cell[1], l.cell[3], a); col.set(l.tint ?? [1, 1, 1], i * 3); q.set([0, 0, 1, clamp(0.25 + a * 8, 0, 1)], i * 4); if (r < RIB - 1 && c < 2) I.push(i, i + 1, i + 4, i, i + 4, i + 3); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', this.pos = new THREE.BufferAttribute(new Float32Array(v * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute); g.setAttribute('normal', this.nor = new THREE.BufferAttribute(new Float32Array(v * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aQ', new THREE.BufferAttribute(q, 4)); g.setIndex(I);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
  }
  /** Con vật vừa bị dời chỗ (bản đồ cuộn vòng, gọi về cạnh chủ): cả dải dời theo. */
  shift(x: number, y: number, z: number) { for (const a of [this.p, this.o]) for (let i = 0; i < a.length; i += 3) { a[i] += x; a[i + 1] += y; a[i + 2] += z; } }
  /** Chóp của dải thứ `k`. */
  tip(k: number, out: THREE.Vector3) { const i = (k * NODE + NODE - 1) * 3; return out.set(this.p[i], this.p[i + 1], this.p[i + 2]); }
  /** `origin`: chỗ đặt lưới (thế giới); xương phải có matrixWorld mới. `scale`: cỡ con vật; `gust`: gió dập mạnh cỡ nào. */
  update(dt: number, origin: THREE.Vector3, scale: number, gust: number) {
    const { p, o, s, L } = this, steps = Math.max(1, Math.min(4, Math.ceil(dt * 100))), h = Math.max(dt / steps, 1e-3); this.t += dt; const X = this.pos.array as Float32Array, N = this.nor.array as Float32Array, sideFade = 1 - Math.exp(-11 * h);
    for (let k = 0; k < L.length; k++) {
      const l = L[k], b = k * NODE * 3, E = l.bone.matrixWorld.elements, seg = l.len / (NODE - 1), z = 1 / scale;
      // gốc, hướng, mặt trên trong thế giới
      const ax = E[0] * l.at.x + E[4] * l.at.y + E[8] * l.at.z + E[12], ay = E[1] * l.at.x + E[5] * l.at.y + E[9] * l.at.z + E[13], az = E[2] * l.at.x + E[6] * l.at.y + E[10] * l.at.z + E[14];
      const dx = (E[0] * l.dir.x + E[4] * l.dir.y + E[8] * l.dir.z) * z, dy = (E[1] * l.dir.x + E[5] * l.dir.y + E[9] * l.dir.z) * z, dz = (E[2] * l.dir.x + E[6] * l.dir.y + E[10] * l.dir.z) * z;
      const ux = (E[0] * l.up.x + E[4] * l.up.y + E[8] * l.up.z) * z, uy = (E[1] * l.up.x + E[5] * l.up.y + E[9] * l.up.z) * z, uz = (E[2] * l.up.x + E[6] * l.up.y + E[10] * l.up.z) * z, sx = uy * dz - uz * dy, sy = uz * dx - ux * dz, sz = ux * dy - uy * dx;
      if (this.fresh) for (let i = 0; i < NODE; i++) { const j = b + i * 3, r = i * seg; p[j] = o[j] = ax + dx * r; p[j + 1] = o[j + 1] = ay + dy * r; p[j + 2] = o[j + 2] = az + dz * r; }
      for (let n = 0; n < steps; n++) {
        const f = (n + 1) / steps, T = this.t - dt + dt * f; { const q = 1 / (steps - n); o[b] = p[b]; o[b + 1] = p[b + 1]; o[b + 2] = p[b + 2]; p[b] += (ax - p[b]) * q; p[b + 1] += (ay - p[b + 1]) * q; p[b + 2] += (az - p[b + 2]) * q; }
        let gx = p[b], gy = p[b + 1], gz = p[b + 2], ex = dx, ey = dy, ez = dz; // g: dáng nghỉ, cong dần theo `arc`
        const ca = Math.cos(l.arc / (NODE - 1)), sa = Math.sin(l.arc / (NODE - 1)); let wx = ux, wy = uy, wz = uz;
        for (let i = 1; i < NODE; i++) {
          const j = b + i * 3, a = i / (NODE - 1), keep = Math.pow(1 - a, 1.6), hold = 1 - Math.pow(1 - (l.hold[1] + (l.hold[0] - l.hold[1]) * keep), h * 60); gx += ex * seg; gy += ey * seg; gz += ez * seg; { const qx = ex * ca + wx * sa, qy = ey * ca + wy * sa, qz = ez * ca + wz * sa; wx = wx * ca - ex * sa; wy = wy * ca - ey * sa; wz = wz * ca - ez * sa; ex = qx; ey = qy; ez = qz; }
          // không khí cản mạnh: đà tắt gần như tức thì nên dải lông trôi theo đúng vệt đã bay, không quăng quật; sóng chạy từ gốc ra ngọn
          const amp = l.wave * a * (0.45 + gust), w1 = Math.sin(T * 1.55 - a * 3.4 + k * 0.30) * amp * 1.15, w2 = Math.sin(T * 1.1 - a * 2.7 + k * 0.38 + 1) * amp * 0.95;
          let vx = (p[j] - o[j]) / h, vy = (p[j + 1] - o[j + 1]) / h, vz = (p[j + 2] - o[j + 2]) / h; const v2 = vx * vx + vy * vy + vz * vz; if (v2 > 3600) { const c = 60 / Math.sqrt(v2); vx *= c; vy *= c; vz *= c; }
          o[j] = p[j]; o[j + 1] = p[j + 1]; o[j + 2] = p[j + 2]; const drag = 1 - sideFade;
          p[j] += (vx * drag * 0.8 + ux * w1 + sx * w2) * h; p[j + 1] += (vy * drag * 0.8 + uy * w1 + sy * w2 - 0.22 * a) * h; p[j + 2] += (vz * drag * 0.8 + uz * w1 + sz * w2) * h;
          p[j] += (gx - p[j]) * hold; p[j + 1] += (gy - p[j + 1]) * hold; p[j + 2] += (gz - p[j + 2]) * hold;
          { const c = j - 3; let qx = p[j] - p[c], qy = p[j + 1] - p[c + 1], qz = p[j + 2] - p[c + 2]; if (i > 1) { const e = c - 3, m = 0.42 + 0.35 * keep; qx += (p[c] - p[e]) * m; qy += (p[c + 1] - p[e + 1]) * m; qz += (p[c + 2] - p[e + 2]) * m; } const r = seg / Math.max(1e-6, Math.hypot(qx, qy, qz)); p[j] = p[c] + qx * r; p[j + 1] = p[c + 1] + qy * r; p[j + 2] = p[c + 2] + qz * r; } // không giãn, không gãy góc
        }
      }
      // dựng dải: mặt trên mang dọc theo dây, khẽ xoắn
      let nx = ux, ny = uy, nz = uz, lx = 0, ly = 0, lz = 0;
      for (let r = 0; r < RIB; r++) {
        const { j: J, w: W } = TAB[r]; let x = 0, y = 0, zz = 0; for (let c = 0; c < 4; c++) { const j = b + J[c] * 3; x += p[j] * W[c]; y += p[j + 1] * W[c]; zz += p[j + 2] * W[c]; } s[0] = x; s[1] = y; s[2] = zz;
        let tx: number, ty: number, tz: number; if (r) { tx = x - lx; ty = y - ly; tz = zz - lz; const q = 1 / Math.max(1e-6, Math.hypot(tx, ty, tz)); tx *= q; ty *= q; tz *= q; } else { tx = dx; ty = dy; tz = dz; } lx = x; ly = y; lz = zz;
        { const q = nx * tx + ny * ty + nz * tz; nx -= tx * q; ny -= ty * q; nz -= tz * q; const e = 1 / Math.max(1e-6, Math.hypot(nx, ny, nz)); nx *= e; ny *= e; nz *= e; }
        const a = r / (RIB - 1), tw = Math.sin(this.t * 0.9 - a * 3.4 + k * 0.8) * 0.5 * a * l.wave, c = Math.cos(tw), d = Math.sin(tw), bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx, mx = nx * c + bx * d, my = ny * c + by * d, mz = nz * c + bz * d, qx = bx * c - nx * d, qy = by * c - ny * d, qz = bz * c - nz * d, wd = l.wide * 0.5 * (r ? 1 : 0.6), i = (k * RIB + r) * 9;
        const X0 = x - origin.x, Y0 = y - origin.y, Z0 = zz - origin.z, cup = wd * 0.16; X[i] = X0 - qx * wd - mx * cup; X[i + 1] = Y0 - qy * wd - my * cup; X[i + 2] = Z0 - qz * wd - mz * cup; X[i + 3] = X0; X[i + 4] = Y0; X[i + 5] = Z0; X[i + 6] = X0 + qx * wd - mx * cup; X[i + 7] = Y0 + qy * wd - my * cup; X[i + 8] = Z0 + qz * wd - mz * cup;
        N[i] = mx - qx * 0.3; N[i + 1] = my - qy * 0.3; N[i + 2] = mz - qz * 0.3; N[i + 3] = mx; N[i + 4] = my; N[i + 5] = mz; N[i + 6] = mx + qx * 0.3; N[i + 7] = my + qy * 0.3; N[i + 8] = mz + qz * 0.3;
      }
    }
    this.fresh = false; this.mesh.position.copy(origin); this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}
