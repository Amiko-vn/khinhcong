import * as THREE from 'three';
import { uTime } from '../core/shading';
import { U } from '../world/plant';
import { handMat, handU, loadHand } from '../core/qihand';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Hue } from '../core/burst';
import { clamp, damp, mix, sstep } from '../core/noise';

const V = THREE.Vector3, UP = new V(0, 1, 0);
export type Verdict = 'hit' | 'past' | null;
const over = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
/** Kiếp số của những cảnh giới trên Luyện Hư: Thiên Luân, Thiên Đạo Thủ, Lôi Hải. Mỗi thứ một cách né khác hẳn cột sét. */

/** Thiên Luân: bánh xe trời quay quanh người. `arms`: mấy cánh; `long`, `tall`: cánh dài và cao mấy mét; `warn`: hiện mờ bao lâu rồi mới chém; `live`: quay mấy giây; `spin`: quay chậm nhất và nhanh nhất (radian mỗi giây); `hub`: đứng lì ở trục thì bị trục thiêu; `chase`: trục trôi theo người nhanh cỡ nào. */
export const WHEEL = { arms: 3, long: 78, tall: 96, warn: 1.7, live: 5.2, spin: [0.55, 1.15], hub: 3.4, chase: 9 };
export class Wheel {
  group = new THREE.Group(); on = false; private t = 0; private c = new V(); private a = 0; private way = 1; private side: number[] = []; private hits = 0; private u = { uTime, uA: { value: 0 }, uHot: { value: 0 }, uC: { value: new V(1, 1, 1) }, uNoise: U.uNoise }; private arms: THREE.Mesh[] = []; private disc: THREE.Mesh; private snap = 0;
  constructor(private player: Player, private fx: Effects, private sound: Sound) {
    const g = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0.5, 0, 0), ink = (dim: number) => new THREE.ShaderMaterial({ ...over, uniforms: { ...this.u, uDim: { value: dim } }, vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }',
      // màn sáng: mép dưới và trên tan vào trời, giữa là một dòng điện chạy từ trục ra ngoài
      fragmentShader: `varying vec2 vU; varying float vD; uniform float uTime, uA, uHot, uDim; uniform vec3 uC; uniform sampler2D uNoise; void main(){ float x = vU.x, y = vU.y * 2.0 - 1.0; vec2 q = vec2(x * 1.7 - uTime * 0.55, y * 0.9); float a = texture2D(uNoise, q).b, b = texture2D(uNoise, q * 2.1 + vec2(-uTime * 0.35, 0.4)).b, web = smoothstep(0.055, 0.0, abs(a - b)), fade = smoothstep(1.0, 0.30, abs(y)) * smoothstep(1.0, 0.72, x) * smoothstep(0.03, 0.09, x);
        float mid = (a - 0.5) * 0.12 + (b - 0.5) * 0.06, core = exp(-abs(y - mid) * 85.0), run = pow(0.5 + 0.5 * sin(x * 30.0 - uTime * 16.0), 4.0), rib = pow(0.5 + 0.5 * sin(x * 210.0 + a * 9.0), 6.0), k = uA * fade * uDim * smoothstep(3.0, 17.0, vD); vec3 c = uC * (0.05 + 0.08 * rib + web * (0.20 + 0.75 * uHot) + core * (0.3 + 0.9 * run) * (0.4 + 0.7 * uHot)); float al = 0.05 + 0.10 * uHot + 0.06 * rib + web * 0.25 + core * 0.4; gl_FragColor = vec4(c * k, min(0.6, al) * k); }` });
    const inks = [1, 0.5, 0.26, 0.12].map(ink); /* mỗi cánh kéo theo ba lớp bóng mờ dần về phía sau */ for (let i = 0; i < WHEEL.arms * inks.length; i++) { const o = new THREE.Mesh(g, inks[Math.floor(i / WHEEL.arms)]); o.frustumCulled = false; o.renderOrder = 8; this.arms.push(o); this.group.add(o); }
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...over, uniforms: this.u, vertexShader: 'varying vec2 vU; void main(){ vU = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; uniform float uTime, uA, uHot; uniform vec3 uC; float hoop(float r, float a, float w){ return exp(-pow((r - a) / w, 2.0)); } float h(float x){ return fract(sin(x * 91.7) * 43758.5); } void main(){ float r = length(vU), an = atan(vU.y, vU.x), a = an + uTime * 0.35, b = an - uTime * 0.22; if (r > 1.0) discard; float teeth = step(0.5, fract(a * 11.4592)) * hoop(r, 0.93, 0.016), glyph = step(0.35, h(floor(b * 9.549) + 3.0)) * step(0.22, fract(b * 9.549)) * hoop(r, 0.80, 0.022), spoke = pow(abs(cos(b * 4.0)), 220.0) * step(0.24, r) * step(r, 0.76);
        float k = hoop(r, 0.985, 0.006) + hoop(r, 0.87, 0.004) + teeth * 0.7 + glyph * 0.8 + hoop(r, 0.75, 0.004) + hoop(r, 0.24, 0.006) + spoke * 0.6 + hoop(r, 0.045, 0.012) * 0.5; gl_FragColor = vec4(uC * k * uA * (0.32 + 0.22 * uHot), min(0.6, k * 0.35) * uA); }` })); this.disc.frustumCulled = false; this.disc.renderOrder = 7; this.group.add(this.disc); this.group.visible = false;
  }
  call(c: Hue) { this.on = true; this.t = this.hits = 0; this.c.copy(this.player.pos); this.a = this.player.yaw + 0.5; this.way = Math.random() < 0.5 ? 1 : -1; this.side.length = 0; this.u.uC.value.set(...c); this.sound.charge(WHEEL.warn); this.sound.toll?.(0.7); }
  stop() { this.on = false; }
  /** Lượt vừa rồi có bị cánh nào quét trúng không. */ get clean() { return !this.hits; }
  step(dt: number): Verdict {
    if (!this.on) return null; this.t += dt; const W = WHEEL, p = this.player.pos, k = this.t - W.warn; let say: Verdict = null;
    const d = new V(p.x - this.c.x, 0, p.z - this.c.z), l = d.length(); if (k < 0) this.c.lerp(p, damp(this.t < W.warn - 0.4 ? 5 : 0, dt)); else { this.c.addScaledVector(d.divideScalar(l || 1), Math.min(l, W.chase * dt)); this.c.y += (p.y - this.c.y) * damp(1.6, dt); }
    this.a += this.way * dt * (k < 0 ? 0.25 * sstep(0, W.warn, this.t) : mix(W.spin[0], W.spin[1], clamp(k / W.live, 0, 1))); const at = Math.atan2(p.x - this.c.x, p.z - this.c.z), r = Math.hypot(p.x - this.c.x, p.z - this.c.z);
    for (let i = 0; i < W.arms; i++) { const q = at - (this.a + (i * Math.PI * 2) / W.arms), s = Math.atan2(Math.sin(q), Math.cos(q)), was = this.side[i]; this.side[i] = s; if (k < 0 || was === undefined) continue;
      // cánh quét ngang qua người: đang lướt thì xuyên qua được
      if (Math.sign(s) !== Math.sign(was) && Math.abs(s - was) < 1.6 && r < W.long && r > 1 && Math.abs(p.y - this.c.y) < W.tall * 0.45) { if (this.player.dash > 0) { this.fx.burst.flash(p.clone().setY(p.y + 1), 5, this.u.uC.value.toArray() as Hue, 0.2); this.sound.whoosh(0.8); } else { say = 'hit'; this.hits++; } } }
    if (k > 0.5 && r < 1.2 && k - dt * 1.01 < Math.floor(k / 1.4) * 1.4 + 0.5 && k > Math.floor(k / 1.4) * 1.4 + 0.5) { say = 'hit'; this.hits++; }
    if (k >= 0 && k - dt < 0) { this.snap = 1; this.sound.thunder(0.9, 0); this.sound.whoosh(1); }
    if (k > W.live) { this.on = false; return say ?? 'past'; } return say;
  }
  update(dt: number) {
    const k = this.t - WHEEL.warn, live = this.on && k >= 0; this.u.uA.value = mix(this.u.uA.value, this.on ? (live ? 1 : 0.20 + 0.45 * sstep(0, WHEEL.warn, this.t)) : 0, damp(this.on ? 9 : 6, dt)); this.u.uHot.value = mix(this.u.uHot.value, live ? 1 : 0, damp(12, dt)) + this.snap * 0; this.snap = 0; this.group.visible = this.u.uA.value > 0.01; if (!this.group.visible) return;
    this.arms.forEach((o, i) => { const lag = Math.floor(i / WHEEL.arms), a = this.a + (i * Math.PI * 2) / WHEEL.arms - this.way * lag * 0.055; o.position.copy(this.c); o.position.y += 1; o.rotation.set(0, a - Math.PI / 2, 0); o.scale.set(WHEEL.long, WHEEL.tall, 1); if (!lag && live && Math.random() < dt * 30) { const r = 4 + Math.random() * 60, x = new V(Math.sin(a), 0, Math.cos(a)); this.fx.mote(this.c.clone().addScaledVector(x, r).setY(this.c.y + (Math.random() - 0.5) * 26), new V(x.z, 0, -x.x).multiplyScalar(-this.way * r * 0.5), 0.2, 0.6, this.u.uC.value.toArray()); } }); this.disc.position.copy(this.c); this.disc.position.y -= 1.2; this.disc.scale.setScalar(26);
  }
}

/** Thiên Đạo Thủ: một bàn tay lớn bằng cả đỉnh núi thò xuống từ mây rồi ấn mạnh. `size`: dài mấy mét; `high`, `far`: hiện ra cao và xa người bao nhiêu; `warn`: dấu tay báo trước bao lâu; `lock`: dấu tay đứng yên bao lâu trước khi ấn xuống; `fall`: ấn mất mấy giây; `r`: đứng trong bán kính này là trúng; `rest`: tay nằm lại rồi tan. */
export const HAND = { size: 92, high: 150, far: 165, warn: 3.0, lock: 1.05, fall: 0.26, r: 24, rest: 1.5 };
export class Heavy {
  group = new THREE.Group(); on = false; private t = 0; private c = new V(); private yaw = 0; private hit = false; private done = true; private u = handU(); private tone = { uHue: { value: new THREE.Color(1, 1, 1) }, uTint: { value: 1 } }; private hand: THREE.Mesh | null = null; private mark: THREE.Mesh; private mu = { uTime, uA: { value: 0 }, uLock: { value: 0 }, uC: { value: new V(1, 1, 1) }, uPrint: { value: null as THREE.Texture | null } };
  constructor(private player: Player, private fx: Effects, private sound: Sound) {
    this.mark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...over, uniforms: this.mu, vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = position.xz; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec2 vU; varying float vD; uniform float uTime, uA, uLock; uniform vec3 uC; uniform sampler2D uPrint; void main(){ float r = length(vU); if (r > 1.0) discard; float an = atan(vU.y, vU.x), rim = exp(-pow((r - 0.965) / 0.012, 2.0)) + 0.6 * exp(-pow((r - 0.90) / 0.006, 2.0)) + 0.5 * step(0.5, fract(an * 9.549 + uTime * 0.4)) * exp(-pow((r - 0.93) / 0.016, 2.0)); float p = texture2D(uPrint, vU * vec2(0.62, -0.62) + 0.5).r, close = exp(-pow((r - (1.0 - fract(uTime * 0.9)) ) / 0.03, 2.0)) * 0.35;
        vec3 c = mix(uC, vec3(2.3, 0.30, 0.18), uLock); float ink = p * (0.16 + 0.12 * uLock), k = (rim * (0.8 + 0.5 * uLock) + ink + close * 0.5) * uA * smoothstep(0.5, 6.0, vD); gl_FragColor = vec4(c * k * 0.7, min(0.55, k * 0.5)); }` })); this.mark.frustumCulled = false; this.mark.renderOrder = 7; this.group.add(this.mark); this.group.visible = false;
    loadHand().then(art => { this.mu.uPrint.value = art.print; this.hand = new THREE.Mesh(art.geo, handMat(art, this.u, this.tone)); this.hand.frustumCulled = false; this.hand.renderOrder = 6; this.hand.visible = false; this.group.add(this.hand); }).catch(e => console.warn('Không tải được Thiên Đạo Thủ', e));
  }
  call(c: Hue, cam: THREE.Vector3) { this.on = true; this.done = this.hit = false; this.t = 0; this.c.copy(this.player.pos); this.yaw = Math.atan2(this.player.pos.x - cam.x, this.player.pos.z - cam.z); const m = Math.max(...c); this.tone.uHue.value.setRGB(...(c.map(x => 0.32 + 0.68 * x / m) as Hue)); /* sáng như ngọc chứ không như đất nung */ this.mu.uC.value.set(...c); this.u.uGone.value = 0; this.sound.charge(HAND.warn); this.sound.roar(0.7); this.sound.thunder(0.6, 0.2); }
  stop() { this.on = false; if (!this.done) { this.done = true; this.t = Math.max(this.t, HAND.warn + HAND.fall + 0.4); } }
  /** Phá Vân Chưởng đánh ngược lên lúc bàn tay sắp ấn tới đầu: đánh thủng nó. */
  parry() { if (!this.on || this.t < HAND.warn - 1.1 || this.t > HAND.warn + HAND.fall || Math.hypot(this.player.pos.x - this.c.x, this.player.pos.z - this.c.z) > HAND.r) return false; const p = this.player.pos.clone().setY(this.player.pos.y + 12), c = this.mu.uC.value.toArray() as Hue; this.stop(); this.fx.burst.flash(p, 26, c, 0.5); this.fx.burst.pillar(this.player.pos.clone(), 120, 16, c, 1.2); for (let i = 0; i < 60; i++) this.fx.mote(p.clone().add(new V((Math.random() - 0.5) * 44, 6 + Math.random() * 16, (Math.random() - 0.5) * 44)), new V(Math.random() - 0.5, Math.random() * 0.7, Math.random() - 0.5).multiplyScalar(34), 0.3, 1.4, c); return true; }
  get clean() { return !this.hit; }
  step(dt: number): Verdict {
    if (!this.on) return null; this.t += dt; const H = HAND, p = this.player.pos, v = this.player.vel, free = H.warn - H.lock; if (this.t < free) { const k = damp(this.t < 0.4 ? 20 : 9, dt), lead = H.lock * 0.55 * sstep(0.4, 1, this.t / free); this.c.x += (p.x + v.x * lead - this.c.x) * k; this.c.z += (p.z + v.z * lead - this.c.z) * k; this.c.y += (p.y - this.c.y) * k; } else if (this.t < H.warn) this.c.y += (p.y - this.c.y) * damp(9, dt);
    if (this.t >= H.warn + H.fall) { this.on = false; this.done = true; this.hit = Math.hypot(p.x - this.c.x, p.z - this.c.z) < H.r; const c = this.mu.uC.value.toArray() as Hue, at = this.c.clone(); this.sound.thunder(1, 0); this.sound.thud(1); this.fx.burst.flash(at, 34, c, 0.5); for (const r of [10, 20, 34]) this.fx.ring(at, r, UP, c); this.fx.puff(at, 46, { v: 26, up: 5, size: 2.6, a: 0.34, life: 1.5, g: 4 }); for (let i = 0; i < 70; i++) { const a = Math.random() * 6.283; this.fx.mote(at.clone().add(new V(Math.cos(a) * 12, 0, Math.sin(a) * 12)), new V(Math.cos(a), Math.random() * 0.5, Math.sin(a)).multiplyScalar(20 + Math.random() * 28), 0.26, 1.1, c); } return this.hit ? 'hit' : 'past'; } return null;
  }
  update(dt: number) {
    const H = HAND, k = this.t - H.warn - H.fall; if (!this.on) this.t += dt; const live = this.on || (this.done && k < H.rest && k > 0); this.mu.uA.value = mix(this.mu.uA.value, this.on ? 1 : 0, damp(this.on ? 6 : 10, dt)); this.mu.uLock.value = this.on && this.t > H.warn - H.lock ? Math.min(1, this.mu.uLock.value + dt * 10) : this.on ? 0 : this.mu.uLock.value; this.group.visible = live || this.mu.uA.value > 0.01; if (!this.group.visible) return;
    this.mark.position.copy(this.c); this.mark.position.y += 0.2; this.mark.scale.setScalar(H.r); this.mark.rotation.y = this.yaw + Math.PI; this.u.uT.value += dt; const h = this.hand; if (!h) return; h.visible = live; if (!live) return;
    // lúc đầu dựng đứng giữa trời trước mặt như một ngọn núi, rồi đổ sập về phía người: lòng bàn tay từ quay mặt sang úp xuống
    const fall = clamp((this.t - H.warn) / H.fall, 0, 1), over = sstep(H.warn - 0.95, H.warn, this.t), a = (1 - over * 0.86 - fall * 0.14) * 1.45, far = mix(H.far, 0, over), y = this.c.y + mix(mix(mix(H.high * 0.55, H.high * 0.24, sstep(0, 1.3, this.t)), H.high * 0.28, over), 6, fall * fall); this.u.uA.value = sstep(0, 0.8, this.t); this.u.uCurl.value = mix(0.30, -0.12, sstep(0.6, H.warn, this.t)); this.u.uGone.value = k > 0.25 ? sstep(0.25, H.rest, k) : 0;
    const f = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), X = new V().addScaledVector(UP, Math.cos(a)).addScaledVector(f, Math.sin(a)), Y = new V().addScaledVector(UP, Math.sin(a)).addScaledVector(f, -Math.cos(a)), Z = new V().crossVectors(X, Y), M = new THREE.Matrix4().makeBasis(X, Y, Z);
    h.quaternion.setFromRotationMatrix(M); h.scale.setScalar(H.size); h.position.copy(this.c).addScaledVector(f, far).setY(y);
  }
}

/** Lôi Hải: biển sét dâng lên từ dưới chân, phải bay lên cao hơn nó. `from`: bắt đầu thấp hơn người bao nhiêu, `to`: dâng cao hơn chỗ đứng ban đầu bao nhiêu; `warn`: báo trước; `rise`: dâng mấy giây; `hold`: đứng ở đỉnh mấy giây. */
export const SEA = { from: 34, to: 34, warn: 1.1, rise: 4.2, hold: 0.7, wide: 520 };
export class Sea {
  group = new THREE.Group(); on = false; private t = 0; private c = new V(); private hits = 0; private y = 0; private low = 0; private safe = 0; private u = { uTime, uA: { value: 0 }, uC: { value: new V(1, 1, 1) }, uNoise: U.uNoise }; private leaves: THREE.Mesh; private zap = 0;
  constructor(private player: Player, private fx: Effects, private sound: Sound) {
    const g = new THREE.CircleGeometry(1, 72, 0).rotateX(-Math.PI / 2), m = new THREE.ShaderMaterial({ ...over, uniforms: this.u, vertexShader: 'varying vec2 vP; varying float vD; void main(){ vP = position.xz; vec4 v = modelViewMatrix * vec4(position, 1.0); vD = length(v.xyz); gl_Position = projectionMatrix * v; }',
      // mặt biển: mây giông cuộn, lưới điện chạy khắp mặt, chỗ sáng chỗ tối đổi liên tục
      fragmentShader: `varying vec2 vP; varying float vD; uniform float uTime, uA; uniform vec3 uC; uniform sampler2D uNoise; void main(){ float r = length(vP); vec2 q = vP * ${(520 / 95).toFixed(3)}; float a = texture2D(uNoise, q * 0.5 + vec2(uTime * 0.05, -uTime * 0.03)).b, b = texture2D(uNoise, q * 0.93 - vec2(uTime * 0.07, uTime * 0.05) + a * 0.22).b, c0 = texture2D(uNoise, q * 2.3 + a * 0.3 + uTime * 0.04).b, web = pow(smoothstep(0.075, 0.0, abs(a - b)), 1.6), fine = smoothstep(0.045, 0.0, abs(b - c0)), beat = smoothstep(0.42, 0.75, texture2D(uNoise, q * 0.13 + uTime * 0.11).b);
        float far = smoothstep(900.0, 60.0, vD), near = smoothstep(0.6, 9.0, vD), body = smoothstep(0.25, 0.75, a * 0.6 + b * 0.4), al = uA * smoothstep(1.0, 0.55, r) * mix(0.62, 0.92, body) * mix(0.35, 1.0, near); vec3 c = mix(vec3(0.010, 0.016, 0.042), uC * 0.10 + 0.02, body) + uC * (web * (0.55 + 1.9 * beat) + fine * 0.35 * (0.3 + beat)) * mix(0.5, 1.0, far) + vec3(0.9) * pow(web, 4.0) * beat; gl_FragColor = vec4(c * al, al); }` });
    this.leaves = new THREE.Mesh(g, m); this.leaves.frustumCulled = false; this.leaves.renderOrder = 5; this.group.add(this.leaves); this.group.visible = false;
  }
  call(c: Hue) { this.on = true; this.t = this.hits = this.safe = 0; this.c.copy(this.player.pos); this.low = this.c.y; this.y = this.c.y - SEA.from; this.u.uC.value.set(...c); this.sound.charge(SEA.warn); this.sound.thunder(0.9, 0.3); }
  stop() { this.on = false; } get clean() { return !this.hits; }
  step(dt: number): Verdict {
    if (!this.on) return null; this.t += dt; this.safe -= dt; const S = SEA, p = this.player.pos, k = clamp((this.t - S.warn) / S.rise, 0, 1); this.y = this.low - S.from + (S.from + S.to) * (k * k * (1.6 - 0.6 * k)); this.c.x += (p.x - this.c.x) * damp(3, dt); this.c.z += (p.z - this.c.z) * damp(3, dt); if (this.t > S.warn + S.rise + S.hold) { this.on = false; return 'past'; }
    if ((this.zap -= dt) <= 0 && k > 0) { this.zap = 0.07; const a = Math.random() * 6.283, r = 6 + Math.random() * 70, q = new V(p.x + Math.cos(a) * r, this.y, p.z + Math.sin(a) * r), h = 5 + Math.random() * 12; this.fx.burst.arc(q, q.clone().add(new V((Math.random() - 0.5) * 9, h, (Math.random() - 0.5) * 9)), 0.10, this.u.uC.value.toArray() as Hue, 0.22, 0.22, 1); }
    if (p.y < this.y + 0.6 && this.safe <= 0 && k > 0) { this.safe = 1.3; this.hits++; return 'hit'; } return null;
  }
  /** Vừa chạm mặt biển: bị hất tung lên. */
  toss() { const v = this.player.vel; v.y = Math.max(v.y, 32); this.player.pos.y = Math.max(this.player.pos.y, this.y + 0.8); }
  update(dt: number) { if (!this.on) this.y -= dt * 26; this.u.uA.value = mix(this.u.uA.value, this.on ? sstep(0, 0.9, this.t) : 0, damp(this.on ? 7 : 2.4, dt)); this.group.visible = this.u.uA.value > 0.01; if (this.group.visible) { this.leaves.position.set(this.c.x, this.y, this.c.z); this.leaves.scale.setScalar(SEA.wide); } }
}

