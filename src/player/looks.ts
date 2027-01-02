import * as THREE from 'three';
import { mix, noise2, rng } from '../core/noise';
import { lit } from './herolight';
import { regal } from './regalia';
import { bumps, pending, photo } from '../core/files';

/** Nâu đen tự nhiên, dùng chung cho mọi phần tóc. */
const HAIR = new THREE.Color(0.0590, 0.0540, 0.0506);
/**
 * Ảnh dữ liệu của sợi tóc: R độ sáng, G độ lệch bắt sáng riêng từng sợi, B độ nông sâu (lớp dưới tối hơn), A chỗ có tóc. Gốc ở v = 0, ngọn ở v = 1.
 * `lanes`: 8 lọn đứng cạnh nhau, ngọn so le, hai làn cuối là lông tơ chân tóc; không có `lanes`: phủ kín và lặp ngang, dùng cho phần tóc chải.
 */
function strands(lanes: boolean) {
  const W = 1024, H = 1024, N = W * H, c = [0.5, 0.5, 0.8, 0].map(x => new Float32Array(N).fill(x)), R = rng(lanes ? 5 : 9);
  // tô từng sợi từ lớp dưới lên lớp trên; mỗi sợi sáng ở giữa, dịu dần ra mép, vót ở hai đầu. `X(t)`: vị trí ngang của sợi
  const hair = (X: (t: number) => number, w: number, a: number, e: number, r: number, f: number, b: number) => {
    const ph = R() * 6.28; for (let y = Math.max(0, (a * H) | 0); y < Math.min(H, e * H); y++) {
      const t = y / H, s = (t - a) / (e - a), h = (w / 2) * Math.min(1, s / 0.05 + 0.1) * Math.pow(Math.max(0, 1 - s ** 4), 0.7), x0 = X(t), l = r * (1 + 0.07 * Math.sin(t * 9 + ph)); if (h < 0.05) continue;
      for (let x = Math.floor(x0 - h - 1); x <= x0 + h + 1; x++) { if (lanes && (x < 0 || x >= W)) continue; const o = Math.abs(x + 0.5 - x0), k = Math.min(1, h * 2) * Math.max(0, Math.min(1, h - o + 0.5)); if (k <= 0) continue; const i = y * W + ((x + W) % W), q = Math.min(1, o / h); c[0][i] += (l * (1.06 - 0.26 * q * q) - c[0][i]) * k; c[1][i] += (f - c[1][i]) * k; c[2][i] += (b - c[2][i]) * k; c[3][i] += (1 - c[3][i]) * k; }
    }
  };
  for (let l = 0; l < (lanes ? 8 : 1); l++) {
    const fuzz = lanes && l > 5, n = lanes ? (fuzz ? 34 : 96) : 620;
    for (let i = 0; i < n; i++) {
      const layer = Math.floor((i / n) * 3), b = [0.62, 0.82, 1][layer], w = lanes ? (fuzz ? 5 : mix(10, 4.5, layer / 2)) * mix(0.7, 1.3, R()) : mix(12, 5, layer / 2) * mix(0.6, 1.4, R()), q = lanes ? (R() * 2 - 1) * (layer ? 1 : 0.86) : 0, x = lanes ? (l + 0.5) * (W / 8) : R() * W, ph = R() * 6.28, bow = (R() - 0.5) * (lanes ? 5 : 12), drift = (R() - 0.5) * 22;
      const r = 0.5 + (noise2((x + q * 56) / (lanes ? 26 : 32), l * 3.7, lanes ? 0 : 32) * 0.22 + (R() - 0.5) * 0.28), a = lanes ? (fuzz ? 0.42 * R() : R() * R() * 0.05) : -0.05, e = lanes ? (fuzz ? mix(0.7, 1.3, R()) : mix(0.80, 1.04, Math.pow(R(), 0.6)) * (1 - 0.10 * Math.abs(q) ** 2)) : 1.05;
      // sợi chạy song song trong làn; ngọn lọn nhọn là nhờ dải lưới vót lại, nên nhìn xa hay gần đều sạch nét
      hair(lanes ? t => x + q * (W / 16 - 8) * (1 - (fuzz ? 0.05 : 0.18) * t * t) + bow * Math.sin(t * 3.1 + ph) : t => x + drift * t + bow * Math.sin(t * 3.1 + ph), w, a, e, r, R(), b);
    }
  }
  const d = new Uint8Array(N * 4); for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = (k === 3 && !lanes ? 1 : c[k][i]) * 255;
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.wrapS = lanes ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 16; t.needsUpdate = true; return t;
}

let fibre: THREE.DataTexture | undefined;
/** Ảnh sợi tóc chia làn, làm một lần rồi dùng chung cho nhân vật chính và các đạo hữu. */
export const lanes = () => (fibre ??= strands(true));
let weave: THREE.DataTexture | undefined; /** Ảnh sợi phủ kín, lặp ngang: phần tóc chải. */
export const weft = () => (weave ??= strands(false));
export interface Looks { gown: THREE.Material; tassel: THREE.Material; hair: THREE.MeshLambertMaterial; hairLong: THREE.MeshLambertMaterial; fuzz: THREE.MeshLambertMaterial; comb: THREE.MeshLambertMaterial }

/** Ảnh cắt từ bản vẽ mẫu trong `tripo-ref/`, nằm ở `public/hero/`. */
const fill = (b: Promise<ImageBitmap>, color: boolean) => { const t = new THREE.Texture(); if (color) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 16; pending(b.then(q => { t.image = q; t.needsUpdate = true; })); return t; };
/** `flip`: hàng dưới cùng của ảnh là v = 0. */
export const art = (name: string, flip = true) => fill(photo(`hero/${name}`, flip), true);
/** Ảnh vân nổi, không lật. */
export const bump = (name: string) => fill(bumps(`hero/${name}`, false), false);

export function makeLooks(): Looks {
  // bộ áo dưới đai: một tấm ảnh chung cho mọi mảnh; mặt trong và lớp lót tô màu trơn theo thuộc tính `tone` (rgb, độ phủ)
  const gown = lit(new THREE.MeshPhysicalMaterial({ map: art('gown.avif'), color: 0xffffff, roughness: 0.60, sheen: 0.45, sheenRoughness: 0.40, sheenColor: new THREE.Color(0.85, 0.88, 0.92) }), 'silk'), old = gown.onBeforeCompile;
  gown.onBeforeCompile = (q, r) => {
    old.call(gown, q, r); const N = THREE.ShaderChunk, near = (c: string) => c.replace('varying vec3 vNormal', 'centroid varying vec3 vNormal'); // `centroid`: mép vải mỏng hơn một điểm ảnh vẫn lấy đúng màu, không lấm tấm đen trắng
    q.vertexShader = q.vertexShader.replace('#include <normal_pars_vertex>', near(N.normal_pars_vertex)).replace('void main() {', 'attribute vec4 tone; centroid varying vec4 vTone; centroid varying vec2 vTile;\nvoid main() {\nvTone = tone; vTile = uv;');
    q.fragmentShader = q.fragmentShader.replace('#include <normal_pars_fragment>', near(N.normal_pars_fragment)).replace('void main() {', 'centroid varying vec4 vTone; centroid varying vec2 vTile;\nvoid main() {')
      .replace('#include <map_fragment>', 'float seam = 1.0 - smoothstep(0.0012, 0.0030, abs(vTile.y - 0.021)); // đường chỉ gập gấu ở mặt trong\ndiffuseColor.rgb *= mix(texture2D(map, vTile).rgb, vTone.rgb * (1.0 - 0.32 * seam), clamp(vTone.a, 0.0, 1.0));')
      .replace('#include <opaque_fragment>', 'outgoingLight += vec3(0.030, 0.036, 0.006); // ánh lụa: trong bóng râm màu lam không xỉn và gắt\n{ float top = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); if (top > 0.62) outgoingLight *= (0.62 + 0.34 * (1.0 - exp((0.62 - top) / 0.34))) / top; } // lụa trắng ngoài nắng không loá, còn thấy nếp\n#include <opaque_fragment>');
  };
  gown.customProgramCacheKey = () => 'hero-gown';
  const lock = lanes(), comb = weft(), tress = (map: THREE.Texture, k: number, o: THREE.MeshLambertMaterialParameters = {}) => { const m = lit(new THREE.MeshLambertMaterial({ map, color: HAIR.clone().multiplyScalar(k), side: THREE.DoubleSide, ...o }), 'hair'); m.userData.shade = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, fog: false }); return m; }, card = { alphaToCoverage: true };
  // dây ngọc bội: màu theo đỉnh, độ nhám và ánh kim theo thuộc tính `gloss`
  const tassel = lit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 })), plain = tassel.onBeforeCompile;
  tassel.onBeforeCompile = (q, r) => {
    plain.call(tassel, q, r); q.vertexShader = q.vertexShader.replace('void main() {', 'attribute vec2 gloss; varying vec2 vGloss;\nvoid main() {\nvGloss = gloss;');
    q.fragmentShader = q.fragmentShader.replace('void main() {', 'varying vec2 vGloss;\nvoid main() {').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vGloss.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vGloss.y;');
  };
  tassel.customProgramCacheKey = () => 'hero-tassel';
  return {
    gown: regal(gown, 'gown'), tassel,
    hair: tress(lock, 0.72, card), hairLong: tress(lock, 1, card), fuzz: tress(lock, 0.70, { transparent: true, depthWrite: false }), comb: tress(comb, 0.72), // fuzz: lông tơ ở mép tóc, trộn màu thật với da nên mềm, không lấm tấm
  };
}
