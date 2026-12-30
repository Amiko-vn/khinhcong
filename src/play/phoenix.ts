import * as THREE from 'three';
import { uTime } from '../core/shading';
import { FIRE, GOLD } from '../core/burst';
import { Flames } from '../core/flame';
import { Eagle } from '../beast/eagle';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { clamp, damp, sstep } from '../core/noise';
import { FRAG, VERT } from './glsl';

const V = THREE.Vector3;
/** Hoả Phượng Liệu Nguyên. `span`: nửa sải cánh theo cảnh giới, mét; `rush`: từ lúc phóng tới lúc trúng, giây; `burn`: đám cháy để lại đốt thêm mấy lần, mỗi lần cách `tick` giây. */
export const PHOENIX = { span: [3.6, 4.2, 4.9, 5.8, 6.8], rush: 0.62, burn: 4, tick: 0.4 };
type State = 'off' | 'coil' | 'rush' | 'climb';

/** Phượng hoàng lửa: xoè cánh trên đầu người gọi, bổ vào yêu thú, để lại một biển lửa rồi vút lên trời tan đi. */
export class Phoenix {
  group = new THREE.Group(); flames = new Flames(); state: State = 'off'; private bird: Eagle; private t = 0; private s = 5; private pos = new V(); private dir = new V(0, 0, 1); private a = new V(); private b = new V(); private side = 1; private boost = 1; private fire: { p: THREE.Vector3; t: number; n: number } | null = null; private u = { uTime, uA: { value: 0 }, uMap: { value: null as THREE.Texture | null } };
  constructor(geo: THREE.BufferGeometry, map: THREE.Texture, private fx: Effects, private sound: Sound) {
    this.bird = new Eagle({ geo, mat: new THREE.MeshStandardMaterial() }, 1); this.u.uMap.value = map; const m = this.bird.group.children[0] as THREE.SkinnedMesh; m.castShadow = m.receiveShadow = m.frustumCulled = false; m.renderOrder = 7;
    m.material = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, defines: { USE_UV_MAP: '' }, uniforms: this.u, vertexShader: VERT, fragmentShader: `${FRAG} uniform float uTime, uA; uniform sampler2D uMap; void main(){
      vec3 N = normalize(vN), E = normalize(vE); if (dot(N, E) < 0.0) N = -N; vec3 t = texture2D(uMap, vU).rgb; float q = dot(t, vec3(0.35, 0.45, 0.2)), f = 1.0 - max(0.0, dot(N, E)), span = clamp(abs(vL.x), 0.0, 1.0), back = clamp(-vL.z * 1.3, 0.0, 1.0);
      float w = nn(vec3(vL.x * 9.0, vL.y * 9.0, vL.z * 9.0 + uTime * 5.5)) * 0.6 + nn(vec3(vL.xy * 21.0, vL.z * 21.0 + uTime * 9.0)) * 0.4, edge = max(smoothstep(0.55, 1.0, span), smoothstep(0.45, 1.0, back)), gone = uA * 1.35 - w * 0.55 - edge * 0.42 - (1.0 - uA) * 0.8; if (gone < 0.0 || smoothstep(2.0, 6.0, length(vE)) < dots()) discard;
      float heat = smoothstep(0.02, 0.45, q) * 0.52 + w * 0.46 - edge * 0.12 + pow(f, 2.4) * 0.16; vec3 c = mix(vec3(0.20, 0.012, 0.004), vec3(1.15, 0.15, 0.014), smoothstep(0.10, 0.42, heat)); c = mix(c, vec3(1.55, 0.48, 0.05), smoothstep(0.40, 0.72, heat)); c = mix(c, vec3(1.75, 1.10, 0.36), smoothstep(0.72, 1.02, heat));
      c += vec3(2.4, 0.9, 0.12) * smoothstep(0.16, 0.0, gone) * 0.9; gl_FragColor = vec4(c, 0.97); }` }); this.group.add(this.bird.group, this.flames.mesh); this.bird.group.visible = false;
  }
  get busy() { return this.state === 'coil' || this.state === 'rush'; }
  /** Gọi ra: xoè cánh trên đầu người. */
  call(p: THREE.Vector3, yaw: number, rank: number) { const r = clamp(rank, 0, 4); this.s = PHOENIX.span[r]; this.boost = 1 + r * 0.12; this.state = 'coil'; this.t = 0; this.dir.set(Math.sin(yaw), 0, Math.cos(yaw)); this.pos.copy(p).setY(p.y + 3); this.bird.group.children[0].scale.setScalar(this.s); this.sound.screech(0.7); }
  release(goal: THREE.Vector3) { if (this.state !== 'coil') return; this.state = 'rush'; this.t = 0; this.a.copy(this.pos); this.side = Math.random() < 0.5 ? 1 : -1; const d = new V().subVectors(goal, this.pos), x = new V(-d.z, 0, d.x).normalize(); this.b.copy(this.pos).addScaledVector(d, 0.42).addScaledVector(x, this.side * d.length() * 0.24).setY(Math.max(this.pos.y, goal.y) + 7); this.sound.screech(1); this.sound.whoosh(1); }
  stop() { if (this.state === 'coil') { this.state = 'climb'; this.t = 0.9; } }
  clear() { this.state = 'off'; this.fire = null; this.flames.clear(); this.bird.group.visible = false; }
  private lick(n: number, dt: number) { const x = new V(this.dir.z, 0, -this.dir.x).normalize(), v = this.dir.clone().multiplyScalar(-3); for (let i = 0; i < n; i++) { const k = (Math.random() * 2 - 1) * 0.95; if (Math.random() > dt * 60) continue; this.flames.add(this.pos.clone().addScaledVector(x, k * this.s).addScaledVector(this.dir, -Math.abs(k) * this.s * 0.25 - Math.random() * this.s * 0.5).add(new V(0, (Math.random() - 0.3) * this.s * 0.12, 0)), v.clone().add(new V(Math.random() - 0.5, Math.random() * 1.4, Math.random() - 0.5).multiplyScalar(2.4)), this.s * (0.40 + 0.26 * (1 - Math.abs(k))), 0.62); } }
  /** `boom`: vừa đâm trúng, `burn`: đám cháy đốt thêm một lần ở `ember`. */
  step(dt: number, p: THREE.Vector3, goal: THREE.Vector3, floor: (p: THREE.Vector3) => number): '' | 'boom' | 'burn' {
    let say: '' | 'boom' | 'burn' = ''; this.t += dt; const W = this.bird.wing;
    if (this.state === 'coil') { const k = sstep(0, 0.7, this.t), d = new V().subVectors(goal, p).normalize(); this.dir.lerp(d.setY(d.y * 0.4), damp(4, dt)).normalize(); this.pos.copy(p).addScaledVector(this.dir, 4 + this.s * 1.1).setY(p.y + 2.4 + k * (this.s * 0.36)); W.beat = 0.75; W.rate = 7; W.rear = 0.75; W.fold = 0; this.lick(2, dt); }
    else if (this.state === 'rush') {
      const k = Math.min(1, this.t / PHOENIX.rush), e = k * k * (1.7 - 0.7 * k), q = this.pos.clone(); this.pos.set(0, 0, 0).addScaledVector(this.a, (1 - e) ** 2).addScaledVector(this.b, 2 * e * (1 - e)).addScaledVector(goal, e * e); const d = q.subVectors(this.pos, q); if (d.lengthSq() > 1e-6) this.dir.lerp(d.normalize(), damp(16, dt)).normalize(); W.beat = k < 0.3 ? 0.9 : 0.12; W.rate = 9; W.rear = 0; W.fold = 0.5 * sstep(0.35, 0.8, k) * (1 - sstep(0.9, 1, k)); this.lick(7, dt);
      if (k >= 1) {
        say = 'boom'; this.state = 'climb'; this.t = 0; const c = goal.clone(), f = c.clone().setY(floor(c)), B = this.fx.burst, s = this.s * this.boost; this.fire = { p: c.y - f.y < this.s * 1.6 ? f : c.clone(), t: 0, n: 0 };
        B.flash(c, s * 3, FIRE, 0.4); B.flash(c, s * 1.7, GOLD, 0.26); B.slash(c, s * 1.8, FIRE, 0.36); B.pillar(f, s * 7, s * 1.4, FIRE, 0.9); B.petals(c, 60, FIRE, 13, 0.3); for (const r of [1.2, 2.2, 3.4]) this.fx.ring(this.fire.p.clone().setY(this.fire.p.y + 0.2), this.s * r, undefined, true); this.fx.puff(f, 36, { v: 12, up: 6, size: 1.8, a: 0.3, life: 1.6, c: [0.42, 0.30, 0.24] });
        for (let i = 0; i < 70; i++) { const d = new V(Math.random() - 0.5, Math.random() * 0.8 - 0.1, Math.random() - 0.5).normalize(); this.flames.add(c.clone().addScaledVector(d, this.s * 0.3), d.multiplyScalar(this.s * (1.5 + Math.random() * 2.6)), this.s * (0.5 + Math.random() * 0.6), 0.85); if (i < 40) this.fx.mote(c, d.clone().multiplyScalar(5 + Math.random() * 2).setY(3 + Math.random() * 12), 0.24, 1.5, FIRE); }
      }
    } else if (this.state === 'climb') { const k = clamp(this.t / 1.5, 0, 1); this.dir.lerp(new V(this.dir.x * 0.3 + this.side * 0.12, 1, this.dir.z * 0.3).normalize(), damp(4.5, dt)).normalize(); this.pos.addScaledVector(this.dir, (22 + 16 * k) * dt); W.beat = 0.8; W.rate = 9; W.rear = W.fold = 0; this.lick(4, dt); if (k >= 1) { this.state = 'off'; this.fx.burst.petals(this.pos, 40, FIRE, 7, 0.3); } }
    if (this.fire) { const f = this.fire; f.t += dt; const on = PHOENIX.burn * PHOENIX.tick, r = this.s * 1.15; if (f.t < on) for (let i = 0; i < 3; i++) if (Math.random() < dt * 42) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * r; this.flames.add(new V(Math.cos(a) * q, 0.1, Math.sin(a) * q).add(f.p), new V(0, 1.5 + Math.random() * 2.5, 0), this.s * (0.36 + 0.4 * Math.random()) * (1 - 0.5 * (f.t / on)), 0.85); }
      if (f.n < PHOENIX.burn && f.t > (f.n + 1) * PHOENIX.tick) { f.n++; if (!say) say = 'burn'; } if (f.t > on + 0.2) this.fire = null; } return say;
  }
  get ember() { return this.fire?.p ?? this.pos; }
  update(dt: number) { const on = this.state !== 'off'; this.bird.group.visible = on; if (on) { this.u.uA.value = this.state === 'coil' ? sstep(0, 0.55, this.t) : this.state === 'climb' ? 1 - sstep(0.5, 1.5, this.t) : 1; this.bird.pose(dt, this.pos, this.dir); } this.flames.update(dt); }
}
