import * as THREE from 'three';
import { clamp, mix, rng, sstep } from '../core/noise';

/** Dựng cây có thân, cành, tán thật: mỗi nhánh lá là một tấm ảnh cong, xếp quanh các cụm tán. */
const V = THREE.Vector3; type V3 = THREE.Vector3;
const UP = new V(0, 1, 0), TAU = Math.PI * 2;
type Rnd = () => number;

/** Ô ảnh trong `flora.avif` (8 × 4 ô vuông): [cột, hàng, rộng, cao, mép dưới, mép trên của phần có hình]. */
export const CELLS = {
  peach0: [0, 0, 1, 1, 0, 0.82], peach1: [1, 0, 1, 1, 0, 0.92], pine0: [2, 0, 1, 1, 0, 0.78], pine1: [3, 0, 1, 1, 0, 0.79], maple0: [4, 0, 1, 1, 0, 0.68], maple1: [5, 0, 1, 1, 0, 0.77],
  leaf0: [6, 0, 1, 1, 0, 0.87], leaf1: [7, 0, 1, 1, 0, 0.82], ginkgo: [0, 1, 1, 1, 0, 0.81], bamboo0: [1, 1, 1, 1, 0, 0.99], bamboo1: [2, 1, 1, 1, 0, 0.95], fern: [3, 1, 1, 1, 0, 0.69],
  ivy: [4, 1, 1, 1, 0.19, 1], wisteria: [5, 1, 1, 1, 0.21, 1], grass: [6, 1, 1, 1, 0, 0.83], reed: [7, 1, 1, 1, 0, 0.89], willow0: [0.19, 2, 0.24, 2, 0, 1], willow1: [0.44, 2, 0.29, 2, 0, 1], willow2: [0.72, 2, 0.28, 2, 0, 1], lily0: [1, 2, 1, 1, 0, 0.83],
  lily1: [2, 2, 1, 1, 0, 0.77], daisy: [3, 2, 1, 1, 0, 0.85], violet: [4, 2, 1, 1, 0, 0.96], cosmos: [5, 2, 1, 1, 0, 0.91], azalea: [6, 2, 1, 1, 0, 0.82], peony: [7, 2, 1, 1, 0, 0.79],
  lotus: [1, 3, 1, 1, 0, 1], pad: [2, 3, 1, 1, 0.06, 0.94], peach2: [3, 3, 1, 1, 0, 0.89], pine2: [4, 3, 1, 1, 0, 0.85],
  pear: [5, 3, 1, 1, 0, 0.7], mum: [6, 3, 1, 1, 0, 0.83], lotusup: [7, 3, 1, 1, 0, 0.79],
} as const;
export type Cell = keyof typeof CELLS;
/** Phần chiều cao ô có hình; tấm lá chỉ dựng đúng phần này để đỡ vẽ chỗ trống. */
const tall = (c: Cell) => CELLS[c][5] - CELLS[c][4];
/** Góc (u0, v0, u1, v1) của ô, v0 là mép dưới ảnh; dữ liệu ảnh nạp từ trên xuống nên v tăng dần xuống dưới. */
export function rect(c: Cell): [number, number, number, number] {
  const [x, y, w, h, lo, hi] = CELLS[c], e = 0.004; return [(x + e) / 8, (y + h * (1 - lo) - (lo ? 0 : e)) / 4, (x + w - e) / 8, (y + h * (1 - hi) + e) / 4];
}
export type Bark = 0 | 1 | 2; // tùng, đào, trúc

interface Card { p: V3; d: V3; n: V3; w: number; h: number; cell: Cell; c: V3; droop: number; id: number; flip: boolean; body: V3; hang: boolean; path?: V3[] }
interface Limb { p: V3[]; r: number[]; lv: number }
export interface TreeGeo { near: THREE.BufferGeometry; mid: THREE.BufferGeometry; H: number; R: number }

const unit = (r: Rnd) => { const z = r() * 2 - 1, a = r() * TAU, k = Math.sqrt(1 - z * z); return new V(Math.cos(a) * k, z, Math.sin(a) * k); };
const between = (r: Rnd, a: number, b: number) => a + (b - a) * r();
const dirOf = (az: number, pitch: number) => new V(Math.cos(az) * Math.sin(pitch), Math.cos(pitch), Math.sin(az) * Math.sin(pitch));

class Tree {
  cards: Card[] = []; limbs: Limb[] = []; r: Rnd; bark: Bark = 1; flare = 0.5;
  /** Tâm và bán trục của cả tán, để tính chỗ khuất sáng. */
  mid = new V(); half = new V(1, 1, 1);
  /** Bản nhẹ dùng ở xa: giữ lại bao nhiêu phần tấm lá, và phóng to chúng bao nhiêu để bù độ đặc. */
  keep = 0.46; grow = 1.44;
  constructor(seed: number) { this.r = rng(seed * 7919 + 13); }

  limb(from: V3, dir: V3, len: number, r0: number, r1: number, o: { n?: number; wob?: number; up?: number; lv?: number } = {}): Limb {
    const n = o.n ?? 6, d = dir.clone().normalize(), p = [from.clone()], r = [r0], bend = unit(this.r).multiplyScalar(o.wob ?? 0.15);
    for (let i = 1; i <= n; i++) {
      if (this.r() < 0.4) bend.copy(unit(this.r)).multiplyScalar(o.wob ?? 0.15);
      d.add(bend).addScaledVector(UP, (o.up ?? 0) / n).normalize();
      p.push(p[i - 1].clone().addScaledVector(d, len / n)); r.push(mix(r0, r1, Math.pow(i / n, 0.8)));
    }
    const l = { p, r, lv: o.lv ?? 1 }; this.limbs.push(l); return l;
  }
  at(l: Limb, t: number) {
    const f = clamp(t, 0, 0.9999) * (l.p.length - 1), i = Math.floor(f), k = f - i;
    return { p: l.p[i].clone().lerp(l.p[i + 1], k), d: l.p[i + 1].clone().sub(l.p[i]).normalize(), r: mix(l.r[i], l.r[i + 1], k) };
  }
  /** Cành con mọc ra từ `l` ở vị trí t, lệch góc `ang` so với cành mẹ. */
  child(l: Limb, t: number, az: number, ang: number, len: number, k: number, r1: number, o = {}) {
    const a = this.at(l, t), s = new V().crossVectors(a.d, Math.abs(a.d.y) > 0.9 ? new V(1, 0, 0) : UP).normalize().applyAxisAngle(a.d, az);
    const r0 = a.r * k; return this.limb(a.p, a.d.clone().applyAxisAngle(s, ang), len, r0, r1, o);
  }
  card(p: V3, d: V3, n: V3, w: number, h: number, cell: Cell, c: V3, body: V3, droop = 0.12, hang = false) {
    d = d.clone().normalize(); n = n.clone().addScaledVector(d, -n.dot(d)); if (n.lengthSq() < 1e-4) n.set(0.3, 1, 0.2).addScaledVector(d, -d.y); n.normalize();
    this.cards.push({ p, d, n, w, h, cell, c, droop, id: this.r(), flip: this.r() < 0.5, body, hang });
  }
  /** Cụm tán: vỏ ngoài là những nhánh nằm xuôi mặt tán, xoay đủ hướng; xen vào đó là nhánh vươn ra làm mép tán lởm chởm tự nhiên. */
  puff(c: V3, R: number, flat: number, n: number, size: [number, number], cells: Cell[], o: { low?: number; droop?: number; out?: number } = {}) {
    const r = this.r, body = new V(R * between(r, 0.8, 1.24), R * flat * between(r, 0.85, 1.18), R * between(r, 0.8, 1.24)), twist = r() * TAU;
    for (let i = 0; i < n; i++) {
      const y = 1 - ((i + r()) / n) * (1 - (o.low ?? -0.62)), a = twist + i * 2.39996 + r() * 1.5, k = Math.sqrt(Math.max(0, 1 - y * y)), u = new V(Math.cos(a) * k, y, Math.sin(a) * k), h = between(r, ...size);
      const open = r() < (o.out ?? 0.34), t = new V().crossVectors(u, unit(r)).normalize();
      if (open) { // nhánh vươn: nghiêng so với phương toả tâm để không thành hình cầu gai
        const ang = between(r, 0.25, 1.05), d = u.clone().multiplyScalar(Math.cos(ang)).addScaledVector(t, Math.sin(ang)); d.y += 0.12;
        this.card(u.clone().multiply(body).multiplyScalar(Math.max(0.1, 1 - (h * 0.72) / R) * between(r, 0.7, 1.12)).add(c), d, unit(r), h * between(r, 0.88, 1.08), h, cells[Math.floor(r() * cells.length)], c, body, o.droop ?? 0.12);
      } else { // nhánh ốp mặt tán: mặt hoa quay ra ngoài, chiều nhánh ngẫu nhiên
        const n0 = u.clone().addScaledVector(unit(r), 0.55), d = t.clone().addScaledVector(u, between(r, -0.05, 0.42)), p = u.clone().multiply(body).multiplyScalar(between(r, 0.66, 0.98)).add(c).addScaledVector(d, -h * between(r, 0.3, 0.55));
        this.card(p, d, n0, h * between(r, 0.9, 1.12), h, cells[Math.floor(r() * cells.length)], c, body, (o.droop ?? 0.12) * 0.6);
      }
    }
  }
  bounds() {
    const b = new THREE.Box3(); for (const c of this.cards) { if (c.path) { c.path.forEach(p => b.expandByPoint(p)); continue; } b.expandByPoint(c.p); b.expandByPoint(c.p.clone().addScaledVector(c.d, c.h)); }
    b.getCenter(this.mid); b.getSize(this.half).multiplyScalar(0.5); return b;
  }
  build(H: number, R: number): TreeGeo { this.bounds(); return { near: this.mesh(false), mid: this.mesh(true), H, R }; }

  private mesh(low: boolean) {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], al: number[] = [], idx: number[] = [], v = new V(), n = new V(), s = new V(), q = new V();
    // thân và cành
    for (const l of this.limbs) {
      if (low && l.lv > 1) continue;
      const seg = low ? (l.lv ? 4 : 6) : l.lv === 0 ? 10 : l.lv === 1 ? 7 : 5, m = low ? 2 : 1, pts = l.p.filter((_, i) => i % m === 0 || i === l.p.length - 1), rad = l.r.filter((_, i) => i % m === 0 || i === l.p.length - 1);
      const t = new V(), a = new V(1, 0, 0), b = new V(), b0 = pos.length / 3; let len = 0; const wrap = Math.max(1, Math.round((l.r[0] * TAU) / 0.7));
      pts.forEach((p, i) => {
        t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(); a.addScaledVector(t, -a.dot(t)); if (a.lengthSq() < 1e-3) a.set(0, 0, 1).addScaledVector(t, -t.z); a.normalize(); b.crossVectors(t, a);
        if (i) len += p.distanceTo(pts[i - 1]);
        for (let j = 0; j <= seg; j++) {
          const an = (j / seg) * TAU, y = p.y, fl = l.lv === 0 && this.bark !== 2 ? 1 + this.flare * Math.exp(-Math.max(0, y) * 3.2) * (1 + 0.45 * Math.sin(an * 5 + 1)) : 1, R = rad[i] * fl;
          n.copy(a).multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an)); v.copy(p).addScaledVector(n, R);
          pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push((j / seg) * wrap, len / 1.4);
          al.push(l.lv === 0 ? mix(0.55, 1, sstep(0, 1.2, y)) * this.under(v) : this.under(v) * 0.9, 2 + this.bark, 0);
        }
      });
      const w = seg + 1;
      for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) { const p = b0 + i * w + j; idx.push(p, p + 1, p + w, p + 1, p + w + 1, p + w); }
    }
    // tán lá
    const NX = low ? 1 : 2, grow = low ? this.grow : 1;
    for (const c of this.cards) {
      if (low && c.id % 1 > this.keep) continue; // dây leo đánh số từ 2 trở lên, chỉ xét phần lẻ
      const path = c.path && (low ? c.path.filter((_, j) => j % 2 === 0 || j === c.path!.length - 1) : c.path), NY = path ? path.length - 1 : low ? 1 : c.droop > 0.5 ? 4 : 2; s.crossVectors(c.n, c.d).normalize(); const [u0, v0, u1, v1] = rect(c.cell), b0 = pos.length / 3, w = c.w * grow, h = c.h * grow * tall(c.cell);
      for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
        const x = (i / NX) * 2 - 1, y = j / NY;
        if (path) v.copy(path[j]).addScaledVector(s, (w * x) / 2).addScaledVector(c.n, -Math.abs(x) * w * 0.12); else { v.copy(c.p).addScaledVector(c.d, h * y - (grow - 1) * c.h * 0.4).addScaledVector(s, (w * x) / 2).addScaledVector(c.n, -Math.abs(x) * w * 0.14); v.y -= y * y * h * c.droop; }
        // pháp tuyến toả ra từ cụm và từ cả tán: ánh sáng chuyển mềm như một khối lá
        n.copy(v).sub(c.c).divide(c.body).normalize(); q.copy(v).sub(this.mid).divide(this.half).normalize(); n.multiplyScalar(0.62).addScaledVector(q, 0.4).addScaledVector(c.n, 0.22).normalize();
        pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push(mix(u0, u1, (c.flip ? 1 - i / NX : i / NX)), c.hang ? mix(v1, v0, y) : mix(v0, v1, y)); al.push(this.ao(v, c), y * 0.98, c.id);
      }
      const W = NX + 1; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const p = b0 + j * W + i; idx.push(p, p + 1, p + W, p + 1, p + W + 1, p + W); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aL', new THREE.Float32BufferAttribute(al, 3)); g.setIndex(idx);
    g.computeBoundingSphere(); return g;
  }
  private e = new V();
  /** Chỗ sâu trong tán và phía dưới tối hơn. */
  private ao(p: V3, c: Card) {
    const e = this.e.copy(p).sub(this.mid).divide(this.half), out = mix(0.34, 1, sstep(0.3, 0.95, e.length())) * mix(0.62, 1, sstep(-0.8, 0.5, e.y));
    e.copy(p).sub(c.c).divide(c.body); return clamp(out * mix(0.6, 1, sstep(0.25, 1.05, e.length())) * mix(0.62, 1, sstep(-0.9, 0.45, e.y)), 0.1, 1);
  }
  private under(p: V3) { const e = this.e.copy(p).sub(this.mid).divide(this.half); return mix(0.42, 1, sstep(0.45, 1.15, e.length())); }
}

interface Dome { trunk: [number, number]; lean: number; limbs: number; pitch: [number, number]; len: [number, number]; subs: number; subLen: [number, number]; puff: [number, number]; flat: number; cards: number; size: [number, number]; cells: Cell[]; wob?: number; up?: number; out?: number }
/** Cây tán rộng: đào, phong, long não. */
function dome(seed: number, s: Dome) {
  const t = new Tree(seed), r = t.r, tr = t.limb(new V(0, -0.6, 0), dirOf(r() * TAU, s.lean), s.trunk[0] + 0.6, s.trunk[1], s.trunk[1] * 0.72, { n: 7, wob: 0.12, up: 0.5, lv: 0 });
  const tips: V3[] = [], a0 = r() * TAU;
  for (let i = 0; i < s.limbs; i++) {
    const az = a0 + (i / s.limbs) * TAU + (r() - 0.5) * 0.7, from = t.at(tr, i === 0 ? 0.999 : between(r, 0.72, 0.98));
    const l = t.limb(from.p, dirOf(az, between(r, ...s.pitch)), between(r, ...s.len), from.r * 0.68, 0.035, { n: 7, wob: s.wob ?? 0.2, up: s.up ?? 0.5 });
    tips.push(t.at(l, 1).p);
    for (let k = 0; k < s.subs; k++) { const c = t.child(l, between(r, 0.35, 0.85), r() * TAU, between(r, 0.6, 1.1), between(r, ...s.subLen), 0.62, 0.014, { n: 4, wob: 0.22, up: 0.55, lv: 2 }); tips.push(t.at(c, 1).p); }
  }
  // cụm tán bám đầu cành; bỏ bớt cụm chồng nhau
  const pc: V3[] = []; for (const p of tips) if (pc.every(q => q.distanceTo(p) > s.puff[0] * 0.72)) pc.push(p);
  const top = pc.reduce((m, p) => Math.max(m, p.y), 0), c = pc.reduce((m, p) => m.add(p), new V()).divideScalar(pc.length); pc.push(new V(c.x, top + s.puff[0] * 0.35, c.z));
  for (const p of pc) t.puff(p, between(r, ...s.puff), s.flat, Math.round(s.cards * between(r, 0.85, 1.15)), s.size, s.cells, { out: s.out });
  let R = 0, H = 0; for (const p of pc) { R = Math.max(R, Math.hypot(p.x, p.z) + s.puff[0]); H = Math.max(H, p.y + s.puff[0] * s.flat); }
  return t.build(H, R);
}
export const peach = (seed: number) => dome(seed, { trunk: [1.5, 0.19], lean: 0.3, limbs: 5, pitch: [0.6, 1.0], len: [2.3, 3.3], subs: 3, subLen: [1.0, 1.7], puff: [0.95, 1.35], flat: 0.74, cards: 24, size: [0.92, 1.4], cells: ['peach0', 'peach1', 'peach2'], wob: 0.24, up: 0.35 });
export const pear = (seed: number) => dome(seed, { trunk: [1.9, 0.18], lean: 0.18, limbs: 5, pitch: [0.45, 0.9], len: [2.4, 3.4], subs: 3, subLen: [1.0, 1.7], puff: [0.95, 1.35], flat: 0.78, cards: 23, size: [0.92, 1.35], cells: ['pear'], wob: 0.2, up: 0.5 });
export const maple = (seed: number) => dome(seed, { trunk: [2.3, 0.17], lean: 0.16, limbs: 5, pitch: [0.65, 1.15], len: [2.5, 3.6], subs: 3, subLen: [1.0, 1.7], puff: [1.05, 1.45], flat: 0.50, cards: 21, size: [1.0, 1.5], cells: ['maple0', 'maple1'], up: 0.45, out: 0.4 });
export const camphor = (seed: number) => dome(seed, { trunk: [3.2, 0.3], lean: 0.1, limbs: 6, pitch: [0.3, 0.95], len: [3.0, 4.6], subs: 3, subLen: [1.3, 2.1], puff: [1.35, 1.85], flat: 0.78, cards: 25, size: [1.3, 1.85], cells: ['leaf0', 'leaf1'], up: 0.55 });

/** Ngân hạnh: thân thẳng, tán hình bầu dục cao. */
export function ginkgo(seed: number) {
  const t = new Tree(seed), r = t.r, H = 12.5, tr = t.limb(new V(0, -0.6, 0), new V(0.03, 1, 0.02), H - 0.6, 0.3, 0.04, { n: 12, wob: 0.045, up: 0.6, lv: 0 }), n = 17;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), a = t.at(tr, 0.22 + k * 0.74), len = mix(2.9, 0.8, Math.pow(k, 1.25)) * between(r, 0.85, 1.12);
    const l = t.limb(a.p, dirOf(i * 2.4 + r() * 0.5, mix(1.15, 0.5, k)), len, a.r * 0.5, 0.02, { n: 5, wob: 0.14, up: 0.45 }), e = t.at(l, 1).p;
    t.puff(e, mix(1.35, 0.95, k), 0.8, 18, [1.0, 1.45], ['ginkgo'], {}); if (len > 1.9) t.puff(t.at(l, 0.45).p, 0.9, 0.7, 7, [0.95, 1.3], ['ginkgo'], {});
  }
  return t.build(H + 0.6, 3.9);
}

/** Tùng Hoàng Sơn: thân uốn, từng tầng tán phẳng như mây. */
export function pine(seed: number, wild: boolean) {
  const t = new Tree(seed), r = t.r; t.bark = 0; t.flare = 0.7;
  const H = wild ? between(r, 6.2, 7.6) : between(r, 10.5, 12.5), tr = t.limb(new V(0, -0.8, 0), dirOf(r() * TAU, wild ? 0.42 : 0.12), H + 0.8, wild ? 0.27 : 0.3, 0.07, { n: 12, wob: wild ? 0.2 : 0.085, up: wild ? 0.9 : 0.6, lv: 0 });
  const n = wild ? 8 : 11, cells: Cell[] = ['pine0', 'pine1', 'pine2'], pad = (c: V3, R: number, m: number) => {
    const body = new V(R, R * 0.42, R);
    for (let i = 0; i < m; i++) { // xoè ngang thành một tầng
      const a = (i / m) * TAU * (m > 9 ? 2 : 1) + r() * 0.5, inner = i % 3 === 0, h = between(r, 1.0, 1.4), d = new V(Math.cos(a), between(r, 0.08, 0.42), Math.sin(a)).normalize();
      const b = c.clone().addScaledVector(d, R * (inner ? 0.02 : between(r, 0.2, 0.5)) - 0.12); b.y += (r() - 0.3) * 0.24;
      t.card(b, d, new V(-d.x * 0.35, 1, -d.z * 0.35).addScaledVector(unit(r), 0.3), h * 1.02, h, cells[Math.floor(r() * 3)], c, body, 0.1);
    }
    for (let i = 0; i < Math.round(m * 0.45); i++) { const a = r() * TAU, d = new V(Math.cos(a) * 0.75, between(r, 0.7, 1.2), Math.sin(a) * 0.75).normalize(), h = between(r, 0.75, 1.05); t.card(c.clone().addScaledVector(new V(d.x, 0, d.z), R * 0.4 * r()), d, new V(-d.x, 0.6, -d.z), h, h, cells[Math.floor(r() * 3)], c, body, 0.05); }
  };
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), a = t.at(tr, mix(wild ? 0.42 : 0.38, 0.94, k)), len = (wild ? mix(3.3, 1.1, k) : mix(3.1, 0.9, k)) * between(r, 0.8, 1.2);
    const l = t.limb(a.p, dirOf(i * 2.4 + r() * 0.7, between(r, 1.25, 1.6)), len, a.r * 0.55, 0.03, { n: 6, wob: 0.13, up: 0.18 });
    pad(t.at(l, 0.96).p, between(r, 0.95, 1.25), 11); if (len > 2) { pad(t.at(l, 0.55).p.addScaledVector(unit(r), 0.45), between(r, 0.75, 1.0), 8); }
    if (len > 2.6) { const c = t.child(l, 0.5, r() * TAU, 0.8, 1.2, 0.6, 0.02, { n: 3, lv: 2 }); pad(t.at(c, 1).p, 0.85, 8); }
  }
  pad(t.at(tr, 1).p, 1.05, 13); return t.build(H + 0.7, wild ? 3.6 : 3.3);
}

/** Khóm trúc: nhiều thân mảnh, ngọn cong, lá rủ. */
export function bamboo(seed: number) {
  const t = new Tree(seed), r = t.r; t.bark = 2; const n = 11; let H = 0;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, d = 0.25 + Math.sqrt(i / n) * 1.25, h = between(r, 7.5, 11), az = a + (r() - 0.5), l = t.limb(new V(Math.cos(a) * d, -0.5, Math.sin(a) * d), dirOf(az, between(r, 0.04, 0.13)), h, 0.05, 0.012, { n: 12, wob: 0.03, up: -0.18, lv: 0 });
    // ngọn trúc võng theo sức nặng của lá
    l.p.forEach((p, j) => { const k = Math.pow(j / 12, 3) * 1.5; p.x += Math.cos(az) * k; p.z += Math.sin(az) * k; p.y -= k * 0.5; }); H = Math.max(H, l.p[12].y);
    for (let j = 0; j < 17; j++) {
      const k = mix(0.36, 1, j / 16), q = t.at(l, k), b = r() * TAU, dd = new V(Math.cos(b), between(r, -0.15, 0.5), Math.sin(b)).normalize(), hh = between(r, 0.95, 1.4) * mix(1.05, 0.8, k);
      t.card(q.p.clone(), dd, new V(0, 1, 0).addScaledVector(unit(r), 0.5), hh * 0.95, hh, r() < 0.5 ? 'bamboo0' : 'bamboo1', q.p.clone().addScaledVector(UP, -0.4), new V(1.1, 1.3, 1.1), 0.42);
    }
  }
  return t.build(H, 2.6);
}

/** Liễu: mỗi cành lớn vươn cao rồi toả một chùm tơ rủ xuống như vòi nước; các chùm cao thấp khác nhau nên tán so le tự nhiên. */
export function willow(seed: number) {
  const t = new Tree(seed), r = t.r, a0 = r() * TAU, S: Cell[] = ['willow0', 'willow1', 'willow1', 'willow2'], N = 8, tr = t.limb(new V(0, -0.6, 0), dirOf(a0, 0.28), 3.6, 0.40, 0.28, { n: 7, wob: 0.18, up: 0.7, lv: 0 }); let top = 0;
  for (let i = 0; i < N; i++) {
    const lead = i === 0, a = a0 + 2.8 + (i / N) * TAU + (r() - 0.5) * 0.6, s = t.at(tr, lead ? 0.999 : between(r, 0.62, 0.98)), out = lead ? 0.8 : between(r, 1.5, 3.2), up = lead ? between(r, 3.3, 4.0) : between(r, 1.2, 3.2), D = new V(Math.cos(a), 0, Math.sin(a));
    const e = s.p.clone().addScaledVector(D, out).add(new V(0, up, 0)), q = (f: number, k: number) => s.p.clone().lerp(e, f).add(new V(0, up * k, 0)).addScaledVector(D, -out * k * 0.6), l = { p: [s.p, q(0.25, 0.10), q(0.5, 0.17), q(0.76, 0.13), e], r: [s.r * 0.62, s.r * 0.48, s.r * 0.33, s.r * 0.19, 0.022], lv: 1 }; t.limbs.push(l); top = Math.max(top, e.y);
    const R = lead ? 1.9 : between(r, 1.2, 1.95), low = between(r, 0.4, 2.6), c = e.clone().add(new V(0, -R * 0.8, 0)), body = new V(R * 1.2, R * 1.5, R * 1.2);
    for (let k = 0, K = lead ? 30 : 25; k < K; k++) {
      const f = t.at(l, 1 - Math.pow(r(), 1.6) * 0.42).p, b = lead ? r() * TAU : a + (r() + r() + r() - 1.5) * 2.1, o = R * between(r, 0.3, 1.12), rise = o * between(r, 0.10, 0.34), y0 = f.y - 0.05, y1 = Math.max(0.2, low + (r() - 0.5) * 2.6), L = Math.max(1.4, y0 + rise - y1), sw = between(r, -0.05, 0.10) * L, bow = between(r, -0.3, 0.3), P: V3[] = [];
      for (let j = 0; j <= 7; j++) { const u = j / 7, x = o * (1 - Math.pow(1 - u, 3.0)) + sw * u * u, b1 = b + bow * u; P.push(new V(f.x + Math.cos(b1) * x, y0 + rise * Math.sin(Math.min(1, u * 5.5) * 1.5708) - L * Math.pow(Math.max(0, (u - 0.07) / 0.93), 1.22), f.z + Math.sin(b1) * x)); }
      let len = 0; for (let j = 1; j < P.length; j++) len += P[j].distanceTo(P[j - 1]); const w = Math.floor(r() * 4);
      t.cards.push({ p: P[0], d: new V(0, -1, 0), n: new V(Math.cos(b), 0.25, Math.sin(b)).addScaledVector(unit(r), 0.7).normalize(), w: Math.min(1.05, len * [0.12, 0.145, 0.145, 0.14][w] * 1.1), h: len, cell: S[w], c, droop: 0, id: r(), flip: r() < 0.5, body, hang: true, path: P });
    }
  }
  return t.build(top + 0.3, 4.4);
}

/** Dây leo: men theo mặt cắt `prof` (từ nóc ra mép mái) rồi buông thẳng xuống `drop` mét. */
export function vine(seed: number, cells: Cell[], prof: [number, number][], drop: [number, number], n: number, wide: number, sides: number[]) {
  const t = new Tree(seed), r = t.r, edge = prof[prof.length - 1], c = new V(0, edge[1] + 0.2, 0), body = new V(wide * 0.6, 1.3, edge[0] * 0.9);
  for (const s of sides) for (let i = 0; i < n; i++) {
    const x = ((i + r()) / n - 0.5) * wide, mid = 1 - Math.abs(x) / wide, L = between(r, ...drop) * (0.45 + 0.8 * mid), k = r() * (prof.length - 1.01), i0 = Math.floor(k), f = k - i0, at = (a: [number, number]) => new V(x + (r() - 0.5) * 0.1, a[1] + 0.05 + r() * 0.05, s * (a[0] + 0.03 + r() * 0.12)), P = [at([mix(prof[i0][0], prof[i0 + 1][0], f), mix(prof[i0][1], prof[i0 + 1][1], f)]), ...prof.slice(i0 + 1).map(at)], e = P[P.length - 1];
    for (let j = 1; j <= 3; j++) P.push(new V(e.x + (r() - 0.5) * 0.08, e.y - (L * j) / 3, e.z - s * 0.05 * j)); let len = 0; for (let j = 1; j < P.length; j++) len += P[j].distanceTo(P[j - 1]);
    t.cards.push({ p: P[0], d: new V(0, -1, 0), n: new V((r() - 0.5) * 0.9, 0.3, s).normalize(), w: len * between(r, 0.72, 0.95), h: len, cell: cells[Math.floor(r() * cells.length)], c, droop: 0, id: 2 + r(), flip: r() < 0.5, body, hang: true, path: P });
  }
  return t.build(edge[1] + 0.5, wide * 0.6);
}

/** Bụi hoa: nhiều chùm tròn tựa vào nhau. Mỗi chùm có hai tấm đứng bắt chéo làm lõi, vòng ngoài là các tấm uốn theo mặt vòm, nên nhìn ngang hay từ trên xuống hoa đều không bị kéo méo. */
export function blossom(seed: number, cell: Cell, n: number, size: [number, number], sprig: Cell) {
  const t = new Tree(seed), r = t.r; t.keep = 0.5; t.grow = 1.1;
  const clump = (x: number, y: number, z: number, R: number) => {
    const c = new V(x, y + R * 0.62, z), body = new V(R, R * 0.95, R), a0 = r() * TAU, S = R * 1.95, put = (p: V3, d: V3, nn: V3, k: number, id: number) => t.cards.push({ p, d: d.normalize(), n: nn.addScaledVector(d, -nn.dot(d)).normalize(), w: S * k, h: S * k, cell, c, droop: 0, id, flip: r() < 0.5, body, hang: false });
    for (let i = 0; i < 2; i++) { const a = a0 + i * 1.571 + (r() - 0.5) * 0.4; put(new V(x, y - 0.02, z), new V((r() - 0.5) * 0.16, 1, (r() - 0.5) * 0.16), new V(Math.cos(a), 0, Math.sin(a)), 0.88, 0.1 + 0.2 * i); }
    // vòng ngoài uốn theo mặt vòm; chiều dài đường uốn bằng đúng chiều cao ảnh nên hoa giữ nguyên dáng
    const m = 5; for (let i = 0; i < m; i++) {
      const a = a0 + 0.6 + ((i + (r() - 0.5) * 0.35) / m) * TAU, o = new V(Math.cos(a), 0, Math.sin(a)), k = R * between(r, 0.86, 1.06), P = [[0.97, -0.08], [1.0, 0.42], [0.74, 0.93], [0.16, 1.26]].map(([u, v]) => new V(x + o.x * u * k, y + v * k, z + o.z * u * k));
      put(P[0], new V(0, 1, 0).addScaledVector(o, -0.55), o.clone().setY(0.55), between(r, 0.86, 0.96), i % 2 ? 0.44 : 0.7); t.cards[t.cards.length - 1].path = P;
    }
  };
  clump(0, 0.24, 0, size[1]); const a1 = r() * TAU;
  for (let i = 0; i < n; i++) { const a = a1 + ((i + (r() - 0.5) * 0.4) / n) * TAU, d = between(r, 0.5, 0.78); clump(Math.cos(a) * d, between(r, -0.04, 0.12), Math.sin(a) * d, between(r, ...size)); }
  // vài nhánh lá xanh thò ra ở chân bụi
  for (let i = 0; i < 6; i++) { const a = r() * TAU, o = new V(Math.cos(a), 0, Math.sin(a)); t.card(o.clone().multiplyScalar(0.55).setY(0.02), o.clone().multiplyScalar(0.8).setY(0.6), new V(-o.x * 0.5, 1, -o.z * 0.5), 0.5, between(r, 0.5, 0.75), sprig, new V(0, 0.2, 0), new V(1, 0.7, 1), 0.18); }
  return t.build(1.35, 1.15);
}

/** Bụi lá xanh. */
export function shrub(seed: number, cells: Cell[]) {
  const t = new Tree(seed), r = t.r, n = 4;
  for (let i = 0; i < n; i++) { const a = r() * TAU, d = i ? between(r, 0.45, 0.85) : 0; t.puff(new V(Math.cos(a) * d, i ? between(r, 0.32, 0.5) : 0.62, Math.sin(a) * d), i ? between(r, 0.42, 0.6) : 0.7, 0.8, i ? 9 : 14, [0.55, 0.85], cells, { low: -0.25 }); }
  t.limb(new V(0, -0.3, 0), UP, 0.8, 0.04, 0.02, { n: 2, lv: 1 }); return t.build(1.35, 1.2);
}
