import * as THREE from 'three';
import { image, shape } from '../beast/art';

/** Bàn tay bằng khí: khối và vân da lấy từ tay người thật (`public/kiem/tayg.*`, bản nhẹ của bàn tay Kình Thiên Chưởng), nhuốm màu khí của cảnh giới. Đứng: ngón lên +y, lòng bàn tay quay về -x, dài 1. */
export interface HandArt { geo: THREE.BufferGeometry; map: THREE.Texture; nor: THREE.Texture; print: THREE.Texture }
let wait: Promise<HandArt> | null = null;
export const loadHand = () => wait ??= Promise.all([shape('kiem/tayg.bin'), image('kiem/tayg.avif', false), image('kiem/tayg-n.avif', false), image('kiem/dauchuong.avif', false)]).then(([geo, map, nor, print]) => ({ geo, map, nor, print }));

export const NOISE = /* glsl */ `float hh(vec3 p){ return fract(sin(dot(p, vec3(41.3, 289.1, 73.7))) * 43758.5453); }
  float nn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y), mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

export interface HandU { uT: { value: number }; uA: { value: number }; /** Tan từ cổ tay ra ngón: 0 còn nguyên, 1 là hết. */ uGone: { value: number }; /** Co ngón, radian; âm là ngửa ra sau. */ uCurl: { value: number } }
export const handU = (): HandU => ({ uT: { value: 0 }, uA: { value: 1 }, uGone: { value: 0 }, uCurl: { value: 0 } });
/** `tone`: các uniform `uHue`, `uTint` dùng chung với phần khí còn lại. */
export function handMat(art: HandArt, u: HandU, tone: { uHue: { value: THREE.Color }; uTint: { value: number } }) {
  return new THREE.ShaderMaterial({
    transparent: true, uniforms: { ...u, ...tone, uMap: { value: art.map }, uNor: { value: art.nor } },
    vertexShader: `uniform float uCurl; varying vec3 vN, vP, vL; varying vec2 vU;
      void main(){ vec3 p = position, n = normal; float up = p.y - 0.06, w = smoothstep(-0.06, 0.10, up); if (up > -0.06) { float a = uCurl * w * (0.55 + max(0.0, up) * 1.7), c = cos(a), s = sin(a); p.xy = vec2(p.x * c - up * s, 0.06 + p.x * s + up * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); }
        vL = position; vU = uv; vN = normalize(normalMatrix * n); vec4 m = modelViewMatrix * vec4(p, 1.0); vP = m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float uT, uA, uGone, uTint; uniform vec3 uHue; uniform sampler2D uMap, uNor; varying vec3 vN, vP, vL; varying vec2 vU; ${NOISE}
      void main(){
        // cổ tay luôn tan vào gió; lúc hết đòn thì cả bàn tay vỡ ra từng mảng từ dưới lên
        float f0 = nn(vL * vec3(15.0, 9.0, 15.0) + vec3(0.0, uT * 2.2, 0.0)) * 0.6 + nn(vL * 37.0 + vec3(0.0, uT * 3.0, 0.0)) * 0.4, gone = f0 + 0.12 - smoothstep(-0.16, -0.47, vL.y) * 1.15 - uGone * (1.35 - vL.y * 0.5); if (gone < 0.0) discard;
        float z = -vP.z; if (smoothstep(0.7, 3.0, z) < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
        vec3 q0 = dFdx(vP), q1 = dFdy(vP); vec2 s0 = dFdx(vU), s1 = dFdy(vU); float dt = s0.x * s1.y - s0.y * s1.x; vec3 N = normalize(vN);
        if (abs(dt) > 1e-12) { vec3 T = (q0 * s1.y - q1 * s0.y) / dt, B = (q1 * s0.x - q0 * s1.x) / dt; float k = inversesqrt(max(dot(T, T), dot(B, B))); vec3 t = texture2D(uNor, vU).xyz * 2.0 - 1.0; N = normalize(T * k * t.x * 1.5 + B * k * t.y * 1.5 + N * t.z); }
        vec3 skin = texture2D(uMap, vU).rgb, E = normalize(-vP); float lum = dot(skin, vec3(0.3, 0.59, 0.11)), dt2 = smoothstep(0.22, 0.86, lum), crease = smoothstep(0.62, 0.38, lum);
        vec3 S = normalize((viewMatrix * vec4(0.52, 0.62, 0.46, 0.0)).xyz + vec3(-0.35, 0.75, 0.75)); /* nắng, cộng một nguồn sáng từ phía người nhìn để mu bàn tay không chìm trong bóng */ float hl = 0.5 + 0.5 * dot(N, S), fr = pow(1.0 - clamp(dot(N, E), 0.0, 1.0), 2.6), sp = pow(clamp(dot(reflect(-S, N), E), 0.0, 1.0), 26.0);
        vec3 hue = mix(vec3(0.62, 1.05, 1.22), uHue, uTint), pure = hue / max(hue.r, max(hue.g, hue.b)), rich = pow(pure, vec3(1.55)), deep = rich * pure * 0.13 + vec3(0.004, 0.004, 0.010), mid = rich * 0.62, lit = pure * 0.98 + 0.16; hue = rich;
        float l = hl * hl * (0.30 + 0.80 * dt2), run = nn(vL * vec3(9.0, 6.0, 9.0) - vec3(0.0, uT * 2.6, 0.0));
        vec3 c = mix(deep, mid, smoothstep(0.05, 0.48, l)); c = mix(c, lit, smoothstep(0.42, 0.95, l)); c += (hue * 0.5 + 0.30) * sp * 0.55 + (hue + 0.10) * fr * 0.95 + hue * crease * run * 0.45 + hue * smoothstep(0.62, 0.85, run) * 0.12;
        c += (hue * 1.3 + 0.25) * (1.0 - smoothstep(0.0, 0.07, gone)); gl_FragColor = vec4(c, uA * mix(0.93, 1.0, fr));
      }`,
  });
}

/** Đuôi khí kéo sau bàn tay: ống thuôn, sợi gió chạy ngược về sau. Cùng hệ toạ độ với bàn tay, kéo về phía +x. */
export function tailGeo() {
  const N = 40, M = 10, P: number[] = [], U: number[] = [], I: number[] = []; for (let j = 0; j <= M; j++) { const v = j / M, r = 1 - 0.72 * v * v; for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2; P.push(-0.02 + v * 2.1, Math.sin(a) * 0.46 * r + 0.02, Math.cos(a) * 0.36 * r); U.push(i / N, v); } }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; I.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
export function tailMat(u: HandU, tone: { uHue: { value: THREE.Color }; uTint: { value: number } }) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...u, ...tone },
    vertexShader: 'varying vec2 vU; varying vec3 vP, vL; void main(){ vU = uv; vL = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vP = m.xyz; gl_Position = projectionMatrix * m; }',
    fragmentShader: `uniform float uT, uA, uGone, uTint; uniform vec3 uHue; varying vec2 vU; varying vec3 vP, vL; ${NOISE}
      void main(){ vec3 d = vec3(normalize(vL.yz + 1e-4), 0.0); float x = vL.x - uT * 5.5, a = nn(vec3(d.xy * 5.0, x * 0.9)), b = nn(vec3(d.xy * 13.0, x * 1.6 + 7.0)), fil = pow(1.0 - abs(a * 2.0 - 1.0), 7.0) * 0.9 + pow(1.0 - abs(b * 2.0 - 1.0), 9.0) * 0.6;
        float k = (fil + 0.06) * smoothstep(0.0, 0.10, vU.y) * pow(max(0.0, 1.0 - vU.y), 1.5) * uA * (1.0 - uGone) * smoothstep(1.0, 3.5, -vP.z); vec3 hue = mix(vec3(0.62, 1.05, 1.22), uHue, uTint); hue /= max(hue.r, max(hue.g, hue.b)); gl_FragColor = vec4(hue * hue * 0.62 * k, 1.0); }`,
  });
}
