import * as THREE from 'three';
import { uTime } from '../../core/shading';
import { mix } from '../../core/noise';
import type { Theme } from './regions';

/** Không khí từng miền: `tone` nhân vào màu cả khung hình, `wash` kéo màu về đơn sắc bao nhiêu, `sun` nắng còn mấy phần; hạt bay: số phần đang hiện, cỡ, màu, vận tốc trôi, độ lượn, độ sáng. */
interface Air { tone: [number, number, number]; wash: number; sun: number; motes: number; size: number; hue: [number, number, number]; drift: [number, number, number]; sway: number; glow: number }
/** Không khí: các miền lớn, và các kiểu đảo lẻ có nét riêng. */
export type Mood = Theme | 'truc' | 'dao' | 'phong' | 'hanh' | 'hoa' | 'tuyet' | 'cot' | 'kiem' | 'tich' | 'loi' | 'sa' | 'bach';
export const AIR: Record<Mood, Air> = {
  huyet: { tone: [1.42, 0.83, 0.73], wash: 0.26, sun: 0.72, motes: 0.75, size: 0.045, hue: [3.4, 0.85, 0.16], drift: [0.7, 1.9, 0.3], sway: 0.9, glow: 1 },
  minh: { tone: [0.74, 0.94, 0.86], wash: 0.50, sun: 0.66, motes: 0.32, size: 0.085, hue: [0.35, 1.9, 1.25], drift: [0.15, 0.22, 0.1], sway: 1.8, glow: 1 },
  bang: { tone: [0.88, 0.97, 1.12], wash: 0.16, sun: 0.86, motes: 1, size: 0.042, hue: [0.92, 0.97, 1.05], drift: [2.6, -2.1, 1.4], sway: 0.8, glow: 0 },
  chien: { tone: [1.10, 0.95, 0.74], wash: 0.20, sun: 1, motes: 0.9, size: 0.03, hue: [0.95, 0.74, 0.46], drift: [7.5, 0.1, 2.4], sway: 0.5, glow: 0 },
  thien: { tone: [1.05, 1.02, 0.97], wash: 0, sun: 1.06, motes: 0.4, size: 0.05, hue: [2.2, 1.7, 0.75], drift: [0.35, 0.25, 0.2], sway: 1.2, glow: 1 },
  tri: { tone: [1.04, 1.01, 1.0], wash: 0, sun: 1.02, motes: 0.42, size: 0.05, hue: [0.96, 0.55, 0.63], drift: [1.0, -0.6, 0.45], sway: 1.8, glow: 0 },
  moc: { tone: [0.96, 1.03, 0.92], wash: 0.02, sun: 0.97, motes: 0.55, size: 0.055, hue: [1.25, 1.85, 0.45], drift: [0.2, 0.32, 0.12], sway: 2.0, glow: 1 },
  hai: { tone: [0.82, 1.0, 1.12], wash: 0.08, sun: 0.9, motes: 0.6, size: 0.05, hue: [0.55, 1.6, 2.0], drift: [0.12, 1.15, 0.08], sway: 1.1, glow: 1 },
  truc: { tone: [0.93, 1.02, 0.95], wash: 0.03, sun: 0.94, motes: 0.16, size: 0.05, hue: [0.42, 0.50, 0.14], drift: [0.9, -0.8, 0.4], sway: 1.6, glow: 0 },
  dao: { tone: [1.03, 0.99, 1.0], wash: 0, sun: 1, motes: 0.5, size: 0.052, hue: [0.95, 0.52, 0.60], drift: [1.2, -0.75, 0.5], sway: 1.7, glow: 0 },
  phong: { tone: [1.05, 0.98, 0.93], wash: 0, sun: 1, motes: 0.34, size: 0.062, hue: [0.80, 0.17, 0.05], drift: [1.3, -1.0, 0.6], sway: 1.9, glow: 0 },
  hanh: { tone: [1.05, 1.0, 0.92], wash: 0, sun: 1, motes: 0.42, size: 0.058, hue: [0.98, 0.66, 0.10], drift: [0.9, -0.9, 0.5], sway: 1.9, glow: 0 },
  hoa: { tone: [1.18, 0.93, 0.85], wash: 0.10, sun: 0.86, motes: 0.55, size: 0.045, hue: [3.4, 0.85, 0.16], drift: [0.7, 1.9, 0.3], sway: 0.9, glow: 1 },
  tuyet: { tone: [0.94, 0.99, 1.07], wash: 0.07, sun: 0.94, motes: 0.85, size: 0.042, hue: [0.92, 0.97, 1.05], drift: [1.8, -1.9, 1.0], sway: 0.9, glow: 0 },
  cot: { tone: [0.86, 0.96, 0.90], wash: 0.28, sun: 0.80, motes: 0.24, size: 0.08, hue: [0.35, 1.9, 1.25], drift: [0.15, 0.22, 0.1], sway: 1.8, glow: 1 },
  kiem: { tone: [0.95, 0.98, 1.04], wash: 0.20, sun: 0.9, motes: 0.15, size: 0.045, hue: [0.5, 1.0, 1.9], drift: [2.6, 0.5, 1.2], sway: 0.4, glow: 1 },
  tich: { tone: [1.02, 1.0, 0.95], wash: 0.05, sun: 0.97, motes: 0.16, size: 0.04, hue: [1.7, 1.35, 0.5], drift: [0.25, 0.3, 0.15], sway: 1.3, glow: 1 },
  loi: { tone: [0.78, 0.82, 0.96], wash: 0.30, sun: 0.55, motes: 0.20, size: 0.05, hue: [0.8, 0.9, 2.4], drift: [1.4, 1.6, 0.8], sway: 1.4, glow: 1 },
  sa: { tone: [1.05, 0.98, 0.88], wash: 0.05, sun: 1.02, motes: 0.55, size: 0.03, hue: [0.95, 0.74, 0.46], drift: [5.5, 0.1, 1.8], sway: 0.5, glow: 0 },
  bach: { tone: [1.02, 1.02, 0.97], wash: 0, sun: 1.02, motes: 0.26, size: 0.045, hue: [1.5, 1.25, 0.55], drift: [0.5, 0.25, 0.3], sway: 1.8, glow: 1 },
};
const N = 1100, BOX = 46;
/** Hạt bay quanh máy: tàn lửa, ma trơi, tuyết, cát. Vị trí quấn vòng trong một khối hộp đi theo máy nên bao nhiêu hạt cũng đủ. */
export class Motes {
  readonly mesh: THREE.Points; private u = { uTime, uAt: { value: new THREE.Vector3() }, uHue: { value: new THREE.Vector3() }, uOff: { value: new THREE.Vector3() }, uSize: { value: 0.05 }, uSway: { value: 1 }, uGlow: { value: 0 }, uShow: { value: 0 }, uH: { value: 1080 } };
  /** Sắc khung hình đang dùng: rgb và mức đơn sắc; `sun`: nắng còn mấy phần. */ readonly tone = new THREE.Vector4(1, 1, 1, 0); sun = 1; private now: Mood | null = null; private show = 0;
  constructor() {
    const g = new THREE.BufferGeometry(), p = new Float32Array(N * 3), s = new Float32Array(N); for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) p[i * 3 + k] = Math.random() * BOX; s[i] = Math.random(); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute float aS; uniform vec3 uAt, uOff; uniform float uTime, uSize, uSway, uShow, uH; varying float vA; void main(){ float t = uTime, a = aS * 6.283; vec3 q = position + uOff * (0.7 + 0.6 * aS) + vec3(sin(t * (0.5 + aS) + a), sin(t * 0.7 + a * 3.0) * 0.6, cos(t * (0.4 + aS * 0.8) + a * 2.0)) * uSway;
        q = mod(q - uAt, ${BOX}.0) - ${BOX / 2}.0; vec4 v = viewMatrix * vec4(q + uAt, 1.0); float d = length(q), px = projectionMatrix[1][1] * uH * 0.5 * uSize * (0.5 + aS) / max(-v.z, 0.1); vA = step(aS, uShow) * smoothstep(${BOX / 2}.0, 15.0, d) * smoothstep(0.6, 2.0, d) * min(1.0, px * 0.7); gl_PointSize = clamp(px * 2.0, 1.5, 26.0); gl_Position = projectionMatrix * v; }`,
      fragmentShader: `uniform vec3 uHue; uniform float uGlow, uTime; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0, k = smoothstep(1.0, 0.15, r) * vA; if (k < 0.004) discard; gl_FragColor = vec4(uHue * k, k * (1.0 - uGlow)); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
  }
  /** `h`: chiều cao khung vẽ. Đổi miền thì hạt cũ tan hết rồi hạt mới mới hiện, còn sắc trời chuyển dần. */
  update(dt: number, want: Mood | null, cam: THREE.Vector3, h: number) {
    const a = want ? AIR[want] : null, k = 1 - Math.exp(-dt * 0.9), T = this.tone; T.set(mix(T.x, a?.tone[0] ?? 1, k), mix(T.y, a?.tone[1] ?? 1, k), mix(T.z, a?.tone[2] ?? 1, k), mix(T.w, a?.wash ?? 0, k)); this.sun = mix(this.sun, a?.sun ?? 1, k);
    if (this.now !== want && (this.show -= dt * 0.8) <= 0) { this.show = 0; this.now = want; if (a) { this.u.uHue.value.fromArray(a.hue); this.u.uSize.value = a.size; this.u.uSway.value = a.sway; this.u.uGlow.value = a.glow; } } const c = this.now && this.now === want ? AIR[this.now] : null; if (c) this.show = Math.min(c.motes, this.show + dt * 0.5);
    this.mesh.visible = this.show > 0; if (!this.mesh.visible) return; const d = AIR[this.now ?? 'bang'].drift; this.u.uOff.value.add(new THREE.Vector3(d[0] * dt, d[1] * dt, d[2] * dt)); this.u.uShow.value = this.show; this.u.uAt.value.copy(cam); this.u.uH.value = h;
  }
}
