import * as THREE from 'three';
import { close, NearShade, type Sitter } from './shade';
import { FACE_READ, FACE_VARY, flesh } from './flesh';
import { bytes, colour, frame, relief } from '../core/files';
import { ripen, stage } from '../core/larder';
import { Body, type Motion } from './body';
import { NECK, SKIRT, type Rest } from './frame';
import { CUTS, type Skull } from './coif';
import { limbs, Rack, SKIN } from './skin';
import { bands, jade, Loom, pattern, silk, veiled } from './robe';
import { BONES, FORE, HIP, UPPER } from './frame';
import { girdle, girth } from './hull';
import { groom } from './salon';
import { BREEZE, silkHair } from './tress';
import { rump, type Garb } from './garb';

const V = THREE.Vector3, M = new THREE.Matrix4(), S = new THREE.Sphere(), F = new THREE.Frustum(), P = new THREE.Matrix4();
/** Một kiểu người: thân và đầu là hai tệp riêng, đầu có ảnh riêng cho mặt được nét. */
export interface Look { rest: Rest; /** Tệp thân (`.bin`, `.avif`, `-n.avif`). */ body: string; /** Ảnh màu riêng khi mượn thân của người khác. */ paint?: string; /** Ảnh vân nổi dùng chung của người khác. */ fold?: string; head: string; /** Đầu đặt ở đâu, kiểu tóc nào. */ crest: Skull; /** Tà trong, lụa mỏng: nắng xuyên qua nhiều hay ít. */ thin?: number; /** Nhiều người mặc chung kiểu áo này: mỗi người một sắc hơi khác. */ many?: boolean; /** Nhân vào màu bàn tay cho khớp màu da mặt. */ skin?: [number, number, number]; /** Số đo tà áo may rời, và ảnh của nó. */ garb?: Garb; gown?: string; /** Cao thấp so với khung xương gốc. */ size?: number }
/** Một người đang có mặt. Ai lái thì lái `m`; đoàn người tự cho thân cử động và vẽ. */
export interface Actor {
  kind: number; body: Body; m: Motion; seed: number; tint: number; blink: number; wait: number; hide: boolean; /** Đổi ánh nhìn thì hay chớp mắt: đặt lên 1. */ wink: number;
  /** Lần tính trước cách đây bao lâu; người ở xa thì vài khung mới tính một lần. */ owe: number; /** Cách máy quay bao xa, và có đang trong khung nhìn không. */ d: number; seen: boolean; /** Hàng của người này trong bảng xương khung hình này (-1: không có), và có ai đang mượn dáng không. */ row: number; lent: boolean; /** Người mượn dáng gần nhất cách máy quay bao xa. */ lend: number; /** Hàng trong tấm tà áo may rời khung hình này (-1: đang mặc váy may liền). */ sewn: number;
}
/** Người đứng xem ở xa: mượn nguyên dáng của một người có thật, xoay đi `turn` radian rồi đặt ở `p`. Đông mấy cũng không tốn công tính xương. */
export interface Echo { of: Actor; p: THREE.Vector3; turn: number; size: number; tint: number; seed: number }
export const actor = (kind: number, body: Body, m: Motion, seed: number): Actor => ({ kind, body, m, seed, tint: Math.sin(seed * 91.7) * 0.5 + 0.5, blink: 0, wait: 1 + (seed * 7) % 3, hide: false, wink: 0, owe: 0, d: 0, seen: true, row: -1, lent: false, lend: 1e9, sewn: -1 });

type Mesh = { p: Float32Array; n: Int8Array; uv: Uint16Array; x: Uint8Array; y: Uint8Array; b: Uint8Array; h: Uint8Array; i: Uint16Array };
/** Các mức chi tiết nằm nối nhau trong một tệp, mức đầu mịn nhất: số đỉnh, số chỉ số, hộp; vị trí (16 bit, số thứ tư: độ mỏng của vải và mức độ là lớp trong), pháp tuyến, uv, bốn khúc xương và sức nặng, chỉ số tam giác. */
async function levels(f: string): Promise<Mesh[]> {
  const b = await bytes(f), out: Mesh[] = []; let o = 0;
  while (o < b.byteLength) {
    const [n, m] = new Uint32Array(b, o, 2), box = new Float32Array(b, o + 8, 6); o += 32; const Q = new Uint16Array(b, o, n * 4); o += n * 8; const N = new Int8Array(b, o, n * 4); o += n * 4; const uv = new Uint16Array(b, o, n * 2); o += n * 4; const bo = new Uint8Array(b, o, n * 4); o += n * 4; const h = new Uint8Array(b, o, n * 4); o += n * 4; const i = new Uint16Array(b, o, m); o += (m * 2 + 3) & ~3;
    const p = new Float32Array(n * 3), x = new Uint8Array(n), y = new Uint8Array(n); for (let k = 0; k < n; k++) { for (let c = 0; c < 3; c++) p[k * 3 + c] = box[c] + (Q[k * 4 + c] / 65535) * box[c + 3]; x[k] = Q[k * 4 + 3] >> 8; y[k] = Q[k * 4 + 3] & 255; } out.push({ p, n: N, uv, x, y, b: bo, h, i });
  }
  return out;
}
/** Thân và đầu gộp thành một khối; `aX`: độ mỏng, 1 nếu là phần đầu (lấy ảnh khác), mức độ là lớp trong. */
function join(a: Mesh, b: Mesh) {
  const g = new THREE.BufferGeometry(), na = a.p.length / 3, nb = b.p.length / 3, both = <T extends Float32Array | Int8Array | Uint16Array | Uint8Array>(x: T, y: T): T => { const r = new (x.constructor as new (n: number) => T)(x.length + y.length); r.set(x); r.set(y, x.length); return r; };
  const X = new Uint8Array((na + nb) * 4); for (let i = 0; i < na; i++) { X[i * 4] = a.x[i]; X[i * 4 + 2] = a.y[i]; } for (let i = 0; i < nb; i++) { X[(na + i) * 4] = b.x[i]; X[(na + i) * 4 + 1] = 255; } const I = na + nb > 65535 ? new Uint32Array(a.i.length + b.i.length) : new Uint16Array(a.i.length + b.i.length); I.set(a.i); for (let i = 0; i < b.i.length; i++) I[a.i.length + i] = b.i[i] + na;
  g.setAttribute('position', new THREE.BufferAttribute(both(a.p, b.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(both(a.n, b.n), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(both(a.uv, b.uv), 2, true)); g.setAttribute('aX', new THREE.BufferAttribute(X, 4, true)); g.setAttribute('aBone', new THREE.BufferAttribute(both(a.b, b.b), 4)); g.setAttribute('aHold', new THREE.BufferAttribute(both(a.h, b.h), 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
}
/** Xa hơn mỗi mức này (mét) thì đổi sang khối thưa hơn; quá mức cuối thì thôi vẽ. */
export const FAR = [14, 55, 420];
/** Người đứng xem thì chỉ lại gần cỡ này mới vẽ khối vừa. */
const CROWD = 18, UP = new V(0, 1, 0), Q = new THREE.Quaternion(), Z = new V();
const VARY = `varying vec3 vRest; varying vec4 vWear; varying float vHand; ${FACE_VARY}`, none = () => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t; };
interface Kind { look: Look; lod: THREE.InstancedMesh[]; /** Tà áo: gần, xa. */ robe: THREE.InstancedMesh[]; /** Tóc dài: gần, xa. */ hair: THREE.InstancedMesh[]; /** Dây ngọc ở đai, chỉ vẽ lúc đứng gần. */ cord: THREE.InstancedMesh | null; /** Chu vi thân ở dáng gốc. */ girth: Float32Array | null; /** Bề dày ống tay áo. */ thick: Float32Array | null; ready: boolean; asked: boolean }
/** Bao nhiêu người được mặc tà áo may rời cùng lúc, ai gần hơn thì được trước; xa hơn `NEAR` mét thì đổi sang khối thưa có váy may liền. */
const WORN = 24, CLOTHS = WORN + 16, NEAR = 42, /** Màu tóc đen của nhân vật chính, đơn vị tuyến tính. */ INK = [0.0590, 0.0540, 0.0506] as const;

/** Màu chân tóc mai tô trên da; số thứ tư: 1 là nam, 0,5 là nữ, 0 là không có. */
const mai = (l: Look) => { const cut = CUTS[l.crest.cut] as { burns?: boolean }, h = l.garb?.hair ? new THREE.Color().setRGB(...l.garb.hair, THREE.SRGBColorSpace).toArray() : INK; return new THREE.Vector4(h[0] * 0.42, h[1] * 0.42, h[2] * 0.42, l.garb && cut.burns ? 1 : 0); };

/** Vẽ mọi người có khung xương: mỗi kiểu người một khối dùng chung, dáng từng người đọc trong bảng xương. */
export class Cast {
  readonly group = new THREE.Group(); readonly kinds: Kind[]; readonly rack: Rack; /** Người đứng xem. */ echoes: Echo[] = []; private loom = new Loom(WORN); private files = new Map<string, Promise<unknown>>(); private busy = false; private line: number[] = []; private shade = new NearShade(); private sitters: Sitter[] = [];
  constructor(looks: Look[], readonly max = 40) { this.rack = new Rack(max); this.kinds = looks.map(look => ({ look, lod: [], robe: [], hair: [], cord: null, girth: null, thick: null, ready: false, asked: false })); this.group.add(this.chip(looks[0])); }
  private once<T>(f: string, g: () => Promise<T>) { let p = this.files.get(f) as Promise<T> | undefined; if (!p) this.files.set(f, p = g()); return p; }
  get idle() { return !this.busy; }
  /** Tải một kiểu người; dịch và vẽ nháp xong mới cho hiện. Hỏng thì bỏ qua. */
  async fetch(i: number) {
    const k = this.kinds[i], { body, head, paint = body, fold = body } = k.look; if (k.asked) return; k.asked = this.busy = true;
    try {
      const mesh = (f: string) => this.once(`${f}.bin`, () => levels(`${f}.bin`)), pic = (f: string) => this.once<THREE.Texture>(`${f}.avif`, () => colour(`${f}.avif`)), bump = (f: string) => this.once<THREE.Texture>(`${f}-n.avif`, () => relief(`${f}-n.avif`)), [a, b, map, nor, map2] = await Promise.all([mesh(body), mesh(head), pic(paint), bump(fold), pic(head)]);
      if (k.look.garb) { k.girth = girth(a[0], k.look.garb.tie[3], k.look.garb.edge); k.thick = girdle(a[0], k.look.rest.soft); } const [m, d] = this.dress(k.look, map, nor, map2), tmp = new THREE.Group();
      for (const [j, q] of a.entries()) { await frame(); const g = join(q, b[Math.min(j, b.length - 1)]); g.setAttribute('iSelf', new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4).setUsage(THREE.DynamicDrawUsage)); const o = new THREE.InstancedMesh(g, m, this.max); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = j < 2; o.receiveShadow = j < 2; o.customDepthMaterial = d; o.count = 1; o.setMatrixAt(0, M.makeTranslation(0, -900, 0)); tmp.add(o); k.lod.push(o); }
      await frame(); if (k.look.garb) { const g = k.look.garb, [c, cd] = silk(this.loom, await pic(k.look.gown ?? 'hero/gown'), g.inner, k.look.thin ?? 0.8, g.sash, !!g.flow, g.tay); close(c); const J = k.look.rest.j, span = g.tay ? Math.hypot(...J[FORE].map((x, e) => x - J[UPPER][e])) - g.tay.from + g.tay.to : 0; k.robe = [1, 0.55].map(f => { const q = pattern(g.pleat, f, veiled(g), bands(g), !!g.flow, g.tay, span); q.setAttribute('iSelf', new THREE.InstancedBufferAttribute(new Float32Array(CLOTHS * 4), 4).setUsage(THREE.DynamicDrawUsage)); const o = new THREE.InstancedMesh(q, c, CLOTHS); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.customDepthMaterial = cd; o.count = 1; o.setMatrixAt(0, M.makeTranslation(0, -900, 0)); tmp.add(o); return o; }); if (g.jade) { const [q, c] = jade(this.loom, g.jade); close(c); q.setAttribute('iSelf', k.robe[0].geometry.getAttribute('iSelf')); const o = (k.cord = new THREE.InstancedMesh(q, c, CLOTHS)); o.instanceMatrix = k.robe[0].instanceMatrix; o.frustumCulled = false; o.receiveShadow = true; o.count = 1; tmp.add(o); } }
      if (k.look.garb) { const g = k.look.garb, l = k.look, [c, cd] = silkHair({ ...limbs(l.rest), uBones: { value: this.rack.tex } }, g.hair ? new THREE.Color().setRGB(...g.hair, THREE.SRGBColorSpace).toArray() as [number, number, number] : INK); close(c); await frame(); /* mão trâm dải lụa không phải là đầu: tóc không được vòng ra ngoài chúng */ const solid = (m: Mesh, i = m.i) => ({ p: m.p, b: m.b, h: m.h, i }), tufts = await groom({ crest: l.crest, rest: l.rest, belt: g.edge, skirt: g.flow && Array.from({ length: 70 }, (_, i) => rump(g)(g.edge - i * 0.01)), soft: !!g.hips, seed: i, body: solid(a[0]), head: solid(b[0], b[0].i.filter((_, t, I) => b[0].x[I[t - (t % 3)]] < 128)) }); for (const [j, q] of tufts.entries()) { await frame(); q.setAttribute('iSelf', k.lod[j].geometry.getAttribute('iSelf')); const o = new THREE.InstancedMesh(q, c, this.max); o.instanceMatrix = k.lod[j].instanceMatrix; o.frustumCulled = false; o.castShadow = !j; o.receiveShadow = true; o.customDepthMaterial = cd; o.count = 1; tmp.add(o); k.hair.push(o); }
        if (k.lod[2]) { /* đứng thật xa vẫn đúng kiểu tóc, màu tóc từng người: dùng lại khối tóc thưa */ const src = k.hair[1].geometry, q = new THREE.BufferGeometry(); for (const n of Object.keys(src.attributes)) if (n !== 'iSelf') q.setAttribute(n, src.getAttribute(n)); q.setIndex(src.index); q.setAttribute('iSelf', k.lod[2].geometry.getAttribute('iSelf')); const o = new THREE.InstancedMesh(q, c, this.max); o.instanceMatrix = k.lod[2].instanceMatrix; o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; o.count = 1; tmp.add(o); k.hair.push(o); } }
      if (stage.kit) this.shade.open(stage.kit.r); await ripen(tmp); if (stage.kit) this.shade.warm(stage.kit.r, [k.lod[0], ...k.hair.slice(0, 1)], k.robe.slice(0, 1)); for (const o of [...k.lod, ...k.robe, ...k.hair, ...(k.cord ? [k.cord] : [])]) { o.count = 0; this.group.add(o); } k.ready = true;
    } catch (e) { console.warn(`Không tải được hình ${body}`, e); } this.busy = false;
  }
  private dress(l: Look, map: THREE.Texture, nor: THREE.Texture, map2: THREE.Texture): [THREE.Material, THREE.Material] {
    const r = l.rest, own = limbs(r), u = { ...own, uBones: { value: this.rack.tex }, uMap2: { value: map2 }, uNeck: { value: r.j[NECK][1] + 0.055 }, uFront: { value: r.front }, uThin: { value: l.thin ?? 0.8 }, uMany: { value: l.many ? 1 : 0 }, uTan: { value: new V(...(l.skin ?? [1, 1, 1])) }, uMai: { value: mai(l) }, uSkull: { value: new THREE.Vector4(l.crest.k, l.crest.y, l.crest.z, l.crest.w) }, uVay: { value: l.garb && veiled(l.garb) ? 1 : 0 } };
    const m = new THREE.MeshStandardMaterial({ map, normalMap: nor, roughness: 0.76, metalness: 0, envMapIntensity: 0.92 }); m.onBeforeCompile = (q: any) => {
      Object.assign(q.uniforms, u); q.vertexShader = q.vertexShader.replace('void main() {', `${SKIN}\nattribute vec4 aX; uniform float uVay; ${VARY}\nvoid main() {`)
        .replace('#include <beginnormal_vertex>', `bones(); vec3 objectNormal = normalize(way(normal)), putAt = put(position); float pad = step(0.995, aX.x) * (1.0 - aX.y); if (pad < 0.5) cover(putAt, objectNormal, position); yieldTo(putAt); vRest = position; vWear = vec4(aX.x * (1.0 - pad), aX.y, iSelf.y, iSelf.z); ${FACE_READ} vHand = 0.0; for (int i = 0; i < 4; i++) { float k = floor(aBone[i] + 0.5); if (k == 11.0 || k == 12.0 || (k > 18.0 && k < 25.0)) vHand += aHold[i]; }`).replace('#include <begin_vertex>', 'vec3 transformed = putAt;')
        // lớp vải trong so chiều sâu như thể nằm lùi vào vài phân, nên vải gập lại cũng không lòi qua lớp ngoài; mặt trong tà váy (`inn`), tấm lót trong váy (`pad`) và quần từ gối trở lên thì lùi sâu hơn hẳn; giày nhấc khỏi đất (`giay`) cũng lùi, gót co về sau không thò qua tà váy
        .replace('#include <project_vertex>', `#include <project_vertex>\nfloat inn = step(${SKIRT - 0.5}, aBone[0]) * smoothstep(0.0, -0.35, dot(normal.xz, normalize(position.xz + 1e-4))); float quan = uVay * step(12.5, aBone[0]) * step(aBone[0], 18.5) * smoothstep(0.052, 0.085, position.y); float giay = uVay * step(16.5, aBone[0]) * step(aBone[0], 18.5) * smoothstep(0.03, 0.10, transformed.y); if (max(max(aX.z, inn), max(quan, giay)) > 0.0) { float leg = step(12.5, aBone[0]) * step(aBone[0], 18.5); vec4 k = projectionMatrix * (mvPosition - vec4(0.0, 0.0, max(mix(0.016, 0.032, smoothstep(0.20, 0.32, abs(position.x))) * aX.z, max(max(pad * 0.14, inn * 0.06), max(leg * 0.07 * smoothstep(0.38, 0.48, position.y), max(giay * 0.09, quan * 0.15)))), 0.0)); gl_Position.z = k.z / k.w * gl_Position.w; }`);
      flesh(q);
    }; m.customProgramCacheKey = () => 'nguoi-khop';
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = (q: any) => { Object.assign(q.uniforms, own, { uBones: u.uBones }); q.vertexShader = q.vertexShader.replace('void main() {', `${SKIN}\nvoid main() {`).replace('#include <begin_vertex>', 'bones(); vec3 transformed = put(position), wayAt = vec3(0.0, 1.0, 0.0); cover(transformed, wayAt, position); yieldTo(transformed);'); }; d.customProgramCacheKey = () => 'nguoi-khop-bong';
    return [close(m), d];
  }
  /** Mảnh tí hon may cùng thứ vải với người, luôn ẩn: lúc nạp game cho vẽ thử một lần để dịch sẵn chương trình vẽ. */
  private chip(l: Look) {
    const [m, d] = this.dress(l, none(), none(), none()), g = new THREE.PlaneGeometry(0.001, 0.001); for (const n of ['aX', 'aBone', 'aHold']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(16), 4)); g.setAttribute('iSelf', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    const o = new THREE.InstancedMesh(g, m, 1); o.setMatrixAt(0, M.makeTranslation(0, -900, 0)); o.castShadow = o.receiveShadow = true; o.customDepthMaterial = d; o.frustumCulled = o.visible = false; return o;
  }
  /** Ngay trước khi vẽ cảnh: bóng riêng của người đứng sát máy quay. */
  prepare(r: THREE.WebGLRenderer, view: THREE.Camera) { this.sitters.sort((a, b) => a.d - b.d); this.shade.render(r, view, this.sitters); }
  /** Cho mọi người cử động rồi xếp chỗ vẽ. Ai ở gần thì vải tính thật, ở xa thì vải buông theo thân, ngoài khung nhìn thì lâu lâu mới tính. */
  update(dt: number, cam: THREE.Camera, all: readonly Actor[]) {
    this.sitters.length = 0;
    const eye = cam.position; F.setFromProjectionMatrix(P.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const k of this.kinds) { for (const o of k.lod) o.count = 0; for (const o of k.robe) o.count = 0; for (const o of k.hair) o.count = 0; if (k.cord) k.cord.count = 0; } BREEZE.value = performance.now() * 0.001; let row = 0, live = false, worn = 0, near = NEAR, /** Hai người sát máy quay nhất thì vải tính kỹ gấp đôi; xa hơn mắt không phân biệt được. */ close = 99; for (const e of this.echoes) { const d = eye.distanceTo(e.p); if (d > 150 || (e.of.lent && d >= e.of.lend)) continue; S.center.copy(e.p).y += 0.9; S.radius = 2; if (F.intersectsSphere(S)) { e.of.lent = true; e.of.lend = Math.min(e.of.lend, d); } }
    { const q = this.line; q.length = 0; for (const a of all) { const d = eye.distanceTo(a.m.pos); if (!a.hide && d < NEAR + 3 && (a.seen || d < 12)) q.push(d); } if (q.length > 2) { q.sort((x, y) => x - y); close = q[1]; if (q.length > WORN) near = Math.min(NEAR, q[WORN] - 0.01); } }
    const set = (o: THREE.InstancedMesh, m: THREE.Matrix4, row: number, blink: number, tint: number, seed: number) => { const i = o.count++; o.setMatrixAt(i, m); (o.geometry.getAttribute('iSelf') as THREE.InstancedBufferAttribute).setXYZW(i, row, blink, tint, seed); };
    const place = (k: Kind, a: Actor, L: number, m: THREE.Matrix4, tint: number, seed: number) => { const o = k.lod[L], r = L < 2 ? k.robe[L] : undefined; if (o.count >= this.max || (r && (a.sewn < 0 || r.count >= CLOTHS))) return; if (a.row < 0) { a.row = row++; this.rack.put(a.row, a.body.row); } set(o, m, a.row, a.blink ? Math.min(1, Math.sin(a.blink * Math.PI) * 1.25) : 0, tint, seed); if (r) set(r, m, a.sewn, 0, tint, seed); live = true; };
    for (let n = 0; n < all.length; n++) {
      const a = all[n], k = this.kinds[a.kind], lent = a.lent, lend = a.lend, /** Có khán giả mượn dáng đứng sát máy quay: phải tính tà áo thật dù người mẫu ở xa. */ model = lent && lend < CROWD; a.row = a.sewn = -1; a.lent = false; a.lend = 1e9; a.d = eye.distanceTo(a.m.pos); if (a.hide || a.d > FAR[2]) { a.owe = Math.min(0.2, a.owe + dt); a.seen = false; continue; } S.center.copy(a.m.pos); S.center.y += 0.9; S.radius = 3 + Math.min(8, a.d * 0.1); a.seen = F.intersectsSphere(S);
      a.owe += dt; const gap = lent ? 0 : a.seen ? (a.d < 60 ? 0 : a.d < 160 ? 0.018 : 0.045) : a.d < 12 ? 0 : 0.05; if (a.owe >= gap) { a.m.cloth = a.d < (near < NEAR ? near : a.body.worn ? NEAR + 3 : NEAR) && (a.seen || a.d < 12) || (model && worn < WORN) ? 1 : 0; if (a.m.cloth && k?.look.garb) { if (!a.body.robe) a.body.wear(k.look.garb); a.body.girth = k.girth; a.body.thick = k.thick; a.body.robe!.finer(a.d < 6 && a.d <= close ? 2 : 1); } a.body.update(Math.min(a.owe, 0.05), a.m); a.owe = 0; let s = 0; const r = a.body.row; for (let i = 0; i < BONES * 12; i += 3) s += r[i]; if (!(Math.abs(s) < 200)) a.body.reset(); /* thân hay vải lỡ tính hỏng, văng đi xa thì buông lại từ đầu */ }
      a.wait -= dt * (1 + a.wink * 40); if (a.wait < 0) { a.wink = 0; a.blink += dt / 0.17; if (a.blink >= 1) { a.blink = 0; a.wait = Math.random() < 0.18 ? 0.12 : 1.8 + Math.random() * 3.6; } }
      if (!(a.seen || lent) || !k?.ready || row >= this.max) continue; const b = a.body, clad = !k.robe.length || (b.worn && b.robe !== null && worn < WORN), L = Math.min(k.lod.length - 1, !clad ? 2 : a.d < FAR[0] ? 0 : a.d < FAR[1] ? 1 : 2);
      if (k.robe.length && clad && (L < 2 || model)) b.robe!.write(this.loom.data, (a.sewn = worn++), b.q[HIP], b.j[HIP], b.grow); if (a.seen) { place(k, a, L, M.makeTranslation(a.m.pos.x, a.m.pos.y, a.m.pos.z), a.tint, a.seed); if (L === 0 && a.row >= 0 && a.d < 11) this.sitters.push({ id: a, d: a.d, at: a.m.pos, body: k.hair.length ? [k.lod[0], k.hair[0]] : [k.lod[0]], robe: k.robe.slice(0, 1), row: a.row, sewn: a.sewn, tint: a.tint, seed: a.seed }); }
    }
    for (const e of this.echoes) { const a = e.of, k = this.kinds[a.kind], d = eye.distanceTo(e.p); if (!k?.ready || a.hide || d > FAR[2] || (a.row < 0 && row >= this.max)) continue; S.center.copy(e.p).y += 0.9; S.radius = 2; if (!F.intersectsSphere(S)) continue; place(k, a, d < CROWD && (a.sewn >= 0 || !k.robe.length) ? 1 : Math.min(k.lod.length - 1, 2), M.compose(e.p, Q.setFromAxisAngle(UP, e.turn), Z.setScalar(e.size)), e.tint, e.seed); }
    if (worn) this.loom.tex.needsUpdate = true; for (const k of this.kinds) k.hair.forEach((o, j) => (o.count = k.lod[j].count)); for (const k of this.kinds) if (k.cord) k.cord.count = k.robe[0].count; for (const k of this.kinds) for (const o of [...k.lod, ...k.robe]) if (o.count) { o.instanceMatrix.needsUpdate = true; o.geometry.getAttribute('iSelf').needsUpdate = true; } /* khuôn đang không có ai thì ẩn hẳn: vẽ 0 người mà card vẫn phải thay chất liệu */ for (const k of this.kinds) { for (const o of k.lod) o.visible = o.count > 0; for (const o of k.robe) o.visible = o.count > 0; for (const o of k.hair) o.visible = o.count > 0; if (k.cord) k.cord.visible = k.cord.count > 0; } if (live) this.rack.send();
  }
}
