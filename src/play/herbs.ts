import * as THREE from 'three';
import { uTime } from '../core/shading';
import { LEAF_LIGHT, U, WIND_GLSL, farLit } from '../world/plant';
import { haloTex } from '../world/orbs';
import { FIELDS, FLOATS, LANDS, floatTop, rim } from '../world/lands';
import { rng, sstep } from '../core/noise';
import type { World } from '../world/world';
import { save } from './save';

/** Tiên thảo: tên, số giây từ lúc gieo tới lúc chín, tu vi khi thu hoạch, cỡ cây (mét), màu linh quang. Thêm loài mới thì viết vào cuối, vì túi hạt lưu theo thứ tự; ảnh là ô cùng thứ tự trong `thao.avif`. */
export interface Herb { name: string; grow: number; gain: number; size: number; glow: [number, number, number] }
export const HERBS: Herb[] = [
  { name: 'Thanh Linh Thảo', grow: 180, gain: 3, size: 0.78, glow: [0.35, 1.25, 1.0] },
  { name: 'Huyết Linh Chi', grow: 420, gain: 5, size: 0.72, glow: [1.4, 0.45, 0.30] },
  { name: 'Ngọc Tuỷ Sâm', grow: 600, gain: 7, size: 0.98, glow: [1.3, 0.95, 0.35] },
  { name: 'Hoả Vân Hoa', grow: 900, gain: 10, size: 1.02, glow: [1.6, 0.60, 0.20] },
  { name: 'Băng Tâm Lan', grow: 1200, gain: 14, size: 0.86, glow: [0.65, 0.95, 1.6] },
];
/** Cây dại hái rồi thì chừng này giây sau mọc lại; mỗi lần hái được `seeds` hạt. */
export const WILD = { back: 900, seeds: 2 };
/** Mỗi linh điền chia sáu luống. */
export const BEDS = FIELDS.flatMap(f => [-1, 1].flatMap(j => [-1, 0, 1].map(i => ({ x: f.x + i * f.hw * 0.64, y: f.h, z: f.z + j * f.hd * 0.48 }))));
const PER = 17, REACH = 3.1, V = THREE.Vector3;

/** Chỗ mọc hoang của từng loài: [loài, số khóm, tâm x, tâm z, bán kính]. Đảo treo khai riêng ở dưới. */
const HOMES: [number, number, number, number, number][] = [
  [0, 6, 0, 80, 130], [0, 7, LANDS.thuoc.x, LANDS.thuoc.z, 130], [1, 9, LANDS.thu.x, LANDS.thu.z, 175], [1, 3, 315, 369, 90],
  [2, 6, LANDS.thu.x, LANDS.thu.z, 185], [2, 5, 330, -60, 330], [3, 10, LANDS.kiem.x, LANDS.kiem.z, 165],
];
const HEAD = '#include <common>\nattribute vec4 aP, aQ; uniform vec3 uHero; varying vec3 vT; varying float vRipe;\n' + WIND_GLSL;
/** Dựng tấm ảnh tại chỗ, gió lay, chân người gạt; hình và bóng đổ dùng chung. */
const BODY = `float c = cos(aQ.x), n = sin(aQ.x), t = position.y; vec3 lp = vec3(position.x * c + position.z * n, t, -position.x * n + position.z * c) * aP.w * (1.0 - smoothstep(110.0, 150.0, distance(aP.xyz, cameraPosition)));
          float g = gust(aP.xz), k = t * t * aP.w; lp.xz += WDIR * k * (0.04 + g * 0.16) + vec2(sin(uTime * 2.1 + aP.x * 3.0), cos(uTime * 1.8 + aP.z * 3.0)) * k * 0.03; vec2 away = aP.xz - uHero.xz; float ad = length(away), nr = (1.0 - smoothstep(0.15, 0.8, ad)) * (1.0 - smoothstep(0.4, 1.3, abs(uHero.y - aP.y))); lp.xz += away / max(ad, 0.05) * nr * k * 0.6;
          vec3 transformed = aP.xyz + lp; vT = vec3((uv.x * 0.98 + 0.01 + mod(aQ.y, 4.0)) / 4.0, (floor(aQ.y / 4.0) + 1.0 - uv.y * 0.98 - 0.004) / 2.0, t); vRipe = aQ.z;`;
export interface Spot { wild: boolean; i: number; kind: number; at: THREE.Vector3; ripe: boolean; /** Số giây còn phải đợi; luống trống thì 0. */ wait: number }

/** Vườn tiên thảo: cây dại mọc rải rác ở các vùng, luống trồng ở Linh Dược Cốc. Cây lớn theo giờ thật, cả lúc không chơi. */
export class Herbs {
  /** Cây trồng làm cảnh ở nơi khác, không hái được: x, cao, z, cỡ, hướng, loài. */ readonly decor: number[][] = [];
  group = new THREE.Group(); pick = 0; spot: Spot | null = null;
  private wild: { kind: number; at: THREE.Vector3 }[] = []; private meshes: { g: THREE.InstancedBufferGeometry; a: THREE.InstancedBufferAttribute; b: THREE.InstancedBufferAttribute }[] = [];
  private stems: { x: number; y: number; z: number; yaw: number; s: number }[][] = []; private halo: THREE.Points; private ringM: THREE.Mesh; private ringU = { uTime, uOn: { value: 0 }, uC: { value: new THREE.Color() } }; private slow = 0;

  constructor(private world: World, private art: THREE.Texture, veins: THREE.Vector3[]) {
    const r = rng(4242), ray = new V(), down = new V(0, -1, 0);
    // chỗ mọc: đất thoáng, không dốc, không nằm dưới mái hay trong vòng linh mạch
    const sow = (kind: number, x: number, z: number, h: number) => {
      if (h < 4 || veins.some(p => Math.hypot(p.x - x, p.z - z) < 8) || this.wild.some(w => Math.hypot(w.at.x - x, w.at.z - z) < 24) || FIELDS.some(f => Math.abs(x - f.x) < f.hw + 4 && Math.abs(z - f.z) < f.hd + 4)) return false;
      const hits = [[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]].map(([a, b]) => world.raycast(ray.set(x + a, h + 26, z + b), down, 40)); if (hits.some(q => !q || Math.abs(q.point.y - h) > 0.55 || q.normal.y < 0.8)) return false;
      this.wild.push({ kind, at: new V(x, hits[0]!.point.y, z) }); return true;
    };
    for (const [k, n, cx, cz, R] of HOMES) for (let c = 0, t = 0; c < n && t < 900; t++) { const a = r() * 6.283, d = Math.sqrt(r()) * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (sow(k, x, z, world.ground.height(x, z))) c++; }
    for (const f of FLOATS) for (let c = 0, t = 0; c < (f.R > 60 ? 3 : 1) && t < 300; t++) { const a = r() * 6.283, d = rim(f, a) * Math.sqrt(r()) * 0.86, x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; if (sow(4, x, z, floatTop(f, x, z))) c++; }
    // luống: một cây giữa, vòng trong, vòng ngoài
    for (const b of BEDS) this.stems.push(Array.from({ length: PER }, (_, i) => { const a = i * 2.4 + r() * 0.5, d = i ? 0.35 + Math.sqrt(i / PER) * 1.95 : 0, x = b.x + Math.cos(a) * d * 1.25, z = b.z + Math.sin(a) * d; return { x, y: b.y, z, yaw: r() * 6.283, s: 0.84 + r() * 0.34 }; }));
    this.build(art);

    const n = this.wild.length + BEDS.length, hg = new THREE.BufferGeometry(); for (const [k, w] of [['position', 3], ['color', 3]] as const) hg.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * w), w));
    this.halo = new THREE.Points(hg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime, uMap: { value: haloTex() } },
      vertexShader: 'attribute vec3 color; varying vec3 vC; uniform float uTime; void main(){ vec4 m = viewMatrix * vec4(position, 1.0); float d = -m.z; vC = color * (0.78 + 0.22 * sin(uTime * 1.7 + position.x)) * (1.0 - smoothstep(90.0, 190.0, d)) * smoothstep(0.8, 4.0, d); gl_Position = projectionMatrix * m; gl_PointSize = min(2.5 * projectionMatrix[1][1] * 450.0 / max(d, 0.5), 260.0); }',
      fragmentShader: 'varying vec3 vC; uniform sampler2D uMap; void main(){ if (vC.r + vC.g + vC.b < 0.01) discard; float a = texture2D(uMap, gl_PointCoord).a * smoothstep(0.74, 0.42, gl_PointCoord.y); gl_FragColor = vec4(vC * a * 0.34, 1.0); }' })); this.halo.frustumCulled = false; this.halo.renderOrder = 4;
    this.ringM = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: this.ringU,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vU; uniform float uTime, uOn; uniform vec3 uC; void main(){ float r = length(vU), f = fwidth(r) + 1e-4, a = atan(vU.y, vU.x) + uTime * 0.3; float l = smoothstep(0.004 + f, 0.004, abs(r - 0.95)) * 0.8 + smoothstep(0.010 + f, 0.010, abs(r - 0.915)) * smoothstep(0.80, 0.86, fract(a * 7.6394)) * 0.6 + exp(-pow((r - 0.95) * 14.0, 2.0)) * 0.16; gl_FragColor = vec4(uC * l * uOn * step(r, 1.0), 1.0); }' })); this.ringM.renderOrder = 5;
    this.group.add(this.halo, this.ringM); this.refresh();
  }

  /** Mỗi loài một lưới: ba tấm ảnh chụm gốc, đung đưa theo gió, chín thì ánh lên. */
  private build(art: THREE.Texture) {
    const P: number[] = [], T: number[] = [], I: number[] = [];
    for (let k = 0; k < 3; k++) { const an = (k / 3) * Math.PI + 0.2, c = Math.cos(an), s = Math.sin(an), b = P.length / 3; for (let j = 0; j <= 3; j++) for (const x of [-0.5, 0.5]) { const y = j / 3, lean = (k === 1 ? -0.10 : 0.10) * y; P.push(c * x - s * lean, y, s * x + c * lean); T.push(x + 0.5, y); } for (let j = 0; j < 3; j++) I.push(b + j * 2, b + j * 2 + 1, b + j * 2 + 2, b + j * 2 + 1, b + j * 2 + 3, b + j * 2 + 2); }
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.4 }); mat.alphaToCoverage = true;
    mat.onBeforeCompile = (s: any) => {
      Object.assign(s.uniforms, { uTime, uNoise: U.uNoise, uArt: { value: art }, uHero: U.uHero });
      s.vertexShader = s.vertexShader.replace('#include <common>', HEAD)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(position.x * 0.6, 1.0, position.z * 0.6));')
        .replace('#include <begin_vertex>', BODY);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uArt; uniform float uTime; varying vec3 vT; varying float vRipe;\n').replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_LIGHT)
        .replace('#include <map_fragment>', 'vec4 t4 = texture2D(uArt, vT.xy); diffuseColor = t4; lfAO = mix(0.45, 1.0, smoothstep(0.0, 0.5, vT.z)); lfSky = 1.6; lfThin = 0.8; lfGlow = t4.rgb;')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += t4.rgb * t4.rgb * vRipe * smoothstep(0.15, 0.9, vT.z) * (0.20 + 0.07 * sin(uTime * 1.7));'); farLit(s);
    }; mat.customProgramCacheKey = () => 'tien-thao';
    const cap = BEDS.length * PER + this.wild.length * 3 + 180, g = new THREE.InstancedBufferGeometry(), a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => +(i % 3 === 1)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('aP', a); g.setAttribute('aQ', b); g.setIndex(I); g.instanceCount = 0;
    const dark = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, alphaTest: 0.5 }); dark.onBeforeCompile = (s: any) => {
      Object.assign(s.uniforms, { uTime, uNoise: U.uNoise, uArt: { value: art }, uHero: U.uHero }); s.vertexShader = s.vertexShader.replace('#include <common>', HEAD).replace('#include <begin_vertex>', BODY.replace(/distance\(aP\.xyz, cameraPosition\)/, '0.0'));
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uArt; varying vec3 vT; varying float vRipe;').replace('#include <map_fragment>', 'diffuseColor.a = texture2D(uArt, vT.xy).a;');
    }; dark.customProgramCacheKey = () => 'tien-thao-bong';
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = dark; this.group.add(m); this.meshes.push({ g, a, b });
  }

  /** Luống `i` đã lớn được mấy phần (0 tới 1); luống trống thì -1. */
  private grown(i: number) { const b = save.beds[i]; return b && b[1] ? Math.min(1, Math.max(0, (Date.now() - b[1]) / 1000 / HERBS[b[0]].grow)) : -1; }
  private there(i: number) { return Date.now() - (save.wild[i] ?? 0) > WILD.back * 1000; }

  /** Xếp lại mọi cây theo tình trạng lúc này. */
  refresh() {
    const { g, a, b } = this.meshes[0], A = a.array as Float32Array, B = b.array as Float32Array, hp = this.halo.geometry.getAttribute('position') as THREE.BufferAttribute, hc = this.halo.geometry.getAttribute('color') as THREE.BufferAttribute; let n = 0, h = 0;
    const put = (x: number, y: number, z: number, s: number, yaw: number, cell: number, ripe: number) => { A.set([x, y - 0.03, z, s], n * 4); B.set([yaw, cell, ripe, 0], n * 4); n++; }, glow = (p: { x: number; y: number; z: number }, k: number, v: number) => { hp.setXYZ(h, p.x, p.y + 0.62, p.z); hc.setXYZ(h, ...(HERBS[k].glow.map(c => c * v) as [number, number, number])); h++; };
    this.wild.forEach((w, i) => { const on = this.there(i), s = HERBS[w.kind].size; if (on) for (let k = 0; k < 3; k++) { const q = i * 1.7 + k * 2.1; put(w.at.x + Math.cos(q) * 0.34 * +!!k, w.at.y, w.at.z + Math.sin(q) * 0.34 * +!!k, s * (k ? 0.72 : 1.05), q, w.kind, 1); } glow(w.at, w.kind, +on); });
    BEDS.forEach((bed, i) => { const q = this.grown(i), k = save.beds[i]?.[0] ?? 0; if (q >= 0) this.stems[i].forEach((s, j) => { const u = Math.min(1, q * (1.06 - (j % 4) * 0.02)), sprout = u < 0.3; put(s.x, s.y, s.z, s.s * (sprout ? 0.16 + u * 0.9 : HERBS[k].size * (0.42 + 0.58 * sstep(0.3, 1, u))), s.yaw, sprout ? 5 : k, q >= 1 ? 1 : 0); }); glow(bed, k, q >= 1 ? 1.1 : 0); });
    for (const [x, y, z, s, yaw, k] of this.decor) put(x, y, z, s * HERBS[k].size, yaw, k, 0.5);
    g.instanceCount = n; a.needsUpdate = b.needsUpdate = hp.needsUpdate = hc.needsUpdate = true;
  }

  /** Mỗi khung hình: tìm cây hay luống trong tầm tay. */
  update(dt: number, p: THREE.Vector3, on: boolean) {
    if ((this.slow -= dt) < 0) { this.slow = 1; this.refresh(); }
    let best: Spot | null = null, d = 1e9;
    if (on) {
      this.wild.forEach((w, i) => { const q = Math.hypot(w.at.x - p.x, w.at.z - p.z); if (q < 2 && q < d && Math.abs(w.at.y - p.y) < 1.6 && this.there(i)) { d = q; best = { wild: true, i, kind: w.kind, at: w.at, ripe: true, wait: 0 }; } });
      if (!best) BEDS.forEach((b, i) => { const q = Math.hypot(b.x - p.x, b.z - p.z); if (q < REACH && q < d && Math.abs(b.y - p.y) < 1.6) { d = q; const g = this.grown(i), k = g < 0 ? -1 : save.beds[i][0]; best = { wild: false, i, kind: k, at: new V(b.x, b.y, b.z), ripe: g >= 1, wait: g < 0 ? 0 : (1 - g) * HERBS[k].grow }; } });
    }
    this.spot = best; const s = best as Spot | null, u = this.ringU; u.uOn.value += ((s ? 1 : 0) - u.uOn.value) * Math.min(1, dt * 9); this.ringM.visible = u.uOn.value > 0.01;
    if (s) { this.ringM.position.copy(s.at).y += 0.07; this.ringM.scale.setScalar(s.wild ? 0.95 : 2.7); const c = s.kind >= 0 ? HERBS[s.kind].glow : this.seed >= 0 ? HERBS[this.seed].glow : [0.6, 0.6, 0.6]; u.uC.value.setRGB(c[0] * 0.8, c[1] * 0.8, c[2] * 0.8); }
  }
  /** Hạt đang chọn; hết hạt loài ấy thì tự sang loài còn hạt. Túi rỗng thì -1. */
  get seed() { if (!(save.seeds[this.pick] > 0)) this.pick = Math.max(0, HERBS.findIndex((_, i) => save.seeds[i] > 0)); return save.seeds[this.pick] > 0 ? this.pick : -1; }
  choose(k: number) { if (save.seeds[k] > 0) this.pick = k; }
  /** Đổi sang loài kế tiếp còn hạt. */
  turn(by: number) { for (let j = 1; j <= HERBS.length; j++) { const k = (this.pick + by * j + HERBS.length * j) % HERBS.length; if (save.seeds[k] > 0) { this.pick = k; return; } } }
  /** Dòng nhắc khi đứng cạnh cây hay luống; bắt đầu bằng "G " là việc làm được ngay. */
  say() {
    const s = this.spot; if (!s) return ''; if (s.ripe) return `G ${s.wild ? 'Hái' : 'Thu hoạch'} ${HERBS[s.kind].name}`;
    if (s.kind >= 0) return `${HERBS[s.kind].name}, còn ${s.wait > 90 ? `${Math.ceil(s.wait / 60)} phút` : `${Math.ceil(s.wait)} giây`} nữa thì chín`;
    return this.seed < 0 ? 'Luống trống. Hái tiên thảo mọc dại để lấy hạt giống' : `G Gieo ${HERBS[this.seed].name}`;
  }
  /** Còn việc để làm bằng phím G ở đây không. */
  get ready() { const s = this.spot; return !!s && (s.ripe || (s.kind < 0 && this.seed >= 0)); }
  /** Hái, thu hoạch hoặc gieo ở chỗ đang đứng. `gain`: tu vi được thêm, 0 là vừa gieo. */
  act(s = this.spot): { kind: number; gain: number; seeds: number; at: THREE.Vector3 } | null {
    if (!s || !(s.ripe || (s.kind < 0 && this.seed >= 0))) return null; let gain = 0, seeds = 0, kind = s.kind;
    if (s.ripe) { gain = s.wild ? Math.ceil(HERBS[kind].gain / 2) : HERBS[kind].gain; seeds = s.wild ? WILD.seeds : Math.random() < 0.4 ? 2 : 1; save.seeds[kind] += seeds; if (s.wild) save.wild[s.i] = Date.now(); else save.beds[s.i] = [0, 0]; }
    else { kind = this.seed; save.seeds[kind]--; save.beds[s.i] = [kind, Date.now()]; }
    this.refresh(); this.slow = 1; return { kind, gain, seeds, at: s.at };
  }
  /** Bỏ hết cây đã trồng và hạt đã gom. */
  reset() { save.seeds = HERBS.map((_, i) => (i ? 0 : 3)); save.beds = []; save.wild = []; this.refresh(); }
  /** Hình nhỏ của từng loài cho túi hạt, cắt thẳng từ tấm ảnh. */
  icons() {
    const t = this.art.image as { data: Uint8Array; width: number; height: number }, C = t.width / 4, all = document.createElement('canvas'); all.width = t.width; all.height = t.height; all.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(t.data), t.width, t.height), 0, 0);
    return HERBS.map((_, i) => { const c = document.createElement('canvas'); c.width = c.height = 104; c.getContext('2d')!.drawImage(all, (i % 4) * C, Math.floor(i / 4) * C, C, C, 0, 0, 104, 104); return c; });
  }
  /** Chỗ mọc dại, để thử nghiệm. */
  get wilds() { return this.wild; }
}
