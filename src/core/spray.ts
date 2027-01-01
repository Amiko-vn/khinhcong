import * as THREE from 'three';
import { U } from '../world/plant';
import { clamp } from './noise';

/** Nước bắn trên mặt biển. Mỗi tia là ảnh `nuoc.avif` dựng đứng trên mặt nước, luôn quay mặt về máy: bật lên, xoè ra rồi rã thành giọt. Vòng sóng loang thì mặt biển tự vẽ theo `uRip`. */
const N = 72, LEFT = [0.664, 0.586];
export class Spray {
  /** Chỗ đứng và chiều cao; bề ngang (âm là lật gương), tuổi (1 là hết), ô ảnh. */ private at = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); private how = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  private go = Array.from({ length: N }, () => ({ x: 0, z: 0, life: 1 })); private i = 0; private k = 0; private force = U.uRip.value.map(() => 0); private right = new THREE.Vector3(1, 0, 0); private hush = 0;

  constructor(scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.getAttribute('position')); g.setAttribute('uv', q.getAttribute('uv')); g.setAttribute('aAt', this.at); g.setAttribute('aHow', this.how); g.instanceCount = N;
    for (let i = 0; i < N; i++) this.how.setZ(i, 1); this.at.setUsage(THREE.DynamicDrawUsage); this.how.setUsage(THREE.DynamicDrawUsage);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTex: U.uSpray },
      vertexShader: `attribute vec4 aAt, aHow; varying vec2 vU; varying float vT, vNear;
        void main(){
          float t = aHow.z, up = 1.0 - pow(1.0 - min(t * 2.6, 1.0), 3.0); vec2 R = normalize(vec2(viewMatrix[0].x, viewMatrix[2].x));
          vec2 q = (uv - vec2(mix(${LEFT[0]}, ${LEFT[1]}, aHow.w), 0.115)) * vec2(1.3333 * aHow.x * (0.45 + 0.55 * up + 0.2 * t), (0.2 + 0.8 * up) * (1.0 - 0.45 * t * t)) * aAt.w;
          vec4 m = viewMatrix * vec4(aAt.x + R.x * q.x, aAt.y + q.y, aAt.z + R.y * q.x, 1.0); vU = vec2((uv.x + aHow.w) * 0.5, 1.0 - uv.y); vT = t; vNear = smoothstep(0.9, 2.6, -m.z); gl_Position = t < 1.0 ? projectionMatrix * m : vec4(0.0, 0.0, 2.0, 1.0);
        }`,
      // càng về cuối càng chỉ còn những tia đậm, hạt mịn tan trước
      fragmentShader: `uniform sampler2D uTex; varying vec2 vU; varying float vT, vNear;
        void main(){ float x = texture2D(uTex, vU).r, th = 0.03 + 0.62 * vT * vT, a = smoothstep(th, th + 0.55, x) * (1.0 - smoothstep(0.62, 1.0, vT)) * vNear * 0.80; if (a < 0.004) discard; gl_FragColor = vec4(mix(vec3(0.36, 0.56, 0.66), vec3(0.93, 0.97, 0.98), smoothstep(0.15, 0.95, x)), a); }`,
    }));
    m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
  }

  /** Một tia nước hắt về hướng (x, z), cao `h` mét. */
  private jet(p: THREE.Vector3, x: number, z: number, h: number, life: number, vx: number, vz: number, y = 0) {
    const i = this.i = (this.i + 1) % N, s = (x * this.right.x + z * this.right.z) / Math.max(0.01, Math.hypot(x, z) * Math.hypot(this.right.x, this.right.z)); // tia trong ảnh hắt sang trái màn hình
    this.at.setXYZW(i, p.x, y, p.z, h * (0.85 + Math.random() * 0.3)); this.how.setXYZW(i, (s > 0 ? -1 : 1) * (0.6 + 0.4 * Math.abs(s)), 0, 0, Math.random() < 0.5 ? 0 : 1); Object.assign(this.go[i], { x: vx, z: vz, life });
  }
  /** Vật khổng lồ ra vào mặt nước: `n` tia cao chừng `h` mét mọc quanh vòng bán kính `r`; cột càng cao thì rơi càng lâu. */
  burst(p: THREE.Vector3, r: number, h: number, n: number) { const a0 = Math.random() * 6.283, life = clamp(Math.sqrt(h) * 0.62, 0.6, 2.4); for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283, x = Math.cos(a), z = Math.sin(a), q = r * (0.75 + Math.random() * 0.4); this.jet(new THREE.Vector3(p.x + x * q, 0, p.z + z * q), x, z, h * (0.6 + Math.random() * 0.5), life, x * (1 + r * 0.5), z * (1 + r * 0.5), Math.max(0, p.y)); } if (p.y < 1) this.ripple(p, 1.7); }
  /** Vòng sóng loang ra từ `p`. */
  ripple(p: THREE.Vector3, force: number) { const k = this.k = (this.k + 1) % this.force.length; U.uRip.value[k].set(p.x, p.z, 0, 0); this.force[k] = force; }
  /** Một bàn chân đạp xuống nước lúc đang chạy; `side` là 1 với chân trái, -1 với chân phải. */
  step(p: THREE.Vector3, v: THREE.Vector3, side: number) {
    const h = Math.hypot(v.x, v.z), x = v.x / Math.max(h, 0.1), z = v.z / Math.max(h, 0.1), k = clamp(h / 12, 0.5, 1.15);
    for (const [o, b, s] of [[0.8 * side, 0.45, 1.0], [-0.6 * side, 0.6, 0.72]]) this.jet(p, z * o - x * b, -x * o - z * b, s * k, 0.5, v.x * 0.34, v.z * 0.34); this.ripple(p, 0.8 * k);
  }
  /** Nước của cú đáp chưa kịp lắng thì hai chân chạm theo sau không tung thêm tia nữa. */ get calm() { return this.hush <= 0; }
  /** Cả người rơi xuống mặt nước, hay đạp nước nhảy lên. */
  plunge(p: THREE.Vector3, v: THREE.Vector3, k = 1) {
    const a0 = Math.random() * 6.283; for (let i = 0; i < 6; i++) { const a = a0 + (i / 6) * 6.283, x = Math.cos(a), z = Math.sin(a); this.jet(new THREE.Vector3(p.x + x * 0.28 * k, 0, p.z + z * 0.28 * k), x, z, (0.72 + 0.34 * (i % 2)) * k, 0.66, v.x * 0.3 + x * 0.9, v.z * 0.3 + z * 0.9); } this.ripple(p, 1.7 * k); this.hush = 0.16;
  }

  update(dt: number, cam: THREE.Camera) {
    this.right.setFromMatrixColumn(cam.matrixWorld, 0); this.hush -= dt;
    for (let i = 0; i < N; i++) { const t = this.how.getZ(i); if (t >= 1) continue; const g = this.go[i], d = Math.exp(-dt * 3.2); this.how.setZ(i, Math.min(1, t + dt / g.life)); this.at.setX(i, this.at.getX(i) + g.x * dt); this.at.setZ(i, this.at.getZ(i) + g.z * dt); g.x *= d; g.z *= d; }
    this.at.needsUpdate = this.how.needsUpdate = true;
    U.uRip.value.forEach((q, i) => { q.z += dt; q.w = q.z > 2.6 ? 0 : this.force[i] * Math.min(1, q.z * 9) * Math.exp(-q.z * 1.1) * (1 - q.z / 2.6); });
  }
}
