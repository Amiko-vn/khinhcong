import { MeshBVH } from 'three-mesh-bvh';
import * as pose from './player/pose';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Chỉ dùng khi phát triển: điều khiển game bằng kịch bản từ console để kiểm tra từng chiêu. */
export function installDebug(game: any) {
  const w = window as any; w.game = game; w.pose = pose;
  w.keys = (...k: string[]) => { game.input.down = new Set(k); };
  w.tap = (k: string) => game.input.pressed.add(k);
  w.look = (y: number, p: number) => { game.follow.yaw = y; game.follow.pitch = p; };
  w.run = (s: number) => {
    for (let i = 0; i < Math.round(s * 60); i++) game.step(1 / 60);
    game.draw(); const p = game.player;
    return `${p.mode} [${p.pos.toArray().map((x: number) => x.toFixed(1))}] v${p.speed.toFixed(1)} qi${p.qi.toFixed(0)} j${p.jumps}`;
  };
  w.put = (x: number, y: number, z: number, yaw = 0, pitch = -0.1) => {
    game.player.spawn(new game.THREE.Vector3(x, y, z), yaw); w.look(yaw, pitch); game.follow.snap(); game.hero.snap(); w.keys();
  };
  w.view = (x: number, y: number, z: number, tx: number, ty: number, tz: number, f = 58) => {
    const c = game.cam; c.position.set(x, y, z); c.fov = f; c.updateProjectionMatrix(); c.lookAt(tx, ty, tz); game.world.followSun(new game.THREE.Vector3(tx, ty, tz)); game.draw();
  };
  /** Cho máy độ kiếp thử. `mode`: still đứng yên, straight bay thẳng, turn chỉ bẻ lái, dodge lướt sang bên; `late`: phản ứng chậm mấy giây sau khi cột đỏ lên. `realm`: thiên kiếp của cảnh giới thứ mấy (0 lên Trúc Cơ, 1 lên Kim Đan, 2 lên Nguyên Anh). `parry`: đạo khổng lồ thì đỡ bằng chưởng. Ghi đè tu vi đang có. */
  w.trial = (mode: string, late = 0.25, stop = 99, realm = 0, parry = false) => {
    const S = game.storm, P = game.player, tick = () => game.step(1 / 60), log: string[] = []; let yaw = 0, last = '', done: any = null, i = 0;
    S.stop(); game.save.realm = realm; game.save.power = 0; game.path.add(1e7); w.put(-40, 183.5, -160, 0, 0); w.run(1.2); w.tap('KeyG'); for (let g = 0; !S.on && g < 300; g++) tick();
    if (mode !== 'still') { w.keys('KeyW'); for (let q = 0; q < 60; q++) tick(); w.tap('KeyF'); }
    for (; S.on && S.fired < stop && i < 5400; i++) {
      const k = S.marks.filter((m: any) => m.on).sort((a: any, b: any) => b.t - b.warn - a.t + a.warn || +b.main - +a.main)[0];
      if (mode !== 'still') {
        const low = P.pos.y < 150; if (mode !== 'straight' && Math.hypot(P.pos.x + 40, P.pos.z + 110) > 110) yaw += (((Math.atan2(-40 - P.pos.x, -110 - P.pos.z) - yaw + 9.42) % 6.283) - 3.14159) * 0.02;
        w.look(yaw, low ? 0.35 : -0.05); w.keys('Space', 'KeyW'); if (P.mode === 'ground') { w.keys('KeyW'); if (i % 30 === 0) w.tap('Space'); } if (low && P.qi > 60 && i % 90 === 0) w.tap('KeyF');
        const L = S.loong, dive = L?.state === 'lock' || L?.state === 'dive'; const giant = k && k.r > 9; if (parry && dive && L.t > (L.state === 'lock' ? 0.35 : 0) && !P.palm) { const d = L.head.clone().sub(P.pos); w.look(yaw = Math.atan2(d.x, d.z), Math.atan2(d.y - 1.2, Math.hypot(d.x, d.z))); w.tap('KeyE'); } if (giant && parry && k.t > k.warn - 1.2 && !P.palm) { w.look(yaw, 0.2); w.tap('KeyE'); }
        const red = k && !(giant && parry) && k.t > k.warn - k.lock + late || (!parry && L?.state === 'lock' && L.t > late), key = k ? S.marks.indexOf(k) + S.fired * 10 : `L${S.fired}`;
        if (mode === 'dodge' && red && done !== key) { done = key; w.look(yaw += 1.5, 0.1); w.keys(); w.tap('ShiftLeft'); } if (mode === 'turn' && red) w.look(yaw += 0.05, -0.05);
        if (mode === 'dodge') { // ba thế của những cảnh giới trên Luyện Hư
          const W = S.wheel, H = S.hand; if (W.on && W.t > 1.7) { const r = Math.hypot(P.pos.x - W.c.x, P.pos.z - W.c.z); w.keys('KeyW'); if (W.side.some((s: number) => s * W.way > 0 && s * W.way * Math.max(3, r) < 6 + late * 10) && P.dash <= 0) w.tap('ShiftLeft'); }
          if (H.on && H.t > 1.95 + late) { if (parry) { if (H.t > 2.5 && !P.palm) w.tap('KeyE'); } else if (done !== `H${S.fired}`) { done = `H${S.fired}`; w.look(yaw += 1.5, 0); w.keys('KeyW'); w.tap('ShiftLeft'); } else w.keys('KeyW', 'ShiftLeft'); }
          if (S.sea.on && S.sea.t > 0.4 + late) w.keys('Space', 'ShiftLeft', 'KeyW');
        }
      }
      tick(); const now = `${S.fired}:${S.hits}`; if (now !== last) log.push(last = now);
    }
    w.keys(); return `${mode} ${late} ${(i / 60).toFixed(1)}s ${log.join(' ')} cảnh giới ${game.save.realm} khí ${P.qi.toFixed(0)}`;
  };
  /** Cho máy đánh thử ổ số `i` ở cảnh giới `realm`, chỉ bằng phím như người chơi. `late`: mấy giây sau khi yêu thú ra đòn mới né; `arts`: có dùng pháp thuật không; `skill`: khả năng né mỗi đòn, 0 tới 1. */
  w.duel = (i: number, realm: number, { late = 0.25, arts = true, skill = 0.75, max = 180 } = {}) => {
    const B = game.beasts, P = game.player, S = game.save, out = { win: false, down: 0, hurt: 0, t: 0, near: 0, used: {} as Record<string, number> }; S.realm = realm; S.power = 0; game.path.add(1); game.vital.full(); P.cool.fill(0); B.calm(); if (B.foes[i]) B.group.remove(B.foes[i].group); const f = B.spawn(i), h = f.lair.at; let wasT = false, dodge = false, side = 1, hp = game.vital.hp, d0 = 0;
    w.put(h[0] + 3, h[1] + 2, h[2] + 3, 0, 0); let act = 0; w.tap('KeyV');
    for (let n = 0; n < max * 60; n++) {
      const t = n / 60, danger = f.danger && !f.dead; if (danger && !wasT) { dodge = Math.random() < skill; d0 = t; } wasT = danger; if (!B.lock && n % 30 === 0 && !f.dead) w.tap('KeyV'); const d = f.heart.sub(P.pos), l = d.length();
      const strike = f.state === 'bo' || f.state === 'huc' || (f.state === 'quan' && f.t > 2.2); if (n % 90 === 0) side *= -1; w.keys(side > 0 ? 'KeyD' : 'KeyA', ...(l > 16 && f.state !== 'quan' ? ['KeyW'] : []));
      if (strike && dodge && l < (f.state === 'quan' ? 99 : 14) && t - d0 > late) { w.tap('ShiftLeft'); dodge = false; } if (P.pos.y < h[1] - 6 && n % 40 === 0) w.tap('Space');
      if (f.dead) { out.win = true; out.t = t; break; }
      if (l < 30 && (act -= 1 / 60) <= 0 && !P.palm) { const k = arts && realm > 3 && !P.cool[4] && P.qi > 62 ? 'Digit5' : arts && realm > 2 && !P.cool[3] && P.qi > 48 ? 'Digit4' : arts && realm > 1 && !P.cool[2] && P.qi > 45 ? 'Digit3' : arts && realm > 0 && !P.cool[1] && P.qi > 40 ? 'Digit2' : arts && !P.cool[0] && P.qi > 34 ? 'Digit1' : f.state === 'gam' && P.qi > 40 ? 'KeyE' : 'Mouse0'; w.tap(k); act = k === 'Mouse0' ? 0.12 : 0.4; out.used[k] = (out.used[k] ?? 0) + 1; }
      game.step(1 / 60); const v = game.vital.hp; if (v < hp - 1) { out.hurt += hp - v; out.near++; } if (v > hp + 30 && hp < 40 && n > 60) { out.down++; w.put(h[0] + 3, h[1] + 2, h[2] + 3, 0, 0); } hp = v; out.t = t;
    }
    w.keys(); w.run(4); return { ...out, hurt: Math.round(out.hurt), t: +out.t.toFixed(1), power: S.power, left: Math.round(f.hp) };
  };
  /** Đo mức xuyên. Tóc: phần trăm nút lún quá 2 mm và chỗ sâu nhất. Áo dưới đai: từng mặt áo so với chân, bàn tay, và lớp ngoài có tụt vào sau lớp trong không. `raw`: trả số để cộng dồn. */
  w.clip = (raw = false) => {
    const T = game.THREE, h = game.hero, q = new T.Vector3(), n = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), group: Record<string, any[]> = {};
    h.root.updateMatrixWorld(true);
    const legs = new Set([h.tL, h.kL, h.fL, h.tR, h.kR, h.fR]), hands = new Set([h.handL, h.handR]);
    h.root.traverse((o: any) => { // chia theo khớp giữ mỗi tam giác, vì các phần cùng chất liệu đã gộp làm một lưới
      if (!o.isSkinnedMesh || o.material.transparent) return; const S = o.geometry, I = S.index.array, P = new Float32Array(S.attributes.position.count * 3), si = S.attributes.skinIndex, sw = S.attributes.skinWeight, part: Record<string, number[]> = {};
      for (const i of new Set<number>(I)) { o.getVertexPosition(i, q).applyMatrix4(o.matrixWorld); P[i * 3] = q.x; P[i * 3 + 1] = q.y; P[i * 3 + 2] = q.z; }
      for (let f = 0; f < I.length; f += 3) { let j = 0; for (let k = 1; k < 4; k++) if (sw.getComponent(I[f], k) > sw.getComponent(I[f], j)) j = k; const bone = o.skeleton.bones[si.getComponent(I[f], j)]; (part[legs.has(bone) ? 'leg' : hands.has(bone) ? 'hand' : 'rest'] ??= []).push(I[f], I[f + 1], I[f + 2]); }
      for (const k in part) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(part[k]); (group[k] ??= []).push(g); }
    });
    const solid = (gs: any[]) => { const g = gs.length > 1 ? mergeGeometries(gs) : gs[0]; return [new MeshBVH(g), g]; };
    /** Độ sâu của điểm q dưới mặt; `edge`: bỏ qua khi điểm gần nhất nằm trên mép hở của mặt vải. */
    const depth = ([bvh, g]: any, max: number) => {
      const hit = bvh.closestPointToPoint(q, {}, 0, max); if (!hit || hit.distance > max) return 0;
      const I = g.index.array, P = g.attributes.position, f = hit.faceIndex * 3; a.fromBufferAttribute(P, I[f]); b.fromBufferAttribute(P, I[f + 1]); c.fromBufferAttribute(P, I[f + 2]);
      n.copy(b).sub(a).cross(c.sub(a)).normalize(); const d = q.clone().sub(hit.point), k = d.dot(n); return k < 0 && -k > 0.8 * d.length() ? -k : 0;
    };
    const out: any = {}, note = (name: string, kind: string, hit: number, all: number, deep: number) => { if (raw) (out[name] ??= {})[kind] = [hit, all, deep]; else out[name] = `${out[name] ?? ''}${kind} ${((hit / all) * 100).toFixed(1)}% ${(deep * 1000).toFixed(0)}mm  `; };
    const body = solid(Object.values(group).flat());
    h.mane.sheets.forEach((s: any, i: number) => { // tóc: các nút dây của từng tấm
      const { p } = h.mane, at = h.mane.mesh.position, step = h.mane.len.length / h.mane.sheets.reduce((n: number, x: any) => n + x.cols, 0); let hit = 0, deep = 0, all = 0;
      for (let c = 0; c < s.cols; c++) for (let r = s.pin; r < s.rows; r++) { const j = ((h.mane.row0[i] + c) * step + r) * 3; all++; q.set(p[j], p[j + 1], p[j + 2]).add(at); const d = depth(body, 0.06); if (d > 0.002) { hit++; deep = Math.max(deep, d); } }
      note(['tóc buông', 'đuôi tóc', 'mai trái', 'mai phải'][i] ?? `tóc ${i}`, 'thân', hit, all, deep);
    });
    const leg = solid(group.leg), hand = group.hand ? solid(group.hand) : null, M = h.hips.matrixWorld, skins = h.gown.drape.faces, names = ['tà trước', 'vạt sau', 'tà trái', 'tà phải', 'lót trái', 'lót phải'];
    const sheet = skins.map((f: any) => { const g = new T.BufferGeometry(), I: number[] = [], W = f.cols; g.setAttribute('position', new T.BufferAttribute(new Float32Array(f.M), 3)); for (let j = 0; j < f.rows - 1; j++) for (let i = 0; i < W - 1; i++) { const o = j * W + i; f.out < 0 ? I.push(o, o + 1, o + W, o + 1, o + W + 1, o + W) : I.push(o, o + W, o + 1, o + 1, o + W, o + W + 1); } g.setIndex(I); return [new MeshBVH(g), g]; });
    skins.forEach((f: any, i: number) => {
      const W = f.cols, H = f.rows; if (f.plain && !h.gown.drape.wide) return; let lk = 0, lm = 0, hk = 0, hm = 0, all = 0;
      for (let v = W * 3; v < W * H; v++) { all++; q.fromArray(f.M, v * 3).applyMatrix4(M); let d = depth(leg, 0.062); if (d > 0.002) { lk++; if (w.dau) w.dau.push([i, f.M[v * 3], f.M[v * 3 + 1], f.M[v * 3 + 2], d]); lm = Math.max(lm, d); } if (hand) { d = depth(hand, 0.04); if (d > 0.002) { hk++; hm = Math.max(hm, d); } } }
      note(names[i], 'chân', lk, all, lm); note(names[i], 'tay', hk, all, hm);
      for (const u of i === 0 ? [2, 3, 4, 5] : i === 1 ? [2, 3] : i === 2 ? [4] : i === 3 ? [5] : []) {
        const U = skins[u]; if (U.plain && !h.gown.drape.wide) continue; let k = 0, m = 0;
        // xét cả hai chiều: đỉnh lớp ngoài tụt vào trong, và đỉnh lớp trong chòi ra trước lớp ngoài
        for (const [A, B, side] of [[i, u, -1], [u, i, 1]]) {
          const X = skins[A], bw = skins[B].cols, bh = skins[B].rows, I = sheet[B][1].index.array, P = sheet[B][1].attributes.position;
          for (let v = X.cols * 3; v < X.cols * X.rows; v++) {
            q.fromArray(X.M, v * 3); const hit = sheet[B][0].closestPointToPoint(q, {}, 0, 0.02); if (!hit || hit.distance > 0.02) continue; const t = hit.faceIndex * 3; if ([I[t], I[t + 1], I[t + 2]].some(x => x % bw === 0 || x % bw === bw - 1 || x >= bw * (bh - 1))) continue;
            a.fromBufferAttribute(P, I[t]); b.fromBufferAttribute(P, I[t + 1]); c.fromBufferAttribute(P, I[t + 2]); n.copy(b).sub(a).cross(c.sub(a)).normalize(); const d = q.sub(hit.point).dot(n) * side; if (d > 0.002) { k++; m = Math.max(m, d); }
          }
        }
        note(names[i], 'sau ' + names[u], k, all, m);
      }
    });
    return out;
  };
}
