import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = THREE.Vector3;
export type MatName = 'timber' | 'column' | 'wall' | 'stone' | 'pave' | 'roof' | 'glaze' | 'under' | 'teal' | 'ridge' | 'door' | 'painted' | 'relief' | 'sign' | 'bronze' | 'gold' | 'statue' | 'lantern' | 'lamp' | 'rope' | 'stair' | 'steel' | 'rune';
/** Khoảng cách hai hàng ngói ống, khớp với ảnh ngói. */
const ROW = 0.3625;

/** Ống có bán kính thay đổi dọc theo đường gãy. Dùng cho gờ mái, thân cây, tay chân. */
export function taperTube(pts: THREE.Vector3[], radii: number[], seg = 6, squash = 1) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const t = new V(), a = new V(), b = new V(), ref = new V();
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    t.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize();
    ref.set(0, 1, 0); if (Math.abs(t.y) > 0.92) ref.set(0, 0, 1);
    a.crossVectors(ref, t).normalize(); b.crossVectors(t, a);
    if (i) len += pts[i].distanceTo(pts[i - 1]);
    for (let s = 0; s <= seg; s++) {
      const an = (s / seg) * Math.PI * 2, c = Math.cos(an) * radii[i], d = Math.sin(an) * radii[i] * squash;
      pos.push(pts[i].x + a.x * c + b.x * d, pts[i].y + a.y * c + b.y * d, pts[i].z + a.z * c + b.z * d);
      uv.push(s / seg, len);
    }
  }
  const w = seg + 1;
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < seg; s++) {
    const p = i * w + s;
    idx.push(p, p + 1, p + w, p + 1, p + w + 1, p + w);
  }
  for (const [ring, flip] of [[0, true], [pts.length - 1, false]] as [number, boolean][]) {
    const c = pos.length / 3;
    pos.push(pts[ring].x, pts[ring].y, pts[ring].z); uv.push(0, 0);
    for (let s = 0; s < seg; s++) flip ? idx.push(c, ring * w + s + 1, ring * w + s) : idx.push(c, ring * w + s, ring * w + s + 1);
  }
  return finish(pos, uv, idx);
}
export function finish(pos: number[], uv: number[], idx: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Gom hình khối theo vật liệu để cả đảo chỉ tốn khoảng chục lệnh vẽ. */
export class Builder {
  buckets = new Map<MatName, THREE.BufferGeometry[]>();
  colliders: THREE.BufferGeometry[] = [];
  /** Mặt nhìn thấy mà khối va chạm không có: gờ mái, bậc thềm, lưng ngói ống. Chỉ để đặt bàn chân và đỡ vạt áo. */
  treads: THREE.BufferGeometry[] = [];
  /** Tấm va chạm vô hình (dốc phẳng dưới bậc thềm): người lướt trên đó cho êm, còn bàn chân thì không đặt lên. */
  ghosts = new Set<THREE.BufferGeometry>();
  /** Nền để gieo rừng, khi muốn khác với khối va chạm thật: bỏ các khối trong `hide`, thêm các khối trong `plot`. */
  sow = { hide: new Set<THREE.BufferGeometry>(), plot: [] as THREE.BufferGeometry[] };
  private stack = [new THREE.Matrix4()];
  /** Ngói ống, đầu ngói, đòn tay: hình nhỏ, gom theo ô 48 m để ở xa thì khỏi vẽ. */
  private fine = new Map<string, THREE.BufferGeometry[]>();
  /** Loại ngói đang lợp: ngói xám hay ngói lưu ly. */
  tile: 'roof' | 'glaze' = 'roof';
  private get trim(): MatName { return this.tile === 'glaze' ? 'teal' : 'ridge'; }

  at(x: number, y: number, z: number, ry: number, fn: () => void) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z)));
    fn();
    this.stack.pop();
  }
  add(mat: MatName, g: THREE.BufferGeometry, collide = true, visible = true) {
    g.applyMatrix4(this.stack[this.stack.length - 1]);
    if (visible) { if (!this.buckets.has(mat)) this.buckets.set(mat, []); this.buckets.get(mat)!.push(g); }
    if (collide) { this.colliders.push(g); if (!visible) this.ghosts.add(g); }
    return g;
  }
  /** Mặt mái vừa lợp: bàn chân đứng trên lưng ngói ống chứ không lún xuống lòng máng. */
  private tiled(g: THREE.BufferGeometry) {
    const q = g.clone(), p = q.getAttribute('position'), n = q.getAttribute('normal'); for (let i = 0; i < p.count; i++) { const k = 0.085 * (n.getY(i) < 0 ? -1 : 1); p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k); } this.treads.push(q);
  }
  small(mat: MatName, g: THREE.BufferGeometry) {
    g.applyMatrix4(this.stack[this.stack.length - 1]); g.computeBoundingSphere(); const c = g.boundingSphere!.center, k = `${mat}|${Math.floor(c.x / 48)}|${Math.floor(c.z / 48)}`;
    if (!this.fine.has(k)) this.fine.set(k, []); this.fine.get(k)!.push(g);
  }
  box(mat: MatName, w: number, h: number, d: number, x: number, y: number, z: number, collide = true, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y + h / 2, z);
    return this.add(mat, g, collide);
  }
  /** Hộp nằm giữa hai điểm (lan can, xà). */
  beam(mat: MatName, a: THREE.Vector3, b: THREE.Vector3, w: number, h: number, collide = false) {
    const g = new THREE.BoxGeometry(w, h, a.distanceTo(b));
    const m = new THREE.Matrix4().lookAt(b, a, new V(0, 1, 0)).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    this.add(mat, g.applyMatrix4(m), collide);
  }
  cyl(mat: MatName, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 10, collide = true) {
    return this.add(mat, new THREE.CylinderGeometry(r1, r0, h, seg).translate(x, y + h / 2, z), collide);
  }
  lathe(mat: MatName, prof: number[][], x: number, y: number, z: number, seg = 16, collide = true) {
    this.add(mat, new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg).translate(x, y, z), collide);
  }
  /** Tấm phẳng dán ảnh; `nu` là số lần lặp ảnh theo chiều ngang, `v0..v1` là khoảng dọc của ảnh. */
  panel(mat: MatName, w: number, h: number, x: number, y: number, z: number, ry: number, nu = 1, v0 = 0, v1 = 1) {
    const g = new THREE.PlaneGeometry(w, h), u = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * nu, v0 + (v1 - v0) * u.getY(i));
    this.add(mat, g.rotateY(ry).translate(x, y + h / 2, z), false);
  }
  /** Xà vẽ hoa văn: mỗi gian một ô hoa văn, đủ bốn mặt. `band` chọn một trong bốn dải ảnh. */
  painted(len: number, h: number, d: number, x: number, y: number, z: number, along: 'x' | 'z', bays: number, band: number) {
    const g = new THREE.BoxGeometry(len, h, d), u = g.getAttribute('uv') as THREE.BufferAttribute, n = g.getAttribute('normal'), v0 = 1 - (band + 1) / 4 + 0.004, dv = 0.242;
    for (let i = 0; i < u.count; i++) { const end = Math.abs(n.getX(i)) > 0.5, flat = Math.abs(n.getY(i)) > 0.5; u.setXY(i, end ? u.getX(i) * 0.12 : u.getX(i) * bays, v0 + dv * (flat ? 0.02 + u.getY(i) * 0.12 : u.getY(i))); }
    if (along === 'z') g.rotateY(Math.PI / 2); this.add('painted', g.translate(x, y + h / 2, z), false);
  }
  /** Đèn lồng đỏ treo dưới hiên. */
  lamp(x: number, y: number, z: number, k = 1) {
    const L = (mat: MatName, p: number[][], seg: number) => this.add(mat, new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0] * k, q[1] * k)), seg).translate(x, y, z), false);
    L('lamp', [[0.13, -0.70], [0.27, -0.64], [0.36, -0.50], [0.39, -0.36], [0.36, -0.22], [0.27, -0.08], [0.13, -0.02]], 14); L('gold', [[0, -0.02], [0.15, -0.02], [0.15, 0.03], [0.02, 0.05], [0.015, 0.55]], 8); L('gold', [[0.02, -0.79], [0.14, -0.76], [0.15, -0.70], [0, -0.70]], 8); L('lamp', [[0.05, -1.22], [0.045, -0.98], [0.02, -0.79]], 6);
  }

  /** Mái cong bốn phía. (a,b) nửa cạnh hiên, (ta,tb) nửa cạnh đỉnh, góc mái vểnh theo `lift`. */
  roof(y: number, a: number, b: number, ta: number, tb: number, h: number, lift: number, top: boolean, over = 2.2) {
    const nu = 18, nv = 7, TILE = 1.25;
    const pt = (side: number, u: number, v: number, off = 0) => {
      const [ea, eb, ra, rb] = side % 2 ? [b, a, tb, ta] : [a, b, ta, tb];
      const flare = 1 + 0.05 * Math.pow(Math.abs(u), 6) * (1 - v);
      const lx = u * THREE.MathUtils.lerp(ea * flare, ra, v), lz = THREE.MathUtils.lerp(eb * flare, rb, v); // hai mặt mái liền nhau dùng chung một đường góc, không hở khe
      const ly = y + off + h * (0.55 * v + 0.45 * v * v) + lift * Math.pow(Math.abs(u), 3.2) * Math.pow(1 - v, 2);
      const s = (side * Math.PI) / 2, c = Math.cos(s), n = Math.sin(s);
      return new V(lx * c + lz * n, ly, -lx * n + lz * c);
    };
    const W = nu + 1;
    for (let side = 0; side < 4; side++) for (const under of [false, true]) {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [];
      const run = Math.hypot((side % 2 ? a - ta : b - tb), h) * 1.05;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = (i / nu) * 2 - 1, v = j / nv, p = pt(side, u, v, under ? -0.32 : 0);
        pos.push(p.x, p.y, p.z);
        uv.push((u * THREE.MathUtils.lerp(side % 2 ? b : a, side % 2 ? tb : ta, v)) / TILE, (v * run) / TILE);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const p = j * W + i;
        under ? idx.push(p, p + W, p + 1, p + 1, p + W, p + W + 1) : idx.push(p, p + 1, p + W, p + 1, p + W + 1, p + W);
      }
      const g = this.add(under ? 'under' : this.tile, finish(pos, uv, idx)); if (!under) this.tiled(g);
      if (!under) {
        const eave: THREE.Vector3[] = [];
        for (let i = 0; i <= nu; i++) eave.push(pt(side, (i / nu) * 2 - 1, 0, -0.12));
        this.add('column', taperTube(eave.map(p => p.setY(p.y - 0.06)), eave.map(() => 0.13), 4), false);
      }
    }
    for (let side = 0; side < 4; side++) this.eaves((u, v, off) => pt(side, u, v, off), side % 2 ? b : a, side % 2 ? tb : ta, Math.hypot(side % 2 ? a - ta : b - tb, h), over);
    const k = Math.min(1, a / 14), rr = 0.22 + 0.16 * k;
    for (let side = 0; side < 4; side++) {
      const hip: THREE.Vector3[] = [];
      for (let j = 0; j <= 9; j++) hip.push(pt(side, 1, j / 9, 0.12));
      const tip = hip[0].clone().sub(hip[1]).normalize().multiplyScalar(0.9 * k + 0.3); tip.y += 0.55 * k + 0.2;
      hip.unshift(hip[0].clone().add(tip));
      this.treads.push(this.add(this.trim, taperTube(hip, hip.map((_, i) => (i ? rr : rr * 0.35)), 6), false));
      for (let j = 2; j < 5; j++) this.box(this.trim, 0.24, 0.5 * k + 0.2, 0.24, hip[j].x, hip[j].y + rr * 0.6, hip[j].z, false);
    }
    if (top) {
      const yy = y + h + 0.1;
      if (ta > 0.6) {
        this.box(this.trim, ta * 2 + 0.6, 0.62, 0.34, 0, yy - 0.15, 0); this.treads.push(this.box(this.trim, ta * 2 + 0.7, 0.16, 0.52, 0, yy + 0.44, 0, false)); this.box(this.trim, ta * 2 + 0.7, 0.14, 0.56, 0, yy - 0.02, 0, false);
        for (const s of [-1, 1]) {
          const horn = [[0, 0], [0.25, 0.8], [0.1, 1.6], [-0.45, 2.15], [-1.0, 2.1]].map(p => new V(s * (ta + 0.1 + p[0]), yy + p[1] * (0.6 + 0.5 * k), 0));
          this.sow.hide.add(this.add(this.trim, taperTube(horn, [0.5, 0.46, 0.36, 0.22, 0.06], 6))); // chạm được, nhưng vườn vẫn gieo như khi chưa có
        }
      } else this.lathe('gold', [[0.7, -0.3], [0.8, 0.2], [0.35, 0.5], [0.55, 1.0], [0.3, 1.5], [0.12, 2.0], [0, 3.0]].map(p => [p[0] * (0.6 + k), p[1] * (0.6 + k)]), 0, yy, 0, 8);
    }
  }

  /** Diềm mái: từng hàng ngói ống có hình khối, đầu ngói tròn, ngói lưỡi hứng nước, đòn tay thò dưới hiên. */
  private eaves(pt: (u: number, v: number, off: number) => THREE.Vector3, a: number, ta: number, run: number, over: number) {
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [], P2: number[] = [], U2: number[] = [], I2: number[] = [], T = new V(), S = new V(), N = new V(), p = new V(), n = new V(), nk = Math.floor((a * 0.985) / ROW - 0.5), R = 0.092;
    const X = pt(0.02, 0.5, 0).sub(pt(-0.02, 0.5, 0)).normalize(); // chiều dọc hiên
    for (let k = -nk - 1; k <= nk; k++) {
      const x = (k + 0.5) * ROW, end = a > ta ? Math.min(1, (a - Math.abs(x)) / (a - ta)) : 1, m = Math.max(2, Math.round((end * run) / 1.7)), w = (v: number) => THREE.MathUtils.clamp(x / THREE.MathUtils.lerp(a, ta, v), -1, 1), line = Array.from({ length: m + 1 }, (_, i) => pt(w((i / m) * end), (i / m) * end, 0.0)), b0 = pos.length / 3; line[0].addScaledVector(S.subVectors(line[0], line[1]).normalize(), 0.07);
      let len = 0; line.forEach((q, i) => {
        S.subVectors(line[Math.min(i + 1, m)], line[Math.max(i - 1, 0)]).normalize(); N.crossVectors(S, X); if (N.y < 0) N.negate(); T.crossVectors(N, S).normalize(); if (T.dot(X) < 0) T.negate(); if (i) len += q.distanceTo(line[i - 1]);
        for (let j = 0; j <= 4; j++) { const an = (j / 4) * Math.PI, c = Math.cos(an), d = Math.sin(an); n.copy(T).multiplyScalar(c).addScaledVector(N, d); p.copy(q).addScaledVector(n, R); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push((x + c * 0.08) / 1.25, 512 + len / 1.25); }
      });
      const flip = S.crossVectors(X, N).dot(T.subVectors(line[1], line[0])) > 0; // chiều quay của mặt tam giác
      for (let i = 0; i < m; i++) for (let j = 0; j < 4; j++) { const o = b0 + i * 5 + j; flip ? idx.push(o, o + 5, o + 1, o + 1, o + 5, o + 6) : idx.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); }
      // đầu ngói tròn
      const c0 = pos.length / 3; S.subVectors(line[0], line[1]).normalize(); pos.push(line[0].x, line[0].y, line[0].z); nor.push(S.x, S.y, S.z); uv.push(x / 1.25, 512.2); for (let j = 0; j <= 8; j++) { const an = (j / 8) * Math.PI * 2; p.copy(line[0]).addScaledVector(X, Math.cos(an) * 0.112); p.y += Math.sin(an) * 0.112; pos.push(p.x, p.y, p.z); nor.push(S.x, S.y, S.z); uv.push((x + Math.cos(an) * 0.05) / 1.25, 512.2 + Math.sin(an) * 0.04); }
      for (let j = 0; j < 8; j++) idx.push(c0, c0 + 1 + j, c0 + 2 + j);
      // ngói lưỡi giữa hai ống
      const e = pt(THREE.MathUtils.clamp((x + ROW / 2) / a, -1, 1), 0, 0), d0 = pos.length / 3; e.addScaledVector(S, 0.05); for (const [dx, dy] of [[-0.1, 0.02], [0.1, 0.02], [0.075, -0.09], [0, -0.15], [-0.075, -0.09]]) { pos.push(e.x + X.x * dx + S.x * -dy * 0.25, e.y + dy, e.z + X.z * dx + S.z * -dy * 0.25); nor.push(S.x, S.y, S.z); uv.push((x + dx * 0.6) / 1.25, 512.3 + dy); } idx.push(d0, d0 + 1, d0 + 2, d0, d0 + 2, d0 + 3, d0, d0 + 3, d0 + 4);
      // đòn tay
      const ve = Math.min(end, over / run); if (ve > 0.03) { const A = pt(w(0), 0, -0.36), B = pt(w(ve), ve, -0.36), h = 0.13, o = P2.length / 3; for (const q of [A, B]) for (const [dx, dy] of [[-0.055, 0.06], [-0.055, -h + 0.06], [0.055, -h + 0.06], [0.055, 0.06]]) { P2.push(q.x + X.x * dx, q.y + dy, q.z + X.z * dx); U2.push((x + dx) / 1.25, q === A ? 0 : 1); } for (let j = 0; j < 3; j++) I2.push(o + j, o + j + 4, o + j + 1, o + j + 1, o + j + 4, o + j + 5); I2.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); this.small(this.tile, g);
    if (P2.length) { const q = finish(P2, U2, I2).toNonIndexed(); q.computeVertexNormals(); q.setIndex([...Array(q.getAttribute('position').count).keys()]); this.small('under', q); }
  }

  /** Điện nhiều tầng trên nền đá. */
  hall(o: { rail?: boolean; lamps?: number; w: number; d: number; tiers: number; fh?: number; base?: number; over?: number; shrink?: number; roofH?: number; square?: boolean }) {
    const fh = o.fh ?? 4.6, base = o.base ?? 1.6, over = o.over ?? 2.6, sh = o.shrink ?? 3.4;
    if (base > 0) {
      const W = o.w + 6, D = o.d + 6; this.box('pave', W, base + 3, D, 0, -3, 0); this.box('stone', W + 0.44, 0.24, D + 0.44, 0, base - 0.27, 0, false); this.box('stone', W + 0.5, 0.34, D + 0.5, 0, -0.02, 0, false);
      const ph = Math.min(2.3, base - 0.72); if (ph > 0.5) for (const s of [-1, 1]) for (const [L, off, side] of [[W, D / 2, 0], [D, W / 2, 1]]) { const n = Math.floor(L / (ph * 1.32)); for (let i = 0; i < n; i++) { const t = (i + 0.5 - n / 2) * (L / n); if (!side && Math.abs(t) < 3.6 + ph / 2) continue; this.panel('relief', ph, ph, side ? s * (off + 0.03) : t, 0.4, side ? t : s * (off + 0.03), side ? (s * Math.PI) / 2 : s > 0 ? 0 : Math.PI); } }
      if (o.rail) for (const s of [-1, 1]) { const line = (p: number[][]) => { const a = p.map(q => new V(q[0], base, q[1])), n = Math.max(1, Math.round(a[0].distanceTo(a[1]) / 2.3)); this.balustrade(Array.from({ length: n + 1 }, (_, i) => a[0].clone().lerp(a[1], i / n)), 0); }; line([[s * (W / 2 - 0.2), -D / 2 + 0.2], [s * (W / 2 - 0.2), D / 2 - 0.2]]); for (const q of [-1, 1]) line([[s * 3.8, q * (D / 2 - 0.2)], [s * (W / 2 - 0.2), q * (D / 2 - 0.2)]]); }
      for (const s of [-1, 1]) { // bậc thềm: nhìn là bậc, va chạm là dốc phẳng
        const n = Math.round(base / 0.2), run = 0.36;
        const P: number[] = [], U: number[] = [], I: number[] = [], z1 = o.d / 2 + 3;
        for (let i = 0; i < n; i++) { const y0 = base - i * 0.2, za = s * (z1 + i * run), zb = s * (z1 + (i + 1) * run); for (const [ya, yb, z2, z3, u0, u1] of [[y0 - 0.2, y0, zb, zb, 0.02, 0.98], [y0, y0, zb, za, 0.94, 0.12]]) { const q = P.length / 3; P.push(-3.5, ya, z2, 3.5, ya, z2, 3.5, yb, z3, -3.5, yb, z3); U.push(0, u0, 1, u0, 1, u1, 0, u1); s > 0 ? I.push(q, q + 1, q + 2, q, q + 2, q + 3) : I.push(q, q + 2, q + 1, q, q + 3, q + 2); } }
        this.treads.push(this.add('stair', finish(P, U, I), false));
        for (const e of [-1, 1]) { const x = e * 3.72, L2 = n * run + 0.3, prof = [[0, base + 0.06], [L2, 0.06], [L2, -0.4], [0, -0.4]], Q: number[] = [], K: number[] = []; for (const dx of [-0.24, 0.24]) for (const p of prof) Q.push(x + dx, p[1], s * (z1 + p[0])); const face = (a: number, b: number, c: number, d: number) => K.push(a, b, c, a, c, d); face(0, 1, 5, 4); face(1, 2, 6, 5); face(0, 3, 2, 1); face(4, 5, 6, 7); const g2 = finish(Q, Array(16).fill(0.5), K).toNonIndexed(); g2.computeVertexNormals(); g2.setIndex([...Array(g2.getAttribute('position').count).keys()]); this.add('stone', g2); }
        const L = n * run + 0.4, z0 = o.d / 2 + 3, g = finish([-3.5, base, s * z0, 3.5, base, s * z0, -3.5, -0.1, s * (z0 + L), 3.5, -0.1, s * (z0 + L)], [0, 0, 1, 0, 0, 1, 1, 1], [0, 2, 1, 1, 2, 3]);
        this.add('stone', g, true, false);
      }
    }
    let y = Math.max(base, 0);
    for (let t = 0; t < o.tiers; t++) {
      const w = o.w - t * sh * 2, d = o.d - t * sh * 2, last = t === o.tiers - 1;
      const inset = Math.min(1.5, w * 0.12), iw = w - inset * 2, id = d - inset * 2;
      this.box(this.tile === 'glaze' ? 'column' : 'wall', iw, fh, id, 0, y, 0);
      const nx = Math.max(2, Math.round(w / 3.6)), nz = Math.max(2, Math.round(d / 3.6));
      const post = (x: number, z: number) => { this.cyl('column', 0.27, 0.25, fh, x, y, z, 8); this.treads.push(this.cyl('stone', 0.42, 0.36, 0.28, x, y, z, 8, false)); };
      for (let i = 0; i <= nx; i++) for (const s of [-1, 1]) post(-w / 2 + (i / nx) * w, (s * d) / 2);
      for (let i = 1; i < nz; i++) for (const s of [-1, 1]) post((s * w) / 2, -d / 2 + (i / nz) * d);
      for (const s of [-1, 1]) {
        const dh = fh * 0.74, leaf = (L: number) => Math.max(2, Math.round(L / (dh * 0.25))) / 4;
        for (let i = 0; i < nx; i++) this.panel('door', (iw / nx) * 0.86, dh, -iw / 2 + ((i + 0.5) / nx) * iw, y + 0.25, s * (id / 2 + 0.05), s > 0 ? 0 : Math.PI, leaf((iw / nx) * 0.86));
        for (let i = 0; i < nz; i++) this.panel('door', (id / nz) * 0.86, dh, s * (iw / 2 + 0.05), y + 0.25, -id / 2 + ((i + 0.5) / nz) * id, (s * Math.PI) / 2, leaf((id / nz) * 0.86));
        this.painted(w + 0.7, 0.72, 0.36, 0, y + fh - 0.92, (s * d) / 2, 'x', nx, 1); this.painted(d + 0.7, 0.72, 0.36, (s * w) / 2, y + fh - 0.92, 0, 'z', nz, 1); this.painted(iw + 0.1, 0.55, 0.2, 0, y + 0.25 + dh + 0.03, s * (id / 2 + 0.04), 'x', nx, 0); this.painted(id + 0.1, 0.55, 0.2, s * (iw / 2 + 0.04), y + 0.25 + dh + 0.03, 0, 'z', nz, 0);
        if (o.lamps && t < o.lamps) { for (let i = 0; i <= nx; i++) if (i % 2 === 0 && Math.abs(i - nx / 2) > 0.6) this.lamp(-w / 2 + (i / nx) * w, y + fh - 1.0, s * (d / 2 + 0.95), 0.95); }
        // đấu củng rút gọn
        const bn = Math.round(w / 1.25), bm = Math.round(d / 1.25);
        for (let i = 0; i <= bn; i++) { const x = -w / 2 + (i / bn) * w; this.bracket(x, y + fh - 0.2, s * (d / 2 + 0.1), s > 0 ? 0 : Math.PI); }
        for (let i = 0; i <= bm; i++) { const z = -d / 2 + (i / bm) * d; this.bracket(s * (w / 2 + 0.1), y + fh - 0.2, z, (s * Math.PI) / 2); }
      }
      const ry = y + fh - 0.05;
      if (last) {
        const rh = o.roofH ?? d * 0.36 + 1.2;
        const ridge = o.square ? 0.15 : Math.max(0.15, (w - d) / 2 + d * 0.16);
        this.roof(ry, w / 2 + over, d / 2 + over, ridge, 0.15, rh, 1.1 + over * 0.2, true, over);
        return ry + rh;
      }
      this.roof(ry, w / 2 + over, d / 2 + over, w / 2 - sh + 0.1, d / 2 - sh + 0.1, 2.3, 1.0 + over * 0.16, false, over);
      y = ry + 2.2;
    }
    return y;
  }

  /** Đấu củng: ba tầng tay đỡ xoè dần ra dưới mái, sơn xanh viền sáng. */
  private bracket(x: number, y: number, z: number, ry: number) {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), L: THREE.BufferGeometry[] = [], B = (w: number, h: number, d: number, px: number, py: number, pz: number) => L.push(new THREE.BoxGeometry(w, h, d).translate(px, py + h / 2, pz));
    B(0.26, 0.16, 0.26, 0, 0, 0.1); B(0.62, 0.13, 0.12, 0, 0.16, 0.1); B(0.12, 0.13, 0.7, 0, 0.16, 0.25); B(0.86, 0.13, 0.12, 0, 0.32, 0.42); B(0.12, 0.13, 1.1, 0, 0.32, 0.45); for (const s of [-1, 0, 1]) B(0.15, 0.08, 0.16, s * 0.35, 0.45, 0.42);
    this.small('teal', mergeGeometries(L)!.applyMatrix4(m));
  }

  /** Kéo một mặt cắt dọc theo đường cong (mặt cầu, mái hành lang, tường rào). */
  extrude(mat: MatName, path: THREE.Vector3[], prof: number[][], closed = false, collide = true, tile = 1.25) {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const pr = closed ? [...prof, prof[0]] : prof, W = pr.length;
    let len = 0; const t = new V();
    path.forEach((p, i) => {
      t.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]); t.y = 0; t.normalize();
      if (i) len += p.distanceTo(path[i - 1]);
      let s = 0; const all = pr.reduce((k, q, j) => (j ? k + Math.hypot(q[0] - pr[j - 1][0], q[1] - pr[j - 1][1]) : 0), 0), hip = mat === 'roof' || mat === 'glaze' || mat === 'under';
      pr.forEach((q, j) => {
        if (j) s += Math.hypot(q[0] - pr[j - 1][0], q[1] - pr[j - 1][1]);
        pos.push(p.x - t.z * q[0], p.y + q[1], p.z + t.x * q[0]); uv.push(len / tile, (hip ? Math.min(s, all - s) : s) / tile);
      });
    });
    // nhân đôi đỉnh để cạnh sắc: tách theo từng dải mặt cắt
    const P2: number[] = [], U2: number[] = [];
    for (let j = 0; j < W - 1; j++) {
      const b0 = P2.length / 3;
      for (let i = 0; i < path.length; i++) for (const k of [j, j + 1]) {
        const o = i * W + k; P2.push(pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]); U2.push(uv[o * 2], uv[o * 2 + 1]);
      }
      for (let i = 0; i < path.length - 1; i++) { const a = b0 + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = this.add(mat, finish(P2, U2, idx), collide); if (mat === 'roof' || mat === 'glaze') this.tiled(g); return g;
  }

  /** Lan can đá; đoạn nào `skip` thì chừa trống (chỗ hai cây cầu nhập vào nhau). */
  balustrade(path: THREE.Vector3[], off: number, skip?: (p: THREE.Vector3) => boolean) {
    const line = offset(path, off);
    if (skip) {
      let run: THREE.Vector3[] = []; const edge = (a: THREE.Vector3, b: THREE.Vector3) => { let lo = 0, hi = 1; for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; skip(a.clone().lerp(b, m)) ? (lo = m) : (hi = m); } return a.clone().lerp(b, hi); };
      line.forEach((p, i) => { const s = skip(p); if (!s) { if (!run.length && i) run.push(edge(line[i - 1], p)); run.push(p); } else if (run.length) { run.push(edge(p, run[run.length - 1])); if (run.length > 2) this.balustrade(run, 0); run = []; } });
      if (run.length > 1) this.balustrade(run, 0); return;
    }
    const rails: [number, number][] = [[0.92, 0.16], [0.16, 0.1]];
    for (const [y, h] of rails) this.extrude('stone', line, [[-0.1, y], [0.1, y], [0.1, y + h], [-0.1, y + h]], true, false);
    this.extrude('stone', line, [[-0.05, 0.26], [0.05, 0.26], [0.05, 0.78], [-0.05, 0.78]], true, false);
    this.extrude('stone', line, [[0, 0], [0, 1.1]], false, true);
    this.buckets.get('stone')!.pop(); // tấm va chạm mỏng, không vẽ
    line.forEach(p => {
      this.box('stone', 0.28, 1.2, 0.28, p.x, p.y, p.z, false);
      this.lathe('stone', [[0, 0], [0.17, 0.02], [0.2, 0.14], [0.13, 0.26], [0, 0.34]], p.x, p.y + 1.2, p.z, 6, false);
    });
  }

  walkway(curve: THREE.Curve<THREE.Vector3>, width: number, ground: (x: number, z: number) => number, o: { gallery?: boolean; plank?: boolean; stilts?: boolean; skip?: (p: THREE.Vector3) => boolean } = {}) {
    const n = Math.max(4, Math.round(curve.getLength() / 2.4)), path = curve.getSpacedPoints(n), w = width / 2;
    const deck: MatName = o.plank ? 'timber' : 'pave';
    this.extrude(deck, path, [[-w, 0], [w, 0], [w, -0.6], [-w, -0.6]], true);
    if (!o.plank) for (const s of [-1, 1]) this.balustrade(path, s * (w - 0.2), o.skip);
    if (o.stilts !== false) path.forEach((p, i) => {
      if (i % 4) return;
      const l = offset(path, w - 0.5)[i], r = offset(path, -w + 0.5)[i];
      for (const q of [l, r]) { const g = ground(q.x, q.z), h = p.y - 0.5 - g; if (h > 1.4) this.cyl('stone', 0.52, 0.4, h + 1.5, q.x, g - 1.5, q.z, 8); }
      if (p.y - ground(p.x, p.z) > 1.4) this.beam('stone', l.clone().setY(p.y - 0.95), r.clone().setY(p.y - 0.95), 0.5, 0.7);
    });
    if (o.gallery) {
      const e = w + 1.0;
      this.extrude('roof', path, [[-e, 3.15], [-e * 0.55, 3.7], [0, 4.6], [e * 0.55, 3.7], [e, 3.15]]);
      this.extrude('under', path, [[-e, 2.98], [0, 4.3], [e, 2.98]], false, false);
      this.treads.push(this.add('ridge', taperTube(path.map(p => p.clone().setY(p.y + 4.68)), path.map(() => 0.24), 6), false));
      for (const s of [-1, 1]) {
        this.add('column', taperTube(offset(path, s * e).map(p => p.setY(p.y + 3.03)), path.map(() => 0.10), 4), false); this.strip(path, s, e);
        const posts = offset(path, s * (w - 0.55)); posts.forEach((p, i) => { if (i % 2 === 0) this.cyl('column', 0.17, 0.16, 3.4, p.x, p.y, p.z, 9); });
        for (let i = 0; i + 2 < posts.length; i += 2) { const a = posts[i], b = posts[i + 2], g = new THREE.BoxGeometry(a.distanceTo(b), 0.36, 0.14), u = g.getAttribute('uv') as THREE.BufferAttribute; for (let q = 0; q < u.count; q++) u.setY(q, 0.504 + 0.242 * u.getY(q)); const mm = new THREE.Matrix4().lookAt(b, a, new V(0, 1, 0)).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)).setPosition((a.x + b.x) / 2, (a.y + b.y) / 2 + 2.86, (a.z + b.z) / 2); this.add('painted', g.applyMatrix4(mm), false); }
      }
      path.forEach((p, i) => { if (i % 4 === 2) this.lamp(p.x, p.y + 3.55, p.z, 0.8); });
    }
    return path;
  }

  /** Hàng ngói ống và đầu ngói của mái chạy dọc hành lang, tường rào. `s` là bên trái hay phải. */
  strip(path: THREE.Vector3[], s: number, e: number, prof: number[][] = [[1, 3.15], [0.55, 3.7], [0, 4.6]]) {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = []; let len = 0; const t = new V(), n = new V(), p = new V(), q = new V(), up = new V(), O = new V(); let next = ROW / 2;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], L = a.distanceTo(b); t.subVectors(b, a); const slope = t.clone().normalize(); t.y = 0; t.normalize(); O.set(-t.z * s, 0, t.x * s);
      for (; next <= len + L; next += ROW) {
        const c = a.clone().lerp(b, (next - len) / L), line = prof.map(k => new V(c.x + O.x * k[0] * e, c.y + k[1], c.z + O.z * k[0] * e)), b0 = pos.length / 3; line[0].addScaledVector(q.subVectors(line[0], line[1]).normalize(), 0.06); let v = 0;
        line.forEach((l, j) => { q.subVectors(line[Math.min(j + 1, line.length - 1)], line[Math.max(j - 1, 0)]).normalize(); up.crossVectors(slope, q); if (up.y < 0) up.negate(); if (j) v += l.distanceTo(line[j - 1]); for (let k = 0; k <= 4; k++) { const an = (k / 4) * Math.PI, x = Math.cos(an); n.copy(slope).multiplyScalar(x).addScaledVector(up, Math.sin(an)); p.copy(l).addScaledVector(n, 0.092); pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push((next + x * 0.08) / 1.25, 512 + v / 1.25); } });
        for (let j = 0; j < line.length - 1; j++) for (let k = 0; k < 4; k++) { const o = b0 + j * 5 + k; s > 0 ? idx.push(o, o + 1, o + 5, o + 1, o + 6, o + 5) : idx.push(o, o + 5, o + 1, o + 1, o + 5, o + 6); }
        const c0 = pos.length / 3; q.subVectors(line[0], line[1]).normalize(); pos.push(line[0].x, line[0].y, line[0].z); nor.push(q.x, q.y, q.z); uv.push(next / 1.25, 512.2); for (let k = 0; k <= 8; k++) { const an = (k / 8) * Math.PI * 2; pos.push(line[0].x + t.x * Math.cos(an) * 0.11, line[0].y + Math.sin(an) * 0.11, line[0].z + t.z * Math.cos(an) * 0.11); nor.push(q.x, q.y, q.z); uv.push((next + Math.cos(an) * 0.05) / 1.25, 512.2 + Math.sin(an) * 0.04); } for (let k = 0; k < 8; k++) idx.push(c0, c0 + 1 + k, c0 + 2 + k);
        if (pos.length > 30000) flush.call(this);
      }
      len += L;
    }
    function flush(this: Builder) { if (!pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.splice(0), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor.splice(0), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv.splice(0), 2)); g.setIndex(idx.splice(0)); this.small('roof', g); }
    flush.call(this);
  }

  /** Chi tiết nhỏ gom theo ô, để luồng dựng nền tự gộp lấy. */
  fineList() { return [...this.fine].map(([k, l]): [MatName, THREE.BufferGeometry[]] => [k.split('|')[0] as MatName, l]); }
  /** Các khối chi tiết nhỏ, kèm hàm bật tắt theo khoảng cách tới camera. */
  details(mats: Record<MatName, THREE.Material>) {
    const g = new THREE.Group(), list: { m: THREE.Mesh; s: THREE.Sphere }[] = [];
    for (const [k, l] of this.fine) { const m = new THREE.Mesh(mergeGeometries(l, false)!, mats[k.split('|')[0] as MatName]); m.receiveShadow = true; m.geometry.computeBoundingSphere(); list.push({ m, s: m.geometry.boundingSphere! }); g.add(m); }
    return { group: g, update: (p: THREE.Vector3) => { for (const q of list) q.m.visible = p.distanceTo(q.s.center) < q.s.radius + 130; } };
  }

  build(mats: Record<MatName, THREE.Material>) {
    const g = new THREE.Group();
    for (const [name, list] of this.buckets) {
      const m = new THREE.Mesh(mergeGeometries(list, false)!, mats[name]);
      m.castShadow = m.receiveShadow = name !== 'rune'; m.name = name;
      g.add(m);
    }
    return g;
  }
}

export function offset(path: THREE.Vector3[], d: number) {
  const t = new V();
  return path.map((p, i) => {
    t.subVectors(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)]); t.y = 0; t.normalize();
    return new V(p.x - t.z * d, p.y, p.z + t.x * d);
  });
}
