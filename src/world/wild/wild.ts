import * as THREE from 'three';
import { warm } from '../../core/warm';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';
import type { World } from '../world';
import type { Art } from '../art';
import type { MatName } from '../builder';
import { buildMaterials } from '../facade';
import { landMaterial } from '../land';
import { rockGeo, SHADE } from '../terrain';
import { billboards } from '../environment';
import { outdoors } from '../plant';
import { shape } from '../../beast/art';
import { image } from '../../folk/figure';
import { VIEW } from '../../core/shading';
import { clamp, rng } from '../../core/noise';
import { CELL, isleAt, isleUnder, type Isle } from './isles';
import { airOf, FACE, isleAir, isleLand, lamLand, SOIL_AT } from './isle-look';
import { LAM } from './lam';
import { CLUMPS } from './isle-set';
import { ORDER, type Lawn } from '../grass';
import { CLOUDS, HEAVEN, lay, LOOP, REGION, REGIONS, wildAt, wildHeight, wrap, type Theme } from './regions';
import { farLand, isLate, soilSet, TONE, wildLand } from './look';
import { crown, farDress, nearDress, puffs, type Art2 } from './khu-look';
import { EYE, POOLS } from './khu';
import { dig, type Level } from './soil';
import { Motes } from './air';
import { CN, HOLE, SHOAL, SLOT } from './shoal';
import type { Built, Geo, Job } from './forge';
import type { PropName, PropSpot } from './sites';

const V = THREE.Vector3;
/** Một khối đất có va chạm riêng: quần đảo cũ, một miền, hay một đảo nhỏ. `at`: gốc toạ độ của khối trong thế giới; `R`: bán kính trụ đứng trùm hết khối. */
export interface Body { id: string; at: THREE.Vector3; R: number; bvh: MeshBVH; built: number; ghost: number }
interface Site { id: string; x: number; z: number; R: number; theme: Theme | null; isle: Isle | null; group: THREE.Group; /** Bản thô nhìn từ xa. */ far: THREE.Group | null; near: THREE.Group | null; fine: { m: THREE.Mesh; s: THREE.Sphere }[]; body: Body | null; state: 'idle' | 'asked' | 'raising' | 'here'; rise: number; /** Đỉnh cao nhất của đất đá, nhà cửa. */ top: number; chart: Built['chart'] | null; /** Tên các nhóm cây đã trồng. */ trees: string[]; /** Gốc cây theo ô 8 m, toạ độ trong khối đất: x, z, bán kính. */ wood: Map<number, [number, number, number][]>; /** Hoa cỏ và chỗ kỳ ngộ của đảo lẻ. */ turf: { herbs: Float32Array; bins: Float32Array } | null; lawn: Lawn | null; dens: [number, number, number][]; spot: [number, number, number] | null; /** Vật chia mảnh: `one` là bản gom một lượt vẽ, hiện khi đứng xa; `many` là từng mảnh, hiện khi ở gần để khuất mảnh nào khỏi vẽ mảnh ấy. */ packs: { one: THREE.Mesh[]; many: THREE.Mesh[] }[]; lump: boolean | null }
/** Tới cách bìa miền chừng này mét thì bắt đầu dựng; đảo nhỏ dựng trong tầm `isle`, xa quá `drop` thì bỏ. */
export const WILD = { near: 1500, isle: 2700, drop: 3300, tree: 900 };
/** Cách bìa miền chừng này mét thì cất bản chi tiết, hiện lại bản thô; không ghi thì là `near` thêm 300. Núi băng bản thô mất vân đá nên phải xa hẳn mới đổi, Thiên Cung bản thô không có biển mây nên không đổi. */
const AWAY: Partial<Record<Theme, number>> = { bang: 3200, thien: Infinity };
/** Đỉnh cao nhất của một khối vừa dựng. */
function crest(b: Built) { let y = 0; for (const q of [...b.land, ...b.build.map(k => k[1])]) for (let i = 1, P = q.pos; i < P.length; i += 3) if (P[i] > y) y = P[i]; for (const a of b.rocks) for (let i = 0; i < a.length; i += 16) y = Math.max(y, a[i + 13] + Math.hypot(a[i + 4], a[i + 5], a[i + 6]) * 1.5); for (const q of b.props) y = Math.max(y, q.y + q.s * 1.5); return y; }
/** Hai đốm lửa trong hốc mắt đầu lâu trên cổng quỷ, theo toạ độ khối cao 1. */
const EYES = () => mergeGeometries([-1, 1].map(k => new THREE.SphereGeometry(0.0125, 12, 8).scale(1.25, 0.8, 0.7).translate(k * 0.066, 0.678, 0.128)))!;
const PROP: Record<PropName, { rough: number }> = { quymon: { rough: 0.85 }, matuong_da: { rough: 0.9 }, longcot: { rough: 0.8 }, khocthu: { rough: 0.95 }, bangtinh: { rough: 0.22 }, mobia: { rough: 0.9 }, phuong: { rough: 0.42 }, nam: { rough: 0.55 }, sanho: { rough: 0.5 }, trai: { rough: 0.35 }, longtru: { rough: 0.4 }, tauma: { rough: 0.9 } };
/** Ảnh màu nằm trên card ở dạng còn mã sRGB, vẽ mới giải mã: gửi lên kiểu có sẵn giải mã thì một tấm 2048 giữ khung hình 46 mili giây. */
const raw = (m: THREE.MeshStandardMaterial) => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= sRGBTransferEOTF(texture2D(map, vMapUv));').replace('#include <emissivemap_fragment>', '#ifdef USE_EMISSIVEMAP\ntotalEmissiveRadiance *= sRGBTransferEOTF(texture2D(emissiveMap, vEmissiveMapUv)).rgb;\n#endif'); }; m.customProgramCacheKey = () => 'mien-vat'; return m; };
/** Thế giới ngoài quần đảo cũ: các miền lớn và biển vô tận đầy đảo nhỏ, dựng dần ở luồng nền khi người chơi bay tới. */
export class Wild {
  group = new THREE.Group(); sites: Site[] = []; motes = new Motes(); private isles = new Map<string, Site>(); private worker: Worker | null = null; private kit: [THREE.WebGLRenderer, THREE.Camera, THREE.WebGLRenderTarget] | null = null;
  private steps: (() => void | Promise<void>)[] = []; private busy = false; private tex = new Map<'dat' | 'khu', Promise<{ land: THREE.Texture; landN: THREE.Texture }>>(); private sheets = new Map<string, Promise<Art2 | null>>(); /** Tán Kiến Mộc: bản lá thật và bản khối tròn cho lúc ở xa. */ private leaf: { near: THREE.Object3D; far: THREE.Object3D } | null = null; private rocks = [1, 2, 3].map(s => rockGeo(s, 4)); private kinds = new Map<string, Record<MatName, THREE.Material>>(); private earth = new Map<string, { land: THREE.Material; rock: THREE.Material }>(); private green: { land: THREE.Material; rock: THREE.Material };
  private props = new Map<PropName, Promise<{ g: THREE.BufferGeometry; m: THREE.Texture; n: THREE.Texture } | null>>(); private slots: string[] = Array(SLOT).fill(''); private cell = ''; private base = new URL(`${import.meta.env.BASE_URL}mien/`, document.baseURI).href;
  /** Miền đang đứng trong, đảo lẻ dưới chân. */ here: Theme | null = null; isle: Isle | null = null;
  constructor(private world: World, private art: Art) {
    // nhà ở bốn vùng ma đổ bóng bằng hai chương trình mà quần đảo không dùng: hai mảnh bé xíu này có mặt lúc nạp game để dịch sẵn, sau đó ẩn luôn
    for (const side of [THREE.DoubleSide, THREE.FrontSide]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ side, alphaToCoverage: true })); m.castShadow = true; m.visible = m.frustumCulled = false; this.group.add(m); }
    const t = new THREE.DataArrayTexture(new Uint8Array(CN * CN * SLOT), CN, CN, SLOT); t.format = THREE.RedFormat; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; SHOAL.tex.value = t; this.green = { land: landMaterial(art, 'terrain'), rock: landMaterial(art, 'rock') };
    for (const r of REGIONS) this.sites.push(this.site(r.id, r.x, r.z, r.R * 1.24, r.id, null)); this.group.add(this.motes.mesh);
  }
  private site(id: string, x: number, z: number, R: number, theme: Theme | null, isle: Isle | null): Site { const group = new THREE.Group(); group.position.set(x, 0, z); this.group.add(group); return { id, x, z, R, theme, isle, group, far: null, near: null, fine: [], body: null, state: 'idle', rise: 0, top: 0, chart: null, trees: [], wood: new Map(), turf: null, lawn: null, dens: [], spot: null, packs: [], lump: null }; }
  /** Bắt đầu dựng: gọi khi đã vào game. */
  start(r: THREE.WebGLRenderer, cam: THREE.Camera, rt: THREE.WebGLRenderTarget) {
    this.kit = [r, cam, rt]; try { this.worker = new Worker(new URL('./forge.ts', import.meta.url), { type: 'module' }); } catch { return; }
    this.worker.onmessage = (e: MessageEvent<Built & { error?: string }>) => { if (e.data.error) { console.warn('miền', e.data.id, e.data.error); return; } this.take(e.data); }; for (const s of this.sites) this.ask({ id: `${s.id}:xa`, base: this.base, kind: 'far', theme: s.theme! });
  }
  private ask(j: Job) { this.worker?.postMessage(j); }
  private geo(g: Geo) { const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3)); if (g.uv) o.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2)); if (g.lit) o.setAttribute('aLit', new THREE.BufferAttribute(g.lit, 4, true)); o.setIndex(new THREE.BufferAttribute(g.idx, 1)); return o; }
  /** Mặt đất chia mảnh: các mảnh chung một bộ đỉnh, mỗi mảnh vẽ một đoạn chỉ số. */
  private ground(b: Built, mat: THREE.Material, cast: boolean, pack?: Site['packs']) {
    const all = new Map<number, { ball: THREE.Box3; many: THREE.Mesh[] }>(), out: THREE.Mesh[] = []; for (const [s, n, x, y, z, r, k = 0] of b.tiles) { const L = b.land[k], g = new THREE.BufferGeometry(), whole = this.shared.get(L) ?? this.shared.set(L, this.geo(L)).get(L)!; for (const a of ['position', 'normal', 'aLit']) if (whole.getAttribute(a)) g.setAttribute(a, whole.getAttribute(a)); g.setIndex(whole.index); g.setDrawRange(s, n); g.boundingSphere = new THREE.Sphere(new V(x, y, z), r); g.boundingBox = new THREE.Box3(new V(x - r, y - r, z - r), new V(x + r, y + r, z + r)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = cast; out.push(m); const e = all.get(k) ?? all.set(k, { ball: new THREE.Box3(), many: [] }).get(k)!; e.ball.union(g.boundingBox); e.many.push(m); }
    const one = [...all].map(([k, e]) => { const L = b.land[k], w = this.shared.get(L)!, g = new THREE.BufferGeometry(); for (const a of ['position', 'normal', 'aLit']) if (w.getAttribute(a)) g.setAttribute(a, w.getAttribute(a)); g.setIndex(w.index); g.boundingBox = e.ball; g.boundingSphere = e.ball.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; });
    if (!pack) return one; /* bản thô chỉ nhìn từ xa: khỏi chia mảnh */ if (out.length <= one.length) return out; pack.push({ one, many: out }); return [...out, ...one];
  }
  /** Đá núi, để tông môn trên trời dựng tảng đá rơi. */ get stone() { return this.green.rock; }
  private shared = new WeakMap<Geo, THREE.BufferGeometry>();
  /** Màu gửi lên card như ảnh thường, `look.ts` giải mã sRGB khi vẽ: để card tự giải mã thì riêng lần gửi đã mất 50 mili giây. */
  private soil(k: 'dat' | 'khu') {
    return this.tex.get(k) ?? this.tex.set(k, dig(this.base + k).then(({ land, landN, layers }) => { const set = (l: Level[]) => { const t = new THREE.CompressedArrayTexture(l as never, l[0].width, l[0].height, layers, THREE.RGBAFormat as never, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = false; t.anisotropy = 8; t.needsUpdate = true; return t; }; return { land: set(land), landN: set(landN) }; })).get(k)!;
  }
  /** Ảnh lá, rong kèm độ phủ, của ba miền mở sau. */
  private sheet(k: 'tan' | 'rong') { return this.sheets.get(k) ?? this.sheets.set(k, (async () => { try { const [map, al] = await Promise.all([image(`mien/${k}.avif`), image(`mien/${k}-a.avif`)]); for (const t of [map, al]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; } return { map, al, size: (map.image as { width: number }).width }; } catch { return null; } })()).get(k)!; }
  private prop(p: PropName) { return this.props.get(p) ?? this.props.set(p, (async () => { try { const [g, m, n] = await Promise.all([shape(`mien/${p}.bin`), image(`mien/${p}.avif`), image(`mien/${p}-n.avif`)]); return { g, m, n }; } catch { return null; } })()).get(p)!; }

  /** Hàng từ luồng nền về: chia thành từng việc nhỏ, mỗi khung hình làm một việc. */
  private take(b: Built) {
    const far = b.id.endsWith(':xa'), id = far ? b.id.slice(0, -3) : b.id, s = this.sites.find(q => q.id === id) ?? this.isles.get(id); if (!s) return; if (!far) s.state = 'raising'; s.top = Math.max(s.top, crest(b));
    const g = new THREE.Group(), T = s.theme, face = s.isle ? FACE[s.isle.look] : null, ground = T && T !== 'thien' ? T : face?.soil, tone = T ?? face?.tone, list: THREE.Mesh[] = [], r = this.kit![0]; let mats: Record<MatName, THREE.Material>, soil: THREE.Material, stone: THREE.Material; const add = (m: THREE.Mesh) => { list.push(m); g.add(m); };
    this.steps.push(async () => {
      if (far && isLate(T)) soil = stone = farLand(T);
      else if (ground) { const t = await this.soil(soilSet(ground)); for (const x of [t.land, t.landN]) { await new Promise(f => requestAnimationFrame(f)); r.initTexture(x); } const own = (k: typeof ground) => ({ land: wildLand(t, k), rock: wildLand(t, k, true) }), e = T ? own(ground) : this.earth.get(ground) ?? this.earth.set(ground, own(ground)).get(ground)!; soil = e.land; stone = e.rock; }
      else if (s.isle) { soil = b.soil ? lamLand(this.art, b.soil) : isleLand(this.art, s.isle.look, 'terrain'); stone = isleLand(this.art, s.isle.look, 'rock'); } else { soil = this.green.land; stone = this.green.rock; } s.chart = b.chart; if (b.herbs && b.bins) { for (let i = 5; i < b.herbs.length; i += 8) b.herbs[i] = ORDER.indexOf(CLUMPS[b.herbs[i]]); s.turf = { herbs: b.herbs, bins: b.bins }; } s.spot = b.spot ?? null; s.lawn = b.lawn ?? null; s.dens = b.dens ?? [];
    });
    this.steps.push(() => { for (const m of this.ground(b, soil, !far, far ? undefined : s.packs)) add(m); });
    if (far && isLate(T)) this.steps.push(() => { for (const o of farDress(T)) { list.push(o as THREE.Mesh); g.add(o); } });
    if (!far) {
      if (b.build.length) this.steps.push(() => { mats = T ? buildMaterials(this.art, outdoors, TONE[T], T) : this.kinds.get(tone ?? '') ?? this.kinds.set(tone ?? '', buildMaterials(this.art, outdoors, tone && TONE[tone], tone)).get(tone ?? '')!; for (const [k, q] of b.build) { const m = new THREE.Mesh(this.geo(q), mats[k as MatName]); m.castShadow = m.receiveShadow = true; add(m); } for (const [k, q] of b.fine) { const m = new THREE.Mesh(this.geo(q), mats[k as MatName]); m.receiveShadow = true; m.geometry.computeBoundingSphere(); s.fine.push({ m, s: m.geometry.boundingSphere! }); add(m); } });
      this.steps.push(() => b.rocks.forEach((a, i) => { if (!a.length) return; const m = new THREE.InstancedMesh(this.rocks[i], stone, a.length / 16); (m.instanceMatrix.array as Float32Array).set(a); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); add(m); }));
      for (const p of new Set(b.props.map(q => q.p))) this.steps.push(async () => { const a = await this.prop(p); if (!a) return; for (const x of [a.m, a.n]) { await new Promise(f => requestAnimationFrame(f)); r.initTexture(x); } this.stand(p, a, b.props.filter(q => q.p === p), tone, s.packs).forEach(add); });
      if (s.isle) this.steps.push(() => { for (const c of isleAir(s.isle!)) g.add(c); }); if (T === 'thien') this.steps.push(() => { const c = cloudSea(); list.push(c); g.add(c); }); if (T === 'minh') this.steps.push(() => { const c = gloomFog(); list.push(c); g.add(c); });
      if (isLate(T)) this.steps.push(async () => { // lá, thác, cá: từng thứ một việc
        const a = T === 'tri' ? null : await this.sheet('rong'), c = T === 'moc' ? await this.sheet('tan') : null; for (const q of [a, c]) if (q) for (const x of [q.map, q.al]) { await new Promise(f => requestAnimationFrame(f)); r.initTexture(x); }
        for (const f of nearDress(T, a)) { await new Promise(k => requestAnimationFrame(k)); const o = f(); list.push(o as THREE.Mesh); g.add(o); }
        if (c) { await new Promise(k => requestAnimationFrame(k)); const o = new THREE.Group(), l = crown(c), x = puffs(); o.add(l, x); this.leaf = { near: l, far: x }; list.push(o as never); g.add(o); }
      });
      if (b.solid) { const o = b.solid; this.steps.push(() => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(o.pos, 3)); s.body = { id: s.id, at: s.group.position, R: s.R, bvh: MeshBVH.deserialize(o.bvh, q, { setIndex: true }), built: o.built, ghost: o.ghost }; this.world.bodies.push(s.body); }); }
    }
    this.steps.push(async () => { const [r, cam, rt] = this.kit!; await warm(r, g, cam, this.world.scene, rt); });
    // đưa lên card từng khối một, rồi mới thay bản thô
    if (!far && !s.isle) { g.visible = true; for (const m of list) m.visible = false; this.steps.push(() => { s.group.add(g); }); for (let i = 0; i < list.length; i += 3) this.steps.push(() => { for (const m of list.slice(i, i + 3)) m.visible = true; }); this.steps.push(() => { if (s.far) s.far.visible = false; s.near = g; s.state = 'here'; }); }
    else this.steps.push(() => { s.group.add(g); if (far) { s.far = g; if (s.near) g.visible = false; } else { s.near = g; s.state = 'here'; s.rise = s.isle === LAM ? 0 : 1; } });
    // rừng rộng thì chia từng mảnh, để mảnh nào khuất hay ở xa thì bỏ qua cả mảnh
    const woods = new Map<string, Built['trees']>(); for (const t of b.trees) { const k = s.isle === LAM ? `${s.id}:${Math.floor(t.x / 170)},${Math.floor(t.z / 170)}` : s.id; (woods.get(k) ?? woods.set(k, []).get(k)!).push(t); } s.trees = [...woods.keys()]; for (const t of b.trees) { const k = Math.floor(t.x / 8) * 4096 + Math.floor(t.z / 8); (s.wood.get(k) ?? s.wood.set(k, []).get(k)!).push([t.x, t.z, 0.2 * t.s]); }
    for (const [tag, wood] of woods) this.steps.push(() => this.world.veg.forest.plant(tag, wood.map(t => ({ kind: this.world.veg.first[t.sp === 'wildpine' ? 'wild' : t.sp] + Math.floor(((t.yaw * 7.3) % 1) * this.world.veg.forms[t.sp === 'wildpine' ? 'wild' : t.sp]), x: t.x + s.group.position.x, y: t.y, z: t.z + s.group.position.z, s: t.s, yaw: t.yaw, tilt: 0.05, tint: new THREE.Color(...t.tint) }))));
  }
  private stand(p: PropName, a: { g: THREE.BufferGeometry; m: THREE.Texture; n: THREE.Texture }, l: PropSpot[], T?: Theme, pack?: Site['packs']) {
    const tint = { huyet: [0.80, 0.66, 0.64], minh: [0.72, 0.82, 0.74], bang: [1, 1, 1], chien: [1.05, 0.95, 0.80], thien: [1, 1, 1], tri: [1, 1, 1], moc: [1, 1, 1], hai: [1, 1, 1] }[T ?? 'thien'], mat = outdoors(raw(new THREE.MeshStandardMaterial({ map: a.m, normalMap: a.n, roughness: PROP[p].rough, color: new THREE.Color(...(p === 'khocthu' || p === 'quymon' || p === 'matuong_da' ? tint : [1, 1, 1]) as [number, number, number]) }))); if (p === 'bangtinh') { mat.emissive = new THREE.Color(0.05, 0.13, 0.22); mat.emissiveMap = a.m; }
    const fill = ({ huyet: [0.60, 0.25, 0.18], minh: [0.10, 0.26, 0.20] } as Partial<Record<Theme, [number, number, number]>>)[T ?? 'thien']; if (fill) { mat.emissive = new THREE.Color(...fill); mat.emissiveMap = a.m; }
    const own = ({ nam: [0.05, 0.21, 0.19], sanho: [0.30, 0.16, 0.18], trai: [0.34, 0.42, 0.46], longtru: [0.10, 0.20, 0.22], tauma: [0.03, 0.07, 0.08], phuong: [0.06, 0.07, 0.06] } as Partial<Record<PropName, [number, number, number]>>)[p]; if (own) { mat.emissive = new THREE.Color(...own); mat.emissiveMap = a.m; }
    const cells = new Map<string, PropSpot[]>(); for (const q of l) { const k = `${Math.floor(q.x / 230)},${Math.floor(q.z / 230)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(q); }
    const lay_ = (g: THREE.BufferGeometry, mt: THREE.Material, c: PropSpot[], sh: boolean) => { const m = new THREE.InstancedMesh(g, mt, c.length), M = new THREE.Matrix4(); m.name = p; c.forEach((q, i) => m.setMatrixAt(i, M.compose(new V(q.x, q.y, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(q.tilt ?? 0, q.yaw, (q.tilt ?? 0) * 0.6, 'YXZ')), new V(q.s, q.s, q.s)))); m.castShadow = m.receiveShadow = sh; m.computeBoundingSphere(); return m; };
    const all = [...cells.values()].map(c => lay_(a.g, mat, c, true)); if (pack && all.length > 1) { const m = lay_(a.g, mat, l, true); m.castShadow = false; pack.push({ one: [m], many: [...all] }); all.push(m); }
    if (p === 'quymon') all.push(lay_(EYES(), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 1.1, 0.25) }), l, false)); return all;
  }

  /** Bay quá nửa vòng thế giới thì dời mọi thứ về phía bên kia: trả về quãng dời, người và máy quay dời theo. */
  turn(p: THREE.Vector3) { const x = Math.abs(p.x) > LOOP / 2 ? -Math.sign(p.x) * LOOP : 0, z = Math.abs(p.z) > LOOP / 2 ? -Math.sign(p.z) * LOOP : 0; if (!x && !z) return null; for (const s of this.isles.values()) this.shift(s, x, z); return new V(x, 0, z); }
  private shift(s: Site, x: number, z: number) { s.group.position.x += x; s.group.position.z += z; s.x += x; s.z += z; for (const k of s.trees) this.world.veg.forest.shift(k, x, z); }
  update(dt: number, p: THREE.Vector3, cam: THREE.Vector3) {
    this.here = wildAt(p.x, p.y, p.z)?.id ?? null; const sunk = this.here !== 'hai' || p.y < 6; this.isle = this.here ? null : isleUnder(p.x, p.y, p.z); this.motes.update(dt, sunk && this.here ? this.here : (this.isle ? airOf(this.isle, wrap(p.x - this.isle.x), wrap(p.z - this.isle.z)) : null), cam, VIEW.h); if (!this.worker) return;
    if (!this.busy && this.steps.length) { const f = this.steps.shift()!; try { const x = f(); if (x) { this.busy = true; x.catch(e => console.warn('miền', e)).finally(() => { this.busy = false; }); } } catch (e) { console.warn('miền', e); } }
    for (const s of this.sites) {
      s.group.position.x = p.x + wrap(s.x - p.x); s.group.position.z = p.z + wrap(s.z - p.z); const d = Math.hypot(s.group.position.x - p.x, s.group.position.z - p.z) - s.R; if (d < WILD.near && s.state === 'idle') { s.state = 'asked'; this.ask({ id: s.id, base: this.base, kind: 'near', theme: s.theme! }); }
      if (s.far && s.near && s.state === 'here') { const off = d > (AWAY[s.theme!] ?? WILD.near + 300) - (s.far.visible ? 150 : 0); s.far.visible = off; s.near.visible = !off; } // đi xa rồi thì về lại bản thô
      this.gather(s, Math.hypot(s.group.position.x - cam.x, s.group.position.z - cam.z) - s.R);
      if (s.id === 'hai') HOLE.value.set(s.group.position.x, s.group.position.z, EYE.r, s.far || s.near ? 1 : 0);
      if (s.id === 'moc' && this.leaf) { const n = Math.hypot(s.group.position.x - cam.x, s.group.position.z - cam.z) < 950; this.leaf.near.visible = n; this.leaf.far.visible = !n; }
      if (s.fine.length) for (const q of s.fine) q.m.visible = s.state === 'here' && cam.distanceTo(this.spot.copy(q.s.center).add(s.group.position)) < q.s.radius + 170;
    }
    const ci = Math.floor(p.x / CELL), cj = Math.floor(p.z / CELL), k = `${ci},${cj}`; if (k !== this.cell) { this.cell = k; this.stream(ci, cj, p); }
    let turf: Site | null = this.sites.find(s => s.turf && Math.hypot(s.group.position.x - cam.x, s.group.position.z - cam.z) < s.R + 130) ?? null; for (const s of this.isles.values()) { const d = Math.hypot(s.x - cam.x, s.z - cam.z); this.gather(s, d - s.R); if (s.turf && d < s.isle!.R + 100) turf = s; if (s.fine.length) for (const q of s.fine) q.m.visible = d < s.R + 200 && cam.distanceTo(this.spot.copy(q.s.center).add(s.group.position)) < q.s.radius + 170; } this.world.veg.isle.hold(turf?.turf ?? null, turf?.group.position); this.world.veg.lawn.hold(turf?.lawn ?? null, turf?.group.position);
    for (const s of this.isles.values()) if (s.rise > 0) { s.rise = Math.max(0, s.rise - dt / 2.6); const e = s.rise * s.rise * (3 - 2 * s.rise); s.near!.position.y = -e * (s.isle!.h + 40); }
    const lam = this.isles.get('dlam'); if (lam) SOIL_AT.value.set(lam.group.position.x, lam.group.position.z); this.shoal(p);
  }
  private spot = new V();
  /** Đứng xa thì hiện bản gom, lại gần thì hiện từng mảnh. Dưới hố Hải Nhãn thì luôn chia mảnh, để cất mảnh nào khuất sau miệng hố. */
  private gather(s: Site, d: number) { if (!s.packs.length || s.state !== 'here') return; const far = !this.dim && d > SHADE + (s.lump ? 0 : 30); if (far === s.lump) return; s.lump = far; for (const q of s.packs) { for (const m of q.one) m.visible = far; for (const m of q.many) m.visible = !far; } }
  /** Đứng trong hố Hải Nhãn nhìn lên: mọi thứ nằm trong vòng `R` quanh (x, z) và không cao quá `top` có khuất hẳn sau miệng hố không. */
  veiled(c: THREE.Vector3, x: number, z: number, R: number, top: number) {
    const H = HOLE.value, r = H.z + 4, LIP = -2, cx = c.x - H.x, cz = c.z - H.y, q = Math.hypot(cx, cz); if (!H.w || c.y > LIP - 4 || q > r - 6) return false; const dx = x - c.x, dz = z - c.z, D = Math.hypot(dx, dz), d = D - R; if (d < 500) return false;
    const turn = Math.max(0, Math.acos(clamp(-(dx * cx + dz * cz) / Math.max(1e-3, D * q), -1, 1)) - Math.asin(Math.min(1, R / D))), e = q * Math.cos(turn) + Math.sqrt(r * r - (q * Math.sin(turn)) ** 2); /* quãng xa nhất từ mắt tới miệng hố trong góc trùm hết vật */ return (top + 25 - c.y) / d < ((LIP - c.y) / e) * 0.97;
  }
  /** Cất những miền, những đảo đang khuất sau miệng hố; miền chỉ khuất một phần thì cất từng mảnh. Cất mảnh bằng `layers` để không đụng `visible` của nơi khác. */
  veil(c: THREE.Vector3) {
    const H = HOLE.value, deep = !!H.w && c.y < -6 && Math.hypot(c.x - H.x, c.z - H.y) < H.z; if (!deep && !this.dim) return; this.dim = deep;
    for (const s of [...this.sites, ...this.isles.values()]) { if (s.id === 'hai' || s.id === 'thien' || s.id === 'moc') continue; /* hai miền này cao quá miệng hố */ const at = s.group.position; s.group.visible = !deep || !this.veiled(c, at.x, at.z, s.R, s.top); if (!s.group.visible) continue;
      for (const g of [s.near, s.far]) if (g?.visible) for (const o of g.children) { const m = o as THREE.InstancedMesh, b = m.frustumCulled ? (m.isInstancedMesh ? m.boundingSphere : m.geometry?.boundingSphere) : null; /* mây khói không có khối bao thật thì để nguyên */ if (b) m.layers.mask = deep && this.veiled(c, at.x + b.center.x, at.z + b.center.z, b.radius, b.center.y + b.radius) ? 0 : 1; } }
  }
  private dim = false;
  private stream(ci: number, cj: number, p: THREE.Vector3) {
    const R = Math.ceil(WILD.isle / CELL), want: [number, Isle, number, number][] = []; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const o = isleAt(ci + i, cj + j); if (!o) continue; const x = p.x + wrap(o.x - p.x), z = p.z + wrap(o.z - p.z), d = Math.hypot(x - p.x, z - p.z); if (d < WILD.isle + CELL * 0.5) want.push([d, o, x, z]); } { const x = p.x + wrap(LAM.x - p.x), z = p.z + wrap(LAM.z - p.z), d = Math.hypot(x - p.x, z - p.z); if (d < WILD.isle + LAM.R) want.push([d, LAM, x, z]); }
    want.sort((a, b) => a[0] - b[0]); for (const [, o, x, z] of want) { const old = this.isles.get(`d${o.key}`); if (old) { if (Math.abs(old.x - x) + Math.abs(old.z - z) > 1) this.shift(old, x - old.x, z - old.z); /* hồi sinh ở nửa bên kia thế giới: dời đảo theo */ continue; } const s = this.site(`d${o.key}`, x, z, o.R * 1.36, null, o); this.isles.set(s.id, s); s.state = 'asked'; this.ask({ id: s.id, base: this.base, kind: 'isle', isle: o }); }
    for (const [id, s] of this.isles) if (Math.hypot(s.x - p.x, s.z - p.z) > WILD.drop + CELL * 0.6 && s.state === 'here') this.drop(id, s);
  }
  private drop(id: string, s: Site) { this.isles.delete(id); this.group.remove(s.group); s.near?.traverse(o => { const m = o as THREE.InstancedMesh; if (!m.isMesh) return; if (m.isInstancedMesh) m.dispose(); else m.geometry.dispose(); if ((m.material as THREE.ShaderMaterial).isShaderMaterial) (m.material as THREE.Material).dispose(); }); if (s.body) { const i = this.world.bodies.indexOf(s.body); if (i > 0) this.world.bodies.splice(i, 1); } for (const k of s.trees) this.world.veg.forest.clear(k); }
  /** Chép đáy biển của mấy vùng đất gần nhất vào ảnh cho mặt biển đọc. */
  private shoal(p: THREE.Vector3) {
    const l = [...this.sites, ...this.isles.values()].filter(s => s.chart && s.theme !== 'thien' && s.isle?.kind !== 2).map((s): [number, Site] => [Math.hypot(s.group.position.x - p.x, s.group.position.z - p.z) - s.R, s]).sort((a, b) => a[0] - b[0]).slice(0, SLOT).map(q => q[1]), at = SHOAL.at.value;
    this.slots.forEach((id, i) => { if (id && !l.some(s => s.id === id)) { this.slots[i] = ''; at[i].w = 0; } });
    for (const s of l) { let i = this.slots.indexOf(s.id); if (i < 0) { i = this.slots.indexOf(''); if (i < 0) continue; this.slots[i] = s.id; const t = SHOAL.tex.value!, D = t.image.data as Uint8Array, c = s.chart!, n = c.n; for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) { const u = clamp((x + 0.5) / CN * n - 0.5, 0, n - 1.001), v = clamp((y + 0.5) / CN * n - 0.5, 0, n - 1.001), a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, o = b * n + a, h = (c.h[o] * (1 - f) + c.h[o + 1] * f) * (1 - g) + (c.h[o + n] * (1 - f) + c.h[o + n + 1] * f) * g; D[(i * CN + y) * CN + x] = clamp((h + 28) / 30, 0, 1) * 255; } t.addLayerUpdate(i); t.needsUpdate = true; } at[i].set(s.group.position.x, s.group.position.z, s.chart!.half, s.theme === 'minh' || s.isle?.look === 'cot' || s.isle === LAM ? 2 : s.isle ? 1.25 : 1); }
  }
  /** Gọi `out` cho từng gốc cây quanh `p` trên đảo lẻ. */
  trunks(p: THREE.Vector3, out: (x: number, z: number, m: number) => void, r: number) { for (const s of this.isles.values()) { const q = s.group.position, x = p.x - q.x, z = p.z - q.z; if (!s.wood.size || Math.abs(x) > s.R || Math.abs(z) > s.R) continue; const i = Math.floor(x / 8), j = Math.floor(z / 8); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const t of s.wood.get(a * 4096 + b) ?? []) out(t[0] + q.x, t[1] + q.z, t[2] + r); } }
  /** Các đảo lẻ đã dựng xong quanh đây. */
  near() { return [...this.isles.values()].filter(s => s.isle && s.body).map(s => ({ id: s.id, isle: s.isle!, at: s.group.position, spot: s.spot, dens: s.dens })); }
  /** Tiếng thác nghe lớn chừng nào (0 tới 1) ở chỗ `p`: hai ngọn thác Dao Trì, màn nước quanh Hải Nhãn. */
  roar(p: THREE.Vector3) {
    const s = this.sites.find(q => q.id === this.here); if (!s || (s.id !== 'hai' && s.id !== 'tri')) return 0; const x = p.x - s.group.position.x, z = p.z - s.group.position.z;
    if (s.id === 'hai') { const e = Math.abs(Math.hypot(x, z) - EYE.r + 6); return Math.max(p.y < 0 && Math.hypot(x, z) < EYE.r ? 0.34 : 0, clamp(1 - Math.hypot(e, Math.max(0, p.y)) / 120, 0, 1) ** 1.6); }
    return Math.max(...POOLS.map(([t, q]) => { const o = lay('tri', t - 20, q); return clamp(1 - Math.hypot(x - o.x, Math.max(0, p.y - 230), z - o.z) / 150, 0, 1) ** 1.8; }));
  }
  /** Miền lớn đã dựng xong, để đàn thú lành về ở. */
  lands() { return this.sites.filter(s => s.body).map(s => ({ id: s.id, at: s.group.position })); }
  /** Số liệu để thử. */
  get stats() { return { steps: this.steps.length, busy: this.busy, isles: this.isles.size, bodies: this.world.bodies.length, sites: this.sites.map(s => `${s.id}:${s.state}${s.far ? '+xa' : ''}`) }; }
}

/** Biển mây dưới chân Thiên Cung. */
function cloudSea() { const r = rng(9), l: { p: THREE.Vector3; s: number; a: number }[] = []; for (let i = 0; i < 230; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 860, s = 60 + r() * 90; l.push({ p: new V(Math.cos(a) * d, CLOUDS - 20 + r() * 46 - (d / 860) * 30, Math.sin(a) * d), s, a: 0.34 + r() * 0.3 }); } for (const f of HEAVEN) for (let i = 0; i < 3; i++) { const a = r() * 6.283; l.push({ p: new V(f.x + Math.cos(a) * f.R * 1.1, f.top - f.deep * (0.25 + r() * 0.5), f.z + Math.sin(a) * f.R * 1.1), s: 18 + f.R * 0.3 * (0.5 + r()), a: 0.2 + r() * 0.2 }); } return billboards(l, 0.8, '1.06, 1.03, 1.0'); }
/** Âm khí đọng trong lòng U Minh Cốc. */
function gloomFog() { const r = rng(31), l: { p: THREE.Vector3; s: number; a: number }[] = []; for (let i = 0, t = 0; i < 130 && t < 4000; t++) { const a = r() * 6.283, d = Math.sqrt(r()) * REGION.minh.R * 0.95, x = Math.cos(a) * d, z = Math.sin(a) * d, y = wildHeight('minh', x, z); if (y > 26) continue; l.push({ p: new V(x, Math.max(0, y) + 5 + r() * 16, z), s: 16 + r() * 26, a: 0.2 + r() * 0.26 }); i++; } return billboards(l, 0.6, '0.46, 0.62, 0.55'); }
