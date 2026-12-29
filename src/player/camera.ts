import * as THREE from 'three';
import type { World } from '../world/world';
import type { Input } from '../core/input';
import { FEEL, type Player } from './controller';
import { U } from '../world/plant';
import { clamp, damp, mix } from '../core/noise';

/** Bám một điểm đang chạy bằng lò xo tắt dần tới hạn. Nghiệm tính đúng cho mọi độ dài bước, và chỉ trễ khi điểm kia đổi tốc độ: bay đều thì người đứng yên trên màn hình dù khung hình lúc nhanh lúc chậm. */
class Chase {
  e = 0; private v = 0; private x = 0;
  constructor(private k: number, private max: number) {}
  reset(x: number) { this.x = x; this.e = this.v = 0; }
  to(x: number, dt: number) {
    if (dt <= 0) return x + this.e; const { k, max } = this, u = (x - this.x) / dt, w = this.v - u, q = w + k * this.e, f = Math.exp(-k * dt);
    this.e = (this.e + q * dt) * f; this.v = (w - k * q * dt) * f + u; this.x = x; return x + max * Math.tanh(this.e / max); // càng gần mức trễ tối đa càng ghì lại, không chạm trần đánh cộp
  }
}

/** Đuổi theo một đích có thể nhảy bậc (tường vừa xen vào, vừa lùi ra) mà tốc độ vẫn đổi từ từ. */
class Ease {
  private v = 0;
  constructor(public x: number) {}
  set(x: number) { this.x = x; this.v = 0; }
  to(t: number, k: number, dt: number) { const e = this.x - t, q = this.v + k * e, f = Math.exp(-k * dt); this.x = t + (e + q * dt) * f; this.v = (this.v - k * q * dt) * f; return this.x; }
}

const A = new THREE.Vector3(), N = new THREE.Vector3(), P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), P2 = new THREE.Vector3();
export class Follow {
  yaw = 0; pitch = -0.12; dist = 5.4; sens = 0.0023; invert = false;
  private d = new Ease(5.4); private shy = [new Ease(0), new Ease(0), new Ease(0)]; private roll = 0; private shake = 0; private first = true; private t = 0; private mx = 0; private my = 0; private helm = 0; private tx = 0; private ty = 0; private fly = 0; private ride = 0; private side = 0; private rise = 1.42; /** Lùi thêm mấy mét khi đang khoá yêu thú, cho cả hai cùng nằm trong khung hình. */ wide = 0; private wideK = 0; /** Lưng máy vướng đất đá tới đâu, 0 là thoáng: lúc khoá mục tiêu thì nâng máy lên thay vì chui xuống đất. */ tight = 0;
  private at = [new Chase(9, 2.4), new Chase(10, 1.1), new Chase(9, 2.4)]; private room = new Ease(1); private head = new Ease(1); private spot = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  constructor(public cam: THREE.PerspectiveCamera, private world: World) {}
  get forward() { return new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)); }
  kick(k: number) { if (this.shake < 0.05) this.t = 0; this.shake = Math.max(this.shake, k); }
  snap() { this.first = true; }

  look(input: Input, dt: number, p: Player) {
    // chuột rê tới đâu góc nhìn trôi theo tới đó trong vài khung hình, nên nét xoay liền chứ không nhảy nấc
    const s = this.sens * FEEL.sens, k = damp(42, dt); this.mx += input.mx * s; this.my += input.my * s; const x = this.mx * k, y = this.my * k; this.mx -= x; this.my -= y;
    // đang lượn thì A, D bẻ lái cả vòng bay
    this.helm = mix(this.helm, p.mode === 'glide' || p.mode === 'sword' ? input.axis().r : p.mode === 'fly' ? input.axis().r * p.wing : 0, damp(9, dt));
    // cần phải: đẩy nhẹ thì xoay rất chậm để ngắm, đẩy hết thì xoay nhanh
    const r = input.pad.right, c = r.m ** 0.8 * FEEL.stick, q = damp(20, dt); this.tx = mix(this.tx, r.x * c * 3.1, q); this.ty = mix(this.ty, r.y * c * 2, q);
    const bank = this.helm * 1.25 * FEEL.turn, most = 1.9 * FEEL.turn; // đang lượn mà giữ cần thì góc nhìn không xoay nhanh hơn thân bẻ lái, kẻo vượt quá nửa vòng là người quay ngược lại
    this.yaw -= x + (p.mode === 'glide' || p.mode === 'sword' ? clamp(this.tx + bank, -most, most) : this.tx + bank) * dt; this.pitch = clamp(this.pitch - (y + this.ty * dt) * (this.invert ? -1 : 1), -1.35, 1.1);
    this.dist = clamp(this.dist + input.wheel * 0.5, 3, 11);
  }
  /** `side`: bên tay đang dẫn lúc lượn (1 phải, -1 trái); máy quay nhích sang bên ấy để trước mặt người có khoảng thoáng. */
  update(dt: number, p: Player, side = 0) {
    this.t += dt; const fast = clamp((p.speed - 12) / 34, 0, 1), fl = this.fly = mix(this.fly, p.mode === 'glide' || p.mode === 'dive' || p.mode === 'sword' ? 1 : p.aloft ? 0.35 + 0.65 * p.wing : 0, damp(2.4, dt)); this.ride = mix(this.ride, p.mode === 'sword' ? 1 : p.aloft ? 0.6 : 0, damp(2.4, dt)); this.side = mix(this.side, side, damp(1.3, dt));
    this.rise = mix(this.rise, mix(1.42, 1.66, fl), damp(6, dt)); const { x, y, z } = p.pos, [ax, ay, az] = this.at, first = this.first; if (first) { ax.reset(x); ay.reset(y); az.reset(z); this.first = false; }
    const W = this.world, f = this.forward, back = f.clone().negate(), right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    // điểm nhìn trôi trễ sau người nên có thể lọt vào tường hay sàn: dò từ ngực người ra, lên xuống trước rồi ngang, rút lại vừa đủ để còn ở ngoài
    const free = (o: THREE.Vector3, v: THREE.Vector3) => { const l = v.length(), h = l > 0.02 && !p.arc ? W.raycast(o, A.copy(v).divideScalar(l), l + 0.3) : null; return h ? clamp((h.distance - 0.3) / l, 0, 1) : 1; };
    const chest = new THREE.Vector3(x, y + 1.15, z), dy = new THREE.Vector3(0, ay.to(y, dt) + this.rise - chest.y, 0), dh = new THREE.Vector3(ax.to(x, dt) - x, 0, az.to(z, dt) - z).addScaledVector(right, mix(0.28, this.side * 0.34, fl));
    const head = free(chest, dy); if (first) this.head.set(head); const hs = this.head.to(head, head < this.head.x ? 22 : 12, dt), open = chest.clone().addScaledVector(dy, Math.min(head, hs));
    const room = free(open, dh); if (first) this.room.set(room); const rs = this.room.to(room, room < this.room.x ? 22 : 9, dt), piv = chest.clone().addScaledVector(dy, hs).addScaledVector(dh, rs); open.addScaledVector(dh, Math.min(room, rs)); // `piv` rút lại từ từ nên có thể còn lấn vào đá một thoáng; `open` luôn ở ngoài, dùng để dò
    // bay thì lại gần cho thấy rõ dáng người; càng nhanh ống kính càng rộng nên máy càng sát
    this.wideK = mix(this.wideK, this.wide, damp(1.8, dt)); const want = this.wideK + this.dist * mix(mix(1, 0.86, fl), 1.06, this.ride) + fast * mix(1.1, -0.35, fl) + p.boost * 0.7;
    // ba tia xoè nhẹ ra sau, lấy tia ở giữa: vật mảnh như cột đèn, lan can chỉ chắn một tia thì kệ, máy khỏi giật vào giật ra; tường và mái thì chắn cả ba
    const [, near] = [-0.55, 0, 0.55].map(s => { const d = back.clone().multiplyScalar(want).addScaledVector(right, s).normalize(); return W.raycast(open, d, want + 0.4)?.distance ?? 1e3; }).sort((a, b) => a - b), lim = Math.min(want, Math.max(0.9, near - 0.4));
    // cần máy co duỗi có gia tốc chứ không giật cục; lọt sau vách trong chớp mắt cũng không sao, vì mặt trong của tường không vẽ ra. Nhào qua mép mái chỉ là một nhịp: giữ nguyên khoảng cách
    this.tight = mix(this.tight, 1 - Math.min(1, lim / want), damp(7, dt)); if (first) this.d.set(lim); this.d.to(lim, lim > this.d.x ? 3.6 : p.arc ? 2 : this.wide ? 34 : 13, dt);
    // sát mặt đá thì lách ra cho mép khung hình khỏi cắt vào; lỡ chui qua mặt ngói thì vẫn đẩy về phía có người, không đảo chiều
    const eye = this.cam.position.copy(piv).addScaledVector(back, this.d.x), hit = W.bvh.closestPointToPoint(eye, this.spot, 0, 0.36); A.set(0, 0, 0);
    if (hit && hit.distance < 0.36) {
      const g = W.bvh.geometry, q = g.getAttribute('position'), i = hit.faceIndex * 3, at = (v: THREE.Vector3, j: number) => v.fromBufferAttribute(q as THREE.BufferAttribute, g.index ? g.index.getX(j) : j);
      at(P0, i); at(P1, i + 1); at(P2, i + 2); N.subVectors(P1, P0).cross(P2.sub(P0)).normalize(); if (N.dot(P1.subVectors(open, hit.point)) < 0) N.negate(); // mặt đá ngoảnh về phía người
      A.subVectors(eye, hit.point); if (A.dot(N) > 1e-3) A.multiplyScalar(0.36 / hit.distance - 1); else A.copy(N).multiplyScalar(0.36 + hit.distance);
    }
    (['x', 'y', 'z'] as const).forEach((a, i) => { const q = this.shy[i]; if (first) q.set(A[a]); eye[a] += q.to(A[a], 15, dt); });
    if (eye.y < 0.5) eye.y = 0.5;
    // cần máy co vào mất chừng một phần năm giây; trong lúc ấy mái hay tường xen vào giữa thì mở lỗ nhìn xuyên, không để người chơi thấy cả màn hình là ngói
    A.subVectors(chest, eye); const gap = A.length(), hid = W.raycast(eye, A.divideScalar(gap), gap - 0.3) || W.raycast(chest, A.negate(), gap - 0.05); U.uVeil.value = mix(U.uVeil.value, hid && !first ? 1 : 0, damp(hid ? 60 : 9, dt));
    // rung bắt đầu từ đúng chỗ đang đứng: chúi xuống trước rồi mới lắc, không nhảy cóc
    this.shake = Math.max(0, this.shake - dt * 2.6); const s = this.shake * this.shake * 0.14 * (1 - Math.exp(-this.t * 30)); eye.x += Math.sin(this.t * 41) * s * 0.7; eye.y -= Math.sin(this.t * 53) * s;
    this.cam.lookAt(this.cam.position.clone().add(f));
    this.roll = mix(this.roll, fl * clamp(-p.yawRate * 0.10, -0.17, 0.17), damp(3.2, dt)); this.cam.rotateZ(-this.roll);
    const fov = 58 + fast * mix(17, 13, fl) + p.boost * 11; this.cam.fov = mix(this.cam.fov, fov, damp(p.boost > 0.5 ? 11 : 4, dt)); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); // để mũi tên chỉ đường và hiệu ứng tính theo đúng khung hình này
  }
}
