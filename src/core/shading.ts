import * as THREE from 'three';
import { fbm2, noise2, ridged2, clamp } from './noise';

export const SUN_DIR = new THREE.Vector3(0.52, 0.5, 0.46).normalize();
/** Khung vẽ cảnh đang cao bao nhiêu điểm ảnh. */
export const VIEW = { h: 1080 };
export const uTime = { value: 0 };
const v3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;

/** Màu trời và sương dùng chung cho bầu trời, mặt biển và mọi vật liệu, để đường chân trời liền mạch. */
/** Đất đá sâu dưới chân, chỉ thấy khi máy quay nằm trong lòng núi mà nhìn xuống: coi như một nền đá tối cách máy bốn mét. `d` là hướng nhìn, `e` là chỗ máy đứng. */
export const DEEP_GLSL = 'vec3 deepRock(sampler2D t, vec3 d, vec3 e){ vec2 p = e.xz + d.xz / max(-d.y, 0.12) * 4.0; return vec3(0.074, 0.073, 0.070) * (0.35 + 1.1 * texture2D(t, p * 0.11).g) * (0.55 + 0.9 * texture2D(t, p * 0.55 + 0.3).b); }\n';
export const SKY_GLSL = /* glsl */ `
const vec3 SUN_DIR = ${v3(SUN_DIR)};
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.0), s = max(dot(d, SUN_DIR), 0.0), a = dot(normalize(d.xz + 1e-5), normalize(SUN_DIR.xz)) * 0.5 + 0.5;
  // chân trời ngả vàng đào phía mặt trời, xanh ngọc phía đối diện; lên cao xanh thẫm dần
  vec3 hz = mix(vec3(0.47,0.66,0.80), vec3(0.86,0.76,0.66), a * a * 0.75), c = mix(hz, vec3(0.21,0.43,0.72), 1.0 - exp(-h * 5.2)); c = mix(c, vec3(0.055,0.165,0.42), 1.0 - exp(-h * 1.9));
  return c + vec3(1.0,0.74,0.46) * (pow(s, 5.0) * 0.13 + pow(s, 42.0) * 0.20);
}
/** Lớp không khí: xa ngả xanh lam, thấp gần mặt biển thì đọng sương trắng. */
vec3 applyAir(vec3 col, vec3 ray, float camY){
  float dist = length(ray); vec3 d = ray / max(dist, 0.001);
  const float B = 0.021; float k = d.y * B; k = abs(k) < 1e-5 ? 1e-5 : k;
  float lo = 0.00062 * exp(-max(camY, 0.0) * B) * (1.0 - exp(-clamp(dist * k, -8.0, 40.0))) / k; lo *= smoothstep(20.0, 260.0, dist);
  vec3 ex = exp(-dist * vec3(0.000165, 0.000215, 0.00030)); vec3 h = normalize(vec3(d.x, max(d.y, 0.0) * 0.4 + 0.02, d.z)), air = skyBase(h);
  col = col * ex + air * vec3(0.86,0.94,1.04) * (1.0 - ex);
  float f = 1.0 - exp(-lo); return mix(col, mix(air, vec3(0.80,0.86,0.91), 0.45), f);
}`;

export function installFog() {
  const C = THREE.ShaderChunk as Record<string, string>;
  C.fog_pars_vertex = `#ifdef USE_FOG\n varying vec3 vFogRay;\n#endif`;
  C.fog_vertex = `#ifdef USE_FOG\n vFogRay = mvPosition.xyz * mat3(viewMatrix);\n#endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vFogRay;\n${SKY_GLSL}\n#endif`;
  C.fog_fragment = `#ifdef USE_FOG\n gl_FragColor.rgb = applyAir(gl_FragColor.rgb, vFogRay, cameraPosition.y);\n#endif`;
}

/** Một texture nhiễu lặp dùng khắp nơi. R: nứt đá, G: cỏ, B: loang lớn, A: hạt mịn. */
export function makeDetailTexture() {
  const N = 512, data = new Uint8Array(N * N * 4), swell = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    const w = fbm2(u * 9, v * 9, 3, 9) * 0.7;
    const crack = Math.pow(1 - Math.abs(noise2(u * 5 + w, v * 5 + w, 5)), 9);
    const crack2 = Math.pow(1 - Math.abs(noise2(u * 13 + w * 1.6, v * 13 - w, 13)), 8);
    const body = 0.62 + fbm2(u * 6, v * 6, 6, 6) * 0.72;
    data[i] = clamp(body - crack * 0.30 - crack2 * 0.05, 0, 1) * 255;
    data[i + 1] = clamp(0.5 + fbm2(u * 24, v * 24, 4, 24) * 0.9, 0, 1) * 255;
    data[i + 2] = clamp(swell[y * N + x] = 0.5 + fbm2(u * 3, v * 3, 4, 3) * 0.95, 0, 1) * 255;
    data[i + 3] = clamp(ridged2(u * 40, v * 40, 2, 40), 0, 1) * 255;
  }
  // độ dốc của sóng tính bằng số thực: lấy hiệu từ ảnh nhiễu 8 bit thì độ dốc nhảy từng nấc, mặt nước soi trời hiện vân như đường đồng mức
  const E = 7, dip = new Uint16Array(N * N * 2), half = THREE.DataUtils.toHalfFloat; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, h = swell[i]; dip[i * 2] = half((swell[y * N + (x + E) % N] - h) * N / E); dip[i * 2 + 1] = half((swell[((y + E) % N) * N + x] - h) * N / E); }
  const set = (t: THREE.DataTexture) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
  return { detail: set(new THREE.DataTexture(data, N, N, THREE.RGBAFormat)), dip: set(new THREE.DataTexture(dip, N, N, THREE.RGFormat, THREE.HalfFloatType)) };
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
