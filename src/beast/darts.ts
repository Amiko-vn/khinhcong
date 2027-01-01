import * as THREE from 'three';
import type { Hue } from '../core/burst';
import { uTime } from '../core/shading';
import { ripen } from '../core/larder';
import { image, shape } from './art';

/** Đạn của muôn thú, mỗi loại là một khối thật có linh hoả bọc quanh. */
export type Dart = 'lua' | 'thuy' | 'ma' | 'ho' | 'doc' | 'bao' | 'sao' | 'gio';
/** `size`: dài mấy mét; `body`, `rim`: linh quang trong thân và ở viền; `sway`: thân uốn cỡ nào, kiểu nào (biên độ, sóng mỗi chiều dài, nhịp); `roll`: xoay quanh hướng bay, radian mỗi giây; `wake`: đuôi khí dài, rộng mấy mét; `fade`: từ phần nào của thân thì tan thành khí; `tail`: độ đậm của đuôi khí. */
interface Spec { size: number; body: Hue; rim: Hue; eye?: Hue; sway: [number, number, number]; roll?: number; wake: [number, number]; fade: number; tail?: number; scale?: number }
const SPEC: Record<Dart, Spec> = {
  ma: { size: 3.3, body: [0.16, 0.85, 1.25], rim: [0.20, 1.05, 1.40], eye: [2.4, 2.6, 1.6], sway: [0.03, 5, 13], wake: [4.8, 0.62], fade: 0.62 },
  ho: { size: 2.7, body: [1.30, 0.40, 0.16], rim: [1.45, 0.52, 0.20], eye: [2.6, 1.9, 0.7], sway: [0.05, 5, 11], wake: [3.9, 0.55], fade: 0.62 },
  thuy: { size: 5.6, body: [0.10, 0.72, 0.85], rim: [0.25, 1.05, 1.15], eye: [2.4, 1.6, 0.5], sway: [0.085, 9, 10], wake: [5.2, 0.55], fade: 0.74, scale: 46 },
  doc: { size: 4.4, body: [0.16, 0.78, 0.26], rim: [0.45, 1.25, 0.40], eye: [2.2, 2.4, 0.6], sway: [0.095, 10, 12], wake: [3.8, 0.42], fade: 0.74, scale: 52 },
  lua: { size: 2.5, body: [1.50, 0.52, 0.10], rim: [1.55, 0.62, 0.14], sway: [0.02, 5, 9], roll: 5, wake: [3.6, 0.42], fade: 0.55, tail: 1.1 },
  sao: { size: 2.0, body: [0.45, 1.05, 1.45], rim: [0.55, 1.30, 1.65], sway: [0, 0, 0], roll: 3.5, wake: [5.4, 0.40], fade: 2, tail: 1.1 },
  bao: { size: 1.25, body: [0.50, 0.95, 0.30], rim: [1.05, 1.45, 0.60], sway: [0, 0, 0], roll: 1.4, wake: [1.8, 0.45], fade: 2, tail: 0.6 },
  gio: { size: 1.7, body: [1.20, 0.50, 0.72], rim: [1.25, 0.80, 0.95], sway: [0, 0, 0], roll: 7, wake: [4.4, 0.62], fade: 2, tail: 0.8 },
};
const ALL = Object.keys(SPEC) as Dart[], MAX = 44;
const NOISE = `float h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }\n`;
/** Khung bay: Z theo hướng bay, Y ngửa lên trời. `aP`: chỗ, cỡ; `aD`: hướng, độ rõ. */
const FRAME = 'attribute vec4 aP, aD; mat3 frame(float roll){ vec3 z = aD.xyz, x = normalize(abs(z.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : cross(vec3(0.0, 1.0, 0.0), z)), y = cross(z, x); float c = cos(roll), s = sin(roll); return mat3(x * c + y * s, y * c - x * s, z); }\n';
const GLOW = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

/** Gom đỉnh rời thành lưới: `l`: độ sáng, `s`: phần thân tính từ mũi, `w`: 0 da, 0.5 ống thân, 1 mắt. */
function mesh(P: number[], L: number[], S: number[], I: number[]) { const g = new THREE.BufferGeometry(), n = P.length / 3, W = new Float32Array(n * 4); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const N = g.getAttribute('normal'); for (let i = 0; i < n; i++) W.set([N.getX(i), N.getY(i), N.getZ(i), 0], i * 4); g.setAttribute('normal', new THREE.BufferAttribute(W, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => (i % 2 ? S : L)[i >> 1]), 2)); return g; }
/** Hoả vũ: mũi lông lửa có sống dày, mép xẻ răng như lông cháy, dài 1. */
function flare() {
  const P: number[] = [], L: number[] = [], S: number[] = [], I: number[] = [], N = 30, K = 8; for (let j = 0; j <= N; j++) { const s = j / N, w = 0.13 * Math.sin(Math.PI * Math.min(1, 0.06 + s * 0.94) ** 0.62) * (1 - 0.34 * ((j % 3) / 2) * s), h = 0.035 * (1 - s * 0.8); for (let i = 0; i < K; i++) { const a = (i / K) * 6.2832, c = Math.cos(a), q = Math.sin(a), edge = Math.abs(c) ** 3; P.push(Math.sign(c) * Math.abs(c) ** 1.6 * w, q * h * (1 - 0.6 * edge) - 0.05 * s * s, 0.32 - s); L.push(0.25 + 0.75 * (1 - edge) * (1 - s * 0.5)); S.push(s); } if (j < N) for (let i = 0; i < K; i++) { const a = j * K + i, b = j * K + ((i + 1) % K); I.push(a, a + K, b, b, a + K, b + K); } }
  return mesh(P, L, S, I);
}
/** Sao trời: sáu cánh nhọn, cánh trước và cánh sau dài, khía sâu ở giữa. */
function star() {
  const P: number[] = [], L: number[] = [], S: number[] = [], I: number[] = [], A = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], R = [0.34, 0.34, 0.34, 0.34, 0.5, 0.62];
  for (const x of [0, 1]) for (const y of [2, 3]) for (const z of [4, 5]) { const t = [x, y, z].map(i => A[i].map(q => q * R[i])), m = [0, 1, 2].map(k => (A[x][k] + A[y][k] + A[z][k]) * 0.085), ok = (x === 0 ? 1 : -1) * (y === 2 ? 1 : -1) * (z === 4 ? 1 : -1) > 0; for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const e = [0, 1, 2].map(k => (Math.sign(t[a][k]) + Math.sign(t[b][k])) * 0.062); for (const [f, h] of [[t[a], e], [e, t[b]]]) { const o = P.length / 3; for (const q of ok ? [f, h, m] : [h, f, m]) { P.push(...q); L.push(q === m ? 0.75 : q === e ? 0.55 : 1); S.push(0.3); } I.push(o, o + 1, o + 2); } } }
  return mesh(P, L, S, I);
}
/** Bào tử linh chi: nhân tròn, tua mảnh toả khắp bốn phía, đầu tua nở chùm. */
function spore() {
  const P: number[] = [], L: number[] = [], S: number[] = [], I: number[] = [], core = new THREE.IcosahedronGeometry(0.17, 2), p = core.getAttribute('position'); for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); L.push(0.45); S.push(0); I.push(i); }
  for (let i = 0; i < 46; i++) { const y = 1 - (2 * (i + 0.5)) / 46, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), u = new THREE.Vector3(0.3, 1, 0.2).cross(d).normalize(), v = d.clone().cross(u), R = 0.42 + 0.08 * Math.sin(i * 7.1), put = (q: THREE.Vector3, l: number) => { P.push(q.x, q.y, q.z); L.push(l); S.push(0.5); return P.length / 3 - 1; }, at = (k: number, x: number, z: number) => d.clone().multiplyScalar(k).addScaledVector(u, x).addScaledVector(v, z); const b = [0, 1, 2].map(j => put(at(0.15, Math.cos(j * 2.094) * 0.014, Math.sin(j * 2.094) * 0.014), 0.3)), t = put(at(R, 0, 0), 1); for (let j = 0; j < 3; j++) I.push(b[j], b[(j + 1) % 3], t); for (let j = 0; j < 4; j++) { const w = j * 1.5708 + i, o = at(R + 0.045, Math.cos(w) * 0.055, Math.sin(w) * 0.055), q = at(R + 0.03, Math.cos(w + 0.5) * 0.03, Math.sin(w + 0.5) * 0.03); I.push(t, put(o, 1), put(q, 0.8)); } }
  return mesh(P, L, S, I);
}
/** Chùm hoa đào: ba bông năm cánh cong, xoay lệch nhau. */
function blossom() {
  const P: number[] = [], L: number[] = [], S: number[] = [], I: number[] = []; [[0, 0, 0.16, 0.44], [0.16, 0.13, -0.10, 0.32], [-0.15, -0.12, -0.20, 0.34]].forEach(([x, y, z, R], f) => { for (let k = 0; k < 5; k++) { const a = k * 1.2566 + f * 0.5, o = P.length / 3; for (let j = 0; j <= 5; j++) for (let i = 0; i <= 4; i++) { const s = j / 5, u = i / 4 - 0.5, w = R * 0.62 * Math.sin(Math.PI * (0.10 + 0.78 * s)) ** 0.8, notch = s > 0.9 ? 0.10 * (1 - Math.abs(u) * 3.4) * R : 0, r = R * (0.10 + 0.9 * s) - notch, h = R * (0.40 * s * (1 - s) * 1.6 + 0.20 * s * s - u * u * 0.5); P.push(x + Math.cos(a) * r - Math.sin(a) * u * 2 * w * 0.62, y + Math.sin(a) * r + Math.cos(a) * u * 2 * w * 0.62, z + h); L.push(0.30 + 0.55 * s * s + 0.25 * Math.abs(u)); S.push(0.2); } for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) { const q = o + j * 5 + i; I.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); } } });
  return mesh(P, L, S, I);
}
const MAKE: Record<Dart, () => THREE.BufferGeometry | Promise<THREE.BufferGeometry>> = { ma: () => shape('dan-ho.bin'), ho: () => shape('dan-ly.bin'), thuy: () => shape('dan-rong.bin'), doc: () => shape('dan-xa.bin'), lua: flare, sao: star, bao: spore, gio: blossom };
/** Ống khí bọc ngoài: hai lớp lồng nhau. `position`: (góc, dọc thân 0..1, lớp). */
function wakeGeo() { const P: number[] = [], I: number[] = [], K = 12, N = 12; for (let l = 0; l < 2; l++) { const o = P.length / 3; for (let j = 0; j <= N; j++) for (let i = 0; i <= K; i++) P.push(i / K, j / N, l); for (let j = 0; j < N; j++) for (let i = 0; i < K; i++) { const a = o + j * (K + 1) + i; I.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; }

interface Pack { m: THREE.Mesh; g: THREE.InstancedBufferGeometry; P: THREE.InstancedBufferAttribute; D: THREE.InstancedBufferAttribute; n: number }
const pack = (src: THREE.BufferGeometry, mat: THREE.Material, max: number, order: number): Pack => { const g = new THREE.InstancedBufferGeometry(); for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]); if (src.attributes.normal) g.setAttribute('aN', src.attributes.normal); g.setIndex(src.index); const P = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), D = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', P); g.setAttribute('aD', D); g.instanceCount = 0; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; return { m, g, P, D, n: 0 }; };

export class Darts {
  readonly group = new THREE.Group(); private body = new Map<Dart, Pack>(); private wake: (Pack & { W: THREE.InstancedBufferAttribute; C: THREE.InstancedBufferAttribute }) | null = null; private job: Promise<void> | null = null;
  has(k: string) { return !!this.wake && this.body.has(k as Dart); }
  load() { return this.job ??= this.bring().catch(e => { this.job = null; console.warn('Chưa dựng được đạn của muôn thú', e); }); }
  private async bring() {
    const map = await image('ma/phep/soi-gio.avif', false); map.wrapS = map.wrapT = THREE.RepeatWrapping; const warm = async (p: Pack) => { p.g.instanceCount = 1; await ripen(p.m); p.g.instanceCount = 0; p.m.visible = false; this.group.add(p.m); };
    const w = pack(wakeGeo(), new THREE.ShaderMaterial({ ...GLOW, side: THREE.DoubleSide, depthWrite: false, uniforms: { uTime, uMap: { value: map } },
      vertexShader: `${FRAME} attribute vec4 aW, aC; uniform float uTime; varying vec3 vT, vN, vP, vC; varying vec2 vO; ${NOISE} void main(){ float a = position.x * 6.283185, s = position.y, l = position.z, sd = float(gl_InstanceID) * 2.1; mat3 F = frame(uTime * (3.0 - 1.4 * l) + sd); vec3 e = vec3(cos(a), sin(a), 0.0);
        float r = aW.y * mix(1.0, 0.62, l) * pow(clamp(s / 0.16, 0.0, 1.0), 0.55) * pow(clamp(1.0 - s, 0.0, 1.0), 0.75) * (0.72 + 0.62 * n3(vec3(e.xy * 1.7, s * 5.0 - uTime * 7.0 + sd))); vec2 w = vec2(sin(s * 7.0 - uTime * 9.0 + sd), cos(s * 6.0 - uTime * 7.5 + sd)) * s * s * aW.y * 0.9;
        vec4 q = viewMatrix * vec4(aP.xyz + F * (e * r) + frame(0.0) * vec3(w, aW.x * (aW.w - s * mix(1.0, 1.25, l)) * (0.3 + 0.7 * aP.w)), 1.0); vT = vec3(position.x, s, l); vN = mat3(viewMatrix) * (F * e); vP = q.xyz; vC = aC.rgb; vO = vec2(aD.w * aC.a, sd); gl_Position = projectionMatrix * q; }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uTime; varying vec3 vT, vN, vP, vC; varying vec2 vO; void main(){ float s = vT.y; vec3 t = texture2D(uMap, vec2(s * 0.75 - uTime * (1.5 + vT.z * 0.6) + vO.y, vT.x + s * 0.5 + vT.z * 0.37)).rgb; float l = max(t.r, max(t.g, t.b)), f = abs(dot(normalize(vN), normalize(vP))), k = vO.x * smoothstep(0.0, 0.14, s) * pow(clamp(1.0 - s, 0.0, 1.0), 1.1) * smoothstep(0.02, 0.30 + 0.5 * s, l - s * 0.16) * smoothstep(0.0, 0.45, f) * smoothstep(1.5, 5.0, length(vP)); if (k < 0.004) discard; vec3 c = vC * (0.20 + 0.95 * l * l) + vec3(0.35) * pow(l, 6.0) * (1.0 - s); float o = clamp(0.20 + 0.55 * l, 0.0, 0.8) * k; gl_FragColor = vec4(c * o * 1.15, o * 0.75); }` }), MAX * 2, 10.2);
    const W = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 8), 4).setUsage(THREE.DynamicDrawUsage), C = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 8), 4).setUsage(THREE.DynamicDrawUsage); w.g.setAttribute('aW', W); w.g.setAttribute('aC', C); await warm(w);
    for (const k of ALL) { const S = SPEC[k], v3 = (c: Hue) => ({ value: new THREE.Color(...c) }), beast = !!S.eye, p = pack(await MAKE[k](), new THREE.ShaderMaterial({ ...GLOW, side: beast ? THREE.FrontSide : THREE.DoubleSide, depthWrite: true, uniforms: { uTime, uB: v3(S.body), uR: v3(S.rim), uE: v3(S.eye ?? [0, 0, 0]), uS: { value: new THREE.Vector4(...S.sway, S.roll ?? 0) }, uF: { value: new THREE.Vector3(S.fade, S.scale ?? 0, S.size) } },
      vertexShader: `${FRAME} attribute vec4 aN; uniform float uTime; uniform vec4 uS; uniform vec3 uF; varying vec3 vL, vN, vP; varying vec4 vI; void main(){ vec3 p = position; float b = max(0.0, 0.02 - p.z), a = b * uS.y - uTime * uS.z + float(gl_InstanceID) * 1.3; float grow = smoothstep(0.0, 0.35, b) * uS.x; p.x += sin(a) * grow; p.y += cos(a * 0.8 + 1.0) * grow * 0.75; mat3 F = frame(uTime * uS.w + (uS.w > 0.0 ? float(gl_InstanceID) * 1.7 : 0.0)); vec4 q = viewMatrix * vec4(aP.xyz + F * p * (uF.z * aP.w), 1.0); vL = position; vN = mat3(viewMatrix) * (F * aN.xyz); vP = q.xyz; vI = vec4(uv, aN.w, aD.w); gl_Position = projectionMatrix * q; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uB, uR, uE, uF; varying vec3 vL, vN, vP; varying vec4 vI; ${NOISE} void main(){ float s = vI.y, kind = vI.z, l = vI.x, g = n3(vec3(vL.xy * 16.0, vL.z * 9.0 + uTime * 5.0)), fade = uF.x > 1.0 ? 0.0 : smoothstep(uF.x, 1.0, s), near = smoothstep(1.5, 5.0, length(vP)); if (g * 0.9 + 0.12 < fade * 1.05 || vI.w * near < g * 0.5) discard; vec3 N = normalize(vN), E = normalize(-vP); float d = dot(N, E), f = clamp(1.0 - abs(d), 0.0, 1.0), up = 0.5 + 0.5 * dot(N, normalize(mat3(viewMatrix) * vec3(0.3, 1.0, 0.2)));
        if (kind > 0.9) { gl_FragColor = vec4(uE * (0.7 + 0.5 * (1.0 - f)), 1.0) * vI.w; return; }
        if (kind > 0.4) { vec2 q = vec2(l * 9.0, s * uF.y); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 c = fract(q) - vec2(0.5, 0.15); float r = length(c * vec2(1.0, 0.85)); l = 0.20 + 0.55 * smoothstep(0.62, 0.30, r) * smoothstep(0.0, 0.5, r) + 0.35 * smoothstep(0.10, 0.0, abs(r - 0.56)); }
        else l = ${beast ? 'pow(l, 0.55)' : 'l'}; float q2 = n3(vec3(vL.xy * 34.0, vL.z * 14.0 + uTime * 7.0)); vec3 c = uB * (0.45 + 0.9 * g * q2 + 0.25 * q2) * (0.04 + ${beast ? '0.95' : '1.05'} * l * l) * (0.35 + 0.85 * up) + uR * (pow(f, 2.6) * (0.55 + 0.7 * q2) + fade * 0.6 * g + 0.10 * smoothstep(0.62, 0.85, q2)) + uR * smoothstep(0.16, 0.0, g * 0.9 + 0.12 - fade * 1.05) * step(0.001, fade) * 0.9${beast ? '' : ' + vec3(0.30) * pow(l, 4.0)'}; float o = vI.w * (0.90 - 0.45 * fade); gl_FragColor = vec4(c * o, o); }` }), MAX, 10); await warm(p); this.body.set(k, p); }
    this.wake = { ...w, W, C };
  }
  /** Đặt một viên cho khung hình này: `p` là ngực, `d` hướng bay, `size` phần cỡ, `a` độ rõ. */
  put(kind: Dart, p: THREE.Vector3, d: THREE.Vector3, size: number, a: number) {
    const b = this.body.get(kind), w = this.wake, S = SPEC[kind], l = d.length() || 1; if (!b || !w || a < 0.01 || b.n >= MAX) return; b.P.setXYZW(b.n, p.x, p.y, p.z, size); b.D.setXYZW(b.n, d.x / l, d.y / l, d.z / l, a); b.n++;
    if (w.n >= MAX * 2) return; w.P.setXYZW(w.n, p.x, p.y, p.z, size); w.D.setXYZW(w.n, d.x / l, d.y / l, d.z / l, a); w.W.setXYZW(w.n, S.wake[0], S.wake[1] * size, 0, S.eye ? (S.scale ? -0.02 : 0.02) : 0.20); w.C.setXYZW(w.n, S.rim[0], S.rim[1], S.rim[2], S.tail ?? 0.9); w.n++;
  }
  update() { const w = this.wake; if (!w) return; for (const p of this.body.values()) { p.g.instanceCount = p.n; p.m.visible = p.n > 0; if (p.n) p.P.needsUpdate = p.D.needsUpdate = true; p.n = 0; } w.g.instanceCount = w.n; w.m.visible = w.n > 0; if (w.n) w.P.needsUpdate = w.D.needsUpdate = w.W.needsUpdate = w.C.needsUpdate = true; w.n = 0; }
}
