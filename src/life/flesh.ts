import { BONES } from './frame';
import { SHEEN } from './robe';

/** Hai điểm ảnh cuối hàng xương: nét mặt. A: liếc ngang, liếc dọc (-1..1), cười (-1 mếu, 1 tươi), há miệng (0..1). B: nhướng mày (-1..1), cau mày (0..1), nheo mắt (0..1), chúm môi (0..1). */
export const MIEN = BONES * 3 + 1;
export const FACE_VARY = 'varying vec4 vMienA, vMienB;', FACE_READ = `vMienA = texelFetch(uBones, ivec2(${MIEN}, int(iSelf.x + 0.5)), 0); vMienB = texelFetch(uBones, ivec2(${MIEN + 1}, int(iSelf.x + 0.5)), 0);`;
/**
 * Mặt mọi đạo hữu vẽ trên cùng một khuôn trải hình trụ của nhân vật chính, nên mắt, mày, miệng ai cũng nằm đúng một chỗ trên ảnh: kéo chỗ đọc ảnh đi là ra nét mặt.
 * `q`: toạ độ trên khuôn (mét): x vòng quanh đầu, y cao.
 */
const FACE = /* glsl */ `
vec3 face(vec2 uv){ return sRGBTransferEOTF(textureGrad(uMap2, uv, dFdx(vMapUv), dFdy(vMapUv))).rgb; } // độ nét lấy theo mặt da: lấy theo chỗ đọc đã kéo thì ở mép mi, mép môi nó nhảy bậc
vec2 spread(vec2 q){ return vec2((q.x + 0.15) / 0.30, 0.25 + 0.75 * (q.y - 1.485) / 0.225); }
float hump(float x, float s){ x /= s; return exp(-x * x); }
vec3 mien(vec2 uv){
  vec2 q = vec2(uv.x * 0.30 - 0.15, (uv.y - 0.25) / 0.75 * 0.225 + 1.485), p = q; float a = abs(q.x), s = sign(q.x); vec4 A = vMienA, B = vMienB;
  // mày: nhướng lên, cau thì đầu mày cụp và xích vào giữa
  float may = smoothstep(1.6305, 1.6355, q.y) * smoothstep(1.668, 1.645, q.y) * smoothstep(0.052, 0.036, a), dau = smoothstep(0.026, 0.010, a); p.y -= may * (B.x * mix(0.0032, 0.0026, dau) - B.y * (0.0030 * dau - 0.0008 * (1.0 - dau))); p.x += s * may * B.y * 0.0016 * dau * smoothstep(0.002, 0.008, a);
  // khoé miệng và má khi cười hay mếu
  float khoe = hump(a - 0.0185, 0.0092) * hump(q.y - 1.5635, 0.0088), ma = hump(a - 0.031, 0.013) * hump(q.y - 1.589, 0.012) * max(A.z, 0.0); p.y -= khoe * A.z * 0.0054 + ma * 0.0030; p.x -= s * khoe * A.z * 0.0030; p.y += hump(a, 0.0085) * hump(q.y - 1.560, 0.010) * max(A.z, 0.0) * 0.0008;
  // chúm môi khi nói
  p.x *= 1.0 + B.w * 0.30 * hump(a, 0.022) * hump(q.y - 1.562, 0.010);
  // há miệng: môi trên nhích lên, môi dưới và cằm hạ xuống, giữa là lòng miệng
  float H = A.w * 0.0100, cw = mix(0.0165, 0.0110, B.w), w = sqrt(max(0.0, 1.0 - (q.x * q.x) / (cw * cw))), ym = 1.5620 + 0.0016 * (q.x * q.x) / 0.000342 + khoe * A.z * 0.0048, top = ym + 0.18 * H * w, low = ym - 0.82 * H * w, trong_ = 0.0;
  if (A.w > 0.01) { if (q.y > top) p.y -= 0.18 * H * w * smoothstep(0.012, 0.0, q.y - top); else if (q.y < low) p.y += 0.82 * H * w * smoothstep(0.026, 0.004, low - q.y); else { trong_ = smoothstep(0.0, 0.0006, min(top - q.y, q.y - low)) * smoothstep(0.0002, 0.0014, H * w); p.y = ym; } }
  // mắt: nheo thì mí dưới nhích lên; tròng mắt trượt trong khe mắt
  float shut = clamp(max(vWear.z, B.z * 0.30), 0.0, 1.0), nen = 1.6221 + 0.27 * (a - 0.0250); vec2 m = vec2((a - 0.0250) / 0.0114, q.y - nen); float arc = max(0.0, 1.0 - m.x * m.x), up = 0.0070 * arc, nhich = 0.0024 * B.z * arc, lo = -0.0027 * arc + nhich, rim = mix(up, lo - 0.0004, shut);
  if (m.y < lo) p.y -= nhich * smoothstep(0.0130, 0.0, lo - m.y);
  vec2 e = vec2((a - 0.0250) / 0.0104, (m.y - 0.0018) / 0.0052); float trongMat = smoothstep(1.0, 0.45, dot(e, e)) * step(0.05, q.x * s * 100.0) * step(lo, m.y); p -= vec2(A.x * 0.0030, A.y * 0.0014) * trongMat;
  // mí trên: cả hàng mi vẽ tay trượt xuống, da mí kéo giãn theo
  float mi = 0.0, t = m.y - rim; if (shut > 0.01 && arc > 0.0 && t > -0.0005 && m.y < up + 0.0060) { float d = up - rim; p = vec2(q.x, nen + up + (t < 0.0030 ? t : 0.0030 + (t - 0.0030) * 0.0030 / (d + 0.0030))); mi = smoothstep(0.0020, 0.0036, t) * (1.0 - smoothstep(up + 0.0044, up + 0.0062, m.y)) * smoothstep(0.0, 0.25, shut) * smoothstep(0.0, 0.20, arc); }
  vec3 c = face(spread(p)); if (mi > 0.0) { float h = clamp((t - 0.0030) / (up - rim + 0.0030), 0.0, 1.0), yl = nen + up + mix(0.0029, 0.0058, h); vec3 phan = (face(spread(vec2(q.x - 0.0013, yl))) + face(spread(vec2(q.x + 0.0013, yl))) + face(spread(vec2(q.x, yl + 0.0010)))) * 0.3333; c = mix(c, phan * (0.96 - 0.16 * smoothstep(0.0022, 0.0, abs(m.y - up - 0.0040)) - 0.10 * smoothstep(rim + 0.0065, rim + 0.0020, m.y)), mi); } // da mí lấy màu phấn ngay trên mắt, trên có nếp mí, sát hàng mi hơi tối
  if (trong_ > 0.0) { float sau = clamp((top - q.y) / max(top - low, 1e-5), 0.0, 1.0); vec3 long_ = mix(vec3(0.055, 0.012, 0.012), vec3(0.24, 0.055, 0.050), smoothstep(0.55, 1.0, sau) * smoothstep(0.0, 0.004, H * w)); float rang = smoothstep(0.0021, 0.0016, top - q.y) * smoothstep(0.84, 0.36, a / cw) * smoothstep(0.0012, 0.0030, H * w); long_ = mix(long_, vec3(0.40, 0.375, 0.345) * mix(0.55, 1.0, smoothstep(0.0, 0.0012, top - q.y)), rang); c = mix(c, long_, trong_); }
  // cười thì hằn một nếp mờ từ cánh mũi xuống bên khoé miệng
  { float y = clamp((1.584 - q.y) / 0.024, 0.0, 1.0), x = mix(0.0150, 0.0262, sqrt(y)); c *= 1.0 - 0.13 * max(A.z, 0.0) * hump(a - x, 0.0017) * smoothstep(0.0, 0.25, y) * smoothstep(1.0, 0.6, y) * step(q.y, 1.584); }
  c *= 1.0 - 0.22 * B.y * hump(a - 0.0048, 0.0011) * hump(q.y - 1.6395, 0.0050) * 1.6; // nếp nhăn giữa mày
  return c;
}
`;
/** Phần tô cho thân và đầu đạo hữu. Trên đầu, `vWear.x` cho biết đang là gì: 0 da, khoảng 1/3 tóc lót, 2/3 kim loại, gần 1 vải hay ngọc. */
export function flesh(s: any) {
  s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec3 vRest; varying vec4 vWear; varying float vHand; ${FACE_VARY} uniform sampler2D uMap2; uniform float uNeck, uFront, uThin, uMany; uniform vec3 uTan; uniform vec4 uMai, uSkull; vec3 sunFar = vec3(0.0); float selfSh = 1.0, hairK = 0.0, skinK = 0.0, metalK = 0.0, gemK = 0.0;
/* điểm ảnh p (ảnh thân 2048) có nằm trong ô x, y, rộng, cao không */ float box(vec2 p, vec4 o){ vec2 a = step(o.xy, p) * step(p, o.xy + o.zw); return a.x * a.y; }
vec4 pick(sampler2D a, sampler2D b, vec2 p){ vec2 x = dFdx(p), y = dFdy(p); return vWear.y > 0.5 ? textureGrad(b, p, x, y) : textureGrad(a, p, x, y); }\n${FACE}\nvoid main() {\n{ float see = smoothstep(0.22, 0.45, length(vViewPosition)); if (see < 1.0 && see < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }`)
    // ảnh sRGB đưa lên card mất 30 ms một tấm, ảnh thường mất 3 ms: giải mã màu ở đây
    .replace('#include <map_fragment>', 'bool mat_ = vWear.y > 0.5 && vWear.x < 0.16; if (mat_) { diffuseColor.rgb = mien(vMapUv); skinK = 1.0; } else diffuseColor *= sRGBTransferEOTF(pick(map, uMap2, vMapUv));')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{ vec3 c = diffuseColor.rgb; float warm = c.r / max(c.b, 1e-3);
  if (vWear.y > 0.5) { hairK = mat_ ? 0.0 : step(vWear.x, 0.45); metalK = mat_ ? 0.0 : step(0.45, vWear.x) * step(vWear.x, 0.80); gemK = mat_ ? 0.0 : step(0.80, vWear.x) * step(vWear.x, 0.93); }
  else { // thân: mỗi chất một ô riêng trên ảnh (lúc dựng đã xếp sẵn), khỏi đoán theo màu
    vec2 p = vMapUv * 2048.0; skinK = max(box(p, vec4(1060.0, 1540.0, 120.0, 120.0)), box(p, vec4(1060.0, 1668.0, 120.0, 120.0))); { vec2 g = texture2D(normalMap, vNormalMapUv).xy; skinK = max(skinK, smoothstep(0.86, 0.93, min(g.x, g.y))); } // áo may theo tranh: chỗ hở da ngực được ghi dấu ngay trên ảnh vân nổi, bằng một hướng nghiêng không thể có thật
    float to = box(p, vec4(784.0, 1544.0, 240.0, 240.0)), nho = box(p, vec4(784.0, 1800.0, 120.0, 120.0)), r = to > 0.5 ? length((p - vec2(904.0, 1664.0)) / 120.0) : length((p - vec2(844.0, 1860.0)) / 60.0), vanh = smoothstep(0.72, 0.78, r); gemK = max((to + nho) * (1.0 - vanh), box(p, vec4(920.0, 1800.0, 128.0, 56.0))); metalK = (to + nho) * vanh * 0.7; }
  if (hairK > 0.5 && uMai.a > 0.0) { vec2 g = vec2(abs(vRest.x) / uSkull.x, (vRest.y - uSkull.y) / uSkull.x + 1.44); float da = smoothstep(0.018, 0.024, g.x) * smoothstep(1.637, 1.631, g.y); if (da > 0.5) { hairK = 0.0; skinK = 1.0; diffuseColor.rgb = c = face(spread(vec2(0.088, 1.545))); }
    else { vec3 h = vec3(vRest.x / (uSkull.x * uSkull.w), (vRest.y - uSkull.y) / uSkull.x + 1.44, (vRest.z - uSkull.z) / uSkull.x); float cc = atan(h.x, h.z - 0.012) * 0.085, tr = smoothstep(0.135, 0.120, abs(cc)) * step(1.60, h.y); // trán cao tới tận chân tóc vẽ trong tranh; trên nữa là tóc vẽ, lót dưới tóc thật
      if (tr > 0.0) { diffuseColor.rgb = c = mix(uMai.rgb, face(spread(vec2(cc, min(h.y, 1.7070)))), tr); hairK = 0.0; skinK = 1.0; } } } // khối lót dưới tóc thò xuống sau vành tai: chỗ ấy là da cổ
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.925, 0.935, 1.085), skinK); roughnessFactor = mix(roughnessFactor, mix(0.72, 0.34, mat_ ? smoothstep(0.56, 0.42, c.g / max(c.r, 1e-3)) : 0.0), skinK); // da ấm như nhân vật chính, môi bóng hơn da
  roughnessFactor = mix(roughnessFactor, 0.95, hairK); diffuseColor.rgb = mix(diffuseColor.rgb, uMai.rgb, hairK * step(0.5, vWear.y)); // tóc lót: đúng màu tóc ở chỗ tối
  roughnessFactor = mix(roughnessFactor, 0.34, metalK); roughnessFactor = mix(roughnessFactor, 0.14, gemK); diffuseColor.rgb *= mix(1.0, 0.80, (1.0 - skinK) * (1.0 - metalK) * (1.0 - gemK) * smoothstep(0.55, 0.85, min(c.r, min(c.g, c.b)))); }`)
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.92, metalK);')
    .replace('#include <normal_fragment_maps>', 'if (vWear.y < 0.5) { vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0; if (min(mapN.x, mapN.y) > 0.5) mapN = vec3(0.0, 0.0, 1.0); mapN.xy *= normalScale * (1.0 - 0.7 * skinK * (1.0 - step(0.35, vHand))); normal = normalize(tbn * mapN); vec3 W = normalize(vViewPosition); float nv = dot(normal, W); if (nv < 0.0) normal = normalize(normal - 2.0 * nv * W); }')
    // tay áo thả xuống thì vải gập, có mảnh lật mặt: hướng mặt vải quay lại phía người nhìn, không thì nó loá trắng như gương
    // áo mỗi người một sắc hơi khác
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\ndiffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.86, 0.93, 1.05), vec3(1.06, 1.0, 0.95), vWear.w), uMany * (1.0 - skinK) * (1.0 - hairK) * (1.0 - vWear.y));')
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec3 L = directionalLights[0].direction; float nl = dot(normal, L);
  // da: sáng đều và mịn như chân dung vẽ. Ánh sáng trải vòng qua gò má chứ không gắt một bên; nắng vàng chỉ nhuộm nhẹ; bóng đổ lên mặt nhạt và ửng hồng
  { float xaK = clamp(sunFar.g / max(directionalLights[0].color.g, 1e-4), 0.0, 1.0), w = clamp(nl * 0.5 + 0.5, 0.0, 1.0); w = w * w * (3.0 - 2.0 * w); vec3 mau = mix(directionalLights[0].color, vec3(dot(directionalLights[0].color, vec3(0.30, 0.59, 0.11))), 0.72);
    vec3 sang = mau * mix(0.42, 1.0, xaK) * (0.34 + 0.50 * w * mix(0.55, 1.0, selfSh)); sang *= mix(vec3(1.0), vec3(1.02, 0.99, 0.975), (1.0 - w) + (1.0 - selfSh) * 0.6);
    float ria = smoothstep(0.02, 0.66, dot(normal, normalize(vViewPosition))); vec3 vien = mix(vec3(0.74, 0.62, 0.59), vec3(1.0), ria); // khối quay đi thì dịu xuống và ửng hồng: vành tai, hàm, cổ, sống mũi mới ra hình
    reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, diffuseColor.rgb * RECIPROCAL_PI * sang * vien, skinK); reflectedLight.indirectDiffuse *= mix(vec3(1.0), vien, skinK); }
  { vec3 W = normalize(vViewPosition), A = normal - W * dot(normal, W), B = W * dot(L, W) - L; float g = smoothstep(-0.35, 1.0, dot(A, B) / max(length(A) * length(B), 1e-3)) * (1.0 - max(dot(normal, W), 0.0)); reflectedLight.directDiffuse += gemK * diffuseColor.rgb * sunNow * (0.10 + 0.85 * g) * mix(1.0, 0.16, smoothstep(0.30, 0.80, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)))); reflectedLight.directDiffuse *= mix(1.0, 0.72, gemK * smoothstep(0.45, 0.85, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)))); } // ngọc: nắng vào một bên thì lòng đá sáng ở bên kia
  reflectedLight.directSpecular *= mix(1.0, 0.45, skinK); reflectedLight.indirectSpecular *= mix(1.0, 0.55, skinK) * (1.0 - 0.85 * hairK);
  // lụa mỏng ngược nắng thì nắng xuyên qua
  float back = clamp(-nl, 0.0, 1.0) * 0.55 + pow(clamp(dot(normalize(vViewPosition), -L), 0.0, 1.0), 4.0) * 0.5; reflectedLight.directDiffuse += sunNow * RECIPROCAL_PI * diffuseColor.rgb * back * smoothstep(0.05, 0.6, vWear.x) * (1.0 - vWear.y) * uThin; ${SHEEN('nl', '(1.0 - skinK) * (1.0 - hairK) * (1.0 - metalK) * (1.0 - gemK)')} }`);
}
