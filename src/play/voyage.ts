import * as THREE from 'three';
import type { Effects } from '../core/fx';
import type { Sound } from '../core/audio';
import type { World } from '../world/world';
import { uTime } from '../core/shading';
import { haloTex } from '../world/orbs';
import { allIsles, type Isle, type Look } from '../world/wild/isles';
import { save } from './save';

const V = THREE.Vector3, DOWN = new V(0, -1, 0), rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Điều ngộ ra ở từng kiểu đảo. */
const LORE: Record<Look, string> = {
  truc: 'Trúc rỗng ruột nên gió qua được', dao: 'Hoa rụng mà cành không tiếc', phong: 'Lá đỏ nhất lúc sắp lìa cành', hanh: 'Vạn năm cũng từ một hạt mà ra', thach: 'Sóng mài vạn năm, trụ vẫn đứng', hoa: 'Lửa trong lòng đất chưa từng vội', bang: 'Lạnh tới tận cùng thì trong suốt',
  san: 'Biển lớn cũng chịu nằm yên trong một vòng cát', cot: 'Rồng thiêng rồi cũng về với đất', kiem: 'Kiếm gãy, kiếm ý còn đây', tich: 'Tông môn đã mất, đạo vẫn lưu trên đá', loi: 'Sét chỉ đánh kẻ đứng cao', nguyet: 'Trăng khuyết mới có chỗ cho nước vào', treo: 'Buông được đất thì gặp trời',
  sa: 'Giữa vạn dặm cát vẫn có một mạch nước', quy: 'Chậm mà bền, đó là đạo của rùa', mon: 'Cửa vốn mở, chỉ thiếu người qua', bach: 'Trăm hoa chẳng hoa nào đợi hoa nào', tung: 'Tùng bám đá mà cao hơn mây', lam: 'Thú dữ thú lành uống chung một hồ nước',
};
interface Mark { g: THREE.Group; core: THREE.Object3D; halo: THREE.Object3D; key: string; at: THREE.Vector3; /** Nhấc lên bao nhiêu để cách mặt đá đúng tầm người. */ up: number }
/** Ngao du bốn bể: mỗi đảo lẻ có một luồng đạo vận ở chỗ đẹp nhất, chạm vào thì ngộ thêm tu vi, mỗi đảo một lần. Lo luôn những chuyện tự xảy ra trên đảo, như sét đánh xuống Lôi đảo. */
export class Voyage {
  group = new THREE.Group(); private marks: Mark[] = []; private boltT = 2; private all = allIsles().length;
  constructor(private world: World, private fx: Effects, private sound: Sound, private on: { gain(part: number): string; toast(s: string, t?: number): void }) {
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 2.1, 0.8), fog: false }), ring = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.55), fog: false }), halo = new THREE.SpriteMaterial({ map: haloTex(), color: 0xffdc8f, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const beam = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime }, vertexShader: 'varying vec2 vU; varying float vD; void main(){ vU = uv; vec4 w = modelMatrix * vec4(position,1.0); vD = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying vec2 vU; varying float vD; uniform float uTime; void main(){ float a = pow(max(0.0, 1.0 - vU.y), 1.6) * sin(vU.x * 3.1416) * smoothstep(20.0, 110.0, vD) * 0.42; gl_FragColor = vec4(vec3(1.0, 0.78, 0.36) * a, a); }' });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(), c = new THREE.Group(); c.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.2), core)); for (const r of [0, 1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.42 + r * 0.14, 0.014, 6, 40), ring); t.rotation.set(r * 1.2 + 0.4, 0, r); c.add(t); }
      const s = new THREE.Sprite(halo); s.scale.setScalar(3); g.add(c, s); for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 130).translate(0, 65, 0).rotateY(r), beam); b.renderOrder = 5; g.add(b); } g.visible = false; this.group.add(g); this.marks.push({ g, core: c, halo: s, key: '', at: new V(), up: 0 });
    }
  }
  /** Câu hiện khi vừa tới một đảo. */
  hail(o: Isle) { return save.isles.includes(o.key) ? '' : 'Trên đảo có đạo vận'; }
  update(dt: number, p: THREE.Vector3, eye: THREE.Vector3, live: boolean) {
    const t = uTime.value, L = this.world.wild.near(), open = L.filter(q => q.spot && !save.isles.includes(q.isle.key)).map(q => ({ q, d: Math.hypot(q.at.x - p.x, q.at.z - p.z) })).sort((a, b) => a.d - b.d).slice(0, this.marks.length);
    this.marks.forEach((m, i) => {
      const o = open[i]; m.g.visible = !!o; if (!o) { m.key = ''; return; } const [x, y, z] = o.q.spot!; m.at.set(o.q.at.x + x, y + 1.7, o.q.at.z + z); if (m.key !== o.q.isle.key) { m.key = o.q.isle.key; const h = this.world.raycast(m.at, DOWN, 1.7); m.up = h ? 1.7 - (m.at.y - h.point.y) : 0; } m.at.y += m.up; m.g.position.copy(m.at).setY(m.at.y + Math.sin(t * 1.4 + i) * 0.16); m.core.rotation.set(t * 0.4, t * 0.9, 0); const n = Math.max(1e-3, THREE.MathUtils.smoothstep(m.at.distanceTo(eye), 1.3, 3.6)); m.core.scale.setScalar(n); m.halo.scale.setScalar(3 * n);
      if (!live || Math.min(m.at.distanceTo(p), m.at.distanceTo(new V(p.x, p.y + 1.4, p.z))) > 2.6) return;
      const isle = o.q.isle; save.isles.push(isle.key); this.sound.chime(save.isles.length % 5); this.fx.ring(p.clone().setY(p.y + 1), 5, undefined, true); this.fx.burst.flash(m.at, 4, [2.2, 1.6, 0.6], 0.5); for (let k = 0; k < 26; k++) { const d = new V(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize(); this.fx.mote(m.at.clone().addScaledVector(d, 0.2), d.multiplyScalar(rnd(1.5, 5)), 0.1, 1.1, [2, 1.4, 0.5]); }
      const g = this.on.gain(0.02); this.on.toast(`${LORE[isle.look]}. ${g ? `Ngộ đạo, ${g}. ` : ''}Đã ghé ${save.isles.length}/${this.all} đảo`, 5);
    });
    if ((this.boltT -= dt) < 0) { // Lôi đảo: sét tự tìm tới thanh kiếm đồng dẫn lôi, thỉnh thoảng đánh lạc xuống bàn đá
      this.boltT = rnd(2.2, 6); const s = L.find(q => q.isle.look === 'loi' && Math.hypot(q.at.x - p.x, q.at.z - p.z) < 900); if (!s) return; const near = Math.hypot(s.at.x - p.x, s.at.z - p.z), stray = Math.random() < 0.3, a = rnd(0, 6.28), R = s.isle.R, x = stray ? Math.cos(a) * R * 0.5 : 0, z = stray ? Math.sin(a) * R * 0.5 : 0, y = s.isle.h + (stray ? 0 : 27), to = new V(s.at.x + x, y, s.at.z + z), from = new V(to.x + rnd(-26, 26), s.isle.h + 74, to.z + rnd(-26, 26)), B = this.fx.burst;
      if (stray && to.distanceTo(p) < 16) return; B.arc(from, to, 1.5, [1.3, 1.5, 3], 0.45, 0.13, 4); B.arc(from, to, 0.6, [2.8, 2.8, 3.2], 0.28, 0.16, 1); B.flash(to, 9, [1.3, 1.6, 3], 0.35); this.sound.thunder(0.7 * THREE.MathUtils.clamp(1.15 - near / 800, 0.06, 1), near / 340);
    }
  }
}
