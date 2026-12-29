import * as THREE from 'three';
import { U } from '../world/plant';
import { uTime } from '../core/shading';
import { PADS } from '../world/layout';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { clamp, damp, mix, sstep } from '../core/noise';

const V = THREE.Vector3;
/** Đài độ kiếp: sân đá quanh tháp chuông trên đỉnh núi cao nhất. */
export const ALTAR = new V(PADS.bell.x, PADS.bell.h + 0.6, PADS.bell.z + 9);
export const atAltar = (p: THREE.Vector3) => Math.hypot(p.x - PADS.bell.x, p.z - PADS.bell.z) < 15 && Math.abs(p.y - ALTAR.y) < 4;
/** Chín đạo thiên lôi. `wait`: nghỉ mấy giây trước đạo thứ i; `warn`: cột sáng báo trước; `lock`: bao lâu trước khi đánh thì cột đứng yên một chỗ; `r`: đứng trong bán kính này là trúng; `guard`: trúng mấy lần thì thất bại; `side`: từ đạo thứ mấy có thêm một cột chặn bên; `feed`: né được một đạo thì hấp thụ lôi khí, hồi bấy nhiêu khí. */
export const TRIAL = { wait: [1.6, 1.4, 1.3, 1.1, 1.0, 0.9, 0.8, 0.7, 0.9], warn: 1.7, lock: 0.62, r: 4.6, guard: 3, side: 5, feed: 26 };

interface Mark { m: THREE.Mesh; u: Record<string, { value: number }>; p: THREE.Vector3; t: number; off: number; on: boolean; main: boolean }
interface Bolt { m: THREE.Mesh; t: number; u: { uA: { value: number } } }
const N = 40, BR = 5;

/** Thiên kiếp: mây đen xoáy trên đỉnh núi, cột sáng ngắm theo người rồi sét đánh xuống. */
export class Storm {
  on = false; /** Trời tối tới đâu, 0 tới 1. */ dark = 0; flash = 0; hits = 0; fired = 0;
  private t = 0; private wait = 0; private safe = 0; private sky: THREE.Mesh; private marks: Mark[] = []; private bolts: Bolt[] = [];
  constructor(private world: World, private player: Player, private fx: Effects, private sound: Sound, private end: (won: boolean) => void, private hurt: () => void) {
    const s = world.scene, cloud = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime, uK: { value: 0 }, uF: { value: 0 }, uNoise: U.uNoise }, vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uTime, uK, uF; uniform sampler2D uNoise;
        float f(vec2 p){ return texture2D(uNoise, p).b * 0.55 + texture2D(uNoise, p * 2.3 + 0.31).b * 0.28 + texture2D(uNoise, p * 5.1 + 0.7).g * 0.17; }
        void main(){
          float r = length(vP), k = r / 1500.0, w = 1.5 * log(r / 60.0 + 0.35) - uTime * 0.05, c = cos(w), s = sin(w); vec2 q = mat2(c, -s, s, c) * vP * 0.00105;
          float a = f(q + uTime * 0.002), b = f(q * 1.7 - uTime * 0.003 + a * 0.25), d = smoothstep(0.30, 0.72, a * 0.6 + b * 0.4), eye = smoothstep(30.0, 190.0, r);
          vec3 col = mix(vec3(0.05, 0.06, 0.085), vec3(0.34, 0.37, 0.45), d * d) * mix(1.5, 1.0, eye); col += vec3(0.55, 0.62, 1.0) * uF * (0.35 + d) * exp(-r * r / 90000.0) * 2.2;
          float cov = smoothstep(1.0 - uK * 1.25, 1.35 - uK * 1.25, 1.0 - k + (a - 0.5) * 0.5); gl_FragColor = vec4(col, cov * (1.0 - smoothstep(0.62, 1.0, k)) * mix(0.86, 1.0, d));
        }` });
    this.sky = new THREE.Mesh(new THREE.CircleGeometry(1500, 64).rotateX(-Math.PI / 2), cloud); this.sky.position.set(PADS.bell.x, 430, PADS.bell.z); this.sky.renderOrder = -5; this.sky.frustumCulled = false; this.sky.visible = false; s.add(this.sky);
    const tube = new THREE.CylinderGeometry(TRIAL.r, TRIAL.r, 240, 48, 1, true);
    for (let i = 0; i < 4; i++) {
      const u = { uTime, uT: { value: 0 }, uLock: { value: 0 } }, m = new THREE.Mesh(tube, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: u,
        vertexShader: 'varying vec3 vL; varying float vD; void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vD = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vL; varying float vD; uniform float uTime, uT, uLock; void main(){ float a = atan(vL.z, vL.x) / 6.28318, y = vL.y, line = pow(0.5 + 0.5 * sin(a * 6.28318 * 18.0 + sin(y * 0.12 + uTime * 6.0) * 1.2), 10.0), ring = smoothstep(0.34, 0.06, abs(abs(y) - 0.0 - (1.0 - uT) * 9.0));
          float near = exp(-y * y / 900.0) + 0.12, k = (0.012 + 0.10 * line) * near + ring * 0.30; vec3 c = mix(vec3(0.40, 0.55, 1.4), vec3(1.7, 0.42, 0.40), uLock); gl_FragColor = vec4(c * k * (0.35 + 0.9 * uT + uLock * 0.7) * smoothstep(0.3, 2.5, vD), 1.0); }` }));
      m.visible = false; m.renderOrder = 8; m.frustumCulled = false; s.add(m); this.marks.push({ m, u: u as never, p: new V(), t: 0, off: 0, on: false, main: i % 2 === 0 });
    }
    for (let i = 0; i < 6; i++) {
      const g = new THREE.BufferGeometry(), q = N * BR; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(q * 6), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q * 4), 2)); const I: number[] = [];
      for (let b = 0; b < BR; b++) for (let j = 0; j < N - 1; j++) { const o = (b * N + j) * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } g.setIndex(I);
      const u = { uA: { value: 0 } }, m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: u, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vU; uniform float uA; void main(){ float x = abs(vU.x), c = smoothstep(0.16, 0.05, x) * 9.0, g = pow(1.0 - x, 3.0) * 0.9; gl_FragColor = vec4((vec3(1.0, 1.0, 1.15) * c + vec3(0.55, 0.62, 1.6) * g) * uA * vU.y, 1.0); }' }));
      m.visible = false; m.renderOrder = 9; m.frustumCulled = false; s.add(m); this.bolts.push({ m, t: 9, u });
    }
  }
  get total() { return TRIAL.wait.length; }
  start() { this.on = true; this.t = this.hits = this.fired = 0; this.safe = 0; this.wait = 3.4 + TRIAL.wait[0]; this.sound.thunder(0.5, 0.4); }
  /** Bỏ dở: về chùa hay mở màn tập giữa chừng. */
  stop() { this.on = false; for (const k of this.marks) { k.on = false; k.m.visible = false; } }
  private finish(won: boolean) { this.stop(); this.end(won); }

  private aim(k: Mark, lead: number) { const p = this.player, v = p.vel; k.p.set(p.pos.x + v.x * lead, p.pos.y, p.pos.z + v.z * lead); if (k.off) { const h = Math.hypot(v.x, v.z), x = h > 1 ? -v.z / h : Math.cos(p.yaw), z = h > 1 ? v.x / h : -Math.sin(p.yaw); k.p.x += x * k.off; k.p.z += z * k.off; } }
  private call(off: number, main: boolean) { const k = this.marks.find(q => !q.on && q.main === main); if (!k) return; k.on = true; k.t = 0; k.off = off; k.u.uLock.value = 0; this.aim(k, 0); k.m.visible = true; }

  /** `drowned`: vừa rơi xuống biển, tính như trúng một đạo. */
  step(dt: number, cam: THREE.Vector3, drowned: boolean) {
    if (this.on) {
      this.t += dt; this.safe -= dt; if (drowned) this.strike();
      if (this.on && !this.marks.some(k => k.on) && (this.wait -= dt) <= 0) {
        if (this.fired >= this.total) { this.finish(true); } else { this.call(0, true); if (this.fired >= TRIAL.side) this.call(this.fired % 2 ? 10 : -10, false); this.sound.charge(TRIAL.warn); }
      }
      for (const k of this.marks) if (k.on) {
        k.t += dt; const lock = k.t > TRIAL.warn - TRIAL.lock; k.u.uT.value = clamp(k.t / TRIAL.warn, 0, 1);
        // cột bám theo người, tới sát lúc đánh thì chốt lại ở chỗ người sắp tới: cứ bay thẳng là trúng, phải đổi hướng hoặc lướt
        if (!lock) this.aim(k, TRIAL.lock * 0.9 * sstep(0.3, 1, k.t / (TRIAL.warn - TRIAL.lock))); else k.u.uLock.value = Math.min(1, k.u.uLock.value + dt * 12);
        k.m.position.copy(k.p); k.m.position.y = this.player.pos.y + 0.2;
        if (k.t >= TRIAL.warn) {
          k.on = false; k.m.visible = false; this.bolt(k.p, cam); const p = this.player.pos, hit = Math.hypot(p.x - k.p.x, p.z - k.p.z) < TRIAL.r;
          if (k.main) { this.fired++; this.wait = TRIAL.wait[Math.min(this.fired, this.total - 1)]; } if (hit && this.safe <= 0) { this.strike(); if (!this.on) return; } else if (k.main && !hit) { this.player.qi = Math.min(100, this.player.qi + TRIAL.feed); this.player.jumps = 0; for (let i = 0; i < 14; i++) { const a = Math.random() * 6.283, o = new V(Math.cos(a) * 2, Math.random() * 2, Math.sin(a) * 2); this.fx.mote(o.clone().add(p), o.multiplyScalar(-1.2).add(this.player.vel), 0.16, 0.6, [0.8, 0.95, 1.9]); } }
        }
      }
    }
  }
  private strike() {
    if (!this.on || this.safe > 0) return; this.safe = 1.2; this.hits++; const p = this.player; p.qi = Math.max(12, p.qi - 30); p.sitting = false; if (p.mode !== 'ground') p.vel.multiplyScalar(0.45).setY(Math.min(p.vel.y, -4)); this.hurt();
    if (this.hits >= TRIAL.guard) this.finish(false);
  }
  /** Một tia sét từ mây xuống chỗ `at`, kèm nhánh, chớp, sấm và khói bụi nơi chạm đất. */
  bolt(at: THREE.Vector3, cam: THREE.Vector3, soft = false) {
    const b = this.bolts.reduce((a, c) => (c.t > a.t ? c : a)), g = b.m.geometry, P = g.getAttribute('position') as THREE.BufferAttribute, T = g.getAttribute('uv') as THREE.BufferAttribute;
    const h = this.world.raycast(new V(at.x, at.y + 60, at.z), new V(0, -1, 0), 400), foot = new V(at.x, Math.max(0, h ? h.point.y : 0), at.z), top = new V(mix(at.x, PADS.bell.x, 0.3) + (Math.random() - 0.5) * 60, 428, mix(at.z, PADS.bell.z, 0.3) + (Math.random() - 0.5) * 60);
    const line = (n: number, a: THREE.Vector3, z: THREE.Vector3, w: number, amp: number, lit: number) => {
      const pts: THREE.Vector3[] = []; let ox = 0, oz = 0;
      for (let j = 0; j < N; j++) { const k = j / (N - 1); ox = ox * 0.72 + (Math.random() - 0.5) * amp; oz = oz * 0.72 + (Math.random() - 0.5) * amp; const e = Math.min(1, k * 8, (1 - k) * 16); pts.push(new V().lerpVectors(a, z, k).add(new V(ox * e, 0, oz * e))); }
      pts.forEach((p, j) => { const d = new V().subVectors(pts[Math.min(N - 1, j + 1)], pts[Math.max(0, j - 1)]), s = d.cross(new V().subVectors(cam, p)).normalize().multiplyScalar(w * (n ? 1 - j / N : 1)), o = (n * N + j) * 2; P.setXYZ(o, p.x + s.x, p.y + s.y, p.z + s.z); P.setXYZ(o + 1, p.x - s.x, p.y - s.y, p.z - s.z); T.setXY(o, 1, lit); T.setXY(o + 1, -1, lit); });
      return pts;
    };
    const main = line(0, top, foot, soft ? 2.2 : 2.4, 15, 1); for (let n = 1; n < BR; n++) { const a = main[4 + Math.floor(Math.random() * (N - 10))], l = 30 + Math.random() * 60; line(n, a, a.clone().add(new V((Math.random() - 0.5) * l * 1.6, -l, (Math.random() - 0.5) * l * 1.6)), 1.5, 10, 0.5); }
    P.needsUpdate = T.needsUpdate = true; b.t = 0; b.m.visible = true; const near = clamp(1 - cam.distanceTo(at) / 260, 0.15, 1); this.flash = Math.max(this.flash, soft ? 0.35 : 0.9 * near); this.sound.thunder(soft ? 0.35 : near, soft ? 0.5 : 0);
    if (!soft) { this.fx.puff(foot.clone().setY(foot.y + 0.2), 26, { v: 7, up: 5, size: 0.9, a: 0.3, life: 1, g: 8 }); this.fx.ring(foot.clone().setY(foot.y + 0.15), 7); }
  }
  /** Phần nhìn, chạy cả khi kiếp đã tan. */
  update(dt: number, cam: THREE.Vector3) {
    this.dark = mix(this.dark, this.on ? 1 : 0, damp(this.on ? 0.9 : 0.7, dt)); if (!this.on && this.dark < 0.004) this.dark = 0; this.flash = Math.max(0, this.flash - dt * (this.flash > 0.45 ? 7 : 2.2));
    if (this.on && this.dark > 0.6 && Math.random() < dt * 0.35) { const a = Math.random() * 6.28, r = 160 + Math.random() * 260; this.bolt(new V(PADS.bell.x + Math.cos(a) * r, 0, PADS.bell.z + Math.sin(a) * r), cam, true); }
    const c = (this.sky.material as THREE.ShaderMaterial).uniforms; this.sky.visible = this.dark > 0; c.uK.value = this.dark; c.uF.value = this.flash;
    for (const b of this.bolts) if (b.m.visible) { b.t += dt; const k = b.t / 0.42; b.u.uA.value = k > 1 ? 0 : (1 - k) * (0.55 + 0.45 * Math.sign(Math.sin(b.t * 95))); if (k > 1) b.m.visible = false; }
    this.world.gloom(this.dark, this.flash);
  }
}
