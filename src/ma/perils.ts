import * as THREE from 'three';
import { uTime } from '../core/shading';
import { clamp, mix, sstep } from '../core/noise';
import type { Hue } from '../core/burst';
import type { Arena } from '../beast/foe';
import { shape } from '../beast/art';
import { image } from '../beast/art';
import type { Brush, Sect } from './brush';
import { seaAt } from '../world/wild/regions';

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
          float near = smoothstep(0.6, 2.4, vD), k = body * uA * near * (uKind < 0.5 ? mix(0.20, 1.0, smoothstep(5.0, 18.0, vD)) : uKind > 1.5 ? mix(0.20, 1.0, smoothstep(3.5, 13.0, vD)) : mix(0.10, 1.0, smoothstep(3.0, 11.0, vD))); // cột nổ, sóng quét ngay trước ống kính thì dịu lại, khỏi trắng xoá màn hình
          vec3 c = uC * (0.55 + 1.3 * a) + (uC * 0.35 + 0.65) * pow(max(0.0, body * a), 2.0) * (uKind > 1.5 ? 0.75 : 0.9); k *= uKind > 0.5 && uKind < 1.5 ? 1.0 : edge; gl_FragColor = vec4(c * k, k * 0.45); }` })); this.m.visible = this.m.frustumCulled = false; this.m.renderOrder = 7;
  }
  show(kind: number, c: Hue, a: number) { this.u.uKind.value = kind; const g = Math.min(1, 0.8 / (c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722)); this.u.uC.value.setRGB(c[0] * g, c[1] * g, c[2] * g); this.u.uA.value = a; this.m.visible = a > 0.004; }
}
interface Wave { p: THREE.Vector3; put(p: THREE.Vector3, a: number): void; end(): void; v: THREE.Vector3; r: THREE.Vector3; w: number; t: number; dmg: number; c: Hue; hit: boolean }
interface Tide { p: THREE.Vector3; d: THREE.Vector3; w: number; v: number; t: number; dmg: number; c: Hue; hit: boolean; /** Sóng biển chứ không phải sóng máu. */ sea: boolean; put(a: number): void }
interface Chop { p: THREE.Vector3; d: THREE.Vector3; len: number; t: number; late: number; dmg: number; c: Hue; done: boolean }
interface Zone { kind: 'cot' | 'bang' | 'no' | 'tay'; sect: Sect; p: THREE.Vector3; r: number; t: number; late: number; dmg: number; c: Hue; f: Flux | null; ice: number; live: number; hit: boolean; hold: (() => THREE.Vector3) | null }
interface Ring { p: THREE.Vector3; r: number; v: number; max: number; dmg: number; c: Hue; f: Flux | null; hit: boolean }
interface Ray { a: () => THREE.Vector3; d: THREE.Vector3; f: Flux | null; core: Flux | null; t: number; late: number; live: number; dmg: number; c: Hue; next: number; turn: number; len: number }

/** Mọi thứ nguy hiểm phe ác ném ra ngoài đạn thường: kiếm khí, cột nổ dưới chân, băng trụ, vòng sóng, luồng sáng, lực hút. Thứ nào cũng báo trước bằng trận đồ hay vệt sáng mảnh. */
export class Perils {
  group = new THREE.Group(); private flux: Flux[] = []; private waves: Wave[] = []; private tides: Tide[] = []; private chops: Chop[] = []; private zones: Zone[] = []; private rings: Ring[] = []; private rays: Ray[] = []; private ice: THREE.InstancedMesh | null = null; private pull: { p: () => THREE.Vector3; t: number; k: number; r: number; c: Hue } | null = null; /** Rung máy. */ kick = 0; private asked = false;
  constructor(private a: Arena, private brush: Brush) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 48, 6, true).translate(0, 0.5, 0); for (let i = 0; i < 22; i++) { const f = new Flux(g); this.flux.push(f); this.group.add(f.m); }
  }
  /** Băng trụ dùng khối đã vẽ của Huyền Băng Hải Vực. */
  async icy() { if (this.asked) return; this.asked = true; try { const [g, m, n] = await Promise.all([shape('mien/bangtinh.bin'), image('mien/bangtinh.avif', true), image('mien/bangtinh-n.avif', false)]); this.ice = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ map: m, normalMap: n, roughness: 0.2, emissive: 0x0b3a5c, emissiveIntensity: 0.6 }), 24); this.ice.frustumCulled = false; this.ice.count = 24; this.ice.castShadow = true; const M = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 24; i++) this.ice.setMatrixAt(i, M); this.ice.visible = false; this.group.add(this.ice); } catch (e) { console.warn(e); } }
  private flow() { const f = this.flux.find(q => !q.on) ?? null; if (f) { f.on = true; f.u.uSeed.value = Math.random() * 50; } return f; }
  private free(f: Flux | null) { if (f) { f.on = false; f.m.visible = false; } }
  private ground(p: THREE.Vector3) { const h = this.a.world.raycast(new V(p.x, p.y + 1.5, p.z), DOWN, 60); return Math.max(seaAt(p.x, p.z) + 0.1, h ? h.point.y : 0); }

  /** Kiếm khí hay vuốt máu: từ `p` bay theo `d`, rộng `w` mét, nghiêng `roll` radian. */
  wave(p: THREE.Vector3, d: THREE.Vector3, w: number, speed: number, dmg: number, c: Hue, roll = 0, art: 'khi' | 'vuot' = 'khi') {
    if (this.waves.length > 13) return; const f = d.clone().normalize(), x = new V().crossVectors(UP, f); if (x.lengthSq() < 1e-3) x.set(1, 0, 0); x.normalize(); const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, new V().crossVectors(f, x), f)).multiply(new THREE.Quaternion().setFromAxisAngle(Z, roll)); this.waves.push({ ...this.brush.fly(art, q, w, c, 1.7), p: p.clone(), v: f.multiplyScalar(speed), r: new V(1, 0, 0).applyQuaternion(q), w, t: 0, dmg, c, hit: false });
  }
  /** Sóng máu: tường cao chừng bốn mét rộng `w`, tràn theo `d`; bay lên hoặc lướt xuyên qua thì thoát. */
  tide(p: THREE.Vector3, d: THREE.Vector3, w: number, v: number, dmg: number, c: Hue, art: 'huyet' | 'hai' = 'huyet') { const at = p.clone(); this.tides.push({ p: at, d: d.clone(), w, v, t: 0, dmg, c, hit: false, sea: art === 'hai', put: this.brush.wave(at, d, w, 2.4, art === 'hai' ? 'song-hai' : 'song') }); }
  /** Đao ảnh dài `len` mét bổ dọc theo `d` sau `late` giây; vệt sáng trên đất chỉ chỗ sắp trúng. */
  great(p: THREE.Vector3, d: THREE.Vector3, len: number, late: number, dmg: number, c: Hue) { this.chops.push({ p: p.clone(), d: d.clone(), len, t: 0, late, dmg, c, done: false }); this.brush.great(p, d, len, late); for (let i = 1; i <= 5; i++) this.brush.sigil('chien', p.clone().addScaledVector(d, (len * i) / 5.4).setY(p.y + 0.1), 2.1, c, late + 0.1); }
  /** Chỗ sắp nổ: trận đồ hiện trước `late` giây. 'cot': cột khí cao; 'bang': băng trụ đâm lên; 'no': cầu nổ quanh `p`. */
  zone(kind: Zone['kind'], p: THREE.Vector3, r: number, late: number, dmg: number, c: Hue, hold: (() => THREE.Vector3) | null = null, sect: Sect = 'kiem') {
    const z: Zone = { kind, sect, p: p.clone(), r, t: 0, late, dmg, c, f: null, ice: -1, live: kind === 'bang' ? 1.5 : kind === 'cot' ? 0.75 : kind === 'tay' ? 1.0 : 0.3, hit: false, hold }; if (kind !== 'no') z.p.y = this.ground(p) + 0.15; this.zones.push(z); const low = new V(), at = () => { const g = this.ground(z.p); return low.copy(z.p).setY(z.p.y - g < 7 ? g + 0.15 : z.p.y); }; if (late > 0.1) this.brush.sigil(sect, at().clone(), r, c, late + 0.25, hold ? () => (z.t < late ? at() : null) : null); if (kind === 'bang') void this.icy();
  }
  /** Vòng sóng lan sát đất; nhảy hay bay lên là tránh được. */
  ring(p: THREE.Vector3, max: number, v: number, dmg: number, c: Hue) { this.rings.push({ p: p.clone(), r: 0.6, v, max, dmg, c, f: this.flow(), hit: false }); }
  /** Luồng sáng từ `a` theo hướng `d`: mảnh trong `late` giây để báo trước rồi mới bùng lên, bám theo người chậm chậm. */
  ray(a: () => THREE.Vector3, d: THREE.Vector3, late: number, live: number, dmg: number, c: Hue, turn = 0.6) { this.rays.push({ a, d: d.clone().normalize(), f: this.flow(), core: this.flow(), t: 0, late, live, dmg, c, next: 0, turn, len: 70 }); }
  /** Hút người chơi về phía `p`. */
  drag(p: () => THREE.Vector3, t: number, k: number, r: number, c: Hue = [1.9, 0.25, 0.2]) { this.pull = { p, t, k, r, c }; }
  /** Dời mọi thứ khi đi vòng quanh thế giới. */
  carry(d: THREE.Vector3) { for (const l of [this.waves, this.tides, this.chops, this.zones, this.rings]) for (const x of l) x.p.add(d); }
  clear() { for (const z of this.zones) this.free(z.f); for (const r of this.rings) this.free(r.f); for (const r of this.rays) { this.free(r.f); this.free(r.core); } for (const w of this.waves) w.end(); this.waves = []; this.tides = []; this.chops = []; this.brush.clear(); this.zones = []; this.rings = []; this.rays = []; this.pull = null; if (this.ice) { const M = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 24; i++) this.ice.setMatrixAt(i, M); this.ice.instanceMatrix.needsUpdate = true; this.ice.visible = false; } }

  step(dt: number) {
    const { fx, sound, player: P, chest } = this.a, B = fx.burst, d = new V(), foot = P.pos.y;
    for (const w of this.waves) {
      w.t += dt; const go = w.v.length() * dt, h = this.a.world.raycast(w.p, d.copy(w.v).normalize(), go + 0.4); w.p.addScaledVector(w.v, dt); w.put(w.p, Math.min(1, w.t * 9) * clamp((1.7 - w.t) / 0.35, 0, 1));
      if (Math.random() < dt * 40) fx.mote(w.p.clone().addScaledVector(w.r, (Math.random() - 0.5) * w.w * 0.8), w.v.clone().multiplyScalar(0.15), 0.16, 0.4, w.c);
      d.subVectors(chest, w.p); const side = d.dot(w.r), f = d.dot(w.v) / (w.v.length() || 1), up = Math.sqrt(Math.max(0, d.lengthSq() - side * side - f * f)); if (!w.hit && Math.abs(side) < w.w * 0.5 && Math.abs(f) < 1 + go && up < 1.15) { w.hit = true; if (this.a.hit(w.dmg, w.p.clone(), 9)) { this.brush.gash(chest.clone(), w.v, w.c, 1.2); w.t = Math.max(w.t, 1.4); } }
      if (h) { B.flash(h.point, 3, w.c, 0.2); fx.puff(h.point, 8, { v: 4, up: 3, size: 0.6, a: 0.25 }); w.t = Math.max(w.t, 1.5); } if (w.t > 1.7) w.end();
    }
    this.waves = this.waves.filter(w => w.t <= 1.7);
    for (const w of this.tides) {
      w.t += dt; w.p.addScaledVector(w.d, w.v * sstep(0, 0.4, w.t) * dt); w.p.y += (this.ground(w.p) - w.p.y) * Math.min(1, dt * 9); w.put(sstep(0, 0.35, w.t) * (1 - sstep(1.9, 2.4, w.t))); this.kick = Math.max(this.kick, 0.10 * clamp(1.3 - w.p.distanceTo(chest) / 30, 0, 1));
      for (let i = 0; i < 2; i++) { const x = (Math.random() - 0.5) * w.w * 0.8, q = w.p.clone().add(new V(-w.d.z * x, 0.3 + Math.random() * 3, w.d.x * x)); fx.mote(q, w.d.clone().multiplyScalar(w.v * 0.6).setY(2 + Math.random() * 5), 0.2, 0.6, w.c); } if (Math.random() < dt * 30) { const x = (Math.random() - 0.5) * w.w * 0.8; fx.puff(w.p.clone().add(new V(-w.d.z * x, 0.2, w.d.x * x)), 2, { v: 4, up: w.sea ? 5 : 3, size: 1.3, a: 0.28, c: w.sea ? [0.88, 0.95, 0.98] : [0.30, 0.04, 0.04] }); }
      d.subVectors(chest, w.p); const f = d.dot(w.d), side = Math.abs(d.x * w.d.z - d.z * w.d.x); if (!w.hit && w.t > 0.25 && w.t < 2.1 && Math.abs(f) < 1.1 + w.v * dt && side < w.w * 0.42 && foot < w.p.y + w.w * 0.20 && foot > w.p.y - 3) { w.hit = true; this.a.hit(w.dmg, w.p.clone(), 14); }
    }
    this.tides = this.tides.filter(w => w.t < 2.4);
    for (const c of this.chops) {
      c.t += dt; if (c.done || c.t < c.late + 0.11) continue; c.done = true; this.kick = Math.max(this.kick, 1.2); d.subVectors(chest, c.p); const f = clamp(d.dot(c.d), 0, c.len), off = Math.hypot(d.x - c.d.x * f, d.z - c.d.z * f), base = this.ground(c.p.clone().addScaledVector(c.d, f).setY(chest.y)); if (off < 1.9 && foot < Math.max(base, c.p.y) + 4) this.a.hit(c.dmg, c.p.clone().addScaledVector(c.d, Math.max(0, f - 1)), 12);
      for (let i = 1; i <= 5; i++) { const q = c.p.clone().addScaledVector(c.d, (c.len * (i - 0.3)) / 5); q.y = this.ground(q.setY(q.y + 2)); if (Math.abs(q.y - c.p.y) < 6) this.brush.crack(q, 2.6 + i * 0.35, c.c); B.flash(q.clone().setY(q.y + 1), 7, c.c, 0.28); fx.puff(q, 14, { v: 7, up: 7, size: 1.4, a: 0.32, life: 1.4 }); if (i % 2) this.brush.pillar('chien', q, 2.2, 7, 0.7); }
    }
    this.chops = this.chops.filter(c => !c.done);
    for (const z of this.zones) {
      const was = z.t; z.t += dt; if (was < z.late) { if (z.hold) { const q = z.hold(); z.p.x = q.x; z.p.z = q.z; z.p.y = z.kind === 'no' ? q.y : this.ground(q) + 0.15; } if (Math.random() < dt * 26) { const a = Math.random() * 6.283; fx.mote(new V(z.p.x + Math.cos(a) * z.r * 0.9, z.p.y, z.p.z + Math.sin(a) * z.r * 0.9), new V(0, 2 + Math.random() * 3, 0), 0.14, 0.7, z.c); } }
      if (was < z.late && z.t >= z.late) {
        this.kick = Math.max(this.kick, 0.35 * clamp(1.3 - z.p.distanceTo(chest) / 40, 0, 1)); sound.thud(clamp(1 - z.p.distanceTo(chest) / 60, 0.1, 0.8)); B.flash(z.p.clone().setY(z.p.y + 1), z.r * 3, z.c, 0.25); fx.ring(z.p, z.r * 1.7, undefined, z.c); fx.puff(z.p, 16, { v: z.r * 2.4, up: 5, size: 0.9, a: 0.28, life: 1.1 }); for (let i = 0; i < 18; i++) { const a = Math.random() * 6.283; fx.mote(z.p, new V(Math.cos(a) * z.r * 2, 6 + Math.random() * 14, Math.sin(a) * z.r * 2), 0.22, 0.9, z.c); }
        if (z.kind === 'cot' && !this.brush.pillar(z.sect, z.p, z.r, 13, 0.95)) z.f = this.flow(); if (z.kind === 'tay' && !this.brush.hand(z.p, z.r, 1.15)) z.f = this.flow(); if (z.kind === 'cot' || z.kind === 'tay') this.brush.crack(z.p, z.r * 1.05, z.c); if (z.kind === 'bang') { z.ice = this.zones.filter(q => q !== z && q.ice >= 0).reduce((s, q) => { while (this.zones.some(o => o !== z && o.ice === s)) s++; return s; }, 0); if (z.ice > 23) z.ice = -1; }
      }
      if (z.t >= z.late) {
        const k = (z.t - z.late) / z.live, flat = Math.hypot(chest.x - z.p.x, chest.z - z.p.z), high = z.kind === 'cot' ? 30 : z.kind === 'tay' ? z.r * 2.2 : z.kind === 'bang' ? z.r * 2.1 : z.r; if (!z.hit && k < (z.kind === 'bang' || z.kind === 'tay' ? 0.2 : 0.6)) { const inn = z.kind === 'no' ? chest.distanceTo(z.p) < z.r : flat < z.r * 0.92 && foot > z.p.y - 2 && foot < z.p.y + high; if (inn) { z.hit = true; this.a.hit(z.dmg, z.p.clone().setY(foot), 8); } }
        if (z.f) { z.f.show(0, z.c, sstep(0, 0.12, k) * (1 - sstep(0.55, 1, k)) * 1.25); z.f.m.position.copy(z.p); const s = z.r * (0.65 + 0.35 * sstep(0, 0.3, k)); z.f.m.scale.set(s, high * sstep(-0.1, 0.35, k), s); }
        if (z.ice >= 0 && this.ice) { const s = z.r * 1.25 * sstep(0, 0.07, k) * (1 - 0.0 * k), y = z.p.y - 0.3 - sstep(0.72, 1, k) * z.r * 3; this.ice.visible = true; this.ice.setMatrixAt(z.ice, new THREE.Matrix4().compose(new V(z.p.x, y, z.p.z), new THREE.Quaternion().setFromAxisAngle(UP, z.p.x * 7 + z.p.z), k >= 1 ? new V(0, 0, 0) : new V(s, s * 1.35, s))); this.ice.instanceMatrix.needsUpdate = true; }
        if (k >= 1) this.free(z.f);
      }
    }
    this.zones = this.zones.filter(z => z.t < z.late + z.live);
    for (const r of this.rings) {
      const was = r.r; r.r += r.v * dt; const k = r.r / r.max, flat = Math.hypot(chest.x - r.p.x, chest.z - r.p.z); if (!r.hit && flat > was - 1 && flat < r.r + 0.6 && foot < r.p.y + 1.7 && foot > r.p.y - 3) { r.hit = true; this.a.hit(r.dmg, r.p, 10); }
      if (r.f) { r.f.show(1, r.c, (1 - sstep(0.6, 1, k)) * 0.85); r.f.m.position.copy(r.p); r.f.m.scale.set(r.r, 2.6 * (1 - k * 0.4), r.r); } if (Math.random() < dt * 30) { const a = Math.random() * 6.283; fx.puff(new V(r.p.x + Math.cos(a) * r.r, r.p.y, r.p.z + Math.sin(a) * r.r), 2, { v: 2, up: 3, size: 0.7, a: 0.2 }); } if (k >= 1) this.free(r.f);
    }
    this.rings = this.rings.filter(r => r.r < r.max);
    for (const r of this.rays) {
      r.t += dt; const a = r.a(), hot = r.t > r.late, k = clamp((r.t - r.late) / r.live, 0, 1), to = d.subVectors(chest, a).normalize(), an = r.d.angleTo(to); if (an > 1e-3) r.d.lerp(to.clone(), Math.min(1, ((hot ? r.turn : r.turn * 3) * dt) / an)).normalize(); const h = this.a.world.raycast(a, r.d, 80), L = h ? h.distance : 80; r.len = mix(r.len, L, Math.min(1, dt * 20));
      const w = hot ? 0.62 * sstep(0, 0.08, k) * (1 - sstep(0.85, 1, k)) : 0.035; for (const [f, s] of [[r.f, 1], [r.core, 0.42]] as const) if (f) { f.show(2, r.c, hot ? (s < 1 ? 1.7 : 1) : 0.8); f.m.position.copy(a); f.m.quaternion.setFromUnitVectors(UP, r.d); f.m.scale.set(w * s, r.len, w * s); }
      if (hot) { const l = clamp(to.subVectors(chest, a).dot(r.d), 0, r.len), off = a.clone().addScaledVector(r.d, l).distanceTo(chest); if (off < 0.95 && (r.next -= dt) <= 0) { r.next = 0.35; this.a.hit(r.dmg, a, 3); } if (h && Math.random() < dt * 40) { B.flash(h.point, 2.5, r.c, 0.15); fx.puff(h.point, 3, { v: 4, up: 3, size: 0.6, a: 0.25 }); } this.kick = Math.max(this.kick, 0.06); }
      if (k >= 1) for (const f of [r.f, r.core]) if (f) { f.m.quaternion.identity(); this.free(f); }
    }
    this.rays = this.rays.filter(r => r.t < r.late + r.live);
    if (this.pull) { const q = this.pull, p = q.p(); d.subVectors(p, P.pos); const l = d.length(); if (l < q.r && l > 1.5 && P.dash <= 0) P.vel.addScaledVector(d.divideScalar(l), q.k * dt * (P.mode === 'ground' ? 1.6 : 1)); for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, r = 5 + Math.random() * q.r * 0.6, s = p.clone().add(new V(Math.cos(a) * r, Math.random() * 5, Math.sin(a) * r)); fx.mote(s, p.clone().sub(s).multiplyScalar(1.3), 0.16, 0.7, q.c); } if ((q.t -= dt) <= 0) this.pull = null; }
  }
}
