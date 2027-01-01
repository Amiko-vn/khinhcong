import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { U } from './plant';
import { SKY_GLSL, uTime } from '../core/shading';
import { GROUND_GLSL } from './ground';
import { pfoamTex } from './foam';
import { shared, SUN_GLSL } from './water';
import { rng } from '../core/noise';

const V = THREE.Vector3;

/** Tấm khói mềm luôn quay về camera, tự mờ khi camera tới gần. */
export function billboards(list: { p: THREE.Vector3; s: number; a: number }[], drift: number, tint = '1.0, 1.0, 1.0') {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(l => [l.p.x, l.p.y, l.p.z, l.s])), 4));
  geo.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(list.map(l => l.a)), 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime, uTex: { value: pfoamTex() } },
    vertexShader: `attribute vec4 aP; attribute float aA; uniform float uTime; varying vec2 vU; varying float vA; varying vec3 vW; varying float vR;
      void main(){ vec3 c = (modelMatrix * vec4(aP.xyz, 1.0)).xyz; float id = aP.x * 1.37 + aP.z;
        c.x += sin(uTime * 0.05 * ${drift.toFixed(2)} + id) * aP.w * 0.6; c.y += sin(uTime * 0.16 * ${drift.toFixed(2)} + id * 2.0) * aP.w * 0.10;
        vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 w = c + (r * position.x * 1.5 + u * position.y) * aP.w; vW = w; vU = position.xy * 0.5 + 0.5; vR = id;
        vA = aA * smoothstep(0.0, 1.0, (position.y + 1.0) * 6.0) * smoothstep(aP.w * 0.8, aP.w * 3.2, distance(cameraPosition, c));
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `uniform sampler2D uTex; uniform float uTime; varying vec2 vU; varying float vA; varying vec3 vW; varying float vR; ${SKY_GLSL}
      void main(){ float a = texture2D(uTex, vU).r; float n = texture2D(uTex, vU * 0.5 + vec2(uTime * 0.006 + vR, vR * 0.7)).g;
        vec3 ray = vW - cameraPosition; float s = max(dot(normalize(ray), SUN_DIR), 0.0);
        vec3 c = mix(vec3(0.70,0.79,0.88), vec3(1.05,0.98,0.88), 0.25 + pow(s, 4.0) * 0.6) * vec3(${tint});
        gl_FragColor = vec4(applyAir(c, ray, cameraPosition.y), a * smoothstep(0.2, 0.8, n) * vA * smoothstep(0.0, 14.0, vW.y)); }`,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 4;
  return m;
}

export function buildMist() {
  const r = rng(12), l: { p: THREE.Vector3; s: number; a: number }[] = [];
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 250 + r() * 130; l.push({ p: new V(Math.cos(a) * d, 5 + r() * 26, Math.sin(a) * d), s: 26 + r() * 34, a: 0.16 + r() * 0.16 }); }
  for (let i = 0; i < 16; i++) { const a = r() * 6.28; l.push({ p: new V(-40 + Math.cos(a) * (55 + r() * 45), 95 + r() * 60, -170 + Math.sin(a) * (50 + r() * 40)), s: 20 + r() * 24, a: 0.14 + r() * 0.14 }); }
  return billboards(l, 1);
}

/** Cột gió bốc: bay vào sẽ được nâng lên và hồi khí. */
export const UPDRAFTS = [
  { x: 60, z: 222, r: 11, y0: 0, y1: 105 }, { x: 236, z: 108, r: 12, y0: 0, y1: 120 },
  { x: 284, z: 200, r: 11, y0: 0, y1: 125 }, { x: -262, z: 66, r: 13, y0: 0, y1: 125 },
  { x: -92, z: -62, r: 9, y0: 60, y1: 205 }, { x: -30, z: 268, r: 10, y0: 0, y1: 90 },
  { x: 360, z: 40, r: 13, y0: 0, y1: 130 }, { x: 42, z: -84, r: 9, y0: 55, y1: 190 },
];
/** Mỗi cột gió: vài dải lụa sáng uốn quanh trục và cánh hoa bị cuốn xoáy lên trời. */
export function buildUpdrafts() {
  const g = new THREE.Group(), r = rng(31), P: number[] = [], Q: number[] = [];
  for (const u of UPDRAFTS) for (let k = 0; k < 170; k++) { P.push(u.x, u.y0, u.z, u.r * (0.25 + 0.75 * Math.sqrt(r()))); Q.push(r(), r(), r(), u.y1 - u.y0); }
  // màn khí xoáy bốc lên: rất mờ, càng xa càng loãng để không giống dòng nước
  const veil = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime, uNoise: U.uNoise },
    vertexShader: 'varying vec2 vU; varying vec3 vW, vN; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 vU; varying vec3 vW, vN; uniform float uTime; uniform sampler2D uNoise; ${SKY_GLSL}
      void main(){ vec3 ray = vW - cameraPosition; float d = length(ray), T = uTime, f = abs(dot(normalize(vN), ray / d)); vec2 q = vec2(vU.x + vU.y * 1.5, vU.y * 1.2 - T * 0.075);
        float n = texture2D(uNoise, q).b * 0.62 + texture2D(uNoise, q * vec2(2.0, 1.9) + vec2(0.3, -T * 0.06)).b * 0.38, a = smoothstep(0.42, 0.74, n) * smoothstep(0.05, 0.80, f);
        a *= smoothstep(0.0, 0.12, vU.y) * smoothstep(1.0, 0.45, vU.y) * smoothstep(6.0, 40.0, d) * mix(1.0, 0.45, smoothstep(70.0, 260.0, d)); gl_FragColor = vec4(applyAir(mix(vec3(0.62,0.90,0.86), vec3(0.98,1.0,0.94), n), ray, cameraPosition.y), a * 0.24); }`,
  });
  const tubes = mergeGeometries(UPDRAFTS.flatMap(u => [0.95, 0.6].map(k => new THREE.CylinderGeometry(u.r * k * 1.35, u.r * k * 0.7, u.y1 - u.y0, 40, 1, true).rotateY(k * 9).translate(u.x, (u.y0 + u.y1) / 2, u.z))))!, all = new THREE.Mesh(tubes, veil); all.renderOrder = 5; g.add(all); // gom một lượt vẽ
  const pg = new THREE.InstancedBufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); pg.setIndex([0, 1, 2, 0, 2, 3]);
  pg.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); pg.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(Q), 4));
  const petals = new THREE.Mesh(pg, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime },
    vertexShader: `attribute vec4 aP, aQ; uniform float uTime; varying vec2 vU; varying vec3 vW, vC; varying float vA; ${PETAL_SPIN}
      void main(){ float t = fract(aQ.x + uTime * (0.045 + 0.035 * aQ.y)), a = aQ.z * 6.283 + uTime * (0.7 + aQ.y * 0.6) + t * 5.0, r = aP.w * (0.55 + 0.6 * t); vec3 c = vec3(aP.x + cos(a) * r, aP.y + t * aQ.w, aP.z + sin(a) * r);
        float d = distance(c, cameraPosition), s = 0.10 + 0.07 * aQ.y, k = max(1.0, d * 0.0016 / s); s *= k; vec3 w = c + spin(vec3(position.xy * vec2(0.72, 1.0) * s, 0.0), uTime * (1.3 + aQ.y * 2.0) + aQ.z * 40.0, aQ.xyz); vW = w; vU = position.xy;
        vC = mix(vec3(1.0, 0.56, 0.66), vec3(1.0, 0.86, 0.88), aQ.y); vA = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.8, t) / k * smoothstep(1.0, 4.0, d); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `varying vec2 vU; varying vec3 vW, vC; varying float vA; ${SKY_GLSL} void main(){ float a = petal(vU) * vA; if (a < 0.02) discard; gl_FragColor = vec4(applyAir(vC * 0.82, vW - cameraPosition, cameraPosition.y), a); }`.replace('void main', PETAL_SHAPE + 'void main'),
  })); petals.frustumCulled = false; petals.renderOrder = 5; g.add(petals); return g;
}

const PETAL_SPIN = 'vec3 spin(vec3 p, float a, vec3 h){ vec3 k = normalize(h - 0.5 + vec3(0.01, 0.3, 0.02)); return p * cos(a) + cross(k, p) * sin(a) + k * dot(k, p) * (1.0 - cos(a)); }';
const PETAL_SHAPE = 'float petal(vec2 u){ float y = u.y * 0.5 + 0.5, w = sqrt(max(y * (1.0 - y * y * 0.86), 0.0)) * 1.25; float n = smoothstep(0.10, 0.0, abs(u.x)) * smoothstep(0.80, 1.0, y) * 0.5; return smoothstep(0.10, -0.10, abs(u.x) - w + n) * smoothstep(1.0, 0.9, abs(u.y)); } ';

/** Cánh hoa, lá rụng bay quanh người chơi: màu và độ dày lấy từ bản đồ rụng dưới tán, nên chỉ rơi ở chỗ có cây hoa. */
export function buildPetals(N = 2600) {
  const r = rng(8), a = new Float32Array(N * 4); for (let i = 0; i < a.length; i++) a[i] = r();
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: shared(),
    vertexShader: `attribute vec4 aR; uniform float uTime; varying vec2 vU; varying vec3 vW, vC; varying float vA; ${SKY_GLSL} ${GROUND_GLSL} ${SUN_GLSL} ${PETAL_SPIN}
      void main(){ const float B = 64.0; float T = uTime, sp = 0.45 + aR.w * 0.5, h = 7.5; vec2 q = aR.xz * B + vec2(0.83, 0.56) * T * (0.55 + 0.35 * aR.w) + vec2(sin(T * 0.9 + aR.y * 40.0), cos(T * 0.7 + aR.w * 30.0)) * 0.55, c = cameraPosition.xz; q = mod(q - c + B * 0.5, B) - B * 0.5 + c;
        float k = fract(aR.y - T * sp / h), y = k * h; vec4 ff = texture2D(uGF, gUv(q)); float gy = gHeight(q); vec3 p = vec3(q.x, gy + y, q.y); float d = distance(p, cameraPosition), on = step(aR.w * 0.75 + 0.05, ff.a) * step(1.0, gy) * smoothstep(B * 0.5, B * 0.38, length(q - c)) * smoothstep(1.0, 0.8, k) * smoothstep(0.0, 0.012, k);
        float s = 0.034 + 0.026 * aR.w, z = max(1.0, d * 0.00125 / s); s *= z * step(0.001, on); vec3 w = p + spin(vec3(position.xy * vec2(0.74, 1.0) * s, 0.0), T * (1.6 + aR.w * 2.4) + aR.x * 50.0, aR.zyx); vW = w; vU = position.xy;
        vec3 col = ff.rgb * ff.rgb; vC = col * (vec3(0.34,0.38,0.45) + vec3(0.98,0.84,0.66) * sunAt(p + vec3(0.0, 1.0, 0.0))) * (0.75 + 0.35 * aR.z); vA = on * smoothstep(0.4, 1.4, d) / z; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `varying vec2 vU; varying vec3 vW, vC; varying float vA; ${SKY_GLSL} ${PETAL_SHAPE} void main(){ float a = petal(vU) * vA; if (a < 0.02) discard; gl_FragColor = vec4(applyAir(vC, vW - cameraPosition, cameraPosition.y), a); }`,
  })); m.frustumCulled = false; m.renderOrder = 5; return m;
}
