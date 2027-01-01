import * as THREE from 'three';
import { paint } from '../core/files';
import { MeshBVH } from 'three-mesh-bvh';
import { makeDetailTexture, SUN_DIR } from '../core/shading';
import { buildTerrain, buildFarMountains, buildRocks } from './terrain';
import { buildStructures } from './structures';
import { buildVegetation, type TreeTop } from './vegetation';
import { Ground, GX, GZ, GW, GH } from './ground';
import { landMaterial } from './land';
import { buildMaterials } from './facade';
import { loadArt } from './art';
import { loadStatue } from './statue';
import { FLOATS } from './lands';
import { FAR_HALF, U, outdoors } from './plant';
import { buildMist, buildPetals, buildUpdrafts } from './environment';
import { buildSea, buildWaterfall } from './water';
import { bakeSky, skyDome } from './sky';
import { clamp } from '../core/noise';
import { buildButterflies, buildCranes } from './life';
import { Wild, type Body } from './wild/wild';
import { LOOP } from './wild/regions';

export interface Hit { point: THREE.Vector3; normal: THREE.Vector3; distance: number; /** Đất đá, không phải nhà cửa. */ earth: boolean }

export class World {
  scene = new THREE.Scene();
  sun = new THREE.DirectionalLight(0xffe2b8, 3.6);
  /** Các khối đất đang có va chạm: đầu tiên luôn là quần đảo cũ, sau đó là các miền xa và đảo nhỏ. */ bodies: Body[] = []; wild!: Wild; private last!: Body; private ring!: THREE.Object3D; private ocean!: THREE.Object3D;
  sky!: THREE.Mesh;
  private lands: (p: THREE.Vector3) => void = () => {};
  /** Những khối không bao giờ dời chỗ. */ private still: THREE.Object3D[] = []; /** Núi đá, nhà cửa quần đảo cũ: vòng trùm và đỉnh cao nhất, để biết khi nào khuất hẳn. */ private home = { all: [] as THREE.Object3D[], R: 0, top: 0 };
  /** Mặt trong của đất đá. */ private hollow: THREE.Group[] = []; private rocks: (p: THREE.Vector3) => void = () => {}; ground!: Ground; /** Ảnh tiên thảo. */ herbs!: THREE.Texture;
  veg!: ReturnType<typeof buildVegetation>;
  private detail: (p: THREE.Vector3) => void = () => {};
  private treeGrid = new Map<string, TreeTop[]>();
  private ray = new THREE.Ray();
  /** Gờ mái, bậc thềm, lưng ngói: nhìn thấy mà không va chạm. Từ đỉnh thứ `ghost` trong khối va chạm trở đi là các tấm vô hình. */
  private treads!: MeshBVH;

  async build(progress: (p: number, label: string) => void) {
    const tick = (p: number, l: string) => { progress(p, l); return paint(); };
    const s = this.scene;
    s.fog = new THREE.FogExp2(0xffffff, 0.001);
    await tick(0.05, 'Mài mực');
    const { detail, dip } = makeDetailTexture(), [art, old] = await Promise.all([loadArt(), loadStatue()]);
    U.uNoise.value = detail; U.uDip.value = dip; U.uSpray.value = art.spray; U.uFlora.value = art.flora; this.herbs = art.herbs; U.uBark.value = art.bark;
    await tick(0.18, 'Dựng núi');
    const inner = landMaterial(art, 'inner'), terrain = buildTerrain(landMaterial(art, 'terrain'), inner); s.add(terrain.group, terrain.hollow); this.still.push(terrain.group, terrain.hollow);
    this.ring = buildFarMountains(landMaterial(art, 'far')); this.ring.scale.setScalar(2.5); s.add(this.ring); // đẩy ra xa và cao lên cùng tỉ lệ: nhìn từ quần đảo vẫn như cũ, mà chừa chỗ cho các miền mới
    this.ground = new Ground(terrain.patches, FLOATS); this.lands = terrain.update;
    await tick(0.42, 'Xếp đá');
    const rocks = buildRocks(landMaterial(art, 'rock'), inner); s.add(rocks.group, rocks.hollow); this.still.push(rocks.group, rocks.hollow); this.hollow = [terrain.hollow, rocks.hollow]; this.rocks = rocks.update;
    await tick(0.52, 'Cất chùa');
    const b = buildStructures(old);
    const mats = buildMaterials(art, outdoors), house = b.build(mats); s.add(house); const fine = b.details(mats); s.add(fine.group); this.still.push(house, fine.group); this.detail = fine.update;
    await tick(0.64, 'Trồng tùng');
    const veg = this.veg = buildVegetation(this.ground, footprint(this.ground, [...b.colliders.filter(g => !b.sow.hide.has(g)), ...b.sow.plot])); s.add(veg.group); this.still.push(veg.group);
    U.uGH.value = this.ground.hTex; U.uGM.value = this.ground.mTex; U.uGF.value = this.ground.fTex;
    for (const t of veg.tops) { const k = `${Math.floor(t.x / 8)},${Math.floor(t.z / 8)}`; (this.treeGrid.get(k) ?? this.treeGrid.set(k, []).get(k)!).push(t); }
    await tick(0.78, 'Thả thác');
    this.sky = skyDome(); this.ocean = buildSea(this.ground); s.add(this.sky, this.ocean);
    const wf = buildWaterfall(art.flora); s.add(wf.group, buildMist(), buildUpdrafts(), buildPetals(), buildCranes(), buildButterflies(veg.blooms));
    await tick(0.88, 'Vận khí');
    const seen = [...terrain.geos, ...rocks.colliders, ...b.colliders.filter(g => !b.ghosts.has(g))]; const count = (l: THREE.BufferGeometry[]) => l.reduce((n, g) => n + g.getAttribute('position').count, 0);
    this.last = { id: 'nha', at: new THREE.Vector3(), R: 1150, bvh: new MeshBVH(merge([...seen, ...b.ghosts])), built: count([...terrain.geos, ...rocks.colliders]), ghost: count(seen) }; this.bodies.push(this.last); this.treads = new MeshBVH(merge(b.treads));

    this.wild = new Wild(this, art); s.add(this.wild.group);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    const c = this.sun.shadow.camera; c.left = c.bottom = -105; c.right = c.top = 105; c.near = 1; c.far = 520;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06;
    s.add(this.sun, this.sun.target, new THREE.HemisphereLight(0xcdd8e2, 0x5a5644, 0.85));
  }

  /** Ánh sáng môi trường lấy thẳng từ bầu trời. `tick`: nghỉ một nhịp giữa các chặng để thanh chờ nhích, trang không đứng hình. */
  async bakeEnvironment(renderer: THREE.WebGLRenderer, tick: () => Promise<unknown>) {
    await bakeSky(renderer, tick); await tick();
    const pm = new THREE.PMREMGenerator(renderer), tmp = new THREE.Scene(), sky = this.sky.clone();
    tmp.add(sky);
    this.scene.environment = pm.fromScene(tmp, 0.02, 0.1, 500).texture;
    this.scene.environmentIntensity = 0.62;
    pm.dispose(); await tick();
    this.veg.forest.bake(renderer); await tick(); this.bakeFarShadow(renderer); await tick();
    for (const g of this.still) { g.updateMatrixWorld(true); g.updateMatrixWorld = () => {}; } // núi đá, nhà cửa, cây cối không bao giờ dời chỗ: khỏi duyệt lại mấy trăm vật ở mỗi lượt vẽ
    { const H = this.home, q = new THREE.Box3(), tall = new Map<THREE.BufferAttribute, THREE.Box3>(); H.all = this.still.filter(g => !this.hollow.includes(g as THREE.Group) && g !== this.veg.group); // đỉnh thật, tính theo từng đỉnh lưới: hình cầu trùm cả ngôi chùa thì cao tới nghìn mét
      const box = (g: THREE.BufferGeometry) => { const P = g.getAttribute('position') as THREE.BufferAttribute; return tall.get(P) ?? tall.set(P, new THREE.Box3().setFromBufferAttribute(P)).get(P)!; }, put = () => { H.R = Math.max(H.R, Math.hypot(Math.max(-q.min.x, q.max.x), Math.max(-q.min.z, q.max.z))); H.top = Math.max(H.top, q.max.y); }, M = new THREE.Matrix4();
      for (const g of H.all) g.traverse(o => { const m = o as THREE.InstancedMesh; if (!m.isMesh || !m.geometry.getAttribute('position')) return; if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); q.copy(box(m.geometry)).applyMatrix4(M.premultiply(m.matrixWorld)); put(); } else { q.copy(box(m.geometry)).applyMatrix4(m.matrixWorld); put(); } }); }
  }
  /** Chụp bóng đổ của cả quần đảo một lần; vùng quanh người chơi vẫn dùng bóng nét tính theo từng khung hình. */
  private bakeFarShadow(r: THREE.WebGLRenderer) {
    const sh = this.sun.shadow, c = sh.camera, keep = [c.left, c.right, c.bottom, c.top, c.near, c.far, sh.normalBias, sh.bias], H = FAR_HALF, cam = new THREE.PerspectiveCamera(), at = new THREE.Vector3(0, 20, 40);
    c.left = c.bottom = -H; c.right = c.top = H; c.near = 1; c.far = 3300; sh.normalBias = 0.5; c.updateProjectionMatrix();
    this.sun.target.position.copy(at); this.sun.position.copy(at).addScaledVector(SUN_DIR, 1650); this.veg.forest.shadows(); this.scene.updateMatrixWorld(true);
    const t = new THREE.WebGLRenderTarget(4, 4), old = r.getRenderTarget(); cam.position.set(0, 5000, 0); cam.lookAt(0, 9000, 0); cam.updateMatrixWorld(true);
    const plain = this.scene.overrideMaterial = new THREE.MeshBasicMaterial(); r.setRenderTarget(t); r.render(this.scene, cam); r.setRenderTarget(old); t.dispose(); this.scene.overrideMaterial = null; plain.dispose(); // chỉ cần lớp bóng, khỏi dịch sớm các chất liệu nặng
    const far = sh.map!, M = sh.matrix.clone(); sh.map = null;
    [c.left, c.right, c.bottom, c.top, c.near, c.far, sh.normalBias, sh.bias] = keep; c.updateProjectionMatrix();
    U.uFarMap.value = far.depthTexture; this.farM = M; U.uFarM.value.copy(M); U.uFarOn.value = 1; this.followSun(at);
  }
  private farM = new THREE.Matrix4();
  /** Trời tối vì thiên kiếp (`k` từ 0 tới 1), `f`: đang loé chớp. */
  gloom(k: number, f: number) { this.sun.intensity = 3.6 * this.wild.motes.sun * (1 - 0.82 * k) + f * 2.5 * k; this.scene.environmentIntensity = 0.62 * (0.35 + 0.65 * this.wild.motes.sun) * (1 - 0.35 * k) + f * 0.9 * k; }
  /** Gọi mỗi khung hình trước khi vẽ: chọn cây, cỏ quanh camera và nối bóng gần với bóng xa. */
  update(cam: THREE.PerspectiveCamera, hero: THREE.Vector3) {
    // vòng núi xa trôi theo người một phần nên không bao giờ tới nơi, và nối liền khi vòng quanh thế giới; mặt biển đi theo máy
    { const c = cam.position, u = (v: number) => v - 850 * Math.sin((v / LOOP) * Math.PI * 2); this.ring.position.set(u(c.x), 0, u(c.z)); this.ocean.position.set(Math.round(c.x / 50) * 50, 0, Math.round(c.z / 50) * 50); }
    this.wild.veil(cam.position); { const off = this.wild.veiled(cam.position, 0, 0, this.home.R, this.home.top); for (const g of this.home.all) g.visible = !off; } for (const h of this.hollow) h.visible = U.uSunk.value > 0.01; this.rocks(cam.position); this.lands(cam.position); cam.updateMatrixWorld(); this.eye.copy(cam.matrixWorld); U.uCloudT.value.set(U.uTime.value * 0.0052, U.uTime.value * 0.0024); U.uHero.value.copy(hero); U.uHeroV.value.set(hero.x, hero.y + 1, hero.z).applyMatrix4(cam.matrixWorldInverse).negate();
    const v = this.veg, sh = this.sun.shadow; v.forest.update(cam, U.uSunk.value, this.buried); v.forest.shadows(this.sun.target.position); v.grass.update(cam); v.flowers.update(cam); v.isle.update(cam); v.lawn.update(cam); this.detail(cam.position);
    this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld(); sh.updateMatrices(this.sun);
    const n = sh.matrix.elements, f = this.farM.elements, S = U.uFarS.value, O = U.uFarO.value, p = this.sun.target.position, at = (e: number[], i: number) => e[i] * p.x + e[4 + i] * p.y + e[8 + i] * p.z + e[12 + i];
    S.set(Math.hypot(f[0], f[4], f[8]) / Math.hypot(n[0], n[4], n[8]), Math.hypot(f[1], f[5], f[9]) / Math.hypot(n[1], n[5], n[9]), Math.hypot(f[2], f[6], f[10]) / Math.hypot(n[2], n[6], n[10]));
    O.set(at(f, 0) - S.x * at(n, 0), at(f, 1) - S.y * at(n, 1), at(f, 2) - S.z * at(n, 2));
  }

  /** Bóng đổ bám theo người chơi, khoá theo ô texel để không rung. */
  followSun(p: THREE.Vector3) {
    const t = 210 / 4096 * 8;
    const x = Math.round(p.x / t) * t, y = Math.round(p.y / t) * t, z = Math.round(p.z / t) * t;
    this.sun.target.position.set(x, y, z);
    this.sun.position.set(x, y, z).addScaledVector(SUN_DIR, 260);
  }

  /** Khối đất mà điểm `p` đang ở trong phạm vi; ngoài khơi thì là quần đảo cũ. */
  body(p: THREE.Vector3) { const l = this.last, at = (b: Body) => (p.x - b.at.x) ** 2 + (p.z - b.at.z) ** 2 < b.R * b.R; if (at(l) && this.bodies.includes(l)) return l; for (const b of this.bodies) if (at(b)) return (this.last = b); return (this.last = this.bodies[0]); }
  private lo = new THREE.Vector3(); private hitN = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  /** Điểm trên đất đá gần `p` nhất trong vòng `far` mét. */
  touch(p: THREE.Vector3, far: number, out: { point: THREE.Vector3; distance: number; faceIndex: number }) { const b = this.body(p), h = b.bvh.closestPointToPoint(this.lo.subVectors(p, b.at), out, 0, far); if (!h) return null; out.point.add(b.at); return out; }
  /** Hướng của mặt vừa chạm (chưa kể phía nào). `p` là điểm đã hỏi `touch`. */
  faceOf(p: THREE.Vector3, i: number, n: THREE.Vector3) { const g = this.body(p).bvh.geometry, q = g.getAttribute('position') as THREE.BufferAttribute, x = g.index!, a = this.va.fromBufferAttribute(q, x.getX(i * 3)), b = this.vb.fromBufferAttribute(q, x.getX(i * 3 + 1)), c = this.vc.fromBufferAttribute(q, x.getX(i * 3 + 2)); return n.subVectors(b, a).cross(c.sub(a)).normalize(); }
  private va = new THREE.Vector3(); private vb = new THREE.Vector3(); private vc = new THREE.Vector3();
  /** Bắn tia vào một khối. */
  private shot(b: Body, side: THREE.Side, far: number) { const r = this.ray; r.origin.sub(b.at); const h = b.bvh.raycastFirst(r, side, 0, far); r.origin.add(b.at); if (h) h.point.add(b.at); return h; }

  private near = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }; private way = new THREE.Vector3();
  /** Giữ điểm `p` cách đất đá ít nhất `r` mét, biết trước đó nó ở `from` (chỗ trống): đi xuyên mặt nào thì đặt lại trước mặt ấy, gần quá thì đẩy ra. Trả về khoảng trống quanh nó, dò xa nhất `far` mét. */
  keep(from: THREE.Vector3, p: THREE.Vector3, r: number, far = r) {
    let gap = far;
    for (let i = 0; i < 3; i++) {
      const l = this.way.subVectors(p, from).length(); if (l > 1e-5) { const h = this.raycast(from, this.way.divideScalar(l), l); if (h) p.copy(h.point).addScaledVector(h.normal, 0.04); }
      const q = this.touch(p, far, this.near); if (!q) return far; gap = q.distance; if (gap >= r - 1e-3 || gap < 1e-5) return gap;
      from = this.held.copy(p); p.addScaledVector(this.way.subVectors(p, q.point), (r - gap) / gap); gap = r; // đẩy ra có thể lại đụng vách bên kia khe: dò thêm lượt nữa
    }
    return gap;
  }
  private held = new THREE.Vector3();
  raycast(o: THREE.Vector3, d: THREE.Vector3, far: number): Hit | null {
    this.ray.origin.copy(o); this.ray.direction.copy(d);
    let h: THREE.Intersection | null = null, of = this.bodies[0]; for (const b of this.bodies) { // chỉ thử những khối mà tia đi ngang qua trụ đứng của nó
      const x = b.at.x - o.x, z = b.at.z - o.z, t = clamp(x * d.x + z * d.z, 0, far * (d.x * d.x + d.z * d.z)), q = d.x * d.x + d.z * d.z, k = q > 1e-9 ? t / q : 0; if ((x - d.x * k) ** 2 + (z - d.z * k) ** 2 > b.R * b.R) continue; const n = this.shot(b, THREE.DoubleSide, h ? h.distance : far); if (n && (!h || n.distance < h.distance)) { h = n; of = b; }
    }
    if (!h || h.distance > far) return null;
    const n = h.face!.normal.clone();
    if (n.dot(d) > 0) n.negate();
    return { point: h.point, normal: n, distance: h.distance, earth: h.face!.a < of.built };
  }

  /** Từ `o` nhìn về hướng `d` thấy gì chắn: 0 là thoáng, 1 đất đá, 2 nhà cửa. Chỉ kể mặt ngoảnh về phía người nhìn: đứng trong lòng tường hay lòng núi nhìn ra thì mặt trong không vẽ, coi như thoáng. */
  facing(o: THREE.Vector3, d: THREE.Vector3, far: number) { this.ray.origin.copy(o); this.ray.direction.copy(d); const b = this.body(o), h = this.shot(b, THREE.FrontSide, far); return !h || h.distance > far ? 0 : h.face!.a < b.built ? 1 : 2; }

  /** Nền đất hiện ra ở nửa dưới khung hình của `cam` gần máy nhất là bao xa, tính theo hướng nhìn. Vách dựng đứng, mép đá nhìn nghiêng cạnh thì không kể; sân phẳng thì nhìn xiên mấy cũng kể, không thì lộ bãi cỏ dưới nền gạch. */
  lawn(cam: THREE.PerspectiveCamera, far: number) {
    let z = far; const h = Math.tan((cam.fov * Math.PI) / 360), o = this.ray.origin.copy(cam.position), d = this.ray.direction; for (const v of [-1, -0.55]) for (const u of [-1, -0.5, 0, 0.5, 1]) {
      d.set(u * h * cam.aspect, v * h, -1); const l = d.length(); d.divideScalar(l).applyQuaternion(cam.quaternion); this.ray.origin.copy(o); const q = this.shot(this.body(cam.position), THREE.FrontSide, far * l); if (q && q.face!.normal.y > 0.4 && -q.face!.normal.dot(d) > (q.face!.normal.y > 0.97 ? 0.02 : 0.22)) z = Math.min(z, q.distance / l);
    }
    return z;
  }
  /** Từ máy quay tới gốc cây ở (x, y, z) có phải toàn là lòng đất: mặt trong đầu tiên gặp phải nằm ngay dưới gốc. */
  private buried = (x: number, y: number, z: number) => { const o = this.ray.origin.setFromMatrixPosition(this.eye), d = this.ray.direction.set(x, y + 0.6, z).sub(o), l = d.length(); d.divideScalar(l); const h = this.shot(this.body(o), THREE.BackSide, l + 1); return !!h && h.distance > l - 2.5; };
  private eye = new THREE.Matrix4();
  /** Mặt nhìn thấy ngay dưới điểm (x, z), dò từ cao độ `top` xuống một quãng `far`: đất, đá, ngói, gờ mái, bậc thềm. Trả về cao độ, không có thì -Infinity; hướng ngửa của mặt ghi vào `n`. */
  floor(x: number, top: number, z: number, far: number, n?: THREE.Vector3) {
    const r = this.ray, D = THREE.DoubleSide; r.origin.set(x, top, z); r.direction.set(0, -1, 0);
    const B = this.body(r.origin), a = B === this.bodies[0] ? this.treads.raycastFirst(r, D, 0, far) : null; let b = this.shot(B, D, far); if (b && b.face!.a >= B.ghost) { const d = b.distance + 1e-3; r.origin.y -= d; b = this.shot(B, D, far - d); }
    const h = a && (!b || a.point.y > b.point.y) ? a : b; if (!h) return -Infinity;
    if (n) { n.copy(h.face!.normal); if (n.y < 0) n.negate(); } return h.point.y;
  }

  /** Đẩy `p` ra khỏi thân cây, chừa `r` mét: thú đi trong rừng không xuyên qua gốc cây. */
  nudge(p: THREE.Vector3, r: number) {
    const cx = Math.floor(p.x / 8), cz = Math.floor(p.z / 8), out = (x: number, z: number, m: number) => { const dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz); if (l < m && l > 1e-4) { p.x = x + (dx / l) * m; p.z = z + (dz / l) * m; } };
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of this.treeGrid.get(`${cx + i},${cz + j}`) ?? []) out(t.x, t.z, t.r * 0.16 + r);
    this.wild.trunks(p, out, r);
  }
  treeTopNear(p: THREE.Vector3) {
    const cx = Math.floor(p.x / 8), cz = Math.floor(p.z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of this.treeGrid.get(`${cx + i},${cz + j}`) ?? []) {
      if (Math.hypot(t.x - p.x, t.z - p.z) < t.r + 0.6 && p.y > t.y - 3.2 && p.y < t.y + 1.8) return t;
    }
    return null;
  }
}

/** Bản đồ công trình: mỗi ô 1 m ghi khoảng trống từ mặt đất lên tới sàn, tường hoặc mái gần nhất. */
function footprint(g: Ground, list: THREE.BufferGeometry[]) {
  const over = new Float32Array(GW * GH).fill(99), mark = (x: number, y: number, z: number) => {
    const i = Math.round(x - GX), j = Math.round(z - GZ); if (i < 0 || j < 0 || i >= GW || j >= GH) return; const k = j * GW + i, d = y - g.h[k]; if (d > -1.2) over[k] = Math.min(over[k], Math.max(0, d));
  };
  for (const q of list) {
    const p = q.getAttribute('position'), I = q.index!;
    for (let t = 0; t < I.count; t += 3) {
      const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2), ax = p.getX(a), ay = p.getY(a), az = p.getZ(a), bx = p.getX(b), by = p.getY(b), bz = p.getZ(b), cx = p.getX(c), cy = p.getY(c), cz = p.getZ(c);
      const n = Math.ceil(Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)) / 0.8) + 1;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n; mark(ax + (bx - ax) * u + (cx - ax) * v, ay + (by - ay) * u + (cy - ay) * v, az + (bz - az) * u + (cz - az) * v); }
    }
  }
  return (x: number, z: number, r: number, clear = 13) => {
    const R = Math.ceil(r), ci = Math.round(x - GX), cj = Math.round(z - GZ);
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) if (i >= 0 && j >= 0 && i < GW && j < GH && over[j * GW + i] < clear && Math.hypot(GX + i - x, GZ + j - z) <= r + 0.5) return true;
    return false;
  };
}

function merge(gs: THREE.BufferGeometry[]) {
  let v = 0, n = 0;
  for (const g of gs) { v += g.getAttribute('position').count; n += g.index!.count; }
  const pos = new Float32Array(v * 3), idx = new Uint32Array(n);
  v = n = 0;
  for (const g of gs) {
    pos.set(g.getAttribute('position').array as Float32Array, v * 3);
    const ix = g.index!.array;
    for (let i = 0; i < ix.length; i++) idx[n + i] = ix[i] + v;
    v += g.getAttribute('position').count; n += ix.length;
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(pos, 3)); o.setIndex(new THREE.BufferAttribute(idx, 1));
  return o;
}
