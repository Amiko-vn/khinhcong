import * as THREE from 'three';
import { uTime } from '../core/shading';
import { outdoors } from '../world/plant';
import { shape } from '../beast/art';

/** Số đo của một người, lấy từ khối 3D (mét, chân ở y = 0, mặt quay về +Z). */
export interface Build {
  file: string; /** Khớp cổ. */ neck: number; /** Gập người từ đâu trở lên khi cúi chào, và cúi sâu bao nhiêu. */ waist: number; bow: number;
  /** Hai mắt: tâm x, y, nửa bề rộng, nửa bề cao; và độ xếch (đuôi mắt cao hơn khoé trong bao nhiêu phần). */ eyes: [number, number, number, number][]; tilt: number; front: number; lid: [number, number, number];
  /** Tà áo lay từ gót lên tới đâu, tay áo rộng bắt đầu từ bề ngang nào, giữa độ cao nào. */ hem: number; sleeve: [number, number, number]; /** Đuôi tóc sau lưng. */ hair: number;
  /** Vật cứng cầm trên tay (kiếm, khay thuốc, đàn): hộp không được lay: x0, x1, y0, y1, z0. */ stiff?: [number, number, number, number, number];
  /** Hai bàn tay gảy đàn. */ hands?: [number, number, number][];
}

const HEAD = /* glsl */ `
uniform float uTime, uSeed, uBow, uNeck, uWaist, uHem, uHair, uFar; uniform vec3 uTurn, uSleeve, uHandL, uHandR; uniform vec4 uPlay, uStiffA; uniform float uStiffZ; varying vec3 vRest, vRound; uniform vec3 uFace;
mat3 rx(float a){ float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
mat3 ry(float a){ float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
mat3 rz(float a){ float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
/** Thở, ngoái đầu, cúi chào, tà áo và tóc lay theo gió. Vị trí ở tư thế gốc quyết định hết, không cần khung xương. */
void live(inout vec3 p, inout vec3 n){
  vec3 q = p; float t = uTime + uSeed * 7.0, back = smoothstep(-0.02, -0.07, q.z);
  float gust = 0.55 + 0.45 * sin(t * 0.37 + sin(t * 0.23) * 1.7);
  float rigid = uStiffA.y > uStiffA.x ? step(uStiffZ, q.z) * step(uStiffA.x, q.x) * step(q.x, uStiffA.y) * step(uStiffA.z, q.y) * step(q.y, uStiffA.w) : 0.0, soft = 1.0 - rigid;
  // tà áo, tay áo, tóc sau lưng
  float hem = smoothstep(uHem, 0.03, q.y) * smoothstep(0.02, 0.12, length(q.xz)), slv = smoothstep(uSleeve.x, uSleeve.x + 0.07, abs(q.x)) * smoothstep(uSleeve.z, uSleeve.y, q.y) * smoothstep(uSleeve.y * 0.35, uSleeve.y * 0.6, q.y);
  float tress = back * smoothstep(uNeck, uHair, q.y) * step(uHair - 0.06, q.y) * smoothstep(0.24, 0.15, abs(q.x));
  vec2 w = vec2(sin(t * 1.25 + q.y * 3.1 + q.z * 5.0), sin(t * 1.02 + q.x * 5.0 + q.y * 2.4 + 1.3));
  p.xz += w * gust * soft * (hem * 0.016 + slv * 0.012) + vec2(w.x * 0.6, -0.5 - 0.5 * w.y) * gust * tress * 0.013;
  // thở: ngực nở, vai nhấc
  float br = sin(t * 1.35), ch = smoothstep(uWaist, uNeck - 0.16, q.y) * smoothstep(uNeck + 0.02, uNeck - 0.10, q.y); p.z += br * 0.0035 * ch * soft * smoothstep(-0.10, 0.10, q.z); p.y += br * 0.0030 * smoothstep(uWaist, uNeck - 0.05, q.y) * soft;
  if (uPlay.x + uPlay.y + abs(uPlay.z) + abs(uPlay.w) > 0.0) { float a = exp(-dot(q - uHandL, q - uHandL) / 0.006), b = exp(-dot(q - uHandR, q - uHandR) / 0.006) ; p += vec3(uPlay.z, uPlay.x, -uPlay.x * 0.4) * a + vec3(uPlay.w, uPlay.y, -uPlay.y * 0.4) * b; }
  // đầu: mặt quay trọn, cổ xoắn dần, tóc dài sau lưng chỉ theo một phần
  float hd = smoothstep(uNeck - 0.035, uNeck + 0.055, q.y), k = max(hd, back * 0.30 * smoothstep(uNeck - 0.42, uNeck, q.y)); vec3 o = vec3(0.0, uNeck, -0.015);
  mat3 m = ry(uTurn.x * k) * rx(uTurn.y * hd) * rz(uTurn.z * hd); p = m * (p - o) + o; n = m * n;
  // cúi chào và đổi trọng tâm
  float bw = smoothstep(uWaist - 0.06, uWaist + 0.26, q.y) * (uStiffZ < 90.0 && uBow > 0.0 ? 1.0 : 1.0); o = vec3(0.0, uWaist, -0.02); m = rx(uBow * bw); p = m * (p - o) + o; n = m * n;
  p.x += sin(t * 0.41) * 0.007 * smoothstep(0.1, uNeck, q.y) * soft;
}
`;
const FRAG = /* glsl */ `varying vec3 vRest, vRound; uniform vec4 uEyeA, uEyeB; uniform vec3 uLid; uniform float uBlink, uTilt, uFront, uNeck;
/** Mí mắt sụp: phần tròng nằm trên mép mí được sơn lại bằng màu da mí, mép có hàng mi. */
void lid(inout vec3 c, vec4 e, float side){
  vec2 q = (vRest.xy - e.xy) / e.zw; q.y -= q.x * side * uTilt; if (abs(q.x) > 1.5 || q.y < -1.8 || q.y > 2.2) return;
  float arc = 1.0 - q.x * q.x * 0.72, top = 1.15 * arc, low = -0.95 * arc, edge = mix(top + 0.15, low, uBlink), in_ = smoothstep(1.42, 1.12, abs(q.x)) * smoothstep(1.95, 1.35, q.y) * smoothstep(0.02, 0.2, uBlink);
  float over = smoothstep(edge - 0.10, edge + 0.06, q.y) * in_, lash = smoothstep(0.30, 0.08, abs(q.y - edge)) * in_ * smoothstep(1.35, 1.05, abs(q.x));
  c = mix(c, uLid * (0.86 + 0.10 * smoothstep(low, top, q.y)), over); c = mix(c, vec3(0.018, 0.010, 0.009), lash * 0.9);
}
`;

/** Đọc ảnh và giải nén ở luồng nền: để tới lúc đưa lên card mới giải nén thì khựng 25 tới 60 ms mỗi tấm. */
async function image(f: string) {
  const r = await fetch(`${import.meta.env.BASE_URL}${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`);
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const load = new Map<string, Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture; nor: THREE.Texture }>>();
const art = (f: string) => load.get(f) ?? load.set(f, Promise.all([shape(`daohuu/${f}.bin`), image(`daohuu/${f}.jpg`), image(`daohuu/${f}-n.jpg`)]).then(([geo, map, nor]) => ({ geo, map, nor }))).get(f)!;

/** Một người: khối liền, cử động tính ngay trong chương trình vẽ. */
export class Figure {
  mesh!: THREE.Mesh; /** Ngoái đầu: trái phải, lên xuống, nghiêng. */ turn = new THREE.Vector3(); private blink = 0; private wait = 2;
  private u: Record<string, { value: any }>;
  constructor(readonly b: Build, seed: number) {
    const v3 = (a?: number[]) => new THREE.Vector3(...(a ?? [0, 0, 99])), s = b.stiff;
    this.u = { uTime, uSeed: { value: seed }, uTurn: { value: this.turn }, uBow: { value: 0 }, uNeck: { value: b.neck }, uWaist: { value: b.waist }, uHem: { value: b.hem }, uHair: { value: b.hair }, uSleeve: { value: v3(b.sleeve) }, uHandL: { value: v3(b.hands?.[0]) }, uHandR: { value: v3(b.hands?.[1]) }, uPlay: { value: new THREE.Vector4(0, 0, 0, 0) }, uStiffA: { value: new THREE.Vector4(...(s ? s.slice(0, 4) : [0, 0, 0, 0])) }, uStiffZ: { value: s ? s[4] : 99 }, uEyeA: { value: new THREE.Vector4(...b.eyes[0]) }, uEyeB: { value: new THREE.Vector4(...b.eyes[1]) }, uLid: { value: new THREE.Color().setRGB(...b.lid, THREE.SRGBColorSpace) }, uBlink: { value: 0 }, uTilt: { value: b.tilt }, uFront: { value: b.front }, uFace: { value: new THREE.Vector3((b.eyes[0][0] + b.eyes[1][0]) / 2, b.eyes[0][1] - 0.02, 0.02) } };
  }
  /** Tay gảy: độ nhấc và độ lướt ngang của hai bàn tay. */
  get play() { return this.u.uPlay.value as THREE.Vector4; }
  set bow(k: number) { this.u.uBow.value = k * this.b.bow; }
  async build() {
    const { geo, map, nor } = await art(this.b.file), m = new THREE.MeshStandardMaterial({ map, normalMap: nor, roughness: 0.78, metalness: 0, envMapIntensity: 0.9 }), bend = (s: any) => {
      Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('void main() {', `${HEAD}\nvoid main() {`);
    };
    m.onBeforeCompile = (s: any) => {
      bend(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, livePos = position; vRest = position; vec3 roundN = normalize((position - uFace) / vec3(1.0, 1.35, 1.12)), liveP2 = position; live(liveP2, roundN); vRound = normalMatrix * roundN; live(livePos, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = livePos;');
      s.fragmentShader = s.fragmentShader.replace('void main() {', `${FRAG}\nvoid main() {\n{ float see = smoothstep(0.35, 0.8, length(vViewPosition)); if (see < 1.0 && see < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }`)
        .replace('#include <map_fragment>', 'diffuseColor *= sRGBTransferEOTF(texture2D(map, vMapUv)); // ảnh sRGB đưa lên card mất 30 ms một tấm, ảnh thường mất 3 ms: giải mã màu ở đây\nif (uBlink > 0.01 && vRest.z > uFront) { lid(diffuseColor.rgb, uEyeA, -1.0); lid(diffuseColor.rgb, uEyeB, 1.0); }')
        // Phân loại theo màu: da mặt và cổ, tóc, vải trắng. Tranh đã vẽ sẵn sáng tối nên da và tóc chỉ nhận nắng rất mềm, không đổ bóng gắt thêm lần nữa
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{ vec3 c = diffuseColor.rgb; float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), up = smoothstep(uNeck - 0.10, uNeck - 0.04, vRest.y) * smoothstep(-0.03, 0.01, vRest.z);
  hairK = (1.0 - smoothstep(0.035, 0.085, hi)) * (1.0 - smoothstep(0.35, 0.6, (hi - lo) / max(hi, 0.02)) * step(0.02, hi)) * smoothstep(uHair - 0.12, uHair, vRest.y);
  skinK = up * smoothstep(0.10, 0.20, c.r) * smoothstep(1.08, 1.25, c.r / max(c.b, 1e-3)) * (1.0 - smoothstep(3.6, 5.0, c.r / max(c.b, 1e-3))) * step(abs(vRest.x), 0.095); skinK = max(skinK, up * step(uFace.z, vRest.z) * smoothstep(1.0, 0.8, length((vRest.xy - uFace.xy) / vec2(0.066, 0.075))));
  roughnessFactor = mix(roughnessFactor, 0.62, skinK); roughnessFactor = mix(roughnessFactor, 0.58, hairK); diffuseColor.rgb *= mix(1.0, 1.15, hairK); diffuseColor.rgb *= mix(1.0, 0.80, smoothstep(0.55, 0.85, lo)); }`)
        .replace('#include <normal_fragment_maps>', 'vec3 plainN = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize(mix(plainN, normalize(vRound), 0.72)), skinK)); normal = normalize(mix(normal, normalize(plainN), hairK * 0.45));')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 L = directionalLights[0].direction, S = directionalLights[0].color; float nl = dot(normal, L), lit = clamp(reflectedLight.directDiffuse.g / max(diffuseColor.g * S.g * RECIPROCAL_PI * max(nl, 0.05), 1e-4), 0.0, 1.0);
  // da: nửa khuất nắng vẫn được ánh nắng tán xạ, đỏ lan xa nhất nên rìa sáng tối ửng ấm
  vec3 k = vec3(0.75, 0.58, 0.52), soft = clamp((nl + k) / (1.0 + k), 0.0, 1.0); reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, diffuseColor.rgb * S * RECIPROCAL_PI * soft * mix(0.55, 0.80, lit), skinK * 0.9); reflectedLight.directSpecular *= mix(1.0, 0.35, skinK); reflectedLight.indirectDiffuse *= mix(1.0, 1.12, skinK);
  reflectedLight.indirectSpecular *= mix(1.0, 0.45, hairK); reflectedLight.directSpecular *= mix(1.0, 0.6, hairK); }`);
      s.fragmentShader = s.fragmentShader.replace('uniform vec4 uEyeA', 'uniform float uHair; uniform vec3 uFace; float hairK = 0.0, skinK = 0.0;\nuniform vec4 uEyeA');
    };
    m.customProgramCacheKey = () => 'dao-huu'; outdoors(m);
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); d.onBeforeCompile = (s: any) => { bend(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 livePos = position, liveN = vec3(0.0, 1.0, 0.0); vRest = position; live(livePos, liveN); vec3 transformed = livePos;'); }; d.customProgramCacheKey = () => 'dao-huu-bong';
    const o = this.mesh = new THREE.Mesh(geo, m); o.customDepthMaterial = d; o.castShadow = o.receiveShadow = true; geo.computeBoundingSphere(); geo.boundingSphere!.radius += 0.15; return o;
  }
  /** `look`: hướng muốn nhìn, tính theo thân người (radian). */
  update(dt: number, look: { x: number; y: number; z: number }, busy: number) {
    const k = 1 - Math.exp(-dt * (2.2 + busy * 2)); this.turn.x += (look.x - this.turn.x) * k; this.turn.y += (look.y - this.turn.y) * k; this.turn.z += (look.z - this.turn.z) * k * 0.7;
    this.wait -= dt; if (this.wait < 0) { this.blink += dt / 0.17; if (this.blink >= 1) { this.blink = 0; this.wait = Math.random() < 0.18 ? 0.12 : 1.8 + Math.random() * 3.6; } } const b = this.blink; this.u.uBlink.value = b ? Math.min(1, Math.sin(b * Math.PI) * 1.25) : 0;
  }
}
