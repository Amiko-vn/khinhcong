import * as THREE from 'three';
import { DEEP_GLSL, SKY_GLSL } from '../core/shading';
import { U } from './plant';

/** Bầu trời: mây khối dựng bằng cách đi tia một lần lúc nạp game, cất vào ảnh khối (cube map) rồi dùng lại cho nền trời và mặt nước. */
export const SKY = { value: null as THREE.CubeTexture | null };
const FULL = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HASH = /* glsl */ `
vec3 hash33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float worley(vec3 p, float per){ vec3 c = floor(p), f = p - c; float d = 1.0; for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 o = vec3(float(i), float(j), float(k)), q = o + hash33(mod(c + o, per)) - f; d = min(d, dot(q, q)); } return 1.0 - sqrt(d); }
float vnoise(vec3 p, float per){ vec3 c = floor(p), f = p - c; f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  #define H(a, b, e) hash13(mod(c + vec3(a, b, e), per))
  return mix(mix(mix(H(0., 0., 0.), H(1., 0., 0.), f.x), mix(H(0., 1., 0.), H(1., 1., 0.), f.x), f.y), mix(mix(H(0., 0., 1.), H(1., 0., 1.), f.x), mix(H(0., 1., 1.), H(1., 1., 1.), f.x), f.y), f.z); }
`;

/** Khối nhiễu 3 chiều lặp: R nền mây cuộn, G vụn mịn. */
function noiseVolume(r: THREE.WebGLRenderer, N = 96) {
  const t = new THREE.WebGL3DRenderTarget(N, N, N, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({ uniforms: { z: { value: 0 } }, vertexShader: FULL, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vU; uniform float z; ${HASH}
    void main(){ vec3 p = vec3(vU, z);
      float w = worley(p * 4.0, 4.0) * 0.58 + worley(p * 8.0, 8.0) * 0.28 + worley(p * 16.0, 16.0) * 0.14, v = vnoise(p * 4.0, 4.0) * 0.52 + vnoise(p * 8.0, 8.0) * 0.27 + vnoise(p * 16.0, 16.0) * 0.14 + vnoise(p * 32.0, 32.0) * 0.07;
      float d = worley(p * 9.0, 9.0) * 0.55 + worley(p * 18.0, 18.0) * 0.30 + worley(p * 36.0, 36.0) * 0.15; gl_FragColor = vec4(w, d, v, 1.0); }` });
  const q = quad(m), old = r.getRenderTarget(); for (let i = 0; i < N; i++) { m.uniforms.z.value = (i + 0.5) / N; r.setRenderTarget(t, i); r.render(q.scene, q.cam); } r.setRenderTarget(old); m.dispose(); return t;
}
export function quad(m: THREE.Material) { const scene = new THREE.Scene(), o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.frustumCulled = false; scene.add(o); return { scene, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), mesh: o }; }

const CLOUDS = /* glsl */ `
precision highp sampler3D; uniform sampler3D uVol;
const vec2 OFF = vec2(5200.0, 14800.0);
const float RE = 160000.0, H0 = 1050.0, H1 = 3300.0;
float shell(vec3 d, float h){ float b = RE * d.y; return -b + sqrt(b * b + 2.0 * RE * h + h * h); }
float cover(vec2 p){ p += (textureLod(uVol, vec3(p * 0.00016, 0.71), 0.0).bg - 0.5) * vec2(2100.0, 900.0); vec3 q = vec3(p * 0.000046, 0.37); float A = textureLod(uVol, q, 0.0).b, a = A * 0.62 + textureLod(uVol, q * 2.7 + 0.21, 0.0).b * 0.38, r = length(p - OFF); return smoothstep(0.445, 0.515, A) * smoothstep(0.47, 0.64, a + 0.055 * smoothstep(7000.0, 20000.0, r) - 0.03 * (1.0 - smoothstep(2500.0, 8000.0, r))); }
float dens(vec3 p, float h, float cv, bool fine){
  float base = textureLod(uVol, p * vec3(0.000205, 0.00026, 0.000205), 0.0).r * 0.70 + textureLod(uVol, p * vec3(0.00047, 0.00056, 0.00047) + 0.17, 0.0).r * 0.30, prof = smoothstep(0.0, 0.10, h) * (1.0 - smoothstep(0.03 + cv * cv * 0.57, 0.13 + cv * cv * 0.87, h));
  float d = clamp((base * 1.12 - (1.0 - cv * prof * 0.92)) / max(cv * 0.62, 0.05), 0.0, 1.0) * prof * smoothstep(0.18, 0.66, cv); if (d <= 0.0) return 0.0;
  if (fine) { float e = textureLod(uVol, p * 0.00092 + 0.3, 0.0).g * 0.60 + textureLod(uVol, p * 0.0026, 0.0).g * 0.40; d = clamp((d - (1.0 - e) * mix(0.86, 0.60, smoothstep(0.25, 0.85, cv)) * (1.0 - d * 0.62)) / 0.52, 0.0, 1.0); }
  return d;
}
float hg(float c, float g){ float k = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (12.566 * k * sqrt(k)); }
/** rgb: ánh sáng của mây, a: độ xuyên qua. */
vec4 clouds(vec3 d, float jit){
  if (d.y < 0.004) return vec4(0.0, 0.0, 0.0, 1.0); float t0 = shell(d, H0), t1 = shell(d, H1), far = 46000.0; if (t0 > far) return vec4(0.0, 0.0, 0.0, 1.0); t1 = min(t1, far);
  const int N = 150; float gr = pow(t1 / t0, 1.0 / float(N)), T = 1.0, mu = dot(d, SUN_DIR); vec3 L = vec3(0.0); float ph0 = min(mix(hg(mu, 0.66), hg(mu, -0.18), 0.45), 0.34), ph1 = mix(hg(mu, 0.42), hg(mu, -0.10), 0.45), ph2 = 0.0796, wd = 0.0, ws = 0.0;
  for (int i = 0; i < N; i++) {
    float ti = t0 * pow(gr, float(i)), dt = ti * (gr - 1.0), t = ti + jit * dt; vec3 p = d * t; float alt = length(vec3(p.x, p.y + RE, p.z)) - RE, h = (alt - H0) / (H1 - H0); vec2 pp = p.xz + OFF; float yon = smoothstep(8000.0, 16000.0, t);
    if (yon > 0.0) { vec3 b = vec3(pp.x, alt, pp.y); pp += ((textureLod(uVol, b * 0.00021 + 0.4, 0.0).rb - 0.5) * 3400.0 + (textureLod(uVol, b * 0.0007, 0.0).gr - 0.5) * 1300.0) * yon; } // mây xa: xô lệch theo độ cao, để rìa không dựng đứng như bức tường
    float cv = cover(pp); if (cv < 0.02) continue;
    vec3 q = vec3(pp.x, alt, pp.y); float s = dens(q, h, cv, true); if (s < 0.004) continue;
    float tau = 0.0, st = 90.0; vec3 o = q; for (int k = 0; k < 6; k++) { o += SUN_DIR * st; float hh = (o.y - H0) / (H1 - H0); if (hh > 1.0) break; tau += dens(o, hh, cover(o.xz), k < 2) * st; st *= 1.55; }
    float ext = s * 0.022 * mix(1.0, 0.30, yon), a = 1.0 - exp(-ext * dt); tau *= 0.0150;
    vec3 sun = vec3(1.0, 0.89, 0.75) * 10.5 * (exp(-tau) * ph0 + 0.52 * exp(-tau * 0.38) * ph1 + 0.30 * exp(-tau * 0.12) * ph2) * (1.0 - exp(-s * 7.0) * 0.55);
    vec3 sky = mix(vec3(0.50, 0.55, 0.64), vec3(0.62, 0.76, 0.98), smoothstep(0.0, 0.8, h)) * (0.62 + 0.38 * (1.0 - s));
    L += T * a * (sun + sky * 0.52); wd += T * a * t; ws += T * a; T *= 1.0 - a; if (T < 0.01) break;
  }
  // xa thì tan dần vào không khí
  float D = ws > 0.0 ? wd / ws : 0.0, f = exp(-D * 0.000052); vec3 air = skyBase(normalize(vec3(d.x, max(d.y, 0.02), d.z))); L = mix(air * ws, L, f); T = mix(1.0 - ws, T, 1.0); return vec4(L, T);
}
/** Mây ti mỏng trên cao. */
float cirrus(vec3 d){ if (d.y < 0.03) return 0.0; vec2 p = d.xz / (d.y + 0.10); p = mat2(0.83, 0.56, -0.56, 0.83) * p; p += (textureLod(uVol, vec3(p * 0.09, 0.8), 0.0).bb - 0.5) * 1.3;
  float a = textureLod(uVol, vec3(p.x * 0.035, p.y * 0.16, 0.15), 0.0).b * 0.6 + textureLod(uVol, vec3(p.x * 0.10, p.y * 0.52, 0.55), 0.0).b * 0.4, m = textureLod(uVol, vec3(p * 0.045, 0.33), 0.0).b; return smoothstep(0.50, 0.78, a) * smoothstep(0.42, 0.62, m) * smoothstep(0.03, 0.30, d.y); }
`;

export async function bakeSky(r: THREE.WebGLRenderer, tick: () => Promise<unknown>, size = 1024) {
  const vol = noiseVolume(r); await tick(); const cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  const AX: [number[], number[], number[]][] = [[[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[-1, 0, 0], [0, 0, 1], [0, -1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0], [0, -1, 0]], [[0, 0, -1], [-1, 0, 0], [0, -1, 0]]];
  const m = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uVol: { value: vol.texture }, F: { value: new THREE.Vector3() }, S: { value: new THREE.Vector3() }, T: { value: new THREE.Vector3() } }, vertexShader: FULL,
    fragmentShader: `varying vec2 vU; uniform vec3 F, S, T; ${SKY_GLSL} ${CLOUDS}
      void main(){ vec2 e = vU * 2.0 - 1.0; vec3 d = normalize(F + S * e.x + T * e.y), c = skyBase(d); float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float ci = cirrus(d) * 0.42, s = max(dot(d, SUN_DIR), 0.0); c = mix(c, vec3(0.92, 0.94, 1.0) + vec3(1.0, 0.8, 0.55) * pow(s, 10.0) * 0.8, ci); vec4 k = clouds(d, j); gl_FragColor = vec4(c * k.a + k.rgb, k.a * (1.0 - ci * 0.6)); }`,
  });
  const q = quad(m), old = r.getRenderTarget(), n = 4; cube.scissorTest = true;
  for (let f = 0; f < 6; f++) {
    m.uniforms.F.value.fromArray(AX[f][0]); m.uniforms.S.value.fromArray(AX[f][1]); m.uniforms.T.value.fromArray(AX[f][2]);
    for (let i = 0; i < n * n; i++) { cube.scissor.set((i % n) * size / n, Math.floor(i / n) * size / n, size / n, size / n); r.setRenderTarget(cube, f); r.render(q.scene, q.cam); r.getContext().flush(); }
  }
  cube.scissorTest = false; cube.scissor.set(0, 0, size, size); r.setRenderTarget(old); m.dispose(); vol.dispose(); SKY.value = cube.texture; return cube;
}

/** Vòm trời: đọc ảnh mây đã dựng, vẽ thêm mặt trời và quầng sáng. */
export function skyDome() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: { uSky: SKY, uSunk: U.uSunk, uGrit: U.uNoise },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform samplerCube uSky; uniform float uSunk; uniform sampler2D uGrit; ${SKY_GLSL} ${DEEP_GLSL}
      void main(){ vec3 d = normalize(vD); vec4 k = textureCube(uSky, vec3(d.x, max(d.y, 0.0), d.z)); float s = max(dot(d, SUN_DIR), 0.0);
        vec3 c = k.rgb + vec3(1.0, 0.88, 0.70) * (smoothstep(0.99962, 0.99982, s) * 18.0 * k.a * k.a + pow(s, 1400.0) * 2.2 * k.a + pow(s, 180.0) * 0.30 * mix(0.35, 1.0, k.a));
        if (uSunk > 0.01 && d.y < 0.0) c = mix(c, deepRock(uGrit, d, cameraPosition), uSunk * smoothstep(0.0, -0.05, d.y)); // máy nằm trong lòng đất nhìn xuống thì dưới ấy là đá chứ không phải trời
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 32), mat); m.frustumCulled = false; m.renderOrder = -10; return m;
}
