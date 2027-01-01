import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ISLETS, islandHeight, walkDist, PADS, padWeight } from './layout';
import { fbm2, noise3, ridged2, rng, sstep, clamp } from '../core/noise';
import type { Patch } from './ground';
import { FIELDS, FLOATS, GLADES, LANDS, LODGE, POND, STEPS, DAIS, floatTop, rim, type Float } from './lands';

function patch(cx: number, cz: number, half: number, cell: number, hf: (x: number, z: number) => number) {
  const n = Math.round((half * 2) / cell) + 1;
  const pos = new Float32Array(n * n * 3), H = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = cx - half + i * cell, z = cz - half + j * cell;
    H[k] = hf(x, z);
    pos[k * 3] = x; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = z;
  }
  const idx: number[] = [];
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    if (Math.max(H[a], H[b], H[c], H[d]) < -9) continue;
    // chọn đường chéo theo độ dốc để vách đá bớt răng cưa
    if (Math.abs(H[a] - H[d]) < Math.abs(H[b] - H[c])) idx.push(a, c, d, a, d, b);
    else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { g, info: { cx, cz, half, cell, n, H } as Patch };
}

/** Xa hơn chừng này mét thì một vật không thể đổ bóng vào vùng bóng nét quanh người chơi nữa. */
export const SHADE = 430;

export function buildTerrain(mat: THREE.Material, inner: THREE.Material) {
  const group = new THREE.Group(), hollow = new THREE.Group(); hollow.visible = false;
  const all = [patch(0, 0, 286, 1.75, islandHeight)];
  for (const i of ISLETS) all.push(patch(i.x, i.z, i.R * 1.25, i.R < 40 ? 1.1 : 1.9, islandHeight));
  for (const i of STEPS) all.push(patch(i.x, i.z, i.R * 1.25, 1.1, islandHeight));
  for (const l of Object.values(LANDS)) all.push(patch(l.x, l.z, l.R * 1.3, l.cell, islandHeight));
  const geos = [...all.map(a => a.g), ...FLOATS.map(floating)];
  for (const g of geos) {
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = m.castShadow = true;
    group.add(m); hollow.add(new THREE.Mesh(g, inner));
  }
  // đứng xa hẳn quần đảo thì mấy chục mảnh đất vẽ gom một lượt
  const whole = new THREE.Mesh(mergeGeometries(geos.map(g => { const q = g.index!.array instanceof Uint32Array ? g : g.clone(); if (q !== g) q.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index!.array), 1)); return q; }))!, mat), balls = geos.map(g => { g.computeBoundingSphere(); return g.boundingSphere!; }), parts = [...group.children]; whole.receiveShadow = true; whole.visible = false; group.add(whole);
  const update = (p: THREE.Vector3) => { const far = balls.every(b => b.center.distanceTo(p) - b.radius > SHADE); if (far === whole.visible) return; whole.visible = far; for (const m of parts) m.visible = !far; };
  return { group, hollow, geos, patches: all.map(a => a.info), update };
}

/** Một hòn đảo treo: mặt trên lấy đúng độ cao của `floatTop`, dưới là khối đá thắt dần thành nhiều mũi nhọn. */
export function floating(f: Float) {
  const A = Math.round(clamp(f.R * 3.2, 90, 240)), T = Math.round(f.R / 1.5), B = 30, P: number[] = [f.x, floatTop(f, f.x, f.z), f.z], I: number[] = [], w = (i: number) => i % A;
  for (let j = 1; j <= T + B; j++) for (let i = 0; i < A; i++) {
    const a = (i / A) * 6.28318530718, c = Math.cos(a), s = Math.sin(a), r0 = rim(f, a), under = j > T, t = under ? (j - T) / B : 0; let r = r0 * (under ? 1 : (j / T) * 0.9995), y: number;
    if (!under) y = floatTop(f, f.x + c * r, f.z + s * r); else {
      const n = ridged2(c * 2.6 + f.x, s * 2.6 + t * 1.3, 4), m = noise3(c * 1.8 + f.z, t * 3.2, s * 1.8); r = r0 * Math.pow(1 - t, 0.62) * (1 + (n - 0.5) * 0.34 * sstep(0, 0.25, t) + m * 0.16 * sstep(0, 0.3, t)) + (t < 0.12 ? sstep(0, 0.05, t) * 0.9 : 0.9 * (1 - t)); // ngay dưới mép cỏ đá phình ra một chút
      y = f.top - f.R * 0.05 - f.deep * (Math.pow(t, 1.25) * (0.72 + 0.42 * n) + 0.02 * Math.min(1, t * 20)); if (j === T + B) { r = 0.01; y = f.top - f.deep * 1.02; }
    }
    P.push(f.x + c * r, y, f.z + s * r);
  }
  for (let i = 0; i < A; i++) I.push(0, 1 + w(i + 1), 1 + i); for (let j = 0; j < T + B - 1; j++) for (let i = 0; i < A; i++) { const a = 1 + j * A + i, b = 1 + j * A + w(i + 1), c = a + A, d = b + A; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1)); g.computeVertexNormals(); return g;
}

/** Dãy núi xa: những chỏm đá dựng đứng kiểu Quế Lâm, Hoàng Sơn xếp nhiều lớp; chỉ để nhìn, không va chạm. */
export function buildFarMountains(mat: THREE.Material) {
  const r = rng(2024), peaks: { x: number; z: number; R: number; h: number; k: number; e: number; a: number }[] = [];
  // mỗi cụm là một khối núi: một đỉnh chính và nhiều chỏm phụ kéo theo một hướng
  const range = (d0: number, d1: number, n: number, h0: number, h1: number, m: number) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + r() * 0.75) / n) * 6.283, d = d0 + (d1 - d0) * r(), cx = Math.cos(a) * d, cz = Math.sin(a) * d, H = h0 + (h1 - h0) * r() ** 1.3, ax = a + 1.57 + (r() - 0.5) * 1.1, len = H * (1.0 + r() * 1.5);
      const c = Math.round(m * (0.6 + r() * 0.8));
      for (let k = 0; k < c; k++) { const t = c > 1 ? (k / (c - 1)) * 2 - 1 : 0, off = (r() - 0.5) * H * 0.7, h = H * (1 - 0.62 * Math.abs(t) ** 1.2) * (0.62 + 0.5 * r()); peaks.push({ x: cx + Math.cos(ax) * t * len + Math.cos(ax + 1.57) * off, z: cz + Math.sin(ax) * t * len + Math.sin(ax + 1.57) * off, R: h * (0.50 + r() * 0.34) + 26, h, k: 0.12 + r() * 0.22, e: 0.72 + r() * 0.5, a: r() * 3.14 }); }
    }
  };
  range(1330, 1650, 9, 110, 260, 5); range(1950, 2450, 12, 240, 470, 7); range(2750, 3350, 15, 420, 800, 8);
  const A = 1536, B = 120, W = A + 1, grid = new Map<number, typeof peaks>(), SEC = 96;
  for (const p of peaks) { const d = Math.hypot(p.x, p.z), a = Math.atan2(p.z, p.x), da = Math.asin(Math.min(1, (p.R * 1.5) / d)) + 0.05; for (let i = Math.floor(((a - da) / 6.2832) * SEC); i <= Math.floor(((a + da) / 6.2832) * SEC); i++) { const k = ((i % SEC) + SEC) % SEC; (grid.get(k) ?? grid.set(k, []).get(k)!).push(p); } }
  const pos = new Float32Array(W * (B + 1) * 3), cav = new Float32Array(W * (B + 1));
  for (let i = 0; i <= A; i++) {
    const a = ((i % A) / A) * 6.28318530718, ca = Math.cos(a), sa = Math.sin(a), near = grid.get(Math.floor(((i % A) / A) * SEC)) ?? [];
    for (let j = 0; j <= B; j++) {
      const d = 1130 + Math.pow(j / B, 1.22) * 2600, x = ca * d, z = sa * d, wx = x + fbm2(x * 0.0052, z * 0.0052, 3) * 74, wz = z + fbm2(x * 0.0052 + 30, z * 0.0052, 3) * 74; let h = 0;
      for (const p of near) {
        const dx = wx - p.x, dz = wz - p.z; if (Math.abs(dx) > p.R * 1.6 || Math.abs(dz) > p.R * 1.6) continue; const c = Math.cos(p.a), s = Math.sin(p.a), q = Math.hypot(dx * c + dz * s, (dz * c - dx * s) * p.e) / p.R; if (q >= 1) continue;
        // chân thoải, thân dựng, đỉnh tròn
        const t = 1 - sstep(p.k, 1, q), v = p.h * (0.80 * Math.pow(t, 0.92) + 0.20 * (1 - q)); h = Math.max(h, v) + Math.min(h, v) * 0.10;
      }
      if (h > 2) { const k = Math.min(1, h / 90); h += (ridged2(x * 0.0105, z * 0.0105, 4) - 0.55) * (16 + h * 0.20) * k + fbm2(x * 0.031, z * 0.031, 2) * 12 * k; }
      const o = j * W + i; pos[o * 3] = x; pos[o * 3 + 1] = h > 0 ? h - 9 : -14; pos[o * 3 + 2] = z;
    }
  }
  const at = (i: number, j: number) => pos[(clamp(j, 0, B) * W + (((i % A) + A) % A)) * 3 + 1];
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { let m = 0; for (const e of [2, 5]) m += at(i - e, j) + at(i + e, j) + at(i, j - Math.ceil(e / 2)) + at(i, j + Math.ceil(e / 2)); cav[j * W + i] = clamp(0.5 + (at(i, j) - m / 8) / 60, 0, 1); }
  const g = new THREE.Group(), n = 24, step = A / n;
  for (let s = 0; s < n; s++) {
    const idx: number[] = [], P: number[] = [], C: number[] = [], w = step + 1;
    for (let j = 0; j <= B; j++) for (let i = 0; i <= step; i++) { const o = j * W + s * step + i; P.push(pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]); C.push(cav[o]); }
    for (let j = 0; j < B; j++) for (let i = 0; i < step; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1, y = (k: number) => P[k * 3 + 1]; if (Math.max(y(a), y(b), y(c), y(d)) < -6) continue; if (Math.abs(y(a) - y(d)) < Math.abs(y(b) - y(c))) idx.push(a, b, d, a, d, c); else idx.push(a, b, c, b, d, c); }
    if (!idx.length) continue; const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setAttribute('aCav', new THREE.Float32BufferAttribute(C, 1)); q.setIndex(idx);
    // pháp tuyến lấy từ lưới chung để không lộ đường nối giữa các múi
    const N = new Float32Array(P.length), u = new THREE.Vector3(), v = new THREE.Vector3(); for (let j = 0; j <= B; j++) for (let i = 0; i <= step; i++) { const c = s * step + i, L = (((c - 1) % A) + A) % A, R = (c + 1) % A, D = Math.max(0, j - 1), T = Math.min(B, j + 1); u.fromArray(pos, (j * W + R) * 3).sub(v.fromArray(pos, (j * W + L) * 3)); const e = new THREE.Vector3().fromArray(pos, (T * W + (c % A)) * 3).sub(v.fromArray(pos, (D * W + (c % A)) * 3)); u.cross(e).normalize(); if (u.y < 0) u.negate(); N.set([u.x, u.y, u.z], (j * w + i) * 3); }
    q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.add(new THREE.Mesh(q, mat));
  }
  return g;
}

export function rockGeo(seed: number, detail: number) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  const p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // cắt phẳng theo vài mặt để ra khối đá granit thay vì quả cầu
    const l = Math.max(Math.abs(v.x) * 1.12, Math.abs(v.y), Math.abs(v.z) * 1.05, (Math.abs(v.x) + Math.abs(v.z)) * 0.78);
    v.multiplyScalar(THREE.MathUtils.lerp(1, 0.86 / l, 0.55));
    const n = noise3(v.x * 1.3 + seed * 9, v.y * 1.0, v.z * 1.3) * 0.42 + Math.abs(noise3(v.x * 3 + seed, v.y * 1.4, v.z * 3)) * -0.22;
    v.multiplyScalar(1 + n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Tảng đá lớn cắm vào sườn dốc và quanh bờ, có va chạm. */
export function buildRocks(mat: THREE.Material, inner: THREE.Material) {
  const r = rng(77), group = new THREE.Group(), hollow = new THREE.Group(), colliders: THREE.BufferGeometry[] = [];
  const variants = [1, 2, 3].map(s => rockGeo(s, 7));
  const lists: THREE.Matrix4[][] = [[], [], []];
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  const add = (x: number, y: number, z: number, s: number, tall: number) => {
    e.set((r() - 0.5) * 0.4, r() * 6.28, (r() - 0.5) * 0.4);
    lists[Math.floor(r() * 3)].push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(s * (0.8 + r() * 0.5), s * tall, s * (0.8 + r() * 0.5))));
  };
  let tries = 0, count = 0;
  while (count < 210 && tries++ < 12000) {
    const x = (r() - 0.5) * 540, z = (r() - 0.5) * 540, h = islandHeight(x, z);
    if (h < -8) continue;
    const slope = Math.hypot(islandHeight(x + 2, z) - h, islandHeight(x, z + 2) - h) / 2;
    if (slope < 0.9 || walkDist(x, z).d < 13) continue;
    let near = 0;
    for (const k in PADS) near = Math.max(near, padWeight(PADS[k], x, z));
    if (near > 0.3) continue;
    const s = 3 + r() ** 2 * 9;
    add(x, h - s * 0.35, z, s, 1.1 + r() * 0.9); count++;
  }
  for (const i of ISLETS) for (let k = 0; k < 9; k++) {
    const a = r() * 6.28, d = i.R * (0.75 + r() * 0.42), x = i.x + Math.cos(a) * d, z = i.z + Math.sin(a) * d;
    add(x, Math.max(-3, islandHeight(x, z) - 3), z, 3 + r() * i.R * 0.09, 1 + r());
  }
  // đá ngầm nhô lên biển làm chỗ đặt chân khi đạp nước
  for (let k = 0; k < 46; k++) {
    const a = r() * 6.28, d = 262 + r() * 170, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (islandHeight(x, z) < -5) add(x, 0, z, 2 + r() * 6, 0.6 + r() * 1.3);
  }
  // vòm đá tự nhiên giữa đảo đông
  const arch = new THREE.CatmullRomCurve3([[368, 0, 60], [372, 48, 52], [388, 84, 34], [408, 92, 12], [424, 72, -8]].map(p => new THREE.Vector3(...(p as [number, number, number]))));
  for (let k = 0; k <= 20; k++) { const p = arch.getPoint(k / 20); add(p.x, p.y - 4, p.z, 9 + Math.sin((k / 20) * 3.14) * -1.5 + r() * 2.5, 1.0); }

  // đá ở các vùng đất mới: quanh bờ, giữa rừng thú, dưới chân núi kiếm
  for (const i of STEPS) for (let k = 0; k < 7; k++) { const a = r() * 6.28, d = i.R * (0.75 + r() * 0.42), x = i.x + Math.cos(a) * d, z = i.z + Math.sin(a) * d; add(x, Math.max(-3, islandHeight(x, z) - 3), z, 2.5 + r() * 2.5, 1 + r()); }
  const open = (x: number, z: number) => GLADES.some(g => Math.hypot(x - g.x, z - g.z) < g.r + 3) || [...FIELDS, LODGE].some(p => Math.abs(x - p.x) < p.hw + 7 && Math.abs(z - p.z) < p.hd + 7) || Math.hypot(x - POND.x, z - POND.z) < POND.r + 5 || Math.hypot(x - DAIS.x, z - DAIS.z) < DAIS.r + 6;
  for (const [l, n] of [[LANDS.thu, 120], [LANDS.thuoc, 60], [LANDS.kiem, 90]] as const) {
    for (let k = 0; k < 40; k++) { const a = r() * 6.28, d = l.R * (0.86 + r() * 0.2), x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d; add(x, Math.max(-3, islandHeight(x, z) - 3), z, 4 + r() * 9, 0.9 + r()); }
    for (let k = 0, t = 0; k < n && t < 3000; t++) { const a = r() * 6.28, d = Math.sqrt(r()) * l.R * 0.85, x = l.x + Math.cos(a) * d, z = l.z + Math.sin(a) * d, h = islandHeight(x, z); if (h < 4 || h > 90 || open(x, z)) continue; const sl = Math.hypot(islandHeight(x + 2, z) - h, islandHeight(x, z + 2) - h) / 2; if (l === LANDS.kiem ? sl > 2.2 : sl < 0.45 && r() < 0.6) continue; const s = 1.6 + r() ** 2 * 6; add(x, h - s * 0.35, z, s, 0.9 + r() * 0.9); k++; }
  }

  // chia đá theo ô 420 m: ô nào ngoài khung nhìn hay ngoài vùng bóng thì khỏi vẽ, ô ở xa thì vẽ bản thưa
  const at = new THREE.Vector3(), rough = [1, 2, 3].map(s => rockGeo(s, 3)), cellsAll: [THREE.InstancedMesh, THREE.InstancedMesh][] = [];
  lists.forEach((l, i) => {
    const cells = new Map<string, THREE.Matrix4[]>();
    for (const mm of l) { at.setFromMatrixPosition(mm); const k = `${Math.round(at.x / 420)},${Math.round(at.z / 420)}`; (cells.get(k) ?? cells.set(k, []).get(k)!).push(mm); colliders.push(variants[i].clone().applyMatrix4(mm)); }
    for (const c of cells.values()) { const two = [variants[i], rough[i]].map(g => { const m = new THREE.InstancedMesh(g, mat, c.length); c.forEach((mm, k) => m.setMatrixAt(k, mm)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); group.add(m); return m; }); two[1].visible = false; const h = new THREE.InstancedMesh(variants[i], inner, 0); h.count = c.length; h.instanceMatrix = two[0].instanceMatrix; h.boundingSphere = two[0].boundingSphere; hollow.add(h); cellsAll.push(two as [THREE.InstancedMesh, THREE.InstancedMesh]); }
  });
  // ô xa hẳn, không còn đổ bóng tới chỗ người chơi, thì mỗi kiểu đá gom một lượt vẽ
  const lump = lists.map((l, i) => { const m = new THREE.InstancedMesh(rough[i], mat, l.length); l.forEach((mm, k) => m.setMatrixAt(k, mm)); m.receiveShadow = true; m.computeBoundingSphere(); m.visible = false; group.add(m); return m; }), step: number[] = cellsAll.map(() => 0);
  const update = (p: THREE.Vector3) => {
    let moved = false; cellsAll.forEach(([a, b], i) => { const s = a.boundingSphere!, d = s.center.distanceTo(p) - s.radius, k = d > SHADE + (step[i] === 2 ? 0 : 25) ? 2 : d > 170 ? 1 : 0; if ((k === 2) !== (step[i] === 2)) moved = true; step[i] = k; a.visible = k === 0; b.visible = k === 1; }); if (!moved) return;
    for (const m of lump) { let n = 0; cellsAll.forEach(([, b], i) => { if (step[i] !== 2 || b.geometry !== m.geometry) return; (m.instanceMatrix.array as Float32Array).set(b.instanceMatrix.array as Float32Array, n * 16); n += b.count; }); m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
  };
  hollow.visible = false; return { group, hollow, colliders, update };
}
