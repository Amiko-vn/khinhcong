import * as THREE from 'three';
import { U, farLit } from '../plant';
import { COMMON as LAND } from '../land';
import type { MatName } from '../builder';
import type { Theme } from './regions';

/** Lớp ảnh trong `public/mien/dat.avif`. */
const G = { dung: 0, tuyet: 1, cat: 2, minh: 3, bang: 4, vach: 5, sa: 6, ho: 7 };
/** Mỗi miền: lớp nền phẳng, lớp vách, màu nhân vào từng lớp. */
const SOIL: Record<Exclude<Theme, 'thien'>, { flat: number; steep: number; tf: string; ts: string }> = {
  huyet: { flat: G.dung, steep: G.vach, tf: '0.86, 0.74, 0.72', ts: '0.92, 0.72, 0.68' }, minh: { flat: G.minh, steep: G.vach, tf: '0.78, 0.86, 0.76', ts: '1.02, 1.12, 1.04' },
  bang: { flat: G.tuyet, steep: G.bang, tf: '0.96, 1.0, 1.06', ts: '0.92, 1.02, 1.12' }, chien: { flat: G.cat, steep: G.sa, tf: '1.0, 0.96, 0.88', ts: '1.0, 0.94, 0.86' },
};
/** Ảnh đất của miền ngoài khơi nằm trên card ở dạng còn mã sRGB, lấy màu ra thì giải mã. */
const COMMON = LAND.replace(/textureGrad\(uLand, (vec3\([^)]*\)), dx, dy\)/g, 'sRGBTransferEOTF(textureGrad(uLand, $1, dx, dy))');
/** Đất đá của một miền. `rock`: đá tảng, không có số liệu tính sẵn ở đỉnh. */
export function wildLand(tex: { land: THREE.Texture; landN: THREE.Texture }, id: Exclude<Theme, 'thien'>, rock = false) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), S = SOIL[id];
  m.onBeforeCompile = (s: any) => {
    Object.assign(s.uniforms, { uLand: { value: tex.land }, uLandN: { value: tex.landN }, uNoise: U.uNoise, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; varying vec3 vWN; varying vec4 vLit;${rock ? '' : ' attribute vec4 aLit;'}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      mat4 wm = modelMatrix;
      #ifdef USE_INSTANCING
        wm = modelMatrix * instanceMatrix;
      #endif
      vWP = (wm * vec4(position, 1.0)).xyz; vWN = mat3(wm) * (normal / vec3(dot(wm[0].xyz, wm[0].xyz), dot(wm[1].xyz, wm[1].xyz), dot(wm[2].xyz, wm[2].xyz))); vLit = ${rock ? 'vec4(1.0, 1.0, 1.0, 0.0)' : 'aLit'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vLit; uniform float uTime;\n${COMMON}\nvec3 lN, lGlow = vec3(0.0); float lRough, lAO;
      vec3 meanOf(float l){ return max(sRGBTransferEOTF(textureLod(uLand, vec3(0.5, 0.5, l), 20.0)).rgb, 0.02); }`)
      .replace('#include <map_fragment>', `
        vec3 N = normalize(vWN), w = pow(abs(N), vec3(6.0)); w /= w.x + w.y + w.z; w = max(w - 0.03, 0.0); w /= w.x + w.y + w.z; vec3 sg = sign(N); float dist = distance(vWP, cameraPosition), T = uTime;
        vec4 nb = mottle(vWP * 0.0085, w), nm = mottle(vWP * 0.047 + 0.31, w); const float FL = ${S.flat}.0, ST = ${S.steep}.0; vec3 ms = meanOf(ST), mf = meanOf(FL);
        float gm = smoothstep(${id === 'chien' ? '0.70, 0.84' : id === 'bang' ? '0.56, 0.74' : '0.62, 0.80'}, N.y + (nm.b - 0.5) * 0.26 + (nb.g - 0.5) * 0.16); lN = N; lRough = 0.93; lAO = 1.0; vec3 col = vec3(0.0);
        if (gm < 0.997) {
          Px A = wall(ST, vWP * vec3(1.0, 0.86, 1.0), w, ${id === 'chien' ? '0.017' : '0.021'}, sg); float nf = 1.0 - smoothstep(260.0, 420.0, dist); vec3 rock = A.c, rn = A.n * 0.85; float rao = A.ao;
          if (nf > 0.0) { Px B = wall(ST, vWP.zyx + 7.3, w.zyx, 0.105, sg.zyx); rock *= mix(vec3(1.0), B.c / ms, 0.62 * nf); rn += B.n.zyx * 0.8 * nf; rao *= mix(1.0, B.ao, 0.7 * nf); }
          float nr = 1.0 - smoothstep(7.0, 34.0, dist); if (nr > 0.01) { Px C = wall(ST, vWP + 2.1, w, 0.41, sg); rock *= mix(vec3(1.0), C.c / ms, nr * 0.6); rn += C.n * nr * 0.75; rao *= mix(1.0, C.ao, nr * 0.7); }
          float streak = texture2D(uNoise, vec2((vWP.x + vWP.z) * 0.043, vWP.y * 0.0035)).g; rock *= mix(0.80, 1.16, smoothstep(0.3, 0.7, nm.b)) * mix(0.72, 1.0, smoothstep(0.38, 0.58, streak + abs(N.y) * 0.8)); col = rock * vec3(${S.ts});
          ${id === 'bang' ? 'col = mix(col, col * vec3(0.70, 0.88, 1.04), smoothstep(0.45, 0.75, nb.b)); lRough = 0.42; col = mix(col, vec3(0.80, 0.86, 0.93), smoothstep(0.10, 0.66, N.y + (nm.g - 0.5) * 0.5) * 0.85);' : ''}
          ${id === 'minh' ? 'col = mix(col, vec3(0.055, 0.085, 0.050) * (0.6 + A.h), smoothstep(0.35, 0.7, N.y + (nm.g - 0.5) * 0.9) * 0.7);' : ''}
          ${id === 'chien' ? 'float band = texture2D(uNoise, vec2(0.13, vWP.y * 0.011 + (nb.b - 0.5) * 0.05)).b; col *= mix(vec3(0.80, 0.66, 0.58), vec3(1.16, 1.06, 0.94), smoothstep(0.35, 0.65, band));' : ''}
          lN = normalize(N + rn${id === 'bang' ? ' * 0.7' : ''}); lAO = ${id === 'bang' ? 'mix(1.0, rao, 0.4)' : 'rao'};
        }
        if (gm > 0.003) {
          vec2 gp = vWP.xz, gx = dFdx(gp), gy = dFdy(gp); Tx a = tile(FL, gp * 0.31, gx * 0.31, gy * 0.31), b = tile(FL, gp.yx * 0.047 + 0.3, gx.yx * 0.047, gy.yx * 0.047); float fa = 1.0 - smoothstep(60.0, 190.0, dist);
          vec3 gc = b.c * mix(vec3(1.0), a.c / mf, 0.75 * fa) * vec3(${S.tf}); vec2 gn = a.n * fa * ${id === 'bang' ? '0.55' : '0.8'} + b.n.yx * 0.6; float ga = mix(1.0, a.ao, fa) * b.ao;${id === 'bang' ? ' ga = mix(1.0, ga, 0.35);' : ''} gc *= mix(0.80, 1.16, smoothstep(0.32, 0.70, nm.g * 0.6 + nb.b * 0.4));
          ${id === 'chien' ? 'float rp = sin((gp.x * 1.9 + gp.y * 0.62 + nb.b * 34.0 + nm.b * 5.0) * 2.6); gn += vec2(0.95, 0.31) * rp * 0.16 * (1.0 - smoothstep(18.0, 70.0, dist)); gc *= 1.0 + rp * 0.045 * fa;' : ''}
          col = mix(col, gc, gm); lN = normalize(mix(lN, normalize(N + vec3(gn.x, 0.0, gn.y) * 0.8), gm)); lAO = mix(lAO, ga, gm); lRough = mix(lRough, ${id === 'bang' ? '0.62' : '0.96'}, gm);
        }
        float mk = vLit.a;
        ${id === 'huyet' ? `if (mk > 0.004) { // dung nham: vỏ đen trôi chậm, nứt ra những đường rực đỏ
          vec2 p = vWP.xz, dr = vec2(T * 0.0065, -T * 0.0045); vec2 wv = (texture2D(uNoise, p * 0.006 + dr).gb - 0.5) * 9.0; vec2 q = p + wv, qx = dFdx(p), qy = dFdy(p); Tx a = tile(FL, q * 0.030 + dr, qx * 0.030, qy * 0.030), b = tile(FL, q.yx * 0.105 - dr * 2.0, qx.yx * 0.105, qy.yx * 0.105);
          float big = texture2D(uNoise, p * 0.0043 - dr * 0.6).b * 0.65 + texture2D(uNoise, p * 0.016 + dr).b * 0.35, crust = smoothstep(0.30, 0.52, a.h * 0.62 + b.h * 0.38 + (big - 0.5) * 1.15), heat = (1.0 - crust) * smoothstep(0.02, 0.5, mk), pulse = 0.85 + 0.15 * sin(T * 0.9 + big * 21.0);
          col = mix(col, b.c * vec3(0.30, 0.20, 0.18), smoothstep(0.05, 0.4, mk)); lGlow = mix(vec3(1.35, 0.075, 0.010), vec3(3.6, 0.98, 0.13), heat * heat) * heat * pulse + vec3(0.20, 0.012, 0.002) * smoothstep(0.1, 0.8, mk); lRough = mix(lRough, 0.55, mk);
        }` : ''}
        ${id === 'bang' ? `if (mk > 0.004) { vec2 p = vWP.xz, x = dFdx(p), y = dFdy(p); Tx a = tile(${G.ho}.0, p * 0.052, x * 0.052, y * 0.052), b = tile(${G.ho}.0, p.yx * 0.17 + 0.4, x.yx * 0.17, y.yx * 0.17); float ice = smoothstep(0.15, 0.75, mk + (nm.b - 0.5) * 0.7); vec3 c = a.c * mix(vec3(1.0), b.c / meanOf(${G.ho}.0), 0.45) * vec3(0.80, 0.95, 1.12); col = mix(col, c, ice); lN = normalize(mix(lN, normalize(N + vec3(a.n.x, 0.0, a.n.y) * 0.16), ice)); lRough = mix(lRough, mix(0.10, 0.5, smoothstep(0.3, 0.7, a.h)), ice); lAO = mix(lAO, 1.0, ice); }` : ''}
        ${id === 'minh' ? 'if (mk > 0.004) { float wt = smoothstep(0.1, 0.8, mk + (nm.b - 0.5) * 0.6); col *= mix(1.0, 0.36, wt); lRough = mix(lRough, 0.22, wt); }' : ''}
        float wet = smoothstep(2.6, 0.3, vWP.y + (nm.r - 0.5) * 1.6); col *= mix(1.0, ${id === 'bang' ? '0.75' : '0.42'}, wet); lRough = mix(lRough, 0.38, wet); lAO *= mix(1.0, vLit.b, 0.9); diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = lRough;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += lGlow;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(lN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= lAO * ${id === 'bang' ? '1.35' : '1.1'}; reflectedLight.indirectSpecular *= lAO; reflectedLight.directDiffuse *= mix(1.0, lAO, 0.35);`);
    farLit(s); s.fragmentShader = s.fragmentShader.replace('sunNow = directLight.color;', `{ vec2 e = abs(vDirectionalShadowCoord[0].xy - 0.5); float far = smoothstep(0.43, 0.495, max(e.x, e.y)); if (vDirectionalShadowCoord[0].z > 1.0 || vDirectionalShadowCoord[0].z < 0.0) far = 1.0; directLight.color *= mix(vLit.g, vLit.r, far); } sunNow = directLight.color;`);
  };
  m.customProgramCacheKey = () => `mien-${id}-${rock}`; return m;
}

const lum = 'dot(col, vec3(0.3, 0.6, 0.1))';
/** Sắc riêng của nhà cửa ở từng miền: đoạn mã chạy sau khi tính xong màu của vật liệu. */
export const TONE: Record<Theme, (k: MatName) => string> = {
  // Ma cung: đá đen, gỗ cháy, ngói huyết dụ, lửa đỏ
  huyet: k => (k === 'roof' || k === 'glaze' ? `col = mix(vec3(${lum}), col, 0.2) * vec3(0.95, 0.16, 0.11); bR = max(bR, 0.34);` : k === 'column' || k === 'painted' ? `col = mix(vec3(${lum}), col, 0.5) * vec3(0.62, 0.20, 0.16);` : k === 'lamp' || k === 'lantern' || k === 'door' ? 'bE *= vec3(1.9, 0.42, 0.22); col *= vec3(0.6, 0.3, 0.28);' : `col = vec3(${lum}) * vec3(0.40, 0.31, 0.31);`),
  // U Minh: rêu mốc, lửa ma xanh
  minh: k => (k === 'lamp' || k === 'lantern' || k === 'door' ? 'float eL = dot(bE, vec3(0.5, 0.4, 0.1)); bE = vec3(0.10, 1.25, 0.72) * eL * 1.7; col *= vec3(0.35, 0.55, 0.48);' : `col = mix(vec3(${lum}), col, 0.28) * vec3(0.52, 0.62, 0.55); col = mix(col, vec3(0.045, 0.075, 0.045), smoothstep(0.48, 0.72, n1.g * 0.5 + n2.b * 0.5) * 0.7);`),
  // Băng cung: tường trắng xanh, mái phủ tuyết
  bang: k => (k === 'lamp' || k === 'lantern' || k === 'door' ? 'float eL = dot(bE, vec3(0.5, 0.4, 0.1)); bE = vec3(0.32, 0.85, 1.7) * eL * 1.4; col *= vec3(0.55, 0.75, 1.0);' : `col = mix(vec3(${lum}), col, 0.22) * ${k === 'roof' || k === 'glaze' ? 'vec3(0.62, 0.92, 1.30) * 1.5' : k === 'wall' || k === 'column' || k === 'painted' ? 'vec3(0.95, 1.25, 1.62) * 2.2 + vec3(0.05, 0.07, 0.10)' : 'vec3(0.92, 1.06, 1.24)'}; col = mix(col, vec3(0.80, 0.86, 0.94), smoothstep(0.42, 0.74, N.y + (n2.b - 0.5) * 0.7) * 0.92); bR = mix(bR, 0.6, 0.4);`),
  // Cổ chiến trường: bạc màu, cát bám
  chien: k => (k === 'steel' ? 'col = mix(col, vec3(0.30, 0.19, 0.10), 0.35); col = mix(col, vec3(0.52, 0.38, 0.22), smoothstep(0.35, 0.8, N.y) * 0.8);' : k === 'door' || k === 'lamp' || k === 'lantern' ? `bE *= 0.12; col = vec3(${lum}) * vec3(0.9, 0.72, 0.52);` : `col = mix(vec3(${lum}), col, 0.4) * vec3(1.05, 0.86, 0.64); col = mix(col, vec3(0.50, 0.36, 0.20), smoothstep(0.35, 0.8, N.y + (n2.b - 0.5) * 0.8) * 0.75);`),
  // Thiên Cung: ngọc trắng, ngói vàng
  thien: k => (k === 'roof' ? `col = vec3(${lum}) * vec3(1.30, 1.42, 1.62) + vec3(0.018, 0.022, 0.030); bR = 0.6;` /* ngói xám của khu ngoại môn */ : k === 'glaze' ? `col = vec3(${lum}) * vec3(4.6, 3.0, 0.86) + vec3(0.10, 0.055, 0.008); bM = 0.35; bR = 0.32;` : k === 'teal' ? 'col = vec3(0.72, 0.50, 0.17) * (0.5 + n2.g); bM = 0.6; bR = 0.35;' : k === 'column' ? `col = vec3(0.74, 0.72, 0.68) * (0.8 + ${lum} * 1.2); bR = 0.25;` : k === 'wall' || k === 'stone' || k === 'pave' || k === 'stair' || k === 'relief' ? `col = mix(vec3(${lum}), vec3(0.42), 0.35) * vec3(1.62, 1.60, 1.55); bR = min(bR, 0.5);` : k === 'door' ? 'bE *= 1.5;' : ''),
};
