import * as THREE from 'three';
import { clamp, sstep } from './noise';

/** Hiệu ứng trúng đòn và trận pháp: chớp toả tia, vết chém, trận đồ, cột sáng, cánh hoa. */
const V = THREE.Vector3;
export type Hue = [number, number, number];
export const JADE: Hue = [0.55, 1.55, 1.7], GOLD: Hue = [2.0, 1.25, 0.42], VIOLET: Hue = [1.05, 0.8, 2.2], FIRE: Hue = [2.3, 0.75, 0.16], WHITE: Hue = [1.6, 1.6, 1.5];

/** Trận đồ vẽ sẵn: các vòng tròn, tám quẻ, sao tám cánh và một vành chữ triện tự bịa. */
function circle() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; g.translate(S / 2, S / 2); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
  const ring = (r: number, w: number) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }; ring(496, 5); ring(478, 2); ring(396, 4); ring(384, 1.5); ring(262, 3); ring(150, 4); ring(140, 1.5);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 36; i++) { g.save(); g.rotate((i / 36) * Math.PI * 2); g.translate(0, -437); g.lineWidth = 4.5; for (let k = 0; k < 5; k++) { const x = (Math.floor(rnd() * 3) - 1) * 13, y = (Math.floor(rnd() * 4) - 1.5) * 13; g.beginPath(); g.moveTo(x, y); if (rnd() < 0.5) g.lineTo(-x || 13, y); else g.lineTo(x, y + (y > 0 ? -26 : 26)); if (rnd() < 0.4) g.lineTo(-x, y + 13); g.stroke(); } g.restore(); }
  for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * Math.PI * 2); g.translate(0, -322); for (let k = 0; k < 3; k++) { const y = (k - 1) * 23; if ((i >> k) & 1) g.fillRect(-46, y - 6, 92, 12); else { g.fillRect(-46, y - 6, 38, 12); g.fillRect(8, y - 6, 38, 12); } } g.restore(); }
  g.lineWidth = 3; for (const a of [0, Math.PI / 4]) { g.beginPath(); for (let i = 0; i < 4; i++) { const t = a + (i * Math.PI) / 2; g.lineTo(Math.cos(t) * 262, Math.sin(t) * 262); } g.closePath(); g.stroke(); }
  g.beginPath(); g.arc(0, 0, 118, -Math.PI / 2, Math.PI / 2); g.arc(0, 59, 59, Math.PI / 2, -Math.PI / 2, true); g.arc(0, -59, 59, Math.PI / 2, -Math.PI / 2); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 59, 15, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; g.beginPath(); g.arc(0, -59, 15, 0, 7); g.fill(); g.lineWidth = 3; ring(118, 3);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; return t;
}

const FRAG = `uniform float uK, uA, uMode, uSeed, uT; uniform vec3 uC; uniform sampler2D uRune; varying vec2 vU;
  float h(float n){ return fract(sin(n * 91.7 + uSeed * 13.1) * 43758.5453); }
  float n1(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
  void main(){
    vec2 p = vU * 2.0 - 1.0; float r = length(p), a = 0.0, hot = 0.0;
    if (uMode < 0.5) { // chớp: lõi trắng, tia nhọn dài ngắn không đều, một vành khí nở ra
      float g = atan(p.y, p.x) / 6.28318 + 0.5, ray = 0.0; for (int i = 0; i < 2; i++) { float m = i == 0 ? 13.0 : 29.0, q = g * m, id = mod(floor(q), m), w = abs(fract(q) - 0.5), len = 0.35 + 0.65 * h(id + float(i) * 50.0); ray += smoothstep(0.5 * (1.0 - r / len), 0.0, w) * step(r, len) * (i == 0 ? 1.0 : 0.6); }
      float core = exp(-r * r * (26.0 + uK * 60.0)), ring = exp(-pow((r - 0.18 - 0.74 * uK) * 16.0, 2.0)); a = core * 1.6 + ray * (1.0 - r) * (1.0 - uK) * 0.9 + ring * (1.0 - uK) * 0.55; hot = core + ray * 0.4 * (1.0 - r);
    } else if (uMode < 1.5) { // vết chém: lưỡi liềm quét từ đầu này sang đầu kia
      float y = p.y + 0.34 * p.x * p.x - 0.12, w = 0.085 * (1.0 - p.x * p.x) * (1.0 - uK * 0.8), run = smoothstep(uK * 3.4 - 1.0, uK * 3.4 - 1.35, p.x) * smoothstep(uK * 3.0 - 2.2, uK * 3.0 - 1.3, p.x); a = smoothstep(w, w * 0.15, abs(y)) * step(abs(p.x), 1.0) * run * 1.6 + exp(-abs(y) * 16.0) * run * (1.0 - p.x * p.x) * 0.4; hot = smoothstep(w * 0.5, 0.0, abs(y));
    } else if (uMode < 2.5) { // trận đồ: vẽ dần từ trong ra, sáng rực rồi tan
      vec4 q = texture2D(uRune, vU); float t = q.r * q.a, on = smoothstep(uT * 3.2, uT * 3.2 - 0.25, r), edge = exp(-pow((r - uT * 3.2) * 9.0, 2.0)); a = t * on * (0.52 + 0.20 * sin(uT * 9.0 + r * 14.0)) + edge * 0.42 * step(r, 0.98) + smoothstep(1.0, 0.0, r) * 0.05 * on; hot = t * 0.22;
    } else { // cột sáng
      float x = abs(p.x), y = vU.y, f = n1(p.x * 9.0 + uSeed + uT * 2.0) * 0.5 + n1(p.x * 23.0 - uT * 5.0) * 0.5; a = (exp(-x * x * (9.0 + 40.0 * uK)) * 0.9 + pow(max(0.0, 1.0 - x), 2.0) * f * 0.5) * pow(max(0.0, 1.0 - y), 1.3) * smoothstep(0.0, 0.03, y); hot = exp(-x * x * 60.0) * (1.0 - y);
    }
    a *= uA; if (a < 0.003) discard; gl_FragColor = vec4(mix(uC * 0.62, vec3(1.5), clamp(hot, 0.0, 1.0) * 0.7) * min(a, 1.5), min(a, 1.0) * 0.6);
  }`;
interface Spark { m: THREE.Mesh; u: Record<string, { value: number }>; c: { value: THREE.Color }; on: boolean; t: number; life: number; mode: number; size: number; roll: number; spin: number; keep: boolean; hold: (() => THREE.Vector3 | null) | null }
const PET = 150;

/** Tia điện: `a`, `b` là hai đầu (hàm thì bám theo vật đang chạy), hình gãy khúc đổi mới vài chục lần mỗi giây. */
type End = THREE.Vector3 | (() => THREE.Vector3);
interface Arc { a: End; b: End; w: number; c: Hue; t: number; life: number; amp: number; next: number; pts: THREE.Vector3[]; root: Arc | null; from: number }
const ARC = 44, AN = 26;
class Arcs {
  private list: Arc[] = []; private g = new THREE.BufferGeometry(); private m: THREE.Mesh;
  constructor(scene: THREE.Scene) {
    const q = ARC * AN * 2, U = new Float32Array(q), I: number[] = []; for (let i = 0; i < q; i++) U[i] = i % 2 ? 1 : -1; for (let k = 0; k < ARC; k++) for (let i = 0; i < AN - 1; i++) { const o = (k * AN + i) * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q * 3), 3)); this.g.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(q * 4), 4)); this.g.setAttribute('aX', new THREE.BufferAttribute(U, 1)); this.g.setIndex(I); this.g.setDrawRange(0, 0);
    this.m = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aC; attribute float aX; varying vec4 vC; varying float vX; void main(){ vC = aC; vX = aX; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec4 vC; varying float vX; void main(){ float x = abs(vX), core = smoothstep(0.16, 0.07, x), halo = pow(max(0.0, 1.0 - x), 2.6); gl_FragColor = vec4((vec3(1.9, 1.9, 2.1) * core + vC.rgb * halo * 0.62) * vC.a, 1.0); }' })); this.m.frustumCulled = this.m.visible = false; this.m.renderOrder = 10; scene.add(this.m);
  }
  add(a: End, b: End, w: number, c: Hue, life: number, amp: number, forks = 0) {
    const mk = (root: Arc | null, k: number): Arc => ({ a, b, w: w * k, c, t: 0, life: life * (root ? 0.8 : 1), amp, next: 0, pts: Array.from({ length: AN }, () => new V()), root, from: 0 }), main = mk(null, 1); this.list.push(main); for (let i = 0; i < forks; i++) this.list.push(mk(main, 0.55)); if (this.list.length > ARC) this.list.splice(0, this.list.length - ARC);
  }
  clear() { this.list.length = 0; }
  private jag(s: Arc) {
    const at = (e: End) => (typeof e === 'function' ? e() : e), a = new V(), b = new V(); if (s.root) { s.from = 4 + Math.floor(Math.random() * (AN - 12)); a.copy(s.root.pts[s.from]); const d = at(s.b).clone().sub(at(s.a)), l = d.length(); b.copy(a).add(d.multiplyScalar(0.16 + Math.random() * 0.2)).add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(l * 0.5)); } else { a.copy(at(s.a)); b.copy(at(s.b)); }
    const P = s.pts, l = a.distanceTo(b), split = (i: number, j: number, k: number) => { if (j - i < 2) return; const m = (i + j) >> 1; P[m].lerpVectors(P[i], P[j], (m - i) / (j - i) + (Math.random() - 0.5) * 0.18).add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(k)); split(i, m, k * 0.56); split(m, j, k * 0.56); };
    P[0].copy(a); P[AN - 1].copy(b); split(0, AN - 1, l * s.amp);
  }
  update(dt: number, cam: THREE.Vector3) {
    this.list = this.list.filter(s => (s.t += dt) < s.life); this.m.visible = this.list.length > 0; if (!this.m.visible) return; const P = this.g.getAttribute('position') as THREE.BufferAttribute, C = this.g.getAttribute('aC') as THREE.BufferAttribute, d = new V(), e = new V();
    this.list.forEach((s, k) => {
      if ((s.next -= dt) <= 0) { s.next = 0.045 + Math.random() * 0.03; this.jag(s); } const f = s.t / s.life, lit = (1 - f * f) * (0.75 + 0.25 * Math.sin(s.t * 130));
      for (let i = 0; i < AN; i++) { const p = s.pts[i], z = d.subVectors(p, cam).length(), w = Math.max(s.w, z * 0.0035) * 5 * (s.root ? 1 - (i / AN) * 0.75 : 1), o = (k * AN + i) * 2; e.subVectors(s.pts[Math.min(AN - 1, i + 1)], s.pts[Math.max(0, i - 1)]).cross(d).normalize().multiplyScalar(w); const a = lit * clamp((z - 0.6) / 2, 0, 1) * (s.root ? 1 - i / AN : 1); P.setXYZ(o, p.x - e.x, p.y - e.y, p.z - e.z); P.setXYZ(o + 1, p.x + e.x, p.y + e.y, p.z + e.z); C.setXYZW(o, ...s.c, a); C.setXYZW(o + 1, ...s.c, a); }
    });
    P.needsUpdate = C.needsUpdate = true; this.g.setDrawRange(0, this.list.length * (AN - 1) * 6);
  }
}

export class Burst {
  private all: Spark[] = []; private pet: THREE.InstancedMesh; private pp: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Vector3; t: number; life: number; s: number }[] = []; private ph = 0; private arcs: Arcs; private sigil: { value: THREE.Texture } = { value: circle() };
  constructor(scene: THREE.Scene) {
    this.arcs = new Arcs(scene);
    const quad = new THREE.PlaneGeometry(1, 1), up = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), rune = this.sigil;
    for (let i = 0; i < 34; i++) {
      const c = { value: new THREE.Color() }, u = { uK: { value: 0 }, uA: { value: 0 }, uMode: { value: 0 }, uSeed: { value: 0 }, uT: { value: 0 } };
      const m = new THREE.Mesh(i < 28 ? quad : up, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...u, uC: c, uRune: rune }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: FRAG }));
      m.visible = m.frustumCulled = false; m.renderOrder = 9; scene.add(m); this.all.push({ m, u, c, on: false, t: 0, life: 1, mode: 0, size: 1, roll: 0, spin: 0, keep: i >= 28, hold: null });
    }
    // cánh hoa: miếng cong nhỏ, bay lả tả
    const g = new THREE.PlaneGeometry(1, 1.6, 2, 4), P = g.getAttribute('position'); for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i) / 0.8; P.setX(i, x * Math.sqrt(Math.max(0, 1 - y * y)) * (1 - 0.25 * y)); P.setZ(i, 0.22 * y * y - 0.5 * x * x); } g.computeVertexNormals();
    this.pet = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.95, fog: false }), PET); (this.pet.material as THREE.Material).onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= smoothstep(1.5, 6.0, length((modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz)); // sát ống kính thì thu nhỏ, khỏi thành mảng che màn hình'); }; this.pet.frustumCulled = false; this.pet.renderOrder = 6; this.pet.count = PET; const z = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color(1, 1, 1); for (let i = 0; i < PET; i++) { this.pet.setMatrixAt(i, z); this.pet.setColorAt(i, c); this.pp.push({ p: new V(), v: new V(), r: new V(), t: 1, life: 0, s: 0 }); } this.pet.visible = false; scene.add(this.pet);
  }
  /** Thay trận đồ nét máy bằng tranh vẽ (trắng trên nền đen) khi tranh đã nằm sẵn trên card. */
  paint(t: THREE.Texture) { const old = this.sigil.value; this.sigil.value = t; old.dispose(); }
  private take(mode: number, p: THREE.Vector3, size: number, c: Hue, life: number) {
    const L = this.all.filter(s => s.keep === (mode === 3)), s = L.find(q => !q.on) ?? L.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b)); s.on = true; s.t = 0; s.life = life; s.mode = mode; s.size = size; s.roll = Math.random() * 6.283; s.spin = 0; s.hold = null; s.c.value.setRGB(...c); s.u.uMode.value = mode; s.u.uSeed.value = Math.random() * 90; s.m.position.copy(p); s.m.visible = true; return s;
  }
  flash(p: THREE.Vector3, size: number, c: Hue, life = 0.3) { this.take(0, p, size, c, life); }
  slash(p: THREE.Vector3, size: number, c: Hue, life = 0.32) { this.take(1, p, size, c, life); }
  /** Trận đồ nằm vuông góc với `n`; `hold` trả về chỗ mới mỗi khung để trận bám theo mục tiêu. */
  rune(p: THREE.Vector3, n: THREE.Vector3, size: number, c: Hue, life: number, spin = 0.7, hold: (() => THREE.Vector3 | null) | null = null) { const s = this.take(2, p, size, c, life); s.spin = spin; s.hold = hold; s.m.quaternion.setFromUnitVectors(new V(0, 0, 1), n.clone().normalize()); s.m.scale.setScalar(size * 2); }
  pillar(p: THREE.Vector3, h: number, w: number, c: Hue, life = 1) { const s = this.take(3, p, w, c, life); s.m.scale.set(w, h, 1); }
  /** Tia sét từ `a` tới `b`; `w`: nửa bề rộng lõi, mét; `amp`: gãy khúc mạnh cỡ nào; `forks`: mấy nhánh. */
  arc(a: End, b: End, w: number, c: Hue, life = 0.35, amp = 0.16, forks = 0) { this.arcs.add(a, b, w, c, life, amp, forks); }
  /** Điện chạy dọc thân yêu thú: `balls` là các hình cầu của nó. */
  shock(balls: () => [THREE.Vector3, number, number][], n: number, c: Hue, life = 0.7) { const m = balls().length; for (let i = 0; i < n; i++) { const k = Math.floor(Math.random() * m), j = Math.min(m - 1, k + 1), on = (q: number) => { const a = Math.random() * 6.283, s = new V(Math.cos(a), Math.sin(a), Math.sin(a * 2.3)); return () => { const b = balls()[q]; return b ? b[0].clone().addScaledVector(s, b[1] * 0.95) : new V(); }; }; this.arcs.add(on(k), on(j === k ? 0 : j), 0.035, c, life * (0.5 + Math.random() * 0.6), 0.32); } }
  petals(p: THREE.Vector3, n: number, c: Hue, v = 8, size = 0.2) {
    for (let i = 0; i < n; i++) { const k = this.ph = (this.ph + 1) % PET, q = this.pp[k]; q.p.copy(p).add(new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)); q.v.set(Math.random() - 0.5, Math.random() * 0.9 - 0.15, Math.random() - 0.5).normalize().multiplyScalar(v * (0.4 + Math.random())); q.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); q.t = 0; q.life = 1.5 + Math.random() * 1.7; q.s = size * (0.6 + Math.random() * 0.8); const l = 0.65 + Math.random() * 0.5; this.pet.setColorAt(k, new THREE.Color(c[0] * l, c[1] * l, c[2] * l)); }
    this.pet.instanceColor!.needsUpdate = true; this.pet.visible = true;
  }
  /** Chưởng hay pháp thuật vừa trúng yêu thú. `k`: nặng cỡ nào (1 là một chưởng thường). */
  hit(p: THREE.Vector3, k: number, c: Hue, weak = false) {
    this.flash(p, 2.6 + k * 2.4, c, 0.2 + k * 0.06); if (k > 0.8) this.slash(p, 3.4 + k * 2, weak ? GOLD : c, 0.3); if (k > 1.6) this.slash(p, 4 + k * 2.4, WHITE, 0.36); if (weak) this.petals(p, 8, GOLD, 9, 0.16);
  }
  update(dt: number, cam: THREE.PerspectiveCamera) {
    this.arcs.update(dt, cam.position); for (const s of this.all) if (s.on) {
      s.t += dt; const k = s.t / s.life; if (k >= 1) { s.on = s.m.visible = false; continue; } s.u.uK.value = k; s.u.uT.value = s.t; const d = cam.position.distanceTo(s.m.position), near = clamp((d - 0.8) / 2.5, 0, 1) * (s.mode === 2 ? 1 : clamp(d / (s.size * 1.1), 0.12, 1)); /* chớp to mà nổ ngay trước mặt thì dịu lại */
      if (s.mode < 2) { s.m.quaternion.copy(cam.quaternion); s.m.rotateZ(s.roll); s.m.scale.setScalar(s.size * (s.mode === 0 ? 0.55 + 0.6 * k : 1)); s.u.uA.value = (1 - k * k) * near; }
      else if (s.mode === 2) { const h = s.hold?.(); if (h) s.m.position.copy(h); s.m.rotateZ(s.spin * dt); s.u.uA.value = sstep(0, 0.08, k) * (1 - sstep(0.75, 1, k)); }
      else { s.m.rotation.set(0, Math.atan2(cam.position.x - s.m.position.x, cam.position.z - s.m.position.z), 0); s.u.uA.value = sstep(0, 0.1, k) * (1 - sstep(0.4, 1, k)) * near; }
    }
    if (!this.pet.visible) return; let any = false; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new V();
    this.pp.forEach((q, i) => { if (q.t >= 1) return; any = true; q.t += dt / q.life; const f = 1 - 1.9 * dt; q.v.multiplyScalar(f); q.v.y -= 1.5 * dt; q.p.addScaledVector(q.v, dt); q.p.x += Math.sin(q.t * 9 + i) * dt * 0.9; q.r.x += dt * 4; q.r.y += dt * 2.7; const s = q.t >= 1 ? 0 : q.s * Math.min(1, q.t * 12) * (1 - sstep(0.7, 1, q.t)); this.pet.setMatrixAt(i, M.compose(q.p, Q.setFromEuler(E.set(q.r.x, q.r.y, q.r.z)), S.setScalar(s))); });
    this.pet.instanceMatrix.needsUpdate = true; if (!any) this.pet.visible = false;
  }
}
