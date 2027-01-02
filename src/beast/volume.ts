import * as THREE from 'three';
import { SUN_DIR } from '../core/shading';
import type { Hue } from '../core/burst';
import type { Cell } from './plume';

/** Đồ nghề chung để dựng khối của chiêu thức: nhiễu, ánh nắng, kiểu nhoà, kho món dùng lại, đàn khối nhân bản. Muôn thú (`forms.ts`, `darts.ts`) và phe ác (`../ma/volumes.ts`) cùng dùng. */
const V = THREE.Vector3;
export const lin = (c: Hue, k = 1) => new THREE.Color(c[0] * k, c[1] * k, c[2] * k);
export const SUN = `vec3(${SUN_DIR.toArray().map(q => q.toFixed(4)).join(', ')})`;
export const NOISE = `float h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n`;
/** Nhoà pha sẵn: trộn với nền theo độ đặc, chỗ sáng vẫn cộng thêm ánh. */
export const GLOW = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

export interface Live<T> { on: boolean; t: number; life: number; tick: ((o: T, x: number, dt: number) => boolean | void) | null }
/** Lấy một món rảnh; hết thì lấy món sắp tan nhất. */
export function free<T extends Live<T>>(l: T[]) { return l.find(q => !q.on) ?? l.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b)); }

/** Một vật trong đàn: lông, sen, băng, đá, kiếm. `open`: nở tới đâu (sen), cong gập cỡ nào (lông, rắn); `gone`: tan tới đâu; `heat`: sáng rực thêm bao nhiêu. */
export interface Bit extends Live<Bit> { p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; open: number; gone: number; heat: number; seed: number; bend: number; cell: Cell; c: THREE.Color; /** Cách mắt bao xa, để xếp thứ tự vẽ. */ far: number }
export const INST = `attribute vec4 aP, aQ, aS, aE, aC; vec3 turn(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }\n`;
/** Đưa khối về chuẩn: chân ở y = 0, tâm ở giữa, cao đúng 1. */
export function unit(g: THREE.BufferGeometry) { g.computeBoundingBox(); const b = g.boundingBox!, k = 1 / (b.max.y - b.min.y); return g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2).scale(k, k, k); }
export class Herd {
  all: Bit[]; private live: Bit[] = []; mesh: THREE.Mesh; private g: THREE.InstancedBufferGeometry; private A: THREE.InstancedBufferAttribute[];
  constructor(src: THREE.BufferGeometry, mat: THREE.Material, max: number, order = 0) {
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setIndex(src.getIndex()); for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a as THREE.BufferAttribute);
    this.A = ['aP', 'aQ', 'aS', 'aE', 'aC'].map(n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; g.setAttribute(n, a); return a; }); g.instanceCount = 0;
    this.all = Array.from({ length: max }, () => ({ on: false, t: 0, life: 1, tick: null, p: new V(), q: new THREE.Quaternion(), s: new V(1, 1, 1), open: 1, gone: 0, heat: 0, seed: 0, bend: 0, far: 0, cell: [0, 0, 1, 1] as Cell, c: new THREE.Color() }));
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = order;
  }
  take(life: number, c: Hue) { const b = free(this.all); b.on = true; b.t = 0; b.life = life; b.tick = null; b.q.identity(); b.s.setScalar(1); b.open = 1; b.gone = b.heat = b.bend = 0; b.seed = Math.random() * 10; b.c.setRGB(...c); return b; }
  /** Khối đặc thì vẽ từ gần ra xa: chỗ nào khối trước đã che thì card khỏi tô khối sau. Đứng giữa vòng băng nhọn, tô đủ cả chục lớp mất gần nửa khung hình. */
  update(dt: number, eye: THREE.Vector3) {
    const live = this.live; live.length = 0; for (const b of this.all) { if (!b.on) continue; b.t += dt; const x = b.t / b.life; if (x >= 1 || b.tick?.(b, x, dt) === false) { b.on = false; continue; } if (b.gone >= 1 || b.s.y <= 1e-3) continue; live.push(b); } if (live.length > 1 && !(this.mesh.material as THREE.Material).transparent) { for (const b of live) b.far = Math.hypot(b.p.x - eye.x, b.p.z - eye.z); live.sort((a, b) => a.far - b.far); }
    let n = 0; const [P, Q, S, E, C] = this.A.map(a => a.array as Float32Array), atlas = this.mesh.userData.atlas as boolean;
    for (const b of live) { const i = n++ * 4; P[i] = b.p.x; P[i + 1] = b.p.y; P[i + 2] = b.p.z; P[i + 3] = b.s.y; Q[i] = b.q.x; Q[i + 1] = b.q.y; Q[i + 2] = b.q.z; Q[i + 3] = b.q.w; S[i] = b.s.x; S[i + 1] = b.s.z; S[i + 2] = b.open; S[i + 3] = b.gone; E[i] = b.heat; E[i + 1] = b.seed; E[i + 2] = b.bend; E[i + 3] = atlas ? b.c.r + Math.floor(b.c.g * 100) * 10 : 0; if (atlas) C.set(b.cell, i); else { C[i] = b.c.r; C[i + 1] = b.c.g; C[i + 2] = b.c.b; C[i + 3] = 1; } }
    this.g.instanceCount = n; this.mesh.visible = n > 0; if (n) for (const a of this.A) a.needsUpdate = true;
  }
  clear() { for (const b of this.all) b.on = false; this.g.instanceCount = 0; this.mesh.visible = false; }
  carry(d: THREE.Vector3) { for (const b of this.all) if (b.on) b.p.add(d); }
}
/** Lưới kẻ ô `w` × `h`, x từ -1 tới 1, y từ 0 tới 1. */
export const sheet = (w: number, h: number) => { const P: number[] = [], U: number[] = [], I: number[] = []; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) { P.push((i / w) * 2 - 1, j / h, 0); U.push(i / w, j / h); } for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i; I.push(a, a + 1, a + w + 2, a, a + w + 2, a + w + 1); } return { P, U, I }; };
/** Sát ống kính thì tan thành hạt, khỏi che mắt người chơi. */
export const NEAR = 'if (smoothstep(0.9, 3.2, length(vP)) < ign(gl_FragCoord.xy)) discard;';

/** Một khối vẽ riêng từng cái: mai ngọc, sóng vòng, vuốt, chùm đuôi. */
export interface Solid extends Live<Solid> { m: THREE.Mesh; u: Record<string, { value: any }> }
export const solid = (g: THREE.BufferGeometry, n: number, mk: () => THREE.ShaderMaterial, order: number) => Array.from({ length: n }, (): Solid => { const q = mk(), m = new THREE.Mesh(g, q); m.frustumCulled = m.visible = false; m.renderOrder = order; return { on: false, t: 0, life: 1, tick: null, m, u: q.uniforms }; });
export const PLAIN = 'varying vec3 vL, vN, vP; varying vec2 vU; void main(){ vL = position; vU = uv; vN = normalMatrix * normal; vec4 q = modelViewMatrix * vec4(position, 1.0); vP = q.xyz; gl_Position = projectionMatrix * q; }';
