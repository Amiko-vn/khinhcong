import * as THREE from 'three';
import { uTime } from '../core/shading';
import type { Hue } from '../core/burst';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { clamp, damp, sstep } from '../core/noise';
import { lotus } from './lotus';
import { FRAG, VERT } from './glsl';

const V = THREE.Vector3, UP = new V(0, 1, 0);
export const ICE: Hue = [0.75, 1.55, 2.25];
/** Băng Phách Liên Hoa. `size`: đoá sen cao bao nhiêu mét theo cảnh giới; `shut`: búp sen khép lại nhốt yêu thú mấy giây rồi mới nở bung; `spikes`: mấy cột băng trồi quanh gốc. */
export const FROST = { size: [5.5, 6.5, 7.5, 8.8, 10.5], shut: 1.25, grow: 0.34, spikes: 26, shards: 90 };

/** Đoá sen băng trồi lên quanh yêu thú, khép cánh đóng băng nó, rồi nở bung vỡ thành muôn mảnh. */
export class Frost {
  group = new THREE.Group(); t = -1; private at = new V(); private s = 8; private low = true; private flower: THREE.Mesh; private spikes: THREE.InstancedMesh; private shards: THREE.InstancedMesh;
  private u = { uTime, uOpen: { value: 0 }, uA: { value: 0 }, uT: { value: 0 }, uUp: { value: 0 } };
  private mat = (defines: Record<string, string>) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, defines, uniforms: this.u,
    vertexShader: VERT.replace('void main() {', `#ifdef FLY
        uniform float uT;
      #endif
      #ifdef RISE
        uniform float uUp;
      #endif
      void main() {`).replace('#ifdef USE_INSTANCING', `#ifdef RISE
        transformed.y *= smoothstep(0.0, 1.0, uUp * 1.7 - fract(float(gl_InstanceID) * 0.618) * 0.7);
      #endif
      #ifdef FLY
        float id = float(gl_InstanceID), r1 = fract(id * 0.618034), r2 = fract(id * 0.754878), r3 = fract(id * 0.569840), an = id * 2.39996, c1 = cos(uT * (4.0 + r1 * 9.0) + id), s1 = sin(uT * (4.0 + r1 * 9.0) + id); transformed.xy = mat2(c1, s1, -s1, c1) * transformed.xy; transformed.yz = mat2(c1, -s1, s1, c1) * transformed.yz; objectNormal.xy = mat2(c1, s1, -s1, c1) * objectNormal.xy;
        vec3 go = vec3(cos(an) * (0.35 + r2), 0.35 + r3 * 1.1, sin(an) * (0.35 + r2)); transformed = transformed * (1.0 - smoothstep(0.7, 1.7, uT)) + go * (1.0 - exp(-uT * 2.3)) * 1.25 - vec3(0.0, uT * uT * 0.42, 0.0) + vec3(0.0, 0.30, 0.0);
      #endif
      #ifdef USE_INSTANCING`),
    fragmentShader: `${FRAG} uniform float uTime, uA; vec3 h3(vec3 p){ return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
      // các mảnh băng: mỗi ô một mặt nghiêng riêng, đường nứt chạy giữa hai ô
      vec4 cell(vec3 p){ vec3 i = floor(p - 0.5), who = vec3(0.0); float a = 9.0, b = 9.0; for (int k = 0; k < 8; k++) { vec3 g = i + vec3(float(k & 1), float((k >> 1) & 1), float((k >> 2) & 1)), o = h3(g); float d = length(g + 0.15 + 0.7 * o - p); if (d < a) { b = a; a = d; who = o; } else if (d < b) b = d; } return vec4(who * 2.0 - 1.0, b - a); }
      void main(){ vec3 E = normalize(vE), G = normalize(cross(dFdx(vW), dFdy(vW))), N = normalize(vN); if (dot(G, E) < 0.0) G = -G; if (dot(N, E) < 0.0) N = -N; vec4 big = cell(vL * vec3(4.2, 2.1, 4.2)), small = cell(vL * vec3(11.0, 6.0, 11.0) + 7.0); N = normalize(mix(N, G, 0.35) + big.xyz * 0.42 + small.xyz * 0.16);
      float z = length(vE), crack = nn(vL * 9.0), fine = nn(vL * 27.0); if (uA < crack * 0.7 + fine * 0.3 - 0.02 + 0.02 * step(uA, 0.0) || smoothstep(5.0, 12.5, z) < dots()) discard;
      vec3 S = normalize(vec3(0.52, 0.62, 0.46)), R = reflect(-E, N); float l = 0.5 + 0.5 * dot(N, S), f = pow(1.0 - max(0.0, dot(N, E)), 2.4), sp = pow(max(0.0, dot(reflect(-S, N), E)), 26.0) * 0.55, sky = smoothstep(-0.25, 0.9, R.y), vein = smoothstep(0.026, 0.0, big.w) * (0.25 + 0.75 * crack) + smoothstep(0.035, 0.0, small.w) * 0.14, glit = step(0.86, fine) * pow(0.5 + 0.5 * sin(uTime * 7.0 + fine * 90.0), 8.0);
      vec3 c = mix(vec3(0.010, 0.085, 0.22), vec3(0.13, 0.44, 0.72), l * 0.7 + 0.3 * crack + big.x * 0.14) * 0.85 + mix(vec3(0.02, 0.10, 0.22), vec3(0.55, 0.85, 1.05), sky) * (0.18 + 0.62 * f); c += vec3(0.75, 1.05, 1.25) * vein * 0.75 + vec3(1.5) * sp + vec3(0.9, 1.2, 1.4) * glit * 0.8;
      c = mix(c, vec3(0.75, 0.98, 1.12), smoothstep(0.35, 1.0, vTip) * 0.55) + vec3(0.6, 1.0, 1.3) * smoothstep(0.80, 1.0, abs(vU.x)) * 0.45 * step(0.001, vTip); c += vec3(0.8, 1.5, 1.9) * smoothstep(0.10, 0.0, uA - crack * 0.7 - fine * 0.3) * step(uA, 0.99);
      gl_FragColor = vec4(c, mix(0.74, 0.98, clamp(f + sp + vein * 0.5, 0.0, 1.0))); }` });
  constructor(private fx: Effects, private sound: Sound) {
    const F = lotus([{ n: 6, len: 1.0, wide: 0.27, shut: -0.10, open: 0.62, r: 0.30, y: 0, sharp: 0.18 }, { n: 8, len: 0.86, wide: 0.27, shut: 0.02, open: 1.02, r: 0.40, y: 0, sharp: 0.24, turn: 0.5 }, { n: 10, len: 0.66, wide: 0.23, shut: 0.35, open: 1.36, r: 0.46, y: -0.02, sharp: 0.35 }], 9, 6);
    this.flower = new THREE.Mesh(F, this.mat({ SEN: '' })); const cone = new THREE.ConeGeometry(0.10, 1, 6, 1).translate(0, 0.42, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion(); this.spikes = new THREE.InstancedMesh(cone, this.mat({ RISE: '' }), FROST.spikes);
    for (let i = 0; i < FROST.spikes; i++) { const a = i * 2.4 + Math.sin(i * 7.1) * 0.4, r = 0.70 + ((i * 0.618) % 1) * 0.42, h = 0.14 + ((i * 0.371) % 1) * 0.30; q.setFromUnitVectors(UP, new V(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize()); this.spikes.setMatrixAt(i, M.compose(new V(Math.cos(a) * r, -0.06, Math.sin(a) * r), q, new V(0.55 + h, h * 1.5, 0.55 + h))); }
    const chip = new THREE.OctahedronGeometry(0.05); chip.scale(0.55, 1.7, 0.4); this.shards = new THREE.InstancedMesh(chip, this.mat({ FLY: '' }), FROST.shards); for (let i = 0; i < FROST.shards; i++) this.shards.setMatrixAt(i, M.identity());
    for (const m of [this.flower, this.spikes, this.shards]) { m.frustumCulled = false; m.renderOrder = 5; this.group.add(m); } this.group.visible = false;
  }
  get busy() { return this.t >= 0 && this.t < FROST.grow + FROST.shut; }
  /** `low`: gốc sen nằm trên mặt đất; không thì hoa nở giữa trời. */
  bloom(at: THREE.Vector3, rank: number, low: boolean) { this.at.copy(at); this.s = FROST.size[clamp(rank, 0, 4)]; this.low = low; this.t = 0; this.sound.shimmer(true); const f = at.clone().setY(at.y + 0.15); this.fx.burst.rune(f, UP, this.s * 0.95, ICE, FROST.grow + FROST.shut + 0.5, 0.5); this.fx.puff(f, 40, { v: this.s, up: 3, size: 1.5, a: 0.28, life: 1.6, c: [0.85, 1.02, 1.15] }); this.fx.ring(f, this.s * 1.2, undefined, true); }
  clear() { this.t = -1; this.group.visible = false; }
  /** `held`: giữ yêu thú ở giữa búp sen; trả về tên việc vừa xảy ra. */
  step(dt: number, root: THREE.Vector3 | null): '' | 'grip' | 'burst' {
    if (this.t < 0) return ''; const was = this.t, E = FROST.grow + FROST.shut; this.t += dt; if (root && this.t < FROST.grow) this.at.lerp(root, damp(22, dt)); /* búp còn đang mọc thì bám theo con thú */ const c = this.at.clone().setY(this.at.y + this.s * 0.45);
    if (this.t < E && Math.random() < dt * 40) { const a = Math.random() * 6.283, r = this.s * (0.5 + Math.random() * 0.8); this.fx.mote(new V(Math.cos(a) * r, Math.random() * this.s, Math.sin(a) * r).add(this.at), new V(-Math.cos(a), 0.4, -Math.sin(a)).multiplyScalar(2.2), 0.16, 1.1, ICE); }
    if (this.t > E + 1.9) this.clear(); if (was < FROST.grow && this.t >= FROST.grow) return 'grip';
    if (was < E && this.t >= E) { this.fx.burst.flash(c, this.s * 2, ICE, 0.36); this.fx.burst.petals(c, 60, [0.9, 1.35, 1.6], this.s * 1.3, 0.26); for (const r of [1, 1.8, 2.8]) this.fx.ring(this.at.clone().setY(this.at.y + 0.2), this.s * r, undefined, true); this.fx.puff(this.at, 40, { v: this.s * 1.3, up: 5, size: 1.6, a: 0.26, life: 1.7, c: [0.85, 1.02, 1.15] }); this.sound.shimmer(false); this.sound.thud(0.9); return 'burst'; } return '';
  }
  update() {
    const t = this.t, E = FROST.grow + FROST.shut; this.group.visible = t >= 0; if (t < 0) return; const g = sstep(0, FROST.grow, t), o = clamp((t - E) / 0.5, 0, 1), k = 1 - (1 - o) ** 3; this.group.position.copy(this.at); this.group.scale.setScalar(this.s); this.flower.scale.set(0.75 + 0.25 * g, Math.max(0.01, g) * (1 + 0.05 * Math.sin(Math.min(1, t / 0.5) * Math.PI)), 0.75 + 0.25 * g);
    this.flower.rotation.y = 0.5 * (1 - g) + k * 0.25; this.u.uOpen.value = 0.34 * (1 - g) + k * (1 - 0.34 * (1 - g)); this.u.uUp.value = g; this.u.uA.value = 1.02 - sstep(E + 0.45, E + 1.7, t) * 1.05; this.spikes.visible = this.low; this.shards.visible = t > E; this.u.uT.value = Math.max(0, t - E);
  }
}
