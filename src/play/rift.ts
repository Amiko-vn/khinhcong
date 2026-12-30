import * as THREE from 'three';
import { uTime } from '../core/shading';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { sstep } from '../core/noise';

const V = THREE.Vector3;
/** Khe nứt hư không. `n`: mỗi lượt mấy khe; `gap`: khe sau cách khe trước mấy giây; `warn`: vệt mảnh báo trước; `lock`: đứng yên bao lâu trước khi rách; `live`: rách ra bao lâu; `long`: dài mấy mét; `r`: cách trục khe dưới chừng này là trúng. */
export const RIFT = { n: 5, gap: 0.55, warn: 1.25, lock: 0.5, live: 0.75, long: 130, r: 2.5 };
interface Tear { m: THREE.Mesh; u: { uTime: { value: number }; uA: { value: number }; uOpen: { value: number }; uSeed: { value: number } }; p: THREE.Vector3; d: THREE.Vector3; t: number; on: boolean; done: boolean }
/** Không gian rách thành từng khe đen viền tím, chéo ngang chéo dọc quanh người. Phải lướt ra khỏi đường khe, không né theo dọc khe được. */
export class Rifts {
  group = new THREE.Group(); private all: Tear[] = []; private left = 0; private next = 0; private hits = 0; private turn = 0; on = false;
  constructor(private player: Player, private fx: Effects, private sound: Sound) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 1); for (let i = 0; i < RIFT.n; i++) { const u = { uTime, uA: { value: 0 }, uOpen: { value: 0 }, uSeed: { value: i * 7.3 } };
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u, vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv * 2.0 - 1.0; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }',
        fragmentShader: `varying vec2 vU; varying float vD; uniform float uTime, uA, uOpen, uSeed; float h(float x){ return fract(sin(x * 91.7 + uSeed) * 43758.5); } float n(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
          void main(){ float y = vU.y, taper = pow(max(0.0, 1.0 - y * y), 0.6), mid = (n(y * 7.0) - 0.5) * 0.30 + (n(y * 23.0 + 9.0) - 0.5) * 0.16 + (abs(fract(y * 19.0 + uSeed) - 0.5) - 0.25) * 0.22, x = vU.x - mid * taper, w = uOpen * taper * (0.10 + 0.30 * n(y * 31.0 + 4.0) + 0.05 * sin(uTime * 40.0 + y * 60.0)), e = abs(x) - w;
            float in_ = smoothstep(0.012, -0.012, e) * step(0.02, uOpen), rim = exp(-abs(e) * mix(110.0, 42.0, uOpen)) * taper, haze = exp(-max(0.0, e) * 5.5) * uOpen * taper; vec2 q = vec2(x * 9.0, y * 60.0); float star = step(0.985, h(floor(q.x) + floor(q.y) * 17.0)) * in_; vec3 c = vec3(1.05, 0.62, 2.5) * rim * (1.0 + 1.4 * uOpen) + vec3(1.5, 1.4, 1.9) * pow(rim, 4.0) + vec3(0.42, 0.18, 1.1) * haze * 0.45; c = mix(c, vec3(0.012, 0.004, 0.03) + star * vec3(1.6, 1.5, 2.2), in_); float a = max(in_, min(0.8, rim * 0.5 + haze * 0.35)), k = uA * smoothstep(0.5, 3.0, vD) * smoothstep(1.0, 0.8, abs(vU.x)); gl_FragColor = vec4(c * k, a * k); }` })); m.visible = m.frustumCulled = m.matrixAutoUpdate = false; m.renderOrder = 9; this.group.add(m); this.all.push({ m, u, p: new V(), d: new V(0, 1, 0), t: 0, on: false, done: false }); }
  }
  call() { this.on = true; this.left = RIFT.n; this.next = 0.1; this.hits = 0; this.sound.charge(RIFT.warn); }
  stop() { this.on = false; for (const t of this.all) { t.on = false; t.m.visible = false; } }
  private aim(t: Tear, lead: number) { const p = this.player; t.p.set(p.pos.x + p.vel.x * lead, p.pos.y + 1 + p.vel.y * lead, p.pos.z + p.vel.z * lead); }
  /** 'hit' khi khe rách trúng người, 'past' khi hết cả lượt. */
  step(dt: number): 'hit' | 'past' | null {
    if (!this.on) return null; const p = this.player.pos, me = new V(p.x, p.y + 1, p.z); let say: 'hit' | 'past' | null = null;
    if (this.left > 0 && (this.next -= dt) <= 0) { const t = this.all.find(q => !q.on); if (t) { this.left--; this.next = RIFT.gap; t.on = true; t.done = false; t.t = 0; this.turn += 1.05 + Math.random() * 0.6; const el = [0.15, 1.1, -0.5, 0.75, 1.45][this.left % 5]; t.d.set(Math.cos(this.turn) * Math.cos(el), Math.sin(el), Math.sin(this.turn) * Math.cos(el)).normalize(); t.u.uSeed.value = Math.random() * 60; this.aim(t, 0); } }
    for (const t of this.all) if (t.on) {
      t.t += dt; const free = RIFT.warn - RIFT.lock; if (t.t < free) this.aim(t, RIFT.lock * 0.85 * sstep(0.2, 1, t.t / free));
      if (!t.done && t.t >= RIFT.warn) { t.done = true; const r = me.clone().sub(t.p), l = r.dot(t.d); if (Math.abs(l) < RIFT.long * 0.46 && r.addScaledVector(t.d, -l).length() < RIFT.r) { say = 'hit'; this.hits++; } this.sound.thunder(0.75, 0); this.sound.whoosh(1); const near = t.p.clone().addScaledVector(t.d, l); this.fx.burst.flash(near, 9, [1.0, 0.6, 2.4], 0.25); for (let i = 0; i < 26; i++) this.fx.mote(near.clone().addScaledVector(t.d, (Math.random() - 0.5) * 46), new V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(18), 0.2, 0.7, [1.1, 0.7, 2.4]); }
      if (t.t > RIFT.warn + RIFT.live) { t.on = false; t.m.visible = false; }
    }
    if (!this.left && !this.all.some(t => t.on)) { this.on = false; return say ?? 'past'; } return say;
  }
  /** Lượt vừa rồi có trúng khe nào không. */
  get clean() { return this.hits === 0; }
  update(cam: THREE.Vector3) {
    const x = new V(), z = new V(), M = new THREE.Matrix4(); for (const t of this.all) if (t.on) { const k = (t.t - RIFT.warn) / RIFT.live; t.u.uOpen.value = k < 0 ? 0 : sstep(0, 0.10, k) * (1 - sstep(0.55, 1, k)); t.u.uA.value = k < 0 ? 0.25 + 0.75 * sstep(0, RIFT.warn, t.t) : 1; z.subVectors(cam, t.p); x.crossVectors(t.d, z).normalize(); z.crossVectors(x, t.d); M.makeBasis(x.multiplyScalar(7), new V().copy(t.d).multiplyScalar(RIFT.long), z).setPosition(t.p); t.m.matrix.copy(M); t.m.matrixWorldNeedsUpdate = true; t.m.visible = true; }
  }
}
