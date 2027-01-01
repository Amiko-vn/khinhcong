import * as THREE from 'three';
import { U, farLit } from './plant';
import { GROUND_GLSL } from './ground';
import { MEADOW_GLSL } from './grass';
import type { Art } from './art';

/** Lớp ảnh trong `land.avif`. */
const LAYER = '\n#define GRASS 0.0\n#define FOREST 1.0\n#define DIRT 2.0\n#define CLIFF 3.0\n#define MOSS 4.0\n';
export const COMMON = /* glsl */ `
uniform highp sampler2DArray uLand, uLandN; uniform sampler2D uNoise; varying vec3 vWP; varying vec3 vWN; ${LAYER}
struct Tx { vec3 c; float h; vec2 n; float ao; };
/** Đọc ảnh lặp mà không lộ ô: trộn hai lần đọc lệch nhau theo nhiễu. */
Tx tile(float l, vec2 uv, vec2 dx, vec2 dy){
  float k = texture2D(uNoise, uv * 0.071).b * 9.0, i = floor(k), f = k - i; vec2 oa = sin(vec2(3.1, 7.3) * i) * 0.5, ob = sin(vec2(3.1, 7.3) * (i + 1.0)) * 0.5;
  vec4 a = textureGrad(uLand, vec3(uv + oa, l), dx, dy), b = textureGrad(uLand, vec3(uv + ob, l), dx, dy); float w = smoothstep(0.25, 0.75, f + (b.a - a.a) * 0.5);
  vec3 n; if (w < 0.004) n = textureGrad(uLandN, vec3(uv + oa, l), dx, dy).rgb; else if (w > 0.996) n = textureGrad(uLandN, vec3(uv + ob, l), dx, dy).rgb; else n = mix(textureGrad(uLandN, vec3(uv + oa, l), dx, dy).rgb, textureGrad(uLandN, vec3(uv + ob, l), dx, dy).rgb, w); vec4 c = mix(a, b, w); return Tx(c.rgb, c.a, n.xy * 2.0 - 1.0, n.z);
}
struct Px { vec3 c; float h; vec3 n; float ao; };
/** Phủ ba mặt theo toạ độ thế giới, chỉ đọc những mặt có trọng số. */
Px wall(float l, vec3 p, vec3 w, float s, vec3 sg){
  Px r = Px(vec3(0.0), 0.0, vec3(0.0), 0.0); vec3 q = p * s, dx = dFdx(q), dy = dFdy(q);
  if (w.x > 0.02) { Tx t = tile(l, vec2(q.z, -q.y), vec2(dx.z, -dx.y), vec2(dy.z, -dy.y)); r.c += t.c * w.x; r.h += t.h * w.x; r.ao += t.ao * w.x; r.n += vec3(0.0, -t.n.y, t.n.x) * w.x; }
  if (w.z > 0.02) { Tx t = tile(l, vec2(q.x + 0.37, -q.y), vec2(dx.x, -dx.y), vec2(dy.x, -dy.y)); r.c += t.c * w.z; r.h += t.h * w.z; r.ao += t.ao * w.z; r.n += vec3(t.n.x, -t.n.y, 0.0) * w.z; }
  if (w.y > 0.02) { Tx t = tile(l, q.xz, dx.xz, dy.xz); r.c += t.c * w.y; r.h += t.h * w.y; r.ao += t.ao * w.y; r.n += vec3(t.n.x, 0.0, t.n.y) * w.y; }
  return r;
}
/** Nhiễu phủ ba mặt, để mảng rêu và vết loang không bị kéo dài trên sườn dốc. */
vec4 mottle(vec3 p, vec3 w){
  vec3 dx = dFdx(p), dy = dFdy(p); vec4 r = vec4(0.0);
  if (w.x > 0.02) r += textureGrad(uNoise, p.zy, dx.zy, dy.zy) * w.x; if (w.z > 0.02) r += textureGrad(uNoise, p.xy, dx.xy, dy.xy) * w.z; if (w.y > 0.02) r += textureGrad(uNoise, p.xz, dx.xz, dy.xz) * w.y; return r;
}
/** Cánh hoa, lá rụng: từng cánh nhỏ rải theo ô, xa thì hoà thành màu. */
float petals(vec2 p, float k, float px){
  float o = 0.0; for (int i = 0; i < 2; i++) { vec2 q = p * (i == 0 ? 10.5 : 14.0) + float(i) * 3.7, c = floor(q), f = fract(q) - 0.5; vec3 r = fract(sin(vec3(dot(c, vec2(12.98, 78.23)), dot(c, vec2(39.34, 11.13)), dot(c, vec2(73.15, 52.23)))) * 43758.54);
    float a = r.x * 6.283; f = mat2(cos(a), sin(a), -sin(a), cos(a)) * (f - (r.yz - 0.5) * 0.3); o = max(o, step(fract(r.x * 7.7 + r.y * 3.1), k * 0.62) * smoothstep(0.30, 0.22, length(f * vec2(1.0, 1.75)))); }
  return mix(o, k * 0.13, smoothstep(0.015, 0.06, px));
}
`;

/** Sắc đất của một kiểu đảo lẻ. `leaf`: màu lá rụng, cánh hoa phủ đất, và phủ dày tới đâu; `bed`: phần lá mục, đất trần, cát, rêu đá; `grass`, `rock`, `sand`: màu nhân vào. */
export interface Turf { leaf: [number, number, number, number]; bed: [number, number, number, number]; grass: [number, number, number]; rock: [number, number, number]; sand: [number, number, number]; /** Ba tấm màu trải theo bản đồ thay cho `leaf`, `bed`, `grass` (Vạn Thú Lâm, mỗi khu một màu đất): nửa cạnh, và tâm ở đâu trong thế giới. */ map?: { leaf: THREE.Texture; bed: THREE.Texture; grass: THREE.Texture; half: number; at: { value: THREE.Vector2 } } }
/** Đất, vách đá của cả quần đảo (`terrain`), tảng đá (`rock`), núi xa (`far`), và mặt trong của vách (`inner`): chỉ vẽ khi máy quay nằm trong lòng đá, từ sau lưng người trở ra xa, để vách không thủng nhìn ra trời biển. */
export function landMaterial(art: Art, mode: 'terrain' | 'rock' | 'far' | 'inner', turf?: Turf) {
  const I = mode === 'inner', m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: I ? THREE.BackSide : THREE.FrontSide }), T = mode === 'terrain', F = mode === 'far';
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, { uLand: { value: art.land }, uLandN: { value: art.landN }, uNoise: U.uNoise, uGH: U.uGH, uGM: U.uGM, uGF: U.uGF, uTime: U.uTime, ...(I ? { uHeroV: U.uHeroV, uSunk: U.uSunk } : {}), ...(turf ? { uLeaf: { value: turf.leaf }, uBed: { value: turf.bed }, uGrassT: { value: turf.grass }, uRockT: { value: turf.rock }, uSandT: { value: turf.sand } } : {}), ...(turf?.map ? { uLeafM: { value: turf.map.leaf }, uBedM: { value: turf.map.bed }, uGrassM: { value: turf.map.grass }, uSoilAt: turf.map.at, uSoilH: { value: turf.map.half } } : {}) });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN;${F ? ' attribute float aCav; varying float vCav;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 wm = modelMatrix;
      #ifdef USE_INSTANCING
        wm = modelMatrix * instanceMatrix;
      #endif
      vWP = (wm * vec4(position, 1.0)).xyz; vWN = ${I ? '-' : ''}mat3(wm) * (normal / vec3(dot(wm[0].xyz, wm[0].xyz), dot(wm[1].xyz, wm[1].xyz), dot(wm[2].xyz, wm[2].xyz))); // tảng đá giãn không đều nên pháp tuyến phải chia cho bình phương tỉ lệ${F ? ' vCav = aCav;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${F ? 'varying float vCav;\n' : ''}${COMMON}${T ? GROUND_GLSL + MEADOW_GLSL : ''}\nvec3 lN; float lRough, lAO, lSky = 1.0;${I ? ' uniform vec3 uHeroV; uniform float uSunk;' : ''}${turf ? (turf.map ? ' uniform sampler2D uLeafM, uBedM, uGrassM; uniform vec2 uSoilAt; uniform float uSoilH; uniform vec3 uRockT, uSandT; vec4 uLeaf, uBed; vec3 uGrassT;' : ' uniform vec4 uLeaf, uBed; uniform vec3 uGrassT, uRockT, uSandT;') : ''}`)
      .replace('#include <map_fragment>', `${I ? 'if (vViewPosition.z < uHeroV.z + 0.45 || uSunk <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;' : ''}
        ${turf?.map ? '{ vec2 sq = (vWP.xz - uSoilAt) / (uSoilH * 2.0) + 0.5; uLeaf = texture2D(uLeafM, sq); uLeaf.rgb *= uLeaf.rgb; uBed = vec4(texture2D(uBedM, sq).rgb, 1.0); uGrassT = texture2D(uGrassM, sq).rgb * 2.0; }' : ''}
        vec3 N = normalize(vWN), w = pow(abs(N), vec3(6.0)); w /= w.x + w.y + w.z; w = max(w - 0.03, 0.0); w /= w.x + w.y + w.z; vec3 sg = sign(N); float dist = distance(vWP, cameraPosition);
        vec4 nb = mottle(vWP * 0.0085, w), nm = mottle(vWP * 0.047 + 0.31, w);
        ${F ? `
        // vách đá xám có vệt nước chảy dọc, rừng phủ sườn thoải và các khe
        Px R = wall(CLIFF, vWP * vec3(1.0, 0.32, 1.0), w, 0.0125, sg); float rl = dot(R.c, vec3(0.3, 0.6, 0.1));
        float st = texture2D(uNoise, vec2((vWP.x + vWP.z) * 0.0062, vWP.y * 0.0009)).g * 0.6 + texture2D(uNoise, vec2((vWP.x - vWP.z) * 0.0021, vWP.y * 0.0006)).g * 0.4;
        vec3 rock = mix(vec3(0.135,0.145,0.155), vec3(0.325,0.318,0.300), smoothstep(0.34, 0.66, st)) * mix(1.0, rl * 3.4, 0.35); rock *= mix(vec3(1.0), vec3(1.08, 1.0, 0.88), smoothstep(0.45, 0.7, nb.b));
        float gm = smoothstep(0.26, 0.50, N.y + (nm.b - 0.5) * 0.50 + (nb.r - 0.5) * 0.30 + (0.5 - vCav) * 0.55 + (rl - 0.25) * 0.35); vec3 wood = mix(vec3(0.026,0.058,0.026), vec3(0.075,0.115,0.036), smoothstep(0.3, 0.7, nm.g * 0.6 + nb.g * 0.4));
        vec3 col = mix(rock, wood, gm * 0.94) * mix(0.50, 1.14, smoothstep(0.18, 0.72, vCav)); lN = normalize(N + R.n * 0.35 * (1.0 - gm)); lRough = 0.96; lAO = mix(0.55, 1.0, smoothstep(0.1, 0.7, vCav));
        ` : `
        // vách đá: hai cỡ vân chồng lên nhau, sẫm ở khe, loang màu theo mảng lớn
        vec3 col = vec3(0.0); float rh = 0.5; lN = N; lRough = 0.93; lAO = 1.0;
        ${T ? `// chỗ chắc chắn cỏ phủ kín (dù khe đá sâu tới đâu) thì khỏi tính vách đá nằm bên dưới
        if (N.y + (nm.b - 0.5) * 0.22 < 0.851 || vWP.y + (nm.g - 0.5) * 5.0 < 5.0) ` : ''}{
        Px A = wall(CLIFF, vWP * vec3(1.0, 0.82, 1.0), w, 0.021, sg), B; float nf = 1.0 - smoothstep(280.0, 430.0, dist); // vân nhỏ ở rất xa đã nhoè thành một màu: lấy luôn màu trung bình
        vec4 mb = textureLod(uLand, vec3(0.5, 0.5, CLIFF), 20.0); B = Px(mb.rgb, mb.a, vec3(0.0), textureLod(uLandN, vec3(0.5, 0.5, CLIFF), 20.0).b); if (nf > 0.0) { Px b = wall(CLIFF, vWP.zyx + 7.3, w.zyx, 0.115, sg.zyx); B.c = mix(B.c, b.c, nf); B.h = mix(B.h, b.h, nf); B.n = b.n.zyx * nf; B.ao = mix(B.ao, b.ao, nf); }
        vec3 rock = A.c * mix(vec3(1.0), B.c * 2.6, 0.62); rh = A.h * 0.6 + B.h * 0.4; vec3 rn = A.n * 0.85 + B.n * 0.8 * (1.0 - smoothstep(60.0, 260.0, dist) * 0.6); float rao = A.ao * mix(1.0, B.ao, 0.7);
        float nr = 1.0 - smoothstep(7.0, 34.0, dist); if (nr > 0.01) { Px C = wall(CLIFF, vWP + 2.1, w, 0.43, sg); rock *= mix(vec3(1.0), C.c * 2.5, nr * 0.62); rn += C.n * nr * 0.75; rao *= mix(1.0, C.ao, nr * 0.7); }
        rock = mix(rock, rock * vec3(1.16, 1.0, 0.80), smoothstep(0.52, 0.72, nb.b) * 0.7); rock *= mix(0.80, 1.14, smoothstep(0.3, 0.7, nm.b));
        float streak = texture2D(uNoise, vec2((vWP.x + vWP.z) * 0.043, vWP.y * 0.0035)).g; rock *= mix(vec3(1.0), mix(vec3(0.62, 0.64, 0.66), vec3(1.0), smoothstep(0.40, 0.58, streak + abs(N.y) * 0.8)), smoothstep(12.0, 70.0, dist) * 0.8 + 0.2);
        // rêu bám mặt ngửa và khe ẩm
        float ms = smoothstep(${T ? '0.30, 0.62' : '0.42, 0.80'}, N.y + (nm.g - 0.5) * 0.9 + (0.5 - rh) * 0.35) * smoothstep(1.5, 7.0, vWP.y); vec3 moss = mix(vec3(0.060,0.090,0.020), vec3(0.135,0.165,0.035), B.h);
        ${turf ? 'rock *= uRockT; ms = clamp(ms * uBed.w, 0.0, 1.0);' : ''} rock = mix(rock, moss, ms * ${T ? '0.62' : '0.8'}); col = rock; lN = normalize(N + rn * mix(1.0, 0.45, ms)); lAO = rao;
        }
        ${T ? `
        float gm = smoothstep(0.60, 0.72, N.y + (nm.b - 0.5) * 0.22 + (0.5 - rh) * 0.26) * ${turf ? 'max(smoothstep(0.74, 0.90, N.y), smoothstep(1.8, 5.0, vWP.y + (nm.g - 0.5) * 5.0))' : 'smoothstep(1.8, 5.0, vWP.y + (nm.g - 0.5) * 5.0)'};
        if (gm > 0.003) {
          vec2 gp = vWP.xz, gx = dFdx(gp), gy = dFdy(gp), u = gUv(gp); vec4 gk = ${turf ? 'vec4(1.0, uBed.x * 0.9 + (nb.r - 0.5) * 0.7 * step(0.01, uBed.x), uBed.y * 0.9 + (nb.g - 0.5) * 0.7 * step(0.01, uBed.y), 0.0), ff = vec4(sqrt(uLeaf.rgb), uLeaf.a * smoothstep(0.30, 0.56, nb.g * 0.5 + nm.b * 0.5 + uLeaf.a * 0.14))' : 'texture2D(uGM, u), ff = texture2D(uGF, u)'}; float fw = max(length(gx), length(gy));
          float nt = texture2D(uNoise, gp * 0.137 + 0.5).g, far = smoothstep(45.0, 130.0, dist); vec3 mc = meadow(uNoise, gp, gk.a) * mix(1.0, mix(0.62, 1.42, smoothstep(0.32, 0.70, nt * 0.6 + nm.g * 0.4)), far); Tx g = tile(GRASS, gp * 0.36, gx * 0.36, gy * 0.36); float gl = dot(g.c, vec3(0.3, 0.6, 0.1));
          vec3 gc = mc * ${turf ? 'uGrassT * ' : ''}mix(1.0, gl * 5.2, 0.85) * 0.92; gc = mix(gc, g.c * mc * 5.0, 0.25); vec2 gn = g.n; float gh = g.h, ga = g.ao;
          float fs = smoothstep(0.42, 0.62, gk.g + (nm.r - 0.5) * 0.35 + (0.5 - g.h) * 0.25), ds = smoothstep(0.38, 0.62, gk.b + (nm.g - 0.5) * 0.45 + (0.5 - g.h) * 0.3);
          if (fs > 0.01) { Tx t = tile(FOREST, gp * 0.29, gx * 0.29, gy * 0.29); gc = mix(gc, t.c * vec3(0.92, 0.98, 0.86), fs * 0.85); gn = mix(gn, t.n, fs); ga = mix(ga, t.ao, fs); }
          if (ds > 0.01) { Tx t = tile(DIRT, gp * 0.31, gx * 0.31, gy * 0.31); gc = mix(gc, t.c * ${turf?.map ? 'vec3(0.42, 0.42, 0.38)' : '1.05'}, ds); gn = mix(gn, t.n, ds); ga = mix(ga, t.ao, ds); }
          ${turf ? `{ // cát: bờ biển thoải, hay cả đảo
            float sd = max(uBed.z, 1.0 - smoothstep(${turf.map ? '0.5, 1.5, vWP.y + (nm.r - 0.5) * 1.6 + (nb.b - 0.5) * 1.2' : '4.2, 6.6, vWP.y + (nm.r - 0.5) * 3.0 + (nb.b - 0.5) * 2.0'})); if (sd > 0.01) { Tx t = tile(DIRT, gp * 0.23, gx * 0.23, gy * 0.23); float tl = dot(t.c, vec3(0.3, 0.6, 0.1)) / max(dot(textureLod(uLand, vec3(0.5, 0.5, DIRT), 20.0).rgb, vec3(0.3, 0.6, 0.1)), 0.02), rp = sin((gp.x * 1.7 + gp.y * 0.8 + nb.b * 30.0 + nm.b * 5.0) * 2.4) * (1.0 - smoothstep(14.0, 60.0, dist)) * (1.0 - step(0.9, uBed.z)); vec3 sc = uSandT * mix(1.0, tl, 0.30) * (0.94 + nm.g * 0.14 + rp * 0.03); sd = smoothstep(0.25, 0.75, sd + (0.5 - g.h) * 0.3); gc = mix(gc, sc, sd); gn = mix(gn, t.n * 0.35 + vec2(0.9, 0.42) * rp * 0.12, sd); ga = mix(ga, 1.0, sd * 0.7); ff.a *= 1.0 - sd; } }
            gc = mix(gc, uLeaf.rgb * (0.55 + 0.5 * nt), min(ff.a, 1.0) * mix(0.16, 0.50, smoothstep(12.0, 90.0, dist)));
          ` : ''}float pt = petals(gp, ff.a, fw); gc = mix(gc, ff.rgb * ff.rgb * 0.95, pt);
          col = mix(col, gc, gm); lN = normalize(mix(lN, normalize(N + vec3(gn.x, 0.0, gn.y) * 0.75), gm)); lAO = mix(lAO, ga * mix(1.0, 0.84, gk.g), gm); lRough = mix(lRough, 0.96, gm); lSky = 1.0 + gm * 0.9;
        }` : ''}
        float wet = smoothstep(2.6, 0.3, vWP.y + (nm.r - 0.5) * 1.6); col *= mix(1.0, 0.42, wet); lRough = mix(lRough, 0.38, wet);
        `}
        diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = lRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(lN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= lAO * lSky; reflectedLight.indirectSpecular *= lAO; reflectedLight.directDiffuse *= ' + (I ? '0.0; reflectedLight.directSpecular *= 0.0;' : 'mix(1.0, lAO, 0.35);'));
    if (F) s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n gl_FragColor.rgb = applyAir(gl_FragColor.rgb, vFogRay * 0.46, cameraPosition.y);\n#endif'); // vòng núi xa đã đẩy ra gấp hơn hai lần: tính sương như khi còn ở gần
    farLit(s);
  };
  m.customProgramCacheKey = () => `dat-${mode}${turf ? (turf.map ? '-lam' : '-dao') : ''}`; return m;
}
