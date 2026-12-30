import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lit } from './herolight';
import { art, bump } from './looks';
import { bumps, bytes, photo, print } from '../core/files';
import { regal } from './regalia';

/** Thân thể nhân vật: khối 3D có sẵn trọng số xương (`public/hero/hero.bin`, đóng gói từ `hero.glb` bằng `tools/pack/nguoi.py`), khoác lên bộ xương của game. Váy là vải mô phỏng, tóc dựng riêng (`gown.ts`, `mane.ts`), không nằm ở đây. */
export interface Body { joints: string[]; inverses: THREE.Matrix4[]; parts: Map<string, THREE.SkinnedMesh> }

type Num = 'u1' | 'u2' | 'u4' | 'f4';
interface Packed { joints: string[]; inverses: number; parts: { name: string; attrs: Record<string, [Num, number, number, number]>; index: [Num, number, number] }[] }
export async function loadBody(): Promise<Body> {
  const pics = (n: string) => Promise.all([photo(`hero/${n}.avif`, false), bumps(`hero/${n}-n.avif`, false), photo(`hero/${n}-r.avif`, false)]), [buf, head, robe] = await Promise.all([bytes('hero/hero.bin'), pics('head'), pics('body')]);
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Packed, at = 4 + n, take = (t: Num, c: number, o: number) => t === 'f4' ? new Float32Array(buf, at + o, c) : t === 'u4' ? new Uint32Array(buf, at + o, c) : t === 'u2' ? new Uint16Array(buf, at + o, c) : new Uint8Array(buf, at + o, c);
  const skin = ([c, nor, r]: ImageBitmap[]) => new THREE.MeshStandardMaterial({ map: print(c, true), normalMap: print(nor), roughnessMap: print(r) }), mats = [skin(head), skin(robe)], parts: Body['parts'] = new Map();
  for (const p of h.parts) {
    const g = new THREE.BufferGeometry(); for (const [k, [t, c, m, o]] of Object.entries(p.attrs)) g.setAttribute(k, new THREE.BufferAttribute(take(t, c * m, o), c, k === 'skinWeight' || k === 'color'));
    g.setIndex(new THREE.BufferAttribute(take(p.index[0], p.index[1], p.index[2]), 1)); const m = new THREE.SkinnedMesh(g, mats[p.name === 'Face' ? 0 : 1]); m.name = p.name; parts.set(p.name, m);
  }
  const M = take('f4', h.joints.length * 16, h.inverses) as Float32Array; return { joints: h.joints, inverses: h.joints.map((_, i) => new THREE.Matrix4().fromArray(M, i * 16)), parts };
}

type Shader = { uniforms: Record<string, any>; vertexShader: string; fragmentShader: string };
/** Thêm một đoạn tô màu ngay sau khi đọc ảnh màu. `vRest`, `vRestN`: vị trí và pháp tuyến ở dáng gốc, mét, nên hoạ tiết dính chặt vào thân khi cử động. */
function paint<T extends THREE.Material>(m: T, key: string, pars: string, body: string, uniforms: Record<string, any> = {}, neck = false, bend = ''): T {
  const old = m.onBeforeCompile, base = m.customProgramCacheKey();
  m.onBeforeCompile = (s: any, r: any) => {
    old.call(m, s, r); const q = s as Shader; Object.assign(q.uniforms, uniforms);
    q.vertexShader = q.vertexShader.replace('void main() {', 'varying vec3 vRest, vRestN;\nvoid main() {\nvRest = position; vRestN = normal;');
    q.fragmentShader = q.fragmentShader.replace('void main() {', `varying vec3 vRest, vRestN; ${pars}\nvoid main() {`).replace('#include <map_fragment>', `#include <map_fragment>\n${neck ? NECK_TONE : ''}{ ${body} }`);
    if (bend) q.vertexShader = q.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${bend} vRestN = objectNormal;`);
    if (neck) { // cổ do hai mảnh chồng nhau: cho chung một pháp tuyến tròn đều để không lộ đường nối
      q.vertexShader = q.vertexShader.replace('void main() {', NECK_W + 'void main() {').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, normalize(vec3(position.x, 0.004, position.z + 0.004)), neckW(position)));');
      q.fragmentShader = q.fragmentShader.replace('void main() {', NECK_W + 'void main() {').replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1.0 - neckW(vRest));'));
    }
  };
  m.customProgramCacheKey = () => `${base}-${key}`; return m;
}

const NECK_W = 'float neckW(vec3 p){ float f = smoothstep(0.012, 0.036, p.z); return smoothstep(1.455, 1.480, p.y) * (1.0 - smoothstep(mix(1.522, 1.496, f), mix(1.548, 1.514, f), p.y)) * (1.0 - smoothstep(0.052, 0.075, p.z)); }\n';
const TONE = 'vec3(0.799, 0.500, 0.367)', NECK_TONE = `diffuseColor.rgb = mix(diffuseColor.rgb, ${TONE}, neckW(vRest));\n`;
/** Da mặt, tai, cổ: một ảnh trải theo hình trụ quanh đầu (`face.avif`, lấy nét từ bản vẽ), dính theo dáng gốc nên các mảnh da chồng nhau không lộ mép. */
const SKIN = /* glsl */ `
  float cs = atan(vRest.x, vRest.z - 0.012) * 0.085; diffuseColor.rgb = mix(texture2D(uFace, vec2((cs + 0.15) / 0.30, (vRest.y - 1.485) / 0.225)).rgb, ${TONE}, smoothstep(0.138, 0.149, abs(cs)));`;
/** Mí mắt: tấm da trượt từ bờ mi trên xuống bờ mi dưới theo `uShut`, mép có hàng mi sẫm. Khe mắt xếch nhẹ nên đo theo đường nối hai khoé. */
const LID = /* glsl */ `
  vec2 e = vec2((abs(vRest.x) - 0.0307) / 0.0146, vRest.y - 1.6184 - 0.22 * (abs(vRest.x) - 0.0164)); float arc = 1.0 - e.x * e.x;
  if (uShut > 0.0 && arc > 0.0 && vRest.z > 0.03) {
    float up = 0.0062 * arc, lo = -0.0033 * arc * (1.0 + 1.1 * e.x), rim = mix(up, lo, uShut), side = smoothstep(0.0, 0.10, arc);
    float on = smoothstep(rim - 0.0002, rim + 0.0002, e.y) * (1.0 - smoothstep(up + 0.0002, up + 0.0014, e.y)) * side;
    vec3 lid = mix(vec3(0.76, 0.46, 0.33), vec3(0.62, 0.34, 0.235), smoothstep(lo, up, e.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, lid, on);
    float lash = 1.0 - smoothstep(0.0003, 0.0009, abs(e.y - rim)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.014, 0.012), lash * side * 0.92);
  }`;
/**
 * Cổ áo: phía trước chiếu lại bản vẽ gốc, vì ảnh màu của khối 3D quá thưa để giữ nét hoa văn. Riêng dải viền dựng lại (một ô ảnh đã nét sẵn) thì giữ nguyên,
 * chỉ nâng từng màu: ánh sáng của game dìm các màu lam đậm xuống, nên phải nhạt hơn bản vẽ một bậc thì nhìn mới bằng nhau.
 */
const COLLAR = /* glsl */ `
  float w = smoothstep(0.05, 0.35, vRestN.z) * smoothstep(1.150, 1.165, vRest.y) * (1.0 - smoothstep(1.470, 1.490, vRest.y)) * (1.0 - smoothstep(0.150, 0.175, abs(vRest.x)));
  vec2 tile = (vMapUv - vec2(0.3164, 0.6182)) / vec2(0.0713, 0.0913); float own = step(0.0, tile.x) * step(tile.x, 1.0) * step(0.0, tile.y) * step(tile.y, 1.0); vec3 c = diffuseColor.rgb;
  float dye = smoothstep(0.25, 0.60, 1.0 - c.r / max(c.b, 1e-3)); vec3 k = mix(vec3(0.90, 1.03, 1.08), vec3(2.2, 1.38, 1.08), dye); // chỉ thêu | nền lam
  k = mix(k, vec3(1.0, 1.32, 0.95), step(0.615, tile.x)); k = mix(k, vec3(1.40, 1.47, 1.35), step(0.765, tile.x)); // nẹp chàm | nẹp lam nhạt
  diffuseColor.rgb = mix(mix(c, texture2D(uChest, vec2((vRest.x + 0.26) / 0.52, (vRest.y - 1.14) / 0.42)).rgb, w), min(c * k, vec3(0.92)), own);`;
/** Đai lưng: ảnh của khối 3D đậm và gắt hơn bản vẽ, nên bớt gắt và nâng sáng; ngọc và chuỗi hạt nâng thêm cho trong. */
const BELT = /* glsl */ `vec3 c = diffuseColor.rgb; float jade = smoothstep(0.03, 0.12, c.g - c.b), bead = smoothstep(0.04, 0.10, c.g) * smoothstep(0.03, 0.10, c.b - c.g) * (1.0 - smoothstep(0.15, 0.40, c.r / max(c.g, 1e-3)));
  diffuseColor.rgb = mix(c, vec3(dot(c, vec3(0.25, 0.60, 0.15))), 0.13) * 1.30 * (1.0 + 0.30 * jade) * mix(vec3(1.0), mix(vec3(2.2, 1.35, 0.86), vec3(1.5, 1.18, 1.04), smoothstep(0.0, 0.07, vRest.z)), bead);`;
/** Nắng của game làm da mặt nhạt đi so với bản vẽ, nên pha ấm lại một chút (cả mặt, tai, cổ). */
const WARM = 'diffuseColor.rgb *= vec3(0.96, 0.85, 0.80);';
/** Bàn tay: cùng tông với mặt; gỡ các vết sẫm ở đầu ngón, giữ khớp và móng. */
const HAND = /* glsl */ `vec3 t = ${TONE}; float l = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) / dot(t, vec3(0.3, 0.6, 0.1)); diffuseColor.rgb = mix(diffuseColor.rgb * 1.3, t * clamp(l * 1.35, 0.74, 1.12), 0.75) * vec3(1.08, 1.03, 1.03);`;

/** Mép vết khâu trên ngực có pháp tuyến quay vào trong: lật ra trước. */
const FACE_OUT = 'if (objectNormal.z < 0.25 && position.z > 0.118 && abs(position.x) < 0.09) objectNormal = normalize(vec3(position.x * 3.0, 0.0, 0.95));';
/** Bỏ việc đảo pháp tuyến ở mặt sau tam giác. */
function oneSide<T extends THREE.Material>(m: T): T { const old = m.onBeforeCompile, base = m.customProgramCacheKey(); m.onBeforeCompile = (s: any, r: any) => { old.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; m.customProgramCacheKey = () => base + '-1mat'; return m; }

/** Mép mảnh hơn một điểm ảnh: lấy màu và pháp tuyến ở trong lòng tam giác, nếu không sẽ có chấm đen dọc viền. */
function fine<T extends THREE.Material>(m: T): T {
  const old = m.onBeforeCompile, base = m.customProgramCacheKey(), C = THREE.ShaderChunk, near = (s: string, c: 'normal_pars_vertex' | 'normal_pars_fragment' | 'color_pars_vertex' | 'color_pars_fragment') => s.replace(`#include <${c}>`, C[c].replace(/varying (vec[34]) (vNormal|vColor);/g, 'centroid varying $1 $2;'));
  m.onBeforeCompile = (s: any, r: any) => { old.call(m, s, r); s.vertexShader = near(near(s.vertexShader, 'normal_pars_vertex'), 'color_pars_vertex'); s.fragmentShader = near(near(s.fragmentShader, 'normal_pars_fragment'), 'color_pars_fragment'); };
  m.customProgramCacheKey = () => base + '-manh'; return m;
}

/** Đôi giày trong hero.glb xoè ra ngoài chừng này so với khớp cổ chân (radian): xoay lại cho mũi giày chỉ đúng hướng cổ chân, kẻo hai bàn chân lúc nào cũng thành hình chữ V. */
const SPLAY = 0.185;
/** Khoác khối 3D lên các khớp `joint`. Trả về lưới đã gộp theo chất liệu và núm điều khiển mí mắt (0 mở, 1 nhắm). */
export function dress(body: Body, joint: Record<string, THREE.Object3D>) {
  const bones = body.joints.map(n => { const b = joint[n]; if (!b) throw new Error(`hero.bin: khung xương thiếu khớp ${n}`); return b; });
  const skeleton = new THREE.Skeleton(bones as THREE.Bone[], body.inverses.map((m, i) => { const s = body.joints[i] === 'fL' ? -1 : body.joints[i] === 'fR' ? 1 : 0; return s ? new THREE.Matrix4().makeRotationY(s * SPLAY).multiply(m) : m; })), shut = { value: 0 }, white = new THREE.Color(0xe8e6e4);
  const src = (n: string) => { const p = body.parts.get(n); if (!p) throw new Error(`hero.bin: thiếu phần ${n}`); return p; }, maps = (n: string) => { const m = src(n).material as THREE.MeshStandardMaterial; for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = 8; return m; };
  const head = maps('Face'), robe = maps('Torso');
  const pbr = (m: THREE.MeshStandardMaterial, o: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, roughness: 1, metalness: 0, ...o });
  const flesh = { color: 0xd0b7ab, roughness: 0.95, specularIntensity: 0.6, sheen: 0.22, sheenRoughness: 0.45, sheenColor: new THREE.Color(0.9, 0.62, 0.5) }, silk = { color: white, sheen: 0.4, sheenRoughness: 0.4, sheenColor: new THREE.Color(0.85, 0.88, 0.92) };
  const chest = art('chest.avif'), face = art('face.avif'); for (const t of [chest, face]) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const gear = art('do.avif', false), gearN = bump('do_n.avif'), coat = art('ao.avif', false), coatN = bump('ao_n.avif'); for (const t of [gear, gearN, coat, coatN]) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
  const list: [string[], THREE.Material][] = [
    [['Face'], regal(oneSide(paint(lit(pbr(head, { ...flesh, side: THREE.DoubleSide }), 'skin'), 'mi', 'uniform float uShut; uniform sampler2D uFace;', SKIN + LID + WARM, { uShut: shut, uFace: { value: face } }, true)), 'skin')],
    [['Neck'], regal(paint(lit(new THREE.MeshPhysicalMaterial(flesh), 'skin'), 'co', 'uniform float uShut; uniform sampler2D uFace;', SKIN + WARM, { uShut: shut, uFace: { value: face } }, true), 'skin')],
    [['HandL', 'HandR'], paint(lit(pbr(robe, flesh), 'skin'), 'tay', '', HAND)],
    // mão: bạc bóng vừa (khe tối đã ghi sẵn ở màu đỉnh), men lam, đá mài vòm
    [['Crown'], regal(fine(lit(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 0.38, color: 0xcccfd3 }))), 'metal')], [['Enamel'], regal(fine(lit(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.30 }))), 'enamel')],
    [['Gem'], regal(fine(lit(new THREE.MeshPhysicalMaterial({ vertexColors: true, color: new THREE.Color(0.5, 1, 0.85), metalness: 0, roughness: 0.10, clearcoat: 1, clearcoatRoughness: 0.04, ior: 1.6 }), 'gem')), 'gem')],
    [['Torso'], regal(paint(lit(pbr(robe, silk), 'silk'), 'co-ao', 'uniform sampler2D uChest;', COLLAR, { uChest: { value: chest } }, false, FACE_OUT), 'cloth')],
    [['Belt'], regal(paint(lit(pbr(robe, silk), 'silk'), 'dai', '', BELT), 'belt')],
    // ống tay, cổ trong, quần, hộ uyển, nẹp vai, ủng: lưới đều dựng từ khối gốc độ nét cao, dùng chung hai ảnh `do.avif` (màu) và `do_n.avif` (nếp vải, chỉ thêu)
    [['SleeveL', 'SleeveR', 'Lapel', 'LegL', 'LegR', 'Hips'], regal(lit(new THREE.MeshPhysicalMaterial({ map: gear, normalMap: gearN, roughness: 0.66, ...silk }), 'silk'), 'cloth')],
    [['Vest'], regal(lit(new THREE.MeshPhysicalMaterial({ map: coat, normalMap: coatN, roughness: 0.66, ...silk }), 'silk'), 'cloth')],
    [['BracerL', 'BracerR', 'GuardL', 'GuardR', 'BootL', 'BootR'], regal(lit(new THREE.MeshPhysicalMaterial({ map: gear, normalMap: gearN, roughness: 0.46, color: white, specularIntensity: 0.7, side: THREE.DoubleSide })), 'gear')],
  ];
  const meshes = list.map(([names, mat]) => {
    const g = names.length > 1 ? mergeGeometries(names.map(n => src(n).geometry)) : src(names[0]).geometry, m = new THREE.SkinnedMesh(g, mat);
    m.name = names[0]; m.bind(skeleton, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
  });
  return { meshes, shut };
}
