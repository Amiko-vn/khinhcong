import * as THREE from 'three';
import type { Art } from '../art';
import { landMaterial, type Turf } from '../land';
import { billboards } from '../environment';
import { skyFalls } from '../water';
import { isleFloat, type Isle, type Look } from './isles';
import type { Mood } from './air';
import { zoneAt, type Zone } from './lam';
import type { soilMap } from './lam-set';
import type { Theme } from './regions';
import { rng } from '../../core/noise';

/** Mặt mũi từng kiểu đảo: đất, sắc nhà, không khí. `soil`: mượn đất của một miền ngoài khơi; không có thì dùng đất quần đảo nhuộm theo `turf`. `tone`: nhà cửa nhuộm theo miền nào. */
interface Face { soil?: Exclude<Theme, 'thien'>; turf?: Turf; tone?: Theme; air?: Mood }
const turf = (t: Partial<Turf>): Turf => ({ leaf: [0.2, 0.16, 0.06, 0], bed: [0, 0, 0, 1], grass: [1, 1, 1], rock: [1, 1, 1], sand: [0.50, 0.43, 0.30], ...t }), WHITE: [number, number, number] = [0.56, 0.50, 0.39];
export const FACE: Record<Look, Face> = {
  truc: { turf: turf({ leaf: [0.36, 0.31, 0.10, 0.5], bed: [0.7, 0, 0, 1.3], grass: [0.82, 1.02, 0.8] }), air: 'truc' },
  dao: { turf: turf({ leaf: [0.86, 0.42, 0.50, 0.85], grass: [1.05, 1.12, 0.9], sand: WHITE }), air: 'dao' },
  phong: { turf: turf({ leaf: [0.62, 0.085, 0.02, 1], bed: [0.3, 0.12, 0, 0.8], grass: [1.35, 0.95, 0.7], rock: [1.05, 0.98, 0.92] }), air: 'phong' },
  hanh: { turf: turf({ leaf: [0.82, 0.50, 0.045, 1.15], grass: [1.5, 1.2, 0.7] }), air: 'hanh' },
  thach: { turf: turf({ rock: [0.96, 1.0, 1.02], bed: [0.1, 0, 0, 1.5] }) },
  hoa: { soil: 'huyet', tone: 'huyet', air: 'hoa' },
  bang: { soil: 'bang', tone: 'bang', air: 'tuyet' },
  san: { turf: turf({ bed: [0, 0, 0.34, 0.6], sand: [0.56, 0.50, 0.38], grass: [1.1, 1.15, 0.85] }) },
  cot: { soil: 'minh', tone: 'minh', air: 'cot' },
  kiem: { turf: turf({ bed: [0, 0.62, 0, 0.35], grass: [1.15, 0.98, 0.72], rock: [0.74, 0.77, 0.84] }), tone: 'chien', air: 'kiem' },
  tich: { turf: turf({ leaf: [0.24, 0.17, 0.05, 0.4], bed: [0.42, 0.2, 0, 1.6], grass: [0.9, 1.0, 0.72] }), air: 'tich' },
  loi: { turf: turf({ bed: [0, 0, 1, 0], sand: [0.082, 0.083, 0.092], rock: [0.40, 0.41, 0.50] }), air: 'loi' },
  nguyet: { turf: turf({ sand: [0.58, 0.55, 0.47], grass: [0.92, 1.08, 0.95] }) },
  treo: { turf: turf({ grass: [0.95, 0.98, 0.8], rock: [1.06, 1.02, 0.96] }) },
  sa: { soil: 'chien', air: 'sa' },
  quy: { turf: turf({ rock: [0.52, 0.56, 0.60], bed: [0.1, 0, 0, 1.5], grass: [0.95, 1.05, 0.8] }) },
  mon: { turf: turf({ rock: [1.15, 1.04, 0.90], bed: [0.1, 0, 0, 0.9] }) },
  bach: { turf: turf({ leaf: [0.85, 0.55, 0.62, 0.3], grass: [1.15, 1.25, 0.85], sand: WHITE }), air: 'bach' },
  lam: { turf: turf({ sand: [0.36, 0.30, 0.20] }) },
  tung: { turf: turf({ rock: [1.0, 1.0, 1.05], bed: [0.3, 0, 0, 1] }) },
};
const dirt = new Map<string, THREE.Material>();
/** Đất của kiểu đảo, mỗi kiểu một chất liệu dùng chung cho mọi đảo cùng kiểu. */
export const isleLand = (art: Art, look: Look, mode: 'terrain' | 'rock') => dirt.get(look + mode) ?? dirt.set(look + mode, landMaterial(art, mode, FACE[look].turf ?? turf({}))).get(look + mode)!;
/** Đất của Vạn Thú Lâm: màu trải theo bản đồ từng khu, `at` là tâm khu đất trong thế giới. */
export const SOIL_AT = { value: new THREE.Vector2() };
export function lamLand(art: Art, m: ReturnType<typeof soilMap>) {
  const key = 'lam*', tex = (d: Uint8Array) => { const t = new THREE.DataTexture(d as Uint8Array<ArrayBuffer>, m.n, m.n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return dirt.get(key) ?? dirt.set(key, landMaterial(art, 'terrain', { ...FACE.lam.turf!, map: { leaf: tex(m.leaf), bed: tex(m.bed), grass: tex(m.grass), half: m.half, at: SOIL_AT } })).get(key)!;
}
const AIRS: Partial<Record<Zone, Mood>> = { co: 'tich', truc: 'truc', dao: 'dao', phong: 'phong', trach: 'cot', nguyen: 'bach', ho: 'bach' };
/** Không khí tại một chỗ trên đảo. */
export const airOf = (o: Isle, x: number, z: number) => (o.look === 'lam' ? AIRS[zoneAt(x, z)] : FACE[o.look].air) ?? null;
/** Mây, thác, khói riêng của đảo; toạ độ tính từ tâm đảo. */
export function isleAir(o: Isle): THREE.Object3D[] {
  const r = rng(o.seed + 5), V = THREE.Vector3, puff = (n: number, d: [number, number], y: [number, number], s: [number, number], a: [number, number]) => Array.from({ length: n }, () => { const w = r() * 6.283, e = (d[0] + Math.sqrt(r()) * (d[1] - d[0])) * o.R; return { p: new V(Math.cos(w) * e, y[0] + r() * (y[1] - y[0]), Math.sin(w) * e), s: s[0] + r() * (s[1] - s[0]), a: a[0] + r() * (a[1] - a[0]) }; });
  switch (o.look) {
    case 'treo': { const f = isleFloat(o), n = 2 + (o.seed % 2); return [skyFalls([f], Array.from({ length: n }, (_, k): [number, number, number, number] => [0, o.a + 0.9 + k * 2.1 + r() * 0.5, 5 + r() * 5, Math.min(o.h * 0.86, 120 + r() * 60)])), billboards(puff(16, [0.7, 1.35], [o.h - f.deep * 0.8, o.h - f.deep * 0.2], [14, 32], [0.16, 0.34]), 0.7)]; }
    case 'loi': return [billboards(puff(44, [0, 1.05], [o.h + 62, o.h + 92], [30, 56], [0.5, 0.85]), 0.9, '0.20, 0.22, 0.30')];
    case 'hoa': return [billboards(Array.from({ length: 26 }, (_, i) => { const t = i / 26; return { p: new V(Math.sin(i * 2.4) * (4 + t * 16) + t * 46, 6 + o.h * 0.74 + t * 105, Math.cos(i * 2.4) * (4 + t * 16) + t * 20), s: 10 + t * 30, a: 0.5 * (1 - t) + 0.05 }; }), 0.9, '0.24, 0.20, 0.20')];
    case 'tung': case 'mon': case 'thach': return [billboards(puff(o.look === 'tung' ? 20 : 12, [0.5, 1.15], [o.h * 0.34, o.h * 0.52], [14, 30], [0.14, 0.3]), 0.7)];
    case 'cot': return [billboards(puff(26, [0.1, 0.95], [5, 14], [10, 22], [0.14, 0.3]), 0.6, '0.46, 0.62, 0.55')];
    default: return [];
  }
}
