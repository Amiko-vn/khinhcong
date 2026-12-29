import * as THREE from 'three';
import { uTime } from '../core/shading';
import type { Effects } from '../core/fx';
import type { Player } from '../player/controller';
import { swordParts } from '../world/sword';
import { haloTex } from '../world/orbs';
import { clamp, mix, sstep } from '../core/noise';

const V = THREE.Vector3, N = 46, T = new V(), S = new V();
/** Phi kiếm dưới chân lúc ngự kiếm: bay vút tới khi được gọi, để lại một dải kiếm quang, tan thành đốm sáng khi thu về. */
export class FlySword {
  group = new THREE.Group(); private body = new THREE.Group(); private k = 0; private out = 1; private glow: THREE.Sprite; private u = { uTime, uA: { value: 0 } };
  private tail: THREE.Mesh; private pts: { p: THREE.Vector3; s: THREE.Vector3; a: number }[] = []; private wait = 0; private seen = false; private wake = 0;
  constructor() {
    // mũi kiếm hướng tới trước, mặt trên của lưỡi ở đúng cao độ bàn chân; người đứng giữa lưỡi
    const q = swordParts(2.35, 0.135, 0.024, 0.098), M = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, -0.024, -0.86), std = (c: number, r: number, m: number, e = 0, ei = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: e, emissiveIntensity: ei });
    const steel = std(0xc4dcea, 0.16, 0.9, 0x2f8fb0, 0.22); steel.onBeforeCompile = s => { // hai mép lưỡi và rãnh giữa ánh lên linh quang chạy dọc thân kiếm
      s.uniforms.uTime = uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL; uniform float uTime;').replace('#include <emissivemap_fragment>', 'float gr = smoothstep(0.050, 0.030, abs(vL.x)), ed = smoothstep(0.085, 0.130, abs(vL.x)), run = 0.55 + 0.45 * sin(vL.z * 5.0 - uTime * 7.0); totalEmissiveRadiance += vec3(0.10, 0.75, 0.95) * gr * run * 0.95 + vec3(0.35, 0.95, 1.05) * ed * 0.5;');
    };
    for (const [g, m] of [[q.blade, steel], [q.guard, std(0x9a7a4a, 0.34, 0.95)], [q.grip, std(0x17343f, 0.62, 0.05)], [q.pommel, std(0x9a7a4a, 0.34, 0.95)]] as const) { const o = new THREE.Mesh(g.applyMatrix4(M), m); o.castShadow = o.receiveShadow = true; this.body.add(o); }
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: 0x8fe8ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.glow.renderOrder = 5; this.glow.position.set(0, -0.12, 0.2); this.body.add(this.glow);
    const g = new THREE.BufferGeometry(), idx: number[] = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
    this.tail = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: this.u, vertexShader: 'attribute vec3 aA; varying vec3 vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec3 vA; uniform float uTime; void main(){ float x = abs(vA.y), core = exp(-x * x * 26.0), wide = (1.0 - x) * (1.0 - x), s = 0.75 + 0.25 * sin(vA.z * 26.0 - uTime * 9.0 + x * 5.0); gl_FragColor = vec4(mix(vec3(0.16, 0.62, 0.85), vec3(0.9, 1.25, 1.3), core) * (core * 0.75 + wide * 0.34 * s), vA.x); }' }));
    this.tail.frustumCulled = false; this.tail.renderOrder = 6; this.group.add(this.body, this.tail); this.group.visible = false;
  }
  event(e: string) { if (e === 'mount') { this.k = 0; this.out = 0; this.seen = false; } if (e === 'unmount') this.out = Math.max(this.out, 1e-3); }
  /** `base`: gốc của người (chỗ hai bàn chân), tính sau khi dáng người đã xong. */
  update(dt: number, p: Player, base: THREE.Object3D, cam: THREE.Vector3, fx: Effects) {
    const on = p.mode === 'sword'; this.k = clamp(this.k + (on ? dt / 0.24 : 0), 0, 1); if (!on) this.out = Math.min(1, this.out + dt / 0.38); else this.out = 0;
    this.group.visible = on || this.out < 1 || this.pts.length > 0; if (!this.group.visible) return; const b = this.body;
    if (on) { // kiếm bay từ phía sau tới, chui xuống dưới chân
      const c = 1 - sstep(0, 1, this.k); b.quaternion.copy(base.quaternion); b.position.copy(base.position).add(new V(0, -c * 0.9, -c * 5).applyQuaternion(base.quaternion)); b.scale.setScalar(mix(1, 0.35, c)); this.seen = true;
      if (this.k < 1 && Math.random() < dt * 60) fx.mote(b.position.clone(), new V(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(2).addScaledVector(p.vel, 0.5), 0.10, 0.7, [0.7, 1.5, 1.7]);
    } else if (this.out < 1 && this.seen) { // thu kiếm: vút tới trước rồi tan
      b.position.add(new V(0, 1.5, 15).applyQuaternion(b.quaternion).multiplyScalar(dt)); b.scale.setScalar(1 - this.out * 0.75); if (Math.random() < dt * 90) fx.mote(b.position.clone().add(new V(0, 0, Math.random() * 1.6 - 0.6).applyQuaternion(b.quaternion)), new V(Math.random() - 0.5, Math.random() * 1.5, Math.random() - 0.5), 0.11, 0.9, [0.7, 1.5, 1.7]);
    }
    b.visible = on || this.out < 1; const fast = sstep(5, 36, p.speed); this.glow.scale.set(2.6 + fast, 1.1 + fast * 0.4, 1); this.glow.material.opacity = on ? 0.26 + 0.12 * fast + 0.04 * Math.sin(uTime.value * 3) : 0.35 * (1 - this.out);
    // là là mặt biển thì rẽ sóng
    if (on && p.pos.y < 2.6 && p.speed > 9 && (this.wake += dt) > 0.045) { this.wake = 0; const r = new V(Math.cos(p.yaw), 0, -Math.sin(p.yaw)); for (const s of [-1, 1]) fx.puff(p.pos.clone().setY(0.1).addScaledVector(r, s * 0.35), 2, { v: 0.6, up: 2.6 + fast * 2.5, size: 0.42, a: 0.42, c: [0.9, 0.97, 1.0], g: 9, life: 0.8, dir: r.clone().multiplyScalar(s * (1.4 + fast * 3)).addScaledVector(p.vel, 0.18) }); }
    this.ribbon(dt, on ? 0.12 + 0.55 * fast : 0, cam);
  }
  /** Dải kiếm quang: điểm mới sinh ở đốc kiếm, nằm lại trong không trung rồi mờ dần. */
  private ribbon(dt: number, a: number, cam: THREE.Vector3) {
    const P = this.pts, at = new V(0, -0.02, -0.95).applyQuaternion(this.body.quaternion).add(this.body.position), side = new V(1, 0, 0).applyQuaternion(this.body.quaternion); if (P.length && P[0].p.distanceTo(at) > 14) P.length = 0;
    this.wait -= dt; if (this.wait <= 0 || !P.length) { this.wait = Math.max(this.wait + 1 / 60, 0); if (a > 0 || P.length) P.unshift({ p: at, s: side, a: this.k < 1 ? a * this.k : a }); while (P.length > N) P.pop(); if (!P.some(q => q.a > 0)) P.length = 0; } else if (a > 0) { P[0].p.copy(at); P[0].s.copy(side); }
    this.tail.visible = P.length > 1; if (!this.tail.visible) return; const pos = this.tail.geometry.getAttribute('position') as THREE.BufferAttribute, al = this.tail.geometry.getAttribute('aA') as THREE.BufferAttribute; let far = 0;
    for (let i = 0; i < N; i++) { const j = Math.min(i, P.length - 1), q = P[j], k = i / (N - 1), w = 0.09 + 0.30 * sstep(0, 0.45, k);
      // dải sáng nằm ngang theo thân kiếm, nhưng ngả dần về phía mắt nhìn để từ sau lưng không mảnh thành sợi chỉ
      T.subVectors(P[Math.max(j - 1, 0)].p, P[Math.min(j + 1, P.length - 1)].p); S.subVectors(cam, q.p).cross(T); if (S.lengthSq() > 1e-6) { S.normalize(); if (S.dot(q.s) < 0) S.negate(); S.lerp(q.s, 0.35).normalize(); } else S.copy(q.s); if (i && i < P.length) far += P[i].p.distanceTo(P[i - 1].p); const f = q.a * (1 - k) ** 1.6 * Math.min(1, i / 2) * clamp((cam.distanceTo(q.p) - 1.2) / 3, 0, 1); for (const s of [0, 1]) { const e = s ? 1 : -1; pos.setXYZ(i * 2 + s, q.p.x + S.x * w * e, q.p.y + S.y * w * e, q.p.z + S.z * w * e); al.setXYZ(i * 2 + s, f, e, far * 0.12); } }
    pos.needsUpdate = al.needsUpdate = true;
  }
}

