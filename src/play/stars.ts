import * as THREE from 'three';
import { picture } from './relic';
import type { Hue } from '../core/burst';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { clamp, sstep } from '../core/noise';

const V = THREE.Vector3, UP = new V(0, 1, 0);
export const STAR: Hue = [0.85, 1.25, 2.3];
/** Thất Tinh Trụy: vị trí bảy sao Bắc Đẩu trong khung vẽ, từ Thiên Xu tới Dao Quang. `wide`: chòm sao rộng bao nhiêu mét; `up`, `back`: treo cao và lùi ra sau mục tiêu bao nhiêu; `gap`: hai sao rơi cách nhau mấy giây; `fall`: một sao rơi mất bao lâu; `size`: sao băng dài mấy mét. */
const DIPPER: [number, number][] = [[0.50, 0.30], [0.47, -0.02], [0.20, -0.08], [0.16, 0.16], [-0.10, 0.20], [-0.28, 0.27], [-0.50, 0.12]];
export const STARS = { wide: 40, up: 15, back: 32, gap: 0.17, fall: 0.40, last: 0.30, size: 17 };

/** Bảy ngôi sao hiện dần giữa trời, nối thành chòm Bắc Đẩu, rồi bầu trời mở ra tinh hà và từng ngôi sao rời chỗ lao xuống mục tiêu. */
export class Stars {
  group = new THREE.Group(); private all: THREE.Vector3[] = DIPPER.map(() => new V()); private t = -1; private fire = -1; private n = 0; private goal = new V(); private to = new V(0, 0, 1); private A = new Float32Array(40 * 4); private B = new Float32Array(40 * 4); private C = new Float32Array(40 * 4); private g = new THREE.InstancedBufferGeometry();
  constructor(private fx: Effects, private sound: Sound) {
    const q = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0); this.g.index = q.index; this.g.setAttribute('position', q.getAttribute('position')); for (const [k, a] of [['aA', this.A], ['aB', this.B], ['aC', this.C]] as const) this.g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage)); this.g.instanceCount = 0;
    const m = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: { value: 0 }, uSky: { value: null }, uMeteor: { value: null } },
      // aA: đầu thứ nhất và nửa bề rộng; aB: đầu thứ hai và loại (0 sao, 1 nét nối, 2 vệt sáng còn lại, 3 sao băng, 4 tinh hà); aC: sáng, chạy tới đâu, hạt giống
      vertexShader: `attribute vec4 aA, aB, aC; varying vec2 vU; varying vec4 vC; varying float vK; void main(){ vC = aC; vK = aB.w; vec4 a = viewMatrix * vec4(aA.xyz, 1.0), b = viewMatrix * vec4(aB.xyz, 1.0), p; if (aB.w < 0.5 || aB.w > 3.5) { vU = vec2(position.x, position.y * 2.0 - 1.0); p = a; p.xy += vU * aA.w; } else { vU = position.xy; p = mix(a, b, position.y); vec3 d = normalize(b.xyz - a.xyz), s = normalize(cross(d, normalize(-p.xyz))); p.xyz += s * position.x * aA.w; } gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform float uT; uniform sampler2D uSky, uMeteor; varying vec2 vU; varying vec4 vC; varying float vK; float h(float x){ return fract(sin(x * 91.7) * 4375.5); } float n(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
        float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        float hoop(float r, float at, float w){ return exp(-pow((r - at) / w, 2.0)); }
        void main(){ vec3 c; float a, solid = 0.5, y = vU.y, x = abs(vU.x); vec2 q = vec2(vU.x * 0.5 + 0.5, y), sky = vU; float sw = 0.35 * (1.0 - length(vU)) + uT * 0.035; sky = mat2(cos(sw), sin(sw), -sin(sw), cos(sw)) * sky;
          q.x += (n2(vec2(q.x * 5.0 + vC.z * 40.0, y * 7.0 - uT * 15.0)) - 0.5) * 0.16 * smoothstep(0.12, 0.6, y); vec3 T = texture2D(uMeteor, q).rgb, S = texture2D(uSky, sky * 0.5 + 0.5).rgb;
          if (vK < 0.5) { // ngôi sao: lõi, tia, vành pháp trận nhỏ quay quanh
            float r = length(vU), g = exp(-r * r * 60.0) * 1.9 + exp(-r * 6.5) * 0.55, tw = 0.85 + 0.15 * sin(uT * 9.0 + vC.z * 40.0); vec2 p = x > 0.0 ? abs(vU) : vec2(0.0); float ray = (exp(-p.x * 75.0) * exp(-p.y * 3.4) + exp(-p.y * 75.0) * exp(-p.x * 3.4)) * 1.3; vec2 e = abs(mat2(0.7071, 0.7071, -0.7071, 0.7071) * vU); ray += (exp(-e.x * 100.0) * exp(-e.y * 8.0) + exp(-e.y * 100.0) * exp(-e.x * 8.0)) * 0.7;
            float an = atan(vU.y, vU.x) + uT * (vC.z > 0.5 ? 0.9 : -0.9), tick = step(0.45, fract(an * 3.8197)) * step(0.3, h(floor(an * 3.8197) + vC.z * 7.0)), ring = hoop(r, 0.46, 0.008) + hoop(r, 0.60, 0.006) * 0.7 + tick * hoop(r, 0.53, 0.026) * 0.8; a = ((g + ray * tw) * smoothstep(1.0, 0.7, r) + ring * 0.55) * vC.x; c = mix(vec3(0.32, 0.62, 1.55), vec3(1.9, 2.1, 2.5), smoothstep(0.25, 1.4, a)); }
          else if (vK < 1.5) { a = (exp(-x * x * 60.0) + exp(-x * 5.0) * 0.28 + exp(-pow((fract(y * 3.0 - uT * 1.6) - 0.5) * 9.0, 2.0) - x * x * 18.0) * 1.4) * vC.x * step(y, vC.y) * smoothstep(1.0, 0.7, x); c = vec3(0.55, 0.90, 1.9); }
          else if (vK < 2.5) { float w = n2(vec2(vU.x * 5.0, y * 9.0 - uT * 2.0 + vC.z * 9.0)); a = exp(-x * x * mix(60.0, 9.0, 1.0 - vC.x)) * (0.25 + 0.9 * w) * vC.x * smoothstep(vC.y, vC.y - 0.1, 1.0 - y) * smoothstep(0.0, 0.08, 1.0 - y); c = mix(vec3(0.30, 0.45, 1.7), vec3(1.0, 1.3, 2.1), a); }
          else if (vK < 3.5) { float l = dot(T, vec3(0.3, 0.4, 0.3)); a = max(0.0, l * 1.25 - 0.012) * vC.x * smoothstep(1.0, 0.8, x) * smoothstep(1.0, 0.75, y) * smoothstep(0.0, 0.02, y) * (0.8 + 0.5 * n2(vec2(vU.x * 4.0, y * 6.0 - uT * 18.0))); c = T / max(l, 0.05) * (0.85 + 1.2 * l) * vec3(1.0, 1.05, 1.2); solid = 0.75; }
          else { // tinh hà: trời rách ra thấy vũ trụ
            float r = length(vU), an = atan(vU.y, vU.x), rag = n2(vec2(an * 2.5 + 9.0, r * 3.0 - uT * 0.3)) * 0.6 + n2(vec2(an * 7.0, r * 6.0)) * 0.4, lim = vC.y * (0.62 + 0.34 * rag), in_ = smoothstep(lim, lim - 0.30, r); float l = dot(S, vec3(0.33)); a = in_ * vC.x; float tw = 0.75 + 0.5 * n2(gl_FragCoord.xy * 0.12 + uT * 1.5); c = S * mix(0.34, 1.0, smoothstep(0.02, 0.42, r)) * (0.85 + 1.1 * l * tw) + vec3(0.12, 0.22, 0.65) * hoop(r, lim - 0.12, 0.10) * 0.55; solid = 0.92; }
          if (a < 0.004) discard; gl_FragColor = vec4(c * a, min(0.95, a * solid)); }` })); m.frustumCulled = false; m.renderOrder = 9; this.group.add(m); this.mat = m.material as THREE.ShaderMaterial; this.group.visible = false;
  }
  async load() { const [a, b] = await Promise.all([picture('thuat/tinh.avif'), picture('thuat/sbang.avif')]); this.mat.uniforms.uSky.value = a; this.mat.uniforms.uMeteor.value = b; return [a, b]; }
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
  /** Trả về số thứ tự ngôi sao vừa chạm mục tiêu (1 tới 7), không có thì 0. */
  step(dt: number, goal: THREE.Vector3) {
    if (this.t < 0) return 0; this.t += dt; this.place(this.busy || this.fire < 0 ? goal : this.goal); if (this.fire < 0) return 0; this.fire += dt; if (this.fire > 7 * STARS.gap + 1.7) { this.clear(); return 0; }
    if (this.n < 7 && this.fire >= this.n * STARS.gap + STARS.fall + (this.n === 6 ? STARS.last : 0)) return ++this.n; return 0;
  }
  /** Ngôi sao thứ `i` (0 tới 6) rơi trúng chỗ nào: quanh mục tiêu, sao cuối thì đúng giữa. */
  spot(i: number) { const r = i === 6 ? 0 : 1.1 + (i % 3) * 0.7, a = i * 2.4; return this.goal.clone().add(new V(Math.cos(a) * r, 0, Math.sin(a) * r)); }
  update(dt: number) {
    this.group.visible = this.t >= 0; if (this.t < 0) return; this.mat.uniforms.uT.value += dt; let k = 0; const put = (a: THREE.Vector3, w: number, b: THREE.Vector3, kind: number, x: number, y: number, z: number) => { this.A.set([a.x, a.y, a.z, w], k * 4); this.B.set([b.x, b.y, b.z, kind], k * 4); this.C.set([x, y, z, 0], k * 4); k++; };
    const end = this.fire < 0 ? 1 : 1 - sstep(7 * STARS.gap + 0.8, 7 * STARS.gap + 1.7, this.fire), w = STARS.wide * this.k, mid = this.heart(this.goal).addScaledVector(this.to, 3 * this.k); put(mid, w * 0.86, mid, 4, sstep(0.05, 0.7, this.t) * end, 0.35 + 0.65 * sstep(0, 1.1, this.t), 0);
    this.all.forEach((p, i) => { const d = clamp((this.t - i * 0.085 - 0.06) / 0.16, 0, 1), gone = this.fire < 0 ? 0 : sstep(0, 0.35, this.fire - i * STARS.gap); if (i < 6 && d > 0 && gone < 1) put(p, 0.7 * this.k + 0.15, this.all[i + 1], 1, 0.85 * end * (1 - gone), d, i / 7); });
    this.all.forEach((p, i) => {
      const last = i === 6, born = clamp((this.t - i * 0.085) / 0.22, 0, 1), f = this.fire < 0 ? -1 : this.fire - i * STARS.gap - (last ? STARS.last : 0), hot = clamp(1 + f / 0.25, 0, 1), left = f < 0 ? 1 : 1 - sstep(0, 0.12, f);
      if (born > 0 && left > 0) put(p, (7.5 + 5 * hot + 4 * (1 - born)) * (last ? 1.3 : 1) * (0.35 + 0.65 * this.k), p, 0, born * end * left * (0.9 + 0.7 * hot), 0, i / 7); if (f <= 0) return;
      const at = this.spot(i), dir = p.clone().sub(at), far = dir.length(); dir.divideScalar(far); const e = clamp(f / STARS.fall, 0, 1), go = e * e * (1.6 - 0.6 * e), L = STARS.size * (last ? 2.1 : 1) * (0.45 + 0.55 * go), head = p.clone().lerp(at, go).addScaledVector(dir, -L * 0.10), tail = 1 - sstep(STARS.fall, STARS.fall + 0.55, f);
      put(at, last ? 1.9 : 0.8, p, 2, 0.75 * tail * sstep(0, 0.1, f), 1.1 * go, i / 7); const out = 1 - sstep(STARS.fall, STARS.fall + 0.10, f); if (out > 0) put(head, L * 0.25, head.clone().addScaledVector(dir, L), 3, 1.5 * out * sstep(0, 0.08, f), 0, i / 7);
    });
    this.g.instanceCount = k; for (const a of ['aA', 'aB', 'aC']) this.g.getAttribute(a).needsUpdate = true;
  }
}
