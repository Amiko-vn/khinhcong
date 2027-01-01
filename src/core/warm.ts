import * as THREE from 'three';
import { frame } from './files';

type Program = THREE.WebGLProgram & { isReady(): boolean };
/** Mỗi khung hình chỉ nhận chừng này chương trình vẽ đã dịch xong. */
const EACH = 1;
const seen = new WeakSet<object>();
/** Chất liệu đổ bóng viết riêng (lá, rong) chỉ được dịch ở lượt vẽ bóng, `compile` bỏ qua: lần đầu thấy là khựng gần một phần mười giây. Dựng những lưới tạm mang chất liệu ấy để dịch cùng lúc. Các ô chỉnh phải giống hệt lúc three vẽ bóng thì mới dùng lại được. */
function shades(g: THREE.Object3D) {
  const out = new THREE.Group(), had = new Set<THREE.Material>(); g.traverse(o => {
    const m = o as THREE.InstancedMesh, d = m.customDepthMaterial as THREE.MeshDepthMaterial | undefined, a = [m.material].flat()[0] as THREE.MeshStandardMaterial; if (!d || !m.castShadow || had.has(d)) return; had.add(d);
    d.alphaTest = a.alphaToCoverage ? 0.5 : a.alphaTest; d.map = a.map; d.alphaMap = a.alphaMap; d.side = a.shadowSide ?? ([THREE.BackSide, THREE.FrontSide, THREE.DoubleSide] as const)[a.side];
    if (m.isInstancedMesh) { const i = new THREE.InstancedMesh(m.geometry, d, 0); i.instanceMatrix = m.instanceMatrix; i.count = m.count; out.add(i); } else if (!(o as THREE.SkinnedMesh).isSkinnedMesh) out.add(new THREE.Mesh(m.geometry, d));
  }); return out;
}
/** Dịch trước mọi chương trình vẽ của `g` cho khung `rt`, rồi nhận từng cái một. `compileAsync` của three chỉ chờ chương trình cuối cùng của mỗi chất liệu, nên chất liệu dùng cho cả lưới thường lẫn lưới nhân bản thì hiện hình lần đầu vẫn khựng. */
export async function warm(r: THREE.WebGLRenderer, g: THREE.Object3D, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget | null) {
  const old = r.getRenderTarget(), all = r.info.programs as unknown as Program[]; const dim = shades(g); r.setRenderTarget(rt); try { r.compile(g, cam, scene); if (dim.children.length) { const fog = scene.fog; scene.fog = null; /* lượt vẽ bóng không có sương */ try { r.compile(dim, cam, scene); } finally { scene.fog = fog; } } } finally { r.setRenderTarget(old); }
  const mine = all.filter(p => !seen.has(p)); for (const end = performance.now() + 20000; mine.some(p => !p.isReady()) && performance.now() < end;) await frame();
  for (let i = 0; i < mine.length; i++) { const p = mine[i]; if (seen.has(p)) continue; seen.add(p); if (!all.includes(p)) continue; p.getUniforms(); p.getAttributes(); if (i % EACH === EACH - 1) await frame(); }
  await ink(r, g, cam, scene, rt);
}
const inked = new WeakMap<object, number>(); let pad: THREE.WebGLRenderTarget | null = null;
/** Vẽ nháp mỗi chất liệu của `g` một lần vào khung bé xíu cùng kiểu với `rt`, mỗi khung hình một cái. Dịch xong rồi mà chưa vẽ lần nào thì lần vẽ đầu card vẫn phải dựng thêm một bước, máy mở game lần đầu khựng tới ba phần mười giây, đúng lúc đang đánh nhau mà quay máy sang phía chưa nhìn. */
async function ink(r: THREE.WebGLRenderer, g: THREE.Object3D, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget | null) {
  if (!rt) return; const list: THREE.Mesh[] = []; g.traverse(o => { const m = o as THREE.Mesh, a = [m.material].flat()[0]; if (!a || !m.geometry) return; const k = (o as THREE.InstancedMesh).isInstancedMesh ? 2 : (o as THREE.SkinnedMesh).isSkinnedMesh ? 4 : 1, d = inked.get(a) ?? 0; if (d & k) return; inked.set(a, d | k); list.push(m); });
  if (!pad) { pad = rt.clone(); pad.setSize(8, 8); }
  for (const o of list) {
    const lamps: THREE.Object3D[] = []; scene.traverseVisible(l => { if ((l as THREE.Light).isLight) lamps.push(l); });
    const kids = scene.children, was = [o.visible, o.frustumCulled] as const, i = o as THREE.InstancedMesh, n = i.isInstancedMesh ? i.count : 1, S = r.shadowMap, sh = [S.autoUpdate, S.needsUpdate] as const, old = r.getRenderTarget(), sub = o.children;
    scene.children = [...lamps, o]; o.children = []; o.visible = true; o.frustumCulled = false; if (!n) i.count = 1; S.autoUpdate = S.needsUpdate = false; r.setRenderTarget(pad);
    try { r.render(scene, cam); } finally { scene.children = kids; o.children = sub; [o.visible, o.frustumCulled] = was; if (!n) i.count = 0; [S.autoUpdate, S.needsUpdate] = sh; r.setRenderTarget(old); }
    // lệnh vẽ chỉ mới xếp hàng; gửi liền một mạch thì card làm dồn một lúc. Đợi nó xong hẳn cái này; thấy lâu (lần đầu mở game) thì nghỉ thêm mấy khung rồi mới tới cái sau
    const gl = r.getContext() as WebGL2RenderingContext, f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const t = performance.now(); let n0 = 0; do await frame(); while (f && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED && ++n0 < 60); if (f) gl.deleteSync(f);
    if (performance.now() - t > 32) for (let k = 0; k < 7; k++) await frame();
  }
}
