import * as THREE from 'three';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { Hue } from '../core/burst';
import type { World } from '../world/world';
import { uTime } from '../core/shading';
import { haloTex } from '../world/orbs';
import { kienMoc } from '../world/wild/khu';
import { lay, REGION, wildHeight, YARDS } from '../world/wild/regions';
import { save, store } from './save';

const V = THREE.Vector3, DOWN = new V(0, -1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a);
type Kind = 'dao' | 'qua' | 'chau';
/** Kỳ trân của ba miền mở sau: chạm vào là nhận. `part`: thêm mấy phần tu vi mà cảnh giới hiện tại cần; `back`: mấy giây sau có lại. */
const GEMS: Record<Kind, { name: string; line: string; part: number; back: number; hue: Hue; beam: string }> = {
  dao: { name: 'Bàn Đào', line: 'Ba nghìn năm ra hoa, ba nghìn năm kết quả', part: 0.03, back: 1800, hue: [2.3, 0.95, 0.9], beam: '1.0, 0.52, 0.50' },
  qua: { name: 'Kiến Mộc linh quả', line: 'Một quả chín, cả tầng trời đều hay', part: 0.04, back: 1800, hue: [1.6, 2.1, 0.5], beam: '0.72, 1.0, 0.34' },
  chau: { name: 'Long Châu', line: 'Rồng ngủ, châu thức', part: 0.05, back: 2400, hue: [0.6, 1.8, 2.4], beam: '0.34, 0.86, 1.0' },
};
/** Chỗ kỳ trân hiện ra, toạ độ thế giới; `up`: dò mặt đất từ cao hơn chỗ ấy bao nhiêu. Thêm chỗ mới thì viết vào cuối, vì giờ có lại được lưu theo thứ tự. */
interface Place { kind: Kind; land: 'tri' | 'moc' | 'hai'; x: number; y: number; z: number; up: number }
const on = (kind: Kind, land: Place['land'], yard: number, t: number, s: number): Place => { const y = YARDS[land][yard], q = lay(land, y.t + t, y.s + s), r = REGION[land]; return { kind, land, x: r.x + q.x, y: y.h, z: r.z + q.z, up: 5 }; };
const PLACES = (): Place[] => [
  on('dao', 'tri', 1, 15, 8), on('dao', 'tri', 3, 13, 0), on('dao', 'tri', 0, -46, 0),
  ...kienMoc((x, z) => wildHeight('moc', x, z)).decks.map(([x, y, z]): Place => ({ kind: 'qua', land: 'moc', x: REGION.moc.x + x, y: y + 0.6, z: REGION.moc.z + z, up: 3 })),
  on('chau', 'hai', 2, 11, 0), on('chau', 'hai', 3, 11, 0), on('chau', 'hai', 0, -48, 0),
];
/** Quả đào có rãnh và chóp nhọn, tô màu thẳng lên đỉnh. */
function peach(a: THREE.Color, b: THREE.Color, tip: number) {
  const g = new THREE.SphereGeometry(0.42, 36, 28), P = g.getAttribute('position') as THREE.BufferAttribute, C = new Float32Array(P.count * 3), c = new THREE.Color(); for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const t = y / 0.42, ang = Math.atan2(z, x), groove = tip ? Math.exp(-((ang / 0.24) ** 2)) * (1 - t * t) : 0, k = 1 - groove * 0.13 - Math.max(0, t - 0.55) * 0.34 * tip; x *= k; z *= k; y += tip * Math.max(0, t - 0.62) ** 1.4 * 0.42 - (t < -0.8 ? (t + 0.8) * 0.3 : 0); P.setXYZ(i, x, y, z); c.copy(a).lerp(b, THREE.MathUtils.smoothstep(t + 0.35 * Math.sin(ang * 2 + 1), -0.5, 0.9)); C.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}
const leaf = () => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.16, 0.20, 0, 0.56); s.quadraticCurveTo(-0.16, 0.20, 0, 0); const g = new THREE.ShapeGeometry(s, 8), P = g.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < P.count; i++) P.setZ(i, -((P.getY(i) / 0.56) ** 2) * 0.16 + Math.abs(P.getX(i)) * 0.35); g.computeVertexNormals(); return g; };
/** Dựng một món: vật, hai vòng sáng, quầng và cột sáng nhìn được từ xa. */
function craft(kind: Kind) {
  const G = GEMS[kind], g = new THREE.Group(), core = new THREE.Group(), lit = new THREE.Color(...G.hue), std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  if (kind === 'chau') core.add(new THREE.Mesh(new THREE.SphereGeometry(0.44, 40, 30), new THREE.MeshPhysicalMaterial({ color: 0xe8f6ff, roughness: 0.08, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6, emissive: new THREE.Color(0.10, 0.42, 0.62) })));
  else { core.add(new THREE.Mesh(kind === 'dao' ? peach(new THREE.Color(0.98, 0.80, 0.52), new THREE.Color(0.90, 0.16, 0.20), 1) : peach(new THREE.Color(0.55, 0.80, 0.14), new THREE.Color(1.0, 0.70, 0.10), 0), std({ vertexColors: true, roughness: 0.42, emissive: lit.clone().multiplyScalar(0.10) }))); const m = std({ color: 0x3f8a35, roughness: 0.6, side: THREE.DoubleSide }); for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(leaf(), m); l.position.y = -0.36; l.rotation.set(0.9, i * 2.1, 0, 'YXZ'); core.add(l); } }
  const ring = new THREE.MeshBasicMaterial({ color: lit, fog: false }); for (const i of [0, 1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.72 + i * 0.16, 0.010, 6, 56), ring); t.rotation.set(1.3 + i * 0.5, 0, i); core.add(t); }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: lit.clone().multiplyScalar(0.45), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); halo.scale.setScalar(3.4); g.add(core, halo);
  const beam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime }, vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position, 1.0); vD = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `varying vec2 vU; varying float vD; uniform float uTime; void main(){ float a = pow(max(0.0, 1.0 - vU.y), 1.6) * sin(vU.x * 3.1416) * smoothstep(14.0, 90.0, vD) * (1.0 - smoothstep(500.0, 900.0, vD)) * 0.40; gl_FragColor = vec4(vec3(${G.beam}) * a, a); }` });
  for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 60).translate(0, 30, 0).rotateY(r), beam); b.renderOrder = 5; g.add(b); } g.visible = false; return { g, core, halo };
}
export class Wonders {
  group = new THREE.Group(); private list: (Place & ReturnType<typeof craft> & { at: THREE.Vector3; set: boolean })[] = [];
  constructor(private world: World, private fx: Effects, private sound: Sound, private cb: { gain(part: number): string; heal(): void; toast(s: string, t?: number): void }) { for (const p of PLACES()) { const c = craft(p.kind); this.group.add(c.g); this.list.push({ ...p, ...c, at: new V(p.x, p.y + 1.5, p.z), set: false }); } }
  /** Câu nhắc khi vừa tới miền: còn mấy món đang đợi. */
  hail(land: string) { const now = Date.now(), l = this.list.map((q, i) => ({ q, i })).filter(({ q, i }) => q.land === land && (save.gems[i] ?? 0) <= now); return l.length ? `Nơi đây có ${l.length} ${GEMS[l[0].q.kind].name} đang chờ người hữu duyên` : ''; }
  update(p: THREE.Vector3, eye: THREE.Vector3, live: boolean) {
    const now = Date.now(), t = uTime.value; this.list.forEach((q, i) => {
      const s = this.world.wild.sites.find(x => x.id === q.land)!, R = REGION[q.land], x = s.group.position.x + q.x - R.x, z = s.group.position.z + q.z - R.z, here = !!s.body && (save.gems[i] ?? 0) <= now; q.g.visible = here && Math.hypot(x - eye.x, z - eye.z) < 900; if (!q.g.visible) return;
      if (!q.set) { q.set = true; const h = this.world.raycast(new V(x, q.y + q.up, z), DOWN, 14); if (h) q.at.y = h.point.y + 1.45; } q.at.x = x; q.at.z = z;
      q.g.position.set(x, q.at.y + Math.sin(t * 1.3 + i) * 0.13, z); q.core.rotation.y = t * 0.6 + i; const d = q.at.distanceTo(eye), n = Math.max(1e-3, THREE.MathUtils.smoothstep(d, 0.9, 2.4)); q.core.scale.setScalar(n); q.halo.scale.setScalar(3.4 * n * (1 + 0.05 * Math.sin(t * 2.1 + i)));
      if (d < 60 && Math.random() < 0.10) { const a = rnd(0, 6.283); this.fx.mote(new V(x + Math.cos(a) * 0.8, q.at.y - 0.7, z + Math.sin(a) * 0.8), new V(0, rnd(0.5, 1.2), 0), 0.045, 1.5, q.g.userData.c ??= GEMS[q.kind].hue.map(v => v * 0.8)); }
      if (!live || Math.min(q.at.distanceTo(p), q.at.distanceTo(new V(p.x, p.y + 1.3, p.z))) > 2.4) return;
      const G = GEMS[q.kind]; while (save.gems.length < this.list.length) save.gems.push(0); save.gems[i] = now + G.back * 1000; q.g.visible = false; this.sound.herb(true); this.sound.chime(i % 5); this.fx.ring(p.clone().setY(p.y + 1), 5, undefined, G.hue); this.fx.burst.flash(q.at, 4, G.hue, 0.5); this.fx.burst.petals(q.at, 22, G.hue, 4, 0.14);
      for (let k = 0; k < 24; k++) { const v = new V(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize(); this.fx.mote(q.at.clone().addScaledVector(v, 0.2), v.multiplyScalar(rnd(1.5, 5)), 0.1, 1.1, G.hue); }
      const g = this.cb.gain(G.part); this.cb.heal(); this.cb.toast(`${G.name}. ${G.line}. Khí huyết hồi đầy${g ? `, ${g}` : ''}`, 5); store();
    });
  }
}
