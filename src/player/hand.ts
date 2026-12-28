import * as THREE from 'three';
import { taperTube } from '../world/builder';

const V = THREE.Vector3;

/** Bàn tay: lòng bàn tay, năm ngón có khớp và móng; `curl` là độ gập từng ngón (trỏ đến út). */
export function handGeometry(s: number, curl: number[]) {
  const g: THREE.BufferGeometry[] = [], P = (a: number[][]) => a.map(p => new V(p[0], p[1], p[2]));
  g.push(taperTube(P([[0, 0.03, 0], [0, 0, 0], [0, -0.028, 0.002], [0, -0.062, 0.004], [0, -0.080, 0.005], [0, -0.087, 0.005]]), [0.024, 0.0245, 0.034, 0.0385, 0.036, 0.026], 18, 0.40).rotateY(Math.PI / 2));
  curl.forEach((c, i) => {
    const z = 0.027 - i * 0.018, L = [0.068, 0.076, 0.070, 0.055][i], pts = [new V(0, -0.068, z)], rad = [0.0092]; let a = 0.05;
    for (const [f, r] of [[0.46, 0.0086], [0.32, 0.0078], [0.22, 0.0066]]) { // giữa đốt thon, khớp phồng
      a += c * (f === 0.46 ? 0.8 : 1); const q = pts[pts.length - 1], d = new V(-s * Math.sin(a), -Math.cos(a), z * 0.10); pts.push(q.clone().addScaledVector(d, L * f * 0.55)); rad.push(r * 0.92); pts.push(q.clone().addScaledVector(d, L * f)); rad.push(r);
    }
    const e = pts[pts.length - 1].clone().addScaledVector(pts[pts.length - 1].clone().sub(pts[pts.length - 2]).normalize(), 0.005); pts.push(e); rad.push(0.0032);
    g.push(taperTube(pts, rad, 10));
  });
  g.push(taperTube(P([[0, -0.012, 0.018], [-s * 0.004, -0.035, 0.038], [-s * 0.010, -0.056, 0.048], [-s * 0.014, -0.070, 0.050], [-s * 0.018, -0.086, 0.048], [-s * 0.019, -0.091, 0.047]]), [0.014, 0.0135, 0.0102, 0.0098, 0.0080, 0.0036], 10));
  return g;
}
