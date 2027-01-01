import * as THREE from 'three';
import type { World } from '../world/world';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Hue } from '../core/burst';
import type { Look } from '../world/wild/isles';
import { LANDS } from '../world/lands';
import { LAKE, LAM } from '../world/wild/lam';
import { lay } from '../world/wild/regions';
import { clamp, damp, mix, rng } from '../core/noise';
import { Larder } from '../core/larder';
import { loadQuad, Quad, type Breed, type QuadArt } from './quad';
import { rnd } from './spring';
import { BREED } from './thu';

const V = THREE.Vector3, DOWN = new V(0, -1, 0), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), pick = <T>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)];
/** Linh thú lành sống thành đàn: không đánh ai, chỉ gặm cỏ, uống nước, nô đùa; xồng xộc tới gần thì chạy. Dùng chung hình với đồng loại đã thành yêu. */
type Kind = 'huou' | 'cao' | 'khi' | 'rua' | 'trau' | 'gau';
type Model = 'loc' | 'ly' | 'vien' | 'quy' | 'nguu' | 'hung';
/** `size`: cỡ con trưởng thành và con non (mét); `coats`: các sắc lông; `shy`: giật mình từ xa bao nhiêu mét khi người đi thường; `walk`, `run`: tốc độ. */
interface Sort { model: Model; name: string; size: [number, number]; coats: [number, number, number][]; shy: number; walk: number; run: number; hue: Hue; gentle: { lit: [number, number]; pupil?: number; /** Khép miệng thêm bao nhiêu radian so với loài dữ. */ shut?: number; iris?: [number, number, number]; core?: [number, number, number]; glow?: [number, number, number] }; breed?: Partial<Breed> }
const SORTS: Record<Kind, Sort> = {
  huou: { model: 'loc', name: 'Linh Lộc', size: [1.5, 0.86], coats: [[1, 1, 1], [1.04, 0.84, 0.62], [0.98, 0.72, 0.48], [0.80, 0.88, 1.0]], shy: 8, walk: 1.25, run: 10.5, hue: [0.75, 1.5, 1.35], gentle: { lit: [0.15, 0.5] } },
  cao: { model: 'ly', name: 'Tiểu Linh Hồ', size: [1.15, 0.72], coats: [[1, 1, 1], [1.06, 0.90, 0.70], [0.82, 0.88, 1.0]], shy: 7, walk: 1.15, run: 9, hue: [1.9, 0.9, 0.5], gentle: { lit: [0.2, 0.6] } },
  khi: { model: 'vien', name: 'Kim Mao Viên', size: [1.55, 0.95], coats: [[1.45, 0.78, 0.22], [1.55, 0.98, 0.36], [1.25, 0.60, 0.18]], shy: 7, walk: 1.2, run: 8, hue: [2.0, 1.35, 0.5], gentle: { lit: [0.15, 0.4], pupil: 0, shut: -0.14, iris: [0.42, 0.17, 0.03], core: [1.0, 0.62, 0.20], glow: [1.3, 0.75, 0.25] } },
  rua: { model: 'quy', name: 'Tiểu Linh Quy', size: [1.5, 0.8], coats: [[1, 1, 1], [0.92, 1.02, 0.88], [1.05, 0.96, 0.82]], shy: 5, walk: 0.42, run: 0.9, hue: [0.6, 1.6, 0.6], gentle: { lit: [0.15, 0.4], pupil: 0 } },
  trau: { model: 'nguu', name: 'Linh Ngưu', size: [2.7, 1.5], coats: [[0.86, 1.0, 0.94], [0.94, 0.94, 0.94], [1.0, 0.90, 0.80]], shy: 6, walk: 1.1, run: 8.5, hue: [0.6, 1.2, 1.1], gentle: { lit: [0.1, 0.3], pupil: -1 }, breed: { shine: 'vec3(0.0)', light: 1.9 } },
  gau: { model: 'hung', name: 'Tuyết Hùng con', size: [2.0, 1.3], coats: [[1, 1, 1], [0.96, 0.98, 1.0]], shy: 6, walk: 1.0, run: 7.5, hue: [0.7, 1.35, 1.9], gentle: { lit: [0.2, 0.5], pupil: 0 } },
};
/** Một đàn: `x`, `z` là toạ độ so với gốc khối đất, `r` là tầm đi quanh, `n` con trưởng thành và `young` con non, `sip` là chỗ uống nước. */
interface Plan { kind: Kind; x: number; z: number; r: number; n: number; young: number; sip?: [number, number] }
const shore = (a: number, out = 4): [number, number] => [LAKE.x + Math.cos(a) * (LAKE.r + out), LAKE.z + Math.sin(a) * (LAKE.r + out)];
const LAM_HERDS: Plan[] = [
  { kind: 'huou', x: 212, z: 172, r: 26, n: 5, young: 3 }, { kind: 'trau', x: 96, z: 204, r: 20, n: 3, young: 1 }, { kind: 'huou', x: -185, z: 212, r: 18, n: 3, young: 1 },
  { kind: 'huou', x: 78, z: -84, r: 15, n: 3, young: 2, sip: shore(-0.76) }, { kind: 'cao', x: 146, z: -150, r: 16, n: 3, young: 3 }, { kind: 'khi', x: 176, z: 14, r: 16, n: 4, young: 2 },
  { kind: 'rua', x: -56, z: -82, r: 13, n: 3, young: 3, sip: shore(-2.3, -3) }, { kind: 'rua', x: -226, z: -28, r: 12, n: 2, young: 1 },
];
/** Dao Trì không có phe ác nên hươu, cáo, rùa ở khắp nơi. */
const spotIn = (t: number, s: number) => { const q = lay('tri', t, s); return { x: q.x, z: q.z }; };
const TRI_HERDS: Plan[] = [{ kind: 'huou', ...spotIn(34, -222), r: 15, n: 4, young: 2 }, { kind: 'cao', ...spotIn(0, 236), r: 12, n: 2, young: 3 }, { kind: 'huou', ...spotIn(254, 128), r: 12, n: 3, young: 1 }, { kind: 'rua', ...spotIn(392, -30), r: 12, n: 2, young: 2 }];
const HOME_HERDS: Plan[] = [{ kind: 'huou', x: LANDS.thu.x + 46, z: LANDS.thu.z + 52, r: 18, n: 4, young: 2 }, { kind: 'cao', x: LANDS.thu.x - 74, z: LANDS.thu.z - 26, r: 14, n: 2, young: 2 }, { kind: 'huou', x: LANDS.thuoc.x + 26, z: LANDS.thuoc.z - 14, r: 13, n: 2, young: 1 }];
/** Đàn thú lành hợp với từng kiểu đảo lẻ; kiểu không có tên ở đây là đất dữ, không có đàn nào. */
const ISLE: Partial<Record<Look, Kind[]>> = { truc: ['khi'], dao: ['cao', 'huou'], phong: ['huou'], hanh: ['huou'], bang: ['gau'], san: ['rua'], tich: ['khi'], nguyet: ['rua', 'huou'], treo: ['huou'], sa: ['rua'], quy: ['rua'], mon: ['khi'], bach: ['cao', 'huou'], tung: ['huou'], thach: ['khi'] };

type Mood = 'an' | 'nhin' | 'di' | 'nam' | 'uong' | 'chay' | 'gan' | 'vuot' | 'choi' | 'rut';
interface Beastie { q: Quad | null; young: boolean; size: number; coat: [number, number, number]; pos: THREE.Vector3; yaw: number; sp: number; spot: THREE.Vector3; t: number; wait: number; mood: Mood; to: number; probe: number; skip: number; care: number; pal: Beastie | null; away: THREE.Vector3; rest: number }
interface Flock { land: string; plan: Plan; sort: Sort; at: THREE.Vector3; was: THREE.Vector3; mid: THREE.Vector3; goal: THREE.Vector3; t: number; all: Beastie[]; placed: boolean }

/** Thú chỉ hiện trong tầm này; xa hơn thì cất đi, đàn vẫn nhớ chỗ. */
const SEE = (s: Sort) => 120 + 40 * s.size[0], MAX = 22;
export class Herds {
  group = new THREE.Group(); /** Con đứng cạnh, vuốt ve được. */ near: { b: Beastie; f: Flock } | null = null; private flocks = new Map<string, Flock[]>(); private look = 0; private born = 0; private still = 0; private live = 0; /** Đã nhắc đi bộ chưa (một lần mỗi lượt chơi). */ private told = false;
  private stock = new Larder<Record<Model, QuadArt>>(Object.fromEntries((['loc', 'ly', 'vien', 'quy', 'nguu', 'hung'] as const).map(m => [m, () => tame(m)])) as { [K in Model]: () => Promise<QuadArt> }, (m, a) => [new Quad(a, breedOf(Object.values(SORTS).find(s => s.model === m)!, 1, [1, 1, 1])).group]);
  constructor(private world: World, private player: Player, private fx: Effects, private sound: Sound, private cb: { heal(part: number): void; toast(s: string, t: number): void }) { this.flocks.set('nha', this.gather('nha', new V(), HOME_HERDS)); }
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget) { this.stock.start({ r, cam, scene, rt }); }
  private gather(land: string, at: THREE.Vector3, l: Plan[]): Flock[] {
    return l.map(plan => { const sort = SORTS[plan.kind], mid = new V(at.x + plan.x, 0, at.z + plan.z), one = (young: boolean): Beastie => ({ q: null, young, size: sort.size[young ? 1 : 0] * rnd(0.9, 1.08), coat: pick(sort.coats), pos: new V(), yaw: rnd(-3, 3), sp: 0, spot: new V(), t: rnd(0, 5), wait: rnd(1, 8), mood: 'an', to: 0, probe: 0, skip: 0, care: 0, pal: null, away: new V(), rest: rnd(0, 4) });
      return { land, plan, sort, at, was: at.clone(), mid, goal: mid.clone(), t: rnd(15, 50), all: [...Array.from({ length: plan.n }, () => one(false)), ...Array.from({ length: plan.young }, () => one(true))], placed: false }; });
  }
  /** Đất mới dựng xong thì có đàn mới, đất đã cất thì đàn cũng đi. */
  private settle() {
    const here = this.world.wild.near(), tri = this.world.wild.lands().find(s => s.id === 'tri'), ids = new Set([...here.map(s => s.id), ...(tri ? ['tri'] : [])]); if (tri && !this.flocks.has('tri')) this.flocks.set('tri', this.gather('tri', tri.at, TRI_HERDS)); for (const [id, l] of this.flocks) if (id !== 'nha' && !ids.has(id)) { for (const f of l) for (const b of f.all) this.hide(b); this.flocks.delete(id); }
    for (const s of here) if (!this.flocks.has(s.id)) {
      if (s.isle.look === 'lam') { this.flocks.set(s.id, this.gather(s.id, s.at, LAM_HERDS)); continue; }
      const K = ISLE[s.isle.look], den = s.dens.length > 1 ? s.dens.at(-1)! : null; if (!K || !den) { this.flocks.set(s.id, []); continue; } const r = rng(s.isle.seed * 5 + 3), kind = K[Math.floor(r() * K.length)]; this.flocks.set(s.id, this.gather(s.id, s.at, [{ kind, x: den[0], z: den[2], r: 13, n: 2 + Math.floor(r() * 2), young: 1 + Math.floor(r() * 2) }]));
    }
  }
  private hide(b: Beastie) { if (!b.q) return; this.group.remove(b.q.group); b.q.group.traverse(o => { const m = o as THREE.SkinnedMesh; if (m.isMesh) { (m.material as THREE.Material).dispose(); m.skeleton?.dispose(); } }); b.q = null; this.live--; }
  private ground(x: number, y: number, z: number, up = 2.5, far = 9) { const h = this.world.raycast(new V(x, y + up, z), DOWN, far); return h ? h.point.y : -99; }
  /** Chỗ (x, z) cách đây `d` mét theo hướng `a` có đi được không: không rơi xuống nước, không quá dốc. */
  private open(f: Flock, b: Beastie, a: number, d: number) { const y = this.ground(b.pos.x + Math.sin(a) * d, b.pos.y, b.pos.z + Math.cos(a) * d, d * 1.1 + 1, d * 2.2 + 2); return y > (f.sort.model === 'quy' || b.mood === 'uong' ? -0.1 : 0.9) && Math.abs(y - b.pos.y) < d * 0.95 + 0.3; }
  /** Xếp cả đàn quanh chỗ ở lúc đất vừa có. */
  private place(f: Flock) { const top = 260, y0 = this.ground(f.mid.x, 0, f.mid.z, top, top + 30); if (y0 < -50) return false; f.mid.y = f.goal.y = y0; for (const b of f.all) { for (let i = 0; i < 20; i++) { const a = rnd(0, 6.283), r = rnd(2, f.plan.r * 0.7), x = f.mid.x + Math.cos(a) * r, z = f.mid.z + Math.sin(a) * r, y = this.ground(x, y0, z, 14, 30); if (y > 0.9 || i > 18) { b.pos.set(x, Math.max(0.3, y), z); break; } } b.spot.copy(b.pos); } return f.placed = true; }

  say() { return this.near ? `G Vuốt ve ${this.near.f.sort.name}` : ''; }
  press() { const n = this.near; if (!n) return false; const { b, f } = n; b.mood = 'vuot'; b.t = 0; this.sound.chime(4); const c = b.q!.at(2); this.fx.burst.petals(c, 14, f.sort.hue, 3, 0.12); if (b.care < performance.now()) { b.care = performance.now() + 90000; this.cb.heal(0.06); this.player.qi = Math.min(100, this.player.qi + 12); } return true; }
  /** Giật mình: cả đàn dựng tai rồi chạy theo nhau, con gần chạy trước. */
  private alarm(f: Flock, from: THREE.Vector3, hard: number) {
    const turtle = f.sort.model === 'quy'; for (const b of f.all) { if (b.mood === 'chay' || b.mood === 'rut') { b.wait = Math.max(b.wait, b.t + 1.2); continue; } const d = b.pos.distanceTo(from); if (d > 34) continue; b.t = -rnd(0.02, 0.10) - d * 0.016; b.away.copy(from); if (turtle) { if (d < 16) { b.mood = 'rut'; b.wait = rnd(3.5, 6.5); } } else { b.mood = 'chay'; b.wait = rnd(2.2, 3.6) * (0.8 + hard * 0.5); } }
    if (!turtle) { const w = new V().subVectors(f.mid, from).setY(0); if (w.lengthSq() < 1) w.set(1, 0, 0); w.normalize().multiplyScalar(f.plan.r); const x = f.at.x + f.plan.x + w.x, z = f.at.z + f.plan.z + w.z; f.goal.set(x, f.mid.y, z); f.t = rnd(20, 40); }
  }

  update(dt: number, cam: THREE.Vector3, playing: boolean) {
    this.near = null; if (!this.group.visible) return; const p = this.player; let best = 3; this.still = playing && p.speed < 1.2 ? this.still + dt : 0; if ((this.look -= dt) < 0) { this.look = 0.5; this.settle(); const want: [number, Model][] = []; for (const l of this.flocks.values()) for (const f of l) { const d = Math.hypot(f.mid.x - cam.x, f.mid.z - cam.z); if (d < SEE(f.sort) + 140) want.push([d, f.sort.model]); } this.stock.want(want.sort((a, b) => a[0] - b[0]).map(q => q[1])); }
    this.born -= dt; for (const l of this.flocks.values()) for (const f of l) {
      if (f.was.x !== f.at.x || f.was.z !== f.at.z) { const d = new V().subVectors(f.at, f.was); f.was.copy(f.at); f.mid.add(d); f.goal.add(d); for (const b of f.all) { b.pos.add(d); b.spot.add(d); b.away.add(d); } } // thế giới vừa quay vòng
      const far = Math.hypot(f.mid.x - cam.x, f.mid.z - cam.z), see = SEE(f.sort), art = this.stock.got[f.sort.model]; if (far > see + 60 || !art) { for (const b of f.all) this.hide(b); continue; } if (!f.placed && !this.place(f)) continue;
      // cả đàn thong thả đổi chỗ gặm cỏ, thỉnh thoảng kéo nhau ra mép nước
      if ((f.t -= dt) < 0) { f.t = rnd(28, 70); const s = f.plan.sip; if (s && Math.random() < 0.45) f.goal.set(f.at.x + s[0], f.mid.y, f.at.z + s[1]); else { const a = rnd(0, 6.283), r = f.plan.r * Math.sqrt(Math.random()); f.goal.set(f.at.x + f.plan.x + Math.cos(a) * r, f.mid.y, f.at.z + f.plan.z + Math.sin(a) * r); } for (const b of f.all) if (b.mood === 'an' || b.mood === 'nam' || b.mood === 'nhin') b.wait = Math.min(b.wait, b.t + rnd(0.5, 7)); }
      f.mid.x = mix(f.mid.x, f.goal.x, damp(0.12, dt)); f.mid.z = mix(f.mid.z, f.goal.z, damp(0.12, dt));
      if (playing) { let d = 1e9; for (const b of f.all) d = Math.min(d, b.pos.distanceTo(p.pos)); const sky = p.mode !== 'ground', r = (p.palm > 0 ? 3.2 : p.speed > 14 ? 2.3 : p.speed > 8 ? 1.5 : p.speed > 4.5 ? 0.8 : 0) * f.sort.shy * (sky && p.speed < 14 ? 0.8 : 1); if (d < r && !f.all.some(b => b.mood === 'vuot')) { this.alarm(f, p.pos, p.speed > 14 || p.palm > 0 ? 1 : 0.4); if (!this.told && !sky && p.palm <= 0) { this.told = true; this.cb.toast('Thú giật mình chạy mất. [Z] đi bộ lại gần thì vuốt ve được', 4.5); } } }
      for (const b of f.all) {
        const d = b.pos.distanceTo(cam); if (!b.q) { if (d < see && this.born < 0 && this.live < MAX) { this.born = 0.1; b.q = new Quad(art, breedOf(f.sort, b.size, b.coat)); this.group.add(b.q.group); this.live++; } else continue; } else if (d > see * 1.15) { this.hide(b); continue; }
        b.t += dt; this.think(f, b, dt, playing); b.skip += dt; const slow = d > 110 ? 1 / 22 : d > 60 ? 1 / 45 : 0; if (b.skip >= slow) { b.q!.pose(b.skip, b.pos, b.yaw, b.sp, d < 45 ? this.world : null); b.skip = 0; } b.q!.mesh.castShadow = d < 90; if (b.q!.headMesh) b.q!.headMesh.castShadow = d < 90;
        if (b.sp > 5 && d < 50) for (const s of b.q!.steps) this.fx.puff(s, 2, { v: 1, up: 0.6, size: 0.26, a: 0.16, life: 0.5 });
        if (d < 40 && Math.random() < dt * 0.5) this.fx.mote(b.q!.at(2).add(new V(rnd(-0.5, 0.5), rnd(0, 0.5), rnd(-0.5, 0.5)).multiplyScalar(b.size)), new V(0, rnd(0.2, 0.6), 0), rnd(0.03, 0.06), 1.8, f.sort.hue);
        if (playing && p.mode === 'ground' && p.speed < 5 && !p.sitting && b.mood !== 'chay' && b.mood !== 'vuot') { const k = Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) - b.size * 0.4; if (k < best - 0.6 && Math.abs(b.pos.y - p.pos.y) < 2) { best = k + 0.6; this.near = { b, f }; } }
      }
    }
  }
  private think(f: Flock, b: Beastie, dt: number, playing: boolean) {
    const p = this.player, q = b.q!, A = q.act, S = f.sort, turtle = S.model === 'quy', to = new V().subVectors(p.pos, b.pos), dp = to.length(); let want = 0, face = b.yaw, quick = 2.4; A.graze = A.lie = A.crouch = A.rear = A.leap = A.tuck = A.beat = 0; q.joy = 0; q.look = playing && dp < S.shy * 2 && b.mood !== 'chay' && b.mood !== 'uong' ? p.pos.clone().setY(p.pos.y + 1.4) : null;
    const trek = (s: THREE.Vector3, v: number, near: number) => { const x = s.x - b.pos.x, z = s.z - b.pos.z, l = Math.hypot(x, z); if (l < near) return true; want = v * clamp(l / (near + 0.8), 0.4, 1); face = Math.atan2(x, z); return false; };
    switch (b.mood) {
      case 'an': { // gặm cỏ: cúi ăn một chốc, ngẩng lên nhìn quanh, bước vài bước rồi ăn tiếp
        const k = (b.t + b.rest) % 9; if (k < 6.2 && !(q.look && dp < S.shy * 1.3)) A.graze = S.model === 'vien' ? 0.5 : 1; else if (k > 8 && k < 8.9 && !turtle) { want = S.walk * 0.55; face = b.yaw + Math.sin(b.rest * 9) * 0.5; } if (b.t > b.wait) this.next(f, b); break;
      }
      case 'nhin': if (b.t > b.wait) this.next(f, b); else face = Math.abs(wrap(Math.atan2(to.x, to.z) - b.yaw)) > 1.1 && dp < 40 ? Math.atan2(to.x, to.z) : b.yaw; break;
      case 'nam': A.lie = 0.95; if (b.t > b.wait || (playing && dp < S.shy * 0.6)) this.next(f, b); break;
      case 'di': case 'uong': if (trek(b.spot, S.walk * (b.young ? 1.15 : 1) * (b.pos.distanceTo(f.mid) > f.plan.r ? 1.9 : 1), 0.6) || b.t > b.wait) { if (b.mood === 'uong' && b.t < b.wait) { A.graze = 1; face = Math.atan2(f.at.x + LAKE.x - b.pos.x, f.at.z + LAKE.z - b.pos.z); } else { b.mood = 'an'; b.t = 0; b.wait = rnd(8, 22); } } break;
      case 'chay': { // chạy xa khỏi chỗ giật mình, tản ra một chút, rồi dừng ngoái lại nhìn
        if (b.t < 0) { q.look = b.away; break; } const x = b.pos.x - b.away.x, z = b.pos.z - b.away.z, l = Math.hypot(x, z) || 1, hx = f.goal.x - b.pos.x, hz = f.goal.z - b.pos.z, h = Math.hypot(hx, hz) || 1, k = clamp(h / (f.plan.r * 2.2), 0, 1.2); face = Math.atan2(x / l + (hx / h) * k, z / l + (hz / h) * k) + Math.sin(b.rest * 7) * 0.35; want = S.run * (b.young ? 0.96 : 1) * (0.9 + 0.2 * Math.sin(b.rest * 3) ** 2); quick = 4.2; if (b.t > b.wait) { b.mood = 'nhin'; b.t = 0; b.wait = rnd(1.5, 4); } break;
      }
      case 'rut': A.tuck = b.t < 0 ? 0 : 1; if (b.t > b.wait && !(playing && dp < 4 && p.speed > 4)) { b.mood = 'nhin'; b.t = 0; b.wait = rnd(1, 2.5); } break;
      case 'gan': // người đứng yên đã lâu: lại gần xem thử
        if (this.still < 0.3 && dp > 4) { b.mood = 'nhin'; b.t = 0; b.wait = 2; } else if (trek(p.pos, S.walk, 1.5 + b.size * 0.55)) { q.joy = 0.4; if (b.t > b.wait) this.next(f, b); } break;
      case 'vuot': face = Math.atan2(to.x, to.z); q.joy = 1; A.graze = turtle ? 0 : 0.35; if (Math.random() < dt * 14) this.fx.mote(q.at(5).add(new V(rnd(-0.4, 0.4), rnd(-0.1, 0.4), rnd(-0.4, 0.4))), new V(0, rnd(0.4, 1), 0), 0.06, 1, S.hue); if (b.t > 2.4) this.next(f, b); break;
      case 'choi': { // con non đuổi nhau; con đuổi kịp thì chồm lên
        const o = b.pal; if (!o || b.t > b.wait || o.mood === 'chay') { b.pal = null; b.mood = 'nhin'; b.t = 0; b.wait = rnd(0.5, 2); break; } const lead = o.pal !== b || b.rest > o.rest; if (lead) { const a = b.t * 0.9 + b.rest * 6, r = 4 + b.rest * 0.6; b.spot.set(f.mid.x + Math.cos(a) * r, 0, f.mid.z + Math.sin(a * 1.3) * r); trek(b.spot, 4.6, 0.5); } else if (trek(o.pos, 5.2, 0.9 + b.size * 0.5)) A.rear = 0.8; quick = 4.6; q.joy = 0.6; break;
      }
    }
    // đi về phía mặt đang hướng: muốn đổi hướng thì quay mình, chân không trượt ngang
    b.probe -= dt; if (want > 0.2) { if (b.probe < 0) { b.probe = want > 4 ? 0.12 : 0.3; const d = 1.2 + want * 0.42; b.to = 0; if (!this.open(f, b, face, d)) for (const k of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1]) if (this.open(f, b, face + k, d)) { b.to = k; break; } else b.to = 9; } if (b.to === 9) { want = 0; if (b.mood === 'di' || b.mood === 'uong') b.wait = b.t; } else face += b.to; }
    const off = wrap(face - b.yaw), goal = want * clamp(Math.cos(off) * 1.15, want > 4 ? 0.35 : 0, 1); b.sp = mix(b.sp, goal, damp(goal > b.sp ? quick * 0.8 : quick * 1.6, dt)); if (b.sp < 0.02) b.sp = 0; const rate = turtle ? 0.7 : want > 4 ? 3.6 : 2.1; b.yaw += clamp(off * damp(want > 4 ? 7 : 3.4, dt), -rate * dt, rate * dt);
    if (b.sp > 0) { b.pos.x += Math.sin(b.yaw) * b.sp * dt; b.pos.z += Math.cos(b.yaw) * b.sp * dt; for (const o of f.all) if (o !== b && o.q) { const x = b.pos.x - o.pos.x, z = b.pos.z - o.pos.z, l = Math.hypot(x, z), m = (b.size + o.size) * 0.42; if (l < m && l > 1e-3) { const k = ((m - l) / l) * damp(6, dt); b.pos.x += x * k; b.pos.z += z * k; } } this.world.nudge(b.pos, b.size * 0.16); }
    const g = this.ground(b.pos.x, b.pos.y, b.pos.z); if (g > -50) b.pos.y = mix(b.pos.y, Math.max(turtle ? -0.15 : 0.1, g), damp(14, dt));
  }
  /** Chọn việc kế tiếp. */
  private next(f: Flock, b: Beastie) {
    b.t = 0; const p = this.player, d = b.pos.distanceTo(p.pos), away = Math.hypot(b.pos.x - f.mid.x, b.pos.z - f.mid.z), s = f.plan.sip, drink = !!s && Math.hypot(f.goal.x - f.at.x - s[0], f.goal.z - f.at.z - s[1]) < 1, r = Math.random();
    if (this.still > 4 && d < 20 && p.mode === 'ground' && r < 0.45 && !f.all.some(o => o.mood === 'gan')) { b.mood = 'gan'; b.wait = rnd(8, 16); return; }
    if (b.young && r > 0.55 && f.sort.model !== 'quy') { const o = f.all.find(o => o !== b && o.young && o.q && (o.mood === 'an' || o.mood === 'nhin' || o.mood === 'nam')); if (o) { b.mood = o.mood = 'choi'; b.pal = o; o.pal = b; o.t = 0; b.wait = o.wait = rnd(5, 9); return; } }
    if (away > f.plan.r * 0.45 || r < 0.34 || drink) { const a = rnd(0, 6.283), k = rnd(1.5, 3 + f.plan.r * 0.3); b.spot.set(f.mid.x + Math.cos(a) * k, 0, f.mid.z + Math.sin(a) * k); b.mood = 'di'; if (drink && Math.random() < 0.7) { b.mood = 'uong'; b.spot.set(f.goal.x + rnd(-4, 4), 0, f.goal.z + rnd(-4, 4)); } b.wait = rnd(14, 24); return; }
    if (r < 0.5) { b.mood = 'nam'; b.wait = rnd(12, 30); } else if (r < 0.62) { b.mood = 'nhin'; b.wait = rnd(1.5, 4); } else { b.mood = 'an'; b.wait = rnd(8, 24); }
  }
  /** Số liệu để thử. */
  get stats() { return { live: this.live, flocks: [...this.flocks].flatMap(([id, l]) => l.map(f => `${id} ${f.plan.kind} ${f.all.filter(b => b.q).length}/${f.all.length} ${f.all.map(b => b.mood).join(',')}`)) }; }
  /** Để thử: mọi con đang hiện. */
  get shown() { return [...this.flocks.values()].flat().flatMap(f => f.all.filter(b => b.q).map(b => ({ kind: f.plan.kind, ...b }))); }
}
/** Hình dùng chung với yêu thú cùng loài, chỉ gương mặt hiền đi: mắt mở tròn, không rực. */
async function tame(m: Model): Promise<QuadArt> { const a = await loadQuad(m), { shut = 0, ...g } = Object.values(SORTS).find(s => s.model === m)!.gentle; if (!a.face) return a; const F = a.face.spec; return { ...a, face: { ...a.face, spec: { ...F, ...g, pupil: g.pupil ?? F.pupil, fierce: 0, droop: Math.max(0.12, F.droop ?? 0), jaw: F.jaw && { ...F.jaw, shut: F.jaw.shut + shut, rest: shut ? 0 : F.jaw.rest } } } }; }
const breedOf = (s: Sort, size: number, coat: [number, number, number]): Breed => ({ ...BREED[s.model], ...s.breed, size, coat, walk: BREED[s.model].walk * Math.sqrt(size / BREED[s.model].size), run: BREED[s.model].run * Math.sqrt(size / BREED[s.model].size) });
