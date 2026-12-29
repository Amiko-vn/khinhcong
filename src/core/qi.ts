import * as THREE from 'three';
import { handGeometry } from '../player/hand';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Character } from '../player/character';
import { PALMS, type PalmKind } from '../player/palm';
import type { Effects } from './fx';
import { clamp, mix, sstep } from './noise';

/** Chưởng phong: vỏ khí cong, dấu bàn tay khổng lồ, vòng gió quét ngang và quả cầu khí tụ giữa hai tay. */
const V = THREE.Vector3;
/** Chưởng ánh vàng tới đâu: 0 là khí trong, 1 là khí của Kim Đan. */
const uGold = { value: 0 };
const mat = (mode: number) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uMode: { value: mode }, uGold },
  vertexShader: 'varying vec3 vN, vP, vL; void main(){ vL = position; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.0); vP = m.xyz; gl_Position = projectionMatrix * m; }',
  fragmentShader: `uniform float uT, uA, uMode, uGold; varying vec3 vN, vP, vL;
    float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float loop(vec2 p, float per){ float k = fract(p.x / per); return mix(n(vec2(k * per, p.y)), n(vec2(k * per - per, p.y)), smoothstep(0.8, 1.0, k)); }
    void main(){
      float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vP))), 1.6), a; vec3 c = mix(vec3(0.42, 0.78, 0.95), vec3(1.15, 1.25, 1.3), fr);
      float ang = atan(vL.y, vL.x) / 6.2832 + 0.5;
      if (uMode < 0.5) { // vỏ khí: sợi gió xoáy, mép ngoài tan dần
        float r = length(vL.xy), s = loop(vec2((ang + r * 0.35 - uT * 0.9) * 26.0, r * 2.2 - uT * 5.0), 26.0), s2 = loop(vec2((ang + r * 0.5 - uT * 0.6) * 9.0, r * 3.0 - uT * 3.0 + 7.0), 9.0);
        a = (smoothstep(0.52, 0.95, s) * 0.75 + smoothstep(0.35, 0.9, s2) * 0.45 + 0.05) * smoothstep(0.10, 0.45, r) * (1.0 - smoothstep(0.68, 1.0, r)); c = mix(c, vec3(1.2), s * 0.5);
      } else if (uMode < 1.5) { a = fr * 1.1 + 0.26 + 0.25 * smoothstep(0.4, 0.8, n(vL.xy * 60.0 + vec2(0.0, uT * 9.0))); a *= smoothstep(-0.04, 0.05, -vL.y + 0.02); } // dấu tay
      else if (uMode < 2.5) { // vòng quét
        float g = atan(vL.z, vL.x) / 6.2832 + 0.5, y = vL.y; float yy = y + 0.10 * sin(g * 18.85 + uT * 7.0); float s = loop(vec2((g + yy * 0.10 - uT * 0.8) * 9.0, yy * 11.0), 9.0), s2 = loop(vec2((g + yy * 0.06 - uT * 0.5) * 4.0, yy * 5.0 + 3.0), 4.0);
        a = (smoothstep(0.5, 0.9, s) + smoothstep(0.4, 0.85, s2) * 0.5) * (1.0 - smoothstep(0.05, 0.48, abs(yy))) * 0.95; c = mix(c, vec3(1.25), smoothstep(0.55, 0.9, s) * 0.8);
      } else { float s = n(vL.xy * 6.0 + uT * 4.0) * 0.5 + n(vL.yz * 9.0 - uT * 5.0) * 0.5; a = fr * 0.9 + smoothstep(0.45, 0.75, s) * 0.5 + 0.08; c *= 1.25; }
      c = mix(c, vec3(1.75, 1.12, 0.36) * dot(c, vec3(0.30, 0.42, 0.28)) * 1.25, uGold); gl_FragColor = vec4(c, clamp(a * uA, 0.0, 1.0)); if (gl_FragColor.a < 0.004) discard;
    }`,
});

interface Gust { m: THREE.Mesh; on: boolean; t: number; life: number; pos: THREE.Vector3; dir: THREE.Vector3; v: number; from: number; to: number; a: number; drip: number; big: boolean; kind: 'shell' | 'hand' | 'ring'; /** Luồng này thuộc lần ra chưởng thứ mấy, thế nào. */ id: number; palm: PalmKind }

export class QiArt {
  private gusts: Gust[] = []; private orb: THREE.Mesh; private ray = new V(); private queue: { t: number; f: () => void }[] = []; /** Chưởng to và xa gấp mấy (`player.gift.palm`). */ private size = 1; private id = 0; private palm: PalmKind = 1;
  /** Yêu thú đang bị nhắm: luồng chưởng bẻ nhẹ theo. */ mark: THREE.Vector3 | null = null; /** Hỏi xem luồng chưởng có chạm yêu thú không; trả về chỗ trúng. */ touch: (id: number, p: THREE.Vector3, r: number, kind: PalmKind, dir: THREE.Vector3) => THREE.Vector3 | null = () => null;
  constructor(scene: THREE.Scene, private world: World, private fx: Effects) {
    const shell = new THREE.SphereGeometry(1, 64, 20, 0, Math.PI * 2, 0, 1.45).rotateX(Math.PI / 2).scale(1, 1, 0.55);
    // bàn tay mở, dựng đứng: ngón lên, lòng hướng +Z
    const hand = mergeGeometries(handGeometry(1, [0.10, 0.06, 0.08, 0.14]).map(g => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal') o.deleteAttribute(k); return o; }))!;
    const ring = new THREE.CylinderGeometry(1, 0.94, 1, 96, 6, true);
    const add = (g: THREE.BufferGeometry, mode: number, kind: Gust['kind'], n: number) => { for (let i = 0; i < n; i++) { const m = new THREE.Mesh(g, mat(mode)); m.visible = false; m.frustumCulled = false; m.renderOrder = 7; scene.add(m); this.gusts.push({ m, on: false, t: 0, life: 1, pos: new V(), dir: new V(0, 0, 1), v: 0, from: 1, to: 1, a: 1, drip: 0, big: false, kind, id: 0, palm: 1 }); } };
    add(shell, 0, 'shell', 7); add(hand, 1, 'hand', 2); add(ring, 2, 'ring', 3);
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat(3)); this.orb.visible = false; this.orb.renderOrder = 7; scene.add(this.orb);
  }
  private fire(kind: Gust['kind'], pos: THREE.Vector3, dir: THREE.Vector3, o: { v: number; life: number; from: number; to: number; a: number; big?: boolean; roll?: number }) {
    const s = this.size, far = Math.sqrt(this.size); const pool = this.gusts.filter(g => g.kind === kind), g = pool.find(q => !q.on) ?? pool.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b));
    g.on = true; g.t = 0; g.id = this.id; g.palm = this.palm; g.life = o.life * far; g.pos.copy(pos); g.dir.copy(dir); g.v = o.v * far; g.from = o.from * far; g.to = o.to * s; g.a = o.a; g.big = !!o.big; g.drip = 0; g.m.visible = true;
    if (kind === 'ring') g.m.rotation.set(0, Math.random() * 6, 0);
    else if (kind === 'hand') { const y = new V(0, -1, 0).addScaledVector(dir, dir.y).normalize(), x = dir.clone().negate(); g.m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new V().crossVectors(x, y))); }
    else { g.m.up.set(0, 1, 0); g.m.lookAt(pos.clone().add(dir)); g.m.rotateZ(o.roll ?? 0); }
  }

  onEvent(e: string, p: Player, ch: Character) {
    if (!e.startsWith('hit') || +e[3] > 5) return; this.size = p.gift.palm; const au = this.size > 1; uGold.value = au ? 1 : 0;
    this.id++; this.palm = +e[3] as PalmKind; const k = this.palm, d = p.palmDir.clone(), o = ch.palmAt.clone().addScaledVector(d, 0.35), w: [number, number, number] = au ? [1.5, 1.08, 0.5] : [0.9, 0.97, 1.0], foot = p.pos.clone().setY(p.pos.y + 0.08), low = p.mode === 'ground';
    if (au) for (let i = 0; i < (k === 5 ? 40 : 12); i++) { const r = k === 4 ? new V(Math.random() - 0.5, 0.1, Math.random() - 0.5).normalize() : d; this.fx.mote(o, r.clone().multiplyScalar(6 + Math.random() * (k === 5 ? 30 : 16)).add(new V(Math.random() - 0.5, Math.random() - 0.4, Math.random() - 0.5).multiplyScalar(5)), 0.15, 0.7, [1.9, 1.3, 0.5]); }
    if (k <= 2) { this.fire('shell', o, d, { v: 24, life: 0.55, from: 0.22, to: 1.9, a: 0.95, roll: k * 2 }); this.fx.ring(o, 0.7 * this.size, d, au); this.fx.puff(o, 7, { v: 0.7, size: 0.3, a: 0.26, c: w, life: 0.5, dir: d.clone().multiplyScalar(9) }); if (low) this.fx.puff(foot, 4, { v: 1.4, size: 0.45, a: 0.18 }); }
    if (k === 3) {
      this.fire('shell', o, d, { v: 27, life: 0.8, from: 0.3, to: 3.0, a: 1 }); this.later(0.07, () => this.fire('shell', o, d, { v: 23, life: 0.75, from: 0.2, to: 1.7, a: 0.7, roll: 2 }));
      this.fx.ring(o, 1.3 * this.size, d, au); this.fx.ring(o, 0.7 * this.size, d, au); this.fx.puff(o, 16, { v: 1.4, size: 0.45, a: 0.3, c: w, life: 0.7, dir: d.clone().multiplyScalar(13) }); if (low) { this.fx.puff(foot, 14, { v: 3.2, size: 0.7, a: 0.24 }); this.fx.ring(foot, 2 * this.size, undefined, au); }
    }
    if (k === 4) {
      const c = p.pos.clone().setY(p.pos.y + 0.95), up = new V(0, 1, 0); this.fire('ring', c, up, { v: 0, life: 0.75, from: 0.5, to: 6.5, a: 0.95 }); this.later(0.10, () => this.fire('ring', c, up, { v: 0, life: 0.7, from: 0.4, to: 4.6, a: 0.7 }));
      this.fx.ring(foot, 5.2 * this.size, undefined, au); this.fx.puff(foot, 34, { v: 7, up: 1.6, size: 0.8, a: low ? 0.28 : 0.14, life: 0.9 }); this.fx.puff(foot, 14, { v: 6, up: 5, size: 0.15, a: 0.9, c: [0.22, 0.34, 0.09], g: 4, life: 1.5 });
    }
    if (k === 5) {
      this.fire('hand', o.clone().addScaledVector(d, 0.6).add(new V(0, 0.55, 0)), d, { v: 22, life: 1.5, from: 5, to: 42, a: 1, big: true }); this.fire('shell', o, d, { v: 31, life: 1.1, from: 0.5, to: 5.6, a: 0.7, big: true });
      this.later(0.08, () => this.fire('shell', o, d, { v: 27, life: 1.0, from: 0.3, to: 3.2, a: 0.7, roll: 2 })); this.fx.ring(o, 2.4 * this.size, d, au); this.fx.ring(o, 1.3 * this.size, d, au);
      this.fx.puff(o, 34, { v: 2.4, size: 0.6, a: 0.32, c: w, life: 0.9, dir: d.clone().multiplyScalar(17) }); if (low) { this.fx.puff(foot, 30, { v: 5.5, size: 1, a: 0.3, life: 1.1 }); this.fx.ring(foot, 4.2 * this.size, undefined, au); }
    }
  }
  private later(t: number, f: () => void) { this.queue.push({ t, f }); }

  /** Trả về độ rung khi chưởng trúng vách. */
  update(dt: number, p: Player, ch: Character, cam: THREE.Vector3) {
    let kick = 0; for (const q of this.queue) q.t -= dt; for (const q of this.queue.filter(q => q.t <= 0)) q.f(); this.queue = this.queue.filter(q => q.t > 0);
    for (const g of this.gusts) {
      if (!g.on) continue;
      g.t += dt; const u = g.t / g.life; if (u >= 1) { g.on = false; g.m.visible = false; continue; }
      const e = 1 - (1 - u) ** 2.4, s = mix(g.from, g.to, e), M = g.m.material as THREE.ShaderMaterial, sp = g.v * (1 - u * 0.75) * dt;
      const foe = g.kind === 'hand' || u > 0.8 ? null : this.touch(g.id, g.pos, g.kind === 'ring' ? s : s * 0.75 + 0.3, g.palm, g.dir);
      if (foe) { this.fx.ring(foe, (g.big ? 4 : 1.9) * this.size, g.kind === 'ring' ? undefined : g.dir, this.size > 1); this.fx.puff(foe, g.big ? 20 : 8, { v: 3, size: 0.6, a: 0.28, c: [0.9, 0.97, 1], life: 0.6 }); kick = Math.max(kick, g.big ? 0.8 : 0.35); if (g.kind === 'shell' && !g.big) { g.on = false; g.m.visible = false; continue; } }
      if (g.v) {
        if (this.mark && u < 0.7) { const w = this.ray.subVectors(this.mark, g.pos), l = w.length(); if (l > 1.5) { w.divideScalar(l); const a = g.dir.angleTo(w); if (a > 1e-3 && a < 0.7) { g.dir.lerp(w, Math.min(1, (2.4 * dt) / a)).normalize(); if (g.kind === 'shell') g.m.lookAt(g.pos.clone().add(g.dir)); } } }
        const hit = this.world.raycast(g.pos, g.dir, sp + 0.25);
        if (hit) { // chạm vách: khí vỡ ra thành vòng, bụi bắn ngược
          g.on = false; g.m.visible = false; const n = hit.normal.clone(); if (n.dot(g.dir) > 0) n.negate(); const q = hit.point.clone().addScaledVector(n, 0.12);
          this.fx.ring(q, (g.big ? 4.5 : 1.8) * this.size, n, this.size > 1); this.fx.puff(q, g.big ? 34 : 12, { v: g.big ? 4 : 2.2, up: 1.5, size: g.big ? 1.2 : 0.7, a: 0.3, life: 1.2, dir: n.clone().multiplyScalar(g.big ? 6 : 3) }); kick = Math.max(kick, g.big ? 0.7 : 0.25); continue;
        }
        g.pos.addScaledVector(g.dir, sp); g.drip -= sp;
        if (g.kind === 'shell' && g.drip < 0) { // lướt sát đất hay mặt nước thì cuốn bụi, nước theo
          g.drip = 1.1; const down = this.world.raycast(g.pos, this.ray.set(0, -1, 0), 2.2 + s * 0.4), wet = g.pos.y < 2.2;
          if (down) this.fx.puff(down.point, g.big ? 5 : 2, { v: 1.6, up: 1, size: 0.6, a: 0.2, dir: g.dir.clone().multiplyScalar(4) });
          else if (wet) this.fx.puff(this.ray.copy(g.pos).setY(0.1), g.big ? 8 : 4, { v: 1.6, up: 5, size: 0.24, a: 0.7, c: [0.9, 0.97, 1], g: 14, life: 0.7, dir: g.dir.clone().multiplyScalar(5) });
        }
      }
      g.m.position.copy(g.pos); if (g.kind === 'ring') { g.m.scale.set(s, 0.75 + s * 0.09, s); g.m.rotation.y += dt * 2; } else g.m.scale.setScalar(s);
      if (g.kind === 'hand') g.m.position.addScaledVector(new V(0, -1, 0), s * 0.07); // tâm lòng bàn tay nằm giữa luồng khí
      M.uniforms.uT.value += dt; M.uniforms.uA.value = g.a * sstep(0, 0.08, u) * (1 - sstep(0.35, 1, u)) * (g.kind === 'ring' ? clamp((cam.distanceTo(g.pos) - s + 0.4) / 1.6, 0, 1) : clamp((cam.distanceTo(g.pos) - 0.8) / 2, 0, 1));
    }
    // tụ khí
    const k = p.palm, c = k === 5 ? sstep(0.05, 0.55, p.palmT) * (1 - sstep(PALMS[5].hit - 0.02, PALMS[5].hit + 0.06, p.palmT)) : 0; this.orb.visible = c > 0.01;
    if (this.orb.visible) {
      this.orb.position.copy(ch.palmAt).addScaledVector(p.palmDir, 0.05); uGold.value = p.gift.palm > 1 ? 1 : 0; this.orb.scale.setScalar(0.03 + (0.085 + (p.gift.palm - 1) * 0.05) * c + 0.006 * Math.sin(p.palmT * 40)); const M = this.orb.material as THREE.ShaderMaterial; M.uniforms.uT.value += dt; M.uniforms.uA.value = c;
      if (p.palmT < 0.6) for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, r = 0.9 + Math.random() * 0.6, q = this.orb.position.clone().add(new V(Math.cos(a) * r, (Math.random() - 0.4) * 1.1, Math.sin(a) * r)); this.fx.mote(q, this.orb.position.clone().sub(q).multiplyScalar(3.4).add(p.vel), 0.09, 0.34); }
    }
    return kick;
  }
}
