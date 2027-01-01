import * as THREE from 'three';
import { NOISE_GLSL, LEAF_LIGHT, MIP_GLSL, FLORA_SIZE, U, farLit, treeDepth, treeMaterial } from './plant';
import type { TreeGeo } from './trees';
import { clamp, sstep } from '../core/noise';

const V = THREE.Vector3;
/** Tầm vẽ: gần = đủ lá, vừa = bớt lá, xa = ảnh chụp sẵn quay theo hướng nhìn. */
export const REACH = { near: 34, mid: 118, cast: 78 };
const FR = 6, PX = 128; // 6 × 6 hướng chụp, mỗi ảnh 128 điểm

export interface Spot { kind: number; x: number; y: number; z: number; s: number; yaw: number; tilt: number; tint: THREE.Color; /** Hướng ngửa của mặt đất dưới gốc; dây leo treo trên tường thì không có. */ up?: THREE.Vector3 }
interface Tree { tag?: string; m: Float32Array; up?: THREE.Vector3; c: THREE.Vector3; r: number; t: [number, number, number]; cs: number; sn: number }
/** Cây của một đảo hay một miền ngoài khơi: cả nhóm khuất hay ở quá xa thì bỏ qua một lượt. `l`: danh sách theo loài. */
interface Grove { c: THREE.Vector3; r: number; l: Tree[][]; n: number; d: number; see: boolean }
interface Kind { geo: TreeGeo; /** Số cây trồng thêm. */ more: number; list: Tree[]; room: number; lod: THREE.InstancedMesh[]; cast: THREE.InstancedMesh; n: [number, number, number]; cy: number; R: number }

/** Cây còn chỗ để trồng thêm lúc đang chơi, cho mỗi loài. */
export type Spare = (kind: number) => number;
export class Forest {
  group = new THREE.Group(); kinds: Kind[] = []; private groves = new Map<string, Grove>();
  private far!: THREE.Mesh; private fp!: Float32Array; private fq!: Float32Array; private ft!: Float32Array; private last = new V(1e9, 0, 0);
  private frustum = new THREE.Frustum(); private pv = new THREE.Matrix4(); private ball = new THREE.Sphere();
  private col = new THREE.WebGLArrayRenderTarget(1, 1, 1); private nor = new THREE.WebGLArrayRenderTarget(1, 1, 1);

  constructor(geos: TreeGeo[], spots: Spot[], private spare: Spare = () => 0) {
    const mat = treeMaterial(), dep = treeDepth();
    this.kinds = geos.map((geo, k) => {
      const mine = spots.filter(s => s.kind === k), n = Math.max(1, mine.length + spare(k)), bs = geo.near.boundingSphere!;
      const mk = (g: THREE.BufferGeometry, shadow: boolean) => {
        const own = g.clone(), f = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); f.setUsage(THREE.DynamicDrawUsage); own.setAttribute('aI', f);
        const o = new THREE.InstancedMesh(own, mat, n); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.count = 0; o.frustumCulled = false; o.customDepthMaterial = dep; o.castShadow = shadow; o.receiveShadow = true; if (shadow) o.layers.set(1); this.group.add(o); return o;
      };
      const list = mine.map(s => this.tree(s, bs));
      return { geo, list, more: 0, room: n, lod: [mk(geo.near, false), mk(geo.mid, false)], cast: mk(geo.mid, true), n: [0, 0, 0] as [number, number, number], cy: bs.center.y, R: bs.radius };
    });
  }

  private tree(s: Spot, bs: THREE.Sphere): Tree {
    const e = new THREE.Euler(Math.cos(s.yaw * 7) * s.tilt, s.yaw, Math.sin(s.yaw * 5) * s.tilt, 'YXZ'), M = new THREE.Matrix4().compose(new V(s.x, s.y, s.z), new THREE.Quaternion().setFromEuler(e), new V(s.s, s.s, s.s));
    return { m: new Float32Array(M.elements), up: s.up, c: bs.center.clone().applyMatrix4(M), r: bs.radius * s.s, t: [s.tint.r, s.tint.g, s.tint.b], cs: Math.cos(s.yaw), sn: Math.sin(s.yaw) };
  }
  /** Trồng thêm một nhóm cây tên `tag` (rừng ở miền xa, đảo nhỏ); hết chỗ thì thôi. `clear`: nhổ cả nhóm; `shift`: dời cả nhóm. */
  plant(tag: string, spots: Spot[]) {
    this.clear(tag); const g: Grove = { c: new V(), r: 0, l: this.kinds.map(() => []), n: 0, d: 0, see: false }, box = new THREE.Box3();
    for (const s of spots) { const k = this.kinds[s.kind]; if (k.list.length + k.more >= k.room) continue; const t = this.tree(s, k.geo.near.boundingSphere!); k.more++; g.n++; g.l[s.kind].push(t); box.expandByPoint(t.c); }
    if (!g.n) return; box.getCenter(g.c); for (const l of g.l) for (const t of l) g.r = Math.max(g.r, t.c.distanceTo(g.c) + t.r); this.groves.set(tag, g); this.last.set(1e9, 0, 0);
  }
  clear(tag: string) { const g = this.groves.get(tag); if (!g) return; g.l.forEach((l, k) => { this.kinds[k].more -= l.length; }); this.groves.delete(tag); this.last.set(1e9, 0, 0); }
  shift(tag: string, x: number, z: number) { const g = this.groves.get(tag); if (!g) return; g.c.x += x; g.c.z += z; for (const l of g.l) for (const t of l) { t.m[12] += x; t.m[14] += z; t.c.x += x; t.c.z += z; } this.last.set(1e9, 0, 0); }

  /** Chụp từng loài từ 36 hướng vào một xấp ảnh, dùng cho cây ở xa. */
  bake(r: THREE.WebGLRenderer) {
    const L = this.kinds.length, S = FR * PX, opt = { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true } as const;
    this.col = new THREE.WebGLArrayRenderTarget(S, S, L, { ...opt }); this.nor = new THREE.WebGLArrayRenderTarget(S, S, L, { ...opt });
    for (const t of [this.col, this.nor]) { t.texture.anisotropy = 4; t.texture.colorSpace = THREE.NoColorSpace; }
    const big = new THREE.WebGLRenderTarget(S * 2, S * 2, { depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100), sc = new THREE.Scene();
    const shot = (n: boolean) => new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uFlora: U.uFlora, uBark: U.uBark }, defines: n ? { NOR: 1 } : {},
      vertexShader: 'attribute vec3 aL; varying vec3 vL, vN; varying vec2 vT; void main(){ vL = aL; vT = uv; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uFlora; uniform highp sampler2DArray uBark; varying vec3 vL, vN; varying vec2 vT; ${MIP_GLSL}
        void main(){ vec3 c; if (vL.y > 1.5) c = texture(uBark, vec3(vT, floor(vL.y - 1.5))).rgb; else { vec4 t = texture2D(uFlora, vT); if (t.a * mipBoost(vT, vec2(${FLORA_SIZE.x.toFixed(1)}, ${FLORA_SIZE.y.toFixed(1)})) < 0.42) discard; c = t.rgb; }
        #ifdef NOR
          gl_FragColor = vec4(normalize(vN) * 0.5 + 0.5, vL.x);
        #else
          gl_FragColor = vec4(sqrt(max(c, vec3(0.002))), 1.0);
        #endif
        }`,
    });
    const mats = [shot(false), shot(true)], old = r.getRenderTarget(), oc = r.getClearColor(new THREE.Color()), oa = r.getClearAlpha(), au = r.autoClear, sh = r.shadowMap.enabled; r.shadowMap.enabled = false;
    const copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: big.texture } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform sampler2D t; varying vec2 u; void main(){ vec2 e = vec2(${(0.5 / (S * 2)).toFixed(8)}); vec4 s = vec4(0.0), q; 
      for (int i = 0; i < 4; i++) { q = texture2D(t, u + e * vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0)); s += q * step(0.004, q.r + q.g + q.b); } gl_FragColor = s * 0.25; }` })), cs = new THREE.Scene(); cs.add(copy);
    r.setClearColor(0, 0); r.autoClear = false;
    this.kinds.forEach((k, layer) => {
      const b = k.geo.near.boundingSphere!, o = new THREE.Mesh(k.geo.near, mats[0]); o.frustumCulled = false; sc.add(o); cam.left = cam.bottom = -b.radius; cam.right = cam.top = b.radius; cam.far = b.radius * 4; cam.updateProjectionMatrix();
      for (const pass of [0, 1]) {
        o.material = mats[pass]; r.setRenderTarget(big); r.clear();
        for (let j = 0; j < FR; j++) for (let i = 0; i < FR; i++) {
          const d = hemi(i / (FR - 1), j / (FR - 1)); cam.up.set(0, d.y > 0.999 ? 0 : 1, d.y > 0.999 ? -1 : 0); cam.position.copy(b.center).addScaledVector(d, b.radius * 2); cam.lookAt(b.center);
          big.viewport.set(i * PX * 2, j * PX * 2, PX * 2, PX * 2); big.scissor.copy(big.viewport); big.scissorTest = true; r.setRenderTarget(big); r.render(sc, cam);
        }
        big.scissorTest = false; big.viewport.set(0, 0, S * 2, S * 2); r.setRenderTarget(pass ? this.nor : this.col, layer); r.clear(); r.render(cs, cam);
      }
      sc.remove(o);
    });
    r.setRenderTarget(old); r.setClearColor(oc, oa); r.autoClear = au; r.shadowMap.enabled = sh; big.dispose(); mats.forEach(m => m.dispose());

    const N = this.kinds.reduce((s, k) => s + k.room, 0), g = new THREE.InstancedBufferGeometry(); this.fp = new Float32Array(N * 4); this.fq = new Float32Array(N * 4); this.ft = new Float32Array(N * 3);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, a, w] of [['aP', this.fp, 4], ['aQ', this.fq, 4], ['aT', this.ft, 3]] as const) { const b = new THREE.InstancedBufferAttribute(a, w); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); } g.instanceCount = 0;
    this.far = new THREE.Mesh(g, this.farMaterial()); this.far.frustumCulled = false; this.far.receiveShadow = true; this.group.add(this.far);
  }

  private farMaterial() {
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9, alphaTest: 0.4 }); m.alphaToCoverage = true;
    m.onBeforeCompile = (s: any) => {
      Object.assign(s.uniforms, { uImp: { value: this.col.texture }, uImpN: { value: this.nor.texture } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aP, aQ; attribute vec3 aT; varying vec4 vA, vB; varying vec3 vW3, vTn; varying vec2 vR; flat varying float vLy; varying float vF;
        const float FR = ${FR.toFixed(1)};
        vec3 hemi(vec2 u){ vec2 e = u * 2.0 - 1.0, p = vec2(e.x + e.y, e.x - e.y) * 0.5; return normalize(vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y)); }
        void basis(vec3 d, out vec3 r, out vec3 u){ vec3 f = d.y > 0.999 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0); r = normalize(cross(f, d)); u = cross(d, r); }
        vec2 onto(vec2 f, vec3 c, vec3 p){ vec3 d = hemi(f / (FR - 1.0)), r, u; basis(d, r, u); vec3 k = p - c, h = c - k * dot(c, d) / dot(k, d); return vec2(dot(h, r), dot(h, u)) * 0.5 + 0.5; }`)
        .replace('#include <project_vertex>', `
          mat3 yaw = mat3(aQ.x, 0.0, -aQ.y, 0.0, 1.0, 0.0, aQ.y, 0.0, aQ.x);
          vec3 cl = (cameraPosition - aP.xyz) * yaw / aP.w, D = normalize(vec3(cl.x, max(cl.y, 0.0), cl.z)), R, Q; basis(normalize(cl), R, Q);
          vec3 lp = R * position.x + Q * position.y; vec2 e = D.xz / (abs(D.x) + D.y + abs(D.z)); vec2 f = (vec2(e.x + e.y, e.x - e.y) * 0.5 + 0.5) * (FR - 1.0), c0 = min(floor(f), FR - 2.0), t = f - c0;
          vec2 fa = t.x + t.y < 1.0 ? c0 : c0 + 1.0, fb = c0 + vec2(1.0, 0.0), fc = c0 + vec2(0.0, 1.0);
          vW3 = t.x + t.y < 1.0 ? vec3(1.0 - t.x - t.y, t.x, t.y) : vec3(t.x + t.y - 1.0, 1.0 - t.y, 1.0 - t.x); vW3 *= vW3; vW3 /= vW3.x + vW3.y + vW3.z;
          vA = vec4(onto(fa, cl, lp), fa); vB = vec4(onto(fb, cl, lp), fb); vR = onto(fc, cl, lp); vTn = aT; vLy = aQ.z; vF = aQ.w;
          vec4 wPos = vec4(aP.xyz + yaw * lp * aP.w, 1.0); vec4 mvPosition = viewMatrix * wPos; gl_Position = projectionMatrix * mvPosition;`)
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = wPos; worldPosition.xyz += vec3(0.608, 0.585, 0.538) * aP.w * 0.8;')
        .replace('void main() {', 'varying vec2 vYaw; varying vec2 vC;\nvoid main() {\nvYaw = aQ.xy;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvC = fc;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform highp sampler2DArray uImp, uImpN; varying vec4 vA, vB; varying vec3 vW3, vTn; varying vec2 vR, vYaw, vC; flat varying float vLy; varying float vF; vec3 impN;
        ${NOISE_GLSL} float inb(vec2 u){ vec2 a = step(vec2(0.004), u) * step(u, vec2(0.996)); return a.x * a.y; }`)
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LEAF_LIGHT)
        .replace('#include <map_fragment>', `
          float dn = ign(gl_FragCoord.xy); if (vF >= 0.0 ? dn >= vF : dn < 1.0 + vF) discard;
          vec3 ua = vec3((vA.zw + vA.xy) / ${FR.toFixed(1)}, vLy), ub = vec3((vB.zw + vB.xy) / ${FR.toFixed(1)}, vLy), uc = vec3((vC + vR) / ${FR.toFixed(1)}, vLy);
          vec2 qx = dFdx(vA.xy) / ${FR.toFixed(1)}, qy = dFdy(vA.xy) / ${FR.toFixed(1)}; vec3 w3 = vW3 * vec3(inb(vA.xy), inb(vB.xy), inb(vR));
          vec4 a = textureGrad(uImp, ua, qx, qy), b = textureGrad(uImp, ub, qx, qy), c = textureGrad(uImp, uc, qx, qy);
          float al = dot(w3, vec3(a.a, b.a, c.a)); if (al < 0.03) discard; vec3 wa = w3 / al;
          vec3 cc = a.rgb * wa.x + b.rgb * wa.y + c.rgb * wa.z; diffuseColor.rgb = cc * cc * vTn; 
          float mp = max(0.0, 0.5 * log2(max(dot(qx, qx), dot(qy, qy)) * ${(FR * PX * FR * PX).toFixed(1)})); diffuseColor.a = al * (1.0 + mp * 0.3);
          vec4 n4 = textureGrad(uImpN, ua, qx, qy) * wa.x + textureGrad(uImpN, ub, qx, qy) * wa.y + textureGrad(uImpN, uc, qx, qy) * wa.z; vec3 ln = n4.xyz * 2.0 - 1.0; impN = vec3(vYaw.x * ln.x + vYaw.y * ln.z, ln.y, -vYaw.y * ln.x + vYaw.x * ln.z); lfAO = n4.a * 0.88;
          lfGlow = diffuseColor.rgb * mix(vec3(1.0), diffuseColor.rgb / max(max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), 0.05), 0.55) * 1.1;`)
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize((viewMatrix * vec4(impN, 0.0)).xyz); vec3 nonPerturbedNormal = normal;');
      farLit(s); s.fragmentShader = s.fragmentShader.replace('sunNow = directLight.color;', 'directLight.color *= 0.8; sunNow = directLight.color;');
    };
    m.customProgramCacheKey = () => 'cay-xa'; return m;
  }

  /** Chọn mức chi tiết cho từng cây theo khoảng cách và khung nhìn. Máy quay nằm trong lòng đất đá (`sunk`) thì cây mọc trên chính khối đá ấy ẩn đi, khỏi lơ lửng giữa trời; `buried` cho biết từ máy tới gốc cây toàn là lòng đất. */
  update(cam: THREE.PerspectiveCamera, sunk = 0, buried: (x: number, y: number, z: number) => boolean = () => false) {
    this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pv);
    const p = cam.position, zoom = clamp(Math.tan((58 * Math.PI) / 360) / Math.tan((cam.fov * Math.PI) / 360), 0.7, 2.5), D0 = REACH.near * zoom, D1 = REACH.mid * zoom; let f = 0, layer = 0;
    const groves = [...this.groves.values()]; for (const g of groves) { this.ball.center.copy(g.c); this.ball.radius = g.r; g.see = this.frustum.intersectsSphere(this.ball); g.d = Math.max(0, p.distanceTo(g.c) - g.r); }
    for (const k of this.kinds) {
      const n = [0, 0], put = (l: number, t: Tree, fade: number) => {
        const o = k.lod[l], i = n[l]++; (o.instanceMatrix.array as Float32Array).set(t.m, i * 16); const a = o.geometry.getAttribute('aI').array as Float32Array; a[i * 4] = t.t[0]; a[i * 4 + 1] = t.t[1]; a[i * 4 + 2] = t.t[2]; a[i * 4 + 3] = fade;
      };
      const all = (list: Tree[]) => { for (const t of list) {
        this.ball.center.copy(t.c); this.ball.radius = t.r * 1.08; if (!this.frustum.intersectsSphere(this.ball)) continue;
        const d = p.distanceTo(t.c), a = sstep(D0, D0 + 9, d), b = sstep(D1, D1 + 22, d); let see = 1.001;
        if (sunk > 0.01 && t.up && d < 60) { const [x, y, z] = t.m.subarray(12, 15); if ((p.x - x) * t.up.x + (p.y - y) * t.up.y + (p.z - z) * t.up.z < 0 && buried(x, y, z)) see -= sunk; if (see < 0.03 || (a > 0 && see < 0.5)) continue; }
        if (a < 1) put(0, t, Math.min(see, 1.001 - a));
        if (a > 0 && b < 1) put(1, t, a < 1 ? -a : 1.001 - b);
        if (b > 0) {
          const i = f * 4; this.fp[i] = t.c.x; this.fp[i + 1] = t.c.y; this.fp[i + 2] = t.c.z; this.fp[i + 3] = t.r; this.fq[i] = t.cs; this.fq[i + 1] = t.sn; this.fq[i + 2] = layer; this.fq[i + 3] = b < 1 ? -b : 1.001;
          this.ft[f * 3] = t.t[0]; this.ft[f * 3 + 1] = t.t[1]; this.ft[f * 3 + 2] = t.t[2]; f++;
        }
      } }; all(k.list);
      // đảo ở rất xa thì cây chỉ còn vài điểm ảnh: bớt dần từng cây
      for (const g of groves) { const l = g.l[layer]; if (!g.see || !l.length) continue; const m = Math.ceil(l.length * (1 - 0.72 * sstep(700, 2200, g.d))); all(m < l.length ? l.slice(0, m) : l); }
      k.lod.forEach((o, l) => push(o, n[l])); layer++;
    }
    if (this.far) { const g = this.far.geometry as THREE.InstancedBufferGeometry; g.instanceCount = f; this.far.visible = f > 0; for (const [n, w] of [['aP', 4], ['aQ', 4], ['aT', 3]] as const) { const a = g.getAttribute(n) as THREE.InstancedBufferAttribute; a.clearUpdateRanges(); a.addUpdateRange(0, f * w); a.needsUpdate = true; } }
  }
  /** Cây đổ bóng quanh `p`; bỏ trống `p` thì lấy cả đảo (dùng khi chụp bóng tầm xa). */
  shadows(p?: THREE.Vector3) {
    if (p) { if (this.last.distanceTo(p) < 5) return; this.last.copy(p); } else this.last.set(1e9, 0, 0); let layer = 0;
    for (const k of this.kinds) {
      let n = 0; const a = k.cast.instanceMatrix.array as Float32Array;
      const all = (list: Tree[]) => { for (const t of list) { if (p) { const dx = t.c.x - p.x, dy = t.c.y - p.y, dz = t.c.z - p.z, s = dx * 0.608 + dy * 0.585 + dz * 0.538; if (dx * dx + dy * dy + dz * dz - s * s > REACH.cast * REACH.cast) continue; } a.set(t.m, n++ * 16); } }; all(k.list); for (const g of this.groves.values()) if (!p || p.distanceTo(g.c) < g.r + 400) all(g.l[layer]); layer++;
      push(k.cast, n);
    }
  }
  get stats() { return { near: this.kinds.map(k => k.lod[0].count), mid: this.kinds.map(k => k.lod[1].count), far: (this.far?.geometry as THREE.InstancedBufferGeometry)?.instanceCount, cast: this.kinds.map(k => k.cast.count) }; }
}

function push(o: THREE.InstancedMesh, n: number) {
  o.count = n; o.visible = n > 0; const m = o.instanceMatrix, a = o.geometry.getAttribute('aI') as THREE.InstancedBufferAttribute;
  m.clearUpdateRanges(); m.addUpdateRange(0, n * 16); m.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true;
}
function hemi(u: number, v: number) { const x = u * 2 - 1, y = v * 2 - 1, a = (x + y) / 2, b = (x - y) / 2; return new V(a, 1 - Math.abs(a) - Math.abs(b), b).normalize(); }
