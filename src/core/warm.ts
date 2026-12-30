import * as THREE from 'three';

type Program = THREE.WebGLProgram & { isReady(): boolean };
/** Mỗi khung hình chỉ nhận chừng này chương trình vẽ đã dịch xong. */
const EACH = 1;
const seen = new WeakSet<object>(), frame = () => new Promise<void>(f => { const t = setTimeout(f, 60); requestAnimationFrame(() => { clearTimeout(t); f(); }); });
/** Dịch trước mọi chương trình vẽ của `g` cho khung `rt`, rồi nhận từng cái một. `compileAsync` của three chỉ chờ chương trình cuối cùng của mỗi chất liệu, nên chất liệu dùng cho cả lưới thường lẫn lưới nhân bản thì hiện hình lần đầu vẫn khựng. */
export async function warm(r: THREE.WebGLRenderer, g: THREE.Object3D, cam: THREE.Camera, scene: THREE.Scene, rt: THREE.WebGLRenderTarget | null) {
  const old = r.getRenderTarget(), all = r.info.programs as unknown as Program[]; r.setRenderTarget(rt); try { r.compile(g, cam, scene); } finally { r.setRenderTarget(old); }
  const mine = all.filter(p => !seen.has(p)); for (const end = performance.now() + 20000; mine.some(p => !p.isReady()) && performance.now() < end;) await frame();
  for (let i = 0; i < mine.length; i++) { const p = mine[i]; if (seen.has(p)) continue; seen.add(p); if (!all.includes(p)) continue; p.getUniforms(); p.getAttributes(); if (i % EACH === EACH - 1) await frame(); }
}
