import * as THREE from 'three';
import { later } from '../core/files';
import { uTime } from '../core/shading';
import type { Player } from '../player/controller';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import { bitmap } from '../player/regalia';
import { clamp, damp, mix, sstep } from '../core/noise';

const V = THREE.Vector3;
/** Thiên Nhãn của thiên kiếp lên Hóa Thần. `far`, `high`: hiện ra cách người bao xa và cao bao nhiêu; `size`: rộng mấy mét; `open`: mở mắt mấy giây; `gaze`: tia nhìn đuổi mấy giây; `start`: tia bắt đầu cách người bao xa; `speed`, `push`: tia chạy nhanh nhất và tăng tốc cỡ nào (bay thẳng thì nó đuổi kịp, vòng gấp thì nó trượt qua); `r`: chạm trong bán kính này là trúng. */
export const EYE = { far: 230, high: 105, size: 290, open: 2, gaze: 5.2, start: 48, speed: 35, push: 48, r: 3.4 };

/** Con mắt khổng lồ mở ra giữa mây, tia nhìn đỏ rực quét theo người. */
export class Eye {
  group = new THREE.Group(); state: 'off' | 'open' | 'gaze' | 'shut' = 'off'; t = 0; at = new V(); spot = new V(); private v = new V(); private lid: THREE.Mesh; private ray: THREE.Mesh; private u = { uTime, uOpen: { value: 0 }, uHeat: { value: 0 }, uLook: { value: new THREE.Vector2() }, uMap: { value: new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) as THREE.Texture } }; private ru = { uTime, uA: { value: 0 }, uL: { value: 1 } }; private spark = 0;
  constructor(private player: Player, private fx: Effects, private sound: Sound) {
    this.u.uMap.value.needsUpdate = true; later(() => bitmap('thiennhan.avif')).then(t => { this.u.uMap.value = t; }).catch(e => console.warn(e));
    this.lid = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: this.u, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vU; uniform sampler2D uMap; uniform float uTime, uOpen, uHeat; uniform vec2 uLook; void main(){ vec2 p = vU * 2.0 - 1.0; if (uOpen < 0.003) discard; float o = max(uOpen, 0.02), y = p.y / mix(0.16, 1.0, o); if (abs(y) > 1.0) discard; vec2 q = vec2(p.x, y); float inner = smoothstep(0.52, 0.20, length(q * vec2(0.9, 1.25))); q -= uLook * 0.10 * inner; // lòng mắt liếc theo người, mi mắt đứng yên
        vec3 t = sRGBTransferEOTF(texture2D(uMap, q * 0.5 + 0.5)).rgb; float l = dot(t, vec3(0.4, 0.4, 0.2)), e = smoothstep(1.0, 0.74, abs(p.x)) * smoothstep(1.0, 0.72, abs(y)), core = smoothstep(0.34, 0.0, length(q * vec2(1.0, 0.72))); vec3 c = t * (1.5 + 1.1 * uHeat * core + 0.18 * sin(uTime * 7.0) * inner) + vec3(2.2, 0.36, 0.14) * core * uHeat * 0.5 * smoothstep(0.02, 0.2, l); gl_FragColor = vec4(c * e, min(1.0, l * 5.0 + 1.1 * smoothstep(0.45, 0.22, length(q * vec2(0.9, 1.25)))) * e) * smoothstep(0.0, 0.18, uOpen); }` }));
    this.lid.renderOrder = -4;
    this.ray = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.45, 1, 28, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.ru, vertexShader: 'varying vec3 vL, vN, vE; void main(){ vL = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec3 vL, vN, vE; uniform float uTime, uA, uL; void main(){ float d = length(vE), f = abs(dot(normalize(vN), vE / d)), a = atan(vL.y, vL.x), run = pow(0.5 + 0.5 * sin(a * 5.0 + vL.z * uL * 0.13 - uTime * 26.0), 5.0); gl_FragColor = vec4((vec3(2.4, 0.34, 0.12) * (0.12 + 0.34 * f * f + 0.42 * run) + vec3(1.6, 1.0, 0.5) * pow(f, 9.0) * 0.45) * uA * smoothstep(1.5, 9.0, d), 1.0); }' }));
    this.ray.renderOrder = 8; for (const m of [this.lid, this.ray]) m.frustumCulled = false; this.group.add(this.lid, this.ray); this.group.visible = this.ray.visible = false;
  }
  get attacking() { return this.state === 'open' || this.state === 'gaze'; }
  call(cam: THREE.Vector3) { const p = this.player.pos, d = new V().subVectors(p, cam).setY(0).normalize(); if (d.lengthSq() < 0.5) d.set(0, 0, 1); this.at.copy(p).addScaledVector(d, EYE.far).setY(p.y + EYE.high); this.state = 'open'; this.t = 0; this.sound.charge(EYE.open); this.sound.thunder(0.8, 0.2); }
  stop() { if (this.attacking) { this.state = 'shut'; this.t = 0; } }
  /** Trả về 'hit' khi tia nhìn chạm người, 'past' khi mắt khép lại. */
  step(dt: number): 'hit' | 'past' | null {
    if (!this.attacking) return null; this.t += dt; const p = this.player, me = new V(p.pos.x, p.pos.y + 1, p.pos.z);
    if (this.state === 'open') { if (this.t > EYE.open) { this.state = 'gaze'; this.t = 0; const d = new V().subVectors(this.at, me).setY(0).normalize(); this.spot.copy(me).addScaledVector(d, EYE.start); this.v.set(0, 0, 0); this.sound.thunder(1, 0); this.sound.whoosh(1); } return null; }
    const to = new V().subVectors(me, this.spot), k = to.length(); this.v.addScaledVector(to.divideScalar(k || 1), EYE.push * dt).multiplyScalar(1 - 0.35 * dt).clampLength(0, EYE.speed); this.spot.addScaledVector(this.v, dt); if (this.t > EYE.gaze) { this.stop(); return 'past'; }
    const d = new V().subVectors(this.spot, this.at).normalize(), r = new V().subVectors(me, this.at), l = r.dot(d); if (r.addScaledVector(d, -l).length() < EYE.r && this.t > 0.25) { this.stop(); return 'hit'; } return null;
  }
  /** `ground`: chỗ tia chạm đất, để đốt khói lửa ở đó. */
  update(dt: number, cam: THREE.Vector3, ground: (p: THREE.Vector3, d: THREE.Vector3) => THREE.Vector3) {
    if (this.state === 'off') return; if (this.state === 'shut') { this.t += dt; if (this.t > 1.2) { this.state = 'off'; this.group.visible = false; return; } } this.group.visible = true; const p = this.player.pos, gaze = this.state === 'gaze';
    this.u.uOpen.value = this.state === 'open' ? sstep(0.1, 1.5, this.t) : gaze ? 1 : 1 - sstep(0, 1.1, this.t); this.u.uHeat.value = mix(this.u.uHeat.value, gaze ? 1 : this.state === 'open' ? 0.35 * sstep(1, 2, this.t) : 0, damp(7, dt)); this.lid.position.copy(this.at); this.lid.lookAt(cam); this.lid.scale.setScalar(EYE.size / 1.5);
    const d = new V().subVectors(gaze ? this.spot : p, this.at), l = d.length(); d.divideScalar(l); const x = new V(1, 0, 0).applyQuaternion(this.lid.quaternion), y = new V(0, 1, 0).applyQuaternion(this.lid.quaternion); this.u.uLook.value.set(clamp(d.dot(x) * 2, -1, 1), clamp(d.dot(y) * 2, -1, 1)); this.ru.uA.value = mix(this.ru.uA.value, gaze ? 1 : 0, damp(gaze ? 14 : 9, dt)); this.ray.visible = this.ru.uA.value > 0.01; if (!this.ray.visible) return;
    const end = ground(this.spot.clone().addScaledVector(d, -20), d), L = end.distanceTo(this.at); this.ru.uL.value = L; this.ray.position.copy(this.at); this.ray.quaternion.setFromUnitVectors(new V(0, 0, 1), d); this.ray.scale.set(5.2, 5.2, L);
    if (gaze && (this.spark -= dt) < 0) { this.spark = 0.03; this.fx.puff(end, 3, { v: 5, up: 5, size: 1.1, a: 0.26, life: 0.9 }); this.fx.mote(end, new V((Math.random() - 0.5) * 16, 6 + Math.random() * 12, (Math.random() - 0.5) * 16), 0.24, 0.8, [2.3, 0.7, 0.2]); }
  }
}
