import * as THREE from 'three';
import { SUN_DIR, uTime } from '../core/shading';
import { GROUND_GLSL } from './ground';

/** Biến dùng chung cho mọi vật liệu ngoài trời; gán một lần, mọi shader cùng thấy. */
export const U = {
  uTime, uNoise: { value: null as THREE.Texture | null }, /** Độ dốc của sóng. */ uDip: { value: null as THREE.Texture | null }, uFlora: { value: null as THREE.Texture | null }, uBark: { value: null as THREE.Texture | null },
  uGH: { value: null as THREE.Texture | null }, uGM: { value: null as THREE.Texture | null }, uGF: { value: null as THREE.Texture | null },
  uFarMap: { value: null as THREE.Texture | null }, uFarS: { value: new THREE.Vector3() }, uFarO: { value: new THREE.Vector3() }, uFarOn: { value: 0 }, uFarM: { value: new THREE.Matrix4() }, uCloudT: { value: new THREE.Vector2() },
  /** Ảnh tia nước bắn. */ uSpray: { value: null as THREE.Texture | null }, /** Các vòng sóng đang loang trên mặt biển: tâm (x, z), tuổi, độ mạnh. */ uRip: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 9, 0)) },
  /** Vị trí nhân vật: trong thế giới (cỏ rạp quanh chân) và trong không gian camera (lá che khuất thì mờ đi). */
  uHero: { value: new THREE.Vector3(0, -999, 0) }, uHeroV: { value: new THREE.Vector3(0, 0, -1) }, /** Lưng người sát tường, máy quay lùi hẳn vào lòng tường. x: mức chung (0 tới 1), y: cao độ chân người, z và w: mức của từng bức tường trong `uWall`. */ uPress: { value: new THREE.Vector4() }, /** Hai bức tường sau lưng: pháp tuyến hướng về phía người, và khoảng cách tới gốc toạ độ. */ uWall: { value: [new THREE.Vector4(), new THREE.Vector4()] }, /** Ở quãng từ máy tới người, mặt cắt nhích thêm chừng này ra phía lưng người, cho hết gờ đá, mép ngói nhô ra khỏi tường. */ uLedge: { value: new THREE.Vector2() },
  /** Máy quay đang nằm trong lòng đất đá tới mức nào (0 tới 1): cỏ hoa trên mảng đất đã khoét thì ẩn, mặt trong của vách ở sau người thì hiện ra. */
  uSunk: { value: 0 },
  /** Lên 1 trong lúc mái, tường hay bệ đá đứng chắn giữa camera và nhân vật; khi ấy chỗ che khuất mở ra một lỗ nhìn xuyên. */
  uVeil: { value: 0 },
};
type Shader = { uniforms: Record<string, any>; vertexShader: string; fragmentShader: string };
export const NOISE_GLSL = 'float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n';

/** Nửa bề rộng (mét) của bản đồ bóng tầm xa; phải trùm hết mọi vùng đất. */
export const FAR_HALF = 1090;
export const CLOUD_GLSL = /* glsl */ `uniform sampler2D uCloudTex; uniform vec2 uCloudT;
/** Bóng mây trôi: tính theo toạ độ chiếu dọc tia nắng nên phủ đều lên cây, đất, mái. */
float cloudShade(vec2 q){ q = ((q - 0.5) * ${(FAR_HALF / 560).toFixed(5)} + 0.5) * 1.15 + uCloudT; return 1.0 - 0.60 * smoothstep(0.50, 0.68, texture2D(uCloudTex, q).b * 0.72 + texture2D(uCloudTex, q * 2.3 + 0.31).b * 0.28); }
`;
/** Bóng đổ tầm xa: bản đồ bóng của cả quần đảo, chụp một lần, dùng khi ra ngoài vùng bóng nét quanh người chơi. */
export const FAR_PARS = /* glsl */ `uniform highp sampler2DShadow uFarMap; uniform vec3 uFarS, uFarO; uniform float uFarOn; ${CLOUD_GLSL}float farShadow(vec3 c){
  if (uFarOn < 0.5) return 1.0; vec3 q = c * uFarS + uFarO; float cs = cloudShade(q.xy);
  vec2 e = abs(c.xy - 0.5); float w = smoothstep(0.43, 0.495, max(e.x, e.y)); if (c.z > 1.0 || c.z < 0.0) w = 1.0;
  if (w <= 0.0) return cs;
  if (any(lessThan(q, vec3(0.0))) || any(greaterThan(q, vec3(1.0)))) return cs;
  const float t = 0.9 / 4096.0;
  float s = texture(uFarMap, q + vec3(-t, -t * 0.4, 0.0)) + texture(uFarMap, q + vec3(t, t * 0.4, 0.0)) + texture(uFarMap, q + vec3(-t * 0.4, t, 0.0)) + texture(uFarMap, q + vec3(t * 0.4, -t, 0.0));
  return cs * mix(1.0, s * 0.25, w);
}
`;
const CALL = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
/** Khối ánh sáng của three.js, nhân thêm bóng tầm xa cho mặt trời. */
export const LIGHTS_FAR = (() => {
  const src = THREE.ShaderChunk.lights_fragment_begin, a = src.indexOf('directionalLight = directionalLights[ i ]'), b = src.indexOf(CALL, a);
  if (a < 0 || b < 0) { console.warn('plant: không vá được khối ánh sáng của three.js'); return src; }
  return src.slice(0, b) + '#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && UNROLLED_LOOP_INDEX == 0\n\t\tdirectLight.color *= farShadow( vDirectionalShadowCoord[ 0 ].xyz );\n\t\t#endif\n\t\tsunNow = directLight.color;\n\t\t' + src.slice(b);
})();

/** Gắn bóng tầm xa vào một vật liệu tiêu chuẩn. */
export function outdoors<T extends THREE.Material>(m: T): T {
  const old = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s: any, r: any) => { old.call(m, s, r); farLit(s); };
  m.customProgramCacheKey = () => 'xa-' + key; return m;
}
export function farLit(s: Shader) {
  Object.assign(s.uniforms, { uFarMap: U.uFarMap, uFarS: U.uFarS, uFarO: U.uFarO, uFarOn: U.uFarOn, uCloudTex: U.uNoise, uCloudT: U.uCloudT });
  s.fragmentShader = s.fragmentShader.replace('void main() {', FAR_PARS + 'vec3 sunNow = vec3(0.0);\nvoid main() {').replace('#include <lights_fragment_begin>', LIGHTS_FAR);
}

/** Cách lá, cỏ và cánh hoa bắt sáng: sáng mềm, nắng xuyên qua phiến lá khi nhìn ngược sáng, không loá như nhựa. */
export const LEAF_LIGHT = /* glsl */ `
float lfThin = 1.0, lfAO = 1.0, lfSky = 1.35; vec3 lfGlow = vec3(1.0);
void RE_Leaf(const in IncidentLight directLight, const in vec3 gp, const in vec3 N, const in vec3 Vd, const in vec3 cn, const in PhysicalMaterial material, inout ReflectedLight o){
  float nl = dot(N, directLight.direction), w = clamp((nl + 0.38) / 1.38, 0.0, 1.0);
  float vl = clamp(dot(Vd, -directLight.direction), 0.0, 1.0), back = (pow(vl, 5.0) * 1.15 + vl * 0.18 + clamp(-nl, 0.0, 1.0) * 0.38) * lfThin;
  o.directDiffuse += directLight.color * RECIPROCAL_PI * (material.diffuseContribution * w * mix(0.55, 1.0, lfAO) + lfGlow * back * mix(0.35, 1.0, lfAO));
  vec3 H = normalize(directLight.direction + Vd); o.directSpecular += directLight.color * pow(max(dot(N, H), 0.0), 22.0) * 0.022 * lfThin * lfAO;
}
void RE_LeafSky(const in vec3 irradiance, const in vec3 gp, const in vec3 N, const in vec3 Vd, const in vec3 cn, const in PhysicalMaterial material, inout ReflectedLight o){
  o.indirectDiffuse += irradiance * RECIPROCAL_PI * material.diffuseContribution * lfAO * lfSky;
}
#undef RE_Direct
#undef RE_IndirectDiffuse
#undef RE_IndirectSpecular
#define RE_Direct RE_Leaf
#define RE_IndirectDiffuse RE_LeafSky
`;

/** Gió: từng đợt lướt qua cả khu rừng, cành nhún, lá rung. */
export const WIND_GLSL = /* glsl */ `uniform float uTime; uniform sampler2D uNoise;
const vec2 WDIR = vec2(0.83, 0.56);
float gust(vec2 p){ float a = texture2D(uNoise, p * 0.0042 - WDIR * uTime * 0.021).b, b = texture2D(uNoise, p * 0.013 - WDIR * uTime * 0.05).b; return smoothstep(0.32, 0.78, a * 0.62 + b * 0.38); }
vec3 treeWind(vec3 lp, vec3 ip, vec3 al){
  float g = gust(ip.xz + lp.xz * 0.5), y = max(lp.y, 0.0), k = y * y * 0.0024;
  vec3 o = vec3(0.0); o.xz = WDIR * k * (g * 1.5 + 0.22 * sin(uTime * 1.25 + ip.x * 0.31 + ip.z * 0.17));
  float b = min(length(lp.xz) * 0.24, 1.0) * (0.25 + g);
  o.y += sin(uTime * 1.9 + lp.x * 0.85 + lp.z * 0.95 + ip.x) * 0.075 * b; o.xz += vec2(sin(uTime * 1.55 + lp.y * 0.9 + ip.z), cos(uTime * 1.75 + lp.x * 0.7 + ip.x)) * 0.055 * b;
  if (al.y < 1.5) { float f = al.y * (0.22 + g * 1.25) * 0.042, h = al.z * 43.0; o += vec3(sin(uTime * 6.1 + h), cos(uTime * 5.3 + h * 1.7), sin(uTime * 7.3 + h * 2.3)) * f; }
  return o;
}
`;
/** Lá nằm giữa camera và nhân vật, hoặc sát ống kính, thì mờ đi để không che người chơi. */
export const CLEAR_GLSL = /* glsl */ `uniform vec3 uHeroV; uniform vec4 uPress;
float clearView(vec3 v){
  float z = v.z, k = clamp(z / max(uHeroV.z, 0.1), 0.0, 1.0), near = mix(smoothstep(0.35, 1.1, z), smoothstep(0.75, 1.0, k), uPress.x); if (z > uHeroV.z - 0.7) return near; // lưng sát tường thì lá nào ở trước người cũng nhường
  float d = length(v.xy - uHeroV.xy * k) / mix(0.35, 1.25, k); return max(smoothstep(0.75, 1.25, d), 0.0) * near;
}
/** Điểm v nằm cách dáng người (từ ống chân tới búi tóc) bao xa trên hình, tính bằng mét ở chỗ người đứng. */
float offBody(vec3 v){ vec2 up = -viewMatrix[1].xy, q = v.xy * (uHeroV.z / max(v.z, 0.1)) - uHeroV.xy; return length(q - up * clamp(dot(q, up) / max(dot(up, up), 0.05), -0.8, 0.85)); }
/** Cành lá sát ngay người, kể cả nhánh đâm qua thân, thì rẽ ra theo dáng người. Lá dưới bàn chân và sau lưng giữ nguyên. */
float clearBody(vec3 v, float r0, float r1){ vec3 o = v - uHeroV; if (o.z > 0.5) return 1.0; return max(smoothstep(r0, r1, offBody(v)), max(smoothstep(0.1, 0.5, o.z), 1.0 - smoothstep(-1.05, -0.75, dot(o, -viewMatrix[1].xyz)))); }
`;
/** Bù độ đặc của tán khi ảnh lá bị thu nhỏ ở xa. */
export const MIP_GLSL = 'float mipBoost(vec2 uv, vec2 size){ vec2 a = dFdx(uv * size), b = dFdy(uv * size); return 1.0 + max(0.0, 0.5 * log2(max(dot(a, a), dot(b, b)))) * 0.27; }\n';

/** Độ quay mặt của tấm lá về phía mắt; tấm nghiêng cạnh bị kéo vệt nên cho mờ. */
export const FACING_GLSL = 'float facing(vec3 v){ vec3 g = cross(dFdx(v), dFdy(v)); return smoothstep(0.10, 0.42, abs(dot(normalize(g), normalize(v)))); }\n';

export const FLORA_SIZE = new THREE.Vector2(4096, 2048);
/** Dây leo (`aL.z` từ 2 trở lên) bám trên bức tường đang cắt bỏ thì đi cùng với tường. */
const HUNG = /* glsl */ `if (aL.z > 1.5) { vec2 b = step(vec2(dot(ip, uWall[0].xyz), dot(ip, uWall[1].xyz)), vec2(uWall[0].w, uWall[1].w)) * uPress.zw; vI.a *= 1.0 - max(b.x, b.y); }`;
const PROJECT = /* glsl */ `vec3 ip = instanceMatrix[3].xyz; vec4 wPos = instanceMatrix * vec4(transformed, 1.0); wPos.xyz += treeWind(wPos.xyz - ip, ip, aL);
  vec4 mvPosition = viewMatrix * wPos; gl_Position = projectionMatrix * mvPosition;`;

/** Một vật liệu cho mọi loài: lá đọc từ `flora`, thân đọc vỏ cây theo loài. */
export function treeMaterial() {
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.4 }); m.alphaToCoverage = true;
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uNoise: U.uNoise, uFlora: U.uFlora, uBark: U.uBark, uHeroV: U.uHeroV, uPress: U.uPress, uWall: U.uWall });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aL; attribute vec4 aI; varying vec3 vL; varying vec4 vI; varying vec2 vT; uniform vec4 uPress; uniform vec4 uWall[2];\n' + WIND_GLSL)
      .replace('#include <project_vertex>', PROJECT + '\nvL = aL; vI = aI; vT = uv;' + HUNG).replace('#include <worldpos_vertex>', 'vec4 worldPosition = wPos;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFlora; uniform highp sampler2DArray uBark; varying vec3 vL; varying vec4 vI; varying vec2 vT;\n' + NOISE_GLSL + CLEAR_GLSL + MIP_GLSL + FACING_GLSL)
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_LIGHT)
      .replace('#include <map_fragment>', `
        float dn = ign(gl_FragCoord.xy); if (vI.a >= 0.0 ? dn >= vI.a : dn < 1.0 + vI.a) discard;
        bool wood = vL.y > 1.5; vec2 dx = dFdx(vT), dy = dFdy(vT); lfAO = vL.x; float cl = min(clearView(vViewPosition), wood ? clearBody(vViewPosition, 0.3, 0.5) : clearBody(vViewPosition, 0.5, 0.95));
        if (wood) {
          float ly = floor(vL.y - 1.5); vec3 b = textureGrad(uBark, vec3(vT, ly), dx, dy).rgb; diffuseColor = vec4(b * 1.35, 1.0); lfThin = 0.0; lfAO = mix(lfAO, 1.0, 0.25);
        } else {
          vec4 t = texture2D(uFlora, vT); t.a *= mipBoost(vT, vec2(${FLORA_SIZE.x.toFixed(1)}, ${FLORA_SIZE.y.toFixed(1)}));
          diffuseColor.rgb = t.rgb * vI.rgb; diffuseColor.a = t.a * mix(1.0, facing(vViewPosition), smoothstep(0.55, 0.25, dn));
          lfGlow = diffuseColor.rgb * mix(vec3(1.0), diffuseColor.rgb / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.05), 0.55) * 1.35;
        }`)
      .replace('#include <alphatest_fragment>', `float see = cl >= 0.999 ? 1.0 : clamp(cl * 1.12 - 0.06 + (dn - 0.5) * 0.24, 0.0, 1.0); if (!wood) diffuseColor.a = smoothstep(alphaTest, alphaTest + max(fwidth(diffuseColor.a), 0.02), diffuseColor.a); else diffuseColor.a = 1.0; diffuseColor.a *= see; if (diffuseColor.a <= 0.001) discard;`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    farLit(s);
  };
  m.customProgramCacheKey = () => 'cay-lon'; return m;
}
export function treeDepth() {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uNoise: U.uNoise, uFlora: U.uFlora });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aL; varying vec3 vL; varying vec2 vT;\n' + WIND_GLSL).replace('#include <project_vertex>', PROJECT + '\nvL = aL; vT = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFlora; varying vec3 vL; varying vec2 vT;\n' + MIP_GLSL)
      .replace('#include <map_fragment>', `if (vL.y < 1.5 && texture2D(uFlora, vT).a * mipBoost(vT, vec2(${FLORA_SIZE.x.toFixed(1)}, ${FLORA_SIZE.y.toFixed(1)})) < 0.42) discard;`).replace('#include <alphatest_fragment>', '');
  };
  m.customProgramCacheKey = () => 'cay-bong'; return m;
}
export { GROUND_GLSL, SUN_DIR };
