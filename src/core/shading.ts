import * as THREE from 'three';
import { fbm2, noise2, ridged2, clamp } from './noise';

export const SUN_DIR = new THREE.Vector3(0.52, 0.5, 0.46).normalize();
/** Khung vẽ cảnh đang cao bao nhiêu điểm ảnh. */
export const VIEW = { h: 1080 };
export const uTime = { value: 0 };
const v3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;

/** Màu trời và sương dùng chung cho bầu trời, mặt biển và mọi vật liệu, để đường chân trời liền mạch. */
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
  const N = 512, data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    const w = fbm2(u * 9, v * 9, 3, 9) * 0.7;
    const crack = Math.pow(1 - Math.abs(noise2(u * 5 + w, v * 5 + w, 5)), 9);
    const crack2 = Math.pow(1 - Math.abs(noise2(u * 13 + w * 1.6, v * 13 - w, 13)), 8);
    const body = 0.62 + fbm2(u * 6, v * 6, 6, 6) * 0.72;
    data[i] = clamp(body - crack * 0.30 - crack2 * 0.05, 0, 1) * 255;
    data[i + 1] = clamp(0.5 + fbm2(u * 24, v * 24, 4, 24) * 0.9, 0, 1) * 255;
    data[i + 2] = clamp(0.5 + fbm2(u * 3, v * 3, 4, 3) * 0.95, 0, 1) * 255;
    data[i + 3] = clamp(ridged2(u * 40, v * 40, 2, 40), 0, 1) * 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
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
