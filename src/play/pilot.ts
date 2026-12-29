import * as THREE from 'three';
import { COURSES } from './courses';

/** Chỉ dùng khi phát triển: máy tự bay một đường bằng đúng các phím của người chơi, để biết đường ấy bay được và đặt mốc hạng. */
export function installPilot(game: any) {
  const w = window as any, V = THREE.Vector3;
  /** Vòng nào vướng đá, tường, mái: đo khoảng trống từ tâm ra tám phía. */
  w.rings = (id?: string) => COURSES.filter(c => !id || c.id === id).map(c => {
    game.trials.rings.lay(c.rings, new V(...c.start)); return `${c.id}: ` + c.rings.map((r, i) => { const { p, n } = game.trials.rings.at(i), u = new V(0, 1, 0).cross(n); if (u.lengthSq() < 0.01) u.set(1, 0, 0); u.normalize(); const v = n.clone().cross(u); let m = 99; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, h = game.world.raycast(p, u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a)), 30); if (h) m = Math.min(m, h.distance); } return `${i + 1}:${m.toFixed(0)}/${r[3] ?? 5}`; }).join(' ');
  }).join('\n');
  /** Bay thử; trả về giờ qua từng vòng và chỗ kẹt nếu có. `skill`: 1 là bay gắt, 0.6 là thong thả như người mới. `stop`: dừng ở giây ấy để ngắm hình. */
  w.pilot = (id: string, skill = 1, stop = 200) => {
    const c = COURSES.find(c => c.id === id)!, { trials, player: p, input, follow } = game; game.fly(c); input.active = true; input.down = new Set(); let log: string[] = [], seen = 0, last = 0, jumpCool = 0;
    for (let k = 0; trials.phase !== 'done' && trials.t < stop; k++) {
      input.pressed.clear(); const down = new Set<string>(), press = (s: string) => { input.pressed.add(s); down.add(s); };
      if (trials.phase === 'run') {
        const T = trials.rings.at(trials.next), aim = T.p.clone().setY(T.p.y - 1), d = aim.sub(p.pos), h = Math.hypot(d.x, d.z), up = d.y, yaw = Math.atan2(d.x, d.z);
        let dy = yaw - follow.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); follow.yaw += THREE.MathUtils.clamp(dy, -0.09 * skill, 0.09 * skill); follow.pitch += (THREE.MathUtils.clamp(Math.atan2(up, Math.max(h, 1)), -1.1, 0.9) - follow.pitch) * 0.25; jumpCool -= 1 / 60;
        const steep = Math.atan2(up, Math.max(h, 0.1)); down.add('KeyW');
        const gust = p.inUpdraft && up > 3;
        if (gust) { if (h < 5) down.delete('KeyW'); }
        else if (p.mode === 'ground') { down.add('ShiftLeft'); if ((up > 1 || h > 12) && jumpCool <= 0) { if (up > 14 && p.qi > 35) press('KeyF'); else press('Space'); jumpCool = 0.35 / skill; } }
        else if (p.mode === 'wall') { if (jumpCool <= 0 && p.qi < 20) { press('Space'); jumpCool = 0.5; } }
        else if (up > 3 && p.vel.y < 4 && jumpCool <= 0) { if ((up > 16 || p.jumps >= 3) && p.qi >= 30) press('KeyF'); else if (p.jumps < 3 && p.qi > 8) press('Space'); else down.add('Space'); jumpCool = 0.45 / skill; }
        else if (steep < -0.95 && h < 25) down.add('KeyC');
        else if (p.vel.y < 1.5 || p.mode === 'glide') { if (jumpCool <= 0 && p.dash <= 0 && skill > 0.8 && h > 25 && p.qi > 60 && up > -12 && Math.abs(dy) < 0.15) { press('ShiftLeft'); jumpCool = 0.8; } else down.add('Space'); }
      }
      input.down = down; game.step(1 / 60);
      if (trials.next !== seen || trials.phase === 'done') { log.push(`${trials.phase === 'done' ? trials.rings.count : trials.next}:${trials.t.toFixed(1)}`); seen = trials.next; last = trials.t; }
      if (trials.phase === 'run' && trials.t - last > 25) { log.push(`KẸT vòng ${trials.next + 1} ở ${p.pos.toArray().map((x: number) => x.toFixed(0))} ${p.mode} khí ${p.qi.toFixed(0)}`); break; }
    }
    input.down = new Set(); return `${id} ${trials.phase} ${trials.t.toFixed(2)}s | ${log.join(' ')}`;
  };
}
