import * as THREE from 'three';
import { handMat, handU, loadHand, tailGeo, tailMat, NOISE, type HandArt, type HandU } from './qihand';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Character } from '../player/character';
import { kindOf, PALMS, type PalmKind } from '../player/palm';
import { rankOf } from '../player/regalia';
import type { Effects } from './fx';
import type { Hue } from './burst';
import { clamp, mix, sstep } from './noise';
import { seaAt } from '../world/wild/regions';

/** Chưởng phong: vỏ khí cong, dấu bàn tay khổng lồ, vòng gió quét ngang và quả cầu khí tụ giữa hai tay. */
const V = THREE.Vector3;
/** Khí nhuốm màu của cảnh giới (`uHue`) tới đâu (`uTint`): 0 là khí trong. */
const uTint = { value: 0 }, uHue = { value: new THREE.Color(1, 1, 1) };
const mat = (mode: number) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uMode: { value: mode }, uTint, uHue },
  vertexShader: 'varying vec3 vN, vP, vL; void main(){ vL = position; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.0); vP = m.xyz; gl_Position = projectionMatrix * m; }',
  fragmentShader: `uniform float uT, uA, uMode, uTint; uniform vec3 uHue; varying vec3 vN, vP, vL; ${NOISE}
    /** Sợi khí mảnh, sáng: đường sống của nhiễu. */ float fil(vec3 p, float k){ return pow(1.0 - abs(nn(p) * 2.0 - 1.0), k); }
    void main(){
      float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vP))), 1.6), a, hot = 0.0; vec3 hue = mix(vec3(0.62, 1.02, 1.18), uHue, uTint); hue = mix(hue, hue * hue / max(hue.r, max(hue.g, hue.b)), 0.6);
      if (uMode < 0.5) { // mũi khí: sợi gió cuộn quanh trục, đầu mũi loe sáng, mép ngoài tơi ra
        float r = length(vL.xy), g = atan(vL.y, vL.x) + r * 2.6 - uT * 7.0; vec2 c = vec2(cos(g), sin(g)); float s = fil(vec3(c * 2.4, r * 1.6 - uT * 2.2), 9.0), s2 = fil(vec3(c * 5.5, r * 2.8 - uT * 3.0 + 4.0), 12.0), m = smoothstep(0.12, 0.42, r) * (1.0 - smoothstep(0.62, 1.0, r + 0.16 * nn(vec3(c * 3.0, uT * 2.0))));
        a = (s * 0.85 + s2 * 0.7 + 0.035) * m; hot = s2 * 0.6 + s * 0.25;
      } else if (uMode < 2.5) { // vòng quét: những lưỡi gió mỏng lượn quanh người
        float g = atan(vL.z, vL.x) - uT * 5.0, y = vL.y; vec2 c = vec2(cos(g), sin(g)); float yy = y + 0.13 * sin(g * 2.0 + uT * 3.0) + 0.05 * sin(g * 5.0), s = fil(vec3(c * 1.7, yy * 5.5 + 2.0), 11.0), s2 = fil(vec3(c * 3.6, yy * 12.0), 14.0), m = 1.0 - smoothstep(0.06, 0.46, abs(yy)), head = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(g * 3.0), 2.0);
        a = (s * 0.95 + s2 * 0.6 + 0.02) * m * head; hot = s2 * 0.5 + s * 0.35;
      } else { float s = fil(vL * 3.2 + vec3(0.0, uT * 3.0, uT), 6.0) * 0.8 + fil(vL * 7.0 - uT * 4.0, 9.0) * 0.6; a = fr * 0.9 + s + 0.10; hot = s * 0.6 + smoothstep(0.5, 0.0, fr) * 0.25; }
      a *= uA; if (a < 0.004) discard; gl_FragColor = vec4(mix(hue * 0.80, vec3(1.25), clamp(hot, 0.0, 1.0) * 0.40) * min(a, 1.6), min(a, 1.0) * 0.42);
    }`,
});

interface Gust { m: THREE.Mesh; on: boolean; t: number; life: number; pos: THREE.Vector3; dir: THREE.Vector3; v: number; from: number; to: number; a: number; drip: number; big: boolean; kind: 'shell' | 'hand' | 'ring'; /** Luồng này thuộc lần ra chưởng thứ mấy, thế nào. */ id: number; palm: PalmKind; /** Riêng bàn tay: tay trái thì -1, ngả ngón về sau bao nhiêu, đã đập vào đâu chưa, và tới lượt toé lửa. */ side: number; lean: number; broke: number; spit: number; u?: HandU }

export class QiArt {
  private gusts: Gust[] = []; private orb: THREE.Mesh; private ray = new V(); private queue: { t: number; f: () => void }[] = []; /** Chưởng to và xa gấp mấy (`player.gift.palm`). */ private size = 1; private get au() { return uTint.value > 0 ? (uHue.value.toArray() as Hue) : false; } private id = 0; private palm: PalmKind = 1; private scene: THREE.Scene; /** Tải xong bàn tay khí. */ ready: Promise<void>; private marks: { m: THREE.Mesh; t: number; life: number }[] = [];
  /** Yêu thú đang bị nhắm: luồng chưởng bẻ nhẹ theo. */ mark: THREE.Vector3 | null = null; /** Hỏi xem luồng chưởng có chạm yêu thú không; trả về chỗ trúng. */ touch: (id: number, p: THREE.Vector3, r: number, kind: PalmKind, dir: THREE.Vector3) => THREE.Vector3 | null = () => null;
  constructor(scene: THREE.Scene, private world: World, private fx: Effects) {
    const shell = new THREE.SphereGeometry(1, 64, 20, 0, Math.PI * 2, 0, 1.45).rotateX(Math.PI / 2).scale(1, 1, 0.55);
    const ring = new THREE.CylinderGeometry(1, 0.94, 1, 96, 6, true);
    const add = (g: THREE.BufferGeometry, mode: number, kind: Gust['kind'], n: number) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(g, mat(mode)); m.visible = false; m.frustumCulled = false; m.renderOrder = 7; scene.add(m); this.gusts.push({ m, on: false, t: 0, life: 1, pos: new V(), dir: new V(0, 0, 1), v: 0, from: 1, to: 1, a: 1, drip: 0, big: false, kind, id: 0, palm: 1, side: 1, lean: 0, broke: 0, spit: 0 }); } };
    add(shell, 0, 'shell', 12); add(ring, 2, 'ring', 5); this.scene = scene; this.ready = loadHand().then(h => this.arm(h)).catch(e => console.warn('Không tải được bàn tay khí', e));
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat(3)); this.orb.visible = false; this.orb.renderOrder = 7; scene.add(this.orb);
  }
  /** Tải xong khối tay thì dựng sẵn các bàn tay khí và dấu tay in trên vách. */
  private arm(h: HandArt) {
    const tone = { uHue, uTint }, tail = tailGeo(); for (let i = 0; i < 18; i++) { const u = handU(), m = new THREE.Mesh(h.geo, handMat(h, u, tone)), t = new THREE.Mesh(tail, tailMat(u, tone)); m.add(t); m.visible = false; m.frustumCulled = t.frustumCulled = false; m.renderOrder = 7; t.renderOrder = 8; this.scene.add(m); this.gusts.push({ m, on: false, t: 0, life: 1, pos: new V(), dir: new V(0, 0, 1), v: 0, from: 1, to: 1, a: 1, drip: 0, big: false, kind: 'hand', id: 0, palm: 1, side: 1, lean: 0, broke: 0, spit: 0, u }); }
    const q = new THREE.PlaneGeometry(1, 1), map = { value: h.print }; for (let i = 0; i < 10; i++) { const u = { uK: { value: 0 } }, m = new THREE.Mesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...u, uMap: map, uHue: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vU; uniform sampler2D uMap; uniform float uK; uniform vec3 uHue; void main(){ vec3 t = texture2D(uMap, vU).rgb; float hot = pow(1.0 - uK, 2.2), on = 1.0 - smoothstep(0.70, 1.0, uK), d = t.r * (0.55 + 0.45 * t.g); vec3 c = uHue * (d * (hot * 1.5 + 0.05) + t.b * hot * 0.55 + pow(max(0.0, 1.0 - t.g), 2.0) * t.r * hot * 0.9); gl_FragColor = vec4(c * on, t.r * 0.55 * on); }' })); m.visible = false; m.renderOrder = 5; this.scene.add(m); this.marks.push({ m, t: 9, life: 1 }); }
  }
  /** Bàn tay đập vào vách: để lại dấu chưởng sáng rực rồi nguội dần. */
  private stamp(p: THREE.Vector3, n: THREE.Vector3, size: number, side: number) {
    const k = this.marks.reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a), this.marks[0]); if (!k) return; const u = (k.m.material as THREE.ShaderMaterial).uniforms; k.t = 0; k.life = 2.6; u.uK.value = 0; u.uHue.value.copy(uHue.value); if (uTint.value < 0.1) u.uHue.value.setRGB(0.62, 1.05, 1.22);
    const z = n.clone(), up = Math.abs(z.y) > 0.94 ? new V(1, 0, 0) : new V(0, 1, 0), x = new V().crossVectors(up, z).normalize(); k.m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V().crossVectors(z, x), z)); k.m.position.copy(p).addScaledVector(n, 0.05); k.m.scale.set(size * side, size, 1); (k.m.material as THREE.Material).side = THREE.DoubleSide; k.m.visible = true;
  }
  private fire(kind: Gust['kind'], pos: THREE.Vector3, dir: THREE.Vector3, o: { v: number; life: number; from: number; to: number; a: number; big?: boolean; roll?: number; side?: number; lean?: number }) {
    const s = this.size, far = Math.sqrt(this.size); const pool = this.gusts.filter(g => g.kind === kind), g = pool.find(q => !q.on) ?? pool.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b), pool[0]); if (!g) return null;
    g.on = true; g.t = 0; g.id = this.id; g.palm = this.palm; g.life = o.life * far; g.pos.copy(pos); g.dir.copy(dir); g.v = o.v * far; g.from = o.from * far; g.to = o.to * s; g.a = o.a; g.big = !!o.big; g.drip = 0; g.m.visible = true;
    if (kind === 'ring') g.m.rotation.set(0, Math.random() * 6, 0);
    else if (kind === 'hand') { g.side = o.side ?? 1; g.lean = o.lean ?? 0; g.broke = 0; g.spit = 0; g.u!.uT.value = Math.random() * 9; g.u!.uGone.value = 0; this.turn(g); }
    else { g.m.up.set(0, 1, 0); g.m.lookAt(pos.clone().add(dir)); g.m.rotateZ(o.roll ?? 0); }
    return g;
  }
  /** Lòng bàn tay quay về hướng bay, đầu ngón hướng lên; `lean`: nghiêng sang bên. */
  private turn(g: Gust) { const x = g.dir.clone().negate(), y = new V(0, 1, 0).addScaledVector(g.dir, -g.dir.y); if (y.lengthSq() < 0.02) y.set(-g.dir.x, 0, -g.dir.z).normalize().addScaledVector(g.dir, 0.01); y.normalize().applyAxisAngle(g.dir, g.lean); g.m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new V().crossVectors(x, y))); }

  onEvent(e: string, p: Player, ch: Character) {
    const k = kindOf(e); if (!k || k > 5 || e[0] !== 'h') return; const R = rankOf(p.gift.rank), hue = R.qi, au = R.tint > 0 ? hue : false, n = R.hands[k - 1]; this.size = p.gift.palm; uTint.value = R.tint; uHue.value.setRGB(...hue);
    this.id++; this.palm = k; const d = p.palmDir.clone(), o = ch.palmAt.clone().addScaledVector(d, 0.35), w: [number, number, number] = au ? [0.45 + hue[0] * 0.5, 0.45 + hue[1] * 0.5, 0.45 + hue[2] * 0.5] : [0.9, 0.97, 1.0], foot = p.pos.clone().setY(p.pos.y + 0.08), low = p.mode === 'ground', lie = (low && this.world.raycast(foot.clone().setY(foot.y + 0.6), new V(0, -1, 0), 1.5)?.normal.clone()) || new V(0, 1, 0), step = foot.clone().addScaledVector(lie, 0.12); // vòng khí dưới chân nằm theo độ dốc của mái
    if (au) for (let i = 0; i < (k === 5 ? 40 : 12); i++) { const r = k === 4 ? new V(Math.random() - 0.5, 0.1, Math.random() - 0.5).normalize() : d; this.fx.mote(o, r.clone().multiplyScalar(6 + Math.random() * (k === 5 ? 30 : 16)).add(new V(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).multiplyScalar(5)), 0.15, 0.7, hue); }
    this.prints(k, n, o, d, p); this.fx.burst.flash(o, (k === 5 ? 2.4 : k === 4 ? 0 : k === 3 ? 1.5 : 1) * this.size, this.tone, 0.2);
    if (k <= 2) { this.fire('shell', o, d, { v: 24, life: 0.55, from: 0.22, to: 1.9, a: 0.95, roll: k * 2 }); this.fx.ring(o, 0.7 * this.size, d, au); this.fx.puff(o, 7, { v: 0.7, size: 0.3, a: 0.26, c: w, life: 0.5, dir: d.clone().multiplyScalar(9) }); if (low) this.fx.puff(foot, 4, { v: 1.4, size: 0.45, a: 0.18 }); }
    if (k === 3) {
      this.fire('shell', o, d, { v: 27, life: 0.8, from: 0.3, to: 3.0, a: 1 }); this.later(0.07, () => this.fire('shell', o, d, { v: 23, life: 0.75, from: 0.2, to: 1.7, a: 0.7, roll: 2 }));
      this.fx.ring(o, 1.3 * this.size, d, au); this.fx.ring(o, 0.7 * this.size, d, au); this.fx.puff(o, 16, { v: 1.4, size: 0.45, a: 0.3, c: w, life: 0.7, dir: d.clone().multiplyScalar(13) }); if (low) { this.fx.puff(foot, 14, { v: 3.2, size: 0.7, a: 0.24 }); this.fx.ring(step, 2 * this.size, lie, au); }
    }
    if (k === 4) {
      const c = p.pos.clone().setY(p.pos.y + 0.95), up = new V(0, 1, 0); this.fire('ring', c, up, { v: 0, life: 0.75, from: 0.5, to: 6.5, a: 0.95 }); this.later(0.10, () => this.fire('ring', c, up, { v: 0, life: 0.7, from: 0.4, to: 4.6, a: 0.7 }));
      this.fx.ring(step, 5.2 * this.size, lie, au); this.fx.puff(foot, 34, { v: 7, up: 1.6, size: 0.8, a: low ? 0.28 : 0.14, life: 0.9 }); this.fx.puff(foot, 14, { v: 6, up: 5, size: 0.15, a: 0.9, c: [0.22, 0.34, 0.09], g: 4, life: 1.5 });
    }
    if (k === 5) {
      this.fire('shell', o, d, { v: 31, life: 1.1, from: 0.5, to: 5.6, a: 0.7, big: true });
      this.later(0.08, () => this.fire('shell', o, d, { v: 27, life: 1.0, from: 0.3, to: 3.2, a: 0.7, roll: 2 })); this.fx.ring(o, 2.4 * this.size, d, au); this.fx.ring(o, 1.3 * this.size, d, au);
      this.fx.puff(o, 34, { v: 2.4, size: 0.6, a: 0.32, c: w, life: 0.9, dir: d.clone().multiplyScalar(17) }); if (low) { this.fx.puff(foot, 30, { v: 5.5, size: 1, a: 0.3, life: 1.1 }); this.fx.ring(step, 4.2 * this.size, lie, au); }
    }
  }
  /** Dấu bàn tay lớn bay theo chưởng: một bàn đi giữa, các bàn còn lại xoè quạt hai bên, bay ra sau một nhịp và nhỏ hơn; Hồi Phong Chưởng thì toả đều ra bốn phía. Chỉ để nhìn, đòn vẫn tính bằng luồng khí. */
  private prints(k: PalmKind, n: number, o: THREE.Vector3, d: THREE.Vector3, p: Player) {
    if (!n) return; const id = this.id, up = new V(0, 1, 0), side = new V().crossVectors(up, d); if (side.lengthSq() < 0.01) side.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw)); side.normalize(); const big = k === 5, to = big ? 7.6 : k === 3 ? 3.2 : k === 4 ? 2.5 : 1.9, hand = k === 2 ? -1 : 1;
    if (k === 4) { const c = p.pos.clone().setY(p.pos.y + 1.1); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, q = new V(Math.sin(a), 0, Math.cos(a)); this.fire('hand', c.clone().addScaledVector(q, 0.9), q, { v: 19, life: 0.8, from: 0.4, to, a: 1, side: i % 2 ? -1 : 1 }); } return; }
    for (let i = 0; i < n; i++) { const j = Math.ceil(i / 2) * (i % 2 ? 1 : -1), l = Math.abs(j), a = j * (big ? 0.19 : 0.16), dir = d.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).addScaledVector(up, big ? l * 0.035 : 0).normalize(), s = 0.92 ** l * (l ? 0.72 : 1);
      const go = () => { const was = this.id; this.id = id; this.fire('hand', o.clone().addScaledVector(d, 0.6).addScaledVector(side, j * (big ? 0.9 : 0.35)).add(new V(0, big ? 0.55 : 0.2, 0)), dir, { v: big ? 22 : 25, life: big ? 1.5 : 0.75, from: big ? 1 : 0.45, to: to * s, a: 1, big: big && !l, side: l ? (j > 0 ? hand : -hand) : hand, lean: l ? -j * 0.13 : -0.10 * hand }); this.id = was; }; if (l) this.later(l * (big ? 0.06 : 0.035), go); else go(); }
  }
  /** Màu khí hiện thời, kể cả khi khí còn trong. */
  private get tone(): Hue { return uTint.value > 0.1 ? (uHue.value.toArray() as Hue) : [0.62, 1.05, 1.22]; }
  /** Bàn tay đập trúng: đứng khựng lại rồi vỡ. */
  private smash(g: Gust) { g.broke = 1e-4; for (let i = 0; i < (g.big ? 26 : 10); i++) this.shard(g, 1.8); }
  private crumble(g: Gust, dt: number) { g.broke += dt / 0.36; const U = g.u!; U.uT.value += dt; U.uGone.value = Math.max(U.uGone.value, g.broke); U.uCurl.value += (-0.22 - U.uCurl.value) * Math.min(1, dt * 18); g.pos.addScaledVector(g.dir, dt * 1.2); this.sparks(g, dt, 2); if (g.broke >= 1) g.on = g.m.visible = false; }
  /** Một đốm khí bật ra từ một chỗ bất kỳ trên bàn tay. */
  private shard(g: Gust, k: number) { const s = g.m.scale.y, q = new V(0.05, Math.random() * 0.9 - 0.42, (Math.random() - 0.5) * 0.55).multiplyScalar(s).applyQuaternion(g.m.quaternion).add(g.m.position), v = new V(Math.random() - 0.5, Math.random() - 0.35, Math.random() - 0.5).multiplyScalar(2.4 * k * Math.sqrt(s)); if (!g.broke) v.addScaledVector(g.dir, g.v * 0.25); this.fx.mote(q, v, 0.035 + 0.03 * Math.sqrt(s) * (0.5 + Math.random()), 0.45 + Math.random() * 0.4, this.tone); }
  private sparks(g: Gust, dt: number, k: number) { g.spit -= dt; while (g.spit < 0) { g.spit += (g.big ? 0.012 : 0.035) / k; this.shard(g, k * 0.6); } }
  private later(t: number, f: () => void) { this.queue.push({ t, f }); }

  /** Trả về độ rung khi chưởng trúng vách. */
  update(dt: number, p: Player, ch: Character, cam: THREE.Vector3) {
    let kick = 0; for (const q of this.queue) q.t -= dt; for (const q of this.queue.filter(q => q.t <= 0)) q.f(); this.queue = this.queue.filter(q => q.t > 0);
    for (const g of this.gusts) {
      if (!g.on) continue;
      g.t += dt; const u = g.t / g.life; if (g.broke) { this.crumble(g, dt); continue; } if (u >= 1) { g.on = false; g.m.visible = false; continue; }
      const e = 1 - (1 - u) ** 2.4, s = mix(g.from, g.to, e), M = g.m.material as THREE.ShaderMaterial, sp = g.v * (1 - u * 0.75) * dt;
      const foe = g.kind === 'hand' || u > 0.8 ? null : this.touch(g.id, g.pos, g.kind === 'ring' ? s : s * 0.75 + 0.3, g.palm, g.dir);
      if (foe) { for (const h of this.gusts) if (h.on && h.kind === 'hand' && !h.broke && h.id === g.id && h.pos.distanceTo(foe) < 3 + h.m.scale.y) this.smash(h); this.fx.ring(foe, (g.big ? 4 : 1.9) * this.size, g.kind === 'ring' ? undefined : g.dir, this.au); this.fx.puff(foe, g.big ? 20 : 8, { v: 3, size: 0.6, a: 0.28, c: [0.9, 0.97, 1], life: 0.6 }); kick = Math.max(kick, g.big ? 0.8 : 0.35); if (g.kind === 'shell' && !g.big) { g.on = false; g.m.visible = false; continue; } }
      if (g.v) {
        if (this.mark && u < 0.7) { const w = this.ray.subVectors(this.mark, g.pos), l = w.length(); if (l > 1.5) { w.divideScalar(l); const a = g.dir.angleTo(w); if (a > 1e-3 && a < 0.7) { g.dir.lerp(w, Math.min(1, (2.4 * dt) / a)).normalize(); if (g.kind === 'shell') g.m.lookAt(g.pos.clone().add(g.dir)); else this.turn(g); } } }
        const hit = this.world.raycast(g.pos, g.dir, sp + 0.25);
        if (hit) { // chạm vách: khí vỡ ra thành vòng, bụi bắn ngược
          const n = hit.normal.clone(); if (n.dot(g.dir) > 0) n.negate(); const q = hit.point.clone().addScaledVector(n, 0.12);
          if (g.kind === 'hand') { this.stamp(hit.point, n, s * 1.05, g.side); this.fx.burst.flash(q, s * 1.5, this.tone, 0.24); this.smash(g); kick = Math.max(kick, g.big ? 0.7 : 0.3); continue; } g.on = false; g.m.visible = false;
          this.fx.ring(q, (g.big ? 4.5 : 1.8) * this.size, n, this.au); this.fx.puff(q, g.big ? 34 : 12, { v: g.big ? 4 : 2.2, up: 1.5, size: g.big ? 1.2 : 0.7, a: 0.3, life: 1.2, dir: n.clone().multiplyScalar(g.big ? 6 : 3) }); kick = Math.max(kick, g.big ? 0.7 : 0.25); continue;
        }
        g.pos.addScaledVector(g.dir, sp); g.drip -= sp;
        if (g.kind === 'shell' && g.drip < 0) { // lướt sát đất hay mặt nước thì cuốn bụi, nước theo
          g.drip = 1.1; const down = this.world.raycast(g.pos, this.ray.set(0, -1, 0), 2.2 + s * 0.4), sea = seaAt(g.pos.x, g.pos.z, g.pos.y), wet = g.pos.y < sea + 2.2;
          if (down) this.fx.puff(down.point, g.big ? 5 : 2, { v: 1.6, up: 1, size: 0.6, a: 0.2, dir: g.dir.clone().multiplyScalar(4) });
          else if (wet) this.fx.puff(this.ray.copy(g.pos).setY(sea + 0.1), g.big ? 8 : 4, { v: 1.6, up: 5, size: 0.24, a: 0.7, c: [0.9, 0.97, 1], g: 14, life: 0.7, dir: g.dir.clone().multiplyScalar(5) });
        }
      }
      g.m.position.copy(g.pos); if (g.kind === 'ring') { g.m.scale.set(s, 0.75 + s * 0.09, s); g.m.rotation.y += dt * 2; } else g.m.scale.setScalar(s);
      if (g.kind === 'hand') { // ngón đang khép thì bật mở ra lúc tống chưởng, hết đà thì cả bàn tay rã thành khí
        const U = g.u!; g.m.scale.z = s * g.side; g.m.position.y += s * 0.06; U.uT.value += dt; U.uCurl.value = 0.55 * (1 - sstep(0, 0.16, u)) - 0.10 * sstep(0.08, 0.3, u) + 0.05; U.uGone.value = 0.9 * (1 - sstep(0, 0.14, u)) + sstep(0.62, 1, u); U.uA.value = g.a; this.sparks(g, dt, 1); continue;
      }
      M.uniforms.uT.value += dt; M.uniforms.uA.value = g.a * sstep(0, 0.08, u) * (1 - sstep(0.35, 1, u)) * (g.kind === 'ring' ? clamp((cam.distanceTo(g.pos) - s + 0.4) / 1.6, 0, 1) : clamp((cam.distanceTo(g.pos) - 0.8) / 2, 0, 1));
    }
    for (const k of this.marks) if (k.m.visible) { k.t += dt; const x = k.t / k.life; if (x >= 1) k.m.visible = false; else (k.m.material as THREE.ShaderMaterial).uniforms.uK.value = x; }
    // tụ khí
    const k = p.palm, c = k === 5 ? sstep(0.05, 0.55, p.palmT) * (1 - sstep(PALMS[5].hit - 0.02, PALMS[5].hit + 0.06, p.palmT)) : 0; this.orb.visible = c > 0.01;
    if (this.orb.visible) {
      this.orb.position.copy(ch.palmAt).addScaledVector(p.palmDir, 0.05); { const R = rankOf(p.gift.rank); uTint.value = R.tint; uHue.value.setRGB(...R.qi); } this.orb.scale.setScalar(0.03 + (0.085 + (p.gift.palm - 1) * 0.05) * c + 0.006 * Math.sin(p.palmT * 40)); const M = this.orb.material as THREE.ShaderMaterial; M.uniforms.uT.value += dt; M.uniforms.uA.value = c;
      if (p.palmT < 0.6) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, r = 0.9 + Math.random() * 0.6, q = this.orb.position.clone().add(new V(Math.cos(a) * r, (Math.random() - 0.4) * 1.1, Math.sin(a) * r)); this.fx.mote(q, this.orb.position.clone().sub(q).multiplyScalar(3.4).add(p.vel), 0.09, 0.34); }
    }
    return kick;
  }
}
