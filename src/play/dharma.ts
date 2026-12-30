import * as THREE from 'three';
import { uTime } from '../core/shading';
import { GOLD } from '../core/burst';
import { handMat, handU, loadHand, tailGeo, tailMat, type HandU } from '../core/qihand';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { openHand, wheelMat } from '../player/echo';
import type { Character } from '../player/character';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { World } from '../world/world';
import { clamp, damp, mix, sstep } from '../core/noise';
import { statue } from './infant';
import { FRAG, VERT } from './glsl';

const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0);
/** Pháp Tướng Hộ Trận, mỗi mục theo cảnh giới (từ Luyện Khí). `stay`: đứng ra bao nhiêu giây; `size`: to gấp mấy người thật; `gap`: mấy giây tự đánh một chưởng; `palm`: bàn tay đánh ra dài bao nhiêu phần `size`; `form`, `fly`: bàn tay tụ rồi bay mất mấy giây; `fan`: mỗi vành mấy cánh tay. */
export const DHARMA = { stay: [12, 14, 17, 20, 26], size: [4.6, 5.2, 6.1, 7.2, 8.5], gap: [2, 1.8, 1.55, 1.35, 1.1], palm: 0.74, form: 0.30, fly: 0.34, fan: [11, 15] };

/** Bàn tay mở nối thêm cẳng tay trong ống tay áo, để cánh tay mọc ra từ sau lưng chứ không lơ lửng. */
const longHand = () => { const h = openHand(), a = new THREE.LatheGeometry([[0.085, 0.36], [0.10, 0.50], [0.105, 0.62], [0.175, 0.60], [0.185, 0.66], [0.165, 0.72], [0.20, 1.1], [0.235, 1.9]].map(([x, y]) => new THREE.Vector2(x, y)), 14).toNonIndexed(); a.deleteAttribute('uv'); return mergeGeometries([h, a])!; };

interface Strike { g: THREE.Group; m: THREE.Mesh; tail: THREE.Mesh; u: HandU; t: number; side: number; big: number; from: THREE.Vector3; at: THREE.Vector3; d: THREE.Vector3; goal: () => THREE.Vector3; on: boolean }
/** Pháp tướng của người chơi: đứng sừng sững dưới đất bên cạnh trận đánh, sau lưng là pháp luân và nghìn tay; người chơi bay thì nó lơ lửng bay theo. Tự vung chưởng vào yêu thú, và đánh theo mỗi khi người chơi ra chưởng. */
export class Dharma {
  group = new THREE.Group(); /** Còn đứng bao nhiêu giây. */ left = 0; private show = 0; private size = 10; private body: THREE.Mesh | null = null; private fan: THREE.InstancedMesh; private disc: THREE.Mesh; private pos = new V(); private vel = new V(); /** Trôi theo người: vận tốc của người chơi, lọc cho êm, để bay nhanh cỡ nào nó cũng không tụt lại. */ private drift = new V(); private yaw = 0; private side = 1; private wait = 0; private echo = 0; private turn = 1; private rank = 1; private last = false; private hands: Strike[] = [];
  private u = { uTime, uOpen: { value: 1 }, uA: { value: 0 }, uBase: { value: 0 }, uK: { value: 1 }, uHot: { value: 0 } }; private wu = { uA: { value: 0 }, uC: { value: new THREE.Color(1.9, 1.25, 0.5) } }; private tone = { uHue: { value: new THREE.Color(...GOLD) }, uTint: { value: 1 } };
  private mat = (defines: Record<string, string> = {}) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, defines, uniforms: this.u, vertexShader: VERT, fragmentShader: `${FRAG} uniform float uTime, uA, uBase, uK, uHot;
    void main(){ vec3 N = normalize(vN), E = normalize(vE); if (dot(N, E) < 0.0) N = -N; float h = (vW.y - uBase) / uK, z = length(vE), a = nn(vec3(vW * 0.42 / max(1.0, uK * 0.1)) - vec3(0.0, uTime * 0.7, 0.0)), up = uA * 3.9 - h + (a - 0.5) * 0.5; if (up < 0.0 || smoothstep(2.0, 7.0, z) < dots()) discard;
      vec3 S = normalize(vec3(0.52, 0.62, 0.46)); float l = 0.5 + 0.5 * dot(N, S), k = 0.5 + 0.5 * dot(N, normalize(E + vec3(0.0, 0.7, 0.0))), f = 1.0 - max(0.0, dot(N, E)), sp = pow(max(0.0, dot(reflect(-S, N), E)), 22.0) + 0.6 * pow(max(0.0, dot(reflect(-E, N), normalize(vec3(-0.3, 0.8, 0.2)))), 9.0), lit = l * l * 0.62 + k * k * 0.42;
      vec3 c = mix(vec3(0.070, 0.020, 0.003), vec3(0.50, 0.205, 0.022), smoothstep(0.12, 0.55, lit)); c = mix(c, vec3(0.98, 0.58, 0.155), smoothstep(0.48, 1.02, lit)); c += vec3(1.35, 1.0, 0.48) * sp * 0.62 + vec3(1.45, 0.78, 0.18) * pow(f, 3.0) * 0.75;
      float run = pow(1.0 - abs(nn(vec3(vL.xz * 3.2, vL.y * 2.6 - uTime * 0.6)) * 2.0 - 1.0), 9.0); c += vec3(1.5, 0.85, 0.22) * run * (0.16 + 0.55 * uHot);
      #ifdef FAN
        c *= vec3(0.62, 0.54, 0.46); /* dàn tay lùi về sau, cho thân người nổi lên */
      #endif
      c += vec3(2.4, 1.5, 0.55) * smoothstep(0.22, 0.0, up); gl_FragColor = vec4(c, 0.97); }` });
  constructor(private world: World, private fx: Effects, private sound: Sound) {
    const M = new THREE.Matrix4(), q = new V(); this.fan = new THREE.InstancedMesh(longHand(), this.mat({ FAN: '' }), DHARMA.fan[0] + DHARMA.fan[1]); let i = 0;
    DHARMA.fan.forEach((k, r) => { for (let j = 0; j < k; j++) { const a = ((j + 0.5) / k * 2 - 1) * (r ? 1.95 : 1.8), R = r ? 1.22 : 0.88, y = new V(-Math.sin(a), -Math.cos(a), 0), x = new V(0, 0, -1), s = r ? 0.42 : 0.34; M.makeBasis(x.clone().multiplyScalar(s), y.clone().multiplyScalar(s), new V().crossVectors(x, y).multiplyScalar(s)); M.setPosition(q.set(Math.sin(a) * R, 1.65 + Math.cos(a) * R, r ? -0.46 : -0.34)); this.fan.setMatrixAt(i++, M); } });
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.3), wheelMat(this.wu, 1.1)); this.disc.position.set(0, 1.75, -0.60); this.disc.renderOrder = 4; this.fan.renderOrder = 5; this.group.add(this.fan, this.disc); this.group.traverse(o => { o.frustumCulled = false; }); this.group.visible = false;
    loadHand().then(art => { const tg = tailGeo(); for (let i = 0; i < 6; i++) { const u = handU(), g = new THREE.Group(), m = new THREE.Mesh(art.geo, handMat(art, u, this.tone)), tail = new THREE.Mesh(tg, tailMat(u, this.tone)); g.add(m, tail); g.visible = m.frustumCulled = tail.frustumCulled = false; m.renderOrder = 6; tail.renderOrder = 7; this.pool.add(g); this.hands.push({ g, m, tail, u, t: 0, side: 1, big: 1, from: new V(), at: new V(), d: new V(0, 0, 1), goal: () => this.pos, on: false }); } }).catch(e => console.warn('Không tải được bàn tay Pháp Tướng', e));
  }
  /** Những bàn tay đang đánh ra. */ pool = new THREE.Group();
  /** Chụp dáng đang đứng của người chơi làm tượng. Gọi lúc nạp game, khi người đã đứng yên trong thế. */
  bake(hero: Character) { if (this.body) { this.group.remove(this.body); this.body.geometry.dispose(); } const g = statue(hero, 1.04); g.computeBoundingBox(); this.body = new THREE.Mesh(g, this.mat()); this.body.scale.setScalar(1.3); this.body.position.y = -0.012 - g.boundingBox!.min.y * 1.3; this.body.renderOrder = 5; this.body.frustumCulled = false; this.group.add(this.body); }
  get on() { return this.left > 0; }
  /** Vừa mới hiện ra. */
  get fresh() { return this.on && this.show < 1 && !this.last; }
  get busy() { return this.hands.some(h => h.on); }
  /** Chỗ nên ngự: chếch một bên mục tiêu, phía xa, để không chắn giữa người chơi và yêu thú; bên nào vướng núi, tường thì sang bên kia. */
  private seat(p: THREE.Vector3, ahead: THREE.Vector3, goal: THREE.Vector3 | null, side: number, out: THREE.Vector3) {
    const d = goal ? new V().subVectors(goal, p).setY(0) : ahead.clone().setY(0), l = Math.max(goal ? Math.min(d.length(), 34) + this.size * 0.55 : 0, this.size * 4.5); // đủ xa để thấy trọn từ bàn chân tới bàn tay cao nhất
    if (d.lengthSq() < 0.5) d.copy(ahead).setY(0); d.normalize(); const x = new V(-d.z, 0, d.x), r = this.size * 1.6 + 1, mid = goal ?? p; out.copy(p).addScaledVector(d, l).addScaledVector(x, r * side); return this.lift(out, mid.y, !!goal);
  }
  private lift(o: THREE.Vector3, y: number, fight: boolean) { const h = this.world.raycast(new V(o.x, y + this.size * 0.9, o.z), DOWN, this.size * 0.9 + 30), floor = this.ground = Math.max(h ? h.point.y : -1e3, 0.4), run = Math.hypot(this.drift.x, this.drift.z); o.y = Math.max(floor + this.size * 0.14 * sstep(2, 10, run), y - this.size * (fight ? 1.0 : 0.7)); return o; } // đứng yên thì đạp đất, phải đuổi theo người thì nhấc chân lên lướt chứ không trượt
  private ground = 0;
  private blocked(p: THREE.Vector3, o: THREE.Vector3) { const a = p.clone().setY(p.y + 2), d = o.clone().setY(o.y + this.size * 1.4).sub(a), l = d.length(); return !!this.world.raycast(a, d.divideScalar(l), l + this.size * 0.5); }
  rise(rank: number, p: THREE.Vector3, ahead: THREE.Vector3, goal: THREE.Vector3 | null) {
    this.rank = clamp(rank, 0, DHARMA.stay.length - 1); this.left = DHARMA.stay[this.rank]; this.size = DHARMA.size[this.rank]; this.show = 0; this.wait = 1.5; this.last = false; this.vel.set(0, 0, 0); this.drift.set(0, 0, 0);
    const a = this.seat(p, ahead, goal, 1, new V()), b = this.seat(p, ahead, goal, -1, new V()); this.side = this.blocked(p, a) && !this.blocked(p, b) ? -1 : 1; this.pos.copy(this.side > 0 ? a : b); this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
    const c = this.pos.clone().setY(this.pos.y + 0.3), B = this.fx.burst; B.rune(c, UP, this.size * 1.0, GOLD, 2.4, 0.5); B.pillar(c.clone().setY(c.y - 2), this.size * 6, this.size * 1.1, GOLD, 1.5); this.fx.puff(c, 40, { v: this.size * 0.8, up: 3, size: this.size * 0.16, a: 0.3, life: 1.9, c: [1.1, 0.95, 0.7] }); for (const r of [0.9, 1.6]) this.fx.ring(c, this.size * r, undefined, true);
  }
  fade() { this.left = 0; }
  clear() { this.left = this.show = 0; this.group.visible = false; for (const h of this.hands) { h.on = false; h.g.visible = false; } }
  /** Vung một chưởng về phía `goal`; `big`: to gấp mấy. */
  strike(goal: () => THREE.Vector3, big = 1) {
    const h = this.hands.find(h => !h.on); if (!h || this.show < 0.6) return; h.on = true; h.t = 0; h.big = big; h.side = this.turn = -this.turn; h.goal = goal; h.u.uGone.value = 0; h.u.uT.value = Math.random() * 9; const s = this.size, r = new V(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), f = new V(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    h.from.copy(this.pos).addScaledVector(r, h.side * s * (0.85 + 0.25 * Math.random())).addScaledVector(f, s * 0.45).setY(this.pos.y + s * (1.55 + 0.7 * Math.random())); h.at.copy(h.from); h.d.copy(goal()).sub(h.from).normalize(); this.u.uHot.value = 1; this.sound.whoosh(0.5); this.fx.burst.rune(h.from.clone(), h.d, s * 0.34 * big, GOLD, 0.62, 1.4);
  }
  /** Người chơi vừa ra chưởng: pháp tướng đánh theo. */
  follow(goal: () => THREE.Vector3, big: number) { if (this.echo > 0 || !this.on || this.last) return; this.echo = 0.55; this.wait = Math.max(this.wait, 0.7); this.strike(goal, big); }
  /** `hit`: bàn tay vừa tới nơi, bán kính trúng. Trả về độ rung. */
  step(dt: number, p: THREE.Vector3, pv: THREE.Vector3, ahead: THREE.Vector3, foe: (() => THREE.Vector3) | null, hit: (at: THREE.Vector3, r: number, d: THREE.Vector3, big: number) => void) {
    let kick = 0; const was = this.left; this.left = Math.max(0, this.left - dt); this.echo -= dt; const goal = foe?.() ?? null, k = this.rank;
    if (this.on) {
      const to = this.seat(p, ahead, goal, this.side, new V()), far = to.distanceTo(this.pos); if (far > 160) { this.pos.copy(to); this.vel.set(0, 0, 0); } // bay vút đi xa thì hiện lại ở chỗ mới
      const f = 1.9 + sstep(20, 70, far) * 1.6; this.vel.addScaledVector(to.sub(this.pos).multiplyScalar(f * f).addScaledVector(this.vel, -2 * f), Math.min(dt, 0.05)); this.drift.lerp(pv, damp(3.5, dt)); this.pos.addScaledVector(this.vel, dt).addScaledVector(this.drift, dt); if (this.pos.y < this.ground + this.size * 0.3) this.pos.y -= this.drift.y * dt; /* đang đạp đất thì người chơi nhảy nó không nhảy theo */
      const see = new V().subVectors(p, this.pos).setY(0).normalize(); if (goal) see.multiplyScalar(0.75).add(new V().subVectors(goal, this.pos).setY(0).normalize()); const a = Math.atan2(see.x, see.z) - this.yaw; this.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * damp(2.4, dt);
      if (foe && !this.last) { this.wait -= dt; if (this.left < 1.1) { this.last = true; for (let i = 0; i < 2; i++) this.strike(foe, 1.7); this.sound.roar(0.4); } else if (this.wait <= 0) { this.wait = DHARMA.gap[k] * (0.85 + Math.random() * 0.3); this.strike(foe); } }
    } else if (was > 0) { const c = this.pos.clone().setY(this.pos.y + this.size * 1.2); this.fx.burst.petals(c, 70, GOLD, this.size, 0.34); this.fx.burst.flash(c, this.size * 1.6, GOLD, 0.5); this.sound.ascend(false); }
    for (const h of this.hands) if (h.on) {
      const t0 = h.t, A = DHARMA.form, B = A + DHARMA.fly; h.t += dt; if (h.t < B) { const g = h.goal(), e = clamp((h.t - A) / DHARMA.fly, 0, 1); h.d.lerp(g.clone().sub(h.from).normalize(), damp(12, dt)).normalize(); h.at.copy(h.from).addScaledVector(h.d, -this.size * 0.25 * Math.sin(Math.min(1, h.t / A) * Math.PI) * (1 - e)).lerp(g, e * e * (1.6 - 0.6 * e)); }
      if (t0 < B && h.t >= B) {
        const L = this.size * DHARMA.palm * h.big, c = h.goal(), F = this.fx.burst; h.at.copy(c); hit(c.clone(), L * 0.5 + 1, h.d.clone(), h.big); kick = Math.max(kick, 0.35 * h.big); F.flash(c.clone(), L * 1.35, GOLD, 0.26); F.petals(c.clone(), 14, GOLD, 10, 0.24); this.fx.ring(c.clone(), L * 0.9, h.d.clone(), true); this.sound.thud(0.55 * h.big);
        const G = this.world.raycast(c.clone().setY(c.y + 1), DOWN, 12); if (G) { this.fx.puff(G.point, 16, { v: 8, up: 3, size: 1, a: 0.26, life: 1.1 }); this.fx.ring(G.point.clone().setY(G.point.y + 0.15), L * 1.1, undefined, true); }
      }
      if (h.t > B + 0.42) { h.on = false; h.g.visible = false; }
    }
    return kick;
  }
  update(dt: number) {
    this.show = this.on ? Math.min(1, this.show + dt / 0.95) : Math.max(0, this.show - dt / 1.2); const s = this.size, G = this.group; G.visible = this.show > 0.004; this.u.uHot.value *= 1 - damp(3, dt);
    if (G.visible) {
      const bob = Math.sin(uTime.value * 1.1) * 0.035 * s * sstep(0.1, 0.5, (this.pos.y - this.ground) / s), soar = clamp(this.vel.length() / 30, 0, 1); G.position.copy(this.pos).setY(this.pos.y + bob); G.rotation.set(0.07 * this.u.uHot.value, this.yaw, 0, 'YXZ'); /* mỗi lần vung chưởng cả người chồm tới */ G.scale.setScalar(s); this.u.uA.value = this.show; this.u.uBase.value = this.pos.y + bob; this.u.uK.value = s; this.u.uOpen.value = sstep(0.05, 0.75, this.show) * (0.97 + 0.03 * Math.sin(uTime.value * 1.6)); this.wu.uA.value = sstep(0.5, 1, this.show) * (0.8 + 0.4 * this.u.uHot.value);
      if (Math.random() < dt * 26) { const a = Math.random() * 6.283, r = s * (0.55 + Math.random() * 0.4), o = new V(Math.cos(a) * r, Math.random() * s * 2.4, Math.sin(a) * r).add(this.pos); this.fx.mote(o, new V(0, 1.6 + Math.random() * 2, 0).addScaledVector(this.drift, 0.7), 0.16, 1.4, [1.9, 1.3, 0.5]); } if (soar < 0.4 && Math.random() < dt * 7) this.fx.puff(this.pos, 1, { v: s * 0.18, up: 0.3, size: s * 0.2, a: 0.13, life: 2.2, r: s * 0.6, c: [1.05, 0.95, 0.78] });
    }
    for (const h of this.hands) { h.g.visible = h.on; if (!h.on) continue; const A = DHARMA.form, B = A + DHARMA.fly, f = sstep(0, A, h.t), e = clamp((h.t - A) / DHARMA.fly, 0, 1), g = clamp((h.t - B) / 0.42, 0, 1), L = s * DHARMA.palm * h.big * (0.45 + 0.55 * f) * (1 + 0.25 * g);
      const x = h.d.clone().negate(), y = UP.clone().addScaledVector(x, -x.y); if (y.lengthSq() < 0.02) y.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); y.normalize(); const z = new V().crossVectors(x, y); h.g.position.copy(h.at); h.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); h.g.scale.set(L, L, L * h.side);
      h.u.uT.value += dt; h.u.uA.value = f * (1 - g * g); h.u.uGone.value = Math.max(1 - f, g); h.u.uCurl.value = mix(0.5, -0.12, f) + 0.3 * g; h.tail.visible = e > 0; }
  }
}
