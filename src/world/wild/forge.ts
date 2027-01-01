import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBVH, type SerializedBVH } from 'three-mesh-bvh';
import { SUN_DIR } from '../../core/shading';
import { clamp, rng } from '../../core/noise';
import { read, unwrap } from '../../core/unpack';
import { Builder } from '../builder';
import { floatTop } from '../lands';
import { floating, rockGeo } from '../terrain';
import { FRONT, HEAVEN, REGION, YARDS, lay, mark, wildHeight, type Theme } from './regions';
import { glow, isleFloat, isleTop, type Isle } from './isles';
import { dress } from './isle-set';
import { dressLam, soilMap } from './lam-set';
import { lawnOf } from './lawn';
import { grassy, turfOf } from './turf';
import type { Lawn } from '../grass';
import { dapple, timber } from './kienmoc';
import { furnish, type PropName, type PropSpot, type TreeSpot } from './sites';

/** Luồng dựng nền: tính mặt đất, cất nhà, xếp khối va chạm của một miền rồi gửi về, để luồng chính lúc nào cũng rảnh mà vẽ. */
export interface Geo { pos: Float32Array; nor: Float32Array; uv?: Float32Array; lit?: Uint8Array; idx: Uint32Array | Uint16Array }
export interface Built {
  id: string; /** Mặt đất, kèm các mảnh để khuất mảnh nào thì khỏi vẽ mảnh ấy: [bắt đầu, số chỉ số, tâm x, y, z, bán kính]. */ land: Geo[]; tiles: number[][];
  /** Công trình gom theo vật liệu; `fine` là chi tiết nhỏ, chỉ hiện khi tới gần. */ build: [string, Geo][]; fine: [string, Geo][];
  props: PropSpot[]; trees: TreeSpot[]; rocks: Float32Array[]; /** Khối va chạm, và từ đỉnh nào trở đi là công trình, là tấm vô hình. */ solid: { pos: Float32Array; bvh: SerializedBVH; built: number; ghost: number } | null;
  /** Khóm hoa cỏ trên đảo lẻ, tám số một khóm, xếp theo ô (xem `isle-set.ts`), và chỗ có kỳ ngộ. */ herbs?: Float32Array; bins?: Float32Array; lawn?: Lawn; dens?: [number, number, number][]; /** Màu đất từng khu của Vạn Thú Lâm. */ soil?: ReturnType<typeof soilMap>; spot?: [number, number, number];
  /** Độ cao thô quanh miền, để vẽ bọt sóng ven bờ và bản đồ: `n` ô mỗi cạnh, `half` mét từ tâm ra mép. */ chart: { n: number; half: number; h: Float32Array };
}
export type Job = { id: string; base: string } & ({ kind: 'far' | 'near'; theme: Theme } | { kind: 'isle'; isle: Isle });

const V = THREE.Vector3;
/** Mặt đất từ một hàm độ cao, kèm nắng khuất núi và độ hõm tính sẵn ở từng đỉnh. */
function relief(half: number, cell: number, hf: (x: number, z: number) => number, cut = 5, lit0: () => number = () => mark): { geo: Geo; tiles: number[][]; n: number; H: Float32Array; M: Uint8Array } {
  const n = Math.round((half * 2) / cell) + 1, H = new Float32Array(n * n), M = new Uint8Array(n * n), full = new Int32Array(n * n).fill(-1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; H[k] = hf(i * cell - half, j * cell - half); M[k] = H[k] > -20 || H[k] < -29 ? lit0() * 255 : 0; }
  const at = (i: number, j: number) => H[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)], get = (x: number, z: number) => { const u = (x + half) / cell, v = (z + half) / cell, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return -28; const f = u - i, g = v - j, k = j * n + i; return (H[k] * (1 - f) + H[k + 1] * f) * (1 - g) + (H[k + n] * (1 - f) + H[k + n + 1] * f) * g; };
  // chỉ giữ các ô nhô khỏi mặt biển, gom theo mảnh
  const step = Math.ceil((n - 1) / cut), idx: number[] = [], tiles: number[][] = [], P: number[] = [], use = (k: number) => { if (full[k] < 0) { full[k] = P.length / 3; P.push((k % n) * cell - half, H[k], Math.floor(k / n) * cell - half); } return full[k]; };
  for (let tj = 0; tj < cut; tj++) for (let ti = 0; ti < cut; ti++) {
    const s0 = idx.length, box = new THREE.Box3(); for (let j = tj * step; j < Math.min(n - 1, (tj + 1) * step); j++) for (let i = ti * step; i < Math.min(n - 1, (ti + 1) * step); i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1; if (Math.max(H[a], H[b], H[c], H[d]) < -9 && Math.min(H[a], H[b], H[c], H[d]) > -28.5) continue; /* đáy Hải Nhãn sâu hơn đáy biển mà vẫn phô ra */ const A = use(a), B = use(b), C = use(c), D = use(d); for (const q of [A, D]) box.expandByPoint(new V(P[q * 3], P[q * 3 + 1], P[q * 3 + 2])); box.expandByPoint(new V(P[B * 3], P[B * 3 + 1], P[B * 3 + 2]));
      if (Math.abs(H[a] - H[d]) < Math.abs(H[b] - H[c])) idx.push(A, C, D, A, D, B); else idx.push(A, C, B, B, C, D);
    }
    if (idx.length > s0) { const s = box.getBoundingSphere(new THREE.Sphere()); tiles.push([s0, idx.length - s0, s.center.x, s.center.y, s.center.z, s.radius + cell]); }
  }
  const m = P.length / 3, nor = new Float32Array(m * 3), lit = new Uint8Array(m * 4), N = new V(), S = SUN_DIR, h = Math.hypot(S.x, S.z), sx = S.x / h, sz = S.z / h, rise = S.y / h, top = H.reduce((a, b) => Math.max(a, b), -28);
  for (let k = 0; k < n * n; k++) {
    const o = full[k]; if (o < 0) continue; const i = k % n, j = Math.floor(k / n), y = H[k]; N.set(at(i - 1, j) - at(i + 1, j), 2 * cell, at(i, j - 1) - at(i, j + 1)).normalize(); nor.set([N.x, N.y, N.z], o * 3);
    // đi ngược tia nắng: núi nào cao quá đường nắng thì chỗ này khuất; `long` chỉ kể núi ở xa, ngoài vùng bóng tính theo từng khung hình
    const X = i * cell - half, Z = j * cell - half; let near = 1, long = 1; for (let d = cell * 1.5; y + d * rise < top + 4 && near + long > 0; d *= d < 60 ? 1.22 : 1.09) { const e = (y + d * rise - get(X + sx * d, Z + sz * d)) / (1.5 + d * 0.035); const v = clamp(0.5 + e * 0.5, 0, 1); near = Math.min(near, v); if (d > 118) long = Math.min(long, v); }
    let c = 0; for (const e of [2, 5, 11]) c += (at(i - e, j) + at(i + e, j) + at(i, j - e) + at(i, j + e)) / 4 - y > 0 ? Math.min(1, ((at(i - e, j) + at(i + e, j) + at(i, j - e) + at(i, j + e)) / 4 - y) / (e * cell * 0.6)) : 0; // chỗ trũng thì tối dần
    lit.set([near * 255, long * 255, (1 - Math.min(0.75, c * 0.42)) * 255, M[k]], o * 4);
  }
  return { geo: { pos: new Float32Array(P), nor, lit, idx: m < 65536 ? new Uint16Array(idx) : new Uint32Array(idx) }, tiles, n, H, M };
}
const plain = (g: THREE.BufferGeometry): Geo => ({ pos: new Float32Array(g.getAttribute('position').array), nor: new Float32Array(g.getAttribute('normal').array), uv: g.getAttribute('uv') ? new Float32Array(g.getAttribute('uv').array) : undefined, idx: g.index!.array instanceof Uint16Array ? new Uint16Array(g.index!.array) : new Uint32Array(g.index!.array) });
/** Khối va chạm: gộp đất, đá, vật lớn, nhà cửa; thứ tự giữ nguyên để biết đỉnh nào thuộc thứ gì. */
function solid(land: Geo[], rocks: THREE.BufferGeometry[], built: THREE.BufferGeometry[], ghosts: THREE.BufferGeometry[]) {
  const L = [...land.map(g => ({ p: g.pos as ArrayLike<number>, i: g.idx as ArrayLike<number> })), ...[...rocks, ...built, ...ghosts].map(g => ({ p: g.getAttribute('position').array as ArrayLike<number>, i: g.index!.array as ArrayLike<number> }))], size = (l: typeof L) => l.reduce((s, q) => s + q.p.length / 3, 0);
  const pos = new Float32Array(size(L) * 3), idx = new Uint32Array(L.reduce((s, q) => s + q.i.length, 0)); let v = 0, n = 0; for (const q of L) { pos.set(q.p, v * 3); for (let i = 0; i < q.i.length; i++) idx[n + i] = q.i[i] + v; v += q.p.length / 3; n += q.i.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); const bvh = MeshBVH.serialize(new MeshBVH(g), { cloneBuffers: false }), a = size(L.slice(0, land.length + rocks.length)); return { pos, bvh, built: a, ghost: a + size(L.slice(land.length + rocks.length, land.length + rocks.length + built.length)) };
}
/** Khối va chạm đơn giản của vật lớn, đọc từ tệp `-va.bin` cạnh khối nhìn thấy; đơn vị theo cỡ 1. */
const hulls = new Map<PropName, Promise<THREE.BufferGeometry | null>>();
const hull = (base: string, p: PropName) => hulls.get(p) ?? hulls.set(p, (async () => { try { const b = await unwrap(await read(`${base}${p}-va.bin`, 'arrayBuffer')), [n, m] = new Uint32Array(b, 0, 2), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b, 8, n * 3), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, 8 + n * 12, m), 1)); return g; } catch { return null; } })()).get(p)!;
export const propMatrix = (s: PropSpot, m = new THREE.Matrix4()) => m.compose(new V(s.x, s.y, s.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(s.tilt ?? 0, s.yaw, (s.tilt ?? 0) * 0.6, 'YXZ')), new V(s.s, s.s, s.s));

const chartOf = (half: number, n: number, f: (x: number, z: number) => number) => { const h = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = f(((i + 0.5) / n * 2 - 1) * half, ((j + 0.5) / n * 2 - 1) * half); return { n, half, h }; };
const ROCK = [1, 2, 3].map(s => rockGeo(s, 3));
/** Đá tảng rải trong miền: ma trận của từng hòn, chia theo ba kiểu đá. */
function boulders(seed: number, n: number, R: number, f: (x: number, z: number) => number, ok: (x: number, y: number, z: number, sl: number) => boolean, big: number) {
  const r = rng(seed), out: THREE.Matrix4[][] = [[], [], []], q = new THREE.Quaternion(), e = new THREE.Euler(); for (let i = 0, t = 0; i < n && t < n * 30; t++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, x = Math.cos(a) * d, z = Math.sin(a) * d, y = f(x, z); if (y < -6 && y > -60) continue; const sl = Math.hypot(f(x + 2, z) - y, f(x, z + 2) - y) / 2; if (!ok(x, y, z, sl)) continue; const s = 1.4 + r() ** 2 * big; e.set((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5); out[Math.floor(r() * 3)].push(new THREE.Matrix4().compose(new V(x, y - s * 0.3, z), q.setFromEuler(e), new V(s * (0.8 + r() * 0.5), s * (0.9 + r() * 0.8), s * (0.8 + r() * 0.5)))); i++; }
  return { list: out.map(l => new Float32Array(l.flatMap(m => m.elements))), hit: out.flatMap((l, i) => l.map(m => ROCK[i].clone().applyMatrix4(m))) };
}

async function forge(j: Job): Promise<Built> {
  const none = { build: [], fine: [], props: [], trees: [], rocks: [], solid: null };
  if (j.kind === 'isle') {
    const o = j.isle, lam = o.look === 'lam', f = (x: number, z: number) => isleTop(o, x, z); let land: Geo, tiles: number[][], grid: { half: number; cell: number; n: number; H: Float32Array } | null = null;
    if (o.kind === 2) { const g = floating(isleFloat(o)); land = plain(g); g.computeBoundingSphere(); const s = g.boundingSphere!; tiles = [[0, land.idx.length, s.center.x, s.center.y, s.center.z, s.radius]]; } else { const cell = lam ? 2.5 : o.look === 'quy' || o.look === 'tung' ? 1.45 : o.R < 90 ? 1.7 : 2.1, q = relief(o.R * 1.34, cell, f, lam ? 6 : 1, () => glow); grid = { half: o.R * 1.34, cell, n: q.n, H: q.H }; land = q.geo; tiles = q.tiles; }
    const b = new Builder(), d = lam ? dressLam(b) : dress(o as Parameters<typeof dress>[0], b), soft = o.look === 'san' || o.look === 'sa' || o.look === 'bach' || o.look === 'quy', st = boulders(o.seed + 3, lam ? 210 : o.kind === 2 ? 5 : soft ? 7 : 20, o.R * 1.02, (x, z) => Math.max(-30, f(x, z)), (x, y, z, sl) => sl < 2.4 && y > -4 && glow < 0.05 && d.open.every(q => Math.hypot(q[0] - x, q[1] - z) > q[2] + 2), soft ? 3 : 5.5);
    d.stones.forEach((m, i) => { const k = i % 3, a = new Float32Array(st.list[k].length + 16); a.set(st.list[k]); a.set(m.elements, st.list[k].length); st.list[k] = a; st.hit.push(ROCK[k].clone().applyMatrix4(m)); });
    const props: THREE.BufferGeometry[] = []; for (const s of d.props) { const g = await hull(j.base, s.p); if (g) props.push(g.clone().applyMatrix4(propMatrix(s))); }
    const soil = lam ? soilMap() : undefined;
    return { id: j.id, land: [land], tiles, lawn: lawnOf(o, grid, d.open, soil), ...pack(b), props: d.props, trees: d.trees, rocks: st.list, herbs: d.herbs, bins: d.bins, dens: d.dens, soil, spot: d.spot, solid: solid([land], [...st.hit, ...props], b.colliders.filter(g => !b.ghosts.has(g)), [...b.ghosts]), chart: chartOf(o.R * 1.4, lam ? 224 : 64, (x, z) => (o.kind === 2 ? -28 : f(x, z))) };
  }
  const id = j.theme, L = REGION[id];
  if (id === 'thien') {
    const fl = HEAVEN.map(floating), land = fl.map(plain), top = (x: number, z: number) => HEAVEN.reduce((h, f) => Math.max(h, floatTop(f, x, z)), -28), chart = chartOf(L.R * 1.15, 192, top); const tiles = fl.map((g, i) => { g.computeBoundingSphere(); const s = g.boundingSphere!; return [0, land[i].idx.length, s.center.x, s.center.y, s.center.z, s.radius, i]; });
    if (j.kind === 'far') return { ...none, id: j.id, land, tiles, chart }; const b = new Builder(), d = furnish(id, b); return { ...none, id: j.id, land, tiles, ...pack(b), ...d, solid: solid(land, [], b.colliders.filter(g => !b.ghosts.has(g)), [...b.ghosts]), chart };
  }
  const f = (x: number, z: number) => wildHeight(id, x, z), chart = chartOf(L.R * 1.24, 224, f); if (j.kind === 'far') { const q = relief(L.R * 1.22, id === 'tri' || id === 'hai' ? 8 : 13, f, 3); if (id !== 'moc') return { ...none, id: j.id, land: [q.geo], tiles: q.tiles, chart }; dapple(q.geo); const w = timber(f, 3.4); return { ...none, id: j.id, land: [q.geo, w.geo], tiles: [...q.tiles, w.ball], chart }; }
  const q = relief(L.R * 1.22, L.cell, f), b = new Builder(), d = furnish(id, b), open = YARDS[id].map(y => ({ ...lay(id, y.t, y.s), r: y.r })), F = FRONT[id];
  const wood = id === 'moc' ? timber(f, 1) : null; if (wood) dapple(q.geo); const land = wood ? [q.geo, wood.geo] : [q.geo];
  const st = boulders(id.length * 77 + 3, id === 'chien' ? 150 : id === 'tri' ? 130 : id === 'hai' ? 170 : 260, L.R * 1.02, f, (x, y, z, sl) => { const t = x * F.x + z * F.z, s = z * F.x - x * F.z; return sl < 2.6 && !((id === 'huyet' || id === 'tri' || id === 'hai' || id === 'moc') && mark > 0.02) && !(id === 'tri' && t > -140 && Math.abs(s) < 300 && y > 6) && !(id === 'moc' && Math.hypot(x, z) < 74) && !(t > 0 && Math.abs(s) < 14) && open.every(p => Math.hypot(x - p.x, z - p.z) > p.r + 3) && !(id === 'minh' && y < 14 && sl < 0.3); }, id === 'chien' ? 7 : id === 'hai' ? 5 : 9);
  const props: THREE.BufferGeometry[] = []; for (const s of d.props) { const g = await hull(j.base, s.p); if (g) props.push(g.clone().applyMatrix4(propMatrix(s))); }
  const turf = grassy(id) ? turfOf(id, { half: L.R * 1.22, cell: L.cell, n: q.n, H: q.H, M: q.M }, open, (x, z) => id === 'moc' && Math.hypot(x, z) < 62) : {};
  return { id: j.id, ...turf, land, tiles: wood ? [...q.tiles, wood.ball] : q.tiles, ...pack(b), ...d, rocks: st.list, solid: solid(land, [...st.hit, ...props], b.colliders.filter(g => !b.ghosts.has(g)), [...b.ghosts]), chart };
}
const pack = (b: Builder) => ({ build: [...b.buckets].map(([k, l]): [string, Geo] => [k, plain(mergeGeometries(l, false)!)]), fine: b.fineList().map(([k, l]): [string, Geo] => [k, plain(mergeGeometries(l, false)!)]) });

/** Gửi các mảng số về theo kiểu chuyển giao, không chép lại. */
const bags = (x: unknown, out: Set<ArrayBuffer> = new Set()): Set<ArrayBuffer> => { if (ArrayBuffer.isView(x)) out.add(x.buffer as ArrayBuffer); else if (x instanceof ArrayBuffer) out.add(x); else if (x && typeof x === 'object') for (const v of Object.values(x)) bags(v, out); return out; };
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) { let line: Promise<unknown> = Promise.resolve(); self.onmessage = (e: MessageEvent<Job>) => { line = line.then(async () => { try { const r = await forge(e.data); (self as unknown as Worker).postMessage(r, [...bags(r)]); } catch (x) { (self as unknown as Worker).postMessage({ id: e.data.id, error: String(x) }); } }); }; }
declare const WorkerGlobalScope: { new (): object; prototype: object };
