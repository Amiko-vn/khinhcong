import * as THREE from 'three';
import { relief } from '../core/files';
import { ripen } from '../core/larder';
import { uTime } from '../core/shading';
import type { Being } from './being';

const V = THREE.Vector3, A = new V(), B = new V(), H = new V(), D = new V(), E = new V();
/** Mỗi vệt nhớ mấy điểm, sống bao lâu; cùng lúc nhiều nhất mấy vệt. */
const LEN = 90, AGE = 0.23, MAX = 14, ROOT = 0.30, TIP = 0.80;
interface Trail { b: Being | null; /** Từ mới tới cũ: gốc, ngọn (mỗi điểm sáu số) và tuổi. */ p: Float32Array; t: Float32Array; n: number; hand: THREE.Vector3; dir: THREE.Vector3 }

/** Vệt sáng quét theo lưỡi kiếm: dải nét bút của nhát chém, mép ngoài sắc, phía sau tan dần. */
export class Slash {
  readonly group = new THREE.Group(); private list: Trail[] = []; private g = new THREE.BufferGeometry(); private m: THREE.Mesh; private u = { uTime, uMap: { value: null as unknown as THREE.Texture } }; private asked = false;
  /** Màu vệt kiếm của từng người; không ghi thì xanh lam nhạt. */ readonly hue = new Map<Being, readonly [number, number, number]>();
  constructor() {
    const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); t.needsUpdate = true; this.u.uMap.value = t; const I: number[] = [], g = this.g; for (let k = 0; k < MAX; k++) for (let i = 0; i < LEN - 1; i++) { const o = (k * LEN + i) * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    for (const [n, w] of [['position', 3], ['aS', 3], ['aH', 3]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(MAX * LEN * 2 * w), w).setUsage(THREE.DynamicDrawUsage)); g.setIndex(I);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'attribute vec3 aS, aH; varying vec3 vS, vH; void main(){ vS = aS; vH = aH; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uMap; uniform float uTime; varying vec3 vS, vH;
void main(){ float x = clamp(vS.x, 0.0, 1.0), y = vS.y; float l = texture2D(uMap, vec2(0.93 - x * 0.62, 0.5 + (1.0 - y) * 0.30)).r, q = texture2D(uMap, vec2(0.80 - x * 0.45, 0.5 - (1.0 - y) * 0.26 + 0.02 * sin(uTime * 9.0 + vS.z))).r;
  float edge = smoothstep(0.78, 0.965, y) * smoothstep(1.0, 0.985, y), k = pow(1.0 - x, 1.5) * smoothstep(0.0, 0.10, x + 0.01) * smoothstep(0.0, 0.30, y), a = (l * 0.70 + q * 0.45 + y * y * 0.20) * k;
  gl_FragColor = vec4(vH * a * 0.85 + (vH * 0.35 + 0.45) * edge * k * 1.05, min(0.55, a * 0.45 + edge * k * 0.35)); }` })); this.m.frustumCulled = false; this.m.renderOrder = 9; this.m.visible = false; g.setDrawRange(0, 0); this.group.add(this.m);
    for (let i = 0; i < MAX; i++) this.list.push({ b: null, p: new Float32Array(LEN * 6), t: new Float32Array(LEN), n: 0, hand: new V(), dir: new V() });
  }
  /** Tải tranh nét bút; chưa có thì vệt chỉ là một đường sáng mảnh. */
  async load() { if (this.asked) return; this.asked = true; try { const t = await relief('ma/phep/vet.avif'); t.anisotropy = 4; const c = this.m.clone(); c.material = (this.m.material as THREE.ShaderMaterial).clone(); (c.material as THREE.ShaderMaterial).uniforms.uMap.value = t; await ripen(c); this.u.uMap.value = t; } catch (e) { this.asked = false; console.warn('Không tải được nét kiếm', e); } }
  private push(q: Trail, hand: THREE.Vector3, dir: THREE.Vector3, g: number, age: number) { const n = Math.min(LEN - 1, q.n); q.p.copyWithin(6, 0, n * 6); q.t.copyWithin(1, 0, n); A.copy(hand).addScaledVector(dir, ROOT * g).toArray(q.p, 0); B.copy(hand).addScaledVector(dir, TIP * 1.06 * g).toArray(q.p, 3); q.t[0] = age; q.n = n + 1; }
  update(dt: number, all: readonly Being[]) {
    for (const b of all) if (b.trail > 0 && b.thing === 'kiem' && b.a.seen && b.a.d < 120 && !this.list.some(q => q.b === b)) { const q = this.list.find(q => !q.b); if (q) { q.b = b; q.n = 0; } }
    const P = this.g.getAttribute('position') as THREE.BufferAttribute, S = this.g.getAttribute('aS') as THREE.BufferAttribute, C = this.g.getAttribute('aH') as THREE.BufferAttribute; let any = 0;
    this.list.forEach((q, k) => {
      const b = q.b, o = k * LEN * 2; if (b) {
        for (let i = 0; i < q.n; i++) q.t[i] += dt; while (q.n && q.t[q.n - 1] > AGE) q.n--; const g = b.grow; H.copy(b.b.fist[1]).multiplyScalar(g).add(b.m.pos); D.copy(b.b.blade);
        if (b.trail > 0 && b.thing === 'kiem') { // chém nhanh thì giữa hai khung hình lưỡi kiếm đi cả một quãng: chêm thêm điểm cho cung tròn trịa
          if (q.n) { const a = q.dir.angleTo(D), n = Math.min(16, Math.max(1, Math.ceil(Math.max(a / 0.09, q.hand.distanceTo(H) / 0.12)))); for (let i = 1; i <= n; i++) { const u = i / n; E.copy(q.dir).lerp(D, u).normalize(); if (a > 0.3) E.copy(q.dir).multiplyScalar(Math.sin((1 - u) * a)).addScaledVector(D, Math.sin(u * a)).normalize(); this.push(q, A2.lerpVectors(q.hand, H, u), E, g, dt * (1 - u)); } } else this.push(q, H, D, g, 0); }
        q.hand.copy(H); q.dir.copy(D); if (b.trail <= 0 && !q.n) q.b = null;
      }
      const c = (b && this.hue.get(b)) || PALE; for (let i = 0; i < LEN; i++) { const j = Math.min(i, Math.max(0, q.n - 1)), on = q.n > 1, x = i < q.n ? q.t[j] / AGE : 1; for (const s of [0, 1]) { const w = o + i * 2 + s; if (on) P.setXYZ(w, q.p[j * 6 + s * 3], q.p[j * 6 + s * 3 + 1], q.p[j * 6 + s * 3 + 2]); else P.setXYZ(w, 0, -900, 0); S.setXYZ(w, x, s, k * 1.7); C.setXYZ(w, c[0], c[1], c[2]); } if (!on) break; } if (q.n > 1) any = Math.max(any, k + 1); else for (let i = 0; i < LEN * 2; i++) P.setY(o + i, -900);
    });
    this.m.visible = any > 0; this.g.setDrawRange(0, any * (LEN - 1) * 6); if (any) for (const a of [P, S, C]) { a.clearUpdateRanges(); a.addUpdateRange(0, any * LEN * 2 * 3); a.needsUpdate = true; }
  }
}
const A2 = new V(), PALE: readonly [number, number, number] = [0.42, 0.66, 0.98];
