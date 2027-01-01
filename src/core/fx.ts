import { Gaze } from '../beast/gaze';
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { pfoamTex } from '../world/foam';
import { CLEAR_GLSL, U } from '../world/plant';
import { FEEL, type Player } from '../player/controller';
import type { Character } from '../player/character';
import { clamp, damp, mix } from './noise';
import { NOISE } from './qihand';
import { Burst, type Hue } from './burst';
import { rankOf } from '../player/regalia';
import { Spray } from './spray';
import { SUN_DIR, VIEW } from './shading';
import { seaAt } from '../world/wild/regions';

const V = THREE.Vector3;

const DX = new THREE.Vector2(1, 0), DY = new THREE.Vector2(0, 1), FLAT = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Cảnh vẽ vào một khung sáng rộng (HDR), rồi mọi thứ còn lại (loé sáng, tia nắng, nhoè theo tốc độ, chỉnh màu, đổi ra màu màn hình) gộp trong đúng một lượt cả màn hình. Loé và tia nắng tính ở khung nhỏ vì vốn đã mờ. */
export class Post {
  blur = 0; /** Trời giông tối tới đâu và chớp loé (0 tới 1). */ dark = 0; flash = 0; /** Ánh sáng tràn màn hình lúc đột phá, và màu của nó. */ gold = 0; readonly gilt = new THREE.Vector3(0.42, 0.30, 0.12); /** Sắc trời của miền đang đứng: rgb nhân vào, w kéo về đơn sắc. */ tone = new THREE.Vector4(1, 1, 1, 0); private first = true; /** Khung HDR mà cảnh được vẽ vào. */ readonly rt: THREE.WebGLRenderTarget; private low: THREE.WebGLRenderTarget; private bloom: UnrealBloomPass; private quad = new FullScreenQuad(); private rays: THREE.ShaderMaterial; private final: THREE.ShaderMaterial;
  private sun = new V(); private fwd = new V(); private full = new THREE.Vector2(1, 1); /** Mặt phủ màn hình mà chỉ lấy phần khung đang được vẽ. */ private part = new FullScreenQuad();
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, private cam: THREE.Camera) {
    const { x, y } = r.getDrawingBufferSize(new THREE.Vector2()), half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(x, y, { type: THREE.HalfFloatType, samples: 4 }); this.low = new THREE.WebGLRenderTarget(x >> 2, y >> 2, half); this.bloom = new UnrealBloomPass(new THREE.Vector2(x, y), 0.32, 0.6, 1.0);
    const sun = { value: new V() }, flat = { depthTest: false, depthWrite: false, vertexShader: FLAT };
    // tia nắng toả từ mặt trời: gom những chỗ rất sáng dọc đường về phía nắng
    this.rays = new THREE.ShaderMaterial({ ...flat, uniforms: { tHot: { value: this.bloom.renderTargetBright.texture }, uSun: sun }, fragmentShader: `uniform sampler2D tHot; uniform vec3 uSun; varying vec2 vU;
        void main(){
          vec2 sd = (uSun.xy - vU) * 0.72; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), w = 1.0; vec3 s = vec3(0.0);
          for (int i = 0; i < 18; i++) { vec2 q = vU + sd * (float(i) + j) / 18.0; s += clamp(texture2D(tHot, q).rgb - 1.05, 0.0, 2.2) * w * step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0); w *= 0.935; }
          gl_FragColor = vec4(s * vec3(1.0, 0.86, 0.66) * 0.024 * uSun.z, 1.0);
        }` });
    this.final = new THREE.ShaderMaterial({ ...flat, uniforms: { tScene: { value: this.rt.texture }, tGlow: { value: this.bloom.renderTargetsHorizontal[0].texture }, tRays: { value: this.low.texture }, uPx: { value: new THREE.Vector2() }, uPart: { value: new THREE.Vector2(1, 1) }, uBlur: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.5) }, uDim: { value: 0 }, uMood: { value: new THREE.Vector3() }, uGilt: { value: this.gilt }, uTone: { value: this.tone }, uSun: sun }, fragmentShader: `uniform sampler2D tScene, tGlow, tRays; uniform float uBlur, uDim; uniform vec2 uC, uPx, uPart; uniform vec3 uSun, uMood, uGilt; uniform vec4 uTone; varying vec2 vU;
        void main(){
          vec2 d = vU - uC; float l = length(d * vec2(1.35, 1.0)), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec3 c = texture2D(tScene, vU * uPart).rgb;
          float k = uBlur * smoothstep(0.13, 0.75, l);
          if (k > 0.004) {
            vec3 s = c; for (int i = 1; i < 9; i++) s += min(texture2D(tScene, (vU - d * ((float(i) + j - 0.5) / 9.0) * k * 0.30) * uPart).rgb, vec3(4.0));
            c = s / 9.0;
          }
          if (uMood.x > 0.002) { float q = dot(c, vec3(0.2126, 0.7152, 0.0722)), keep = smoothstep(2.2, 5.0, q); vec3 n = mix(vec3(min(q, 1.4)), min(c, vec3(1.8)), 0.45) * vec3(0.36, 0.42, 0.56); c = mix(c, n * (1.0 + uMood.y * 1.8), uMood.x * 0.86 * (1.0 - keep)); }
          { float q = dot(c, vec3(0.2126, 0.7152, 0.0722)), hot = smoothstep(1.6, 4.0, max(c.r, max(c.g, c.b))); vec3 n = mix(c, vec3(q), uTone.w) * uTone.rgb; c = mix(n, c, hot); } // chỗ tự phát sáng giữ nguyên màu
          c += texture2D(tGlow, vU).rgb * (1.0 - 0.45 * uMood.x);
          c += uMood.y * vec3(0.10, 0.12, 0.20) + uMood.z * uGilt * (0.35 + smoothstep(0.7, 0.0, length(vU - 0.5)));
          if (uSun.z > 0.003) c += 0.25 * (texture2D(tRays, vU + uPx * vec2(0.5, 1.5)).rgb + texture2D(tRays, vU + uPx * vec2(-1.5, 0.5)).rgb + texture2D(tRays, vU + uPx * vec2(-0.5, -1.5)).rgb + texture2D(tRays, vU + uPx * vec2(1.5, -0.5)).rgb);
          float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(g), c, 1.12);
          c = pow(max(c, vec3(0.0)) / 0.36, vec3(1.10)) * 0.36;
          c *= mix(vec3(0.93, 0.98, 1.07), vec3(1.05, 1.0, 0.95), smoothstep(0.05, 0.8, g));
          float v = length(vU - 0.5); c *= 1.0 - smoothstep(0.42, 0.95, v) * 0.42;
          gl_FragColor = vec4(c * (1.0 - uDim), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb += (j - 0.5) / 255.0; // rắc hạt mịn hơn một nấc màu cho trời khỏi phân dải
        }` });
  }
  resize(w: number, h: number, pr: number) { const x = Math.floor(w * pr), y = Math.floor(h * pr); this.rt.setSize(x, y); this.bloom.setSize(x, y); this.low.setSize(Math.max(1, x >> 2), Math.max(1, y >> 2)); this.final.uniforms.uPx.value.set(1 / Math.max(1, x >> 2), 1 / Math.max(1, y >> 2)); this.full.set(x, y); this.scale(1); }
  /** Vẽ cảnh nhỏ lại còn `k` phần mỗi chiều, trong một góc của khung sẵn có: không phải cấp lại bộ nhớ nên đổi lúc nào cũng không khựng. */
  scale(k: number) {
    const { x, y } = this.full, w = Math.max(1, Math.round(x * k)), h = Math.max(1, Math.round(y * k)), rt = this.rt; rt.viewport.set(0, 0, w, h); rt.scissor.set(0, 0, w, h); rt.scissorTest = true; VIEW.h = h;
    const P = this.final.uniforms.uPart.value.set(w < x ? (w - 0.5) / x : 1, h < y ? (h - 0.5) / y : 1), m = (this.part as unknown as { _mesh: THREE.Mesh })._mesh, own = m.userData.own ??= m.geometry = m.geometry.clone(), uv = own.getAttribute('uv') as THREE.BufferAttribute; uv.setXY(0, 0, 2 * P.y); uv.setXY(1, 0, 0); uv.setXY(2, 2 * P.x, 0); uv.needsUpdate = true;
  }
  private draw(m: THREE.Material, to: THREE.WebGLRenderTarget | null) { this.r.setRenderTarget(to); this.quad.material = m; this.quad.render(this.r); }
  render(dt: number, p: Player, dim: number) {
    const r = this.r, b = this.bloom, U = this.final.uniforms, want = p.boost * 0.85 + (p.dash > 0 ? 0.5 : 0) + clamp((p.speed - 24) / 34, 0, 1) * 0.55;
    this.blur = mix(this.blur, want, damp(want > this.blur ? 16 : 5, dt)); U.uBlur.value = this.blur * FEEL.blur; U.uDim.value = dim;
    this.cam.getWorldDirection(this.fwd); const a = this.fwd.dot(SUN_DIR); this.sun.copy(this.cam.position).addScaledVector(SUN_DIR, 1000).project(this.cam); (U.uSun.value as THREE.Vector3).set(this.sun.x * 0.5 + 0.5, this.sun.y * 0.5 + 0.5, a > 0.2 ? clamp((a - 0.2) / 0.5, 0, 1) * (1 - this.dark) : 0); (U.uMood.value as THREE.Vector3).set(this.dark, this.flash, this.gold);
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam); const auto = r.autoClear; r.autoClear = false; // các lượt sau phủ kín khung nên không cần xoá
    // loé sáng: lọc chỗ sáng rồi làm mờ dần qua năm cỡ nhỏ (như UnrealBloomPass, chỉ bỏ lượt cộng ngược vào cảnh)
    const hi = b.materialHighPassFilter.uniforms; hi.tDiffuse.value = this.rt.texture; hi.luminosityThreshold.value = b.threshold; r.setRenderTarget(b.renderTargetBright); this.part.material = b.materialHighPassFilter; this.part.render(r); let from = b.renderTargetBright;
    for (let i = 0; i < b.nMips; i++) { const m = b.separableBlurMaterials[i], H = b.renderTargetsHorizontal[i], W = b.renderTargetsVertical[i]; m.uniforms.colorTexture.value = from.texture; m.uniforms.direction.value = DX; this.draw(m, H); m.uniforms.colorTexture.value = H.texture; m.uniforms.direction.value = DY; this.draw(m, W); from = W; }
    const C = b.compositeMaterial.uniforms; C.bloomStrength.value = b.strength; C.bloomRadius.value = b.radius; this.draw(b.compositeMaterial, b.renderTargetsHorizontal[0]);
    if (U.uSun.value.z > 0.003 || this.first) { this.first = false; this.draw(this.rays, this.low); } // khung đầu luôn vẽ, để lần đầu ngoảnh về phía nắng khỏi khựng
    this.draw(this.final, null); r.autoClear = auto;
  }
}

/** Vệt gió sau tay: một dải lụa ngắn thuôn hai đầu, uốn lượn rồi tan. */
class Trail {
  mesh: THREE.Mesh; /** Vệt rộng gấp mấy. */ k = 1; private pts: { p: THREE.Vector3; a: number; s: number }[] = []; private wait = 0; private s = 0; private seed = Math.random() * 9;
  constructor(private n: number, private w: number, mat: THREE.Material) {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n * 2), 1));
    for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(idx); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
  }
  update(dt: number, p: THREE.Vector3, alpha: number, cam: THREE.Vector3) {
    const P = this.pts, last = P[0]?.p; if (last && last.distanceTo(p) > 12) P.length = 0;
    this.wait -= dt; if (!P.length || this.wait <= 0) { this.wait = Math.max(this.wait + 1 / 60, 0); P.unshift({ p: p.clone(), a: alpha, s: this.s }); if (P.length > this.n) P.pop(); } else { P[0].p.copy(p); P[0].a = alpha; } // mỗi 1/60 giây một điểm, nên vệt dài như nhau ở mọi tốc độ khung hình
    this.s += dt * 9; const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, al = this.mesh.geometry.getAttribute('aA') as THREE.BufferAttribute, t = new V(), s = new V(), q = new V(), o = new V();
    const at = (j: number, r: THREE.Vector3) => { const k = j / this.n, a = 0.30 * k * k, e = P[j]; return r.copy(e.p).add(o.set(Math.sin(e.s * 0.9 + this.seed), Math.sin(e.s * 0.7 + this.seed * 2 + 1.3) + 0.6, Math.cos(e.s * 0.8 + this.seed)).multiplyScalar(a)); };
    let far = 0;
    for (let i = 0; i < this.n; i++) {
      const j = Math.min(i, P.length - 1); if (i && i < P.length) far += P[i].p.distanceTo(P[i - 1].p); const k = Math.max(i / this.n, Math.min(1, far / 3.2)); // dài nhất chừng ba mét: bay nhanh thì vệt cũng không kéo thành sợi dây
      at(j, q); at(Math.min(j + 1, P.length - 1), t).negate().add(q); s.subVectors(cam, q).cross(t); if (s.lengthSq() < 1e-9) s.set(0, 1, 0); s.normalize().multiplyScalar(this.w * this.k * (0.2 + 4.2 * k * (1 - k)) * (1 - k * k));
      pos.setXYZ(i * 2, q.x + s.x, q.y + s.y, q.z + s.z); pos.setXYZ(i * 2 + 1, q.x - s.x, q.y - s.y, q.z - s.z);
      const f = P[j].a * Math.min(1, k * 7) * (1 - k) ** 2 * clamp((cam.distanceTo(q) - 1.4) / 2.2, 0, 1); al.setX(i * 2, f); al.setX(i * 2 + 1, f);
    }
    pos.needsUpdate = al.needsUpdate = true;
  }
}

/** Sóng khí lan ra: mép trước gọn và sáng, phía sau là những sợi gió kéo dài vào trong, chỗ dày chỗ mỏng. */
const RING = `varying vec2 vU; uniform vec3 uC; uniform float uK, uA, uS; ${NOISE}
  void main(){ float r = length(vU); if (r > 1.0) discard; vec2 c = vU / max(r, 1e-3); float w = nn(vec3(c * 1.6 + uS, uK * 1.5)), e = 0.93 - 0.10 * w, lip = exp(-pow((r - e) * mix(26.0, 60.0, uK), 2.0)), tail = smoothstep(e - 0.42, e, r) * step(r, e), s = pow(1.0 - abs(nn(vec3(c * 9.0 + uS, r * 1.8 - uK * 2.0)) * 2.0 - 1.0), 5.0);
    float a = (lip * (0.35 + 0.65 * w) + tail * tail * (s * 0.55 + 0.05)) * uA; if (a < 0.003) discard; gl_FragColor = vec4(mix(uC * 0.8, vec3(1.3), lip * w * 0.25) * a * 0.62, a * 0.24); }`;

export class Effects {
  private pos: Float32Array; private vel: Float32Array; private life: Float32Array; private max: Float32Array; private dat: Float32Array; private col: Float32Array; private grav: Float32Array;
  private head = 0; private N = 1100; private pts: THREE.Points; private trails: Trail[] = []; private rings: { m: THREE.Mesh; t: number; s: number }[] = [];
  private streak: THREE.LineSegments; private sp: THREE.Vector3[] = []; private alpha = 0; private tint = { value: 0 }; private hue = { value: new THREE.Color(1, 1, 1) }; private mist = 0;

  /** Nhãn quang của muôn thú. */ gaze = new Gaze(); /** Chớp, vết chém, trận đồ, cột sáng, cánh hoa. */ burst: Burst; private spray: Spray; /** Bàn chân nào đang chìm dưới mặt nước. */ private wet = [true, true];
  constructor(scene: THREE.Scene) {
    scene.add(this.gaze.mesh); this.burst = new Burst(scene); this.spray = new Spray(scene); const N = this.N; this.pos = new Float32Array(N * 3); this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.max = new Float32Array(N).fill(1); this.dat = new Float32Array(N * 2); this.col = new Float32Array(N * 3); this.grav = new Float32Array(N);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aD', new THREE.BufferAttribute(this.dat, 2)); g.setAttribute('aC', new THREE.BufferAttribute(this.col, 3));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTex: { value: pfoamTex() }, uH: { value: 800 }, uHeroV: U.uHeroV, uPress: U.uPress },
      vertexShader: `attribute vec2 aD; attribute vec3 aC; uniform float uH; varying float vA, vW; varying vec3 vC, vP; varying vec4 vR;
        void main(){ vA = aD.y; vC = aC; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; float z = max(-m.z, 0.2), r = float(gl_VertexID) * 2.399; gl_PointSize = min(aD.x * uH / z, 400.0); vW = gl_PointSize * z / uH; vP = -m.xyz; vR = vec4(cos(r), sin(r), fract(r * 0.618), fract(r * 0.371)); }`,
      // đám khói, bụi to thì mỗi đám xoay một kiểu, mép tơi ra; đám nào ở trước người thì mỏng đi để không che mất người, sát ống kính thì tan
      fragmentShader: `uniform sampler2D uTex; varying float vA, vW; varying vec3 vC, vP; varying vec4 vR; ${CLEAR_GLSL}
        void main(){
          vec2 c = gl_PointCoord - 0.5, q = vec2(vR.x * c.x - vR.y * c.y, vR.y * c.x + vR.x * c.y); float a = texture2D(uTex, q + 0.5).r * smoothstep(0.5, 0.46, length(c)), big = smoothstep(0.3, 0.5, vW);
          a *= mix(1.0, smoothstep(0.28, 0.72, texture2D(uTex, q * 0.8 + vR.zw).g) * 1.25, big); vec3 v = vP + vec3(-c.x, c.y, 0.0) * vW;
          if (v.z < uHeroV.z + 0.2) a *= mix(1.0, mix(0.08, 1.0, smoothstep(0.4, 1.1, offBody(v))) * smoothstep(0.6, 2.4, v.z), big);
          gl_FragColor = vec4(vC, a * vA); if (gl_FragColor.a < 0.003) discard;
        }`,
    }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 6; scene.add(this.pts);
    const tm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTint: this.tint, uHue: this.hue }, vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vA; uniform float uTint; uniform vec3 uHue; void main(){ gl_FragColor = vec4(mix(vec3(0.88, 0.97, 1.05), uHue * 0.85, uTint), vA); }' });
    for (const w of [0.020, 0.020]) { const t = new Trail(26, w, tm); this.trails.push(t); scene.add(t.mesh); }
    const rq = new THREE.PlaneGeometry(2, 2); for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(rq, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0 }, uA: { value: 0 }, uS: { value: 0 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: RING }));
      m.visible = false; m.renderOrder = 6; scene.add(m); this.rings.push({ m, t: 1, s: 3 });
    }
    const sg = new THREE.BufferGeometry(), n = 90; sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
    this.streak = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0xdff2ff, transparent: true, opacity: 0, depthWrite: false, fog: false })); this.streak.frustumCulled = false; scene.add(this.streak);
    for (let i = 0; i < n; i++) this.sp.push(new V(Math.random() * 36, Math.random() * 24, Math.random() * 36));
  }

  puff(p: THREE.Vector3, n: number, o: { v?: number; up?: number; size?: number; life?: number; a?: number; c?: [number, number, number]; g?: number; dir?: THREE.Vector3; /** Toả ra từ một vòng bán kính chừng này quanh chân, chỗ người đứng để trống. */ r?: number }) {
    for (let k = 0; k < n; k++) {
      const i = this.head = (this.head + 1) % this.N, a = Math.random() * 6.28, s = (o.v ?? 2) * (0.4 + Math.random() * 0.8), R = o.r ? o.r * Math.sqrt(0.3 + 0.7 * Math.random()) : 0.15;
      this.pos.set([p.x + Math.cos(a) * R, p.y + Math.random() * 0.15, p.z + Math.sin(a) * R], i * 3);
      this.vel.set([Math.cos(a) * s + (o.dir?.x ?? 0), (o.up ?? 0.6) * Math.random(), Math.sin(a) * s + (o.dir?.z ?? 0)], i * 3);
      this.life[i] = 1; this.max[i] = (o.life ?? 0.8) * (0.6 + Math.random() * 0.7); this.dat[i * 2] = (o.size ?? 0.5) * (0.6 + Math.random() * 0.8); this.dat[i * 2 + 1] = 0; this.grav[i] = o.g ?? 0;
      this.col.set(o.c ?? [0.56, 0.54, 0.49], i * 3); (this.pts.userData.a ??= new Float32Array(this.N))[i] = o.a ?? 0.3;
    }
  }
  /** Giọt nước văng lên rồi rơi. */
  private drops(p: THREE.Vector3, v: THREE.Vector3, n: number, up: number) { this.puff(p.clone().setY(0.05), n, { v: 1.9, up, size: 0.017, a: 0.8, c: [0.95, 1.0, 1.02], g: 13, life: 0.55, dir: v.clone().multiplyScalar(0.32) }); }
  /** Nước tung lên khi vật khổng lồ ra vào mặt biển: `r` là nửa bề ngang chỗ nước vỡ, `h` là tia cao mấy mét. */
  splash(p: THREE.Vector3, r: number, h: number, n = 9) { this.spray.burst(p, r, h, n); if (n < 4) return; const y = Math.max(seaAt(p.x, p.z) + 0.1, p.y); this.puff(p.clone().setY(y), 26, { v: 2 + r, up: h * 1.2, size: 0.10 + h * 0.012, a: 0.75, c: [0.95, 1, 1.02], g: 13, life: 1.5, r }); this.puff(p.clone().setY(y), 16, { v: 1.5 + r * 0.7, up: h * 0.45, size: 1.1 + h * 0.13, a: 0.30, c: [0.88, 0.95, 0.98], life: 1.7, r }); }
  /** Một hạt sáng nhỏ bay theo vận tốc cho trước. */
  mote(p: THREE.Vector3, v: THREE.Vector3, size: number, life: number, c?: number[]) { // có màu riêng thì là đốm linh khí: nhỏ gọn, không nở ra như khói
    const i = this.head = (this.head + 1) % this.N; this.pos.set([p.x, p.y, p.z], i * 3); this.vel.set([v.x, v.y, v.z], i * 3); this.life[i] = 1; this.max[i] = life; this.dat[i * 2] = size; this.dat[i * 2 + 1] = 0; this.grav[i] = c ? 1e-4 : 0; this.col.set(c ?? [1.0, 1.25, 1.35], i * 3); (this.pts.userData.a ??= new Float32Array(this.N))[i] = 0.8;
  }
  ring(p: THREE.Vector3, size: number, normal?: THREE.Vector3, gold: boolean | Hue = false) {
    const r = this.rings.find(q => q.t >= 1) ?? this.rings[0]; r.t = 0; r.s = size; r.m.visible = true; { const u = (r.m.material as THREE.ShaderMaterial).uniforms; u.uS.value = Math.random() * 60; u.uC.value.setRGB(...(Array.isArray(gold) ? gold : gold ? [1.9, 1.25, 0.45] : [0.79, 0.92, 1]) as [number, number, number]); } r.m.position.copy(p); r.m.lookAt(p.clone().add(normal ?? new V(0, 1, 0)));
  }

  onEvent(e: string, p: Player) {
    const f = p.pos.clone().setY(p.pos.y + 0.08), back = p.vel.clone().multiplyScalar(-0.06), leaf: [number, number, number] = [0.20, 0.32, 0.08], w: [number, number, number] = [0.9, 0.97, 1.0], R = rankOf(p.gift.rank), qi: Hue | false = R.tint ? R.qi : false;
    if (e === 'step') this.puff(f, p.sprint > 0.5 ? 3 : 1, { v: 0.7, size: 0.5, a: 0.09, life: 0.6 });
    // trên biển thì không có bụi: đáp xuống hay đạp nước nhảy lên đều tung nước (nước dưới chân lúc chạy ở `update`)
    if (p.onWater || (p.mode !== 'ground' && p.pos.y < 0.8 && p.pos.y > -3 && p.world.ground.height(p.pos.x, p.pos.z) < -0.4)) { const k = ({ land: 1, jump: 0.75, vault: 0.75, leap: 1.5 } as Record<string, number>)[e]; if (k) { this.spray.plunge(p.pos, p.vel, k); this.drops(p.pos, p.vel, 26 * k, 5.5); } if (!['leap', 'dash', 'soar', 'mount'].includes(e) && !e.startsWith('air')) return; }
    if (e === 'land') this.puff(f, 12, { v: 2.8, size: 0.75, a: 0.13, r: 0.45 });
    if (e === 'hardland') { this.puff(f, 34, { v: 5.5, size: 1.1, a: 0.2, life: 1.1, r: 0.9 }); this.ring(f, 4.5); }
    if (e === 'jump' || e === 'eave' || e === 'vault' || e === 'kick') this.puff(f, 8, { v: 1.8, size: 0.6, a: 0.12 });
    if (e.startsWith('air')) { this.ring(f, 1.8 + p.jumps * 0.7, undefined, qi); this.puff(f, 8, { v: 2.2, size: 0.6, a: 0.28, c: w, life: 0.6 }); }
    if (e === 'tree') { this.puff(f, 30, { v: 3, up: 3, size: 0.17, a: 0.95, c: leaf, g: 3.4, life: 1.7 }); this.ring(f, 2.4); }
    if (e === 'dash') this.ring(p.pos.clone().setY(p.pos.y + 0.9).addScaledVector(p.dashDir, 2.2), 1.5, p.dashDir, qi);
    if (e === 'mount') { this.ring(f, 3.2); this.puff(f, 12, { v: 2.6, size: 0.7, a: 0.2, c: w, life: 0.7 }); }
    if (e === 'soar') { this.ring(f, 3.6, undefined, qi); this.puff(f, 16, { v: 2.8, size: 0.8, a: 0.22, c: w, life: 0.9 }); }
    if (e === 'leap') { const k = p.gift.leap, au = k > 1 && qi; this.ring(f, 6.5 * k, undefined, au); this.ring(f, 3.8 * k, undefined, au); if (au) { this.ring(f, 13, undefined, au); for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, s = 2 + Math.random() * 5; this.mote(f, new V(Math.cos(a) * s + p.vel.x * 0.5, p.vel.y * Math.random() * 0.9, Math.sin(a) * s + p.vel.z * 0.5), 0.17, 1.2, au); } } this.puff(f, 44, { v: 6.5, up: 2, size: 1.2, a: 0.34, life: 1.1, dir: back }); }
  }

  update(dt: number, p: Player, ch: Character, cam: THREE.PerspectiveCamera, h: number) {
    this.gaze.update(dt, cam.position);
    this.burst.update(dt, cam); (this.pts.material as THREE.ShaderMaterial).uniforms.uH.value = h / (2 * Math.tan((cam.fov * Math.PI) / 360));
    const al = this.pts.userData.a as Float32Array | undefined;
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) { this.dat[i * 2 + 1] = 0; continue; }
      this.life[i] -= dt / this.max[i]; const d = 1 - (this.grav[i] ? 0.6 : 2.6) * dt, j = i * 3;
      this.vel[j] *= d; this.vel[j + 1] = this.vel[j + 1] * d - this.grav[i] * dt; this.vel[j + 2] *= d;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      if (!this.grav[i]) this.dat[i * 2] += dt * 0.9;
      const l = Math.max(0, this.life[i]); this.dat[i * 2 + 1] = (al ? al[i] : 0.3) * Math.min(1, l * 1.8) * Math.min(1, (1 - l) * 9);
    }
    if (p.onWater) [ch.fL, ch.fR].forEach((o, i) => { const at = o.getWorldPosition(new V()), dip = at.y < 0.17; if (dip && !this.wet[i] && p.speed > 3 && this.spray.calm) { this.spray.step(at, p.vel, i ? -1 : 1); this.drops(at, p.vel, 10, 3.6); } this.wet[i] = dip; }); else this.wet.fill(true); this.spray.update(dt, cam);
    const g = this.pts.geometry; g.getAttribute('position').needsUpdate = g.getAttribute('aD').needsUpdate = g.getAttribute('aC').needsUpdate = true;
    const q = new V(), fly = p.mode === 'ground' ? 0 : clamp((p.speed - 13) / 22, 0, 1) * 0.26 + p.boost * 0.2; { const R = rankOf(p.gift.rank); this.tint.value = R.tint; this.hue.value.setRGB(...R.qi); for (const t of this.trails) t.k = 1 + p.gift.rank * 0.45; } this.alpha = mix(this.alpha, fly, damp(6, dt));
    // ngự không: mây nhẹ tụ dưới chân lúc lơ lửng, đốm vàng rơi lại phía sau lúc bay nhanh
    if (p.mode === 'fly' && (this.mist -= dt) < 0) { this.mist = 0.07; const s = clamp(p.speed / 24, 0, 1), a = Math.random() * 6.28; if (s < 0.9) this.puff(p.pos.clone().add(q.set(Math.cos(a) * 0.45, -0.12, Math.sin(a) * 0.45)), 1, { v: 0.35, up: 0.1, size: 0.55, a: 0.20 * (1 - s), c: [0.95, 0.98, 1.02], life: 1.3, dir: p.vel.clone().multiplyScalar(0.55) }); if (s > 0.5) this.mote(p.pos.clone().add(q.set(Math.cos(a) * 0.5, 0.7 + Math.sin(a) * 0.5, 0)), p.vel.clone().multiplyScalar(0.25).add(q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)), 0.07, 0.8, rankOf(p.gift.rank).qi); }
    this.trails[0].update(dt, ch.handL.getWorldPosition(q), this.alpha, cam.position); this.trails[1].update(dt, ch.handR.getWorldPosition(q), this.alpha, cam.position);
    for (const r of this.rings) if (r.t < 1) { r.t += dt / 0.5; const k = 1 - (1 - Math.min(1, r.t)) ** 3; r.m.scale.setScalar(0.3 + r.s * k); const u = (r.m.material as THREE.ShaderMaterial).uniforms; u.uK.value = Math.min(1, r.t); u.uA.value = (1 - r.t) * clamp((cam.position.distanceTo(r.m.position) - 1.5) / 4, 0, 1); if (r.t >= 1) r.m.visible = false; }
    const a = this.streak.geometry.getAttribute('position') as THREE.BufferAttribute, len = p.vel.clone().multiplyScalar(0.035), W = [36, 24, 36], c = cam.position.toArray();
    this.sp.forEach((s, i) => { const o = s.toArray(), r = o.map((x, k) => c[k] - W[k] / 2 + ((((x - c[k] + W[k] / 2) % W[k]) + W[k]) % W[k])); a.setXYZ(i * 2, r[0], r[1], r[2]); a.setXYZ(i * 2 + 1, r[0] + len.x, r[1] + len.y, r[2] + len.z); });
    a.needsUpdate = true; (this.streak.material as THREE.LineBasicMaterial).opacity = clamp((p.speed - 20) / 26, 0, 1) * 0.26;
  }
}
