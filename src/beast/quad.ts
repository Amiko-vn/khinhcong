import * as THREE from 'three';
import type { World } from '../world/world';
import { clamp, damp, mix, sstep } from '../core/noise';
import { uTime } from '../core/shading';
import { shape, image } from './art';
import { bytes, photo } from '../core/files';
import { enchant, glow } from './skin';
import { ease, rnd, type Pair } from './spring';
import { Face, mood, type FaceSpec } from './face';
import { HEADS } from './faces';

const V = THREE.Vector3, X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), DOWN = new V(0, -1, 0);
/** Thú bốn chân: lưới, vị trí nghỉ của 27 khớp. Thứ tự xương: hông, lưng, ngực, cổ, cổ, đầu; bốn chân (trước trái, trước phải, sau trái, sau phải) mỗi chân bốn khúc; năm khúc đuôi. */
/** Khối đầu riêng, chi tiết hơn thân: lưới (đã có trọng số xương và mặt nạ hàm, tai), chất liệu, gương mặt. `light`: da đầu sáng gấp mấy ảnh gốc, cho khớp màu với thân; `mouth`: chỗ họng, để phun lửa, phả hơi. */
export interface QuadHead { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; spec: FaceSpec; light: number; shine?: string; mouth?: [number, number, number]; fur?: Fur }
export interface QuadArt { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; head: THREE.Vector3[]; tail: THREE.Vector3[]; face?: QuadHead }
/** Dáng riêng của từng loài. `size`: cao gấp mấy khối gốc; `walk`, `run`: tới tốc độ nào thì đổi sang chạy nước kiệu, phi; `lift`: nhấc chân cao cỡ nào; `sway`: đuôi vẫy; `flex`: lưng cong duỗi lúc phi; `bow`: cúi đầu lúc phi; `soft`: lông đuôi, bờm phất phơ; `tone`: màu đốm tan; `shine`: chỗ nào trên da tự sáng, viết bằng GLSL (`c` là màu da), trả về vec3. */
export interface Breed { /** Màu lông nhân thêm vào ảnh (thú trong đàn mỗi con một sắc). */ coat?: [number, number, number]; /** Ngửa cổ tru bao nhiêu (1 là hết cỡ). */ howl?: number; size: number; walk: number; run: number; lift: number; /** Đuôi phất lên theo gió khi phi, khi vồ (sói, ngựa); thiếu là đuôi giữ nếp cũ. */ flag?: number; sway: number; flex: number; bow: number; soft: number; tone: string; shine: string; rough: number; /** Lúc đấm ngực, vung tay thì dựng người lên bao nhiêu radian (vượn); thiếu thì không dựng. */ stand?: number; /** Lúc nằm thì hạ thân xuống bao nhiêu phần chiều cao chân; loài chân ngắn bụng thấp thì hạ ít. */ lie?: number; /** Bụng cách đất mấy phần, để lúc rút vào mai thì mai chạm đất (rùa). */ belly?: number; /** Loài có móng guốc: lúc rảnh thì cào đất thay vì vươn vai. */ hoof?: boolean; /** Da sáng gấp mấy ảnh gốc. */ light: number; /** Lông mịn phủ thân; loài có vảy thì không ghi. */ fur?: Fur }

/** Lông mịn dùng chung cho cả bầy: một tấm lông ngắn vẽ sẵn (`long-min.avif`, độ cao, 0.5 là phẳng), chiếu lên da theo ba phía ở tư thế gốc nên nhìn sát vẫn thấy từng sợi, lông mượt từ mũi về đuôi, từ lưng xuống chân. `mask`: chỗ nào có lông, viết bằng GLSL (`c` là màu da, `vAt` là chỗ trên thân gốc). */
export interface Fur { k: number; mask: string }
const furMap = { value: null as THREE.Texture | null };
/** Từ ảnh độ cao tính sẵn độ dốc theo hai chiều (g, b), để lông gồ ghề mượt chứ không sần như khi lấy vi phân trên màn hình. */
async function loadFur() {
  const img = await photo('beast/long-min.avif', false), n = img.width, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, n, n).data, o = new Uint8Array(n * n * 4), h = (x: number, y: number) => d[(((n - 1 - y) & (n - 1)) * n + (x & (n - 1))) * 4]; // hàng dưới cùng của ảnh là v = 0
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; o[i] = h(x, y); o[i + 1] = clamp(128 + (h(x + 1, y) - h(x - 1, y)) * 0.5, 0, 255); o[i + 2] = clamp(128 + (h(x, y + 1) - h(x, y - 1)) * 0.5, 0, 255); o[i + 3] = 255; }
  const t = new THREE.DataTexture(o, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const FUR_V = 'varying vec3 vAt, vNat;', FUR_F = /* glsl */ `varying vec3 vAt, vNat; uniform sampler2D uFur; float furH = 0.0; vec3 furG = vec3(0.0);
void furAt(float k) { vec3 w = abs(normalize(vNat)); w *= w; w *= w; w /= w.x + w.y + w.z; vec3 p = vAt * 7.0;
  vec3 a = texture2D(uFur, vec2(p.z * 0.80 - p.y * 0.60 + sign(vNat.x) * 0.31, p.z * 0.60 + p.y * 0.80)).rgb - vec3(0.5, 0.502, 0.502), b = texture2D(uFur, p.xz).rgb - vec3(0.5, 0.502, 0.502), c = texture2D(uFur, p.xy + vec2(0.5, 0.0)).rgb - vec3(0.5, 0.502, 0.502);
  furH = k * (w.x * a.r + w.y * b.r + w.z * c.r); furG = k * (w.x * vec3(0.0, a.b * 0.80 - a.g * 0.60, a.g * 0.80 + a.b * 0.60) + w.y * vec3(b.g, 0.0, b.b) + w.z * vec3(c.g, c.b, 0.0)); }`;
const PAR = [-1, 0, 1, 2, 3, 4, 2, 6, 7, 8, 2, 10, 11, 12, 0, 14, 15, 16, 0, 18, 19, 20, 0, 22, 23, 24, 25];
let furLoad: Promise<THREE.Texture> | null = null;
const held = new Map<string, Promise<QuadArt>>();
/** Hình một loài, ai hỏi cũng nhận cùng một bản; tải hỏng thì lần sau tải lại. */
export const loadQuad = (n: string) => held.get(n) ?? held.set(n, fetchQuad(n).catch(e => { held.delete(n); throw e; })).get(n)!;
async function fetchQuad(n: string): Promise<QuadArt> {
  furMap.value ??= await (furLoad ??= loadFur());
  const [geo, map, nor, buf] = await Promise.all([shape(`${n}.bin`), image(`${n}.avif`, true), image(`${n}-n.avif`, false), bytes(`beast/${n}-xuong.bin`)]);
  const [k, m] = new Uint32Array(buf, 0, 2), F = new Float32Array(buf, 8, k * 6), at = (o: number) => Array.from({ length: k }, (_, i) => new V(F[o + i * 3], F[o + i * 3 + 1], F[o + i * 3 + 2])), b = 8 + k * 24;
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, b, m * 4), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, b + m * 4, m * 4), 4, true));
  return { geo, mat: new THREE.MeshStandardMaterial({ map, normalMap: nor, roughness: 0.75, side: THREE.DoubleSide }), head: at(0), tail: at(k * 3), face: await loadHead(n) };
}
/** Đầu mới của một loài (nếu đã có): `<n>-dau.bin` kèm ảnh, và `<n>-dau-xuong.bin` = số đỉnh, rồi chỉ số xương và trọng số (mỗi thứ bốn byte một đỉnh). */
async function loadHead(n: string): Promise<QuadHead | undefined> {
  const F = HEADS[n]; if (!F) return undefined;
  const [geo, map, nor, buf] = await Promise.all([shape(`${n}-dau.bin`, true), image(`${n}-dau.avif`, true), image(`${n}-dau-n.avif`, false), bytes(`beast/${n}-dau-xuong.bin`)]), m = new Uint32Array(buf, 0, 1)[0];
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(buf, 4, m * 4), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(buf, 4 + m * 4, m * 4), 4, true));
  return { geo, mat: new THREE.MeshStandardMaterial({ map, normalMap: nor, roughness: 0.7, side: THREE.DoubleSide }), spec: F.spec, light: F.light, shine: F.shine, mouth: F.mouth, fur: F.fur };
}

/** Điều bộ muốn có, 0 tới 1 trừ khi ghi khác. */
export interface Act { /** Thu mình lấy đà. */ crouch: number; /** Chồm hai chân trước. */ rear: number; /** Cúi đầu gặm cỏ, uống nước. */ graze: number; /** Ngẩng đầu gầm. */ roar: number; /** Nằm nghỉ. */ lie: number; /** Vươn người lao đi trên không: chân trước vươn, chân sau duỗi. */ leap: number; /** Tát chân trước: -1 tới 1 theo nhịp vung. */ swipe: number; /** Đang bay: chân chạy trên không, không tìm đất. */ air: number; /** Ngửa cổ tru lên trời. */ howl: number; /** Cúi trán chĩa sừng ra trước. */ butt: number; /** Cào đất lấy đà. */ paw: number; /** Rút đầu, đuôi và bốn chân vào mai, mai hạ sát đất (rùa). */ tuck: number; /** Đứng dậy đấm ngực, hai tay thay nhau nện (vượn). */ beat: number; /** Vung cả hai tay quá đầu (vượn). */ heave: number }
const still = (): Act => ({ crouch: 0, rear: 0, graze: 0, roar: 0, lie: 0, leap: 0, swipe: 0, air: 0, howl: 0, butt: 0, paw: 0, tuck: 0, beat: 0, heave: 0 });

interface Leg { b: number; top: THREE.Vector3; foot: THREE.Vector3; l: [number, number, number]; a: [number, number, number]; bend: number; front: boolean; side: number; y: number; down: boolean }
const ang = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(b.z - a.z, -(b.y - a.y)); // 0 là chĩa thẳng xuống, dương là ra trước
const FWD = new V(0, 0, 1), UP = new V(0, 1, 0);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const KEYS: (keyof Act)[] = ['crouch', 'rear', 'graze', 'roar', 'lie', 'leap', 'swipe', 'air', 'howl', 'butt', 'paw', 'tuck', 'beat', 'heave'];
/** Mỗi điệu bộ vào ra trong bao lâu, giây. */
const SOON: Record<keyof Act, number> = { crouch: 0.13, rear: 0.14, graze: 0.2, roar: 0.12, lie: 0.5, leap: 0.08, swipe: 0.04, air: 0.14, howl: 0.28, butt: 0.14, paw: 0.12, tuck: 0.16, beat: 0.16, heave: 0.10 };

export class Quad {
  group = new THREE.Group(); glow = glow(); act = still(); /** Nhìn vào đâu; null thì nhìn thẳng. */ look: THREE.Vector3 | null = null; mesh: THREE.SkinnedMesh; /** Chân nào vừa đặt xuống đất ở khung này. */ steps: THREE.Vector3[] = [];
  private now = still(); private B: THREE.Bone[] = []; private legs: Leg[] = []; private ph = Math.random(); private yaw = 0; private born = false; private turn = 0; private speed = 0; private tilt = new V(0, 1, 0); private aimY = 0; private aimP = 0; private H: number; private age = Math.random() * 20; private uSoft = { value: 0 }; private uWind = { value: 0 }; private body = new V();
  // chuyển động có đà: mỗi cặp là [giá trị, vận tốc] của một lò xo tắt dần
  private actS = Object.fromEntries(KEYS.map(k => [k, [0, 0]])) as Record<keyof Act, Pair>; private yawS: Pair = [0, 0]; private high: Pair = [0, 0]; private spd: Pair = [0, 0]; private aY: Pair = [0, 0]; private aP: Pair = [0, 0]; private nY: Pair = [0, 0]; private cock: Pair = [0, 0]; private lean: Pair = [0, 0]; private tw: Pair[] = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]];
  private last = new V(); private spot = new V(); private fl: Pair = [0, 0]; private flSide = 1; private wasHit = 0; private breath = Math.random() * 6; private tailPh = Math.random() * 6; private rib: [number, number] = [1, 1];
  private idle = { t: rnd(0.5, 3), y: 0, p: 0, tilt: 0, kind: '' as '' | 'lac' | 'cao' | 'vuon' | 'hit', k: 0, len: 1, next: rnd(6, 16) };
  /** Gương mặt sống của khối đầu riêng (loài chưa có đầu riêng thì không có). */ face: Face | null = null; headMesh: THREE.SkinnedMesh | null = null; private feel = mood();
  /** Vừa chạy mệt cỡ nào, 0 tới 1: thở dốc, sườn phập phồng. */ effort = 0; /** Mừng rỡ (thú nhà ở cạnh chủ), 0 tới 1: đuôi vẫy, mắt híp. */ joy = 0;
  constructor(private art: QuadArt, private S: Breed) {
    const h = art.head, B = this.B; h.forEach((_, i) => { const p = i < 27 ? PAR[i] : (i - 27) % 4 ? i - 1 : 22, b = new THREE.Bone(); b.position.copy(h[i]); if (p >= 0) { b.position.sub(h[p]); B[p].add(b); } B.push(b); });
    for (let i = 27; i + 3 < h.length; i += 4) { const d = new V().subVectors(art.tail[i + 3], h[i]).normalize(); this.fan.push({ side: new V().crossVectors(d, FWD).normalize(), ph: (i - 27) * 0.43 + (((i * 7) % 5) - 2) * 0.22, up: d.y, lag: [[0, 0], [0, 0], [0, 0], [0, 0]], open: 0 }); }
    const dress = (mat: THREE.MeshStandardMaterial, light: number, shine = S.shine, fur = S.fur) => { mat.roughness = S.rough; mat.onBeforeCompile = s => { // lông đuôi và bờm phất phơ; vân sáng trên da
      s.uniforms.uTime = uTime; s.uniforms.uSoft = this.uSoft; s.uniforms.uWind = this.uWind;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uSoft, uWind;').replace('#include <skinning_vertex>', `#include <skinning_vertex>
        { float t = 0.0; for (int i = 0; i < 4; i++) { float b = skinIndex[i]; if (b > 21.5) t += skinWeight[i] * (b > 26.5 ? (mod(b - 27.0, 4.0) + 1.6) / 5.0 : (b - 21.0) / 5.0); } float g = atan(position.x, position.y) * 3.0 + position.z * 2.0; transformed += vec3(sin(uTime * 2.1 + g + position.z * 4.0), cos(uTime * 1.7 + g * 1.3) * 0.8, sin(uTime * 1.3 + g) * 0.4) * t * t * uSoft * (0.6 + uWind); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ vec3 c = diffuseColor.rgb; totalEmissiveRadiance += ${shine}; }`);
      if (fur) { // lông mịn: sáng tối theo sợi, và gồ ghề thật dưới nắng
        s.uniforms.uFur = furMap; s.vertexShader = s.vertexShader.replace('void main() {', `${FUR_V}\nvoid main() {\nvAt = position; vNat = normal;`);
        s.fragmentShader = s.fragmentShader.replace('void main() {', `${FUR_F}\nvoid main() {`).replace('#include <map_fragment>', `#include <map_fragment>\n{ vec3 c = diffuseColor.rgb; furAt(clamp(${fur.mask}, 0.0, 1.0)); diffuseColor.rgb *= 1.0 + ${fur.k.toFixed(2)} * furH; }`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec3 q = -vViewPosition, sx = dFdx(q), sy = dFdy(q), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); vec2 dh = vec2(dot(furG, dFdx(vAt)), dot(furG, dFdy(vAt))) * ${(fur.k * 2.4).toFixed(3)}; normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2)); }`);
      }
    };
    mat.color.setScalar(light); if (S.coat) mat.color.multiply(new THREE.Color(...S.coat)); enchant(mat, this.glow, S.tone, [0.7, 1.9]); mat.customProgramCacheKey = () => `quad-${S.tone}-${shine}-${fur?.k}-${fur?.mask}`; return mat; };
    const mat = dress(art.mat.clone(), S.light);
    const m = this.mesh = new THREE.SkinnedMesh(art.geo, mat); m.add(B[0]); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(B)); m.scale.setScalar(S.size); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new V(0, 0.5, 0), 1.6); m.frustumCulled = true; this.group.add(m); this.uSoft.value = S.soft; this.H = h[0].y;
    if (art.face) { // đầu riêng: cùng bộ xương với thân, thêm gương mặt sống
      const F = art.face, face = this.face = new Face(F.spec); face.origin.copy(h[5]); const hm = new THREE.SkinnedMesh(F.geo, face.dress(dress(F.mat.clone(), F.light, F.shine, F.fur))); m.add(hm); hm.bind(m.skeleton, m.bindMatrix); hm.castShadow = hm.receiveShadow = true; hm.boundingSphere = m.boundingSphere; this.headMesh = hm;
    }
    for (let i = 0; i < 4; i++) { const b = 6 + i * 4, p = [h[b], h[b + 1], h[b + 2], h[b + 3]]; this.legs.push({ b, top: p[0], foot: p[3].clone(), l: [p[0], p[1], p[2]].map((q, j) => Math.hypot(p[j + 1].y - q.y, p[j + 1].z - q.z)) as [number, number, number], a: [ang(p[0], p[1]), ang(p[1], p[2]), ang(p[2], p[3])], bend: Math.sign(wrap(ang(p[0], p[1]) - ang(p[0], p[2]))) || 1, front: i < 2, side: Math.sign(p[0].x) || 1, y: 0, down: true }); }
    for (const i of [0, 2]) { const p = this.legs[i].foot, q = this.legs[i + 1].foot, m = (p.z + q.z) / 2; p.z = mix(m, p.z, 0.3); q.z = mix(m, q.z, 0.3); } // khối gốc đứng chân trước chân sau, đưa về gần ngang nhau
  }
  /** Chỗ một khớp đang đứng, toạ độ thế giới. */
  at(i: number, out = new V()) { return this.B[i].getWorldPosition(out); }
  /** Xương mang khối đầu. */ get headBone() { return this.B[5]; }
  /** Cao độ của gan bàn chân thấp nhất lúc này. */
  get sole() { let y = 1e9; for (const L of this.legs) y = Math.min(y, this.at(L.b + 3).y - L.foot.y * this.S.size); return y; }
  /** Chỗ của một vật cài vào khớp `i`, `p` là toạ độ trên khối gốc lúc nghỉ. */
  mount(i: number, p: [number, number, number], out: THREE.Matrix4) { const h = this.art.head[i]; return out.makeTranslation(p[0] - h.x, p[1] - h.y, p[2] - h.z).premultiply(this.B[i].matrixWorld); }
  /** Cỡ con thú; và 0 tới 1 lúc đang thở ra. */
  get size() { return this.S.size; } get exhale() { return 0.5 - 0.5 * Math.cos(this.breath - 0.6); }
  /** Hướng cái đầu đang quay ra. */
  front(out = new V()) { return out.set(0, 0, 1).transformDirection(this.B[5].matrixWorld); }
  /** Một điểm trên khối đầu gốc (sừng, gạc) đang ở đâu ngoài đời. */
  tip(p: [number, number, number], out = new V()) { return out.set(...p).sub(this.art.head[5]).applyMatrix4(this.B[5].matrixWorld); }
  get mouth() { const m = this.art.face?.mouth; return (m ? new V(...m) : this.art.tail[5].clone()).sub(this.art.head[5]).applyMatrix4(this.B[5].matrixWorld); }
  /** Nhiều đuôi xoè quạt: mỗi đuôi bốn khúc, `side` là trục gập ra sau hay hất ra trước, `ph` là nhịp riêng. */
  private fan: { side: THREE.Vector3; ph: number; up: number; lag: Pair[]; open: number }[] = []; private fanPh = Math.random() * 6; private fq = new THREE.Quaternion(); private fe = new THREE.Quaternion();
  /** Chín đuôi: nghỉ thì uốn lượn so le, chạy thì vuốt ra sau thành dải, giận thì xoè căng và quất chót, gầm thì bùng lên. */
  private fans(dt: number, ga: number, rage: number, glad: number, shake: number) {
    const A = this.now, fierce = Math.max(rage, A.crouch * 0.7), burst = Math.max(A.roar, A.howl * 0.8, A.heave * 0.5); this.fanPh += dt * (1.15 + ga * 3.2 + fierce * 1.1 + glad * 2);
    this.fan.forEach((f, j) => {
      f.open += (burst * 0.34 + fierce * 0.16 + glad * 0.10 - ga * 0.34 - A.leap * 0.30 - f.open) * damp(4.5 - (j % 3) * 0.8, dt); // mỗi đuôi bùng lên sớm muộn hơn nhau một chút
      for (let i = 0; i < 4; i++) {
        const lag = ease(f.lag[i], this.turn, 0.12 + i * 0.07, dt), w = this.fanPh - i * 0.85 + f.ph, k = (0.055 + i * 0.045) * (1 - ga * 0.35), whip = fierce * (i / 3) ** 2 * 0.26 * Math.sin(this.age * 7.4 - i * 1.0 + f.ph * 1.7) * (0.55 + 0.45 * Math.sin(this.age * 1.1 + f.ph));
        const a = f.open * (i ? 0.55 : 0.8) + k * Math.sin(w) + whip + clamp(this.high[1] * 0.02, -0.2, 0.2) * f.up * (i ? 0.5 : 0.3), b = k * 0.85 * Math.sin(w * 0.73 + f.ph * 2.1) + glad * 0.08 * Math.sin(this.age * 9 - i * 0.7 + f.ph) + shake * 0.10, c = clamp((lag - this.turn) * 0.10 - lag * 0.05, -0.16, 0.16);
        this.fq.setFromAxisAngle(f.side, a); this.fe.setFromAxisAngle(FWD, b); this.fq.multiply(this.fe); this.fe.setFromAxisAngle(UP, c); this.B[27 + j * 4 + i].quaternion.copy(this.fe.multiply(this.fq));
      }
    });
  }
  /** `pos`: chỗ đứng (mặt đất), `yaw`: hướng thân, `v`: tốc độ đi tới, mét mỗi giây; `world`: có thì từng chân tự tìm mặt đất. */
  pose(dt: number, pos: THREE.Vector3, yaw: number, v: number, world: World | null, pitch = 0) {
    const S = this.S, A = this.now, B = this.B, z = S.size, H = this.H, h = Math.min(dt, 1 / 30);
    if (!this.born || this.last.distanceToSquared(pos) > 16) { this.born = true; this.yawS[0] = yaw; this.yawS[1] = 0; this.high[0] = pos.y; this.high[1] = 0; this.spd[0] = v; this.spd[1] = 0; } // vừa hiện ra hay vừa độn hình tới chỗ khác: đặt thẳng vào chỗ mới
    this.last.copy(pos); this.age += dt; for (const k of KEYS) A[k] = ease(this.actS[k], this.act[k], SOON[k], dt);
    // thân đổi hướng, đổi độ cao, đổi tốc độ đều có đà: không khựng lúc bắt đầu, không giật lúc dừng
    ease(this.yawS, this.yawS[0] + wrap(yaw - this.yawS[0]), 0.09, dt); yaw = this.yaw = this.yawS[0]; this.turn = mix(this.turn, clamp(this.yawS[1], -4, 4), damp(8, dt)); ease(this.high, pos.y, pos.y - this.high[0] > 0.5 ? 0.15 : 0.055, dt); pos = this.spot.set(pos.x, this.high[0], pos.z); ease(this.spd, v, 0.11, dt); this.speed = this.spd[0];
    const sp = Math.max(0, this.speed), pivot = Math.min(1, Math.abs(this.turn) * 0.6) * (1 - sstep(0, 1.5, sp)), W = S.walk, R = S.run;
    // ba nước: đi, kiệu, phi. Độ dài sải chân theo tốc độ, nên chân không trượt trên đất
    const tr = sstep(W * 0.8, W * 1.25, sp), ga = Math.max(sstep(R * 0.8, R * 1.2, sp), A.air), go = Math.max(sstep(0.05, 0.6, sp), pivot * 0.8, A.air), rate = Math.max((0.55 + 0.42 * Math.sqrt(sp / (H * z))) * mix(1, 1.25, tr) * mix(1, 0.9, ga), pivot * 0.9) / Math.sqrt(H * z), duty = mix(mix(0.66, 0.5, tr), 0.30, ga);
    this.ph = (this.ph + dt * rate * Math.min(1, go * 2) * (A.air > 0.5 ? 0.62 : 1)) % 1; const stride = mix((sp / rate) * duty / z, 0.62 * H, A.air), off = [mix(mix(0.25, 0.5, tr), 0.50, ga), mix(mix(0.75, 0, tr), 0.62, ga), mix(0, 0, ga), mix(mix(0.5, 0.5, tr), 0.12, ga)];
    // hơi thở: chạy càng lâu càng dốc; trúng đòn thì cả thân giật nảy rồi mới trụ lại
    const G = this.glow, rage = G.uRage.value, hit = G.uHit.value; if (hit > this.wasHit + 0.25) { this.fl[1] += 7 * Math.min(1.3, hit); this.flSide = Math.random() < 0.5 ? -1 : 1; } this.wasHit = hit; this.fl[1] += (-170 * this.fl[0] - 15 * this.fl[1]) * h; this.fl[0] += this.fl[1] * h; const F = this.fl[0];
    this.effort = clamp(this.effort + dt * (sstep(R * 0.6, R * 1.1, sp) * 0.3 - 0.06), 0, 1); this.breath += dt * (1.5 + 7 * this.effort); const br = Math.sin(this.breath), deep = 0.012 + 0.026 * this.effort; ease(this.lean, clamp(-this.spd[1] * 0.009, -0.11, 0.13), 0.16, dt);
    // lúc thong thả: mắt nhìn quanh, thỉnh thoảng rùng mình, cào đất, vươn vai, hít gió
    const quiet = (1 - sstep(0.3, 2.5, sp)) * (1 - Math.min(1, rage * 3)) * (1 - A.crouch) * (1 - A.graze) * (1 - A.rear) * (1 - G.uDie.value), I = this.idle;
    I.t -= dt; if (I.t < 0) { I.t = rnd(1.6, 5.2); if (Math.random() < 0.38) I.y = I.p = 0; else { I.y = rnd(-0.95, 0.95); I.p = rnd(-0.14, 0.26); } I.tilt = Math.random() < 0.3 ? rnd(-0.22, 0.22) : 0; }
    if (quiet > 0.9 && !this.look && A.lie < 0.1) I.next -= dt; if (I.kind && ((I.k += dt / I.len) >= 1 || quiet < 0.5)) I.kind = ''; if (!I.kind && I.next < 0) { I.next = rnd(9, 22); const r = Math.random(); I.kind = r < 0.4 ? 'lac' : r < 0.75 ? (S.hoof ? 'cao' : 'vuon') : 'hit'; I.len = I.kind === 'lac' ? 0.9 : I.kind === 'hit' ? 2.2 : 1.9; I.k = 0; }
    const env = I.kind ? Math.sin(I.k * Math.PI) : 0, hold = I.kind ? sstep(0, 0.28, I.k) * sstep(1, 0.72, I.k) : 0, shake = I.kind === 'lac' ? env * Math.sin(I.k * 34) : 0, paw = Math.max(I.kind === 'cao' ? env : 0, A.paw), pawT = A.paw > 0.05 ? this.age * 9 : I.k * 12.566, bowF = I.kind === 'vuon' ? hold : 0, sniff = I.kind === 'hit' ? hold : 0;
    // thân: nhấp nhô, nghiêng theo dốc và theo khúc quanh
    this.group.position.copy(pos); const f = new V(Math.sin(yaw), 0, Math.cos(yaw)), s = new V(f.z, 0, -f.x), up = new V(0, 1, 0);
    if (world && A.air < 0.5) { const L = Math.abs(this.legs[0].foot.z - this.legs[2].foot.z) * z * 0.5, q = (d: THREE.Vector3, k: number) => world.raycast(this.body.copy(pos).addScaledVector(d, k).setY(pos.y + 2.2 * z), DOWN, 5 * z)?.point.y ?? pos.y, a = q(f, L), b = q(f, -L), c = clamp((a - b) / (2 * L), -0.8, 0.8); up.copy(f).multiplyScalar(-c).add(new V(0, 1, 0)).normalize(); }
    this.tilt.lerp(up, damp(8, dt)).normalize(); const slope = Math.atan2(-this.tilt.dot(f), this.tilt.y); this.group.quaternion.setFromAxisAngle(new V(0, 1, 0), yaw); this.group.updateMatrixWorld();
    const g = this.ph * 6.283, bob = go * mix(mix(0.012 * Math.sin(g * 2 + 0.6), 0.028 * Math.sin(g * 2), tr), 0.075 * Math.sin(g + 1.1), ga) * H, gp = ga * 0.13 * Math.sin(g + 2.6), flex = ga * S.flex * Math.sin(g + 0.4), shift = quiet * (1 - A.lie) * Math.sin(this.age * 0.37 + 1.3); // đứng yên thì dồn trọng tâm từ bên này sang bên kia
    const up2 = Math.max(A.beat, A.heave), low = A.crouch * 0.24 + A.lie * (S.lie ?? 0.62) + (A.tuck * (S.belly ?? 0)) / H, root = B[0], base = this.art.head[0]; root.position.set(shift * 0.02 * H, base.y + bob + Math.tan(clamp(slope, -0.7, 0.7) * 0.9) * base.z /* gốc xoay là hông: lên dốc thì hông thấp xuống */ - low * H + A.leap * 0.02 - Math.max(0, F) * 0.05 * H + br * deep * 0.12 * H, base.z - A.crouch * 0.10 * H - A.rear * 0.10 - bowF * 0.05 * H);
    const P0 = -slope * 0.9 - pitch - A.rear * 0.72 - up2 * (S.stand ?? 0) + A.crouch * 0.10 + gp + A.leap * -0.16 + this.lean[0] + bowF * 0.20 + A.graze * 0.12 - A.howl * 0.10 + A.butt * 0.09, roll = clamp(-this.turn * sp * 0.012, -0.28, 0.28) + (1 - ga) * go * 0.025 * Math.sin(g) + shift * 0.022 + shake * 0.03;
    root.rotation.set(P0, clamp(this.turn * -0.05, -0.12, 0.12), roll, 'YXZ'); const bendY = clamp(this.turn * 0.10, -0.32, 0.32) + A.swipe * 0.10, wave = go * (1 - ga) * 0.045 * Math.sin(g + 0.5); // đi thì sống lưng uốn theo nhịp chân
    B[1].rotation.set(flex * 0.6 - A.leap * 0.05 + br * deep * 0.3, bendY * 0.5 + wave, go * (1 - ga) * 0.03 * Math.sin(g + 1) - shift * 0.015, 'YXZ'); B[2].rotation.set(-flex * 0.5 + A.crouch * 0.10 - A.lie * 0.05 + br * deep * 0.5 + F * 0.14, bendY * 0.5 - wave, -A.swipe * 0.08 + shake * 0.05, 'YXZ');
    { const rx = 1 + deep * br, ry = 1 + deep * 0.8 * br; this.rib[0] = rx; this.rib[1] = ry; B[2].scale.set(rx, ry, 1); for (const i of [3, 6, 10]) B[i].scale.set(1 / rx, 1 / ry, 1); } // lồng ngực nở ra theo hơi thở; cổ và chân trước không nở theo
    // đầu và cổ: mắt tới trước, rồi đầu, rồi cổ; giữ thăng bằng khi thân chúc lên chúc xuống
    let ty = clamp(this.turn * 0.22, -0.5, 0.5) + I.y * quiet * (1 - 0.4 * A.lie), tp = I.p * quiet, cock = I.tilt * (1 - Math.min(1, rage * 3)) * (1 - A.graze);
    if (this.look) { const d = this.look.clone().sub(this.at(5)), l = Math.hypot(d.x, d.z); ty = clamp(wrap(Math.atan2(d.x, d.z) - yaw), -1.25, 1.25); if (Math.abs(wrap(Math.atan2(d.x, d.z) - yaw)) > 2.2) ty *= 0.4; tp = clamp(-Math.atan2(d.y, l), -0.8, 0.7); }
    ease(this.aY, ty, 0.16, dt, 6); ease(this.aP, tp, 0.16, dt, 5); ease(this.nY, ty, 0.30, dt, 4.5); ease(this.cock, cock, 0.22, dt); this.aimY = this.aY[0]; this.aimP = this.aP[0]; const hy = this.aY[0], ny = this.nY[0];
    const hp = this.aimP * (1 - A.graze) - (P0 + B[1].rotation.x + B[2].rotation.x) * 0.75 + ga * S.bow + A.graze * 2.0 - A.roar * 0.55 + go * (1 - ga) * 0.035 * Math.sin(g * 2) + A.crouch * 0.22 - A.howl * 1.30 * (S.howl ?? 1) + A.butt * 0.95 - F * 0.45 + paw * 0.24 - sniff * (0.5 + 0.03 * Math.sin(this.age * 17));
    B[3].rotation.set(hp * 0.42 - ga * 0.05, ny * 0.34, shake * 0.10, 'YXZ'); B[4].rotation.set(hp * 0.36, (ny + hy) * 0.165, shake * 0.16 + this.flSide * F * 0.12, 'YXZ');
    B[5].rotation.set(hp * 0.22 - A.graze * (1.12 - 0.07 * Math.sin(this.age * 5.3) * Math.max(0, Math.sin(this.age * 0.8))) /* cổ chúi xuống mà mõm vẫn hướng ra trước; thỉnh thoảng nhấm nháp */ - ga * S.bow * 0.7 - A.roar * 0.1 - A.howl * 0.25 * (S.howl ?? 1) + A.butt * 0.42 + Math.sin(this.age * 0.7) * 0.02, hy * 0.33 + (hy - ny) * 0.2, Math.sin(this.age * 0.43) * 0.05 * (1 - go) + shake * 0.22 + this.flSide * F * 0.28 + this.cock[0] - clamp((hy - ny) * 0.3, -0.2, 0.2), 'YXZ');
    { const c = this.art.head, k = A.tuck; B[3].position.subVectors(c[3], c[2]); B[22].position.subVectors(c[22], c[0]); if (k > 1e-3) { const n = c[5].z - c[3].z + 0.06; B[3].position.z -= k * n; B[3].position.y -= k * (c[5].y - c[3].y) * 0.5; B[3].scale.multiplyScalar(1 - 0.42 * k); B[22].position.z += k * 0.16; B[22].scale.setScalar(1 - 0.72 * k); } else B[22].scale.setScalar(1); } // rút đầu đuôi vào mai
    // đuôi: sóng chạy dọc, văng theo quán tính khi thân quay và khi nhảy; giận thì chót đuôi quất, mừng thì vẫy
    this.tailPh += dt * (1.5 + ga * 5); const glad = this.joy * (1 - Math.min(1, rage * 2)), lash = Math.max(rage, A.crouch * 0.6);
    for (let i = 0; i < 5; i++) { const lag = ease(this.tw[i], this.turn, 0.09 + i * 0.08, dt), w = this.tailPh - i * 0.75, k = 0.10 + i * 0.05;
      B[22 + i].rotation.set((i ? 0.4 : 1) * (Math.sin(w * 0.7) * 0.06 * S.sway + (P0 * (i ? 0 : -0.6)) + ga * (i ? 0.02 : 0.18) - A.roar * 0.10) + (S.flag ?? 0) * (i ? 0.16 : 0.62) * Math.min(1.2, ga * 1.1 + A.leap) + clamp(this.high[1] * 0.025, -0.25, 0.25) * (i ? 0.5 : 1) - F * 0.25 + glad * 0.10,
        S.sway * k * Math.sin(w) * (1 - 0.6 * lash) + clamp((lag - this.turn) * 0.12 - lag * 0.06, -0.15, 0.15) * Math.min(1, 0.4 + S.sway * 0.6) + lash * Math.min(1, S.sway) * (i / 4) ** 2 * 0.32 * Math.sin(this.age * 9.5 - i * 0.9) * (0.6 + 0.4 * Math.sin(this.age * 1.3)) + glad * (0.25 + i * 0.07) * Math.sin(this.age * 12 - i * 0.6), 0, 'YXZ'); }
    if (this.fan.length) this.fans(dt, ga, rage, glad, shake);
    this.uWind.value = mix(this.uWind.value, clamp(sp * 0.10, 0, 1.4) + A.air * 0.8 + Math.abs(shake) * 1.2, damp(3, dt)); this.group.updateMatrixWorld(true);
    if (this.face) { const M = this.feel; M.rage = rage; M.roar = Math.max(Math.min(1, A.roar), A.howl * 0.62); M.hit = Math.min(1, hit); M.rest = A.lie * (1 - G.uDie.value); M.dead = G.uDie.value; M.joy = glad; M.stalk = A.crouch * (1 - A.roar); M.pant = this.effort; M.look = this.look; this.face.update(dt, B[5], M); }
    // chân: bàn chân đi theo quỹ đạo, rồi giải khớp cho khít
    this.steps.length = 0; const inv = new THREE.Matrix4(), T = new V(), W1 = new V(), ground = !!world && A.air < 0.5 && A.leap < 0.4;
    this.legs.forEach((L, i) => {
      const p = (this.ph + off[i]) % 1, stance = p < duty, u = stance ? p / duty : (p - duty) / (1 - duty), e = u * u * (3 - 2 * u); let zf = stance ? stride * (0.5 - u) : stride * (e - 0.5), y = stance ? 0 : Math.sin(Math.PI * Math.min(1, u * 1.06)) * S.lift * H * mix(1, 1.7, ga), curl = stance ? 0 : Math.sin(Math.PI * u); zf *= go; y *= go; curl *= go;
      T.set(L.foot.x, L.foot.y + y, L.foot.z + zf + pivot * 0.1 * Math.sin(p * 6.283) * L.side * Math.sign(this.turn));
      if (A.leap > 0.01) { T.y = mix(T.y, L.foot.y + H * (L.front ? 0.46 : 0.18), A.leap); T.z = mix(T.z, L.foot.z + H * (L.front ? 0.62 : -0.72), A.leap); curl = mix(curl, 0.25, A.leap); }
      if (A.rear > 0.01 && L.front) { T.y += A.rear * H * (0.62 + 0.10 * Math.sin(this.age * 7 + i * 2)); T.z += A.rear * H * 0.30; curl = Math.max(curl, A.rear * 0.8); }
      if (L.front && Math.abs(A.swipe) > 0.01 && i === 1) { const q = Math.abs(A.swipe); T.y += q * H * 0.62; T.z += q * H * 0.55; T.x += A.swipe * H * 0.42; }
      if (A.lie > 0.01) { T.z = mix(T.z, L.front ? L.top.z + (L.l[0] + L.l[1] + L.l[2]) * 0.90 : L.foot.z + H * 0.68 * (S.lie ?? 0.62), A.lie); T.x *= 1 + A.lie * (L.front ? 0.15 : 0.5); } // nằm: duỗi hai chân trước, gập hai chân sau dưới bụng
      if (A.air > 0.01) { T.y += A.air * H * 0.08; }
      if (bowF > 0.01 && L.front) T.z += bowF * H * 0.30; // vươn vai: hai chân trước duỗi ra, ngực hạ xuống
      if (up2 > 0.01 && L.front) { // tay làm việc theo chỗ vai đang đứng chứ không theo mặt đất
        const arm = L.l[0] + L.l[1] + L.l[2], sh = B[L.b].getWorldPosition(W1).sub(pos).applyAxisAngle(Y, -yaw).divideScalar(z), q = Math.sin(this.age * 15 + (i ? Math.PI : 0)), bt = A.beat / (A.beat + A.heave);
        const bx = L.foot.x * 0.42, by = sh.y - arm * 0.30, bz = sh.z + arm * (0.30 + 0.20 * Math.max(0, q)), hx = L.foot.x * 0.8, hy = sh.y + arm * 0.72, hz = sh.z + arm * 0.12; T.x = mix(T.x, mix(hx, bx, bt), up2); T.y = mix(T.y, mix(hy, by, bt), up2); T.z = mix(T.z, mix(hz, bz, bt), up2); curl = mix(curl, 0.9, up2 * bt);
      }
      if (paw > 0.01 && i === 0) { const c = pawT; T.y += paw * Math.max(0, Math.sin(c)) * H * 0.20; T.z += paw * (Math.cos(c) * 0.14 + 0.08) * H; curl = Math.max(curl, paw * 0.6); } // cào đất hai nhịp
      T.multiplyScalar(z); T.applyMatrix4(this.group.matrixWorld);
      if (ground) { const h = L.front && up2 > 0.5 ? null : world!.raycast(W1.copy(T).setY(pos.y + 1.6 * z), DOWN, 3.4 * z), want = h ? clamp(h.point.y - pos.y, -0.55 * z * H, 0.55 * z * H) : 0; L.y = mix(L.y, want, damp(16, dt)); } else L.y *= 1 - damp(8, dt); T.y += L.y;
      if (stance && !L.down && go > 0.5) this.steps.push(T.clone()); L.down = stance;
      const par = B[PAR[L.b]]; T.applyMatrix4(inv.copy(par.matrixWorld).invert()).sub(B[L.b].position); if (L.front) { T.x *= this.rib[0]; T.y *= this.rib[1]; } // về hệ của xương cha
      const lat = Math.atan2(T.x - (L.foot.x - L.top.x), Math.max(0.05, -T.y)), pr = Math.asin(clamp(new V(0, 1, 0).transformDirection(inv).z, -1, 1)); // độ chúc của thân, để bàn chân vẫn bằng với đất
      const [l1, l2, l3] = L.l, want = L.a[2] - pr * 0.9 + curl * (L.front ? -1.05 : -0.75) + (stance ? (0.5 - u) * 0.30 * go * Math.min(1, stride / H) : 0), ay = T.y + Math.cos(want) * l3, az = T.z - Math.sin(want) * l3, d = clamp(Math.hypot(ay, az), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.998), dir = Math.atan2(az, -ay), c1 = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), t1 = dir + L.bend * c1, ky = -Math.cos(t1) * l1, kz = Math.sin(t1) * l1, ey = -Math.cos(dir) * d, ez = Math.sin(dir) * d, t2 = Math.atan2(ez - kz, -(ey - ky)), t3 = Math.atan2(T.z - ez, -(T.y - ey));
      const r1 = wrap(L.a[0] - t1), r2 = wrap(L.a[1] - t2), r3 = wrap(L.a[2] - t3), rp = pr + curl * (L.front ? 0.9 : 0.7); // quay quanh +x thì mũi chân ra sau, nên dấu ngược lại
      B[L.b].quaternion.setFromAxisAngle(Z, clamp(lat, -0.6, 0.6)).multiply(new THREE.Quaternion().setFromAxisAngle(X, r1)); B[L.b + 1].quaternion.setFromAxisAngle(X, wrap(r2 - r1)); B[L.b + 2].quaternion.setFromAxisAngle(X, wrap(r3 - r2)); B[L.b + 3].quaternion.setFromAxisAngle(X, wrap(rp - r3));
      const k = A.tuck, c = this.art.head; B[L.b].position.subVectors(c[L.b], c[PAR[L.b]]); if (k > 1e-3) { B[L.b].position.x *= 1 - 0.45 * k; B[L.b].position.z -= Math.sign(c[L.b].z - (c[0].z + c[2].z) / 2) * k * 0.12; B[L.b].position.y += k * 0.02; if (L.front) B[L.b].scale.multiplyScalar(1 - 0.6 * k); } if (!L.front) B[L.b].scale.setScalar(1 - 0.6 * k); // rút bốn chân vào mai
    });
    this.group.updateMatrixWorld(true);
  }
}
