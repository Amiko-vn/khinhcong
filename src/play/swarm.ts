import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Hue } from '../core/burst';
import { swordParts } from '../world/sword';
import { NOISE } from '../core/qihand';
import { uTime } from '../core/shading';
import { clamp, damp, mix, sstep } from '../core/noise';

const V = THREE.Vector3, UP = new V(0, 1, 0), MAX = 190;
/** Vạn Kiếm Quyết, mỗi cảnh giới một thế trận.
 * `real`: số kiếm gây sát thương, `ghost`: kiếm ảnh chỉ để nhìn; `form`: thế trận lúc bắt quyết; `size`: kiếm to gấp mấy; `span`: cả đàn rời trận trong mấy giây; `speed`: bay nhanh cỡ nào; `spread`: kiếm ảnh rơi quanh mục tiêu rộng bao nhiêu mét; `solid`: 0 là kiếm khí trong, 1 là thép thật; `steel`, `gold`: màu thép và màu chuôi; `edge`: màu mép lưỡi; `king`: thanh kiếm mẹ từ trời giáng xuống sau cùng, dài bao nhiêu mét (0 là không có). */
interface Array_ { real: number; ghost: number; form: 'quat' | 'luan' | 'thien' | 'long' | 'mon'; size: number; span: number; speed: number; spread: number; solid: number; steel: number; gold: number; edge: Hue | null; king: number }
export const ARRAYS: Array_[] = [
  { real: 9, ghost: 0, form: 'quat', size: 1.15, span: 0.50, speed: 46, spread: 0, solid: 0, steel: 0x9fd4ea, gold: 0xbfe4f0, edge: null, king: 0 }, // Luyện Khí: chín thanh kiếm khí xoè quạt
  { real: 14, ghost: 12, form: 'luan', size: 1.2, span: 0.62, speed: 48, spread: 2.2, solid: 0.75, steel: 0x8fd8cc, gold: 0xd9e6e2, edge: null, king: 0 }, // Trúc Cơ: hai vòng kiếm luân xoay ngược chiều
  { real: 20, ghost: 44, form: 'thien', size: 1.35, span: 0.80, speed: 54, spread: 4.2, solid: 1, steel: 0xe8c987, gold: 0xe0a63c, edge: null, king: 9 }, // Kim Đan: thiên la kiếm trận, kiếm mưa từ trên cao
  { real: 28, ghost: 82, form: 'long', size: 1.35, span: 1.00, speed: 56, spread: 5.0, solid: 1, steel: 0x9a8ad8, gold: 0xe6c98c, edge: null, king: 13 }, // Nguyên Anh: hai dòng kiếm quấn quanh người như song long, điện chạy giữa các thanh
  { real: 40, ghost: 140, form: 'mon', size: 1.7, span: 1.25, speed: 72, spread: 7.5, solid: 1, steel: 0x6f92e0, gold: 0xf0b850, edge: [0.55, 1.0, 2.1], king: 22 }, // Hóa Thần: vạn kiếm quy tông, kiếm từ những cổng sáng trên trời chui ra
];

interface One { on: boolean; free: boolean; t: number; wait: number; /** Sát thương tính theo số này; kiếm ảnh thì bằng 0. */ id: number; k: number; r: number; r2: number; p: THREE.Vector3; v: THREE.Vector3; d: THREE.Vector3; mid: THREE.Vector3; end: THREE.Vector3; /** Cổng sáng nó chui ra. */ gate: THREE.Vector3; off: THREE.Vector3; to: THREE.Vector3; fix: boolean; plant: boolean; stuck: number; a: number; s: number; spin: number }

function forge() {
  const L = 1.2, p = swordParts(L, 0.058, 0.0125, 0.050), put = (g: THREE.BufferGeometry, e: number) => { const n = g.index ? g.toNonIndexed() : g.clone(); if (!n.getAttribute('normal')) n.computeVertexNormals(); return { p: n.getAttribute('position').array as Float32Array, n: n.getAttribute('normal').array as Float32Array, e }; };
  const h = 0.05, half = [[0, -1.35], [0.45, -0.62], [1.05, -0.12], [1.5, -0.42], [2.05, -0.10], [1.75, 0.42], [0.9, 0.62], [0, 0.72]], shape = new THREE.Shape([...half, ...half.slice(1, -1).reverse().map(q => [-q[0], q[1]])].map(q => new THREE.Vector2(q[0] * h, q[1] * h)));
  const guard = new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.006, bevelSegments: 1 }).translate(0, 0, -0.011), rod = (r: number, l: number, y: number, k = 8) => new THREE.CylinderGeometry(r, r, l, k, 1).scale(1, 1, 0.78).translate(0, y, 0), knob = new THREE.SphereGeometry(0.030, 8, 6).scale(1, 1.15, 0.8).translate(0, 0.272, 0);
  // khối riêng cho đàn kiếm: gần hai trăm thanh một lúc nên phải nhẹ
  const parts = [put(p.blade, 1), put(guard, 0), put(rod(0.0165, 0.205, 0.14), 0.4), put(rod(0.021, 0.014, 0.045), 0), put(rod(0.022, 0.014, 0.238), 0), put(knob, 0)], tot = parts.reduce((a, q) => a + q.p.length, 0), P = new Float32Array(tot), N = new Float32Array(tot), E = new Float32Array(tot / 3); let o = 0; for (const q of parts) { P.set(q.p, o); N.set(q.n, o); E.fill(q.e, o / 3, (o + q.p.length) / 3); o += q.p.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aE', new THREE.BufferAttribute(E, 1)); return g.rotateX(-Math.PI / 2).translate(0, 0, -L * 0.5);
}

/** Đàn kiếm của Vạn Kiếm Quyết. */
export class Swarm {
  group = new THREE.Group(); private all: One[] = []; private A = ARRAYS[0]; private n = 0; private blades: THREE.InstancedMesh; private tails: THREE.Mesh; private gates: THREE.InstancedMesh; private hue = { value: new THREE.Color() }; private u = { uSolid: { value: 0 }, uSteel: { value: new THREE.Color() }, uGold: { value: new THREE.Color() }, uEdge: { value: new THREE.Color() } };
  private tone: Hue = [1, 1, 1]; private t = 0; private arcT = 0; private aim = new V(0, 0, 1); private eye = new V(); private king: { o: THREE.Object3D | null; t: number; at: THREE.Vector3; low: number; done: boolean } = { o: null, t: -1, at: new V(), low: 0, done: false }; private spark = 0; private tier = 0;
  /** Đúc một thanh phi kiếm của cảnh giới này để làm kiếm mẹ. */ mint: (tier: number) => THREE.Object3D | null = () => null;
  constructor(private world: World, private player: Player, private fx: Effects) {
    const g = forge(), at = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage), aA = at(3); g.setAttribute('aA', aA);
    this.blades = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { uTime, uHue: this.hue, ...this.u },
      vertexShader: 'attribute vec3 aA; attribute float aE; varying vec3 vA, vN, vP, vL; varying float vE; void main(){ vA = aA; vE = aE; vL = position; vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalMatrix * mat3(instanceMatrix) * normal; vP = m.xyz; gl_Position = projectionMatrix * m; }',
      // aA: đã hiện tới đâu (từ mũi xuống chuôi), sáng thêm bao nhiêu, hạt giống
      fragmentShader: `uniform float uTime, uSolid; uniform vec3 uHue, uSteel, uGold, uEdge; varying vec3 vA, vN, vP, vL; varying float vE; ${NOISE}
        void main(){ float z = vL.z + 0.6, f = nn(vec3(vL.xy * 30.0, vL.z * 9.0) + vA.z * 40.0), show = z * 0.62 + 0.38 * f - (1.0 - vA.x) * 1.35; if (vA.x < 0.99 && show < 0.0) discard; float dn = -vP.z; if (smoothstep(0.5, 1.9, dn) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
          vec3 N = normalize(vN), E = normalize(-vP); if (dot(N, E) < 0.0) N = -N; vec3 R = reflect(-E, N), Rw = (vec4(R, 0.0) * viewMatrix).xyz; float fr = pow(1.0 - clamp(dot(N, E), 0.0, 1.0), 3.0), sun = max(0.0, dot(normalize(Rw), normalize(vec3(0.52, 0.5, 0.46))));
          vec3 env = mix(vec3(0.10, 0.11, 0.12), mix(vec3(0.62, 0.72, 0.82), vec3(0.20, 0.38, 0.70), smoothstep(0.05, 0.9, Rw.y)), smoothstep(-0.12, 0.10, Rw.y)) + vec3(1.6, 1.4, 1.1) * (pow(sun, 40.0) + 0.18 * pow(sun, 5.0));
          float x = abs(vL.x) / 0.058, blade = step(0.7, vE), grip = step(0.2, vE) * (1.0 - blade), edge = smoothstep(0.45, 0.92, x) * blade, fuller = smoothstep(0.26, 0.10, x) * blade, run = pow(0.5 + 0.5 * sin(vL.z * 7.0 - uTime * 9.0 + vA.z * 20.0), 3.0);
          vec3 metal = env * mix(mix(uGold, uSteel, blade), vec3(0.05, 0.06, 0.09), grip) * 1.15, glow = uHue * fuller * (0.30 + 1.1 * run) + (uEdge * 0.75 + 0.12) * edge + uHue * fr * 0.55;
          vec3 qi = uHue * (0.34 + 0.75 * fr + 0.28 * run) + (uHue * 0.6 + 0.35) * (edge * 0.7 + fuller * 0.5); vec3 c = mix(qi, metal + glow, uSolid) + (uHue * 0.9 + 0.25) * vA.y; if (vA.x < 0.99) c += (uHue * 1.6 + 0.5) * (1.0 - smoothstep(0.0, 0.10, show));
          gl_FragColor = vec4(c, mix(0.80, 1.0, uSolid)); }` }), MAX);
    // vệt kiếm: dải cong ba điểm, luôn xoay mặt về mắt nhìn
    const S = 14, tg = new THREE.InstancedBufferGeometry(), P: number[] = [], I: number[] = []; for (let i = 0; i <= S; i++) P.push(i / S, -1, 0, i / S, 1, 0); for (let i = 0; i < S; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tg.setIndex(I); tg.setAttribute('aP', at(4)); tg.setAttribute('aM', at(3)); tg.setAttribute('aQ', at(3));
    this.tails = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime, uHue: this.hue },
      vertexShader: 'attribute vec4 aP; attribute vec3 aM, aQ; varying vec3 vU; varying float vD; void main(){ float k = position.x; vec3 a = mix(aP.xyz, aM, k), b = mix(aM, aQ, k), p = mix(a, b, k), t = b - a + 1e-5, e = cameraPosition - p; vD = length(e); vec3 s = normalize(cross(t, e) + 1e-6); float w = 0.15 * (1.0 - 0.75 * k) * min(1.0, 0.25 + k * 9.0) + 0.0012 * vD; vU = vec3(k, position.y, abs(aP.w)); gl_Position = projectionMatrix * viewMatrix * vec4(p + s * position.y * w, 1.0); }',
      fragmentShader: 'varying vec3 vU; varying float vD; uniform float uTime; uniform vec3 uHue; void main(){ float x = abs(vU.y), f = pow(max(0.0, 1.0 - vU.x), 1.7), core = exp(-x * x * 22.0), halo = pow(max(0.0, 1.0 - x), 2.4), n = 0.78 + 0.22 * sin(vU.x * 38.0 - uTime * 30.0); gl_FragColor = vec4((uHue * halo * 0.40 * n + (uHue * 0.5 + 0.4) * core * f * 0.75) * f * vU.z * smoothstep(1.5, 4.0, vD), 1.0); }' }));
    // cổng sáng: gợn sóng trên không mà kiếm chui ra
    const q = new THREE.PlaneGeometry(2, 2); q.setAttribute('aA', at(3)); this.gates = new THREE.InstancedMesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uTime, uHue: this.hue }, vertexShader: 'attribute vec3 aA; varying vec3 vA; varying vec2 vU; void main(){ vA = aA; vU = position.xy; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vA; varying vec2 vU; uniform float uTime; uniform vec3 uHue; ${NOISE} void main(){ float r = length(vU); if (r > 1.0 || vA.x < 0.01) discard; vec2 c = vU / max(r, 1e-3); float w = nn(vec3(c * 1.8, uTime * 0.8 + vA.z * 9.0)) * 0.16, a = pow(0.5 + 0.5 * sin((r + w) * 24.0 - uTime * 11.0 + vA.z * 18.0), 7.0) * (1.0 - r) * 0.55 + exp(-pow((r + w * 0.5 - 0.86) * 24.0, 2.0)) * 0.6 + exp(-r * r * 9.0) * 0.55; gl_FragColor = vec4((uHue * 0.85 + 0.35 * exp(-r * r * 20.0)) * min(a, 1.5) * vA.x, min(a, 1.0) * 0.62 * vA.x); }` }), MAX);
    for (const m of [this.blades, this.tails, this.gates]) { m.frustumCulled = m.visible = false; this.group.add(m); } this.gates.renderOrder = 6; this.tails.renderOrder = 7; this.blades.renderOrder = 7;
    for (let i = 0; i < MAX; i++) this.all.push({ on: false, free: false, t: 0, wait: 0, id: 0, k: 0, r: 0, r2: 0, p: new V(), v: new V(), d: new V(0, 1, 0), mid: new V(), end: new V(), gate: new V(), off: new V(), to: new V(), fix: false, plant: false, stuck: 0, a: 0, s: 1, spin: 0 });
  }
  get busy() { return this.king.t >= 0 || this.all.some(s => s.on && !s.stuck); }
  /** Bắt quyết: kiếm hiện ra thành trận. */
  cast(tier: number, tone: Hue, next: () => number, goal: THREE.Vector3) {
    const A = this.A = ARRAYS[clamp(tier, 0, ARRAYS.length - 1)], p = this.player; this.tier = clamp(tier, 0, ARRAYS.length - 1); this.tone = tone; this.t = 0; this.n = A.real + A.ghost; { const m = Math.max(...tone); this.hue.value.setRGB(...(tone.map(c => (c / m) ** 1.3 * 1.25) as Hue)); } this.u.uSolid.value = A.solid; this.u.uSteel.value.set(A.steel); this.u.uGold.value.set(A.gold); this.u.uEdge.value.setRGB(...(A.edge ?? (this.hue.value.toArray() as Hue)));
    this.look(goal); let real = 0; this.all.forEach((s, i) => {
      s.on = i < this.n; if (!s.on) return; const hot = Math.floor(((i + 1) * A.real) / this.n) > real; if (hot) real++; s.id = hot ? next() : 0; s.k = i; s.r = Math.random(); s.r2 = Math.random(); s.free = s.fix = s.plant = false; s.stuck = 0; s.a = 0; s.spin = Math.random() * 6.283; s.s = A.size * (hot ? 1 : 0.72 + 0.3 * s.r); s.t = -(A.form === 'mon' ? s.r * 0.36 : (i / this.n) * 0.34);
      const q = new V(), d = new V(); this.slot(s, q, d); s.p.copy(q); if (A.form === 'quat' || A.form === 'luan') s.p.lerp(p.pos.clone().setY(p.pos.y + 1), 0.7); if (A.form === 'mon') s.p.addScaledVector(d, -1.6 * s.s); s.d.copy(d); s.mid.copy(s.p); s.end.copy(s.p);
    });
  }
  /** Mục tiêu cho cả trận quay mũi vào. */
  private look(goal: THREE.Vector3) { this.eye.copy(this.player.pos).setY(this.player.pos.y + 1.2); const d = goal.clone().sub(this.eye); if (d.lengthSq() > 4) this.aim.copy(d.normalize()); }
  /** Chỗ đứng và hướng mũi của một thanh trong trận. */
  private slot(s: One, q: THREE.Vector3, d: THREE.Vector3) {
    const p = this.player, A = this.A, f = new V(Math.sin(p.yaw), 0, Math.cos(p.yaw)), x = new V(f.z, 0, -f.x), n = this.n, i = s.k, u = n > 1 ? i / (n - 1) : 0.5, t = this.t, c = p.pos;
    if (A.form === 'quat') { const a = (u * 2 - 1) * 1.62; d.copy(x).multiplyScalar(Math.sin(a)).addScaledVector(UP, Math.cos(a)); q.copy(c).addScaledVector(f, -0.45).addScaledVector(d, 1.55 + (i % 2) * 0.42); q.y += 1.25 + Math.sin(s.t * 5 + a * 6) * 0.05; }
    else if (A.form === 'luan') { const out = i < A.real, k = out ? i / A.real : (i - A.real) / A.ghost, a = k * 6.283 + (out ? 1 : -1) * (0.5 + t * 2.6 + t * t * 4), r = out ? 2.25 : 1.35; d.copy(x).multiplyScalar(Math.sin(a)).addScaledVector(UP, Math.cos(a)); q.copy(c).addScaledVector(f, out ? -0.55 : -0.8).addScaledVector(d, r); q.y += 1.45; }
    else if (A.form === 'thien') { // ba vòng đồng tâm treo trên đầu, mặt trận nghiêng về mục tiêu
      const R = i % 3, m = Math.ceil(n / 3), a = (Math.floor(i / 3) / m) * 6.283 + (R % 2 ? -1 : 1) * t * (1.2 - R * 0.25) + R, r = 1.5 + R * 1.15, z = this.aim, X = new V().crossVectors(UP, z).normalize(), Y = new V().crossVectors(z, X); q.copy(c).addScaledVector(UP, 3.9).addScaledVector(z, 6.5 - R * 0.8).addScaledVector(X, Math.cos(a) * r).addScaledVector(Y, Math.sin(a) * r); d.copy(z); }
    else if (A.form === 'long') { // hai dòng kiếm xoắn từ dưới chân lên quá đầu, mũi nối đuôi nhau
      const h = i % 2, k = Math.floor(i / 2) / (n / 2), w = (k + t * 0.55) % 1, a = w * 11 + h * Math.PI + t * 1.5, r = 1.5 + 1.5 * Math.sin(w * Math.PI * 0.9) + w * 0.3, y = 0.2 + w * 4.6; q.copy(c).add(new V(Math.cos(a) * r, y, Math.sin(a) * r)); d.set(-Math.sin(a), 0.42, Math.cos(a)).normalize(); }
    else { // vòm trời đầy cổng sáng hai bên và trên đầu
      const z = this.aim, X = new V().crossVectors(UP, z).normalize(), Y = new V().crossVectors(z, X), g = i * 2.39996, r = 3.2 + 13 * Math.sqrt((i + 0.5) / n), cx = Math.cos(g) * r * 1.45, cy = Math.abs(Math.sin(g)) * r * 0.50 + 2.2; q.copy(c).addScaledVector(z, 9 + s.r * 9 - Math.abs(cx) * 0.12).addScaledVector(X, cx).addScaledVector(Y, cy); d.copy(z).addScaledVector(X, -cx * 0.03).normalize(); }
  }
  /** Phát chiêu. */
  release(goal: THREE.Vector3, ground: (p: THREE.Vector3) => number) {
    const A = this.A; this.look(goal); const L = this.all.filter(s => s.on); L.forEach((s, i) => { s.free = true; s.t = 0; const u = i / Math.max(1, L.length - 1); s.wait = A.span * (A.form === 'quat' ? Math.abs(u * 2 - 1) : A.form === 'mon' ? s.r : A.form === 'long' ? 1 - ((Math.floor(s.k / 2) / (this.n / 2) + this.t * 0.55) % 1) : u);
      if (s.id) s.off.set(0, 0, 0); else { const a = Math.random() * 6.283, r = A.spread * Math.sqrt(0.06 + 0.94 * Math.random()); s.off.set(Math.cos(a) * r, 0, Math.sin(a) * r); } });
    if (A.king) { const K = this.king; if (K.o) this.group.remove(K.o); K.o = this.mint(this.tier); if (K.o) { this.group.add(K.o); K.o.visible = false; K.t = 0; K.done = false; K.at.copy(goal); K.low = ground(goal); } }
  }
  /** Bị ngắt giữa chừng: trận tan. */
  drop() { for (const s of this.all) if (s.on && !s.free) s.on = false; }
  clear() { for (const s of this.all) s.on = false; this.king.t = -1; if (this.king.o) this.king.o.visible = false; }

  step(dt: number, goal: THREE.Vector3, ground: (p: THREE.Vector3) => number, touch: (id: number, p: THREE.Vector3, r: number, d: THREE.Vector3) => THREE.Vector3 | null, next: () => number) {
    if (!this.busy && !this.all.some(s => s.on)) return 0; this.t += dt; let kick = 0; const p = this.player, A = this.A, B = this.fx.burst, q = new V(), d = new V(); if (!this.all.some(s => s.on && s.free && s.t >= s.wait)) this.look(goal);
    for (const s of this.all) if (s.on) {
      s.t += dt; if (s.stuck) { s.stuck -= dt; if (s.stuck <= 0) s.on = false; continue; }
      if (!s.free || s.t < s.wait) {
        this.slot(s, q, d); const mon = A.form === 'mon'; if (mon) q.addScaledVector(d, -1.6 * s.s * (1 - sstep(0, 0.5, s.t + (s.free ? 1 : 0)))); s.p.lerp(q, damp(mon ? 24 : s.free ? 30 : 15, dt)); const near = s.free ? sstep(s.wait - 0.16, s.wait, s.t) : 0; q.copy(goal).sub(s.p).normalize(); s.d.copy(d).lerp(q, A.form === 'thien' || mon ? 1 : near).normalize();
        // đà lúc rời trận: quạt và kiếm luân bung ra ngoài rồi mới uốn vào, thiên la vọt lên cao rồi đổ xuống
        s.v.copy(s.d).multiplyScalar(mon ? 40 : 16); if (A.form === 'quat') s.v.addScaledVector(d, 15); if (A.form === 'luan') s.v.addScaledVector(d, 20); if (A.form === 'thien') s.v.multiplyScalar(0.5).addScaledVector(UP, 26 + 14 * s.r).addScaledVector(new V(s.r2 - 0.5, 0, s.r - 0.5), 26); if (A.form === 'long') s.v.copy(d).multiplyScalar(30); s.fix = false; continue;
      }
      if (!s.fix) { s.fix = true; s.to.copy(goal).add(s.off); const g = ground(s.to); s.plant = !s.id && A.spread > 0 && goal.y - g < 6; if (s.plant) s.to.y = g; else s.to.y += s.id ? 0 : (s.r - 0.5) * A.spread; if (s.plant) s.off.y = s.to.y - goal.y; else s.off.y = s.to.y - goal.y; }
      const to = q.copy(goal).add(s.off).sub(s.p), l = to.length(), u = s.t - s.wait; to.divideScalar(l || 1); const sp = A.speed + Math.max(0, p.vel.dot(to)), w = to.clone().multiplyScalar(sp);
      if (A.form === 'long' || A.form === 'luan') { const X = d.crossVectors(UP, to).normalize(), Y = new V().crossVectors(to, X), a = s.t * 9 + s.k * 0.35, m = Math.min(1, l / 16) * sp * (A.form === 'long' ? 0.5 : 0.36); w.addScaledVector(X, Math.cos(a) * m).addScaledVector(Y, Math.sin(a) * m); }
      s.v.lerp(w, damp((A.form === 'thien' ? 1.2 : 4) + u * 16, dt)); s.d.copy(s.v).normalize(); const go = s.v.length() * dt; if (s.id) { const h = this.world.raycast(s.p, s.d, go + 0.3); s.p.addScaledVector(s.v, dt); if (touch(s.id, s.p, 0.7, s.d)) { s.on = false; kick = Math.max(kick, 0.18); continue; } if (h || l < 1 || u > 1.7) { s.on = false; if (h || l < 1) { B.flash(s.p, 2.0 + this.tier * 0.35, this.tone, 0.22); this.fx.puff(s.p, 4, { v: 2, up: 2, size: 0.5, a: 0.2 }); } } }
      else { s.p.addScaledVector(s.v, dt); if (l < go + 0.5 || u > 1.7) { if (s.plant && u <= 1.7) { s.p.copy(goal).add(s.off).addScaledVector(s.d, -0.38 * s.s); s.stuck = 0.75 + s.r * 0.6; s.a = Math.max(s.a, 0.9); for (let i = 0; i < 3; i++) this.fx.mote(s.p, new V(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(9), 0.10, 0.5, this.tone); if (s.r < 0.3) this.fx.puff(s.p, 3, { v: 2.5, up: 2, size: 0.6, a: 0.22 }); if (s.r2 < 0.14) B.flash(s.p, 1.8, this.tone, 0.2); kick = Math.max(kick, 0.08); } else { s.on = false; this.fx.mote(s.p, s.v.clone().multiplyScalar(0.2), 0.14, 0.4, this.tone); } } }
    }
    if (A.form === 'long' && (this.arcT -= dt) <= 0) { this.arcT = 0.05; const L = this.all.filter(s => s.on && !s.stuck && s.t > 0), a = L[Math.floor(Math.random() * L.length)]; if (a) { const b = L.filter(s => s !== a && s.p.distanceToSquared(a.p) < 20)[0]; if (b) B.arc(() => a.p, () => b.p, 0.02, this.tone, 0.16, 0.2); } }
    kick = Math.max(kick, this.reign(dt, goal, ground, touch, next)); return kick;
  }
  /** Kiếm mẹ: hiện ra giữa trời, giáng thẳng xuống mục tiêu, cắm đó một lúc rồi tan. */
  private reign(dt: number, goal: THREE.Vector3, ground: (p: THREE.Vector3) => number, touch: (id: number, p: THREE.Vector3, r: number, d: THREE.Vector3) => THREE.Vector3 | null, next: () => number) {
    const K = this.king, o = K.o; if (K.t < 0 || !o) return 0; const was = K.t, A = this.A, L = A.king, on = A.span * 0.45, hold = 0.42, fall = 0.20, B = this.fx.burst; K.t += dt; const t = K.t - on; if (t < 0) return 0; if (t < hold + fall * 0.5) { K.at.lerp(goal, was < on ? 1 : damp(14, dt)); K.low = ground(K.at); }
    const deep = goal.y - K.low < 6 ? K.low : K.at.y - L * 0.25, high = L * 0.9 + 9, f = clamp((t - hold) / fall, 0, 1), y = mix(deep + high, deep, f * f), show = sstep(0, 0.30, t); o.visible = true; o.position.set(K.at.x, y + L * 0.44, K.at.z); o.scale.setScalar((L / (o.userData.len as number)) * (0.35 + 0.65 * show) * (1 - sstep(hold + fall + 0.75, hold + fall + 1.05, t)));
    o.rotation.set(Math.PI / 2, 0, (1 - show) * 2.4 + o.userData.turn, 'YXZ'); o.rotation.y = Math.atan2(this.aim.x, this.aim.z);
    if (was < on) { const c = K.at.clone().setY(deep + high + L * 0.4); B.rune(c, UP, L * 0.55, this.tone, hold + 0.7, 1.6); B.flash(c, L * 0.8, this.tone, 0.35); }
    if (Math.random() < dt * 90) this.fx.mote(o.position.clone().add(new V((Math.random() - 0.5) * L * 0.2, (Math.random() - 0.5) * L, (Math.random() - 0.5) * L * 0.2)), new V(0, 2 + Math.random() * 3, 0), 0.16, 0.7, this.tone);
    if (f >= 1 && !K.done) { K.done = true; const c = K.at.clone().setY(deep + 0.15); touch(next(), K.at, 2 + L * 0.16, new V(0, -1, 0)); B.flash(c.clone().setY(c.y + 1.2), L * 1.1, this.tone, 0.32); B.rune(c, UP, Math.min(L * 0.62, 9), this.tone, 1.5, 1); B.pillar(c, L * 2.4, L * 0.24, this.tone, 0.45); for (const r of [0.45, 0.85, 1.3]) this.fx.ring(c, L * r, undefined, this.tone); this.fx.puff(c, 34, { v: L * 0.8, up: 5, size: 1.2, a: 0.3, life: 1.3 }); for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283; this.fx.mote(c, new V(Math.cos(a) * L, 3 + Math.random() * L, Math.sin(a) * L).multiplyScalar(0.4 + Math.random() * 0.7), 0.2, 1.0, this.tone); } if (this.tier === 3) for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; B.arc(c.clone().setY(c.y + L * 0.7), c.clone().add(new V(Math.cos(a) * L * 0.7, 0.2, Math.sin(a) * L * 0.7)), 0.07, this.tone, 0.5, 0.2, 1); } return 0.5 + L * 0.03; }
    if (t > hold + fall + 1.06) { K.t = -1; o.visible = false; this.group.remove(o); K.o = null; } return 0;
  }

  update(dt: number, cam: THREE.Vector3) {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), S = new V(), Z = new V(0, 0, 1), aA = this.blades.geometry.getAttribute('aA') as THREE.InstancedBufferAttribute, G = this.tails.geometry as THREE.InstancedBufferGeometry, aP = G.getAttribute('aP') as THREE.InstancedBufferAttribute, aM = G.getAttribute('aM') as THREE.InstancedBufferAttribute, aQ = G.getAttribute('aQ') as THREE.InstancedBufferAttribute, gA = this.gates.geometry.getAttribute('aA') as THREE.InstancedBufferAttribute; let n = 0, g = 0; void cam;
    for (const s of this.all) {
      const fly = s.free && s.t >= s.wait && !s.stuck, show = s.on && s.t > 0; s.a = show ? (s.stuck ? Math.min(s.a, s.stuck / 0.4) : Math.min(1, s.a + dt * (this.A.form === 'mon' ? 7 : 5))) : Math.max(0, s.a - dt * 7); if (s.a <= 0.01) { s.mid.copy(s.p); s.end.copy(s.p); continue; }
      s.mid.lerp(s.p, damp(s.stuck ? 9 : 17, dt)); s.end.lerp(s.mid, damp(s.stuck ? 8 : 12, dt)); Q.setFromUnitVectors(Z, s.d); Q.multiply(R.setFromAxisAngle(Z, s.spin + (fly ? s.t * 7 : 0))); this.blades.setMatrixAt(n, M.compose(s.p, Q, S.setScalar(s.s))); aA.setXYZ(n, s.a, fly ? 0.12 : s.stuck ? 0.25 * clamp(s.stuck, 0, 1) : 0.5 * (1 - s.a) + 0.03, s.r);
      aP.setXYZW(n, s.p.x - s.d.x * 0.4 * s.s, s.p.y - s.d.y * 0.4 * s.s, s.p.z - s.d.z * 0.4 * s.s, (s.id ? 1 : 0.6) * s.a * (fly || s.stuck ? 1 : 0.55)); aM.setXYZ(n, s.mid.x, s.mid.y, s.mid.z); aQ.setXYZ(n, s.end.x, s.end.y, s.end.z); n++;
      if (this.A.form === 'mon' && s.r2 < 0.5 && (!s.free || s.t < s.wait + 0.3)) { const w = sstep(-0.05, 0.22, s.t + (s.free ? 1 : 0)) * (s.free ? 1 - sstep(s.wait, s.wait + 0.3, s.t) : 1); if (!fly) s.gate.copy(s.p).addScaledVector(s.d, 0.1); this.gates.setMatrixAt(g, M.compose(s.gate, Q.setFromUnitVectors(Z, fly ? this.aim : s.d), S.setScalar((0.6 + s.r * 0.7) * (0.4 + 0.6 * w)))); gA.setXYZ(g, w, 0, s.r2); g++; }
    }
    this.blades.count = n; G.instanceCount = n; this.gates.count = g; this.blades.visible = this.tails.visible = n > 0; this.gates.visible = g > 0; if (n) { this.blades.instanceMatrix.needsUpdate = true; for (const a of [aA, aP, aM, aQ]) a.needsUpdate = true; } if (g) { this.gates.instanceMatrix.needsUpdate = gA.needsUpdate = true; }
  }
}
