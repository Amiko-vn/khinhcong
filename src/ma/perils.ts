import * as THREE from 'three';
import { uTime } from '../core/shading';
import { clamp, mix, sstep } from '../core/noise';
import type { Hue } from '../core/burst';
import type { Arena } from '../beast/foe';
import { shape } from '../beast/art';
import { image } from '../beast/art';

const V = THREE.Vector3, UP = new V(0, 1, 0), DOWN = new V(0, -1, 0), Z = new V(0, 0, 1);

/** Khối sáng cuộn khí: cột trụ, vòng sóng, luồng sáng. Một hình trụ rỗng, co giãn thành ba thứ. */
class Flux {
  m: THREE.Mesh; on = false; u: Record<string, { value: any }>;
  constructor(g: THREE.BufferGeometry) {
    this.u = { uTime, uC: { value: new THREE.Color() }, uA: { value: 0 }, uKind: { value: 0 }, uSeed: { value: Math.random() * 50 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u,
      vertexShader: 'varying vec2 vU; varying float vF, vD; void main(){ vU = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(m.xyz))); vD = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vU; varying float vF, vD; uniform float uTime, uA, uKind, uSeed; uniform vec3 uC;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = mod(i.x, w), b = mod(i.x + 1.0, w); return mix(mix(h(vec2(a, i.y)), h(vec2(b, i.y)), f.x), mix(h(vec2(a, i.y + 1.0)), h(vec2(b, i.y + 1.0)), f.x), f.y); }
        void main(){ float y = vU.y, t = uTime * (uKind > 1.5 ? 5.0 : 2.4) + uSeed, x = vU.x; float a = n(vec2(x * 14.0, y * 3.0 - t), 14.0) * 0.55 + n(vec2(x * 30.0 + 3.0, y * 7.0 - t * 1.9), 30.0) * 0.45, body, edge = smoothstep(0.02, 0.35, vF);
          if (uKind < 0.5) body = smoothstep(0.25 + y * 0.55, 0.75 + y * 0.35, a + (1.0 - y) * 0.35) * smoothstep(1.0, 0.55, y);
          else if (uKind < 1.5) body = smoothstep(y * 0.9, y * 0.9 + 0.35, a) * (1.0 - y) * 1.2;
          else body = 0.45 + 0.8 * a;
          float near = smoothstep(0.6, 2.4, vD), k = body * uA * near * (uKind < 0.5 ? mix(0.20, 1.0, smoothstep(5.0, 18.0, vD)) : 1.0); // cột nổ ngay trước ống kính thì dịu lại, khỏi trắng xoá màn hình
          vec3 c = uC * (0.55 + 1.3 * a) + (uC * 0.35 + 0.65) * pow(max(0.0, body * a), 2.0) * (uKind > 1.5 ? 1.6 : 0.9); k *= uKind > 0.5 && uKind < 1.5 ? 1.0 : edge; gl_FragColor = vec4(c * k, k * 0.45); }` })); this.m.visible = this.m.frustumCulled = false; this.m.renderOrder = 7;
  }
  show(kind: number, c: Hue, a: number) { this.u.uKind.value = kind; this.u.uC.value.setRGB(...c); this.u.uA.value = a; this.m.visible = a > 0.004; }
}
/** Lưỡi kiếm khí hình trăng khuyết bay ngang. */
function crescent() {
  const n = 28, P: number[] = [], U: number[] = [], I: number[] = []; for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * 2.3, w = Math.cos((i / n - 0.5) * Math.PI) ** 0.8, x = Math.sin(a) / Math.sin(1.15); for (const [k, s] of [[0, 0], [1, 1]] as const) { P.push(x, 0, (Math.cos(a) - 1) * 0.75 + (k ? 0.10 : -0.42 * w)); U.push(i / n, s); } if (i < n) { const o = i * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
interface Wave { m: THREE.Mesh; u: Record<string, { value: any }>; on: boolean; v: THREE.Vector3; r: THREE.Vector3; w: number; t: number; dmg: number; c: Hue; hit: boolean }
interface Zone { kind: 'cot' | 'bang' | 'no'; p: THREE.Vector3; r: number; t: number; late: number; dmg: number; c: Hue; f: Flux | null; ice: number; live: number; hit: boolean; hold: (() => THREE.Vector3) | null }
interface Ring { p: THREE.Vector3; r: number; v: number; max: number; dmg: number; c: Hue; f: Flux | null; hit: boolean }
interface Ray { a: () => THREE.Vector3; d: THREE.Vector3; f: Flux | null; core: Flux | null; t: number; late: number; live: number; dmg: number; c: Hue; next: number; turn: number; len: number }

/** Mọi thứ nguy hiểm phe ác ném ra ngoài đạn thường: kiếm khí, cột nổ dưới chân, băng trụ, vòng sóng, luồng sáng, lực hút. Thứ nào cũng báo trước bằng trận đồ hay vệt sáng mảnh. */
export class Perils {
  group = new THREE.Group(); private flux: Flux[] = []; private waves: Wave[] = []; private zones: Zone[] = []; private rings: Ring[] = []; private rays: Ray[] = []; private ice: THREE.InstancedMesh | null = null; private pull: { p: () => THREE.Vector3; t: number; k: number; r: number } | null = null; /** Rung máy. */ kick = 0; private asked = false;
  constructor(private a: Arena) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 48, 6, true).translate(0, 0.5, 0); for (let i = 0; i < 22; i++) { const f = new Flux(g); this.flux.push(f); this.group.add(f.m); } const c = crescent();
    for (let i = 0; i < 14; i++) { const u = { uTime, uC: { value: new THREE.Color() }, uA: { value: 0 } }, m = new THREE.Mesh(c, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vU; uniform float uTime, uA; uniform vec3 uC; void main(){ float e = smoothstep(0.0, 0.16, vU.x) * smoothstep(1.0, 0.84, vU.x), y = vU.y, s = 0.75 + 0.25 * sin(vU.x * 40.0 + y * 9.0 - uTime * 30.0), k = pow(max(y, 0.0), 1.8) * e * smoothstep(1.0, 0.97, y) * uA; vec3 c = uC * (0.5 + s) + (uC * 0.3 + 0.7) * smoothstep(0.80, 0.95, y) * 1.5; gl_FragColor = vec4(c * k, k * 0.55); }' })); m.visible = m.frustumCulled = false; m.renderOrder = 8; this.group.add(m); this.waves.push({ m, u, on: false, v: new V(), r: new V(), w: 1, t: 0, dmg: 0, c: [1, 1, 1], hit: false }); }
  }
  /** Băng trụ dùng khối đã vẽ của Huyền Băng Hải Vực. */
  async icy() { if (this.asked) return; this.asked = true; try { const [g, m, n] = await Promise.all([shape('mien/bangtinh.bin'), image('mien/bangtinh.jpg', true), image('mien/bangtinh-n.jpg', false)]); this.ice = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: m, normalMap: n, roughness: 0.2, emissive: 0x0b3a5c, emissiveIntensity: 0.6 }), 24); this.ice.frustumCulled = false; this.ice.count = 24; this.ice.castShadow = true; const M = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 24; i++) this.ice.setMatrixAt(i, M); this.ice.visible = false; this.group.add(this.ice); } catch (e) { console.warn(e); } }
  private flow() { const f = this.flux.find(q => !q.on) ?? null; if (f) { f.on = true; f.u.uSeed.value = Math.random() * 50; } return f; }
  private free(f: Flux | null) { if (f) { f.on = false; f.m.visible = false; } }
  private ground(p: THREE.Vector3) { const h = this.a.world.raycast(new V(p.x, p.y + 1.5, p.z), DOWN, 60); return Math.max(0.1, h ? h.point.y : 0); }

  /** Kiếm khí: từ `p` bay theo `d`, rộng `w` mét, nghiêng `roll` radian. */
  wave(p: THREE.Vector3, d: THREE.Vector3, w: number, speed: number, dmg: number, c: Hue, roll = 0) {
    const s = this.waves.find(q => !q.on); if (!s) return; s.on = true; s.hit = false; s.t = 0; s.w = w; s.dmg = dmg; s.c = c; s.v.copy(d).normalize().multiplyScalar(speed); s.m.position.copy(p); s.m.quaternion.setFromUnitVectors(Z, d.clone().normalize()); const y = new THREE.Quaternion().setFromAxisAngle(Z, roll); { const f = d.clone().normalize(), x = new V().crossVectors(UP, f); if (x.lengthSq() < 1e-3) x.set(1, 0, 0); x.normalize(); s.m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V().crossVectors(f, x), f)).multiply(y); } s.r.set(1, 0, 0).applyQuaternion(s.m.quaternion); s.m.scale.set(w / 2, 1, w / 2); s.u.uC.value.setRGB(...c); s.u.uA.value = 0; s.m.visible = true;
  }
  /** Chỗ sắp nổ: trận đồ hiện trước `late` giây. 'cot': cột khí cao; 'bang': băng trụ đâm lên; 'no': cầu nổ quanh `p`. */
  zone(kind: Zone['kind'], p: THREE.Vector3, r: number, late: number, dmg: number, c: Hue, hold: (() => THREE.Vector3) | null = null) {
    const z: Zone = { kind, p: p.clone(), r, t: 0, late, dmg, c, f: null, ice: -1, live: kind === 'bang' ? 1.5 : kind === 'cot' ? 0.75 : 0.3, hit: false, hold }; if (kind !== 'no') z.p.y = this.ground(p) + 0.15; this.zones.push(z); const low = new V(), at = () => { const g = this.ground(z.p); return low.copy(z.p).setY(z.p.y - g < 7 ? g + 0.15 : z.p.y); }; this.a.fx.burst.rune(at().clone(), UP, r, c, late + 0.25, 1.1, hold ? () => (z.t < late ? at() : null) : null); if (kind === 'bang') void this.icy();
  }
  /** Vòng sóng lan sát đất; nhảy hay bay lên là tránh được. */
  ring(p: THREE.Vector3, max: number, v: number, dmg: number, c: Hue) { this.rings.push({ p: p.clone(), r: 0.6, v, max, dmg, c, f: this.flow(), hit: false }); }
  /** Luồng sáng từ `a` theo hướng `d`: mảnh trong `late` giây để báo trước rồi mới bùng lên, bám theo người chậm chậm. */
  ray(a: () => THREE.Vector3, d: THREE.Vector3, late: number, live: number, dmg: number, c: Hue, turn = 0.6) { this.rays.push({ a, d: d.clone().normalize(), f: this.flow(), core: this.flow(), t: 0, late, live, dmg, c, next: 0, turn, len: 70 }); }
  /** Hút người chơi về phía `p`. */
  drag(p: () => THREE.Vector3, t: number, k: number, r: number) { this.pull = { p, t, k, r }; }
  clear() { for (const z of this.zones) this.free(z.f); for (const r of this.rings) this.free(r.f); for (const r of this.rays) { this.free(r.f); this.free(r.core); } for (const w of this.waves) { w.on = false; w.m.visible = false; } this.zones = []; this.rings = []; this.rays = []; this.pull = null; if (this.ice) { const M = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 24; i++) this.ice.setMatrixAt(i, M); this.ice.instanceMatrix.needsUpdate = true; this.ice.visible = false; } }

  step(dt: number) {
    const { fx, sound, player: P, chest } = this.a, B = fx.burst, d = new V(), foot = P.pos.y;
    for (const w of this.waves) if (w.on) {
      w.t += dt; const go = w.v.length() * dt, h = this.a.world.raycast(w.m.position, d.copy(w.v).normalize(), go + 0.4); w.m.position.addScaledVector(w.v, dt); w.u.uA.value = Math.min(1, w.t * 9) * clamp((1.7 - w.t) / 0.35, 0, 1);
      if (Math.random() < dt * 40) fx.mote(w.m.position.clone().addScaledVector(w.r, (Math.random() - 0.5) * w.w * 0.8), w.v.clone().multiplyScalar(0.15), 0.16, 0.4, w.c);
      d.subVectors(chest, w.m.position); const side = d.dot(w.r), f = d.dot(w.v) / (w.v.length() || 1), up = Math.sqrt(Math.max(0, d.lengthSq() - side * side - f * f)); if (!w.hit && Math.abs(side) < w.w * 0.5 && Math.abs(f) < 1 + go && up < 1.15) { w.hit = true; if (this.a.hit(w.dmg, w.m.position.clone(), 9)) { B.slash(chest.clone(), 5, w.c, 0.3); w.t = Math.max(w.t, 1.4); } }
      if (h) { B.flash(h.point, 3, w.c, 0.2); fx.puff(h.point, 8, { v: 4, up: 3, size: 0.6, a: 0.25 }); w.t = Math.max(w.t, 1.5); } if (w.t > 1.7) { w.on = false; w.m.visible = false; }
    }
    for (const z of this.zones) {
      const was = z.t; z.t += dt; if (was < z.late) { if (z.hold) { const q = z.hold(); z.p.x = q.x; z.p.z = q.z; z.p.y = z.kind === 'no' ? q.y : this.ground(q) + 0.15; } if (Math.random() < dt * 26) { const a = Math.random() * 6.283; fx.mote(new V(z.p.x + Math.cos(a) * z.r * 0.9, z.p.y, z.p.z + Math.sin(a) * z.r * 0.9), new V(0, 2 + Math.random() * 3, 0), 0.14, 0.7, z.c); } }
      if (was < z.late && z.t >= z.late) {
        this.kick = Math.max(this.kick, 0.35 * clamp(1.3 - z.p.distanceTo(chest) / 40, 0, 1)); sound.thud(clamp(1 - z.p.distanceTo(chest) / 60, 0.1, 0.8)); B.flash(z.p.clone().setY(z.p.y + 1), z.r * 3, z.c, 0.25); fx.ring(z.p, z.r * 1.7, undefined, z.c); fx.puff(z.p, 16, { v: z.r * 2.4, up: 5, size: 0.9, a: 0.28, life: 1.1 }); for (let i = 0; i < 18; i++) { const a = Math.random() * 6.283; fx.mote(z.p, new V(Math.cos(a) * z.r * 2, 6 + Math.random() * 14, Math.sin(a) * z.r * 2), 0.22, 0.9, z.c); }
        if (z.kind === 'cot') z.f = this.flow(); if (z.kind === 'bang') { z.ice = this.zones.filter(q => q !== z && q.ice >= 0).reduce((s, q) => { while (this.zones.some(o => o !== z && o.ice === s)) s++; return s; }, 0); if (z.ice > 23) z.ice = -1; }
      }
      if (z.t >= z.late) {
        const k = (z.t - z.late) / z.live, flat = Math.hypot(chest.x - z.p.x, chest.z - z.p.z), high = z.kind === 'cot' ? 30 : z.kind === 'bang' ? z.r * 2.1 : z.r; if (!z.hit && k < (z.kind === 'bang' ? 0.2 : 0.6)) { const inn = z.kind === 'no' ? chest.distanceTo(z.p) < z.r : flat < z.r * 0.92 && foot > z.p.y - 2 && foot < z.p.y + high; if (inn) { z.hit = true; this.a.hit(z.dmg, z.p.clone().setY(foot), 8); } }
        if (z.f) { z.f.show(0, z.c, sstep(0, 0.12, k) * (1 - sstep(0.55, 1, k)) * 1.25); z.f.m.position.copy(z.p); const s = z.r * (0.65 + 0.35 * sstep(0, 0.3, k)); z.f.m.scale.set(s, high * sstep(-0.1, 0.35, k), s); }
        if (z.ice >= 0 && this.ice) { const s = z.r * 1.25 * sstep(0, 0.07, k) * (1 - 0.0 * k), y = z.p.y - 0.3 - sstep(0.72, 1, k) * z.r * 3; this.ice.visible = true; this.ice.setMatrixAt(z.ice, new THREE.Matrix4().compose(new V(z.p.x, y, z.p.z), new THREE.Quaternion().setFromAxisAngle(UP, z.p.x * 7 + z.p.z), k >= 1 ? new V(0, 0, 0) : new V(s, s * 1.35, s))); this.ice.instanceMatrix.needsUpdate = true; }
        if (k >= 1) this.free(z.f);
      }
    }
    this.zones = this.zones.filter(z => z.t < z.late + z.live);
    for (const r of this.rings) {
      const was = r.r; r.r += r.v * dt; const k = r.r / r.max, flat = Math.hypot(chest.x - r.p.x, chest.z - r.p.z); if (!r.hit && flat > was - 1 && flat < r.r + 0.6 && foot < r.p.y + 1.7 && foot > r.p.y - 3) { r.hit = true; this.a.hit(r.dmg, r.p, 10); }
      if (r.f) { r.f.show(1, r.c, (1 - sstep(0.6, 1, k)) * 1.3); r.f.m.position.copy(r.p); r.f.m.scale.set(r.r, 2.6 * (1 - k * 0.4), r.r); } if (Math.random() < dt * 30) { const a = Math.random() * 6.283; fx.puff(new V(r.p.x + Math.cos(a) * r.r, r.p.y, r.p.z + Math.sin(a) * r.r), 2, { v: 2, up: 3, size: 0.7, a: 0.2 }); } if (k >= 1) this.free(r.f);
    }
    this.rings = this.rings.filter(r => r.r < r.max);
    for (const r of this.rays) {
      r.t += dt; const a = r.a(), hot = r.t > r.late, k = clamp((r.t - r.late) / r.live, 0, 1), to = d.subVectors(chest, a).normalize(), an = r.d.angleTo(to); if (an > 1e-3) r.d.lerp(to.clone(), Math.min(1, ((hot ? r.turn : r.turn * 3) * dt) / an)).normalize(); const h = this.a.world.raycast(a, r.d, 80), L = h ? h.distance : 80; r.len = mix(r.len, L, Math.min(1, dt * 20));
      const w = hot ? 0.62 * sstep(0, 0.08, k) * (1 - sstep(0.85, 1, k)) : 0.035; for (const [f, s] of [[r.f, 1], [r.core, 0.42]] as const) if (f) { f.show(2, r.c, hot ? (s < 1 ? 1.7 : 1) : 0.8); f.m.position.copy(a); f.m.quaternion.setFromUnitVectors(UP, r.d); f.m.scale.set(w * s, r.len, w * s); }
      if (hot) { const l = clamp(to.subVectors(chest, a).dot(r.d), 0, r.len), off = a.clone().addScaledVector(r.d, l).distanceTo(chest); if (off < 0.95 && (r.next -= dt) <= 0) { r.next = 0.35; this.a.hit(r.dmg, a, 3); } if (h && Math.random() < dt * 40) { B.flash(h.point, 2.5, r.c, 0.15); fx.puff(h.point, 3, { v: 4, up: 3, size: 0.6, a: 0.25 }); } this.kick = Math.max(this.kick, 0.06); }
      if (k >= 1) for (const f of [r.f, r.core]) if (f) { f.m.quaternion.identity(); this.free(f); }
    }
    this.rays = this.rays.filter(r => r.t < r.late + r.live);
    if (this.pull) { const q = this.pull, p = q.p(); d.subVectors(p, P.pos); const l = d.length(); if (l < q.r && l > 1.5 && P.dash <= 0) P.vel.addScaledVector(d.divideScalar(l), q.k * dt * (P.mode === 'ground' ? 1.6 : 1)); for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, r = 5 + Math.random() * q.r * 0.6, s = p.clone().add(new V(Math.cos(a) * r, Math.random() * 5, Math.sin(a) * r)); fx.mote(s, p.clone().sub(s).multiplyScalar(1.3), 0.16, 0.7, [1.9, 0.25, 0.2]); } if ((q.t -= dt) <= 0) this.pull = null; }
  }
}
