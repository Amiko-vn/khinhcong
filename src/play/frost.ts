import * as THREE from 'three';
import { uTime } from '../core/shading';
import type { Hue } from '../core/burst';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { clamp, damp, sstep } from '../core/noise';
import { lotus } from './lotus';
import { FRAG, VERT } from './glsl';
import { NOISE } from '../core/qihand';
import { picture, relief } from './relic';

const V = THREE.Vector3, UP = new V(0, 1, 0);
export const ICE: Hue = [0.75, 1.55, 2.25];
/** Băng Phách Liên Hoa. `size`: đoá sen cao bao nhiêu mét theo cảnh giới; `shut`: búp sen khép lại nhốt yêu thú mấy giây rồi mới nở bung; `spikes`: mấy cụm trụ băng trồi quanh gốc, `late` cụm to đâm lên lúc hoa nở bung. */
export const FROST = { size: [5.5, 6.5, 7.5, 8.8, 10.5, 12.5, 13.5, 14.5, 15.5, 17], shut: 1.25, grow: 0.34, spikes: 22, late: 9, shards: 110 }; const RINGS = 5, SEG = 22;

/** Đoá sen băng trồi lên quanh yêu thú, khép cánh đóng băng nó, rồi nở bung giữa rừng trụ băng, vỡ thành muôn mảnh. */
export class Frost {
  group = new THREE.Group(); t = -1; private at = new V(); private s = 8; private low = true; private flower: THREE.Mesh; private spikes: THREE.InstancedMesh; private shards: THREE.InstancedMesh; private rime: THREE.Mesh; private wind: THREE.Mesh;
  private u = { uTime, uOpen: { value: 0 }, uA: { value: 0 }, uT: { value: 0 }, uUp: { value: 0 }, uLate: { value: 0 }, uPic: { value: null as THREE.Texture | null }, uNor: { value: null as THREE.Texture | null }, uPic2: { value: null as THREE.Texture | null }, uNor2: { value: null as THREE.Texture | null }, uRime: { value: null as THREE.Texture | null }, uK: { value: 0 } };
  private mat = (defines: Record<string, string>) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, defines, uniforms: this.u,
    vertexShader: VERT.replace('void main() {', `#ifdef FLY
        uniform float uT;
      #endif
      #ifdef RISE
        uniform float uUp, uLate;
      #endif
      void main() {`).replace('#ifdef USE_INSTANCING', `#ifdef RISE
        { float q = gl_InstanceID < ${FROST.late} ? uLate : uUp, k = smoothstep(0.0, 1.0, q * 1.7 - fract(float(gl_InstanceID) * 0.618) * 0.7); transformed *= vec3(0.4 + 0.6 * k, k, 0.4 + 0.6 * k); vU = uv; }
      #endif
      #ifdef FLY
        float id = float(gl_InstanceID), r1 = fract(id * 0.618034), r2 = fract(id * 0.754878), r3 = fract(id * 0.569840), an = id * 2.39996, c1 = cos(uT * (4.0 + r1 * 9.0) + id), s1 = sin(uT * (4.0 + r1 * 9.0) + id); transformed.xy = mat2(c1, s1, -s1, c1) * transformed.xy; transformed.yz = mat2(c1, -s1, s1, c1) * transformed.yz; objectNormal.xy = mat2(c1, s1, -s1, c1) * objectNormal.xy;
        vec3 go = vec3(cos(an) * (0.35 + r2), 0.35 + r3 * 1.1, sin(an) * (0.35 + r2)); transformed = transformed * (1.0 - smoothstep(0.7, 1.7, uT)) + go * (1.0 - exp(-uT * 2.3)) * 1.25 - vec3(0.0, uT * uT * 0.42, 0.0) + vec3(0.0, 0.30, 0.0);
      #endif
      #ifdef USE_INSTANCING`),
    fragmentShader: `${FRAG} uniform float uTime, uA; uniform sampler2D uPic, uNor, uPic2, uNor2;
      void main(){ vec3 E = normalize(vE), G = normalize(cross(dFdx(vW), dFdy(vW))), N = normalize(vN); if (dot(G, E) < 0.0) G = -G; if (dot(N, E) < 0.0) N = -N; float z = length(vE), crack = nn(vL * 9.0), fine = nn(vL * 27.0), keep = crack * 0.7 + fine * 0.3; if (uA < keep - 0.02 + 0.02 * step(uA, 0.0) || smoothstep(5.0, 12.5, z) < dots()) discard;
      #ifdef SEN
        vec2 q = vec2(vU.x * 0.485 + 0.5, vTip * 0.985 + 0.008); vec3 t = texture2D(uPic, q).rgb, n = texture2D(uNor, q).xyz * 2.0 - 1.0; float root = exp(-vTip * 3.2), rim = smoothstep(0.86, 1.0, abs(vU.x)) + smoothstep(0.90, 1.0, vTip) * 0.6;
      #else
        #ifdef RISE
          vec2 q = vU; float root = exp(-vL.y * 5.0), rim = 0.0;
        #else
          vec2 q = vec2(0.5, 0.45) + vL.xy * 2.2; float root = 0.35, rim = 0.35; N = G;
        #endif
        vec3 t = texture2D(uPic2, q).rgb, n = texture2D(uNor2, q).xyz * 2.0 - 1.0;
      #endif
      // vân nổi của tranh bẻ theo mặt cong, trục lấy từ hướng tranh chạy trên màn hình
      vec3 dp1 = dFdx(vW), dp2 = dFdy(vW); vec2 d1 = dFdx(q), d2 = dFdy(q); vec3 T = dp1 * d2.y - dp2 * d1.y, B = dp2 * d1.x - dp1 * d2.x; float inv = 1.0 / sqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); float hand = sign(d1.x * d2.y - d2.x * d1.y); N = normalize(N * n.z + (T * n.x + B * n.y) * inv * hand * 1.25);
      vec3 S = normalize(vec3(0.52, 0.62, 0.46)), R = reflect(-E, N); float l = 0.5 + 0.5 * dot(N, S), f = pow(1.0 - max(0.0, dot(N, E)), 3.0), sp = pow(max(0.0, dot(R, S)), 42.0), sky = smoothstep(-0.25, 0.9, R.y), lum = dot(t, vec3(0.3, 0.45, 0.25)), glit = step(0.84, fine) * pow(0.5 + 0.5 * sin(uTime * 6.0 + fine * 90.0), 10.0), back = pow(max(0.0, dot(-E, S)), 2.0);
      t = mix(vec3(lum), t, 1.12) * mix(vec3(0.50, 0.74, 0.96), vec3(1.0), smoothstep(0.18, 0.80, lum)); vec3 c = t * (0.30 + 0.56 * l) + t * t * vec3(0.30, 0.42, 0.50) + mix(vec3(0.01, 0.07, 0.18), vec3(0.50, 0.78, 1.0), sky) * (0.05 + 0.62 * f) + vec3(0.05, 0.32, 0.62) * (root * 0.8 + back * 0.4) * (0.6 + 0.4 * sin(uTime * 3.0)) + vec3(1.0, 1.1, 1.2) * sp + vec3(1.1, 1.4, 1.6) * glit * (0.35 + lum) + vec3(0.55, 0.95, 1.25) * rim * 0.45;
      c += vec3(0.8, 1.5, 1.9) * smoothstep(0.10, 0.0, uA - keep) * step(uA, 0.99); gl_FragColor = vec4(c, clamp(0.42 + lum * 0.72 + f * 0.4 + sp + rim * 0.3, 0.0, 0.98)); }` });
  constructor(private fx: Effects, private sound: Sound) {
    const F = lotus([{ n: 5, len: 0.92, wide: 0.25, shut: -0.12, open: 0.30, r: 0.24, y: 0.02, sharp: 0 }, { n: 7, len: 1.0, wide: 0.27, shut: -0.05, open: 0.66, r: 0.32, y: 0, sharp: 0, turn: 0.5 }, { n: 9, len: 0.90, wide: 0.26, shut: 0.06, open: 1.02, r: 0.40, y: -0.01, sharp: 0.04 }, { n: 11, len: 0.74, wide: 0.24, shut: 0.55, open: 1.36, r: 0.47, y: -0.02, sharp: 0.06, turn: 0.5 }], 12, 8);
    this.flower = new THREE.Mesh(F, this.mat({ SEN: '' })); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), w = new THREE.Quaternion(), tiny = new THREE.PlaneGeometry(0.01, 0.01); this.spikes = new THREE.InstancedMesh(tiny, this.mat({ RISE: '' }), FROST.spikes);
    for (let i = 0; i < FROST.spikes; i++) { const late = i < FROST.late, a = late ? (i / FROST.late) * 6.283 + 0.3 : i * 2.4 + Math.sin(i * 7.1) * 0.4, r = late ? 0.98 + (i % 2) * 0.16 : 0.62 + ((i * 0.618) % 1) * 0.42, h = late ? 0.74 + ((i * 0.371) % 1) * 0.42 : 0.22 + ((i * 0.371) % 1) * 0.24, o = late ? 0.42 : 0.30; q.setFromUnitVectors(UP, new V(Math.cos(a) * o, 1, Math.sin(a) * o).normalize()).multiply(w.setFromAxisAngle(UP, i * 1.7)); this.spikes.setMatrixAt(i, M.compose(new V(Math.cos(a) * r, -0.05, Math.sin(a) * r), q, new V(h * 1.05, h, h * 1.5))); }
    const chip = new THREE.OctahedronGeometry(0.05); chip.scale(0.55, 1.7, 0.4); this.shards = new THREE.InstancedMesh(chip, this.mat({ FLY: '' }), FROST.shards); for (let i = 0; i < FROST.shards; i++) this.shards.setMatrixAt(i, M.identity());
    const over = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u } as const;
    // hoa sương lan trên mặt đất, lưới uốn theo địa hình
    const P: number[] = [0, 0, 0], I: number[] = []; for (let r = 1; r <= RINGS; r++) for (let i = 0; i < SEG; i++) { const a = (i / SEG) * 6.2832, k = r / RINGS, o = 1 + (r - 1) * SEG, j = (i + 1) % SEG; P.push(Math.cos(a) * k, 0, Math.sin(a) * k); if (r === 1) I.push(0, 1 + j, 1 + i); else I.push(o + i, o - SEG + i, o - SEG + j, o + i, o - SEG + j, o + j); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aU', new THREE.Float32BufferAttribute(P.filter((_, i) => i % 3 !== 1), 2)); g.setIndex(I);
    this.rime = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...over, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, vertexShader: 'attribute vec2 aU; varying vec2 vU; void main(){ vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; uniform float uTime, uK, uA; uniform sampler2D uRime; ${NOISE} void main(){ float r = length(vU), n = nn(vec3(vU * 6.0, 1.0)), reach = uK * (0.86 + 0.26 * n), on = smoothstep(reach, reach - 0.16, r) * smoothstep(1.0, 0.86, r), front = exp(-pow((r - reach + 0.05) * 16.0, 2.0)) * smoothstep(1.0, 0.9, uK) * step(r, 1.0); vec3 t = texture2D(uRime, vU * 0.5 + 0.5).rgb; float l = dot(t, vec3(0.33)), tw = step(0.8, nn(vec3(vU * 60.0, 3.0))) * pow(0.5 + 0.5 * sin(uTime * 5.0 + n * 60.0), 6.0), k = min(1.0, uA * 1.6);
        vec3 c = t * vec3(0.75, 1.0, 1.15) * 1.25 * on + vec3(0.10, 0.36, 0.62) * on * 0.16 + vec3(0.7, 1.2, 1.5) * (front * 0.8 + tw * l * on); float a = clamp(on * (0.20 + l * 0.9) + front * 0.4, 0.0, 0.85); if (a * k < 0.004) discard; gl_FragColor = vec4(c * k, a * k); }` })); this.rime.renderOrder = 3;
    // gió tuyết xoáy quanh búp sen
    this.wind = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.62, 1, 40, 8, true).translate(0, 0.5, 0), new THREE.ShaderMaterial({ ...over, vertexShader: 'varying vec2 vU; varying float vD, vF; void main(){ vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vD = -m.z; vF = abs(dot(normalize(normalMatrix * vec3(normal.x, 0.0, normal.z)), normalize(m.xyz))); gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vU; varying float vD, vF; uniform float uTime, uUp, uK, uT; ${NOISE} void main(){ float a = vU.x * 6.2832, y = vU.y; vec2 c = vec2(cos(a + y * 2.6 - uTime * 5.0), sin(a + y * 2.6 - uTime * 5.0)); float n = nn(vec3(c * 2.2, y * 9.0 - uTime * 0.8)), m = nn(vec3(c * 5.0, y * 26.0 - uTime * 1.5)), k = smoothstep(0.52, 0.86, n * 0.62 + m * 0.48) * smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.45, y) * uUp * (1.0 - smoothstep(0.0, 0.35, uT)) * smoothstep(2.0, 8.0, vD) * smoothstep(0.05, 0.55, vF); if (k < 0.004) discard; gl_FragColor = vec4(vec3(0.72, 1.05, 1.30) * k * 0.62, k * 0.30); }` })); this.wind.renderOrder = 6;
    for (const m of [this.rime, this.flower, this.spikes, this.shards, this.wind]) { m.frustumCulled = false; if (!m.renderOrder) m.renderOrder = 5; this.group.add(m); } this.group.visible = false;
  }
  /** Nạp tranh băng. */
  async load() { const [r, a, n, k] = await Promise.all([relief('thuat/bt'), picture('thuat/bc.avif'), picture('thuat/bc-n.avif', true), picture('thuat/bn.avif')]), u = this.u; u.uPic.value = a; u.uNor.value = n; u.uRime.value = k; u.uPic2.value = r.map; u.uNor2.value = r.nor; const g = r.geo.clone().rotateX(Math.PI / 2); g.computeVertexNormals(); this.spikes.geometry = g; return [a, n, k, r.map, r.nor]; }
  get busy() { return this.t >= 0 && this.t < FROST.grow + FROST.shut; }
  /** `low`: gốc sen nằm trên mặt đất; không thì hoa nở giữa trời. */
  bloom(at: THREE.Vector3, rank: number, low: boolean, floor: (p: THREE.Vector3) => number) { this.at.copy(at); this.s = FROST.size[clamp(rank, 0, FROST.size.length - 1)]; this.low = low; this.t = 0; this.sound.shimmer(true); const f = at.clone().setY(at.y + 0.15); this.fx.burst.rune(f, UP, this.s * 0.95, ICE, FROST.grow + FROST.shut + 0.5, 0.5); this.fx.puff(f, 40, { v: this.s, up: 3, size: 1.5, a: 0.28, life: 1.6, c: [0.85, 1.02, 1.15] }); this.fx.ring(f, this.s * 1.2, undefined, ICE); this.floor = floor; } private floor: ((p: THREE.Vector3) => number) | null = null;
  clear() { this.t = -1; this.group.visible = false; }
  /** `held`: giữ yêu thú ở giữa búp sen; trả về tên việc vừa xảy ra. */
  step(dt: number, root: THREE.Vector3 | null): '' | 'grip' | 'burst' {
    if (this.t < 0) return ''; const was = this.t, E = FROST.grow + FROST.shut; this.t += dt; if (root && this.t < FROST.grow) this.at.lerp(root, damp(22, dt)); /* búp còn đang mọc thì bám theo con thú */ const c = this.at.clone().setY(this.at.y + this.s * 0.45);
    if (this.t < E && Math.random() < dt * 40) { const a = Math.random() * 6.283, r = this.s * (0.5 + Math.random() * 0.8); this.fx.mote(new V(Math.cos(a) * r, Math.random() * this.s, Math.sin(a) * r).add(this.at), new V(-Math.cos(a), 0.4, -Math.sin(a)).multiplyScalar(2.2), 0.16, 1.1, ICE); }
    if (this.t > E + 1.9) this.clear(); if (was < FROST.grow && this.t >= FROST.grow) { this.lay(); return 'grip'; }
    if (was < E && this.t >= E) { this.fx.burst.flash(c, this.s * 2, ICE, 0.36); this.fx.burst.slash(c, this.s * 1.5, ICE, 0.34); this.fx.burst.pillar(this.at, this.s * 5, this.s * 0.8, ICE, 0.7); for (let i = 0; i < 46; i++) this.fx.mote(c, new V(Math.random() - 0.5, Math.random() * 0.7, Math.random() - 0.5).multiplyScalar(this.s * 3.2), 0.18, 1.6, ICE); this.fx.burst.petals(c, 60, [0.9, 1.35, 1.6], this.s * 1.3, 0.26); for (const r of [1, 1.8, 2.8]) this.fx.ring(this.at.clone().setY(this.at.y + 0.2), this.s * r, undefined, ICE); this.fx.puff(this.at, 40, { v: this.s * 1.3, up: 5, size: 1.6, a: 0.26, life: 1.7, c: [0.85, 1.02, 1.15] }); this.sound.shimmer(false); this.sound.thud(0.9); return 'burst'; } return '';
  }
  /** Trải lớp sương ra mặt đất quanh gốc sen. */
  private lay() { const P = this.rime.geometry.getAttribute('position') as THREE.BufferAttribute, U = this.rime.geometry.getAttribute('aU') as THREE.BufferAttribute, r = this.s * 1.75, p = new V(); this.rime.visible = this.low && !!this.floor; if (!this.rime.visible) return; for (let i = 0; i < P.count; i++) { p.set(this.at.x + U.getX(i) * r, this.at.y + 2, this.at.z + U.getY(i) * r); P.setXYZ(i, U.getX(i) * r / this.s, (clamp(this.floor!(p), this.at.y - 2.5, this.at.y + 2.5) + 0.10 - this.at.y) / this.s, U.getY(i) * r / this.s); } P.needsUpdate = true; }
  update() {
    const t = this.t, E = FROST.grow + FROST.shut; this.group.visible = t >= 0; if (t < 0) return; const g = sstep(0, FROST.grow, t), o = clamp((t - E) / 0.5, 0, 1), k = 1 - (1 - o) ** 3; this.group.position.copy(this.at); this.group.scale.setScalar(this.s); this.flower.scale.set(0.75 + 0.25 * g, Math.max(0.01, g) * (1 + 0.05 * Math.sin(Math.min(1, t / 0.5) * Math.PI)), 0.75 + 0.25 * g);
    this.flower.rotation.y = 0.5 * (1 - g) + k * 0.25; this.u.uOpen.value = 0.34 * (1 - g) + k * (1 - 0.34 * (1 - g)); this.u.uUp.value = g; this.u.uA.value = 1.02 - sstep(E + 0.45, E + 1.7, t) * 1.05; this.spikes.visible = this.low; this.u.uLate.value = clamp((t - E) / 0.22, 0, 1); this.u.uK.value = 1.1 * (1 - (1 - clamp((t - FROST.grow) / 0.8, 0, 1)) ** 2); if (t < FROST.grow) this.rime.visible = false; this.wind.visible = t < E + 0.4; this.wind.scale.set(1.05 + 1.6 * k, 1.25, 1.05 + 1.6 * k); this.shards.visible = t > E; this.u.uT.value = Math.max(0, t - E);
  }
}
