import * as THREE from 'three';
import { clamp } from '../core/noise';
import { floatTop, type Float } from './lands';

/** Bản đồ mặt đất dùng chung cho CPU (đặt cây) và GPU (cỏ, địa hình): mỗi ô 1 m. */
export const GX = -1028, GZ = -1024, GW = 2048, GH = 2048;
export interface Patch { cx: number; cz: number; half: number; cell: number; n: number; H: Float32Array }

export class Ground {
  h = new Float32Array(GW * GH).fill(-30);
  /** R: mật độ cỏ, G: bóng tán cây, B: đường đất, A: độ ẩm (cỏ non hay cỏ úa). */
  mask = new Uint8Array(GW * GH * 4);
  /** Cánh hoa, lá rụng quanh gốc cây: rgb là màu, a là độ dày. */
  fall = new Uint8Array(GW * GH * 4);
  private fallW = new Float32Array(GW * GH);
  hTex!: THREE.DataTexture; mTex!: THREE.DataTexture; fTex!: THREE.DataTexture;

  /** Đáy biển quanh các đảo, mỗi điểm 2 m, để tô nước nông và bọt sóng; không tính đảo treo. */
  depth = new Uint8Array((GW / 2) * (GH / 2));

  constructor(patches: Patch[], floats: Float[] = []) {
    for (const p of patches) {
      const i0 = Math.max(0, Math.ceil(p.cx - p.half - GX)), i1 = Math.min(GW - 1, Math.floor(p.cx + p.half - GX));
      const j0 = Math.max(0, Math.ceil(p.cz - p.half - GZ)), j1 = Math.min(GH - 1, Math.floor(p.cz + p.half - GZ));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const y = onPatch(p, GX + i, GZ + j), k = j * GW + i;
        if (y > this.h[k]) this.h[k] = y;
      }
    }
    for (let j = 0; j < GH / 2; j++) for (let i = 0; i < GW / 2; i++) this.depth[(j * GW) / 2 + i] = clamp((this.h[j * 2 * GW + i * 2] + 28) * 8.5, 0, 255);
    for (const f of floats) { const R = Math.ceil(f.R * 1.35), ci = Math.round(f.x - GX), cj = Math.round(f.z - GZ); for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) { const y = floatTop(f, GX + i, GZ + j), k = j * GW + i; if (y > this.h[k]) this.h[k] = y; } }
  }
  idx(x: number, z: number) { return clamp(Math.round(z - GZ), 0, GH - 1) * GW + clamp(Math.round(x - GX), 0, GW - 1); }
  /** Độ cao nội suy, khớp với cách đọc trong shader cỏ. */
  height(x: number, z: number) {
    const u = clamp(x - GX, 0, GW - 1.001), v = clamp(z - GZ, 0, GH - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * GW + i, h = this.h;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + GW] * (1 - a) + h[k + GW + 1] * a) * b;
  }
  slope(x: number, z: number, d = 1.5) { return Math.hypot(this.height(x + d, z) - this.height(x - d, z), this.height(x, z + d) - this.height(x, z - d)) / (2 * d); }
  normal(x: number, z: number, out = new THREE.Vector3()) { return out.set(this.height(x - 1, z) - this.height(x + 1, z), 2, this.height(x, z - 1) - this.height(x, z + 1)).normalize(); }

  /** Bóng mát dưới tán, cộng dồn tối đa. */
  shade(x: number, z: number, r: number, k: number) {
    this.splat(x, z, r, (i, f) => { const m = this.mask, a = i * 4 + 1; m[a] = Math.max(m[a], k * f * 255); });
  }
  petals(x: number, z: number, r: number, c: THREE.Color, k: number) {
    this.splat(x, z, r, (i, f) => {
      const w = f * k, t = this.fallW[i] + w, o = i * 4, q = this.fall;
      q[o] = (q[o] * this.fallW[i] + c.r * 255 * w) / t; q[o + 1] = (q[o + 1] * this.fallW[i] + c.g * 255 * w) / t; q[o + 2] = (q[o + 2] * this.fallW[i] + c.b * 255 * w) / t;
      q[o + 3] = Math.min(255, Math.max(q[o + 3], w * 255)); this.fallW[i] = t;
    });
  }
  private splat(x: number, z: number, r: number, f: (i: number, k: number) => void) {
    const R = Math.ceil(r), ci = Math.round(x - GX), cj = Math.round(z - GZ);
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      if (i < 0 || j < 0 || i >= GW || j >= GH) continue;
      const d = Math.hypot(GX + i - x, GZ + j - z) / r; if (d < 1) f(j * GW + i, 1 - d * d);
    }
  }
  upload() {
    const mk = (d: Float32Array | Uint8Array, f: THREE.PixelFormat, t: THREE.TextureDataType, lin: boolean) => {
      const x = new THREE.DataTexture(d as any, GW, GH, f, t); x.magFilter = x.minFilter = lin ? THREE.LinearFilter : THREE.NearestFilter; x.needsUpdate = true; return x;
    };
    this.hTex = mk(this.h, THREE.RedFormat, THREE.FloatType, false);
    this.mTex = mk(this.mask, THREE.RGBAFormat, THREE.UnsignedByteType, true);
    this.fTex = mk(this.fall, THREE.RGBAFormat, THREE.UnsignedByteType, true);
  }
}

/** Độ cao đúng trên tam giác của lưới địa hình (cùng cách chọn đường chéo với `patch`). */
function onPatch(p: Patch, x: number, z: number) {
  const u = clamp((x - p.cx + p.half) / p.cell, 0, p.n - 1.001), v = clamp((z - p.cz + p.half) / p.cell, 0, p.n - 1.001);
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * p.n + i, H = p.H, A = H[k], B = H[k + 1], C = H[k + p.n], D = H[k + p.n + 1];
  if (Math.abs(A - D) < Math.abs(B - C)) return a > b ? A + (B - A) * a + (D - B) * b : A + (D - C) * a + (C - A) * b;
  return a + b < 1 ? A + (B - A) * a + (C - A) * b : D + (C - D) * (1 - a) + (B - D) * (1 - b);
}

/** Đọc bản đồ mặt đất trong shader. */
export const GROUND_GLSL = /* glsl */ `
uniform highp sampler2D uGH; uniform sampler2D uGM, uGF;
const vec2 G0 = vec2(${GX.toFixed(1)}, ${GZ.toFixed(1)}), GS = vec2(${GW.toFixed(1)}, ${GH.toFixed(1)});
vec2 gUv(vec2 p){ return (p - G0 + 0.5) / GS; }
float gHeight(vec2 p){
  vec2 q = clamp(p - G0, vec2(0.0), GS - 1.01); ivec2 i = ivec2(q); vec2 f = q - vec2(i);
  float a = texelFetch(uGH, i, 0).r, b = texelFetch(uGH, i + ivec2(1, 0), 0).r, c = texelFetch(uGH, i + ivec2(0, 1), 0).r, d = texelFetch(uGH, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
vec4 gHeightN(vec2 p){
  vec2 q = clamp(p - G0, vec2(0.0), GS - 1.01); ivec2 i = ivec2(q); vec2 f = q - vec2(i);
  float a = texelFetch(uGH, i, 0).r, b = texelFetch(uGH, i + ivec2(1, 0), 0).r, c = texelFetch(uGH, i + ivec2(0, 1), 0).r, d = texelFetch(uGH, i + ivec2(1, 1), 0).r;
  return vec4(normalize(vec3(a - b + c - d, 2.0, a - c + b - d)), mix(mix(a, b, f.x), mix(c, d, f.x), f.y));
}`;
