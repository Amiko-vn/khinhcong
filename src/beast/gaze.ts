import * as THREE from 'three';
import type { Hue } from '../core/burst';
import { clamp, damp, mix } from '../core/noise';

const V = THREE.Vector3;
/** Cùng lúc thấy được mắt của mấy con, và mỗi vệt dài mấy đốt. */
const SLOTS = 10, N = 16, STEP = 0.022, EYES = SLOTS * 2, PER = N * 2 + 4;
interface Slot { key: object | null; idle: number; a: number; want: number; w: number; c: THREE.Color; p: THREE.Vector3[][]; due: number; at: [THREE.Vector3, THREE.Vector3] }

/** Nhãn quang: thú nổi giận hay vận chiêu thì linh hoả tràn khỏi khoé mắt, kéo thành hai vệt sáng theo đầu và bốc lên như lửa lúc nó đứng yên. Cả thế giới dùng chung một lưới, vẽ một lần. */
export class Gaze {
  mesh: THREE.Mesh; private list: Slot[] = []; private P: THREE.BufferAttribute; private C: THREE.BufferAttribute; private d = new V(); private e = new V(); private s = new V(); private u = new V();
  constructor() {
    const n = EYES * PER, uv = new Float32Array(n * 3), I: number[] = [], g = new THREE.BufferGeometry();
    for (let i = 0; i < EYES; i++) { const o = i * PER; for (let k = 0; k < N; k++) { uv.set([k / (N - 1), -1, 0, k / (N - 1), 1, 0], (o + k * 2) * 3); if (k < N - 1) { const a = o + k * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const f = o + N * 2; uv.set([-1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1], f * 3); I.push(f, f + 1, f + 2, f, f + 2, f + 3); }
    g.setAttribute('position', this.P = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute); g.setAttribute('aC', this.C = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute); g.setAttribute('aU', new THREE.BufferAttribute(uv, 3)); g.setIndex(I);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec3 aC, aU; varying vec3 vC, vU; void main(){ vC = aC; vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vC, vU; void main(){ vec3 c;
        if (vU.z > 0.5) { vec2 p = vU.xy; float r = length(p), k = exp(-r * r * 9.0) * 0.75 + exp(-abs(p.y) * 26.0) * pow(max(0.0, 1.0 - abs(p.x)), 2.5) * 0.55 + exp(-abs(p.x) * 30.0) * pow(max(0.0, 1.0 - abs(p.y) * 1.7), 2.5) * 0.35; k *= smoothstep(1.0, 0.75, r); c = vC * k + vec3(dot(vC, vec3(0.3))) * exp(-r * r * 60.0); }
        else { float y = abs(vU.y), k = pow(1.0 - vU.x, 1.6) * (exp(-y * y * 5.0) * 0.55 + exp(-y * y * 42.0) * 0.9) * smoothstep(1.0, 0.8, y); c = vC * k; }
        gl_FragColor = vec4(c, 1.0); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false;
    for (let i = 0; i < SLOTS; i++) this.list.push({ key: null, idle: 9, a: 0, want: 0, w: 0.05, c: new THREE.Color(), p: [0, 1].map(() => Array.from({ length: N }, () => new V())), due: 0, at: [new V(), new V()] });
  }
  /** Báo mỗi khung: con `key`, hai mắt ở `l`, `r`, cháy cỡ nào (0 tới 1), nửa bề ngang mắt mấy mét, màu. */
  feed(key: object, l: THREE.Vector3, r: THREE.Vector3, k: number, w: number, hue: Hue) {
    let q = this.list.find(o => o.key === key); if (!q) { if (k < 0.03) return; q = this.list.find(o => !o.key) ?? this.list.reduce((a, b) => (a.a < b.a ? a : b)); q.key = key; q.a = 0; for (const t of q.p[0]) t.copy(l); for (const t of q.p[1]) t.copy(r); }
    if (q.at[0].distanceToSquared(l) > 25) { for (const t of q.p[0]) t.copy(l); for (const t of q.p[1]) t.copy(r); } q.at[0].copy(l); q.at[1].copy(r); q.idle = 0; q.want = k; q.w = w; const m = Math.max(...hue); q.c.setRGB(hue[0] / m, hue[1] / m, hue[2] / m);
  }
  update(dt: number, cam: THREE.Vector3) {
    let any = false; const P = this.P.array as Float32Array, C = this.C.array as Float32Array, { d, e, s, u } = this;
    this.list.forEach((q, i) => {
      if (q.key) { q.idle += dt; q.a = mix(q.a, q.idle > 0.1 ? 0 : q.want, damp(q.want > q.a ? 9 : 4, dt)); if (q.a < 0.01 && (q.idle > 0.1 || q.want < 0.01)) { q.key = null; q.a = 0; } } const on = !!q.key && q.a > 0.01; any ||= on; if (!on && !C[i * 2 * PER * 3 + 2] && !C[i * 2 * PER * 3]) return;
      q.due += dt; const push = q.due > STEP; if (push) q.due %= STEP; const lift = dt * (0.5 + q.w * 9);
      for (let j = 0; j < 2; j++) {
        const L = q.p[j], o = (i * 2 + j) * PER * 3, far = on ? clamp(1.25 - q.at[j].distanceTo(cam) / 140, 0, 1) : 0, k = q.a * far * 1.7; if (push) { const t = L.pop()!; t.copy(q.at[j]); L.unshift(t); } L[0].copy(q.at[j]); for (let n = 1; n < N; n++) { L[n].y += lift * (n / N); L[n].x += Math.sin(n * 1.7 + i + q.at[j].y * 3) * lift * 0.12; }
        for (let n = 0; n < N; n++) { const a = L[n], b = L[Math.min(N - 1, n + 1)], c = L[Math.max(0, n - 1)], x = n / (N - 1), h = q.w * (0.95 - 0.55 * x) * (0.6 + 0.4 * q.a); d.subVectors(c, b); e.subVectors(cam, a); s.crossVectors(d, e); if (s.lengthSq() < 1e-9) s.set(0, 0, 0); else s.normalize().multiplyScalar(h); const v = o + n * 6; P[v] = a.x - s.x; P[v + 1] = a.y - s.y; P[v + 2] = a.z - s.z; P[v + 3] = a.x + s.x; P[v + 4] = a.y + s.y; P[v + 5] = a.z + s.z; for (let m = 0; m < 2; m++) { C[v + m * 3] = q.c.r * k; C[v + m * 3 + 1] = q.c.g * k; C[v + m * 3 + 2] = q.c.b * k; } }
        e.subVectors(cam, q.at[j]); const l = e.length() || 1; e.divideScalar(l); s.set(e.z, 0, -e.x).normalize(); u.crossVectors(e, s); const z = q.w * (3.4 + Math.min(4, l * 0.10)) * (0.7 + 0.3 * q.a), c0 = d.copy(q.at[j]).addScaledVector(e, q.w * 1.3), f = o + N * 6, X = [-1, 1, 1, -1], Y = [-1, -1, 1, 1]; // ở xa thì loé to hơn một chút để vẫn thấy ánh mắt
        for (let n = 0; n < 4; n++) { const v = f + n * 3; P[v] = c0.x + (s.x * X[n] + u.x * Y[n]) * z; P[v + 1] = c0.y + (s.y * X[n] + u.y * Y[n]) * z; P[v + 2] = c0.z + (s.z * X[n] + u.z * Y[n]) * z; C[v] = q.c.r * k * 0.8; C[v + 1] = q.c.g * k * 0.8; C[v + 2] = q.c.b * k * 0.8; }
      }
    });
    if (any || this.mesh.visible) this.P.needsUpdate = this.C.needsUpdate = true; this.mesh.visible = any;
  }
}
