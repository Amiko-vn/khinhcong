import * as THREE from 'three';
import { clamp, damp, mix, sstep } from '../core/noise';
import type { Hue } from '../core/burst';
import type { PalmKind } from '../player/palm';
import type { Arena, Lair } from './foe';
import type { QuadArt } from './quad';
import { BREED, Thu, type Mood } from './thu';
import { enchant } from './skin';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { uTime } from '../core/shading';
import { runes } from '../play/flysword';
import { swordParts } from '../world/sword';

const V = THREE.Vector3, Q = THREE.Quaternion, M4 = THREE.Matrix4, UP = new V(0, 1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Thông Tý Kiếm Viên: vượn trắng ở Vạn Kiếm Phong, sau lưng cắm bảy thanh cổ kiếm nhặt trong núi. `fist`, `slam`, `blade`, `back`, `rain`: sát thương đấm, nhảy giáng, phi kiếm, kiếm bay về, kiếm trận; `leap`: tốc độ nhảy. */
export const VIEN = { hp: 700, see: 48, leash: 170, fist: 20, slam: 34, blade: 17, back: 15, rain: 14, leap: 27, rest: 1.3 };
const STEEL: Hue = [0.85, 1.45, 2.2], SNOW: Hue = [1.9, 2.1, 2.4], DUST: [number, number, number] = [0.62, 0.62, 0.60];
/** Một thanh cổ kiếm đúc liền: gốc ở chắn tay, lưỡi dài 1 chĩa xuống (-y), chuôi ở trên. Chất liệu thứ nhất cho chuôi, thứ hai cho lưỡi. */
export interface VienArt extends QuadArt { blade: THREE.BufferGeometry; steel: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] }
/** Ghép lưỡi thép xanh cổ, rãnh khắc linh văn sáng lên từng đợt, vào chuôi `hilt`. */
export function ancient(hilt: THREE.BufferGeometry, skin: THREE.MeshStandardMaterial): Pick<VienArt, 'blade' | 'steel'> {
  const plain = (g: THREE.BufferGeometry) => { const o = new THREE.BufferGeometry(), P = g.getAttribute('position'), n = P.count, U = g.getAttribute('uv'), N = g.getAttribute('normal'), p = new Float32Array(n * 3), m = new Float32Array(n * 3), u = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p.set([P.getX(i), P.getY(i), P.getZ(i)], i * 3); m.set([N.getX(i), N.getY(i), N.getZ(i)], i * 3); u.set([U.getX(i), U.getY(i)], i * 2); } o.setAttribute('position', new THREE.BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.BufferAttribute(m, 3)); o.setAttribute('uv', new THREE.BufferAttribute(u, 2)); o.setIndex(Array.from(g.index!.array)); return o; };
  const iron = new THREE.MeshStandardMaterial({ color: 0x76909c, roughness: 0.30, metalness: 0.86, envMapIntensity: 1.2 }); iron.onBeforeCompile = s => {
    s.uniforms.uTime = uTime; s.uniforms.uRune = { value: runes() }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; uniform float uTime; uniform sampler2D uRune;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat pat = 0.5 + 0.5 * sin(vL.y * 61.0 + sin(vL.x * 90.0 + vL.y * 17.0) * 2.0); roughnessFactor += 0.22 * pat; diffuseColor.rgb *= mix(vec3(0.62, 0.78, 0.74), vec3(1.0), pat);')
      .replace('#include <emissivemap_fragment>', `float z = -vL.y, x = abs(vL.x) / ${WIDE.toFixed(3)} / (1.0 - 0.22 * z), gl = texture2D(uRune, vec2(z * 1.15, clamp(0.5 + vL.x / ${(WIDE * 0.62).toFixed(4)}, 0.0, 1.0))).a * step(x, 0.31) * smoothstep(0.03, 0.08, z) * smoothstep(0.90, 0.80, z), wave = pow(0.5 + 0.5 * sin(z * 6.0 - uTime * 2.0), 3.0); totalEmissiveRadiance += vec3(0.22, 0.85, 1.55) * gl * (0.35 + 1.7 * wave) + vec3(0.10, 0.22, 0.34) * smoothstep(0.66, 0.98, x);\n#include <emissivemap_fragment>`);
  }; const blade = mergeGeometries([plain(hilt).scale(HILT, HILT, HILT), plain(swordParts(1, WIDE, WIDE * 0.18).blade)], true)!; return { blade, steel: [skin, iron] };
}
const WIDE = 0.078, HILT = 0.36;
const MANY = 7;
/** Bảy thanh kiếm cắm trên lưng: chỗ cắm trên khối gốc, nghiêng sang bên, ngả ra sau. */
export const SLOTS = Array.from({ length: MANY }, (_, i) => { const u = (i - 3) / 3; return { p: [u * 0.25, 0.925 - u * u * 0.11, -0.065 - Math.abs(u) * 0.01] as [number, number, number], side: u * 0.78, back: 0.56 + 0.16 * (i % 2) }; });

interface Sword { way: 'lung' | 'bay' | 'cam' | 've' | 'tran' | 'chan'; p: THREE.Vector3; q: THREE.Quaternion; v: THREE.Vector3; t: number; late: number; hit: boolean; len: number }

export class Vien extends Thu {
  readonly hue = STEEL; private all = new THREE.Group(); private z: number; private done = 0; private last = ''; private way = Math.random() < 0.5 ? 1 : -1; private land = 0; private steel: THREE.InstancedMesh; private swords: Sword[] = []; private m = new M4(); private s = new V(); private e = new THREE.Euler(); private drum = 0; private mad = false; private chain = 0; private o = new V();
  constructor(lair: Lair, home: THREE.Vector3, a: Arena, art: VienArt) {
    super(lair, home, a, art, { ...BREED.vien, size: BREED.vien.size * (lair.big ?? 1) }); this.z = this.breed.size; this.max = this.hp = VIEN.hp; this.ride = true;
    this.steel = new THREE.InstancedMesh(art.blade, art.steel.map((m, i) => { const o = enchant(m.clone(), this.q.glow, 'vec3(0.7, 1.3, 2.0)', [0.7, 1.9]); o.customProgramCacheKey = () => `co-kiem-${i}`; return o; }), MANY); this.steel.frustumCulled = false; this.steel.castShadow = true; this.all.add(this.q.group, this.steel);
    for (let i = 0; i < MANY; i++) this.swords.push({ way: 'lung', p: new V(), q: new Q(), v: new V(), t: 0, late: 0, hit: false, len: this.z * 0.44 }); this.go('tuan', 1);
  }
  protected readonly moods: Mood[] = ['dam', 'ngo', 'hit', 'ngap'];  protected readonly poised = 'vong';
  get name() { return (this.lair.big ?? 1) > 1.15 ? 'Thông Tý Kiếm Viên Vương' : 'Thông Tý Kiếm Viên'; }
  get group() { return this.all as THREE.Group; }
  private get wild() { return this.hp < this.max * 0.55; }
  calm() { super.calm(); this.mad = false; for (const s of this.swords) if (s.way !== 'lung' && s.way !== 'chan') this.send(s); }
  private quake(k: number) { const P = this.a.perils; if (P) P.kick = Math.max(P.kick, k * clamp(1.4 - this.pos.distanceTo(this.a.chest) / 45, 0, 1)); }
  private dust(p: THREE.Vector3, n: number, v: number, r = 0) { this.a.fx.puff(p, n, { v, up: 2.4, size: 1.2, a: 0.32, life: 1.1, c: DUST, r }); }
  /** Gọi một thanh kiếm về lưng. */
  private send(s: Sword) { s.way = 've'; s.t = 0; s.hit = false; }
  private get worn() { return this.swords.filter(s => s.way === 'lung'); }
  /** Chỗ cắm của thanh thứ `i` trên lưng lúc này. */
  private slot(i: number, p: THREE.Vector3, q: THREE.Quaternion) { const S = SLOTS[i]; this.q.mount(2, S.p, this.m); this.m.decompose(p, q, this.s); q.multiply(new Q().setFromEuler(this.e.set(-S.back, 0, -S.side))); }
  private steer2(q: THREE.Quaternion, d: THREE.Vector3, k: number, dt: number) { q.slerp(new Q().setFromUnitVectors(new V(0, -1, 0), this.o.copy(d).normalize()), damp(k, dt)); }
  /** Kiếm bay, cắm, treo, trở về. */
  private blades(dt: number) {
    const A = this.a, c = A.chest, fx = A.fx; if (!this.q.group.visible) { for (const s of this.swords) s.way = 'lung'; return; }
    this.swords.forEach((s, i) => {
      s.t += dt; const trail = (n: number) => { if (Math.random() < n * dt) fx.mote(s.p, this.o.copy(s.v).multiplyScalar(0.06), 0.13, 0.4, STEEL); };
      if (s.way === 'chan' && !this.fly) this.send(s); if (this.fly && !this.dead && i === 3 && s.way === 'lung') { s.way = 'chan'; s.t = 0; this.a.sound.whoosh(0.5); }
      if (s.way === 'bay') { // phóng đi: trúng người thì xuyên qua, gặp đá thì cắm ngập
        this.steer2(s.q, s.v, 30, dt); const sp = s.v.length(), h = A.world.raycast(s.p, this.o.copy(s.v).divideScalar(sp), sp * dt + 0.4); s.p.addScaledVector(s.v, dt); trail(70);
        if (!s.hit && s.p.distanceTo(c) < 1.35) { s.hit = true; if (A.hit(VIEN.blade * this.fierce, s.p.clone().addScaledVector(s.v, -0.1), 9)) fx.burst.slash(c.clone(), 3, STEEL, 0.24); }
        if (h) { s.p.copy(h.point).addScaledVector(s.v, -0.18 / sp * s.len * 2); s.way = 'cam'; s.t = 0; A.sound.clang(clamp(0.7 - s.p.distanceTo(c) / 60, 0.08, 0.6)); this.dust(h.point, 8, 3); fx.ring(h.point, 1.6, h.normal, STEEL); } else if (s.t > 1.25) { s.v.multiplyScalar(1 - damp(6, dt)); if (s.t > 1.8) { s.way = 'cam'; s.t = 0; } }
      } else if (s.way === 'cam') { if (Math.random() < dt * 5) fx.mote(s.p.clone().add(new V(rnd(-0.2, 0.2), rnd(0, 1), rnd(-0.2, 0.2))), new V(0, 0.8, 0), 0.08, 0.8, STEEL); if (s.t > 7) this.send(s); }
      else if (s.way === 'tran') { // kiếm trận: treo quanh người, mũi chĩa vào giữa, rồi lần lượt đâm
        if (s.t < s.late) { const a = (i / MANY) * 6.283 + s.t * 0.5 * this.way, r = 8.5 - 1.2 * sstep(s.late - 0.35, s.late, s.t) * -1, to = new V(c.x + Math.cos(a) * r, c.y + 2.6 + Math.sin(i * 2.1) * 1.4, c.z + Math.sin(a) * r); s.p.lerp(to, damp(s.t < 0.5 ? 7 : 11, dt)); this.steer2(s.q, this.o.clone().subVectors(c, s.p), 12, dt); trail(26); }
        else { s.way = 'bay'; s.t = 0.5; s.hit = false; s.v.copy(c).addScaledVector(A.player.vel, 0.12).sub(s.p).normalize().multiplyScalar(47); A.sound.whoosh(0.5); fx.burst.flash(s.p.clone(), 2.2, STEEL, 0.16); }
      } else if (s.way === 've') { // bay về lưng, đứng giữa đường thì trúng
        const p = new V(), q = new Q(); this.slot(i, p, q); const d = p.clone().sub(s.p), l = d.length(), sp = Math.min(44, 10 + s.t * 60); if (l < 1.2 || s.t > 2.5) { s.way = 'lung'; s.t = 0; if (this.pos.distanceTo(c) < 40) A.sound.clang(0.12); } else { s.v.copy(d).multiplyScalar(sp / l); s.p.addScaledVector(s.v, dt); if (l > 4) this.steer2(s.q, s.v, 14, dt); else s.q.slerp(q, damp(16, dt)); trail(50); if (!s.hit && this.angry && s.p.distanceTo(c) < 1.3) { s.hit = true; if (A.hit(VIEN.back * this.fierce, s.p.clone(), 8)) fx.burst.slash(c.clone(), 2.6, STEEL, 0.22); } }
      }
    });
  }
  /** Rút một thanh sau lưng ném đi. */
  private hurl(speed = 46) { const s = this.worn.filter(w => w !== this.swords[3] || !this.fly).pop(); if (!s) return false; const c = this.a.chest, h = this.q.at(13), d = h.distanceTo(c); s.p.copy(h); s.v.copy(c).addScaledVector(this.a.player.vel, Math.min(0.9, d / speed) * 0.85).sub(h).normalize().multiplyScalar(speed); s.way = 'bay'; s.t = 0; s.hit = false; s.q.setFromUnitVectors(new V(0, -1, 0), s.v.clone().normalize()); this.a.sound.whoosh(0.9); this.a.sound.clang(0.25); this.a.fx.burst.flash(h, 2.4, STEEL, 0.16); return true; }
  think(dt: number) {
    const p = this.a.chest, pl = this.a.player, to = p.clone().sub(this.pos), d = Math.hypot(to.x, to.z), dist = to.length(), q = this.q, A = q.act, z = this.z, fx = this.a.fx, P = this.a.perils, S = this.a.sound; this.t += dt; this.danger = false; let rage = this.mad && this.angry ? 0.3 : 0; const chase = p.y - 1.3, flat = to.clone().setY(0).normalize(), quick = this.mad ? 0.82 : 1;
    if (!this.dead && this.angry && p.distanceTo(this.home) > VIEN.leash) this.calm();
    switch (this.state) {
      case 'tuan': this.quiet(); if (this.spd < 0.3 && this.wait > 4 && this.t > 0.8) { A.crouch = 0.4; if (this.t > 2 && this.t < 3 && this.wait > 6) A.beat = 0.8; } this.roam(dt, 2.1, 17); if (this.angry || this.sees(dist, VIEN.see)) { this.angry = true; this.go('gam', 1.9); } break;
      case 'gam': { // đứng dậy đấm ngực thị uy, đấm tới đâu đất rung tới đó
        this.quiet(); q.look = p; A.beat = this.t > 0.15 && this.t < this.wait - 0.25 ? 1 : 0; A.roar = this.t > 0.3 && this.t < this.wait - 0.2 ? 1 : 0; rage = 0.8; this.run(new V(), 6, dt, this.fly ? chase : null, this.yawTo(p)); if (this.t - dt <= 0.3 && this.t > 0.3) { S.roar(1, 1.25); if (this.mad) { this.quake(1.2); fx.burst.rune(this.pos.clone().setY(this.pos.y + 0.3), UP, z * 1.6, STEEL, 1.8, 0.9); } }
        if (A.beat && (this.drum -= dt) < 0) { this.drum = 0.21; S.thud(0.55); this.quake(0.3); fx.ring(q.at(2).addScaledVector(this.dir, z * 0.2), z * 0.5, this.dir, SNOW); } if (this.t > this.wait) this.go('vong', 0.2); break;
      }
      case 'vong': { // nhảy nhót quanh người, canh sơ hở
        this.quiet(); q.look = p; if (this.wild && !this.mad) { this.mad = true; this.go('gam', 1.9); break; } const far = d > 24, r = 12, a = Math.atan2(this.pos.x - p.x, this.pos.z - p.z) + this.way * 0.6, g = far ? flat.clone() : new V(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r).sub(this.pos).setY(0).normalize(); this.run(g.multiplyScalar(far ? 17 : 10).addScaledVector(pl.vel, far ? 0.5 : 0.35), 3.6, dt, chase);
        if (this.t < this.wait || dist > 48) break; const has = this.worn.length, out = this.swords.filter(s => s.way === 'cam').length, pool = out > 3 ? ['goi', 'goi', 'nhay', dist < z * 1.4 ? 'dam' : 'nhay'] : dist < z * 1.3 ? ['dam', 'dam', 'nhay', 'tran'] : ['nem', 'nhay', 'nem', this.mad ? 'tran' : 'nhay'], ok = pool.filter(k => k !== this.last && (has > 2 || (k !== 'nem' && k !== 'tran'))), k = ok[Math.floor(Math.random() * ok.length)] ?? 'nhay'; this.last = k; this.done = this.chain = 0; if (Math.random() < 0.5) this.way = -this.way; this.go(k); break;
      }
      case 'dam': { // ba quyền nối nhau, quyền cuối hai tay giáng xuống
        const L = 0.46 * quick, k = Math.min(2, Math.floor(this.t / L)), u = (this.t - k * L) / L; this.danger = this.t < L * 3; rage = 0.8; q.look = p; A.beat = 0; A.heave = k === 2 ? (u < 0.5 ? 1 : 0) : 0; A.swipe = k < 2 ? (k ? -1 : 1) * (u < 0.45 ? u / 0.45 : u < 0.7 ? 1 - ((u - 0.45) / 0.25) * 2 : 0) : 0; A.rear = k < 2 ? 0.28 : 0; this.run(flat.clone().multiplyScalar(dist > z * 0.75 ? 10 : 0).addScaledVector(pl.vel, 0.35), 7, dt, chase, this.yawTo(p));
        if (this.done <= k && u > (k === 2 ? 0.62 : 0.5)) { this.done = k + 1; const c = this.pos.clone().addScaledVector(this.dir, z * 0.62).setY(this.pos.y + z * 0.4); this.rip(c, z * (k === 2 ? 1.8 : 1.3), k === 2 ? SNOW : STEEL, k % 2 ? -1 : 1); S.whoosh(0.7); if (k === 2) { S.thud(0.9); this.quake(0.8); if (!this.fly) { this.a.brush?.crack(this.pos.clone().addScaledVector(this.dir, z * 0.5), z * 0.6, STEEL); this.dust(c.clone().setY(this.pos.y), 22, 7); } } if (dist < z * (k === 2 ? 1.3 : 1.15) && flat.dot(this.dir) > 0) this.a.hit(VIEN.fist * (k === 2 ? 1.35 : 1) * this.fierce, this.pos, k === 2 ? 17 : 9); } if (this.t > L * 3 + 0.12) { this.quiet(); this.go('tho', VIEN.rest * 0.7); } break;
      }
      case 'nhay': { // thu mình, nhảy vút lên, hai tay giơ quá đầu rồi giáng xuống
        this.danger = true; const T = (this.chain ? 0.36 : 0.7) * quick; rage = clamp(this.t / 0.35, 0, 1); q.look = p; if (this.t < T) { A.crouch = 1; this.run(new V(), 7, dt, this.fly ? chase : null, this.yawTo(p)); break; }
        if (!this.done) { this.done = 1; this.quiet(); const L = clamp(dist / VIEN.leap, 0.5, 1), aim = p.clone().addScaledVector(pl.vel, L * 0.7).addScaledVector(flat, -z * 0.3).setY(p.y - z * 0.35 + pl.vel.y * L * 0.4); this.land = L; this.vel.subVectors(aim, this.pos).divideScalar(L); this.vel.y += 0.5 * 24 * L; S.whoosh(1); S.growl(0.7); this.dust(this.pos, 20, 6); }
        const u = (this.t - T) / this.land; A.heave = u < 0.82 ? 1 : 0; A.crouch = 0; this.vel.y -= 24 * dt; const h = this.a.world.raycast(this.pos.clone().setY(this.pos.y + 1), this.vel.clone().normalize(), this.vel.length() * dt + 1.2); this.pos.addScaledVector(this.vel, dt); const g = this.floor(this.pos); this.face(this.yawTo(p), dt, 8); this.spd = 0; this.dir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); fx.mote(q.at(Math.random() < 0.5 ? 9 : 13), new V(0, 1, 0), 0.2, 0.4, STEEL);
        if (this.pos.y <= g || (h && u > 0.4) || u >= 1) { this.pos.y = Math.max(g, this.pos.y); const low = this.pos.y - g < 3, c = this.pos.clone().addScaledVector(this.dir, z * 0.4); this.vel.multiplyScalar(0.2).setY(0); this.fly = low ? 0 : 1; this.quiet(); S.thud(1); this.quake(1.2); fx.burst.flash(c.clone().setY(c.y + z * 0.2), z * 1.2, SNOW, 0.24); fx.ring(c.clone().setY(c.y + 0.3), z * 1.5, undefined, STEEL); if (low) { this.a.brush?.crack(c, z * 1.05, STEEL); this.dust(c, 40, 11, z * 0.3); P?.ring(c.clone().setY(c.y + 0.1), 15, 15, VIEN.slam * 0.6 * this.fierce, STEEL); } if (dist < z * 1.2) this.a.hit(VIEN.slam * this.fierce, this.pos, 19); this.done = 0; if (this.chain++ < (this.mad ? 2 : 0) && dist < 34) this.go('nhay'); else this.go('tho', VIEN.rest + 0.3); } break;
      }
      case 'nem': { // rút cổ kiếm sau lưng, ném liền tay
        const n = Math.min(this.mad ? 6 : 4, 7), gap = 0.33 * quick, T = 0.55; this.danger = this.t < T + n * gap; rage = 0.7; q.look = p; const u = (this.t - T) / gap, i = Math.floor(u), f = u - i; A.rear = 0.42; A.swipe = u < -0.3 ? 0 : -Math.cos(f * 6.283) * (i < n ? 0.9 : 0); this.run(flat.clone().multiplyScalar(dist < 14 ? -5 : 0), 5, dt, this.fly ? chase : null, this.yawTo(p)); if (this.t - dt <= 0.05) S.growl(0.6);
        if (this.done < n && u > this.done) { this.done++; if (!this.hurl()) this.done = n; } if (this.t > T + n * gap + 0.25) { this.quiet(); this.go('tho', VIEN.rest * 0.6); } break;
      }
      case 'goi': { // đấm đất gọi kiếm: những thanh đang cắm nhổ lên bay ngược về lưng
        const T = 0.7; this.danger = this.t < T + 0.7; rage = 0.8; q.look = p; A.heave = this.t < T - 0.12 ? 1 : 0; A.roar = this.t > 0.2 && this.t < T ? 0.7 : 0; this.run(new V(), 6, dt, this.fly ? chase : null, this.yawTo(p)); for (const s of this.swords) if (s.way === 'cam') { s.p.y += dt * 1.2; if (Math.random() < dt * 30) fx.mote(s.p, new V(0, 2, 0), 0.14, 0.5, SNOW); s.t = 0; }
        if (!this.done && this.t > T) { this.done = 1; S.thud(0.9); S.shimmer(true); this.quake(0.7); this.swords.filter(s => s.way === 'cam').forEach(s => this.send(s)); fx.ring(this.pos.clone().setY(this.pos.y + 0.3), z * 1.4, undefined, STEEL); } if (this.t > T + 0.9) { this.quiet(); this.go('vong', rnd(0.3, 0.8)); } break;
      }
      case 'tran': { // rống lên, cả bảy thanh bay ra vây quanh người rồi lần lượt đâm vào
        const T = 0.5; this.danger = this.t < 2.9; rage = 0.9; q.look = p; A.beat = this.t < 1.3 ? 0.9 : 0; A.roar = this.t < 1.2 ? 1 : 0; this.run(new V(), 6, dt, this.fly ? chase : null, this.yawTo(p)); if (!this.done && this.t > T) { this.done = 1; S.shimmer(true); S.roar(0.7, 1.3); let i = 0; for (const s of this.swords) if (s.way === 'lung') { s.way = 'tran'; s.t = 0; s.late = 1.25 * quick + i++ * 0.17; } fx.burst.rune(p.clone(), UP, 9, STEEL, 2.2, 1.6, () => this.a.chest); } if (this.t > 2.9) { this.quiet(); this.go('tho', VIEN.rest); } break;
      }
      case 'tho': this.quiet(); q.look = p; q.effort = Math.max(q.effort, 0.6); A.crouch = 0.12; this.run(new V(), 5, dt, this.fly ? chase : null); if (this.t > this.wait * quick) this.go('vong', rnd(0.4, 1)); break;
      case 'choang': this.quiet(); q.look = null; A.crouch = 0.7 * Math.max(0, 1 - this.t / this.wait); A.graze = 0.3 * Math.max(0, 1 - this.t / this.wait); this.run(new V(), 2.5, dt, this.fly ? this.pos.y - 1 : null, this.yaw); if (this.t > this.wait) this.go('vong', 0.4); break;
      case 'chet': this.die(dt); break;
    }
    this.blades(dt); this.settle(dt, rage);
  }
  show(dt: number, near: boolean) {
    this.all.visible = near; if (this.fly > 0) { const A = this.q.act; A.leap = Math.min(A.leap, 0.16); A.crouch = Math.max(A.crouch, 0.18); } /* đứng trên kiếm thì chân bám lưỡi, không duỗi ra */ super.show(dt, near); if (!near) return; const g = this.pos;
    this.swords.forEach((s, i) => {
      let k = s.len, /** Thanh dưới chân hoá cự kiếm: bề ngang nhân thêm. */ w = 1; if (s.way === 'lung') this.slot(i, s.p, s.q); else if (s.way === 'chan') { const u = sstep(0, 0.35, s.t); s.p.lerp(this.o.set(g.x - this.dir.x * this.z * 0.66, this.q.sole - this.z * 0.03, g.z - this.dir.z * this.z * 0.66), mix(0.2, 1, u)); s.q.slerp(new Q().setFromEuler(this.e.set(-Math.PI / 2, 0, 0)).premultiply(new Q().setFromAxisAngle(UP, this.yaw)), damp(14, dt)); k = s.len * mix(1, 3.5, u); w = mix(1, 1.9, u); }
      this.steel.setMatrixAt(i, this.m.compose(s.p, s.q, this.s.set(k * w, k, k * w)));
    }); this.steel.instanceMatrix.needsUpdate = true;
  }
  protected tread(d: number) { if (d < 70 && this.spd > 2) for (const s of this.q.steps) { this.dust(s, this.spd > 7 ? 4 : 1, 1.8); if (d < 32) this.a.sound.thud(0.03 + 0.07 * clamp(this.spd / 14, 0, 1)); } }
  protected flinch(kind: PalmKind, dir: THREE.Vector3) { this.q.glow.uHit.value = 1; const top = kind === 5 || kind === 8 || kind === 10, big = top || kind === 3 || kind > 6, open = ['nem', 'tran', 'gam', 'goi'].includes(this.state); if (this.state === 'nhay' && !top) return; if ((top || (open && big)) && this.daze(kind)) { this.a.sound.growl(0.8); this.vel.copy(dir).setY(0).multiplyScalar(top ? 12 : 8); for (const s of this.swords) if (s.way === 'tran') { s.way = 'cam'; s.t = 0; } this.go('choang', top ? 1.8 : 1.2); } else this.vel.addScaledVector(dir, 1.8).setY(0); }
  protected fall() { this.q.glow.uHit.value = 1.4; this.a.sound.roar(1, 1.1); this.vel.multiplyScalar(0.3); for (const s of this.swords) if (s.way !== 'lung') { s.way = 'cam'; s.t = 0; } }
}
