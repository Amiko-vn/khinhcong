import * as THREE from 'three';
import type { Hue } from '../core/burst';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { clamp, sstep } from '../core/noise';

const V = THREE.Vector3, UP = new V(0, 1, 0);
export const STAR: Hue = [0.85, 1.25, 2.3];
/** Thất Tinh Trụy: vị trí bảy sao Bắc Đẩu trong khung vẽ, từ Thiên Xu tới Dao Quang. `wide`: chòm sao rộng bao nhiêu mét; `up`, `back`: treo cao và lùi ra sau mục tiêu bao nhiêu; `gap`: hai tia cách nhau mấy giây. */
const DIPPER: [number, number][] = [[0.50, 0.30], [0.47, -0.02], [0.20, -0.08], [0.16, 0.16], [-0.10, 0.20], [-0.28, 0.27], [-0.50, 0.12]];
export const STARS = { wide: 40, up: 15, back: 32, gap: 0.17, beam: 0.42 };

/** Bảy ngôi sao hiện dần giữa trời, nối thành chòm Bắc Đẩu, rồi lần lượt rọi tinh quang xuống mục tiêu. */
export class Stars {
  group = new THREE.Group(); private all: THREE.Vector3[] = DIPPER.map(() => new V()); private t = -1; private fire = -1; private n = 0; private goal = new V(); private to = new V(0, 0, 1); private A = new Float32Array(26 * 4); private B = new Float32Array(26 * 4); private C = new Float32Array(26 * 4); private g = new THREE.InstancedBufferGeometry();
  constructor(private fx: Effects, private sound: Sound) {
    const q = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0); this.g.index = q.index; this.g.setAttribute('position', q.getAttribute('position')); for (const [k, a] of [['aA', this.A], ['aB', this.B], ['aC', this.C]] as const) this.g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)); this.g.instanceCount = 0;
    const m = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: { value: 0 } },
      // aA: đầu thứ nhất và nửa bề rộng; aB: đầu thứ hai và loại (0 sao, 1 nét nối, 2 tia); aC: sáng, chạy tới đâu, hạt giống
      vertexShader: `attribute vec4 aA, aB, aC; varying vec2 vU; varying vec4 vC; varying float vK; void main(){ vC = aC; vK = aB.w; vec4 a = viewMatrix * vec4(aA.xyz, 1.0), b = viewMatrix * vec4(aB.xyz, 1.0), p; if (aB.w < 0.5) { vU = vec2(position.x, position.y * 2.0 - 1.0); p = a; p.xy += vU * aA.w; } else { vU = position.xy; p = mix(a, b, position.y); vec3 d = normalize(b.xyz - a.xyz), s = normalize(cross(d, normalize(-p.xyz))); p.xyz += s * position.x * aA.w; } gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float uT; varying vec2 vU; varying vec4 vC; varying float vK; float h(float x){ return fract(sin(x * 91.7) * 4375.5); } float n(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
        void main(){ vec3 c; float a; if (vK < 0.5) { float r = length(vU), g = exp(-r * r * 26.0) * 1.7 + exp(-r * 4.6) * 0.55, tw = 0.85 + 0.15 * sin(uT * 9.0 + vC.z * 40.0); vec2 p = abs(vU); float ray = (exp(-p.x * 60.0) * exp(-p.y * 3.6) + exp(-p.y * 60.0) * exp(-p.x * 3.6)) * 1.3; vec2 e = abs(mat2(0.7071, 0.7071, -0.7071, 0.7071) * vU); ray += (exp(-e.x * 80.0) * exp(-e.y * 8.0) + exp(-e.y * 80.0) * exp(-e.x * 8.0)) * 0.7; a = (g + ray * tw) * vC.x * smoothstep(1.0, 0.7, r); c = mix(vec3(0.32, 0.62, 1.55), vec3(1.9, 2.1, 2.5), smoothstep(0.25, 1.4, a)); }
          else if (vK < 1.5) { float x = abs(vU.x); a = (exp(-x * x * 40.0) + exp(-x * 5.0) * 0.28) * vC.x * step(vU.y, vC.y) * (0.65 + 0.35 * n(vU.y * 9.0 - uT * 6.0)) * smoothstep(1.0, 0.7, x); c = vec3(0.45, 0.85, 1.9); }
          else { float x = abs(vU.x), y = vU.y, w = n(y * 14.0 - uT * 26.0 + vC.z * 9.0), head = smoothstep(vC.y, vC.y - 0.12, y); a = (exp(-x * x * 34.0) * 1.5 + exp(-x * 4.2) * (0.25 + 0.55 * w)) * vC.x * head * smoothstep(1.0, 0.75, x); c = mix(vec3(0.28, 0.55, 1.6), vec3(1.9, 2.1, 2.5), smoothstep(0.45, 1.5, a)); }
          if (a < 0.004) discard; gl_FragColor = vec4(c * a, min(0.75, a * 0.5)); }` })); m.frustumCulled = false; m.renderOrder = 9; this.group.add(m); this.mat = m.material as THREE.ShaderMaterial; this.group.visible = false;
  }
  private mat: THREE.ShaderMaterial;
  get busy() { return this.fire >= 0 && this.n < 7; }
  get live() { return this.t >= 0; }
  /** Bắt đầu vẽ chòm sao phía sau `goal`, quay mặt về phía `from`. */
  draw(goal: THREE.Vector3, from: THREE.Vector3, room: (c: THREE.Vector3) => number) { this.t = 0; this.fire = -1; this.n = 0; this.to.subVectors(goal, from).setY(0); if (this.to.lengthSq() < 1) this.to.set(0, 0, 1); this.to.normalize(); this.k = 1; this.from.copy(from); this.k = room(this.heart(goal)); this.place(goal); this.sound.shimmer(true); }
  /** Phía sau là vách núi thì kéo cả chòm sao lại gần và thu nhỏ chừng này, nhìn vẫn y nguyên. */ private k = 1; private from = new V();
  private heart(goal: THREE.Vector3) { return goal.clone().addScaledVector(this.to, STARS.back).setY(goal.y + STARS.up).sub(this.from).multiplyScalar(this.k).add(this.from); }
  private place(goal: THREE.Vector3) { this.goal.copy(goal); const x = new V(-this.to.z, 0, this.to.x), c = this.heart(goal), w = STARS.wide * this.k; DIPPER.forEach(([a, b], i) => this.all[i].copy(c).addScaledVector(x, a * w).addScaledVector(UP, b * w * 0.8).addScaledVector(this.to, -b * w * 0.35)); }
  release() { if (this.t >= 0 && this.fire < 0) this.fire = 0; }
  stop() { if (this.fire < 0) this.clear(); }
  clear() { this.t = this.fire = -1; this.n = 0; this.group.visible = false; }
  /** Trả về số thứ tự tia vừa chạm mục tiêu (1 tới 7), không có thì 0. */
  step(dt: number, goal: THREE.Vector3) {
    if (this.t < 0) return 0; this.t += dt; this.place(this.busy || this.fire < 0 ? goal : this.goal); if (this.fire < 0) return 0; this.fire += dt; if (this.fire > 7 * STARS.gap + 1.3) { this.clear(); return 0; }
    if (this.n < 7 && this.fire >= this.n * STARS.gap + 0.10 + (this.n === 6 ? 0.22 : 0)) return ++this.n; return 0;
  }
  update(dt: number) {
    this.group.visible = this.t >= 0; if (this.t < 0) return; this.mat.uniforms.uT.value += dt; let k = 0; const put = (a: THREE.Vector3, w: number, b: THREE.Vector3, kind: number, x: number, y: number, z: number) => { this.A.set([a.x, a.y, a.z, w], k * 4); this.B.set([b.x, b.y, b.z, kind], k * 4); this.C.set([x, y, z, 0], k * 4); k++; };
    const end = this.fire < 0 ? 1 : 1 - sstep(7 * STARS.gap + 0.5, 7 * STARS.gap + 1.3, this.fire); this.all.forEach((p, i) => {
      const born = clamp((this.t - i * 0.085) / 0.22, 0, 1), at = i * STARS.gap + (i === 6 ? 0.22 : 0), f = this.fire < 0 ? -1 : this.fire - at, hot = f > -0.12 && f < 0.5 ? 1 - Math.abs(f - 0.05) * 1.9 : 0, big = i === 6 ? 1.5 : 1;
      if (born > 0) put(p, (5.5 + 5 * Math.max(0, hot) + 3 * (1 - born)) * (i === 6 ? 1.2 : 1), p, 0, born * end * (0.85 + 0.9 * Math.max(0, hot)), 0, i / 7); const d = clamp((this.t - i * 0.085 - 0.06) / 0.16, 0, 1); if (i < 6 && d > 0) put(p, 0.55, this.all[i + 1], 1, 0.75 * end, d, i / 7);
      if (f > 0 && f < STARS.beam + 0.2 * big) put(p, (1.9 + (i === 6 ? 2.6 : 0)), this.goal, 2, (1 - sstep(0.12, STARS.beam + 0.2 * (big - 1), f)) * 1.15, clamp(f / 0.09, 0, 1) * 1.13, i / 7);
    });
    this.g.instanceCount = k; for (const a of ['aA', 'aB', 'aC']) this.g.getAttribute(a).needsUpdate = true;
  }
}
