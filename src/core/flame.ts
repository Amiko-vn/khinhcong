import * as THREE from 'three';

/** Lưỡi lửa: những tấm luôn quay mặt về máy quay, hình lửa vẽ bằng nhiễu chạy ngược lên. Dùng cho Hoả Phượng và đám cháy nó để lại. */
const V = THREE.Vector3, N = 260;
interface Lick { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; size: number }
export class Flames {
  mesh: THREE.Mesh; private all: Lick[] = Array.from({ length: N }, () => ({ p: new V(), v: new V(), t: 1, life: 1, size: 1 })); private head = 0; private P = new Float32Array(N * 4); private D = new Float32Array(N * 2); private g = new THREE.InstancedBufferGeometry();
  constructor() {
    const q = new THREE.PlaneGeometry(1.1, 2).translate(0, 0.5, 0); this.g.index = q.index; this.g.setAttribute('position', q.getAttribute('position')); this.g.setAttribute('uv', q.getAttribute('uv'));
    this.g.setAttribute('aP', new THREE.InstancedBufferAttribute(this.P, 4).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('aD', new THREE.InstancedBufferAttribute(this.D, 2).setUsage(THREE.DynamicDrawUsage)); this.g.instanceCount = 0;
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aP; attribute vec2 aD; varying vec2 vU; varying vec2 vD; varying float vZ;
        void main(){ vU = uv; vD = aD; float k = aD.x, s = aP.w * (0.55 + 0.75 * k); vec4 m = viewMatrix * vec4(aP.xyz, 1.0); vec2 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xy + vec2(0.0, 0.25)); m.xy += (position.x * vec2(up.y, -up.x) + position.y * up) * s; vZ = -m.z; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec2 vU; varying vec2 vD; varying float vZ;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)) + vD.y * 17.0) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){ float k = vD.x; vec2 p = vec2(vU.x * 2.0 - 1.0, vU.y); float s0 = n(vec2(p.y * 2.3 - k * 3.0, 3.0)) - 0.5; p.x += s0 * 1.5 * p.y; float w = n(vec2(p.x * 2.8, p.y * 1.7 - k * 4.2)) * 0.46 + n(vec2(p.x * 6.5, p.y * 3.4 - k * 8.0)) * 0.34 + n(vec2(p.x * 14.0, p.y * 6.5 - k * 14.0)) * 0.20; float d = length(vec2(p.x / (0.80 * (1.10 - p.y * 0.92) * (0.75 + 0.5 * w)), (p.y - 0.36) / (p.y > 0.36 ? 0.62 : 0.36)));
          float body = 1.0 - smoothstep(0.0, 1.0, d), a = body * smoothstep(0.62 + 0.36 * k, 1.05 + 0.22 * k, w * 1.35 + body * 0.62) * smoothstep(0.0, 0.10, vU.y) * smoothstep(0.0, 0.12, k) * (1.0 - smoothstep(0.45, 1.0, k)) * smoothstep(0.8, 3.5, vZ); if (a < 0.004) discard;
          float hot = clamp(a * 1.35 + (w - 0.5) * 0.8 - k * 0.8 - p.y * 0.45, 0.0, 1.0); vec3 c = mix(vec3(0.95, 0.075, 0.006), vec3(1.6, 0.36, 0.025), smoothstep(0.0, 0.45, hot)); c = mix(c, vec3(1.9, 0.95, 0.22), smoothstep(0.55, 1.0, hot)); gl_FragColor = vec4(c * a * 0.52, a * 0.58); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; /* vẽ trước để thân phượng luôn nổi rõ trên nền lửa */ this.mesh.visible = false;
  }
  add(p: THREE.Vector3, v: THREE.Vector3, size: number, life: number) { const q = this.all[this.head = (this.head + 1) % N]; q.p.copy(p); q.v.copy(v); q.size = size * (0.7 + Math.random() * 0.6); q.life = life * (0.75 + Math.random() * 0.5); q.t = 0; }
  update(dt: number) {
    let n = 0; for (const [i, q] of this.all.entries()) { if (q.t >= 1) continue; q.t += dt / q.life; if (q.t >= 1) continue; q.v.multiplyScalar(1 - Math.min(0.9, 2.2 * dt)); q.v.y += 3.4 * dt; q.p.addScaledVector(q.v, dt); this.P.set([q.p.x, q.p.y, q.p.z, q.size], n * 4); this.D[n * 2] = q.t; this.D[n * 2 + 1] = i * 0.37; n++; }
    this.g.instanceCount = n; this.mesh.visible = n > 0; if (n) this.g.getAttribute('aP').needsUpdate = this.g.getAttribute('aD').needsUpdate = true;
  }
  clear() { for (const q of this.all) q.t = 1; }
}
