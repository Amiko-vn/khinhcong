import * as THREE from 'three';
import { uTime } from '../core/shading';
import { haloTex } from '../world/orbs';
import type { Effects } from '../core/fx';
import { clamp, damp, mix, sstep } from '../core/noise';

const V = THREE.Vector3;
/** Lúc kết đan kéo dài mấy giây: khí tụ trên đỉnh đầu thành viên đan, rồi đan chìm dần vào đan điền. */
const FORGE = 5.2;

/** Viên kim đan: hiện ra lúc vừa kết đan, và lơ lửng trước bụng mỗi khi tĩnh toạ từ Kim Đan trở lên. */
export class Core {
  group = new THREE.Group(); private forge = 9; private show = 0; private at = new V();
  private ball: THREE.Mesh; private halo: THREE.Sprite; private bands: THREE.Mesh[] = []; private u = { uTime, uA: { value: 0 } };
  constructor() {
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false } as const;
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({ transparent: true, uniforms: this.u,
      vertexShader: 'varying vec3 vN, vP, vL; void main(){ vL = position; vN = normalMatrix * normal; vec4 m = modelViewMatrix * vec4(position, 1.0); vP = m.xyz; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec3 vN, vP, vL; uniform float uTime, uA; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vP))), a = atan(vL.z, vL.x), w = sin(a * 3.0 + vL.y * 7.0 + uTime * 2.2) * sin(vL.y * 9.0 - uTime * 1.4 + a);
        vec3 c = mix(vec3(1.9, 1.05, 0.22), vec3(2.6, 2.0, 0.95), smoothstep(0.1, 0.8, w)); gl_FragColor = vec4(c * (0.75 + 0.9 * f * f), uA); }` }));
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ ...add, map: haloTex(), color: 0xffc95e }));
    for (const [x, z] of [[1.25, 0.2], [1.75, -0.5]]) { const m = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.035, 6, 72), new THREE.MeshBasicMaterial({ ...add, color: 0xffd98a })); m.rotation.set(x, 0, z); this.bands.push(m); this.ball.add(m); }
    this.ball.renderOrder = 6; this.halo.renderOrder = 5; this.group.add(this.ball, this.halo); this.group.visible = false;
  }
  /** Bắt đầu kết đan. */
  begin(hatch = false) { this.forge = 0; this.hatch = hatch; }
  /** Lần này là phá đan thành anh: đan kết tới giữa chừng thì vỡ; `cracked` báo đúng khung hình ấy. */ private hatch = false; cracked = false;
  /** `sit`: đang tĩnh toạ và đã có kim đan. */
  update(dt: number, sit: boolean, pos: THREE.Vector3, yaw: number, vel: THREE.Vector3, fx: Effects) {
    this.forge += dt; this.cracked = this.hatch && this.forge > FORGE * 0.56; if (this.cracked) { this.hatch = false; this.forge = 9; this.show = 0; } const making = this.forge < FORGE, k = this.forge / FORGE; this.show = mix(this.show, making ? 1 : sit ? 0.8 : 0, damp(making ? 6 : 2.2, dt)); this.group.visible = this.show > 0.01; if (!this.group.visible) return;
    const sink = making ? sstep(0.55, 0.96, k) : 1, up = making ? mix(2.55, 1.0, sink) : 0.80, out = making ? mix(0.62 * sstep(0.42, 0.62, k), 0.06, sstep(0.84, 1, k)) /* vòng ra trước mặt rồi mới vào bụng */ : 0.44, size = making ? 0.17 * sstep(0, 0.45, k) * mix(1, 0.35, sstep(0.8, 1, k)) : 0.068;
    this.at.set(pos.x + Math.sin(yaw) * out, pos.y + up + Math.sin(uTime.value * 1.6) * 0.03, pos.z + Math.cos(yaw) * out); this.group.position.copy(this.at);
    this.ball.scale.setScalar(Math.max(0.001, size * clamp(this.show * 1.4, 0, 1))); this.ball.rotation.y += dt * (making ? 3.2 : 1.1); this.bands.forEach((b, i) => { b.rotation.z += dt * (i ? -1.6 : 1.2); (b.material as THREE.MeshBasicMaterial).opacity = this.show * 0.6; });
    this.u.uA.value = clamp(this.show * 1.5, 0, 1); this.halo.scale.setScalar(size * (making ? 13 : 9)); this.halo.material.opacity = this.show * (making ? 0.62 : 0.34 + 0.06 * Math.sin(uTime.value * 1.6));
    if (making && k < 0.62) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, r = 1.6 + Math.random() * 2.4, o = new V(Math.cos(a) * r, (Math.random() - 0.45) * 2.6, Math.sin(a) * r); fx.mote(o.clone().add(this.at), o.multiplyScalar(-1.7).add(new V(-Math.sin(a) * 2.2, 0, Math.cos(a) * 2.2)).add(vel), 0.13, 0.62, [1.9, 1.35, 0.5]); }
  }
}
