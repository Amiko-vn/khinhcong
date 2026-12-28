import * as THREE from 'three';
import { SKY_GLSL } from '../core/shading';
import { islandHeight, PADS } from './layout';
import { GROUND_GLSL } from './ground';
import { rect } from './trees';
import { U, outdoors, CLOUD_GLSL } from './plant';
import { SKY } from './sky';
import { billboards } from './environment';
import { clamp, fbm2, rng } from '../core/noise';

const V = THREE.Vector3; type V3 = THREE.Vector3;
/** Dải đất nước chảy qua dưới chân vách: không trồng gì ở đây. */
export const stream = (x: number, z: number) => { const p = PADS.pavilion; return z > 20 && z < 47 && (Math.abs(x - p.x + 9) < 13 || Math.abs(x - p.x - 9) < 9); };
/** Biến và hàm chung của biển, hồ, thác: trời soi bóng, vách đá soi bóng, bóng nắng tầm xa. */
export const shared = () => ({ uTime: U.uTime, uDetail: U.uNoise, uSky: SKY, uGH: U.uGH, uGM: U.uGM, uGF: U.uGF, uFarMap: U.uFarMap, uFarM: U.uFarM, uFarOn: U.uFarOn, uCloudTex: U.uNoise, uCloudT: U.uCloudT });
export const SUN_GLSL = /* glsl */ `uniform highp sampler2DShadow uFarMap; uniform mat4 uFarM; uniform float uFarOn; ${CLOUD_GLSL}/** Điểm p có nắng hay nằm trong bóng núi. */
float sunAt(vec3 p){ vec3 c = (uFarM * vec4(p, 1.0)).xyz; if (uFarOn < 0.5) return 1.0; float cs = cloudShade(c.xy); if (any(lessThan(c, vec3(0.0))) || any(greaterThan(c, vec3(1.0)))) return cs; c.z -= 0.0008; const float t = 1.2 / 4096.0;
  return (texture(uFarMap, c + vec3(-t, -t, 0.0)) + texture(uFarMap, c + vec3(t, -t, 0.0)) + texture(uFarMap, c + vec3(-t, t, 0.0)) + texture(uFarMap, c + vec3(t, t, 0.0))) * 0.25 * cs; }
`;
const WATER = /* glsl */ `varying vec3 vW; varying vec2 vU; uniform float uTime; uniform sampler2D uDetail; uniform samplerCube uSky; ${SKY_GLSL} ${GROUND_GLSL} ${SUN_GLSL}
float gAt(vec2 p){ vec2 q = p - G0; if (q.x < 0.0 || q.y < 0.0 || q.x > GS.x - 2.0 || q.y > GS.y - 2.0) return -30.0; return texelFetch(uGH, ivec2(q), 0).r; }
/** Màu soi trên mặt nước: đi tia trên bản đồ độ cao, gặp vách đá thì lấy màu vách, không thì lấy trời mây. */
vec3 mirror(vec3 p, vec3 r, float lod, float amt){
  vec3 s = textureLod(uSky, vec3(r.x, max(r.y, 0.015), r.z), lod).rgb; if (amt < 0.02) return s;
  float t = 1.5, a = 0.0; bool hit = false; for (int i = 0; i < 17; i++) { vec3 q = p + r * t; if (q.y > 235.0) break; if (gAt(q.xz) > q.y) { hit = true; break; } a = t; t *= 1.36; }
  if (!hit) return s; for (int i = 0; i < 4; i++) { float m = (a + t) * 0.5; vec3 q = p + r * m; if (gAt(q.xz) > q.y) t = m; else a = m; }
  vec3 q = p + r * t; vec4 n = gHeightN(q.xz); vec3 rock = mix(vec3(0.20,0.19,0.175), vec3(0.34,0.32,0.285), texture2D(uDetail, vec2((q.x + q.z) * 0.02, q.y * 0.006)).r);
  vec3 c = mix(rock, vec3(0.085,0.135,0.040), smoothstep(0.58, 0.78, n.y)) * (vec3(0.42,0.50,0.60) + vec3(2.2,1.85,1.45) * max(dot(n.xyz, SUN_DIR), 0.0) * sunAt(q + n.xyz * 2.0));
  return mix(s, applyAir(c, q - cameraPosition, cameraPosition.y), amt * smoothstep(420.0, 260.0, t));
}
vec2 slope(vec2 p, float s, float a, vec2 drift, float e){ mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)); vec2 q = m * p * s + drift; float h = texture2D(uDetail, q).b; return (vec2(texture2D(uDetail, q + vec2(e, 0.0)).b, texture2D(uDetail, q + vec2(0.0, e)).b) - h) / e * s * m; }
`;
const VERT = 'varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';

export function buildSea() {
  const N = 512, S = 560, d = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) d[j * N + i] = clamp((islandHeight((i / (N - 1) * 2 - 1) * S, (j / (N - 1) * 2 - 1) * S) + 28) * 8.5, 0, 255);
  const depth = new THREE.DataTexture(d, N, N, THREE.RedFormat); depth.magFilter = depth.minFilter = THREE.LinearFilter; depth.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uDepth: { value: depth } }, vertexShader: VERT,
    fragmentShader: `${WATER} uniform sampler2D uDepth;
      void main(){
        vec3 ray = vW - cameraPosition; float dist = length(ray), T = uTime; vec3 v = ray / dist; vec2 p = vW.xz;
        // từng vạt gió làm mặt biển chỗ nhám chỗ lặng
        float paw = texture2D(uDetail, p * 0.00115 + T * 0.0007).b * 0.65 + texture2D(uDetail, p * 0.0041 - T * 0.0012).b * 0.35, rough = smoothstep(0.34, 0.66, paw);
        vec2 g = slope(p, 0.0098, 0.4, vec2(T * 0.0040, T * 0.0021), 0.012) * 5.4 + slope(p, 0.031, 1.9, vec2(-T * 0.0085, T * 0.006), 0.014) * 2.1 + slope(p, 0.093, 3.1, vec2(T * 0.020, -T * 0.013), 0.016) * 0.80 + slope(p, 0.27, 4.4, vec2(-T * 0.045, -T * 0.034), 0.018) * 0.26;
        g *= mix(0.55, 1.25, rough) / (1.0 + dist * 0.0011); vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float ndv = max(dot(-v, n), 0.03), F = min(0.02 + 0.98 * pow(1.0 - ndv, 5.0), 0.72);
        vec3 r = reflect(v, n); r.y = abs(r.y); vec2 uv = p / ${(S * 2).toFixed(1)} + 0.5; float inside = step(max(abs(uv.x - 0.5), abs(uv.y - 0.5)), 0.498), dep = max(-mix(-28.0, texture2D(uDepth, uv).r * 30.0 - 28.0, inside), 0.0);
        float near = smoothstep(720.0, 420.0, length(p - vec2(20.0, 80.0))), sh = sunAt(vW); vec3 sky = mirror(vW, r, 1.2 + min(dist * 0.0016, 2.2), near);
        vec3 body = mix(vec3(0.030,0.240,0.235), vec3(0.008,0.070,0.125), 1.0 - exp(-dep * 0.16)); body = mix(body, body * vec3(0.72, 0.86, 0.98), rough * 0.6);
        float crest = clamp(length(g) * 1.6, 0.0, 1.0); body += vec3(0.015,0.105,0.095) * crest * (0.35 + 0.65 * sh) * (0.5 + 0.5 * pow(max(dot(v, SUN_DIR), 0.0), 2.0)); body *= mix(0.62, 1.12, sh);
        vec3 c = mix(body, sky, F); float sp = max(dot(r, SUN_DIR), 0.0); c += vec3(1.0,0.84,0.60) * (pow(sp, 650.0) * 16.0 + pow(sp, 70.0) * 0.55 + pow(sp, 12.0) * 0.10) * sh * smoothstep(0.02, 0.2, F + 0.12);
        // bọt: viền trắng quanh chân vách, từng lớp sóng xô vào rồi tan
        float f1 = texture2D(uDetail, p * 0.052 + T * 0.006).r, f2 = texture2D(uDetail, p * 0.17 - T * 0.012).a, f3 = texture2D(uDetail, p * 0.021 + 0.4).b, lace = f1 * 0.62 + f2 * 0.38;
        float wave = sin(dep * 0.72 + T * 0.85 + f3 * 9.0) * 0.5 + 0.5, shore = exp(-dep * 0.34) * 1.05 + exp(-dep * 0.11) * wave * wave * 0.52;
        float foam = smoothstep(0.62, 1.05, lace * 0.75 + shore * 0.78) * inside * smoothstep(0.02, 0.35, shore); foam = max(foam, smoothstep(0.70, 0.92, lace) * smoothstep(0.66, 0.85, paw) * 0.35 / (1.0 + dist * 0.004));
        c = mix(c, vec3(0.86,0.93,0.95) * mix(0.55, 1.12, sh), foam * 0.88); gl_FragColor = vec4(applyAir(c, ray, cameraPosition.y), 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2), mat); m.frustumCulled = false; return m;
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

  const pool = new THREE.Mesh(new THREE.CircleGeometry(34, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, uniforms: { ...shared(), uA: { value: new THREE.Vector4(p.x - 9, z0 + 25, p.x + 9, z0 + 25) } }, vertexShader: VERT,
    fragmentShader: `${WATER} uniform vec4 uA;
      void main(){ vec3 ray = vW - cameraPosition; float dist = length(ray), T = uTime; vec3 v = ray / dist; vec2 p = vW.xz; float dep = vW.y - mix(gAt(p), gHeight(p), 0.999), rim = smoothstep(0.0, 0.32, dep);
        float da = length((p - uA.xy) * vec2(0.62, 1.0)), db = length((p - uA.zw) * vec2(0.80, 1.0)); vec2 ga = normalize(p - uA.xy + 0.01) * cos(da * 2.1 - T * 5.2) * exp(-da * 0.13) + normalize(p - uA.zw + 0.01) * cos(db * 2.4 - T * 5.6) * exp(-db * 0.15);
        vec2 g = slope(p, 0.060, 0.7, vec2(T * 0.010, T * 0.006), 0.016) * 0.55 + slope(p, 0.21, 2.2, vec2(-T * 0.030, T * 0.022), 0.018) * 0.20 + ga * 0.085; vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        float ndv = max(dot(-v, n), 0.03), F = 0.03 + 0.97 * pow(1.0 - ndv, 4.2); vec3 r = reflect(v, n); r.y = abs(r.y); float sh = sunAt(vW + vec3(0.0, 0.4, 0.0)); vec3 sky = mirror(vW, r, 1.0, 1.0);
        // đáy hồ nhìn qua làn nước: cát sỏi ở mép, xanh ngọc sâu dần ra giữa
        float deep = smoothstep(33.0, 14.0, length(p - vec2(${b.x.toFixed(1)}, ${(b.z + 2).toFixed(1)}))), st = texture2D(uDetail, (p + g * 3.0) * 0.21).r * 0.6 + texture2D(uDetail, (p + g * 3.0) * 0.67).a * 0.4;
        vec3 bed = mix(vec3(0.16,0.15,0.105), vec3(0.30,0.29,0.22), st), body = mix(bed * vec3(0.55, 0.80, 0.70), vec3(0.010,0.105,0.092), clamp(deep * 1.05 + 0.12, 0.0, 1.0)); float ca = pow(1.0 - abs(texture2D(uDetail, (p + g * 4.0) * 0.11 + T * 0.012).b - texture2D(uDetail, (p - g * 3.0) * 0.13 - T * 0.010).b) * 3.0, 6.0);
        body += vec3(0.10,0.16,0.12) * clamp(ca, 0.0, 1.0) * sh * (1.0 - deep) * 0.8; body *= 0.55 + 0.75 * sh; vec3 c = mix(body, sky, min(F, 0.86)); c += vec3(1.0,0.85,0.62) * pow(max(dot(r, SUN_DIR), 0.0), 500.0) * 9.0 * sh;
        float lace = texture2D(uDetail, p * 0.10 + g * 0.2 - T * 0.02).r * 0.6 + texture2D(uDetail, p * 0.31 + T * 0.03).a * 0.4, foam = smoothstep(0.52, 1.0, lace * 0.62 + exp(-da * 0.23) * 0.95 + exp(-db * 0.29) * 0.85); foam = max(foam, smoothstep(0.30, 0.02, dep) * smoothstep(0.40, 0.75, lace) * 0.45);
        gl_FragColor = vec4(applyAir(mix(c, vec3(0.88,0.95,0.96) * (0.55 + 0.6 * sh), foam * 0.92), ray, cameraPosition.y), rim); }`,
  }));
  pool.position.set(b.x, Y, b.z + 2); pool.renderOrder = 1; g.add(pool);

  // lá súng nổi thành từng đám
  const r = rng(411), q = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), u = q.getAttribute('uv') as THREE.BufferAttribute, [u0, v0, u1, v1] = rect('pad'), M: THREE.Matrix4[] = [], C: THREE.Color[] = [], used: [number, number, number][] = []; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) ? u1 : u0, u.getY(i) ? v1 : v0);
  for (let k = 0; k < 13; k++) { const a = r() * 6.28, d = 12 + r() * 11, cx = b.x + Math.cos(a) * d, cz = b.z + 6 + Math.sin(a) * d * 0.9; for (let i = 0; i < 26; i++) { const e = Math.sqrt(r()) * 4.6, f = r() * 6.28, x = cx + Math.cos(f) * e, z = cz + Math.sin(f) * e, s = 0.55 + r() * 0.75;
    if (Math.hypot(x - FALLS[0][0], z - z0 - 25) < 10 || Math.hypot(x - FALLS[1][0], z - z0 - 25) < 8 || islandHeight(x, z) > Y - 0.18 || used.some(o => Math.hypot(o[0] - x, o[1] - z) < (o[2] + s) * 0.44)) continue; used.push([x, z, s]);
    M.push(new THREE.Matrix4().compose(new V(x, Y + 0.025 + r() * 0.03, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 0.06, r() * 6.28, (r() - 0.5) * 0.06)), new V(s, s, s))); const c = 0.8 + r() * 0.4; C.push(new THREE.Color(c * 1.05, c, c * 0.85)); } }
  const pads = new THREE.InstancedMesh(q, outdoors(new THREE.MeshStandardMaterial({ map: flora, alphaTest: 0.5, roughness: 0.42, side: THREE.DoubleSide })), M.length); M.forEach((m, i) => { pads.setMatrixAt(i, m); pads.setColorAt(i, C[i]); }); pads.receiveShadow = true; pads.renderOrder = 2; g.add(pads);

  const mist = [...Array(34)].map((_, i) => { const a = i * 2.4, k = i % 3 === 2 ? 1 : 0, f = FALLS[k]; return { p: new V(f[0] + Math.sin(a) * f[1] * 0.75, islandHeight(f[0], z0 + 12) + 0.6 + (i % 6) * 2.1, z0 + 12.5 + Math.cos(a) * 3.4), s: 4.5 + (i % 5) * 2.2, a: 0.36 - (i % 6) * 0.045 }; });
  g.add(billboards(mist, 0.5)); return { group: g, poolY: Y };
}
