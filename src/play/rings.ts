import * as THREE from 'three';
import { uTime } from '../core/shading';
import { damp } from '../core/noise';
import type { RingAt } from './courses';

const V = THREE.Vector3;
/** Dải gió xoáy quanh miệng vòng: sợi sáng chạy vòng tròn, hai mép tan dần. */
const VERT = 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vD = -m.z; gl_Position = projectionMatrix * m; }';
const BAND = /* glsl */ `varying vec2 vU; varying float vD; uniform float uTime, uA; uniform vec3 uC;
  float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float n(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 a = vec2(mod(i.x, per), i.y), b = vec2(mod(i.x + 1.0, per), i.y); return mix(mix(h(a), h(b), f.x), mix(h(a + vec2(0, 1)), h(b + vec2(0, 1)), f.x), f.y); }
  void main(){ float y = abs(vU.y - 0.5) * 2.0, s = n(vec2(vU.x * 24.0 + vU.y * 2.5 - uTime * 3.0, vU.y * 9.0), 24.0), w = n(vec2(vU.x * 9.0 + vU.y - uTime * 1.6, vU.y * 4.0 + 5.0), 9.0);
    float a = (smoothstep(0.45, 0.85, s) * 0.8 + smoothstep(0.35, 0.8, w) * 0.5 + 0.10) * (1.0 - smoothstep(0.25, 1.0, y)) * uA * smoothstep(1.0, 5.0, vD);
    gl_FragColor = vec4(mix(uC, vec3(1.5), smoothstep(0.7, 1.0, s) * 0.5), clamp(a, 0.0, 1.0)); if (gl_FragColor.a < 0.004) discard; }`;
const RIM = 'varying float vD; uniform float uA; uniform vec3 uC; varying vec2 vU; void main(){ gl_FragColor = vec4(uC * 1.25, uA * smoothstep(0.6, 3.0, vD)); }';
const GOLD = new THREE.Color(1.9, 0.78, 0.16), PALE = new THREE.Color(1.15, 1.1, 0.95);

class Ring {
  g = new THREE.Group(); a = 0; want = 0; size = 1; c = PALE.clone(); burst = 0; private mats: THREE.ShaderMaterial[];
  constructor(readonly p: THREE.Vector3, readonly n: THREE.Vector3, readonly r: number) {
    const u = { uTime, uA: { value: 0 }, uC: { value: this.c } }, o = { transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: VERT };
    this.mats = [new THREE.ShaderMaterial({ ...o, fragmentShader: BAND }), new THREE.ShaderMaterial({ ...o, fragmentShader: RIM })];
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 1.05, 1.5, 72, 1, true).rotateX(Math.PI / 2), this.mats[0]), wisp = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.22, 0.9, 72, 1, true).rotateX(Math.PI / 2), this.mats[0]), rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.07, 8, 72), this.mats[1]);
    this.g.add(band, wisp, rim); this.g.children.forEach(m => (m.renderOrder = 5)); this.g.position.copy(p); this.g.quaternion.setFromUnitVectors(new V(0, 0, 1), n); this.g.visible = false;
  }
  update(dt: number) {
    if (this.burst > 0) { this.burst = Math.max(0, this.burst - dt * 2.2); this.a = this.burst; this.size = 1 + (1 - this.burst) * 0.7; } else { this.a += (this.want - this.a) * damp(7, dt); this.size = 1; }
    this.g.visible = this.a > 0.01; this.g.scale.setScalar(this.size); for (const m of this.mats) m.uniforms.uA.value = this.a;
  }
  dispose() { for (const m of this.g.children as THREE.Mesh[]) m.geometry.dispose(); this.mats.forEach(m => m.dispose()); }
}

/** Dãy vòng gió của một đường bay: vòng kế tiếp vàng rực, hai vòng sau mờ dần, bay qua thì bung ra rồi tan. */
export class Rings {
  group = new THREE.Group(); private list: Ring[] = [];
  get count() { return this.list.length; }
  at(i: number) { return this.list[i]; }
  lay(rings: RingAt[], from: THREE.Vector3) {
    this.clear(); const p = rings.map(r => new V(r[0], r[1], r[2]));
    // mặt vòng quay theo phân giác giữa đường tới và đường đi, vòng thẳng đứng trên cột gió thì nằm ngang
    p.forEach((c, i) => { const a = c.clone().sub(p[i - 1] ?? from).normalize(), b = p[i + 1] ? p[i + 1].clone().sub(c).normalize() : a, n = a.clone().add(b); if (n.lengthSq() < 0.1) n.copy(a); const r = new Ring(c, n.normalize(), rings[i][3] ?? 5); this.list.push(r); this.group.add(r.g); });
  }
  clear() { for (const r of this.list) { this.group.remove(r.g); r.dispose(); } this.list = []; }
  /** Sáng tới vòng thứ `next`; -1 là tắt hết. */
  light(next: number) { this.list.forEach((r, i) => { const k = i - next; r.want = next < 0 || k < 0 ? 0 : [1, 0.42, 0.2][k] ?? 0; r.c.copy(k === 0 ? GOLD : PALE); if (k >= 0) r.burst = 0; }); }
  pass(i: number) { const r = this.list[i]; r.want = 0; r.burst = 1; }
  /** Đoạn đường từ `a` tới `b` có xuyên qua miệng vòng `i` không; nếu có thì ở phần nào của đoạn (0 tới 1). */
  cross(i: number, a: THREE.Vector3, b: THREE.Vector3) {
    const r = this.list[i], d0 = a.clone().sub(r.p).dot(r.n), d1 = b.clone().sub(r.p).dot(r.n); if (d0 * d1 > 0 || d0 === d1) return -1;
    const k = d0 / (d0 - d1); return a.clone().lerp(b, k).distanceTo(r.p) < r.r + 0.7 ? k : -1;
  }
  update(dt: number) { for (const r of this.list) r.update(dt); }
}
