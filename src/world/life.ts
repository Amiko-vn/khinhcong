import * as THREE from 'three';
import { SKY_GLSL } from '../core/shading';
import { shared, SUN_GLSL } from './water';
import { rng } from '../core/noise';

/** Đàn hạc lượn quanh núi: [tâm x, z, bán kính, độ cao, số con]. */
const FLOCKS = [[-20, 40, 150, 104, 7], [190, 150, 120, 128, 6], [-250, -20, 140, 150, 7], [-30, 330, 90, 118, 5]];

/** Hạc: thân thon, cổ và chân duỗi thẳng, cánh vỗ lệch pha từ vai ra đầu cánh. */
export function buildCranes() {
  const P: number[] = [], C: number[] = [], W: number[] = [], I: number[] = [], white = [0.92, 0.93, 0.95], black = [0.035, 0.035, 0.045], red = [0.75, 0.05, 0.03];
  const ring = (z: number, y: number, r: number, c: number[]) => { const b = P.length / 3; for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.2832; P.push(Math.cos(a) * r, y + Math.sin(a) * r, z); C.push(...c); W.push(0); } return b; };
  const body = [[-0.62, 0.03, 0.015, black], [-0.42, 0.02, 0.075, white], [-0.1, 0, 0.125, white], [0.18, 0.01, 0.10, white], [0.36, 0.03, 0.045, white], [0.62, 0.06, 0.026, black], [0.86, 0.09, 0.024, black], [0.93, 0.10, 0.04, white], [0.98, 0.115, 0.034, red], [1.02, 0.095, 0.014, black], [1.2, 0.07, 0.003, black]] as [number, number, number, number[]][];
  const rows = body.map(b => ring(b[0], b[1], b[2], b[3])); for (let k = 1; k < rows.length; k++) for (let i = 0; i < 6; i++) { const a = rows[k - 1] + i, b = rows[k - 1] + ((i + 1) % 6), c = rows[k] + i, d = rows[k] + ((i + 1) % 6); I.push(a, b, c, b, d, c); }
  for (const s of [-1, 1]) { const b = P.length / 3; P.push(s * 0.035, -0.02, -0.4, s * 0.055, -0.02, -0.4, s * 0.04, -0.01, -1.08); for (let i = 0; i < 3; i++) { C.push(...black); W.push(0); } I.push(b, b + 1, b + 2); }
  for (const s of [-1, 1]) { // cánh: hàng trước trắng, mép sau gốc cánh đen
    const st = [[0.08, 0.20, -0.24], [0.42, 0.27, -0.20], [0.78, 0.22, -0.20], [1.10, 0.08, -0.24], [1.34, -0.10, -0.26]], b = P.length / 3;
    st.forEach(([x, f, k], i) => { const t = i / 4; for (const [z, c] of [[f, white], [f + (k - f) * 0.66, white], [k, i < 3 ? black : white]] as [number, number[]][]) { P.push(s * x, 0.05 + 0.05 * Math.sin(t * 3.1), z); C.push(...c); W.push(t * s + s * 0.001); } });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const a = b + i * 3 + j; I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  }
  const r = rng(77), g = new THREE.InstancedBufferGeometry(), A: number[] = [], B: number[] = [];
  for (const [x, z, R, h, n] of FLOCKS) { const ph = r() * 6.283, dir = r() < 0.5 ? 1 : -1; for (let i = 0; i < n; i++) { const k = Math.ceil(i / 2), s = i % 2 ? 1 : -1; A.push(x, z, R + s * k * 4.2, h + k * 0.8 + r()); B.push(ph - dir * ((k * 4.6) / R), dir, r() * 6.283, 1.45 + r() * 0.3); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(W, 1)); g.setIndex(I); g.setAttribute('aA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: shared(),
    vertexShader: `attribute vec3 aC; attribute float aW; attribute vec4 aA, aB; uniform float uTime; varying vec3 vC, vW;
      void main(){ float T = uTime, a = aB.x + aB.y * T * 8.5 / aA.z; vec3 f = vec3(-sin(a), 0.0, cos(a)) * aB.y, o = vec3(cos(a), 0.0, sin(a)), p = position;
        float glide = smoothstep(-0.25, 0.5, sin(T * 0.33 + aB.z)), w = abs(aW), s = sign(aW + 1e-6) , ph = T * 5.2 + aB.z; float an = (sin(ph - w * 1.1) * mix(0.10, 0.52, glide) + 0.10) * (0.45 + 0.75 * w);
        if (w > 0.0) { float x = abs(p.x); p.x = s * x * cos(an); p.y += x * sin(an); } p.y -= sin(ph) * 0.05 * glide;
        vec3 sd = cross(vec3(0.0, 1.0, 0.0), f), up = normalize(vec3(0.0, 1.0, 0.0) - o * 0.22), wp = vec3(aA.x, aA.w + sin(T * 0.21 + aB.z) * 2.5 + sin(a * 2.0) * 7.0, aA.y) + o * aA.z + (sd * p.x + up * p.y + f * p.z) * aB.w;
        vC = aC; vW = wp; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }`,
    fragmentShader: `varying vec3 vC, vW; ${SKY_GLSL} void main(){ vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); float l = dot(n, SUN_DIR), b = gl_FrontFacing ? l : -l; b = max(l, 0.0) + max(-l, 0.0) * 0.45; vec3 c = vC * (vec3(0.42, 0.50, 0.62) + vec3(1.0, 0.86, 0.68) * b * 0.95); gl_FragColor = vec4(applyAir(c, vW - cameraPosition, cameraPosition.y), 1.0); }`,
  })); m.frustumCulled = false; return m;
}

/** Bướm chập chờn trên những khóm hoa. */
export function buildButterflies(at: { x: number; y: number; z: number; s: number }[]) {
  const r = rng(4242), n = Math.min(1500, at.length), P: number[] = [], Q: number[] = [], C: number[] = [], COL = [[0.98, 0.80, 0.16], [0.95, 0.95, 0.90], [0.16, 0.42, 0.95], [1.0, 0.45, 0.10], [0.96, 0.55, 0.72]];
  for (let i = 0; i < n; i++) { const p = at[Math.floor(r() * at.length)], c = COL[Math.floor(r() * COL.length)]; P.push(p.x, p.y + p.s * 0.8 + r() * 0.5, p.z, r() * 6.283); Q.push(r(), r(), r(), 0.055 + r() * 0.035); C.push(c[0], c[1], c[2]); }
  const g = new THREE.InstancedBufferGeometry(), V: number[] = [], I: number[] = []; for (const s of [-1, 1]) { const b = V.length / 3; V.push(0, -1, s, 1, -1, s, 1, 1, s, 0, 1, s); I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(Q), 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(C), 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: shared(),
    vertexShader: `attribute vec4 aP, aQ; attribute vec3 aC; uniform float uTime; varying vec2 vU; varying vec3 vC, vW; ${SUN_GLSL}
      vec3 path(float t){ return vec3(sin(t * 0.43 + aP.w) * 1.5 + sin(t * 1.13 + aQ.x * 6.0) * 0.45, sin(t * 0.71 + aQ.y * 6.0) * 0.28 + abs(sin(t * 2.1 + aQ.z * 6.0)) * 0.16, cos(t * 0.37 + aQ.z * 6.0) * 1.5 + cos(t * 1.31 + aP.w) * 0.45); }
      void main(){ float d = distance(aP.xyz, cameraPosition), T = uTime * (0.8 + 0.5 * aQ.x); vec3 c = aP.xyz + path(T), v = path(T + 0.12) - path(T); float h = atan(v.x, v.z), s = aQ.w * (1.0 - smoothstep(34.0, 46.0, d)) * max(1.0, d * 0.055);
        float fl = 0.55 + 0.75 * sin(uTime * (15.0 + 6.0 * aQ.y) + aQ.z * 40.0), x = position.x * s * 1.5; vec3 l = vec3(position.z * x * cos(fl), x * sin(fl), position.y * s), w = c + vec3(l.x * cos(h) + l.z * sin(h), l.y, -l.x * sin(h) + l.z * cos(h));
        vU = position.xy; vW = w; vC = aC * (vec3(0.40, 0.46, 0.54) + vec3(1.05, 0.90, 0.70) * sunAt(c)); gl_Position = d > 46.0 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `varying vec2 vU; varying vec3 vC, vW; ${SKY_GLSL}
      void main(){ vec2 p = vU; float a = length((p - vec2(0.50, 0.42)) * vec2(1.0, 0.92) * mat2(0.86, -0.5, 0.5, 0.86) * vec2(1.75, 2.35)), b = length((p - vec2(0.36, -0.42)) * vec2(2.5, 2.1)), e = min(a, b); if (e > 1.0) discard;
        vec3 c = vC * mix(1.0, 0.72, smoothstep(0.0, 0.8, e)); c = mix(c, c * 0.08, max(smoothstep(0.74, 0.90, e), 1.0 - smoothstep(0.03, 0.07, p.x))); gl_FragColor = vec4(applyAir(c, vW - cameraPosition, cameraPosition.y), 1.0); }`,
  })); m.frustumCulled = false; return m;
}
