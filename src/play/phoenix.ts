import * as THREE from 'three';
import { uTime } from '../core/shading';
import { FIRE, GOLD } from '../core/burst';
import { Flames } from '../core/flame';
import { relief, type Relic } from './relic';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { clamp, damp, sstep } from '../core/noise';
import { NOISE } from '../core/qihand';

const V = THREE.Vector3;
/** Hoả Phượng Liệu Nguyên. `span`: từ mào tới chót đuôi theo cảnh giới, mét; `rush`: từ lúc phóng tới lúc trúng, giây; `burn`: đám cháy để lại đốt thêm mấy lần, mỗi lần cách `tick` giây. */
export const PHOENIX = { span: [8.5, 10, 11.5, 13.5, 16, 19, 20.5, 22, 23.5, 26], rush: 0.62, burn: 4, tick: 0.4 };
/** Tranh phượng là một tấm chạm nổi, trong shader thì cánh vỗ, đuôi lượn sóng, lúc bổ xuống thì cụp cánh lại. Đầu ở phía -z. */
const BEND = /* glsl */ `uniform float uPh, uAmp, uLift, uFold, uSway; varying vec2 vU; varying vec3 vN, vE; varying float vZ;
  void bend(inout vec3 p, inout vec3 n){ float s = abs(p.x), d = sign(p.x), k = smoothstep(0.03, 0.62, s), w = smoothstep(-0.36, -0.48, p.z) * smoothstep(0.03, 0.12, s), a = (uLift + uAmp * sin(uPh - k * 1.5)) * w * (0.55 + 0.75 * k), m = a * 0.62, t = smoothstep(-0.46, 0.0, p.z); // góc gập tăng dần ra đầu cánh
    float y = p.y; p.x = d * (s * cos(m) * (1.0 - 0.42 * uFold * w) - y * sin(a)); p.y = s * sin(m) + y * cos(a); p.z += w * s * uFold * 0.75; n = vec3(n.x * cos(a) - d * n.y * sin(a), d * n.x * sin(a) + n.y * cos(a), n.z);
    p.y += t * (0.055 * sin(uSway - p.z * 7.0) - 0.06 * t); p.x += t * (0.045 * sin(uSway * 0.8 - p.z * 6.0 + p.x * 3.0) + p.x * 0.25 * sin(uSway * 0.6)); }`;
type State = 'off' | 'coil' | 'rush' | 'climb';

/** Phượng hoàng lửa: xoè cánh trên đầu người gọi, bổ vào yêu thú, để lại một biển lửa rồi vút lên trời tan đi. */
export class Phoenix {
  group = new THREE.Group(); flames = new Flames(); state: State = 'off'; private bird: THREE.Mesh; private aura: THREE.Mesh; private t = 0; private s = 5; private pos = new V(); private dir = new V(0, 0, 1); private a = new V(); private b = new V(); private home = new V(); private side = 1; private boost = 1; private fire: { p: THREE.Vector3; t: number; n: number } | null = null; private ready = false;
  /** Dáng bay: vỗ mạnh cỡ nào, vỗ nhanh cỡ nào, cánh vểnh, cánh cụp, ngẩng người. */ private want = { amp: 0.4, rate: 6, lift: 0.2, fold: 0, tilt: 1 }; private now = { ...this.want };
  private u = { uTime, uA: { value: 0 }, uPh: { value: 0 }, uAmp: { value: 0 }, uLift: { value: 0 }, uFold: { value: 0 }, uSway: { value: 0 }, uMap: { value: null as THREE.Texture | null }, uNor: { value: null as THREE.Texture | null }, uMask: { value: null as THREE.Texture | null } };
  constructor(private fx: Effects, private sound: Sound) {
    const vertexShader = (aura: boolean) => `${BEND} void main(){ vec3 p = position, n = ${aura ? 'vec3(0.0, 1.0, 0.0)' : 'normal'}; vU = uv; vZ = p.z; bend(p, n); vec4 w = modelMatrix * vec4(p, 1.0); vN = mat3(modelMatrix) * n; vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, blank = new THREE.PlaneGeometry(0.01, 0.01);
    this.bird = new THREE.Mesh(blank, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: this.u, vertexShader: vertexShader(false), fragmentShader: `uniform float uTime, uA; uniform sampler2D uMap, uNor, uMask; varying vec2 vU; varying vec3 vN, vE; varying float vZ; ${NOISE}
      void main(){ vec3 M = texture2D(uMask, vU).rgb, E = normalize(vE), N = normalize(vN); if (dot(N, E) < 0.0) N = -N; vec3 tn = texture2D(uNor, vU).xyz * 2.0 - 1.0; float z = length(vE), w = nn(vec3(vU * vec2(11.0, 9.0) + vec2(0.0, uTime * 1.7), uTime * 0.8)) * 0.6 + nn(vec3(vU * vec2(30.0, 22.0) + vec2(0.0, uTime * 3.4), uTime * 1.3)) * 0.4, rim = smoothstep(0.30, 0.0, M.b);
      float gone = uA * 1.35 - w * 0.55 - rim * 0.45 - (1.0 - uA) * 0.8; if (gone < 0.0 || smoothstep(2.0, 6.0, z) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
      vec3 t = texture2D(uMap, vU + (w - 0.5) * vec2(0.010, 0.016) * rim).rgb; float l = dot(t, vec3(0.35, 0.5, 0.15)), f = pow(1.0 - max(0.0, dot(N, E)), 2.0), lit = 0.72 + 0.55 * dot(tn, normalize(vec3(0.35, 0.55, 0.75))), run = smoothstep(0.50, 0.78, w);
      vec3 c = t * t * vec3(1.75, 1.45, 1.25) * lit + t * 0.55; c += vec3(1.9, 0.62, 0.07) * run * (0.18 + 0.65 * l) + vec3(1.7, 0.40, 0.03) * (rim * 0.30 + f * 0.25) + vec3(1.6, 1.0, 0.35) * pow(l, 3.0) * 0.9; c += vec3(2.4, 0.9, 0.12) * smoothstep(0.16, 0.0, gone) * 0.9; gl_FragColor = vec4(c, 0.98); }` }));
    // hào quang lửa: cùng tấm hình, loang ra ngoài đường viền rồi bốc ngược về phía đuôi
    this.aura = new THREE.Mesh(blank, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u, vertexShader: vertexShader(true), fragmentShader: `uniform float uTime, uA; uniform sampler2D uMask; varying vec2 vU; varying vec3 vE; varying float vZ; ${NOISE}
      void main(){ float a = nn(vec3(vU * vec2(9.0, 5.0) + vec2(0.0, uTime * 3.2), uTime * 0.6)), b = nn(vec3(vU * vec2(24.0, 11.0) + vec2(0.0, uTime * 6.0), uTime)); vec2 q = vU + vec2((a - 0.5) * 0.10, 0.045 + a * 0.11 + (b - 0.5) * 0.05); float m = textureLod(uMask, q, 3.6).r * 0.62 + textureLod(uMask, vU + vec2(0.0, 0.02), 5.0).r * 0.38, n = a * 0.55 + b * 0.45, k = smoothstep(0.20, 0.85, m + (n - 0.5) * 0.9) * uA * smoothstep(2.0, 7.0, length(vE));
      vec2 e = smoothstep(vec2(0.0), vec2(0.05), vU) * smoothstep(vec2(0.0), vec2(0.05), 1.0 - vU); k *= e.x * e.y; if (k < 0.004) discard; vec3 c = mix(vec3(1.0, 0.10, 0.008), vec3(1.7, 0.58, 0.07), smoothstep(0.2, 0.9, k * (0.5 + n))); gl_FragColor = vec4(c * k * 0.85, k * 0.35); }` }));
    this.bird.renderOrder = 7; this.aura.renderOrder = 6; for (const m of [this.aura, this.bird]) { m.frustumCulled = false; m.visible = false; this.group.add(m); } this.group.add(this.flames.mesh);
  }
  /** Nạp hình phượng. */
  async load() { const r: Relic = await relief('thuat/ph'); this.u.uMap.value = r.map; this.u.uNor.value = r.nor; this.u.uMask.value = r.mask; r.geo.computeVertexNormals(); this.bird.geometry = r.geo; const g = new THREE.PlaneGeometry(r.wide, 1, 36, 30).rotateX(-Math.PI / 2).translate(0, -0.012, -0.5); this.aura.geometry = g; this.ready = true; return [r.map, r.nor, r.mask]; }
  get busy() { return this.state === 'coil' || this.state === 'rush'; }
  /** Gọi ra: xoè cánh trên đầu người. */
  call(p: THREE.Vector3, yaw: number, rank: number) { if (!this.ready) { this.load().catch(() => {}); } this.home.copy(p); const r = clamp(rank, 0, PHOENIX.span.length - 1); this.s = PHOENIX.span[r]; this.boost = 1 + r * 0.12; this.state = 'coil'; this.t = 0; this.dir.set(Math.sin(yaw), 0, Math.cos(yaw)); this.pos.copy(p).setY(p.y + 3); this.sound.screech(0.7); }
  release(goal: THREE.Vector3) { if (this.state !== 'coil') return; this.state = 'rush'; this.t = 0; this.a.copy(this.pos); this.side = Math.random() < 0.5 ? 1 : -1; const d = new V().subVectors(goal, this.pos), x = new V(-d.z, 0, d.x).normalize(); this.b.copy(this.pos).addScaledVector(d, 0.42).addScaledVector(x, this.side * d.length() * 0.24).setY(Math.max(this.pos.y, goal.y) + 7); this.sound.screech(1); this.sound.whoosh(1); }
  stop() { if (this.state === 'coil') { this.state = 'climb'; this.t = 0.9; } }
  clear() { this.state = 'off'; this.fire = null; this.flames.clear(); this.bird.visible = this.aura.visible = false; }
  /** Điểm trên mình phượng: `x` ra đầu cánh (-1 tới 1), `z` từ đầu (0) xuống chót đuôi (1). */
  private spot(x: number, z: number) { return new V(x * 0.62, Math.abs(x) * Math.sin(this.now.lift + this.now.amp * Math.sin(this.u.uPh.value - Math.abs(x) * 1.5)) * 0.4, z - 1).multiply(new V(1 - 0.42 * this.now.fold, 1, 1)).applyMatrix4(this.bird.matrixWorld); }
  /** Lửa rớt lại sau đầu cánh và chót đuôi, vẫn còn đà bay theo phượng. */
  private lick(n: number, dt: number) { const v = this.speed.clone().multiplyScalar(0.45); for (let i = 0; i < n; i++) { if (Math.random() > dt * 60) continue; const tail = Math.random() < 0.45, x = tail ? (Math.random() - 0.5) * 0.35 : (Math.random() < 0.5 ? -1 : 1) * (0.55 + 0.45 * Math.random()), p = this.spot(x, tail ? 0.72 + 0.28 * Math.random() : 0.42 + 0.12 * Math.random()); this.flames.add(p, v.clone().add(new V(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).multiplyScalar(2)), this.s * (0.055 + 0.05 * Math.random()), 0.5); if (Math.random() < 0.7) this.fx.mote(p, v.clone().multiplyScalar(0.5).add(new V(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(4)), 0.15, 1.1, FIRE); } } private speed = new V();
  /** `boom`: vừa đâm trúng, `burn`: đám cháy đốt thêm một lần ở `ember`. */
  step(dt: number, p: THREE.Vector3, goal: THREE.Vector3, floor: (p: THREE.Vector3) => number): '' | 'boom' | 'burn' {
    let say: '' | 'boom' | 'burn' = ''; this.t += dt; const W = this.want, old = this.pos.clone();
    if (this.state === 'coil') { const k = sstep(0, 0.7, this.t), d = new V().subVectors(goal, p).normalize(); this.dir.lerp(d.setY(d.y * 0.4), damp(4, dt)).normalize(); this.home.copy(p); this.pos.copy(p).addScaledVector(this.dir, 3 + this.s * 0.62).setY(p.y + 1.6 + k * this.s * 0.44); W.amp = 0.42; W.rate = 6.5; W.lift = 0.16; W.fold = 0; W.tilt = 1.3; this.lick(2, dt); }
    else if (this.state === 'rush') {
      const k = Math.min(1, this.t / PHOENIX.rush), e = k * k * (1.7 - 0.7 * k), q = this.pos.clone(); this.pos.set(0, 0, 0).addScaledVector(this.a, (1 - e) ** 2).addScaledVector(this.b, 2 * e * (1 - e)).addScaledVector(goal, e * e); const d = q.subVectors(this.pos, q); if (d.lengthSq() > 1e-6) this.dir.lerp(d.normalize(), damp(16, dt)).normalize(); W.amp = k < 0.3 ? 0.55 : 0.10; W.rate = 9; W.lift = 0.22; W.fold = 0.75 * sstep(0.3, 0.75, k); W.tilt = 1.3 - 1.05 * k * k; this.lick(5, dt);
      if (k >= 1) {
        say = 'boom'; this.state = 'climb'; this.t = 0; const c = goal.clone(), f = c.clone().setY(floor(c)), B = this.fx.burst, s = this.s * 0.42 * this.boost; this.fire = { p: c.y - f.y < this.s * 0.7 ? f : c.clone(), t: 0, n: 0 };
        B.flash(c, s * 3, FIRE, 0.4); B.flash(c, s * 1.7, GOLD, 0.26); B.slash(c, s * 1.8, FIRE, 0.36); B.petals(c, 60, FIRE, 13, 0.3); for (const r of [1.2, 2.2, 3.4]) this.fx.ring(this.fire.p.clone().setY(this.fire.p.y + 0.2), s * r, undefined, FIRE); this.fx.puff(f, 36, { v: 12, up: 6, size: 1.8, a: 0.3, life: 1.6, c: [0.42, 0.30, 0.24] });
        for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, q = Math.random() ** 0.7 * s * 0.8; this.flames.add(f.clone().add(new V(Math.cos(a) * q, -0.1 * s, Math.sin(a) * q)), new V(Math.cos(a), s * (0.2 + 1.1 * Math.random()), Math.sin(a)), s * (0.6 + 0.9 * Math.random()) * (1.2 - 0.5 * q / s), 1.0); }
        for (let i = 0; i < 48; i++) { const d = new V(Math.random() - 0.5, Math.random() * 0.8 - 0.1, Math.random() - 0.5).normalize(); this.flames.add(c.clone().addScaledVector(d, s * 0.3), d.multiplyScalar(s * (1.5 + Math.random() * 2.6)), s * (0.30 + Math.random() * 0.35), 0.7); if (i < 40) this.fx.mote(c, d.clone().multiplyScalar(5 + Math.random() * 2).setY(3 + Math.random() * 12), 0.24, 1.5, FIRE); }
      }
    } else if (this.state === 'climb') { const k = clamp(this.t / 1.5, 0, 1); this.dir.lerp(new V(this.dir.x * 0.3 + this.side * 0.12, 1, this.dir.z * 0.3).normalize(), damp(4.5, dt)).normalize(); this.pos.addScaledVector(this.dir, (this.s * 1.5 + 14 * k) * dt); W.amp = 0.5; W.rate = 8; W.lift = 0.12; W.fold = 0; W.tilt = 1.35; this.lick(4, dt); if (k >= 1) { this.state = 'off'; this.fx.burst.petals(this.pos, 40, FIRE, 7, 0.3); } }
    this.speed.subVectors(this.pos, old).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 30);
    if (this.fire) { const f = this.fire; f.t += dt; const on = PHOENIX.burn * PHOENIX.tick, r = this.s * 0.46; if (f.t < on) for (let i = 0; i < 3; i++) if (Math.random() < dt * 42) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * r; this.flames.add(new V(Math.cos(a) * q, 0.1, Math.sin(a) * q).add(f.p), new V(0, 1.5 + Math.random() * 2.5, 0), this.s * (0.14 + 0.16 * Math.random()) * (1 - 0.5 * (f.t / on)), 0.85); }
      if (f.n < PHOENIX.burn && f.t > (f.n + 1) * PHOENIX.tick) { f.n++; if (!say) say = 'burn'; } if (f.t > on + 0.2) this.fire = null; } return say;
  }
  get ember() { return this.fire?.p ?? this.pos; }
  update(dt: number) {
    const on = this.state !== 'off' && this.ready; this.bird.visible = this.aura.visible = on; if (on) {
      const w = this.now, k = damp(7, dt), u = this.u; for (const q of Object.keys(w) as (keyof typeof w)[]) w[q] += (this.want[q] - w[q]) * k; u.uPh.value += dt * w.rate; u.uSway.value += dt * 4.5; u.uAmp.value = w.amp; u.uLift.value = w.lift; u.uFold.value = w.fold;
      u.uA.value = this.state === 'coil' ? sstep(0, 0.55, this.t) : this.state === 'climb' ? 1 - sstep(0.5, 1.5, this.t) : 1;
      // lưng phượng luôn hướng lên và về phía người gọi, thân ngẩng so với hướng bay để từ sau vẫn thấy trọn đôi cánh
      const F = this.dir, back = new V().subVectors(this.home, this.pos).setY(0); if (back.lengthSq() > 1e-4) back.normalize(); const D = back.multiplyScalar(0.8).add(new V(0, 1, 0)); D.addScaledVector(F, -D.dot(F)); if (D.lengthSq() < 1e-4) D.set(0, 0, 1); D.normalize(); const up = Math.asin(clamp(F.y, -1, 1)), tilt = w.tilt - Math.max(up, up * 0.4), c = Math.cos(tilt), s = Math.sin(tilt), f = F.clone().multiplyScalar(c).addScaledVector(D, s), d = D.multiplyScalar(c).addScaledVector(F, -s), z = f.clone().negate(), x = new V().crossVectors(d, z).normalize(), size = this.s * (0.55 + 0.45 * u.uA.value);
      for (const m of [this.bird, this.aura]) { m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, d, z)); m.scale.setScalar(size); m.position.copy(this.pos).addScaledVector(z, size * 0.62); m.updateMatrixWorld(); }
    } this.flames.update(dt);
  }
}
