import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import { kindOf, PALMS, type PalmKind } from '../player/palm';
import { rankOf } from '../player/regalia';
import type { Titan } from '../player/echo';
import { Wyrm } from './wyrm';
import type { DragonArt } from '../beast/dragon';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Storm } from './storm';
import type { Beasts } from '../beast/beasts';
import type { Foe } from '../beast/foe';
import { SkyHand } from './skyhand';
import { Hole, HOLE, VOID } from './hole';
import { GOLD, JADE, VIOLET, type Hue } from '../core/burst';
import { clamp, damp, mix, sstep } from '../core/noise';

/** Lúc giơ lên, bàn tay ngửa về phía người chơi chừng này radian. */
const TILT = 1.32;
const V = THREE.Vector3, UP = new V(0, 1, 0), MAX = 56;
/** Sáu pháp thuật. Hao khí và hồi chiêu ở `PALMS` (`src/player/palm.ts`), sát thương mỗi nhát ở `BITE` (`src/beast/beasts.ts`). `count`, `bolts`: bao nhiêu kiếm, bao nhiêu tia sét theo cảnh giới; `speed`: kiếm bay nhanh cỡ nào; `field`: bán kính lôi trận; `drop`: bàn tay dựng lên ở cao bao nhiêu, `back`: lùi ra sau mục tiêu bao nhiêu để người chơi thấy trọn lòng bàn tay, `fall`: mất mấy giây, `press`: bán kính trúng đòn. */
export const ARTS = { count: [9, 14, 20, 28, 40, 56], bolts: [5, 5, 8, 12, 17, 24], /** Sau cú đè và cú ấn: thêm mấy chưởng ấn rơi quanh đó. */ after: [0, 0, 0, 0, 5, 12], rain: 9, speed: 46, field: 6.5, drop: 12, back: 15, fall: 0.42, press: 8, /** Pháp tướng ấn xuống: trúng trong bán kính này, sau lúc tay ấn mấy giây. */ titan: 17, late: 0.10 };

interface Sword { on: boolean; free: boolean; t: number; wait: number; id: number; p: THREE.Vector3; v: THREE.Vector3; d: THREE.Vector3; a: number }

/** Thanh kiếm khí: lưỡi bốn cạnh dài 1 m, chuôi và cán mảnh, mũi hướng +Z. */
function blade() {
  const P: number[] = [], sec: [number, number, number][] = [[-0.34, 0.012, 0.012], [-0.12, 0.014, 0.014], [-0.10, 0.10, 0.022], [-0.06, 0.10, 0.022], [-0.05, 0.036, 0.011], [0.72, 0.028, 0.009], [1, 0.001, 0.001]];
  for (let i = 0; i < sec.length - 1; i++) { const [z, a, b] = sec[i], [y, c, d] = sec[i + 1], A = [[a, 0], [0, b], [-a, 0], [0, -b]], B = [[c, 0], [0, d], [-c, 0], [0, -d]]; for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; P.push(A[k][0], A[k][1], z, A[m][0], A[m][1], z, B[k][0], B[k][1], y, A[m][0], A[m][1], z, B[m][0], B[m][1], y, B[k][0], B[k][1], y); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}

export class Arts {
  private swords: Sword[] = []; private mesh: THREE.InstancedMesh; private tail: THREE.InstancedMesh; private gold = { value: 0 }; private hue = { value: new THREE.Color(1, 1, 1) }; hand = new SkyHand(); private to = new V(0, 0, 1); private ready = 0;
  private foe: Foe | null = null; private spot = new V(); private id = -1; private bolts = 0; private boltT = 0; private field = 0; private slam = -1; private from = new V(); private kick = 0; private loose = false; private way = new V(); private casting: PalmKind | 0 = 0; private wyrm: Wyrm | null = null; private press = -1; private rain: { t: number; p: THREE.Vector3; r: number }[] = []; private scene: THREE.Scene; private tone: Hue = JADE;
  constructor(scene: THREE.Scene, private world: World, private player: Player, private fx: Effects, private sound: Sound, private storm: Storm, private beasts: Beasts, private titan: Titan) {
    this.scene = scene;
    const inst = (g: THREE.BufferGeometry, frag: string, add: boolean) => {
      g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)); const m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: !add, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uGold: this.gold, uHue: this.hue },
        vertexShader: 'attribute float aA; varying float vA; varying vec3 vN, vP, vL; void main(){ vA = aA; vL = position; vec4 m = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vN = normalMatrix * mat3(instanceMatrix) * normal; vP = m.xyz; gl_Position = projectionMatrix * m; }', fragmentShader: `uniform float uGold; uniform vec3 uHue; varying float vA; varying vec3 vN, vP, vL; void main(){ if (vA < 0.01) discard; float near = smoothstep(1.6, 3.2, -vP.z); vec3 tint = mix(vec3(0.10, 0.62, 0.95), uHue * vec3(0.55, 0.45, 0.42), uGold); ${frag} }` }), MAX); m.frustumCulled = false; m.renderOrder = 8; m.visible = false; scene.add(m); return m; };
    this.mesh = inst(blade(), 'float f = pow(1.0 - abs(dot(normalize(vN), normalize(vP))), 1.5), run = 0.5 + 0.5 * sin(vL.z * 30.0); float spine = smoothstep(0.030, 0.0, abs(vL.x)) * step(-0.05, vL.z); gl_FragColor = vec4(tint * (0.55 + 0.9 * f + 0.25 * run) + mix(vec3(0.75, 1.0, 1.1), 0.45 + uHue * 0.4, uGold) * spine * 0.75, vA * near * (0.80 + 0.2 * f));', false);
    const q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5); this.tail = inst(mergeGeometries([q, q.clone().rotateZ(Math.PI / 2)]), 'float x = max(abs(vL.x), abs(vL.y)) * 2.0, z = 1.0 + vL.z; gl_FragColor = vec4((tint * pow(1.0 - x, 2.0) * z * z * 0.8 + mix(vec3(0.6, 0.9, 1.0), 0.35 + uHue * 0.36, uGold) * smoothstep(0.25, 0.0, x) * z * z * z * 0.4) * vA * near, 1.0);', true);
    for (let i = 0; i < MAX; i++) this.swords.push({ on: false, free: false, t: 0, wait: 0, id: 0, p: new V(), v: new V(), d: new V(0, 1, 0), a: 0 });
    this.hole = new Hole(fx); scene.add(this.hand.group, this.hole.group);
  }
  hole: Hole;
  private get tier() { return clamp(this.player.gift.rank, 0, ARTS.count.length - 1); }
  /** Có hình giao long rồi thì mới gọi được rồng. */
  summon(art: DragonArt) { this.wyrm = new Wyrm(art, this.fx); this.scene.add(this.wyrm.group); }
  /** Chỗ mục tiêu đang ở; không có yêu thú thì là điểm đã ngắm. */
  private get goal() { return this.foe && !this.foe.gone ? this.foe.heart : this.spot; }
  private seek(look: THREE.Vector3, far: number) {
    this.foe = this.beasts.prey(look); this.loose = false; if (this.foe) return; const p = this.player; if (p.mode !== 'ground') { this.loose = true; this.way.copy(look).multiplyScalar(far); this.lead(this.spot); return; } const e = p.pos.clone().setY(p.pos.y + 1.2), d = look.clone(), h = this.world.raycast(e, d, far); this.spot.copy(h ? h.point : e.addScaledVector(d, far));
    if (!h) { const g = this.world.raycast(this.spot, new V(0, -1, 0), 60), y = Math.max(0.2, g ? g.point.y : 0); this.spot.y = this.casting > 8 ? Math.max(y, Math.min(this.spot.y, p.pos.y - 3)) : y; } // hai chiêu lớn: dưới là vực thì nổ ngay giữa trời, đừng rơi khuất tầm mắt
  }
  /** Đang bay mà không có yêu thú: điểm đánh đi cùng người, lúc nào cũng ở phía trước. Vướng núi thì dừng ở vách, gần đất thì đánh xuống đất, dưới là vực thì nổ giữa trời. */
  private lead(out: THREE.Vector3) {
    const p = this.player, l = this.way.length(), d = this.way.clone().divideScalar(l), e = p.pos.clone().setY(p.pos.y + 1.2), h = this.world.raycast(e, d, l); if (h) return out.copy(h.point); out.copy(e).addScaledVector(d, l);
    const g = this.world.raycast(out, new V(0, -1, 0), 60), y = Math.max(0.2, g ? g.point.y : 0); out.y = mix(y, Math.max(y, Math.min(out.y, p.pos.y - 3)), sstep(12, 20, p.pos.y - y)); return out;
  }
  private get busy() { return !!this.casting || this.bolts > 0 || (this.slam >= 0 && this.slam < ARTS.fall) || (this.press >= 0 && this.press < ARTS.late) || !!this.wyrm?.busy || this.hole.state === 'grow' || this.swords.some(s => s.on); }
  private ground(p: THREE.Vector3) { const h = this.world.raycast(new V(p.x, p.y + 1, p.z), new V(0, -1, 0), 45); return h ? Math.max(0.1, h.point.y) + 0.15 : p.y - 6 > 0 ? p.y - 6 : 0.15; }

  /** Nghe các sự kiện của người chơi: `palm6..10` là bắt quyết, `hit6..10` là phát chiêu. */
  onEvent(e: string, look: THREE.Vector3) {
    const k = kindOf(e); if (k < 6) return; const p = this.player, R = rankOf(p.gift.rank), fx = this.fx, B = fx.burst, foot = p.pos.clone().setY(p.pos.y + 0.12), au = R.tint > 0, hue: Hue = k === 6 ? (au ? R.qi : JADE) : k === 7 ? VIOLET : k === 11 ? VOID : GOLD;
    if (e[0] === 'p') {
      this.casting = k as PalmKind; this.seek(look, k === 6 ? 42 : k === 9 ? 33 : k === 11 ? 38 : k === 10 ? 34 : 26); B.rune(foot, UP, k > 9 ? 7.5 : k > 7 ? 4.6 : 3, hue, k === 10 ? 2.1 : k > 7 ? 1.5 : 1.1, 0.9, () => (this.casting === k ? this.player.pos.clone().setY(this.player.pos.y + 0.12) : null)); this.sound.charge(k === 6 ? 0.5 : k === 7 ? 0.7 : 1);
      if (k === 6) { this.gold.value = au ? 1 : 0; this.hue.value.setRGB(...R.qi); this.tone = hue; const n = ARTS.count[this.tier]; this.swords.forEach((s, i) => { s.on = i < n; s.free = false; s.t = -i * (0.36 / n); s.a = n > 1 ? (i / (n - 1)) * 2 - 1 : 0; s.p.copy(p.pos).setY(p.pos.y + 1); s.id = this.id--; }); }
      if (k === 7) { this.field = 2.1; const f = () => { const g = this.goal.clone(); g.y = this.ground(g); return g; }; B.rune(f(), UP, ARTS.field, VIOLET, 2.3, 0.5, f); B.rune(this.goal.clone().add(new V(0, 26, 0)), UP, 11, VIOLET, 2.3, -0.4, () => this.goal.clone().add(new V(0, 26, 0))); }
      if (k === 9) { this.wyrm?.call(p.pos, p.yaw); B.pillar(foot, 26, 2.6, GOLD, 0.8); this.sound.roar(0.7); }
      if (k === 11) { this.field = 4.4; this.hole.open(this.goal); this.sound.thunder(0.7, 0.1); const f = () => (this.hole.busy ? this.hole.at.clone().setY(this.ground(this.goal)) : null); B.rune(f()!, UP, 20, VOID, 3.8, -1.3, f); B.rune(f()!, UP, 11, VOID, 3.6, 1.8, f); }
      if (k === 10) { // trời tối lại, trận đồ mở trên không, pháp tướng trồi lên khỏi mây sau lưng mục tiêu
        this.field = 3.6; const g = this.goal.clone(), f = this.ground(g); this.titan.rise(g, p.pos, f); this.sound.thunder(0.6, 0.1); const c = g.clone().setY(f + 0.2), sag = c.y - g.y; B.rune(c, UP, 24, GOLD, 2.6, 0.4, this.loose ? () => (this.press < ARTS.late ? this.goal.clone().setY(this.goal.y + sag) : null) : null); B.pillar(c, 90, 22, GOLD, 1.6); fx.puff(c, 70, { v: 16, up: 5, size: 3.2, a: 0.34, life: 2.2, c: [1.1, 0.95, 0.7] });
      }
      if (k === 8) { this.field = 2.4; this.face(); const back = (h: number, b: number) => () => (this.slam < 0 ? this.goal.clone().addScaledVector(this.to, -b).setY(this.goal.y + h) : null), n = this.to.clone().multiplyScalar(0.94).setY(0.34).normalize(); B.rune(back(ARTS.drop + 1, ARTS.back + 5)()!, n, 19, GOLD, 2.2, 0.35, back(ARTS.drop + 1, ARTS.back + 5)); B.rune(back(ARTS.drop + 1, ARTS.back + 3)()!, n, 11, GOLD, 2.0, -0.6, back(ARTS.drop + 1, ARTS.back + 3)); }
      return;
    }
    this.casting = 0;
    if (k === 6) { const L = this.swords.filter(s => s.on); L.sort((a, b) => Math.abs(a.a) - Math.abs(b.a)).forEach((s, i) => { s.free = true; s.t = 0; s.wait = i * ((0.4 + L.length * 0.012) / L.length); }); this.sound.whoosh(1); B.flash(foot.clone().setY(foot.y + 1.2), 4, hue, 0.3); }
    if (k === 7) { this.bolts = ARTS.bolts[this.tier]; this.boltT = 0; this.kick = 0.4; }
    if (k === 9) { this.wyrm?.release(); this.sound.roar(1); this.sound.whoosh(1); this.kick = 0.6; }
    if (k === 10) { this.press = 0; this.sound.whoosh(1); this.kick = 0.5; }
    if (k === 11) { this.hole.release(); this.sound.roar(0.5); this.sound.whoosh(1); this.kick = 0.7; }
    if (k === 8) { this.slam = 0; this.from.copy(this.goal); this.face(); this.sound.whoosh(1); }
  }
  /** Dẹp mọi pháp thuật đang dở. */
  clear() { for (const s of this.swords) s.on = false; this.bolts = 0; this.field = 0; this.slam = -1; this.ready = 0; this.hand.hide(); this.casting = 0; this.wyrm?.stop(); this.titan.fade(); this.press = -1; this.rain.length = 0; this.hole.clear(); }
  /** Đầu ngón tay quay về phía người ra chiêu, để lúc giơ lên thì thấy trọn lòng bàn tay. */
  private face() { const p = this.player, d = p.pos.clone().sub(this.goal).setY(0); if (d.lengthSq() < 1) d.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); this.to.copy(d.normalize()); }

  /** Phần đánh đấm; trả về độ rung. */
  step(dt: number, cam: THREE.Vector3) {
    const p = this.player, fx = this.fx, B = fx.burst; let kick = this.kick; this.kick = 0; if (this.casting && p.palm !== this.casting) { if (this.casting === 9) this.wyrm?.stop(); if (this.casting === 10) this.titan.fade(); if (this.casting === 11) this.hole.stop(); this.casting = 0; this.field = Math.min(this.field, 0.2); for (const s of this.swords) if (s.on && !s.free) s.on = false; }
    if (this.loose) { if (!this.busy) this.loose = false; else { const was = this.spot.clone(); this.spot.addScaledVector(p.vel, dt).lerp(this.lead(new V()), damp(9, dt)); if (this.casting === 10 || this.press >= 0) this.titan.move(was.subVectors(this.spot, was)); } }
    // kiếm: xoè quạt sau lưng, rồi từng thanh vọt ra, uốn theo mục tiêu
    const fwd = new V(Math.sin(p.yaw), 0, Math.cos(p.yaw)), side = new V(fwd.z, 0, -fwd.x), goal = this.goal;
    for (const [i, s] of this.swords.entries()) if (s.on) {
      s.t += dt;
      if (!s.free || s.t < s.wait) { const a = s.a * 1.62, r = 1.55 + (i % 2) * 0.42, out = new V().addScaledVector(side, Math.sin(a)).addScaledVector(UP, Math.cos(a)), q = p.pos.clone().addScaledVector(fwd, -0.45).addScaledVector(out, r); q.y += 1.25 + Math.sin(s.t * 5 + s.a * 9) * 0.05; s.p.lerp(q, damp(s.free ? 30 : 13, dt)); const aim = goal.clone().sub(s.p).normalize(); s.d.copy(out).lerp(aim, s.free ? sstep(0, 0.12, s.t) : 0).normalize(); s.v.copy(s.d).multiplyScalar(16).addScaledVector(out, 15); continue; }
      const to = goal.clone().sub(s.p), l = to.length(), u = s.t - s.wait; to.divideScalar(l || 1); const w = to.multiplyScalar(ARTS.speed + Math.max(0, p.vel.dot(to))); s.v.lerp(w, damp(4 + u * 16, dt)); s.d.copy(s.v).normalize(); const go = s.v.length() * dt, h = this.world.raycast(s.p, s.d, go + 0.3);
      s.p.addScaledVector(s.v, dt); const hit = this.beasts.touch(s.id, s.p, 0.7, 6, s.d); if (hit) { s.on = false; kick = Math.max(kick, 0.18); continue; }
      if (h || l < 1 || u > 1.7) { s.on = false; if (h || l < 1) { B.flash(s.p, 2.2, this.tone, 0.22); fx.puff(s.p, 5, { v: 2, up: 2, size: 0.5, a: 0.22 }); } }
    }
    // lôi trận: trời tối lại, sét giáng liên tiếp vào giữa trận
    this.field = Math.max(0, this.field - dt); this.storm.veil = this.field > 0 ? 0.72 : 0;
    if (this.bolts > 0 && (this.boltT -= dt) <= 0) {
      this.bolts--; this.boltT = 1.1 / ARTS.bolts[this.tier] * (0.8 + Math.random() * 0.4); const last = this.bolts === 0, at = goal.clone(); if (!last) { const w = 3 + this.tier; at.add(new V((Math.random() - 0.5) * w, 0, (Math.random() - 0.5) * w)); } const sky = at.clone().add(new V((Math.random() - 0.5) * 16, 95, (Math.random() - 0.5) * 16)), g = this.ground(at), f = this.foe;
      B.arc(sky, at, last ? 0.30 : 0.15, VIOLET, last ? 0.55 : 0.34, 0.11, last ? 6 : 3); if (last) for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + Math.random(); B.arc(new V(at.x + Math.cos(a) * ARTS.field, g, at.z + Math.sin(a) * ARTS.field), at, 0.07, VIOLET, 0.6, 0.2, 1); } if (f && !f.gone) B.shock(() => f.balls(), last ? 9 : 4, VIOLET, last ? 1.1 : 0.6); { const a = Math.random() * 6.283, e = new V(at.x + Math.cos(a) * ARTS.field * 1.3, 0, at.z + Math.sin(a) * ARTS.field * 1.3); e.y = this.ground(e.setY(at.y)); B.arc(at.clone(), e, 0.06, VIOLET, 0.35, 0.22, 1); fx.puff(e, 6, { v: 3, up: 3, size: 0.5, a: 0.25 }); }
      this.sound.thunder(last ? 0.95 : 0.55, 0); this.storm.flash = Math.max(this.storm.flash, last ? 0.42 : 0.24);
      this.beasts.touch(this.id--, at, last ? 4 : 2.5, 7, new V(0, -1, 0)); B.flash(at, last ? 11 : 6, VIOLET, 0.28); kick = Math.max(kick, last ? 0.9 : 0.5); if (last) { fx.ring(at, 9); B.pillar(at.clone().setY(this.ground(at)), 34, 9, VIOLET, 0.7); }
      for (let i = 0; i < 10; i++) fx.mote(at, new V(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(22), 0.2, 0.5, [1.2, 1.0, 2.3]);
    }
    // bàn tay hiện dần giữa trận đồ trên trời lúc bắt quyết: nắm hờ rồi xoè ra
    if (this.casting === 8 && this.slam < 0) { this.ready = clamp(p.palmT / PALMS[8].hit, 0, 1); const c = this.ready; this.face(); this.hand.pose(this.from.copy(this.goal).addScaledVector(this.to, -ARTS.back).setY(this.goal.y + ARTS.drop + (1 - c) * 5), this.to, TILT, 0.75 * (1 - sstep(0.35, 0.95, c)), sstep(0.12, 0.85, c), 1 - c * 0.6, dt); }
    else if (this.ready > 0 && this.slam < 0) { this.ready = Math.max(0, this.ready - dt * 3); this.hand.pose(this.hand.group.position.clone(), this.to, TILT, 0.3, this.ready, 0.4, dt); }
    // bàn tay khổng lồ: rơi nhanh dần, đè xuống, rồi tan thành cánh hoa vàng
    if (this.slam >= 0) {
      const was = this.slam; this.slam += dt; const k = clamp(this.slam / ARTS.fall, 0, 1); if (k < 1) this.from.copy(this.goal); const g = this.ground(this.from), low = Math.max(g + 1.2, this.from.y + 0.6 + 4.4 * sstep(3, 7, this.from.y - g)); const sink = this.slam > ARTS.fall ? Math.min(1, (this.slam - ARTS.fall) / 0.5) : 0; const show = 1 - sstep(ARTS.fall + 0.45, ARTS.fall + 1.25, this.slam); this.ready = 0;
      // giơ thẳng rồi úp dần xuống trong lúc rơi, chạm đất thì các ngón ghì nhẹ
      this.hand.pose(new V(this.from.x, low + (1 - k * k * k) * ARTS.drop - sink * Math.min(3, low - g - 1), this.from.z).addScaledVector(this.to, -ARTS.back * (1 - k * k)), this.to, TILT * (1 - sstep(0.05, 1, k)), -0.10 * k + 0.22 * sink, show, 0.4 + 0.6 * (1 - sink), dt);
      if (was < ARTS.fall && this.slam >= ARTS.fall) {
        const c = this.from.clone(), f = c.clone().setY(g); this.beasts.touch(this.id--, c, ARTS.press, 8, new V(0, -1, 0)); kick = 1.3; this.storm.flash = Math.max(this.storm.flash, 0.3); this.sound.thud(1); this.sound.thunder(0.7, 0.05); B.flash(f.clone().setY(f.y + 1.5), 20, GOLD, 0.3); B.rune(f, UP, 13, GOLD, 1.6, 0.8); B.pillar(f, 60, 11, GOLD, 0.8); B.petals(c, 90, GOLD, 17, 0.34);
        this.shower(f, ARTS.after[this.tier], 0.16); for (const r of [8, 14, 22]) fx.ring(f, r, undefined, true); fx.puff(f, 60, { v: 15, up: 4, size: 1.7, a: 0.3, life: 1.5 }); for (let i = 0; i < 50; i++) { const a = Math.random() * 6.283; fx.mote(f, new V(Math.cos(a) * 20, 4 + Math.random() * 14, Math.sin(a) * 20).multiplyScalar(0.5 + Math.random() * 0.7), 0.26, 1.2, GOLD); }
      }
      if (this.slam > ARTS.fall + 1.25) { this.slam = -1; this.hand.hide(); }
    }
    // kim long: cắn xé từng nhát, rồi bổ xuống nổ tung
    if (this.wyrm) {
      const say = this.wyrm.step(dt, p.pos, goal, this.ground(goal), p.mode !== 'ground' && (this.loose || this.wyrm.state === 'coil') ? p.vel : null), h = this.wyrm.head.clone(), d = goal.clone().sub(h).normalize();
      if (say === 'bite') { this.beasts.touch(this.id--, goal.clone(), 3.5, 9, d); B.slash(goal.clone(), 8, GOLD, 0.34); B.flash(goal.clone(), 7, GOLD, 0.26); kick = Math.max(kick, 0.4); this.sound.thud(0.6); }
      if (say === 'boom') { const f = goal.clone().setY(this.ground(goal)); for (let i = 0; i < 3; i++) this.beasts.touch(this.id--, goal.clone(), 8, 9, new V(0, -1, 0)); kick = 1.2; this.storm.flash = Math.max(this.storm.flash, 0.3); this.sound.thud(1); this.sound.thunder(0.7, 0.03); this.sound.roar(0.9); B.flash(goal.clone(), 19, GOLD, 0.36); B.rune(f, UP, 12, GOLD, 1.5, 1); B.pillar(f, 55, 12, GOLD, 0.9); B.petals(goal.clone(), 80, GOLD, 16, 0.3); for (const r of [7, 13, 20]) fx.ring(f, r, undefined, true); fx.puff(f, 50, { v: 14, up: 5, size: 1.6, a: 0.3, life: 1.4 }); for (const j of this.wyrm.joints) for (let i = 0; i < 2; i++) fx.mote(j, new V(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(16), 0.2, 1.1, GOLD); }
    }
    // pháp tướng ấn cả hai tay xuống, rồi mưa chưởng ấn quanh đó
    if (this.press >= 0) {
      const was = this.press; this.press += dt; if (was < ARTS.late && this.press >= ARTS.late) {
        const c = goal.clone(), g = this.ground(c), f = c.clone().setY(g); this.beasts.touch(this.id--, c, ARTS.titan, 10, new V(0, -1, 0)); kick = 1.6; this.storm.flash = Math.max(this.storm.flash, 0.5); this.sound.thud(1); this.sound.thunder(1, 0.02); B.flash(f.clone().setY(g + 2), 34, GOLD, 0.42); B.rune(f, UP, 22, GOLD, 2.2, 0.9); B.pillar(f, 110, 20, GOLD, 1.1); B.petals(c, 140, GOLD, 24, 0.4);
        for (const r of [10, 18, 28, 40]) fx.ring(f, r, undefined, true); fx.puff(f, 90, { v: 22, up: 6, size: 2.4, a: 0.32, life: 1.8 }); for (let i = 0; i < 80; i++) { const a = Math.random() * 6.283; fx.mote(f, new V(Math.cos(a) * 30, 5 + Math.random() * 22, Math.sin(a) * 30).multiplyScalar(0.4 + Math.random() * 0.8), 0.3, 1.5, GOLD); }
        this.shower(f, ARTS.rain + ARTS.after[this.tier], 0.18);
      }
      if (this.press > ARTS.late + 0.75) { this.press = -1; this.titan.fade(); }
    }
    // hố đen: hút, nghiến từng nhát, sụp lại thành một điểm rồi nổ tung
    if (this.hole.busy) {
      const say = this.hole.step(dt, goal), c = this.hole.at.clone(), H = this.hole; if (H.state === 'suck') { this.beasts.suck(c, HOLE.pull, 26, dt); kick = Math.max(kick, 0.10); this.storm.flash = Math.max(this.storm.flash, 0); }
      if (say === 'tick') { this.beasts.touch(this.id--, c, 15, 11, UP); B.arc(c.clone().add(new V((Math.random() - 0.5) * 34, (Math.random() - 0.3) * 16, (Math.random() - 0.5) * 34)), c, 0.12, VOID, 0.4, 0.2, 2); this.sound.thud(0.35); }
      if (say === 'boom') { const g = this.ground(c), f = c.clone().setY(g); for (let i = 0; i < 5; i++) this.beasts.touch(this.id--, c, HOLE.boom, 11, new V(0, -1, 0)); kick = 1.8; this.storm.flash = Math.max(this.storm.flash, 0.6); this.sound.thud(1); this.sound.thunder(1, 0.02); this.sound.roar(0.7); B.flash(c, 44, [1.5, 1.3, 2.4], 0.5); B.pillar(f, 130, 16, VOID, 1.2); B.rune(f, UP, 24, VOID, 2.2, 1.2); B.petals(c, 120, VOID, 26, 0.36); for (const r of [12, 22, 34, 48]) fx.ring(c, r, undefined, VOID); fx.puff(f, 80, { v: 22, up: 6, size: 2.3, a: 0.3, life: 1.8 }); for (let i = 0; i < 100; i++) { const d = new V(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).normalize(); fx.mote(c, d.multiplyScalar(14 + Math.random() * 34), 0.28, 1.4, i % 3 ? VOID : [2, 2, 2.4]); } this.shower(f, ARTS.after[this.tier], 0.25); }
    }
    for (const q of this.rain) if ((q.t -= dt) <= 0) { q.p.y = this.ground(q.p.setY(q.p.y + 3)); B.flash(q.p.clone().setY(q.p.y + 1), q.r * 2.4, GOLD, 0.26); B.pillar(q.p, 26, q.r * 1.1, GOLD, 0.5); fx.ring(q.p, q.r * 1.6, undefined, true); kick = Math.max(kick, 0.3); this.sound.thud(0.5); } if (this.rain.length) this.rain = this.rain.filter(q => q.t > 0);
    return kick;
  }
  /** Mưa chưởng ấn quanh `f`. */
  private shower(f: THREE.Vector3, n: number, late: number) { for (let i = 0; i < n; i++) { const a = i * 2.4, r = 5 + i * 1.15; this.rain.push({ t: late + i * 0.07, p: f.clone().add(new V(Math.cos(a) * r, 0, Math.sin(a) * r)), r: 3 + (i % 3) }); } }
  /** Đặt hình kiếm và vệt sáng của khung này. */
  update(dt: number, cam: THREE.Vector3, ahead: THREE.Vector3) {
    if (this.hole.busy || this.hole.group.visible) this.hole.update(dt, cam, ahead, this.ground(this.goal));
    this.wyrm?.update(dt); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new V(), A = this.mesh.geometry.getAttribute('aA') as THREE.InstancedBufferAttribute, T = this.tail.geometry.getAttribute('aA') as THREE.InstancedBufferAttribute, Z = new V(0, 0, 1); let any = false;
    this.swords.forEach((w, i) => { const fly = w.free && w.t >= w.wait, a = A.getX(i), n = w.on ? Math.min(1, a + dt * 6 * +(w.t > 0)) : Math.max(0, a - dt * 9); A.setX(i, n); any ||= n > 0.01; q.setFromUnitVectors(Z, w.d); this.mesh.setMatrixAt(i, m.compose(w.p, q, s.setScalar(w.free ? 1.25 : 0.95))); T.setX(i, fly ? n * 0.9 : n * 0.25); this.tail.setMatrixAt(i, m.compose(w.p, q, s.set(0.3, 0.3, fly ? clamp((w.t - w.wait) * 26, 0.4, 5.5) : 0.5))); });
    this.mesh.visible = this.tail.visible = any; for (const o of [this.mesh, this.tail]) { o.instanceMatrix.needsUpdate = true; o.geometry.getAttribute('aA').needsUpdate = true; }
  }
}
