import * as THREE from 'three';
import { DEEP_GLSL, SKY_GLSL, SUN_DIR } from '../core/shading';
import { islandHeight, PADS } from './layout';
import { GROUND_GLSL, GX, GZ, GW, GH, type Ground } from './ground';
import { FLOATS, POND, UNDER_GLSL, floatTop, rim, under, type Float } from './lands';
import { rect } from './trees';
import { U, outdoors, CLOUD_GLSL } from './plant';
import { SKY } from './sky';
import { billboards } from './environment';
import { HOLE, SHOAL } from './wild/shoal';
import { clamp, fbm2, rng, sstep } from '../core/noise';

const V = THREE.Vector3; type V3 = THREE.Vector3;
/** Dải đất nước chảy qua dưới chân vách: không trồng gì ở đây. */
export const stream = (x: number, z: number) => { const p = PADS.pavilion; return z > 20 && z < 47 && (Math.abs(x - p.x + 9) < 13 || Math.abs(x - p.x - 9) < 9); };
/** Biến và hàm chung của biển, hồ, thác: trời soi bóng, vách đá soi bóng, bóng nắng tầm xa. */
export const shared = () => ({ uTime: U.uTime, uDetail: U.uNoise, uDip: U.uDip, uSky: SKY, uGH: U.uGH, uGM: U.uGM, uGF: U.uGF, uFarMap: U.uFarMap, uFarM: U.uFarM, uFarOn: U.uFarOn, uCloudTex: U.uNoise, uCloudT: U.uCloudT });
export const SUN_GLSL = /* glsl */ `uniform highp sampler2DShadow uFarMap; uniform mat4 uFarM; uniform float uFarOn; ${CLOUD_GLSL}/** Điểm p có nắng hay nằm trong bóng núi. */
float sunAt(vec3 p){ vec3 c = (uFarM * vec4(p, 1.0)).xyz; if (uFarOn < 0.5) return 1.0; float cs = cloudShade(c.xy); if (any(lessThan(c, vec3(0.0))) || any(greaterThan(c, vec3(1.0)))) return cs; c.z -= 0.0005; const float t = 1.2 / 4096.0;
  return (texture(uFarMap, c + vec3(-t, -t, 0.0)) + texture(uFarMap, c + vec3(t, -t, 0.0)) + texture(uFarMap, c + vec3(-t, t, 0.0)) + texture(uFarMap, c + vec3(t, t, 0.0))) * 0.25 * cs; }
`;
const WATER = /* glsl */ `varying vec3 vW; varying vec2 vU; uniform float uTime; uniform sampler2D uDetail, uDip; uniform samplerCube uSky; ${SKY_GLSL} ${GROUND_GLSL} ${SUN_GLSL}
float gAt(vec2 p){ if (${UNDER_GLSL}) { ${FLOATS.map(f => `if (distance(p, vec2(${f.x.toFixed(1)}, ${f.z.toFixed(1)})) < ${(f.R * 1.4).toFixed(1)}) return -30.0;`).join(' ')} } // dưới đảo treo vẫn là biển
  vec2 q = p - G0; if (q.x < 0.0 || q.y < 0.0 || q.x > GS.x - 2.0 || q.y > GS.y - 2.0) return -30.0; return texelFetch(uGH, ivec2(q), 0).r; }
/** Màu soi trên mặt nước: đi tia trên bản đồ độ cao, gặp vách đá thì lấy màu vách, không thì lấy trời mây. */
vec3 mirror(vec3 p, vec3 r, float lod, float amt){
  vec3 s = textureLod(uSky, vec3(r.x, max(r.y, 0.015), r.z), lod).rgb; if (amt < 0.02) return s;
  float t = 1.5, a = 0.0, k = 1.0, best = -1.0, b = 0.0; bool hit = false; for (int i = 0; i < 17; i++) { vec3 q = p + r * t; if (q.y > 235.0) break; float y = gAt(q.xz), h = (y - q.y) / t; if (h > 0.0) { hit = true; break; } if (y > p.y + 0.3 && h > best) { best = h; b = t; } a = t; t *= 1.36; }
  // tia đi sát mép núi thì cũng soi một phần màu núi: mép bóng mềm, không lấm tấm từng điểm ảnh
  if (!hit) { k = smoothstep(-0.11, 0.0, best); if (k < 0.01) return s; t = b; } else for (int i = 0; i < 4; i++) { float m = (a + t) * 0.5; vec3 q = p + r * m; if (gAt(q.xz) > q.y) t = m; else a = m; }
  vec3 q = p + r * t; vec4 n = gHeightN(q.xz); vec3 rock = mix(vec3(0.20,0.19,0.175), vec3(0.34,0.32,0.285), texture2D(uDetail, vec2((q.x + q.z) * 0.02, q.y * 0.006)).r);
  vec3 c = mix(rock, vec3(0.085,0.135,0.040), smoothstep(0.58, 0.78, n.y)) * (vec3(0.42,0.50,0.60) + vec3(2.2,1.85,1.45) * max(dot(n.xyz, SUN_DIR), 0.0) * sunAt(q + n.xyz * 2.0));
  return mix(s, applyAir(c, q - cameraPosition, cameraPosition.y), amt * k * smoothstep(420.0, 260.0, t));
}
vec2 slope(vec2 p, float s, float a, vec2 drift){ mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)); return texture2D(uDip, m * p * s + drift).rg * s * m; }
`;
const VERT = 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

/** Bản đồ núi để soi bóng xuống biển: mỗi ô 4 m, rgb là màu đá, cỏ dưới nắng nhân với độ cao, a là độ cao; tầng càng nhỏ càng mờ. */
function peaks(g: Ground) {
  const n = GW / 4, d = new Uint16Array(n * n * 4), h = g.h, half = THREE.DataUtils.toHalfFloat, N = new V();
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * 4 * GW + i * 4, y = (h[k] + h[k + 2] + h[k + 2 * GW] + h[k + 2 * GW + 2]) / 4; if (y <= 0) continue;
    N.set(h[k - 2] - h[k + 4], 6, h[k - 2 * GW] - h[k + 4 * GW]).normalize(); const o = (j * n + i) * 4, w = sstep(0.66, 0.92, N.y) * sstep(10, 30, y) * 0.75, l = Math.max(N.dot(SUN_DIR), 0) * 0.75;
    d[o] = half((0.27 + (0.085 - 0.27) * w) * (0.42 + 2.2 * l) * y); d[o + 1] = half((0.255 + (0.135 - 0.255) * w) * (0.50 + 1.85 * l) * y); d[o + 2] = half((0.23 + (0.040 - 0.23) * w) * (0.60 + 1.45 * l) * y); d[o + 3] = half(y);
  }
  // dưới đảo treo vẫn là biển
  for (const f of FLOATS) { const R = f.R * 1.4; for (let z = Math.floor((f.z - R - GZ) / 4); z <= (f.z + R - GZ) / 4; z++) for (let x = Math.floor((f.x - R - GX) / 4); x <= (f.x + R - GX) / 4; x++) { const X = GX + x * 4 + 1.5, Z = GZ + z * 4 + 1.5; if (x >= 0 && z >= 0 && x < n && z < n && under(X, Z) && Math.hypot(X - f.x, Z - f.z) < R) d.fill(0, (z * n + x) * 4, (z * n + x) * 4 + 4); } }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

/** Năm lớp sóng chồng lên nhau: tỉ lệ, góc xoay, tốc độ trôi mỗi giây theo hai trục ảnh. */
const WAVES = [[0.0098, 0.4, 0.0040, 0.0021], [0.031, 1.9, -0.0085, 0.006], [0.093, 3.1, 0.020, -0.013], [0.27, 4.4, -0.045, -0.034], [0.71, 5.3, 0.09, 0.05]];
/** Mặt biển ghép từ các vành vuông lồng nhau, ô giữa rộng 160 m luôn ở quanh máy: một tấm 24 km thì toạ độ nội suy lệch vài mm mỗi khung, sát mặt nước thấy sóng rung. */
function rings() {
  const pos: number[] = [0, 0, 0], idx: number[] = []; [80, 400, 2000, 12000].forEach((r, k) => { const o = 1 + k * 4; pos.push(-r, 0, -r, -r, 0, r, r, 0, r, r, 0, -r); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (!k) idx.push(0, o + i, o + j); else idx.push(o - 4 + i, o + i, o + j, o - 4 + i, o + j, o - 4 + j); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

export function buildSea(g: Ground) {
  const depth = new THREE.DataTexture(g.depth as Uint8Array<ArrayBuffer>, GW / 2, GH / 2, THREE.RedFormat); depth.magFilter = depth.minFilter = THREE.LinearFilter; depth.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uPeak: { value: peaks(g) }, uDepth: { value: depth }, uSunk: U.uSunk, uRip: U.uRip, uShoal: SHOAL.tex, uShoalAt: SHOAL.at, uHole: HOLE, uEye: { value: new V() }, uRun: { value: WAVES.map(() => new THREE.Vector2()) } },
    vertexShader: 'varying vec2 vU; varying vec3 vW; void main(){ vU = position.xz; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${WATER} uniform highp sampler2DArray uShoal; uniform vec4 uShoalAt[4], uHole; uniform sampler2D uDepth, uPeak; uniform float uSunk; uniform vec4 uRip[8]; uniform vec3 uEye; uniform vec2 uRun[5]; ${DEEP_GLSL}
      /** Sóng lượn đều nhịp nhàng, tính thẳng bằng số thực, một vòng dài 1. */
      float roll(float x){ float s = fract(x) - 0.5; return s * (0.5 - abs(s)) * 16.0; }
      vec2 wave(vec2 q, float s, float a, vec2 run){ mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)); return texture2D(uDip, m * q * s + run).rg * s * m; }
      /** Trời và núi soi trên biển. Tia càng xa càng đọc tầng mờ hơn của bản đồ núi, như một chùm tia toả dần: mép bóng mềm cả trên đỉnh lẫn hai bên sườn. */
      vec3 loom(vec3 p, vec3 r, float amt){
        vec3 s = textureLod(uSky, vec3(r.x, max(r.y, 0.015), r.z), 7.0).rgb, c = vec3(0.0); if (amt < 0.02) return s; float t = 2.0, left = 1.0, far = 0.0;
        for (int i = 0; i < 15; i++) { vec3 q = p + r * t; if (q.y > 235.0 || left < 0.02) break; vec4 m = textureLod(uPeak, gUv(q.xz), log2(max(t * 0.045, 1.0))); float e = m.a / t, a = smoothstep(-0.25, 0.25, e - r.y) * smoothstep(0.0, 0.06, e) * smoothstep(420.0, 260.0, t) * left; c += m.rgb / max(m.a, 0.01) * a; far += t * a; left -= a; t *= 1.45; }
        float k = 1.0 - left; if (k < 0.01) return s; return mix(s, applyAir(mix(c / k, s * 0.55, 0.45), p + r * (far / k) - cameraPosition, cameraPosition.y), amt * k); // sóng lăn tăn trộn cả trời vào bóng núi
      }
      /** Đáy biển quanh các miền xa và đảo nhỏ; on: có đang ở gần vùng nào không. */
      float still = 0.0; // nước đọng trong khe núi kín gió: không sóng bọt, xanh thẫm
      float shelf = 1.0; // quanh đảo lẻ bãi lài rất rộng: bọt chỉ viền sát mép nước
      float shoal(vec2 p, out float on){ on = 0.0; for (int i = 0; i < 4; i++) { vec4 a = uShoalAt[i]; vec2 q = (p - a.xy) / a.z; if (a.w > 0.5 && max(abs(q.x), abs(q.y)) < 0.99) { on = 1.0; if (a.w > 1.5) still = smoothstep(0.80, 0.62, length(q)); else if (a.w > 1.1) shelf = 2.3; return texture(uShoal, vec3(q * 0.5 + 0.5, float(i))).r * 30.0 - 28.0; } } return -28.0; }
      void main(){
        // vU tính từ giữa tấm biển, tấm ấy luôn ở gần máy nên số nhỏ và chính xác dù đang cách gốc bản đồ mấy cây số
        vec2 hv = vW.xz - uHole.xy; float hd = length(hv); if (uHole.w > 0.5 && hd < uHole.z) discard; // Hải Nhãn: mặt biển thủng một lỗ tròn
        float suck = uHole.w > 0.5 ? smoothstep(uHole.z + 95.0, uHole.z, hd) : 0.0;
        vec3 ray = vec3(vU.x, 0.0, vU.y) - uEye; float dist = length(ray), T = uTime; vec3 v = ray / dist; vec2 p = vW.xz;
        // từng vạt gió làm mặt biển chỗ nhám chỗ lặng
        vec2 gust = vec2(texture2D(uDetail, p * 0.00115 + T * 0.0007).b, texture2D(uDetail, p * 0.0041 - T * 0.0012).b); float paw = gust.x * 0.65 + gust.y * 0.35, rough = smoothstep(0.34, 0.66, paw);
        // đẩy sóng con lệch đi để nhìn từ cao không thấy hoa văn lặp lại. Độ lệch không đọc từ ảnh: card chỉ lọc ảnh tới chừng 12 bit, nhân lên mấy chục mét là sóng đứng im rồi nhảy từng nấc cả phân
        vec2 q0 = vec2(dot(p, vec2(0.0031, 0.0013)) + T * 0.0019, dot(p, vec2(-0.0017, 0.0034)) - T * 0.0016), q1 = vec2(dot(p, vec2(0.0049, -0.0067)) - T * 0.0023, dot(p, vec2(0.0078, 0.0041)) + T * 0.0027);
        vec2 at = vU + vec2(roll(q0.x + 0.16 * roll(q1.y)) * 9.0 + roll(q1.x + 0.13 * roll(q0.y)) * 3.6, roll(q0.y + 0.15 * roll(q1.x)) * 5.5 + roll(q1.y + 0.14 * roll(q0.x)) * 3.4);
        vec2 g = ${WAVES.map(([s, a], i) => `wave(${i ? 'at' : 'vU'}, ${s}, ${a}, uRun[${i}]) * ${['5.4', '2.1', '0.80', '0.26', '0.085'][i]}`).join(' + ')};
        g *= mix(0.55, 1.25, rough) / (1.0 + dist * 0.0011);
        // sóng loang quanh chỗ chân đạp xuống nước, giữa vòng còn đọng ít bọt
        float wake = 0.0; if (dist < 70.0) for (int i = 0; i < 8; i++) { vec4 q = uRip[i]; if (q.w < 0.005) continue; vec2 e = p - q.xy; float l = length(e), R = 0.22 + q.z * 2.2, w = 0.20 + q.z * 0.34, b = (l - R) / w; wake = max(wake, max(smoothstep(R, R * 0.1, l) * 0.9, exp(-b * b * 7.0) * 0.8) * min(q.w, 0.85)); if (b < 2.6) g += e / max(l, 0.05) * sin((l - R) * 13.0) * exp(-b * b) * q.w * 0.95; }
        // mặt sóng quay lưng về phía máy thì ngả dần lại: ngoài đời chỗ đó khuất sau ngọn sóng
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y)); float bk = dot(-v, n); n = normalize(n - v * 0.5 * (sqrt(bk * bk + 0.04) - bk));
        float ndv = max(dot(-v, n), 0.03), F = 0.02 + 0.60 * pow(1.0 - ndv, 4.2);
        vec3 r = reflect(v, n); r.y = abs(r.y); vec2 uv = (p - G0 + 1.0) / GS; float inside = step(max(abs(uv.x - 0.5), abs(uv.y - 0.5)), 0.498), isle, bed = shoal(p, isle), dep = max(-mix(bed, texture2D(uDepth, uv).r * 30.0 - 28.0, inside), 0.0);
        float near = max(smoothstep(720.0, 420.0, length(p - vec2(20.0, 80.0))), smoothstep(560.0, 300.0, dist)), sh = sunAt(vW); vec3 sky = loom(vW, r, near);
        vec3 body = mix(vec3(0.030,0.240,0.235), vec3(0.008,0.070,0.125), 1.0 - exp(-dep * 0.16)); body = mix(body, body * vec3(0.72, 0.86, 0.98), rough * 0.6); body = mix(body, vec3(0.010, 0.075, 0.060), still * 0.85);
        float crest = clamp(length(g) * 1.6, 0.0, 1.0); body += vec3(0.015,0.105,0.095) * crest * (0.35 + 0.65 * sh) * (0.5 + 0.5 * pow(max(dot(v, SUN_DIR), 0.0), 2.0)); body *= mix(0.62, 1.12, sh);
        sky = mix(sky, sky * vec3(0.30, 0.42, 0.38), still); vec3 c = mix(body, sky, F); float sp = max(dot(r, SUN_DIR), 0.0); c += vec3(1.0,0.84,0.60) * (pow(sp, 650.0) * 16.0 + pow(sp, 70.0) * 0.55 + pow(sp, 12.0) * 0.10) * sh * smoothstep(0.02, 0.2, F + 0.12);
        // bọt: viền trắng quanh chân vách, từng lớp sóng xô vào rồi tan
        float f1 = texture2D(uDetail, p * 0.052 + T * 0.006).r, f2 = texture2D(uDetail, p * 0.17 - T * 0.012).a, f3 = texture2D(uDetail, p * 0.021 + 0.4).b, lace = f1 * 0.62 + f2 * 0.38;
        float fd = dep * mix(1.0, shelf, isle), wave = sin(fd * 0.72 + T * 0.85 + f3 * 9.0) * 0.5 + 0.5, shore = exp(-fd * 0.34) * 1.05 + exp(-fd * 0.11) * wave * wave * 0.52;
        float foam = smoothstep(0.62, 1.05, lace * 0.75 + shore * 0.78) * max(inside, isle) * smoothstep(0.02, 0.35, shore) * (1.0 - still); foam = max(foam, smoothstep(0.70, 0.92, lace) * smoothstep(0.66, 0.85, paw) * 0.35 * (1.0 - still) / (1.0 + dist * 0.004)); if (wake > 0.01) { float ld = log2(max(dist, 1.0)), k = 0.84 - wake * 0.56; foam = max(foam, smoothstep(k, k + 0.22, textureLod(uDetail, p * 0.37, ld).r * 0.45 + textureLod(uDetail, p * 0.83, ld).a * 0.55) * 0.75); }
        if (suck > 0.001) { // nước bị hút về phía miệng hố: vệt bọt dài xoáy dần vào, sát mép thì trắng xoá
          float an = atan(hv.y, hv.x) / 6.28318 + log(hd) * 0.11, rr = hd * 0.011 + T * 0.10; float s1 = mix(texture2D(uDetail, vec2(an * 9.0, rr)).g, texture2D(uDetail, vec2(fract(an + 0.5) * 9.0, rr)).g, smoothstep(0.40, 0.5, abs(fract(an) - 0.5))), s2 = texture2D(uDetail, p * 0.043 - normalize(hv) * T * 0.09).r;
          foam = max(foam, smoothstep(0.62 - suck * 0.34, 0.92 - suck * 0.30, s1 * 0.6 + s2 * 0.4) * suck); foam = max(foam, smoothstep(9.0, 0.5, hd - uHole.z) * 0.85); }
        c = mix(c, vec3(0.86,0.93,0.95) * mix(0.55, 1.12, sh), foam * 0.88); c = applyAir(c, ray, cameraPosition.y);
        if (uSunk > 0.01) c = mix(c, deepRock(uDetail, v, cameraPosition), uSunk * inside * smoothstep(-0.6, 0.5, texture2D(uDepth, uv).r * 30.0 - 28.0)); // mặt nước nằm dưới chân núi: ở đó là đá
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const m = new THREE.Mesh(rings(), mat); m.frustumCulled = false;
  // chỗ bắt đầu của từng lớp sóng tính sẵn ở đây bằng số chính xác gấp đôi, card chỉ việc cộng thêm quãng ngắn quanh máy
  m.onBeforeRender = (_r, _s, cam) => { const { x, z } = m.position, T = U.uTime.value, u = mat.uniforms; u.uEye.value.setFromMatrixPosition(cam.matrixWorld).sub(m.position); WAVES.forEach(([s, a, dx, dy], i) => { const c = Math.cos(a), n = Math.sin(a), f = (v: number) => v - Math.floor(v); u.uRun.value[i].set(f((c * x - n * z) * s + dx * T), f((n * x + c * z) * s + dy * T)); }); };
  return m;
}

/** Thác nước, hồ dưới chân thác, lá súng và màn hơi nước. */
export function buildWaterfall(flora: THREE.Texture) {
  const g = new THREE.Group(), p = PADS.pavilion, b = PADS.basin, z0 = p.z + p.hd + 0.5, Y = b.h + 0.35;
  const FALLS = [[p.x - 9, 13, p.h - 0.35, z0], [p.x + 9, 8, p.h - 0.55, z0]], pos: number[] = [], uv: number[] = [], sd: number[] = [], idx: number[] = [];
  const strip = (n: number, m: number, id: number, f: (t: number, s: number) => V3) => { const b0 = pos.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { const q = f(j / n, i / m - 0.5); pos.push(q.x, q.y, q.z); uv.push(i / m, j / n); sd.push(id); } for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = b0 + j * (m + 1) + i; idx.push(a, a + m + 1, a + 1, a + 1, a + m + 1, a + m + 2); } };
  FALLS.forEach(([x, w, y0, z], k) => {
    // nước vọt khỏi mép vách, rơi xuống thềm đá, rồi trườn theo sườn xuống hồ
    const yl = islandHeight(x, z + 12.5) + 0.1; for (const lay of [0, 1, 2]) strip(34, 14, k * 3 + lay, (t, s) => { const lip = Math.min(1, t * 10), q = Math.sqrt(t); return new V(x + s * w * (1 + t * 0.34 + lay * 0.06), y0 + 0.4 - lip * lip * 0.5 - (y0 - yl) * t * (0.35 * t + 0.65), z - 2.4 + Math.sin(lip * 1.57) * 2.2 + q * 11.5 - lay * 0.7 + Math.cos(s * 3) * (1.0 - lay * 0.4) + fbm2(s * 5 + lay * 9 + k * 4, t * 2.5, 3) * 1.1); });
    strip(26, 18, 10 + k, (t, s) => { const zz = z + 9.5 + t * 17, xx = x + s * w * (1.5 + t * 0.55) + fbm2(t * 3 + k * 7, s * 2, 2) * 1.5; return new V(xx, Math.max(islandHeight(xx, zz) + 0.34 + fbm2(xx * 0.5, zz * 0.5, 2) * 0.3, Y + 0.05), zz); });
  });
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fg.setAttribute('aS', new THREE.Float32BufferAttribute(sd, 1)); fg.setIndex(idx);
  const fm = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: shared(), vertexShader: VERT.replace('void main(){', 'attribute float aS; varying float vS; void main(){ vS = aS;'),
    fragmentShader: `varying float vS; varying vec3 vW; varying vec2 vU; uniform float uTime; uniform sampler2D uDetail; ${SKY_GLSL} ${SUN_GLSL}
      void main(){ float T = uTime, id = vS * 0.37, flow = step(9.5, vS), t = flow > 0.5 ? vU.y : sqrt(vU.y + 0.012), len = flow > 0.5 ? 0.42 : 1.0, sp = flow > 0.5 ? 0.45 : 1.0, x = vW.x + (texture2D(uDetail, vec2(vW.x * 0.02 + id, t * 0.30 * len - T * 0.10 * sp)).b - 0.5) * 1.8 * (t + flow);
        float a = texture2D(uDetail, vec2(x * 0.034 + id, t * 0.115 * len - T * 0.088 * sp)).g, b = texture2D(uDetail, vec2(x * 0.090 - id, t * 0.24 * len - T * 0.170 * sp)).g, c = texture2D(uDetail, vec2(x * 0.22 + id, t * 0.70 * len - T * 0.36 * sp)).r, w = texture2D(uDetail, vec2(x * 0.016 + id, t * 0.26 * len - T * 0.12 * sp)).b;
        float k = a * 0.42 + b * 0.30 + c * 0.16 + w * 0.24, e = min(vU.x, 1.0 - vU.x), edge = smoothstep(0.0, 0.06 + 0.20 * (a * 0.7 + w * 0.6) * (0.4 + t), e), al;
        if (flow > 0.5) al = smoothstep(0.40, 0.74, k + (1.0 - vU.y) * 0.18) * smoothstep(0.0, 0.10, vU.y) * smoothstep(1.0, 0.86, vU.y) * edge; else al = smoothstep(0.28 + t * 0.07, 0.62 + t * 0.05, k + (1.0 - t) * 0.20) * edge * smoothstep(0.0, 0.012, vU.y) * smoothstep(1.0, 0.965, vU.y);
        float sh = sunAt(vW + vec3(0.0, 0.5, 1.5)); vec3 col = mix(vec3(0.38,0.54,0.62), vec3(0.93,0.98,1.0), smoothstep(0.36, 0.72, k + t * 0.10)) * (0.60 + 0.56 * sh); vec3 ray = vW - cameraPosition;
        gl_FragColor = vec4(applyAir(col, ray, cameraPosition.y), al * 0.86); }`,
  });
  const falls = new THREE.Mesh(fg, fm); falls.renderOrder = 3; g.add(falls);

  // `A`: hai chỗ thác đổ xuống, `C`: tâm hồ, bán kính chỗ cạn và chỗ sâu
  const lake = (A: THREE.Vector4, C: THREE.Vector4, wave: number) => new THREE.ShaderMaterial({
    transparent: true, uniforms: { ...shared(), uA: { value: A }, uC: { value: C }, uWave: { value: wave } }, vertexShader: VERT,
    fragmentShader: `${WATER} uniform vec4 uA, uC; uniform float uWave;
      void main(){ vec3 ray = vW - cameraPosition; float dist = length(ray), T = uTime; vec3 v = ray / dist; vec2 p = vW.xz; float dep = vW.y - mix(gAt(p), gHeight(p), 0.999), rim = smoothstep(0.0, 0.32, dep);
        float da = length((p - uA.xy) * vec2(0.62, 1.0)), db = length((p - uA.zw) * vec2(0.80, 1.0)); vec2 ga = normalize(p - uA.xy + 0.01) * cos(da * 2.1 - T * 5.2) * exp(-da * 0.13) + normalize(p - uA.zw + 0.01) * cos(db * 2.4 - T * 5.6) * exp(-db * 0.15);
        vec2 g = slope(p, 0.060, 0.7, vec2(T * 0.010, T * 0.006)) * 0.55 + slope(p, 0.21, 2.2, vec2(-T * 0.030, T * 0.022)) * 0.20 + ga * 0.085; g *= uWave; vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float ndv = max(dot(-v, n), 0.03), F = 0.03 + 0.97 * pow(1.0 - ndv, 4.2); vec3 r = reflect(v, n); r.y = abs(r.y); float sh = sunAt(vW + vec3(0.0, 0.4, 0.0)); vec3 sky = mirror(vW, r, 1.0, 1.0);
        // đáy hồ nhìn qua làn nước: cát sỏi ở mép, xanh ngọc sâu dần ra giữa
        float deep = smoothstep(uC.z, uC.w, length(p - uC.xy)), st = texture2D(uDetail, (p + g * 3.0) * 0.21).r * 0.6 + texture2D(uDetail, (p + g * 3.0) * 0.67).a * 0.4;
        vec3 bed = mix(vec3(0.16,0.15,0.105), vec3(0.30,0.29,0.22), st), body = mix(bed * vec3(0.55, 0.80, 0.70), vec3(0.010,0.105,0.092), clamp(deep * 1.05 + 0.12, 0.0, 1.0)); float ca = pow(1.0 - abs(texture2D(uDetail, (p + g * 4.0) * 0.11 + T * 0.012).b - texture2D(uDetail, (p - g * 3.0) * 0.13 - T * 0.010).b) * 3.0, 6.0);
        body += vec3(0.10,0.16,0.12) * clamp(ca, 0.0, 1.0) * sh * (1.0 - deep) * 0.8; body *= 0.55 + 0.75 * sh; vec3 c = mix(body, sky, min(F, 0.86)); c += vec3(1.0,0.85,0.62) * pow(max(dot(r, SUN_DIR), 0.0), 500.0) * 9.0 * sh;
        float lace = texture2D(uDetail, p * 0.10 + g * 0.2 - T * 0.02).r * 0.6 + texture2D(uDetail, p * 0.31 + T * 0.03).a * 0.4, foam = smoothstep(0.52, 1.0, lace * 0.62 + exp(-da * 0.23) * 0.95 + exp(-db * 0.29) * 0.85); foam = max(foam, smoothstep(0.30, 0.02, dep) * smoothstep(0.40, 0.75, lace) * 0.45);
        gl_FragColor = vec4(applyAir(mix(c, vec3(0.88,0.95,0.96) * (0.55 + 0.6 * sh), foam * 0.92), ray, cameraPosition.y), rim); }`,
  });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(34, 48).rotateX(-Math.PI / 2), lake(new THREE.Vector4(p.x - 9, z0 + 25, p.x + 9, z0 + 25), new THREE.Vector4(b.x, b.z + 2, 33, 14), 1));
  pool.position.set(b.x, Y, b.z + 2); pool.renderOrder = 1; g.add(pool);
  const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 7, 48).rotateX(-Math.PI / 2), lake(new THREE.Vector4(9e3, 9e3, 9e3, 9e3), new THREE.Vector4(POND.x, POND.z, POND.r, POND.r * 0.4), 0.22));
  pond.position.set(POND.x, POND.y, POND.z); pond.renderOrder = 1; g.add(pond, skyFalls());

  // lá súng nổi thành từng đám
  const r = rng(411), q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), u = q.getAttribute('uv') as THREE.BufferAttribute, [u0, v0, u1, v1] = rect('pad'), M: THREE.Matrix4[] = [], C: THREE.Color[] = [], used: [number, number, number][] = []; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) ? u1 : u0, u.getY(i) ? v1 : v0);
  for (let k = 0; k < 13; k++) { const a = r() * 6.28, d = 12 + r() * 11, cx = b.x + Math.cos(a) * d, cz = b.z + 6 + Math.sin(a) * d * 0.9; for (let i = 0; i < 26; i++) { const e = Math.sqrt(r()) * 4.6, f = r() * 6.28, x = cx + Math.cos(f) * e, z = cz + Math.sin(f) * e, s = 0.55 + r() * 0.75;
    if (Math.hypot(x - FALLS[0][0], z - z0 - 25) < 10 || Math.hypot(x - FALLS[1][0], z - z0 - 25) < 8 || islandHeight(x, z) > Y - 0.18 || used.some(o => Math.hypot(o[0] - x, o[1] - z) < (o[2] + s) * 0.44)) continue; used.push([x, z, s]);
    M.push(new THREE.Matrix4().compose(new V(x, Y + 0.025 + r() * 0.03, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.06, r() * 6.28, (r() - 0.5) * 0.06)), new V(s, s, s))); const c = 0.8 + r() * 0.4; C.push(new THREE.Color(c * 1.05, c, c * 0.85)); } }
  for (let k = 0; k < 9; k++) { const a = k * 0.7 + r() * 0.5, d = POND.r * (0.5 + r() * 0.42), cx = POND.x + Math.cos(a) * d, cz = POND.z + Math.sin(a) * d; for (let i = 0; i < 22; i++) { const e = Math.sqrt(r()) * 4.2, f = r() * 6.28, x = cx + Math.cos(f) * e, z = cz + Math.sin(f) * e, s = 0.55 + r() * 0.75;
    if (islandHeight(x, z) > POND.y - 0.18 || used.some(o => Math.hypot(o[0] - x, o[1] - z) < (o[2] + s) * 0.44)) continue; used.push([x, z, s]); const c = 0.8 + r() * 0.4; C.push(new THREE.Color(c * 1.05, c, c * 0.85));
    M.push(new THREE.Matrix4().compose(new V(x, POND.y + 0.025 + r() * 0.03, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.06, r() * 6.28, (r() - 0.5) * 0.06)), new V(s, s, s))); } }
  const pads = new THREE.InstancedMesh(q, outdoors(new THREE.MeshStandardMaterial({ map: flora, alphaTest: 0.5, roughness: 0.42, side: THREE.DoubleSide })), M.length); M.forEach((m, i) => { pads.setMatrixAt(i, m); pads.setColorAt(i, C[i]); }); pads.receiveShadow = true; pads.renderOrder = 2; g.add(pads);

  const mist = [...Array(34)].map((_, i) => { const a = i * 2.4, k = i % 3 === 2 ? 1 : 0, f = FALLS[k]; return { p: new V(f[0] + Math.sin(a) * f[1] * 0.75, islandHeight(f[0], z0 + 12) + 0.6 + (i % 6) * 2.1, z0 + 12.5 + Math.cos(a) * 3.4), s: 4.5 + (i % 5) * 2.2, a: 0.36 - (i % 6) * 0.045 }; });
  g.add(billboards(mist, 0.5)); return { group: g, poolY: Y };
}

/** Thác từ mép đảo treo đổ xuống, tan thành hơi nước giữa chừng trời: [đảo, hướng, bề rộng, độ dài]. */
const DROPS: [number, number, number, number][] = [[0, 1.95, 11, 150], [0, 0.55, 6, 110], [1, 0.9, 7, 120], [6, 1.4, 5.5, 105], [3, 2.3, 4.5, 90], [9, -1.86, 9, 135], [9, -3.02, 6.5, 115], [10, -2.9, 4.5, 85], [12, -1.7, 5, 90], [14, -2.3, 3.6, 70]];
export function skyFalls(isles: readonly Float[] = FLOATS, drops: readonly [number, number, number, number][] = DROPS) {
  const pos: number[] = [], uv: number[] = [], sd: number[] = [], idx: number[] = [], puffs: { p: V3; s: number; a: number }[] = [], n = 40, m = 10;
  drops.forEach(([i, a, w, L], k) => {
    const f = isles[i], cx = Math.cos(a), cz = Math.sin(a), R = rim(f, a), top = floatTop(f, f.x + cx * R * 0.96, f.z + cz * R * 0.96) - 0.3;
    for (let lay = 0; lay < 3; lay++) { const b0 = pos.length / 3; for (let j = 0; j <= n; j++) for (let q = 0; q <= m; q++) {
      const t = j / n, s = q / m - 0.5, lip = Math.min(1, t * 14), out = R * 0.93 + Math.sin(lip * 1.57) * (R * 0.07 + 1.6) + Math.sqrt(t) * 7 - lay * 0.8 + Math.cos(s * 3) * 0.9 + fbm2(s * 4 + lay * 9 + k * 5, t * 3, 2) * 1.6, side = s * w * (1 + t * 1.1 + lay * 0.08);
      pos.push(f.x + cx * out - cz * side, top + 0.35 - lip * lip * 0.7 - L * t * (0.4 * t + 0.6), f.z + cz * out + cx * side); uv.push(q / m, t); sd.push(k * 3 + lay, w, L); }
      for (let j = 0; j < n; j++) for (let q = 0; q < m; q++) { const o = b0 + j * (m + 1) + q; idx.push(o, o + m + 1, o + 1, o + 1, o + m + 1, o + m + 2); } }
    for (let j = 0; j < 9; j++) { const t = 0.5 + j * 0.07, o = R + 8.5 + Math.sin(j * 2.4) * 2; puffs.push({ p: new V(f.x + cx * o - cz * Math.sin(j * 1.7) * w * 0.7, top - L * t * (0.4 * t + 0.6), f.z + cz * o + cx * Math.sin(j * 1.7) * w * 0.7), s: w * (1.1 + t * 1.1), a: 0.26 - Math.abs(j - 5) * 0.03 }); }
  });
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); fg.setAttribute('aS', new THREE.Float32BufferAttribute(sd, 3)); fg.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: shared(), vertexShader: VERT.replace('void main(){', 'attribute vec3 aS; varying vec3 vS; void main(){ vS = aS;'),
    fragmentShader: `varying vec3 vS; varying vec3 vW; varying vec2 vU; uniform float uTime; uniform sampler2D uDetail; ${SKY_GLSL} ${SUN_GLSL}
      void main(){ float T = uTime, id = vS.x * 0.37, t = sqrt(vU.y + 0.01), l = vS.z / 40.0, x = (vU.x - 0.5) * vS.y * (1.0 + vU.y * 0.8); x += (texture2D(uDetail, vec2(x * 0.02 + id, t * 0.3 * l - T * 0.10)).b - 0.5) * 2.4 * t;
        float a = texture2D(uDetail, vec2(x * 0.040 + id, t * 0.11 * l - T * 0.085)).g, b = texture2D(uDetail, vec2(x * 0.10 - id, t * 0.22 * l - T * 0.16)).g, c = texture2D(uDetail, vec2(x * 0.24 + id, t * 0.62 * l - T * 0.34)).r, w = texture2D(uDetail, vec2(x * 0.018 + id, t * 0.24 * l - T * 0.11)).b;
        float k = a * 0.42 + b * 0.30 + c * 0.16 + w * 0.24, e = min(vU.x, 1.0 - vU.x), al = smoothstep(0.30 + vU.y * 0.22, 0.64 + vU.y * 0.16, k + (1.0 - t) * 0.22) * smoothstep(0.0, 0.08 + 0.26 * (a * 0.7 + w * 0.6) * (0.4 + t), e) * smoothstep(0.0, 0.02, vU.y) * smoothstep(1.0, 0.42, vU.y);
        float sh = sunAt(vW + SUN_DIR * 3.0); vec3 col = mix(vec3(0.42,0.58,0.66), vec3(0.93,0.98,1.0), smoothstep(0.36, 0.72, k + t * 0.10)) * (0.60 + 0.56 * sh);
        gl_FragColor = vec4(applyAir(col, vW - cameraPosition, cameraPosition.y), al * 0.84); }`,
  });
  const g = new THREE.Group(), f = new THREE.Mesh(fg, mat); f.renderOrder = 3; g.add(f, billboards(puffs, 0.5)); return g;
}
