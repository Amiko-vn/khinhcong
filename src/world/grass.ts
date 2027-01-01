import * as THREE from 'three';
import { GROUND_GLSL, LEAF_LIGHT, MIP_GLSL, NOISE_GLSL, CLEAR_GLSL, WIND_GLSL, FLORA_SIZE, U, farLit } from './plant';
import { Ground, GX, GZ, GW, GH } from './ground';
import { CELLS, rect, type Cell } from './trees';
import { rng } from '../core/noise';

const S = 8, FULL = 9000, REACH = 104;
/** Màu đồng cỏ theo vị trí: dùng chung cho lá cỏ và nền đất để hai thứ hoà vào nhau. */
export const MEADOW_GLSL = /* glsl */ `
vec3 meadow(sampler2D n, vec2 p, float wet){
  float a = texture2D(n, p * 0.0065).b, b = texture2D(n, p * 0.031 + 0.37).b;
  vec3 c = mix(vec3(0.080,0.150,0.022), vec3(0.165,0.225,0.040), smoothstep(0.34, 0.68, a * 0.6 + b * 0.4));
  c = mix(c, vec3(0.265,0.235,0.075), smoothstep(0.60, 0.80, a * 0.45 + b * 0.55) * 0.42 * (1.0 - wet));
  return mix(c, vec3(0.055,0.135,0.030), wet * 0.45);
}
`;
const KEEP = 'float keepAt(float d){ return d < 9.0 ? 1.0 : d < 24.0 ? mix(1.0, 0.30, pow((d - 9.0) / 15.0, 0.7)) : d < 52.0 ? mix(0.30, 0.075, (d - 24.0) / 28.0) : 0.075 * (1.0 - smoothstep(60.0, 100.0, d)); }\n';

/** Bãi cỏ của một đảo lẻ, tính ở luồng nền: lưới `n` × `n` ô `cell` mét trùng với đỉnh của mặt đất, góc đầu ở (-half, -half) so với tâm đảo. `h`: độ cao; `m`: bốn số như `uGM` (dày, lá rừng, đất trần, ẩm); `tiles`: các ô 8 m có cỏ [cột, hàng, thấp nhất, cao nhất]; `tint`: màu nhân vào cỏ, một tấm `tn` × `tn` phủ nửa cạnh `th`, 128 là giữ nguyên. */
export interface Lawn { n: number; cell: number; half: number; h: Float32Array; m: Uint8Array; tiles: Float32Array; tint: Uint8Array; tn: number; th: number }
/** Như `GROUND_GLSL` nhưng đọc lưới của đảo lẻ, chia tam giác đúng như mặt đất để gốc cỏ không hở. */
const LAWN_GLSL = /* glsl */ `
uniform highp sampler2D uGH; uniform sampler2D uGM, uTint; uniform vec4 uLawn; uniform vec3 uTintAt;
vec2 gUv(vec2 p){ return ((p - uLawn.xy) / uLawn.z + 0.5) / uLawn.w; }
vec4 gHeightN(vec2 p){
  vec2 q = clamp((p - uLawn.xy) / uLawn.z, vec2(0.0), vec2(uLawn.w - 1.01)); ivec2 i = ivec2(q); vec2 f = q - vec2(i);
  float a = texelFetch(uGH, i, 0).r, b = texelFetch(uGH, i + ivec2(1, 0), 0).r, c = texelFetch(uGH, i + ivec2(0, 1), 0).r, d = texelFetch(uGH, i + ivec2(1, 1), 0).r;
  float h = abs(a - d) < abs(b - c) ? (f.x > f.y ? a + (b - a) * f.x + (d - b) * f.y : a + (d - c) * f.x + (c - a) * f.y) : (f.x + f.y < 1.0 ? a + (b - a) * f.x + (c - a) * f.y : d + (c - d) * (1.0 - f.x) + (b - d) * (1.0 - f.y));
  return vec4(normalize(vec3(a - b + c - d, 2.0 * uLawn.z, a - c + b - d)), h);
}`;

/** Thảm cỏ: từng lá cỏ là một dải cong, mọc quanh camera, rạp theo gió và theo bước chân. */
export class Grass {
  group = new THREE.Group(); private lods: { m: THREE.Mesh; a: THREE.InstancedBufferAttribute; n: number }[] = []; private tiles = new Map<number, { x: number; z: number; y0: number; y1: number }>();
  private frustum = new THREE.Frustum(); private pv = new THREE.Matrix4(); private ball = new THREE.Sphere();
  static quality = 1;
  private x0 = GX; private z0 = GZ; private u = { uGH: { value: null as THREE.Texture | null }, uGM: { value: null as THREE.Texture | null }, uTint: { value: null as THREE.Texture | null }, uLawn: { value: new THREE.Vector4(0, 0, 1, 2) }, uTintAt: { value: new THREE.Vector3(0, 0, 1) } }; private whose: Lawn | null = null;
  /** `g`: mặt đất quần đảo cũ; không có thì là cỏ của đảo lẻ, đưa bãi cỏ vào bằng `hold`. */
  constructor(g: Ground | null) {
    if (g) for (let j = 0; j < GH / S; j++) for (let i = 0; i < GW / S; i++) {
      let m = 0, a = 1e9, b = -1e9;
      for (let v = 0; v < S; v += 2) for (let u = 0; u < S; u += 2) { const k = (j * S + v) * GW + i * S + u, d = g.mask[k * 4]; if (d > 8) { m = Math.max(m, d); a = Math.min(a, g.h[k]); b = Math.max(b, g.h[k]); } }
      if (m) this.tiles.set(j * 1000 + i, { x: GX + i * S, z: GZ + j * S, y0: a, y1: b });
    }
    const mat = this.material(!g), r = rng(515);
    // chia lá theo bụi: các lá cùng bụi ngả và cao gần giống nhau
    const cl = Array.from({ length: 90 }, () => [r(), r(), r() * 6.283, 0.65 + r() * 0.7]), all: number[][] = [];
    for (let i = 0; i < FULL; i++) {
      const x = r(), z = r(); let b = cl[0], d = 9; for (const c of cl) { let u = Math.abs(c[0] - x), v = Math.abs(c[1] - z); u = Math.min(u, 1 - u); v = Math.min(v, 1 - v); const q = u * u + v * v; if (q < d) { d = q; b = c; } }
      all.push([x, z, i / FULL, b[2] + (r() - 0.5) * 2.2, b[3] * (0.75 + r() * 0.5), r()]);
    }
    for (const [n, seg] of [[FULL, 3], [Math.round(FULL * 0.31), 2], [Math.round(FULL * 0.08), 1]]) {
      const A: number[] = [], B: number[] = [], P: number[] = [], idx: number[] = [];
      for (let i = 0; i < n; i++) {
        const q = all[i], b = P.length / 3; for (let k = 0; k <= seg; k++) for (const s of k === seg ? [0] : [-1, 1]) { P.push(s, k / seg, 0); A.push(q[0], q[1], q[2], q[3]); B.push(q[4], q[5]); }
        for (let k = 0; k < seg; k++) { const o = b + k * 2; if (k === seg - 1) idx.push(o, o + 1, o + 2); else idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
      }
      const e = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(900 * 3), 3); a.setUsage(THREE.DynamicDrawUsage);
      e.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); e.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(0.57), 3)); e.setAttribute('aA', new THREE.Float32BufferAttribute(A, 4)); e.setAttribute('aB', new THREE.Float32BufferAttribute(B, 2)); e.setAttribute('aTile', a); e.setIndex(idx); e.instanceCount = 0;
      const m = new THREE.Mesh(e, mat); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); this.lods.push({ m, a, n: 0 });
    }
  }
  /** Nhận bãi cỏ của đảo lẻ đang ở gần; `at`: tâm đảo. */
  hold(l: Lawn | null, at?: THREE.Vector3) {
    const U = this.u; if (l && at) { this.x0 = at.x - l.half; this.z0 = at.z - l.half; U.uLawn.value.set(this.x0, this.z0, l.cell, l.n); U.uTintAt.value.set(at.x, at.z, l.th); } if (l === this.whose) return; this.whose = l; this.tiles.clear(); for (const k of ['uGH', 'uGM', 'uTint'] as const) { U[k].value?.dispose(); U[k].value = null; } if (!l) return;
    const tex = (d: Float32Array | Uint8Array, n: number, f: THREE.PixelFormat, t: THREE.TextureDataType) => { const q = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, n, n, f, t); q.magFilter = q.minFilter = t === THREE.FloatType ? THREE.NearestFilter : THREE.LinearFilter; q.needsUpdate = true; return q; };
    U.uGH.value = tex(l.h, l.n, THREE.RedFormat, THREE.FloatType); U.uGM.value = tex(l.m, l.n, THREE.RGBAFormat, THREE.UnsignedByteType); U.uTint.value = tex(l.tint, l.tn, THREE.RGBAFormat, THREE.UnsignedByteType);
    for (let i = 0; i < l.tiles.length; i += 4) { const [a, b, y0, y1] = l.tiles.subarray(i, i + 4); this.tiles.set(b * 1000 + a, { x: a * S, z: b * S, y0, y1 }); }
  }
  private material(isle: boolean) {
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 });
    m.onBeforeCompile = (s: any) => {
      Object.assign(s.uniforms, { uTime: U.uTime, uNoise: U.uNoise, uGH: U.uGH, uGM: U.uGM, uGF: U.uGF, uHero: U.uHero, uSunk: U.uSunk }, isle ? this.u : {});
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aA; attribute vec2 aB; attribute vec3 aTile; uniform vec3 uHero; uniform float uSunk; varying vec3 vG; varying vec2 vS;\n' + WIND_GLSL + (isle ? LAWN_GLSL : GROUND_GLSL) + MEADOW_GLSL + KEEP)
        .replace('#include <beginnormal_vertex>', `
          vec2 q = aA.xy - 0.5; if (aTile.z > 2.5) q = vec2(q.y, -q.x); else if (aTile.z > 1.5) q = -q; else if (aTile.z > 0.5) q = vec2(-q.y, q.x);
          vec2 P = aTile.xy + (q + 0.5) * ${S.toFixed(1)}; vec4 hn = gHeightN(P), gm = texture2D(uGM, gUv(P)); vec3 root = vec3(P.x, hn.w, P.y);
          float dc = distance(root, cameraPosition), kp = keepAt(dc), live = smoothstep(0.0, 0.10, kp * smoothstep(0.03, 0.75, gm.r) - aA.z) * smoothstep(0.02, 0.2, gm.r) * (1.0 - uSunk * step(dot(hn.xyz, cameraPosition - root), 0.0)); // máy nằm dưới lòng đất thì không thấy cỏ mọc ngược trên đầu
          float t = position.y, wild = texture2D(uNoise, P * 0.019 + 0.13).g, H = mix(0.20, 0.50, smoothstep(0.35, 0.72, wild)) * aB.x * mix(0.45, 1.0, gm.r) * live * mix(1.0, 1.3, smoothstep(20.0, 70.0, dc));
          float g = gust(P), flick = sin(uTime * (3.0 + aB.y * 2.5) + aB.y * 40.0 + P.x * 0.7) * (0.05 + g * 0.09);
          float an = aA.w + wild * 3.0; vec2 dir = vec2(cos(an), sin(an)), lean = dir * (0.28 + aB.y * 0.35) + WDIR * (g * 0.95 + flick);
          // rạp ra quanh chân nhân vật
          vec2 away = P - uHero.xz; float ad = length(away), near = (1.0 - smoothstep(0.15, 0.95, ad)) * (1.0 - smoothstep(0.3, 1.1, abs(uHero.y - hn.w))); lean += away / max(ad, 0.05) * near * 1.7; H *= 1.0 - near * 0.45;
          float bend = length(lean); vec2 ld = lean / max(bend, 1e-3); bend = min(bend, 1.45);
          vec3 up = normalize(mix(vec3(0.0, 1.0, 0.0), hn.xyz, 0.35)), spine = up * H * (t - 0.32 * bend * t * t) + vec3(ld.x, 0.0, ld.y) * H * bend * t * t * 0.78;
          float wd = (0.0062 + 0.0042 * aB.y) * (1.0 - t * t * 0.72) * pow(1.0 / max(kp, 0.05), 0.62) * smoothstep(0.0, 0.35, live), px = dc * 0.00058; if (live > 0.0) wd = max(wd, px * (1.0 - t * 0.5));
          vec3 vw = normalize(cameraPosition - root); vec2 sd = vec2(-dir.y, dir.x), sv = normalize(vec2(-vw.z, vw.x) + 1e-4); sd = normalize(mix(sd * sign(dot(sd, sv) + 1e-4), sv, 0.45 + 0.4 * smoothstep(8.0, 40.0, dc)));
          vec3 bladePos = root + spine + vec3(sd.x, 0.0, sd.y) * position.x * wd - vec3(0.0, 0.02, 0.0);
          vec3 fn = normalize(vec3(ld.x, 0.0, ld.y) * -0.55 + up + vec3(sd.x, 0.0, sd.y) * position.x * 0.5); vec3 objectNormal = normalize(mix(hn.xyz, fn, 0.55 * (1.0 - smoothstep(25.0, 70.0, dc)) + 0.1));
          vec3 mc = meadow(uNoise, P, gm.a)${isle ? ' * texture2D(uTint, (P - uTintAt.xy) / (uTintAt.z * 2.0) + 0.5).rgb * 2.0' : ''}; float hu = fract(aB.y * 7.31);
          vG = mc * mix(vec3(0.82, 0.92, 0.9), vec3(1.28, 1.12, 0.95), hu) * mix(0.62, 1.42, t); vG = mix(vG, vec3(0.36, 0.30, 0.12), step(0.955, fract(aB.y * 13.7)) * t * 0.7);
          vS = vec2(t, mix(1.0, 0.80, gm.g) * mix(0.50, 1.0, smoothstep(0.0, 0.75, t + smoothstep(25.0, 80.0, dc) * 0.5)));`)
        .replace('#include <begin_vertex>', 'vec3 transformed = bladePos;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG; varying vec2 vS;').replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_LIGHT)
        .replace('#include <map_fragment>', 'diffuseColor.rgb = vG; lfSky = 2.0; lfAO = vS.y; lfThin = 0.25 + 0.6 * vS.x; lfGlow = vG * vec3(1.15, 1.2, 0.55);')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
      farLit(s);
    };
    m.customProgramCacheKey = () => (isle ? 'co-dao' : 'co'); return m;
  }
  update(cam: THREE.PerspectiveCamera) {
    if (!this.tiles.size) { for (const l of this.lods) l.m.visible = false; return; }
    this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pv);
    const p = cam.position, R = Math.ceil(REACH / S), O = this.whose ? 1 : 0, ox = O * this.x0, oz = O * this.z0, ci = Math.floor((p.x - this.x0) / S), cj = Math.floor((p.z - this.z0) / S); for (const l of this.lods) l.n = 0;
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      const t = this.tiles.get(j * 1000 + i); if (!t || i < 0) continue; const tx = t.x + ox, tz = t.z + oz;
      const dx = Math.max(tx - p.x, 0, p.x - tx - S), dz = Math.max(tz - p.z, 0, p.z - tz - S), dy = Math.max(t.y0 - p.y, 0, p.y - t.y1 - 0.8), d = Math.hypot(dx, dy, dz); if (d > REACH - 4) continue;
      this.ball.center.set(tx + S / 2, (t.y0 + t.y1) / 2 + 0.3, tz + S / 2); this.ball.radius = Math.hypot(S * 0.72, (t.y1 - t.y0) / 2 + 0.6); if (!this.frustum.intersectsSphere(this.ball)) continue;
      const l = this.lods[d < 24 ? 0 : d < 52 ? 1 : 2]; if (l.n >= 900) continue; (l.a.array as Float32Array).set([tx, tz, ((i * 7 + j * 13) >>> 0) % 4], l.n++ * 3);
    }
    for (const l of this.lods) { (l.m.geometry as THREE.InstancedBufferGeometry).instanceCount = l.n; l.m.visible = l.n > 0; l.a.clearUpdateRanges(); l.a.addUpdateRange(0, l.n * 3); l.a.needsUpdate = true; }
  }
  get stats() { return this.lods.map(l => l.n); }
}

export interface Clump { x: number; y: number; z: number; s: number; yaw: number; cell: Cell; tint: [number, number, number]; sink?: number }
export const ORDER = Object.keys(CELLS) as Cell[];
/** Hoa dại, dương xỉ, cỏ lau: mỗi khóm là ba tấm ảnh nghiêng chụm gốc, vẽ quanh camera. */
export class Flowers {
  mesh: THREE.Mesh; private cells = new Map<number, Float32Array>(); private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private ys = new Map<number, [number, number]>();
  private frustum = new THREE.Frustum(); private pv = new THREE.Matrix4(); private ball = new THREE.Sphere(); private C = 12; private cap: number; n = 0;
  constructor(list: Clump[], private reach = 86, cap = 0) {
    const by = new Map<number, number[]>(), C = this.C;
    for (const c of list) { const k = Math.floor((c.z + 1200) / C) * 1000 + Math.floor((c.x + 1200) / C); let l = by.get(k); if (!l) by.set(k, (l = [])); l.push(c.x, c.y - (c.sink ?? 0.04), c.z, c.s, c.yaw, ORDER.indexOf(c.cell), Math.round(c.tint[0] * 100) + c.tint[1] * 0.4, c.tint[2]); const y = this.ys.get(k) ?? [1e9, -1e9]; y[0] = Math.min(y[0], c.y); y[1] = Math.max(y[1], c.y + c.s); this.ys.set(k, y); }
    by.forEach((l, k) => this.cells.set(k, new Float32Array(l)));
    this.cap = cap || Math.min(list.length, 14000) + 1; const g = new THREE.InstancedBufferGeometry(), P: number[] = [], T: number[] = [], idx: number[] = [];
    for (let k = 0; k < 3; k++) { // tấm hơi ngả ra ngoài để nhìn từ trên vẫn dày
      const an = (k / 3) * Math.PI, c = Math.cos(an), s = Math.sin(an), b = P.length / 3;
      for (let j = 0; j <= 2; j++) for (const x of [-0.5, 0.5]) { const y = j / 2, lean = (k === 1 ? -0.16 : 0.16) * y; P.push(c * x - s * lean, y, s * x + c * lean); T.push(x + 0.5, y); }
      for (let j = 0; j < 2; j++) idx.push(b + j * 2, b + j * 2 + 1, b + j * 2 + 2, b + j * 2 + 1, b + j * 2 + 3, b + j * 2 + 2);
    }
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); this.b = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); for (const q of [this.a, this.b]) q.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('aP', this.a); g.setAttribute('aQ', this.b); g.setIndex(idx); g.instanceCount = 0;
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.4 }); m.alphaToCoverage = true; const rc = new Float32Array(ORDER.length * 4); ORDER.forEach((c, i) => rc.set(rect(c), i * 4));
    m.onBeforeCompile = (s: any) => {
      Object.assign(s.uniforms, { uTime: U.uTime, uNoise: U.uNoise, uFlora: U.uFlora, uHero: U.uHero, uGM: U.uGM, uGH: U.uGH, uGF: U.uGF, uHeroV: U.uHeroV, uPress: U.uPress, uSunk: U.uSunk, uCells: { value: rc } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aP, aQ; uniform vec3 uHero; uniform float uSunk; uniform vec4 uCells[${ORDER.length}]; varying vec2 vT; varying vec3 vTn; varying vec2 vS;\n` + WIND_GLSL + GROUND_GLSL)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(position.x * 0.5, 1.0, position.z * 0.5));')
        .replace('#include <begin_vertex>', `
          float c = cos(aQ.x), n = sin(aQ.x), t = position.y, dc = distance(aP.xyz, cameraPosition), sz = aP.w * (1.0 - smoothstep(${(this.reach * 0.7).toFixed(1)}, ${this.reach.toFixed(1)}, dc)); vec4 r4 = uCells[int(aQ.y + 0.5)]; if (uSunk > 0.01) sz *= 1.0 - uSunk * step(dot(gHeightN(aP.xz).xyz, cameraPosition - aP.xyz), 0.0); float asp = abs(r4.w - r4.y) * 0.5 / abs(r4.z - r4.x); vec3 lp = vec3(position.x * c + position.z * n, t * asp, -position.x * n + position.z * c) * sz;
          float g = gust(aP.xz), k = t * t * aP.w; lp.xz += WDIR * k * (0.06 + g * 0.30) + vec2(sin(uTime * 2.7 + aP.x * 3.0), cos(uTime * 2.3 + aP.z * 3.0)) * k * 0.045 * (0.4 + g);
          vec2 away = aP.xz - uHero.xz; float ad = length(away), nr = (1.0 - smoothstep(0.2, 1.05, ad)) * (1.0 - smoothstep(0.4, 1.3, abs(uHero.y - aP.y))); lp.xz += away / max(ad, 0.05) * nr * k * 0.9; lp.y *= 1.0 - nr * 0.4;
          vec3 transformed = aP.xyz + lp; vT = mix(r4.xy, r4.zw, uv); vTn = vec3(floor(aQ.z) / 100.0, fract(aQ.z) * 2.5, aQ.w); vS = vec2(t, mix(1.0, 0.80, texture2D(uGM, gUv(aP.xz)).g));`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFlora; varying vec2 vT; varying vec3 vTn; varying vec2 vS;\n' + NOISE_GLSL + CLEAR_GLSL + MIP_GLSL).replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_LIGHT)
        .replace('#include <map_fragment>', `vec4 t4 = texture2D(uFlora, vT); diffuseColor = vec4(t4.rgb * vTn, t4.a * mipBoost(vT, vec2(${FLORA_SIZE.x.toFixed(1)}, ${FLORA_SIZE.y.toFixed(1)}))); if (ign(gl_FragCoord.xy) > clearView(vViewPosition) * 1.02) discard;
          lfAO = vS.y * mix(0.4, 1.0, smoothstep(0.0, 0.6, vS.x)); lfSky = 1.7; lfThin = 0.8; lfGlow = diffuseColor.rgb;`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
      farLit(s);
    };
    m.customProgramCacheKey = () => 'hoa' + this.reach; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }
  private off = new THREE.Vector3(); private eye = new THREE.Vector3(); private whose: unknown = null;
  /** Hoa cỏ của một đảo lẻ, xếp sẵn theo ô ở luồng nền (`bins`: [ô, từ khóm nào, mấy khóm, thấp nhất, cao nhất]); `at`: tâm đảo. */
  hold(b: { herbs: Float32Array; bins: Float32Array } | null, at?: THREE.Vector3) {
    if (at) this.off.copy(at); if (this.whose === b) return; this.whose = b; this.cells.clear(); this.ys.clear(); if (!b) return;
    for (let i = 0; i < b.bins.length; i += 5) { const [k, s, n, y0, y1] = b.bins.subarray(i, i + 5); this.cells.set(k, b.herbs.subarray(s * 8, (s + n) * 8)); this.ys.set(k, [y0, y1]); }
  }
  update(cam: THREE.PerspectiveCamera) {
    if (!this.cells.size) { this.mesh.visible = false; return; }
    this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pv);
    const O = this.off, p = this.eye.copy(cam.position).sub(O), C = this.C, R = Math.ceil(this.reach / C), ci = Math.floor((p.x + 1200) / C), cj = Math.floor((p.z + 1200) / C), A = this.a.array as Float32Array, B = this.b.array as Float32Array; let n = 0;
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      const k = j * 1000 + i, l = this.cells.get(k); if (!l) continue; const y = this.ys.get(k)!, x = i * C - 1200, z = j * C - 1200, dx = Math.max(x - p.x, 0, p.x - x - C), dz = Math.max(z - p.z, 0, p.z - z - C), dy = Math.max(y[0] - p.y, 0, p.y - y[1]); if (dx * dx + dy * dy + dz * dz > this.reach * this.reach) continue;
      this.ball.center.set(x + C / 2, (y[0] + y[1]) / 2, z + C / 2).add(O); this.ball.radius = Math.hypot(C * 0.75, (y[1] - y[0]) / 2) + 0.6; if (!this.frustum.intersectsSphere(this.ball)) continue;
      for (let q = 0; q < l.length && n < this.cap; q += 8, n++) { for (let w = 0; w < 4; w++) { A[n * 4 + w] = l[q + w]; B[n * 4 + w] = l[q + 4 + w]; } A[n * 4] += O.x; A[n * 4 + 2] += O.z; }
    }
    this.n = n; (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = n; this.mesh.visible = n > 0; for (const a of [this.a, this.b]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}
