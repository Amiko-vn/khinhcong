import { relief } from '../core/files';

const FRAG = /* glsl */ `varying vec3 vRest, vRound; uniform vec4 uEyeA, uEyeB; uniform vec3 uLid; uniform float uBlink, uTilt, uFront, uNeck;
/** Mí mắt sụp: phần tròng nằm trên mép mí được sơn lại bằng màu da mí, mép có hàng mi. */
void lid(inout vec3 c, vec4 e, float side){
  vec2 q = (vRest.xy - e.xy) / e.zw; q.y -= q.x * side * uTilt; if (abs(q.x) > 1.5 || q.y < -1.8 || q.y > 2.2) return;
  float arc = 1.0 - q.x * q.x * 0.72, top = 1.15 * arc, low = -0.95 * arc, edge = mix(top + 0.15, low, uBlink), in_ = smoothstep(1.42, 1.12, abs(q.x)) * smoothstep(1.95, 1.35, q.y) * smoothstep(0.02, 0.2, uBlink);
  float over = smoothstep(edge - 0.10, edge + 0.06, q.y) * in_, lash = smoothstep(0.30, 0.08, abs(q.y - edge)) * in_ * smoothstep(1.35, 1.05, abs(q.x));
  c = mix(c, uLid * (0.86 + 0.10 * smoothstep(low, top, q.y)), over); c = mix(c, vec3(0.018, 0.010, 0.009), lash * 0.9);
}
`;

/** Phần tô da, tóc, mí mắt chung cho mọi người trong game; vật liệu dùng nó phải có `vRest` (vị trí ở tư thế gốc, mặt quay về +Z) và `vRound` (pháp tuyến tròn của đầu). */
export function flesh(s: any) {
  s.fragmentShader = s.fragmentShader.replace('void main() {', `${FRAG}\nvoid main() {\n{ float see = smoothstep(0.22, 0.45, length(vViewPosition)); if (see < 1.0 && see < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }`)
    .replace('#include <map_fragment>', 'diffuseColor *= sRGBTransferEOTF(texture2D(map, vMapUv)); // ảnh sRGB đưa lên card mất 30 ms một tấm, ảnh thường mất 3 ms: giải mã màu ở đây\nif (uBlink > 0.01 && vRest.z > uFront) { lid(diffuseColor.rgb, uEyeA, -1.0); lid(diffuseColor.rgb, uEyeB, 1.0); }')
    // Phân loại theo màu: da mặt và cổ, tóc, vải trắng. Tranh đã vẽ sẵn sáng tối nên da và tóc chỉ nhận nắng rất mềm, không đổ bóng gắt thêm lần nữa
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{ vec3 c = diffuseColor.rgb; float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), up = smoothstep(uNeck - 0.10, uNeck - 0.04, vRest.y) * smoothstep(-0.03, 0.01, vRest.z);
  hairK = (1.0 - smoothstep(0.035, 0.085, hi)) * (1.0 - smoothstep(0.35, 0.6, (hi - lo) / max(hi, 0.02)) * step(0.02, hi)) * smoothstep(uHair - 0.12, uHair, vRest.y);
  skinK = up * smoothstep(0.10, 0.20, c.r) * smoothstep(1.08, 1.25, c.r / max(c.b, 1e-3)) * (1.0 - smoothstep(3.6, 5.0, c.r / max(c.b, 1e-3))) * step(abs(vRest.x), 0.095); skinK = max(skinK, up * step(uFace.z, vRest.z) * smoothstep(1.0, 0.8, length((vRest.xy - uFace.xy) / vec2(0.066, 0.075))));
  roughnessFactor = mix(roughnessFactor, 0.62, skinK); roughnessFactor = mix(roughnessFactor, 0.58, hairK); diffuseColor.rgb *= mix(1.0, 1.15, hairK); diffuseColor.rgb *= mix(1.0, 0.80, smoothstep(0.55, 0.85, lo)); }`)
    .replace('#include <normal_fragment_maps>', 'vec3 plainN = normal;\n#include <normal_fragment_maps>\nnormal = normalize(mix(normal, normalize(mix(plainN, normalize(vRound), 0.38)), skinK)); normal = normalize(mix(normal, normalize(plainN), hairK * 0.45));')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 L = directionalLights[0].direction, S = directionalLights[0].color; float nl = dot(normal, L), lit = clamp(reflectedLight.directDiffuse.g / max(diffuseColor.g * S.g * RECIPROCAL_PI * max(nl, 0.05), 1e-4), 0.0, 1.0);
  // da: nửa khuất nắng vẫn được ánh nắng tán xạ, đỏ lan xa nhất nên rìa sáng tối ửng ấm
  vec3 k = vec3(0.75, 0.58, 0.52), soft = clamp((nl + k) / (1.0 + k), 0.0, 1.0); reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, diffuseColor.rgb * S * RECIPROCAL_PI * soft * mix(0.55, 0.80, lit), skinK * 0.9); reflectedLight.directSpecular *= mix(1.0, 0.35, skinK); reflectedLight.indirectDiffuse *= mix(1.0, 1.12, skinK);
  reflectedLight.indirectSpecular *= mix(1.0, 0.45, hairK); reflectedLight.directSpecular *= mix(1.0, 0.6, hairK); }`);
  s.fragmentShader = s.fragmentShader.replace('uniform vec4 uEyeA', 'uniform float uHair; uniform vec3 uFace; float hairK = 0.0, skinK = 0.0;\nuniform vec4 uEyeA');
}

/** Ảnh màu hay vân nổi, giải mã sẵn ở luồng nền; ảnh màu giữ nguyên mã sRGB, chất liệu tự giải lúc vẽ. */
export const image = relief;
