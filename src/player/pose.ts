import * as THREE from 'three';
import type { Player } from './controller';
import { clamp, mix, sstep } from '../core/noise';
import { PICK } from './motion';

/** Tư thế nền theo trạng thái: góc của từng khớp (radian). Lò xo, nhịp bước và chưởng cộng thêm ở `character.ts`. */
export type Pose = Record<string, number>;
/** ik: chân bám đất; stp: bước tấn (dương là chân phải ra trước); hip: hông dời ngang, dời dọc; hp: hông so với trục thân; sp: lưng so với hông; lk: hướng nhìn trong hệ đường bay; a, e, v, w: vai, khuỷu, vặn cẳng tay, cổ tay; t, k, f: đùi, gối, mũi chân. */
export const KEYS = ['ik', 'stp', 'hipX', 'hipY', 'pitch', 'bank', 'hpX', 'hpY', 'hpZ', 'spX', 'spY', 'spZ', 'lkX', 'lkY', 'lkZ', 'aLx', 'aLy', 'aLz', 'aRx', 'aRy', 'aRz', 'eL', 'eR', 'vL', 'vR', 'wL', 'wR', 'wLz', 'wRz', 'tLx', 'tLy', 'tLz', 'tRx', 'tRy', 'tRz', 'kL', 'kR', 'fL', 'fR'];
/** t: đồng hồ của nhân vật; lead: bên dẫn (1 phải, -1 trái), side: bên dẫn đang chuyển dần; impact: độ mạnh cú đáp gần nhất; air: đã lượn bao lâu; still: đã đứng hay dạo bước thong thả bao lâu; brake: đang hãm gấp cỡ nào; spin, flip, roll: đi được mấy phần vòng xoay, vòng lộn, vòng lăn. bank: đang nghiêng vào cua cỡ nào; wave: pha của nhịp gió nâng người lúc lượn; load: gia tốc đang chịu, trong hệ đã nghiêng theo cua (m/s²). */
export interface Mood { t: number; lead: number; side: number; impact: number; air: number; still: number; brake: number; spin: number; flip: number; roll: number; bank: number; wave: number; dive: number; /** Đã ngồi xuống tĩnh toạ được mấy phần. */ sit: number; load: THREE.Vector3 }
/** Gió lúc bay, tính theo phần của gió ngược: `side`: tạt về phía sau tay dẫn; `sway`, `gust`: đổi chiều chậm và nhanh; `lift`, `swell`: hất lên đều và theo đợt. */
export const WIND = { side: 0.9, sway: 0.38, gust: 0.20, lift: 0.46, swell: 0.18 };
/** Phần uốn của lưng nằm ở thắt lưng; còn lại ở giữa lưng. */
export const WAIST = 0.45;

type N3 = [number, number, number];
const V = THREE.Vector3, Q = new THREE.Quaternion(), R = new THREE.Quaternion(), E = new THREE.Euler(), u = new V(), f = new V(), n = new V(), x = new V(), z = new V();
const turn = (a: number, b: number, c: number) => Q.multiply(R.setFromEuler(E.set(a, b, c, 'YXZ')));
/** Chuyển từ hệ đường bay (x trái, y lên, z tới) sang hệ của hông hoặc ngực, theo chính các góc thân của tư thế. */
function into(P: Pose, chest: boolean) { Q.identity(); turn(P.pitch, 0, 0); turn(P.hpX, P.hpY, P.hpZ); if (chest) for (const k of [WAIST, 1 - WAIST]) turn(P.spX * k, P.spY * k, P.spZ * k); Q.invert(); }
/** Tay: hướng bắp tay; khuỷu gập; bắp tay xoay (0 gập ra trước, dương gập lên hoặc ra ngoài, âm gập vào trong; vai người chỉ xoay trong khoảng ±1.6); hướng lòng bàn tay; cổ tay gập về lòng (âm là ngửa lên), lệch sang bên. */
type Arm = [N3, number, number, N3, number?, number?];
function arm(P: Pose, s: number, [U, flex, tw, N, bend = 0, dev = 0]: Arm) {
  const k = s > 0 ? 'L' : 'R'; u.set(...U).normalize().applyQuaternion(Q); n.set(...N).normalize().applyQuaternion(Q); const X = Math.asin(clamp(-u.z, -1, 1)), Z = Math.atan2(s * u.x, -u.y);
  P[`a${k}x`] = X; P[`a${k}y`] = tw; P[`a${k}z`] = Z; P[`e${k}`] = -flex; P[`w${k}z`] = bend; P[`w${k}`] = dev;
  R.setFromEuler(E.set(X, s * tw, s * Z, 'ZXY')); x.set(1, 0, 0).applyQuaternion(R); z.set(0, Math.sin(flex), Math.cos(flex)).applyQuaternion(R); const a = n.dot(x), b = n.dot(z);
  P[`v${k}`] = clamp(s > 0 ? -Math.atan2(b, -a) : Math.atan2(-b, a), -1.5, 1.5);
}
/** Chân: hướng đùi, gối gập, đùi xoay ra ngoài, mũi chân duỗi. */
type Leg = [N3, number, number, number];
function leg(P: Pose, s: number, [T, flex, tw, toe]: Leg) {
  const k = s > 0 ? 'L' : 'R'; u.set(...T).normalize().applyQuaternion(Q); P[`t${k}x`] = Math.atan2(-u.z, -u.y); P[`t${k}y`] = tw; P[`t${k}z`] = Math.asin(clamp(s * u.x, -1, 1)); P[`k${k}`] = flex; P[`f${k}`] = toe;
}
/** Dáng mẫu, vẽ cho bên phải dẫn: thân, tay dẫn (phải), tay sau (trái), chân co (phải), chân duỗi (trái). */
export function figure(body: Partial<Pose>, R1: Arm, L1: Arm, r: Leg, l: Leg): Pose {
  const P: Pose = {}; for (const k of KEYS) P[k] = body[k] ?? 0;
  into(P, true); arm(P, -1, R1); arm(P, 1, L1); into(P, false); leg(P, -1, r); leg(P, 1, l); return P;
}
/** Cổ tay đặt tại một điểm trong hệ ngực, khuỷu chĩa về phía `pole`; dùng cho tay ôm gối, tay vòng trên đầu. */
export function rest(P: Pose, s: number, W: N3, pole: N3, N: N3, bend = 0, dev = 0) {
  const t = new V(...W).sub(new V(s * 0.17, 0.368, -0.004)), l = Math.min(0.535, t.length()), T = t.normalize(), K = new V(...pole); K.addScaledVector(T, -K.dot(T)).normalize();
  const al = Math.acos(clamp(l / 0.54, -1, 1)), U = T.clone().multiplyScalar(Math.cos(al)).addScaledVector(K, Math.sin(al)); f.copy(T).multiplyScalar(l).addScaledVector(U, -0.27).normalize();
  f.applyQuaternion(R.setFromEuler(E.set(Math.asin(clamp(-U.z, -1, 1)), 0, Math.atan2(U.x, -U.y), 'ZXY')).invert()); Q.identity(); arm(P, s, [U.toArray() as N3, al * 2, s * Math.atan2(f.x, f.z), N, bend, dev]); return P;
}

const NONE: Arm = [[0.5, -0.8, 0], 0, 0, [0, 0, -1]];
export const FIG: Record<string, Pose> = {
  // lượn: cả người thành một đường chéo từ tay dẫn tới mũi chân sau, ngực mở về phía tay dẫn, gối trước co cao
  glide: figure({ pitch: 0.46, hpY: -0.56, hpZ: 0.12, spX: -0.22, spY: -0.06, spZ: 0.12, lkY: -0.18 },
    [[-0.72, 0.44, 0.54], 0.42, 1.0, [0.1, -0.75, 0.65], -0.20], [[0.70, -0.36, -0.60], 0.54, 0.75, [-0.2, -0.8, -0.55], 0.10],
    [[-0.62, -0.38, 0.68], 1.95, 0.36, 0.80], [[0.22, -0.82, -0.53], 0.18, 0.05, 1.0]),
  // hạc xoè cánh, lúc bay chậm: hai tay mở rộng mà mềm, cao thấp lệch nhau, một chân co ra sau chân kia
  float: figure({ pitch: 0.24, hpY: -0.26, hpZ: 0.10, spX: -0.14, spY: -0.10, spZ: 0.08, lkY: -0.08 },
    [[-0.84, 0.16, 0.50], 0.42, 0.80, [0.1, -1, 0.2], 0.20], [[0.80, -0.42, -0.42], 0.46, 0.70, [-0.2, -0.97, 0], 0.26],
    [[-0.44, -0.56, 0.70], 1.85, 0.42, 0.8], [[0.10, -0.95, -0.28], 0.16, 0.05, 0.95]),
  // lao nhanh: người gần nằm theo gió, hai tay dang chếch về sau như cánh én
  swift: figure({ pitch: 1.02, hpY: -0.26, hpZ: 0.08, spX: -0.28, spY: -0.10, spZ: 0.06, lkY: -0.06 },
    [[-0.84, 0.06, -0.54], 0.24, 0.80, [0, -0.95, -0.2], 0.05], [[0.78, -0.08, -0.62], 0.30, 0.72, [-0.1, -0.95, -0.2], 0.05],
    [[-0.26, -0.80, -0.40], 1.30, 0.25, 0.95], [[0.12, -0.42, -0.90], 0.10, 0, 1.1]),
  // vút lên: tay dẫn chỉ trời, người kéo dài
  soar: figure({ pitch: 0.18, hpY: -0.32, hpZ: 0.10, spX: -0.24, spY: -0.14, spZ: 0.10, lkY: -0.10 },
    [[-0.46, 0.80, 0.42], 0.24, 0.90, [0.1, -0.5, 0.85], 0.05], [[0.62, -0.72, -0.36], 0.34, 0.60, [-0.3, -0.85, -0.4], 0.10],
    [[-0.44, -0.50, 0.76], 1.80, 0.30, 0.85], [[0.14, -0.94, -0.36], 0.12, 0.05, 1.05]),
  // sà xuống: thu cánh, một tay dẫn thấp về phía đích
  stoop: figure({ pitch: 0.80, hpY: -0.30, hpZ: 0.08, spX: -0.20, spY: -0.10, spZ: 0.06, lkY: -0.08 },
    [[-0.52, -0.30, 0.80], 0.30, 0.70, [0.2, -0.95, 0], 0.05], [[0.66, 0.16, -0.74], 0.36, 0.80, [-0.2, -0.9, -0.3], 0.05],
    [[-0.36, -0.78, 0.36], 1.75, 0.30, 0.85], [[0.14, -0.66, -0.74], 0.14, 0.05, 1.05]),
  // vào cua: tay phía trong dẫn chỉ vào tâm vòng, tay ngoài xoè cao như cánh, hai chân văng ra ngoài
  veer: figure({ pitch: 0.58, hpY: -0.34, hpZ: 0.06, spX: -0.20, spY: -0.22, spZ: 0.20, lkY: -0.34 },
    [[-0.50, 0.52, 0.70], 0.22, 0.95, [0.1, -0.7, 0.7], 0.0], [[0.84, -0.02, -0.54], 0.34, 0.75, [-0.1, -0.95, -0.2], 0.16],
    [[-0.34, -0.68, 0.65], 1.75, 0.30, 0.85], [[0.20, -0.80, -0.56], 0.14, 0.05, 1.05]),
  // vừa rời đất: người duỗi hết, hai tay còn ở dưới, gối dẫn lên
  launch: figure({ pitch: 0.22, hpY: -0.20, hpZ: 0.06, spX: -0.04, spY: -0.08, spZ: 0.05, lkX: -0.20 },
    [[-0.56, -0.62, 0.55], 0.85, 0.20, [0.4, -0.85, 0.3], 0.2], [[0.56, -0.70, -0.44], 0.40, 0.45, [-0.3, -0.8, -0.5], 0.1],
    [[-0.28, -0.36, 0.89], 1.60, 0.15, 0.6], [[0.08, -0.95, -0.30], 0.07, 0.05, 1.1]),
  // bật nhảy: tay dẫn chỉ lên trời, đùi trước ngang, chân sau thẳng, cả người thành một đường chéo
  point: figure({ pitch: 0.18, hpY: -0.44, hpZ: 0.10, spX: -0.20, spY: -0.08, spZ: 0.12, lkX: -0.28, lkY: -0.12 },
    [[-0.52, 0.72, 0.46], 0.28, 0.95, [0.2, -0.6, 0.75], 0.02], [[0.62, -0.58, -0.53], 0.48, 0.60, [-0.3, -0.85, -0.4], 0.16],
    [[-0.52, -0.16, 0.84], 2.02, 0.24, 0.75], [[0.12, -0.96, -0.26], 0.12, 0.05, 1.05]),
  // đỉnh nhảy: ngực mở, khuỷu mềm, cẳng tay và cổ tay rủ như cánh hạc
  bloom: figure({ pitch: 0.10, hpY: -0.46, hpZ: 0.12, spX: -0.22, spY: -0.06, spZ: 0.10, lkX: 0.02, lkY: -0.12 },
    [[-0.78, 0.40, 0.48], 0.58, 0.70, [0.1, -1, 0.2], 0.36], [[0.70, -0.30, -0.65], 0.62, 0.65, [-0.1, -1, -0.1], 0.30],
    [[-0.60, -0.36, 0.72], 2.05, 0.40, 0.85], [[0.18, -0.92, -0.36], 0.36, 0.05, 1.0]),
  // rơi: gió đỡ hai tay lên cao thấp lệch nhau, mắt nhìn chỗ đáp, một chân thả xuống trước
  fall: figure({ pitch: 0.26, hpY: -0.40, hpZ: 0.10, spX: -0.10, spY: -0.10, spZ: 0.12, lkX: 0.34, lkY: -0.08 },
    [[-0.66, 0.58, 0.48], 0.62, 0.95, [-0.1, -0.8, 0.6], -0.10], [[0.80, -0.06, -0.60], 0.66, 0.90, [0.1, -0.95, -0.2], 0.05],
    [[-0.52, -0.54, 0.66], 1.75, 0.42, 0.8], [[0.12, -0.98, -0.12], 0.22, 0.05, 0.75]),
  plunge: figure({ pitch: 0.52, hpY: -0.42, hpZ: 0.12, spX: -0.20, spY: -0.10, spZ: 0.12, lkX: 0.50, lkY: -0.06 },
    [[-0.62, 0.74, 0.10], 0.58, 0.95, [-0.4, -0.5, 0.75], -0.20], [[0.80, 0.34, -0.50], 0.56, 0.95, [0.3, -0.8, -0.3], -0.10],
    [[-0.52, -0.60, 0.60], 1.90, 0.38, 0.85], [[0.16, -0.88, -0.45], 0.22, 0.05, 0.95]),
  // sắp chạm đất: người dựng lại, chân trước vươn ra đón đất, hai tay hãm gió như hạc đáp
  reach: figure({ pitch: 0.10, hpY: -0.22, hpZ: 0.04, spX: 0.03, spY: -0.08, spZ: 0.06, lkX: 0.24, lkY: -0.05 },
    [[-0.80, 0.14, 0.50], 0.50, 0.75, [0.1, -1, 0.2], 0.05], [[0.86, 0.02, -0.38], 0.50, 0.80, [-0.1, -1, 0], 0.10],
    [[-0.10, -0.80, 0.60], 0.58, 0.10, 0.10], [[0.10, -0.86, -0.42], 0.80, 0.05, 0.9]),
  // sắp chạm đất mà không có đà: hai chân thả xuống dưới người
  settle: figure({ pitch: 0.04, hpY: -0.20, hpZ: 0.04, spX: 0.04, spY: -0.06, spZ: 0.05, lkX: 0.30, lkY: -0.05 },
    [[-0.82, 0.10, 0.44], 0.54, 0.75, [0.1, -1, 0.2], 0.10], [[0.88, 0.02, -0.34], 0.54, 0.80, [-0.1, -1, 0], 0.12],
    [[-0.12, -0.93, 0.36], 0.46, 0.15, 0.40], [[0.12, -0.98, -0.06], 0.42, 0.10, 0.70]),
  // đại khinh công: hạc cất cánh, hai tay ép xuống sau, thân ngả theo đường bay
  crane: figure({ pitch: 0.42, hpY: -0.34, hpZ: 0.10, spX: -0.28, spY: -0.10, spZ: 0.08, lkX: -0.36, lkY: -0.06 },
    [[-0.72, -0.30, -0.62], 0.30, 0.80, [0, -0.8, -0.6], -0.2], [[0.62, -0.42, -0.66], 0.36, 0.85, [0, -0.85, -0.5], -0.2],
    [[-0.44, -0.34, 0.83], 1.95, 0.28, 0.8], [[0.14, -0.82, -0.55], 0.10, 0.03, 1.1]),
  // sà thẳng: đầu hướng xuống đích, tay dẫn chỉ trước, tay kia vuốt dọc thân, một chân co
  dive: figure({ pitch: 2.10, hpY: -0.26, hpZ: 0.06, spX: -0.24, spY: -0.10, lkX: 0.92 },
    [[-0.30, -0.72, 0.62], 0.20, 0.80, [0.3, -0.5, -0.8], 0.05], [[0.50, 0.42, -0.75], 0.32, 0.30, [-0.6, 0.2, -0.7], -0.05],
    [[-0.26, -0.30, -0.92], 2.05, 0.30, 0.9], [[0.06, 0.50, -0.86], 0.12, 0.03, 1.05]),
  // vút xoắn ốc: người thành một đường thẳng, một tay chỉ trời
  spiral: figure({ pitch: 0.02, hpY: 0.10, spX: -0.13, spY: 0.10, spZ: -0.04, lkX: -0.30 },
    [[-0.14, 0.96, 0.22], 0.16, 0.60, [0.6, 0, 0.8], 0], [[0.52, -0.83, -0.16], 0.34, 0.20, [-0.8, -0.4, -0.4], 0.10],
    [[-0.12, -0.88, 0.46], 1.05, 0.40, 1.0], [[0.03, -0.995, -0.06], 0.10, 0.03, 1.15]),
  // xoay người: một tay vòng lên đỡ trời, một tay ấn trước ngực, gối co sát chân trụ
  whirl: rest(rest(figure({ pitch: 0.02, hpY: 0.12, spX: -0.10, spY: 0.26, spZ: -0.06, lkX: -0.06 }, NONE, NONE,
    [[-0.44, -0.44, 0.78], 2.1, 0.55, 0.95], [[0.03, -0.998, -0.03], 0.10, 0.05, 1.1]), 1, [0.24, 0.80, 0.10], [1, 0.1, 0.1], [-0.2, 0.9, 0.2], -0.35), -1, [-0.01, 0.15, 0.30], [-1, -0.15, 0], [0.1, -0.8, 0.5], -0.25),
  // lộn vòng: thu gọn, hai tay ôm gối
  ball: rest(rest(figure({ pitch: 0.30, hpX: 0.10, spX: 0.85, spY: 0.05, lkX: 1.20 }, NONE, NONE,
    [[-0.18, 0.18, 0.97], 2.28, 0.05, 0.7], [[0.16, 0.02, 0.99], 2.10, 0.05, 0.7]), 1, [0.12, 0.18, 0.42], [1, -0.4, 0], [-0.8, 0, -0.6], 0.2), -1, [-0.12, 0.23, 0.44], [-1, -0.4, 0], [0.8, 0, -0.6], 0.2),
  // lướt: tay dẫn đâm tới trước, tay kia giang chếch về sau như cánh, người thành đường chéo tới gót sau
  dash: figure({ pitch: 0.84, hpY: -0.30, hpZ: 0.08, spX: -0.16, spY: -0.14, spZ: 0.08, lkX: 0.02 },
    [[-0.46, 0.10, 0.88], 0.16, 0.85, [0.2, -0.95, 0.2], 0.0], [[0.74, -0.14, -0.66], 0.30, 0.75, [-0.1, -0.95, -0.2], 0.05],
    [[-0.32, -0.46, 0.83], 2.1, 0.25, 0.7], [[0.08, -0.72, -0.69], 0.10, 0.03, 0.95]),
  // đứng: sức dồn chân phải, hai tay buông xuôi bên hông, khuỷu mềm, bên thấp bên cao
  stand: figure({ ik: 1, hipX: -0.036, pitch: -0.01, hpY: -0.14, hpZ: -0.075, spX: -0.06, spY: 0.11, spZ: 0.11, lkX: -0.03, lkZ: 0.03 },
    [[-0.27, -0.96, 0.05], 0.36, -0.22, [1, 0.05, -0.30], 0.14], [[0.24, -0.97, 0.00], 0.26, -0.14, [-1, 0, -0.22], 0.10], [[-0.05, -1, 0.05], 0.12, 0.3, 0], [[0.05, -1, 0.1], 0.16, 0.2, 0]),
  // vừa dừng chân hay đang đi bộ: người ngay ngắn hơn, tay thả lỏng để đánh theo bước
  loose: figure({ ik: 1, hipX: -0.02, pitch: 0.02, hpY: -0.10, hpZ: -0.04, spX: -0.02, spY: 0.08, spZ: 0.05 },
    [[-0.24, -0.97, 0.02], 0.36, -0.16, [1, 0, -0.18], 0.12], [[0.24, -0.97, 0.02], 0.34, -0.16, [-1, 0, -0.18], 0.12], [[-0.05, -1, 0.05], 0.12, 0.3, 0], [[0.05, -1, 0.1], 0.16, 0.2, 0]),
  // chạy: khuỷu gập, cẳng tay ngang hông, hai tay đánh so le ngược chân (nhịp đánh do Gait cộng thêm)
  run: figure({ ik: 1, pitch: 0.22, spX: 0.04, lkX: 0.0 },
    [[-0.32, -0.93, -0.12], 1.36, -0.12, [0.95, -0.30, 0.10], 0.12], [[0.32, -0.93, -0.12], 1.36, -0.12, [-0.95, -0.30, 0.10], 0.12], [[-0.05, -1, 0.15], 0.5, 0, 0], [[0.05, -1, 0.15], 0.5, 0, 0]),
  // cưỡi gió: người đổ dài, khuỷu gập gọn, tay đánh dài và mạnh theo sải chân
  sprint: figure({ ik: 1, pitch: 0.46, hpY: 0.05, spX: 0.06, spY: 0.05, lkX: 0.0 },
    [[-0.34, -0.92, -0.16], 1.45, -0.10, [0.95, -0.25, 0.10], 0.06], [[0.34, -0.92, -0.16], 1.45, -0.10, [-0.95, -0.25, 0.10], 0.06], [[-0.05, -1, 0.15], 0.6, 0, 0], [[0.05, -1, 0.15], 0.6, 0, 0]),
  // chạy ngang vách (vách bên trái): tay ngoài dang ra sau như cánh, tay phía vách co mềm trước ngực
  wall: figure({ ik: 1, pitch: 0.26, spX: 0.03, spY: -0.16, spZ: 0.08, lkX: -0.04 },
    [[-0.84, -0.22, -0.50], 0.40, 0.80, [0, -0.95, -0.3], 0.16], [[0.42, -0.82, 0.40], 0.95, 0.20, [-0.4, -0.9, 0.1], 0.2], [[-0.05, -1, 0.15], 0.5, 0, 0], [[0.05, -1, 0.15], 0.5, 0, 0]),
  // ngự kiếm: đứng nghiêng người trên thân kiếm, chân trái trước chân phải sau (chân do IK đặt), hai tay thả mềm giữ thăng bằng
  ride: figure({ hipY: -0.05, pitch: 0.03, hpY: -0.72, hpZ: 0.03, spX: -0.04, spY: 0.40, spZ: 0.03, lkX: 0.02 },
    [[-0.44, -0.86, -0.22], 0.42, 0.10, [0.5, -0.8, -0.2], 0.12], [[0.42, -0.86, 0.22], 0.46, 0.05, [-0.5, -0.8, 0.1], 0.10],
    [[-0.05, -0.95, -0.3], 0.35, 0.3, 0.1], [[0.05, -0.95, 0.3], 0.35, 0.1, 0.1]),
  // ngự kiếm bay nhanh: hạ tấn, người đổ tới trước, tay trước mở lối, tay sau buông theo gió
  surge: figure({ hipY: -0.17, pitch: 0.30, hpY: -0.62, hpZ: 0.05, spX: -0.06, spY: 0.30, spZ: 0.05, lkX: 0.0 },
    [[-0.60, -0.42, -0.66], 0.30, 0.50, [0.1, -0.9, -0.4], 0.10], [[0.62, -0.50, 0.30], 0.44, 0.45, [-0.2, -0.95, 0.1], 0.12],
    [[-0.05, -0.95, -0.3], 0.6, 0.3, 0.1], [[0.05, -0.95, 0.3], 0.7, 0.1, 0.1]),
  // ngự không, đứng lơ lửng: người thẳng, một tay chắp sau lưng, tay kia buông mềm, mũi chân duỗi, một gối hơi co
  aloft: rest(figure({ pitch: -0.03, hpY: -0.16, hpZ: 0.03, spX: -0.08, spY: 0.06, spZ: 0.02, lkX: 0.06, lkY: 0.04 }, NONE,
    [[0.40, -0.90, 0.14], 0.42, 0.10, [-0.55, -0.75, 0.2], 0.16],
    [[-0.10, -0.94, 0.26], 0.62, 0.16, 0.95], [[0.06, -0.995, -0.04], 0.12, 0.08, 1.05]), -1, [-0.05, 0.02, -0.215], [-1, -0.1, -0.55], [0.1, -0.2, -1], 0.10),
  // bay thong thả: người ngả theo gió, tay vẫn chắp sau lưng, tay kia mở nhẹ như giữ thăng bằng, hai chân thả xuôi
  waft: rest(figure({ pitch: 0.50, hpY: -0.22, hpZ: 0.05, spX: -0.20, spY: 0.02, spZ: 0.04, lkX: 0.0, lkY: -0.02 }, NONE,
    [[0.66, -0.56, -0.22], 0.40, 0.45, [-0.2, -0.95, 0.1], 0.20],
    [[-0.12, -0.80, 0.24], 0.95, 0.18, 1.0], [[0.07, -0.88, -0.42], 0.14, 0.05, 1.1]), -1, [-0.05, 0.02, -0.215], [-1, -0.1, -0.55], [0.1, -0.2, -1], 0.10),
  // xé gió: người nằm dài theo đường bay, tay dẫn chỉ thẳng phía trước, tay kia vuốt xuôi thân
  comet: figure({ pitch: 1.16, hpY: -0.24, hpZ: 0.06, spX: -0.26, spY: -0.12, spZ: 0.05, lkY: -0.05 },
    [[-0.26, 0.10, 0.96], 0.14, 0.85, [0.2, -0.95, 0.1], 0.0], [[0.50, -0.22, -0.84], 0.26, 0.60, [-0.3, -0.9, -0.2], 0.05],
    [[-0.14, -0.62, -0.62], 0.95, 0.15, 1.05], [[0.08, -0.30, -0.95], 0.08, 0.02, 1.12]),
  // tĩnh toạ: xếp bằng lơ lửng trên mặt đất, lưng thẳng, hai tay ngửa đặt trên gối
  lotus: rest(rest(figure({ hipY: -0.42, pitch: 0.02, hpX: -0.10, spX: 0.06, lkX: 0.10 }, NONE, NONE,
    [[-0.74, -0.14, 0.66], 2.30, 1.30, 0.7], [[0.74, -0.14, 0.66], 2.30, 1.22, 0.7]), 1, [0.31, -0.02, 0.29], [0.9, -0.6, -0.5], [-0.25, 1, 0.15], 0.25), -1, [-0.31, -0.02, 0.29], [-0.9, -0.6, -0.5], [0.25, 1, 0.15], 0.25),
  // hãm gấp: ngả lại, một chân chống trước, tay mở giữ thăng bằng
  halt: figure({ ik: 1, stp: 0.9, hipY: -0.13, pitch: -0.18, hpY: 0.12, spX: 0.14, spY: 0.10, lkX: 0.05 },
    [[-0.62, -0.52, 0.58], 0.50, 0.30, [0.1, -1, 0.2], -0.15], [[0.78, -0.42, -0.46], 0.42, 0.70, [-0.1, -1, 0], 0.15], [[-0.05, -0.9, 0.4], 0.5, 0, 0], [[0.05, -1, -0.1], 0.6, 0, 0]),
  // chạm đất nhẹ: chùng gối, hai tay còn lơ lửng rồi mới lắng xuống
  light: figure({ ik: 1, stp: 0.85, hipY: -0.17, pitch: 0.06, hpY: 0.12, spX: 0.10, spY: 0.08, spZ: -0.05, lkX: 0.12 },
    [[-0.74, -0.46, 0.48], 0.50, 0.60, [0.1, -1, 0.1], 0.30], [[0.84, -0.42, -0.34], 0.50, 0.65, [-0.1, -1, 0], 0.28], [[-0.08, -0.85, 0.5], 0.9, 0.1, 0], [[0.08, -0.95, 0.1], 0.8, 0.1, 0]),
  // hái, gieo tiên thảo: khuỵu một gối, tay dẫn vươn xuống gốc cây, tay kia tựa đùi
  pick: figure({ ik: 1, stp: 1.1, hipY: -0.52, pitch: 0.42, hpY: 0.16, spX: 0.50, spY: 0.14, lkX: 0.20 },
    [[-0.14, -0.86, 0.50], 0.18, 0.10, [0.35, -0.2, -0.9], 0.25], [[0.34, -0.80, 0.42], 1.05, -0.35, [-0.3, -0.9, 0.1], 0.1], [[-0.10, -0.4, 0.9], 1.9, 0.1, 0], [[0.06, -0.9, -0.2], 1.6, 0.05, 0.5]),
  // đáp mạnh: hạ tấn sát đất, tay trước chống nhẹ, tay sau vút lên như cánh
  heavy: figure({ ik: 1, stp: 1.15, hipY: -0.47, pitch: 0.34, hpY: 0.22, spX: 0.34, spY: 0.16, lkX: 0.02 },
    [[-0.20, -0.86, 0.47], 0.30, 0.10, [0.1, -1, 0.1], -0.6], [[0.60, 0.42, -0.68], 0.34, 0.70, [-0.1, -0.6, -0.8], -0.15], [[-0.10, -0.4, 0.9], 1.9, 0.1, 0], [[0.06, -0.9, -0.2], 1.6, 0.05, 0.5]),
};

/** Bản soi gương của một dáng: bên trái dẫn. */
const PAIR = KEYS.filter(k => k[1] === 'L').map(k => [k, k[0] + 'R' + k.slice(2)]), FLIP = ['stp', 'hipX', 'hpY', 'hpZ', 'spY', 'spZ', 'lkY', 'lkZ'];
/** Pha hai bên theo `s`: 1 là nguyên dáng, -1 là soi gương; chân (`l`) và tay (`a`) có thể đi trước hay sau thân. */
function side(P: Pose, s: number, l = s, a = s): Pose {
  if (s >= 1 && l >= 1 && a >= 1) return P;
  for (const [i, j] of PAIR) { const k = (1 - (i[0] === 't' || i[0] === 'k' || i[0] === 'f' ? l : a)) / 2, p = P[i], q = P[j]; P[i] = mix(p, q, k); P[j] = mix(q, p, k); } for (const c of FLIP) P[c] *= s; return P;
}
/** Đổi bên dẫn: chân đổi trước, thân vặn theo, tay sau cùng. Giữa chừng là một sải bước thong thả trên mây: chân đang co vươn dài tới trước, chân sau gập gối rồi mới đưa lên. */
function swing(P: Pose, g: Mood) {
  const q = (1 + g.lead * g.side) / 2, b = 4 * q * (1 - q), e = (a: number, b: number) => g.lead * (2 * sstep(a, b, q) - 1); side(P, e(0.12, 0.85), e(0, 0.65), e(0.25, 1));
  if (b > 0) { const [i, j] = g.lead > 0 ? 'LR' : 'RL'; P[`t${i}x`] -= b * 0.30; P[`k${i}`] *= 1 - b * 0.45; P[`t${j}x`] += b * 0.24; P[`k${j}`] += b * 0.40; } return P;
}
/** Trộn các dáng mẫu theo trọng số. */
function blend(w: Record<string, number>): Pose {
  const P: Pose = {}; let m = 0; for (const k of KEYS) P[k] = 0;
  for (const i in w) if (w[i] > 1e-3) { m += w[i]; const F = FIG[i]; for (const k of KEYS) P[k] += F[k] * w[i]; } for (const k of KEYS) P[k] /= m; return P;
}
/** Phủ một dáng khác lên trên, đậm `w`; tay có thể đậm nhạt riêng. */
function lay(P: Pose, F: Pose, w: number, a = w) { if (w > 0 || a > 0) for (const k of KEYS) P[k] = mix(P[k], F[k], k !== 'bank' && 'aevw'.includes(k[0]) ? a : w); return P; }

/** Nhịp gió nâng: người dập dềnh, sóng chạy từ ngực xuống hông, gối rồi mũi chân; tay hạ xuống thì người được nâng lên, khuỷu và cổ tay theo sau như cánh chim. `A`: biên độ. */
function breathe(P: Pose, g: Mood, A: number) {
  const s = (lag: number) => A * Math.sin(g.wave - lag), h = (lag: number) => A * Math.sin(g.wave * 0.5 - lag), o = g.side;
  P.hipY += 0.12 * s(0); P.hipX += 0.13 * h(0.4) - 0.10 * o; P.pitch += 0.06 * s(0.6); P.spX += 0.07 * s(1.2); P.hpX += 0.06 * s(1.9); P.bank += 0.07 * h(-1.2); P.spZ -= 0.05 * h(-0.6); P.spY += 0.06 * h(0.2); P.lkX += 0.03 * s(1.4);
  P.tLx += 0.11 * s(2.3); P.tRx += 0.11 * s(2.7); P.tLz += 0.05 * h(1.4); P.tRz -= 0.05 * h(1.7); P.kL += 0.05 + 0.13 * s(3.0); P.kR += 0.05 + 0.13 * s(3.4); P.fL += 0.12 * s(3.6); P.fR += 0.12 * s(4.0);
  P.aRz += 0.18 * s(1.5) + 0.12 * h(0.9); P.aLz += 0.18 * s(1.8) - 0.12 * h(1.2); P.aRx += 0.08 * s(2.2); P.aLx += 0.08 * s(2.6); P.eR -= 0.08 + 0.16 * s(2.3); P.eL -= 0.08 + 0.16 * s(2.6); P.wRz += 0.30 * s(3.0); P.wLz += 0.30 * s(3.3);
}
/** Quán tính: vào cua thì chân tay văng ra ngoài, ngóc lên thì bị ghì xuống, chúi xuống thì bồng lên. */
function sag(P: Pose, g: Mood) {
  const x = clamp(g.load.x * 0.013, -0.30, 0.30), y = clamp(g.load.y * 0.011, -0.24, 0.30), z = clamp(g.load.z * 0.012, -0.25, 0.25);
  P.tLz -= x; P.tRz += x; P.spZ += x * 0.35; P.aLz -= x * 0.6 + y; P.aRz += x * 0.6 - y; P.tLx -= y * 0.7 - z; P.tRx -= y * 0.7 - z; P.kL += Math.abs(y) * 0.4; P.aLx += z; P.aRx += z;
}

/** Sắp chạm đất: chân vươn ra đón đất, `w` đậm dần tới 1 ngay lúc chạm; tay lắng theo chậm hơn. */
const touch = (P: Pose, h: number, w: number) => lay(P, blend({ reach: sstep(1.5, 7, h) + 1e-3, settle: 1 - sstep(1.5, 7, h) }), w, w * 0.6);
/** Trả về tư thế và tốc độ bám theo (càng lớn càng nhanh vào dáng). */
export function posture(p: Player, g: Mood): [Pose, number] {
  const t = g.t, S = Math.sin, h = Math.hypot(p.vel.x, p.vel.z), vy = p.vel.y, y = clamp(p.yawRate, -1.6, 1.6);
  if (p.dash > 0) { const P = blend(p.aloft ? { comet: 1 } : { dash: 1 }), a = Math.asin(clamp(p.dashDir.y, -0.8, 0.8)); P.pitch -= a * 0.85; P.lkX -= a; return [swing(P, g), p.aloft ? 8 : 14]; } // đang ngự không mà vọt: vào thẳng dáng xé gió
  if (p.mode === 'ground') {
    // dáng nền; nhịp chân, hông, vai do Gait cộng thêm sau lò xo
    const m = sstep(0.15, 1.2, h), r = sstep(2.2, 6.5, h), k = p.sprint, c = sstep(0.5, 1.3, g.still), P = blend({ stand: (1 - r) * c, loose: (1 - r) * (1 - c), run: r * (1 - k), sprint: r * k });
    for (const i of ['hipX', 'hpY', 'hpZ', 'spZ']) P[i] *= 1 - m * (1 - r); P.pitch += 0.03 * m * (1 - r);
    P.lkY = (1 - m) * (0.20 * S(t * 0.31) + 0.10 * S(t * 0.83 + 1)) + clamp(p.steer * 0.60, -0.85, 0.85); P.spY += clamp(p.steer * 0.32, -0.42, 0.42); // đầu quay trước, vai theo, hông sau cùng
    P.bank = clamp(-p.yawRate * (0.03 + h * 0.006), -0.32, 0.32); lay(P, FIG.halt, g.brake * 0.9);
    // đáp đất: chùng nhanh, đứng dậy chậm, tay lắng sau cùng; rơi càng mạnh chùng càng sâu
    const I = g.impact, T = mix(0.30, 1.0, I), q = p.landT / T, w = I > 0 ? mix(1, 0.55, r) : 0, l = (1 - sstep(0.24, 1, q)) * w, a = (1 - sstep(0.32, 1.3, q)) * w, d = sstep(0.45, 0.8, I);
    if (a > 0) { const F = blend({ light: 1 - d, heavy: d }); side(F, g.lead); const s = mix(0.55, 1, sstep(0.05, 0.4, I)); lay(P, F, l * s, a * s); }
    lay(P, FIG.ball, Math.sin(g.roll * Math.PI) ** 0.7);
    if (p.pick > 0) { const q = 1 - p.pick / PICK, k = sstep(0, 0.18, q) * (1 - sstep(0.58, 0.95, q)); lay(P, FIG.pick, k); return [P, 14]; }
    if (g.sit > 0) { lay(P, FIG.lotus, g.sit); P.ik = 1 - sstep(0.05, 0.4, g.sit); const b = S(t * 1.1); P.hipY += g.sit * 0.05 * S(t * 0.9); P.spX -= g.sit * 0.03 * b; P.aLz += g.sit * 0.02 * b; P.aRz += g.sit * 0.02 * b; return [P, 5]; } // người bồng lên hạ xuống theo hơi thở
    return [P, l > 0.05 ? mix(17, 9, sstep(0.3, 1, q)) : mix(a > 0.05 ? 6.5 : mix(6, 10, r), 13, g.brake)];
  }
  if (p.mode === 'wall') { // thân đã dựng theo mặt vách ở update(): chạy thẳng lên thì hai tay vuốt về sau, chạy ngang thì tay phía ngoài dang ra giữ thăng bằng
    const k = clamp(p.wallSide, -1, 1), a = Math.abs(k), P = blend({ sprint: 1 - a, wall: a + 1e-2 }); P.pitch = 0.26; P.spX -= 0.04; P.lkX -= (1 - a) * 0.10; side(P, k); return [P, 11];
  }
  if (p.mode === 'glide') {
    const v = p.speed, gp = p.glidePitch, fast = sstep(27, 46, v), up = sstep(0.08, 0.42, gp) * (1 - fast * 0.5), dn = sstep(0.14, 0.60, -gp) * (1 - fast * 0.7), slow = 1 - sstep(10, 17, v), b = (1 - fast) * (1 - up) * (1 - dn), turn = sstep(0.25, 0.85, Math.abs(g.bank));
    const P = blend({ swift: fast, soar: up * (1 - fast), stoop: dn * (1 - fast), float: b * slow, glide: b * (1 - slow) }); lay(P, FIG.veer, turn * (1 - fast * 0.6)); if (p.urge < 0) { lay(P, FIG.float, 0.55 * (1 - turn)); P.pitch -= 0.20; P.spX -= 0.06; } /* bấm lui: ưỡn người, xoè tay hãm gió */ const near = 1 - sstep(0.08, 0.55, p.eta); touch(P, h, near); swing(P, g);
    // vừa buông cú lao hay cú rơi thì người còn đang trượt xuống: thân nằm theo đường bay thật, ưỡn lưng kéo dần lên chứ không bật ngang ngay giữa luồng gió
    const under = clamp(gp - Math.atan2(vy, h) - 0.14, 0, 1.15) * (1 - near) * sstep(12, 26, v); P.pitch += under * 0.95; P.spX -= under * 0.24; P.hpX -= under * 0.06;
    P.pitch -= gp * 0.45 * (1 - near); P.lkX = 0.04 + near * 0.2 - clamp(gp * 0.85, -0.6, 0.45) - under * 0.45; P.bank = g.bank + g.side * 0.20 * (1 - turn);
    breathe(P, g, mix(1, 0.6, fast)); sag(P, g);
    return [P, mix(5.2, 10, near)];
  }
  if (p.mode === 'sword') { // thân kiếm (và cả người) đã nghiêng theo cua ở `character.ts`; ở đây người chỉ giữ thăng bằng
    const v = p.speed, k = sstep(6, 38, v), turn = clamp(g.bank, -0.8, 0.8), P = blend({ ride: 1 - k, surge: k }), b = S(t * 1.25), c = S(t * 0.8 + 1);
    P.pitch += clamp(g.load.z * 0.010, -0.14, 0.20) - p.glidePitch * 0.10; P.bank = -turn * 0.22; P.hipY -= Math.abs(turn) * 0.10; P.hipX += turn * 0.05; P.spY += clamp(p.helm * 0.14, -0.35, 0.35); P.lkY = clamp(p.helm * 0.22, -0.55, 0.55) + (1 - k) * 0.12 * S(t * 0.4); P.lkX -= p.glidePitch * 0.5;
    P.spX += 0.02 * b; P.hipY += 0.012 * b; P.aLz += 0.05 * b + Math.max(0, turn) * 0.45 + 0.03 * c; P.aRz += 0.05 * c + Math.max(0, -turn) * 0.45; P.aLx += 0.04 * c; P.aRx += 0.05 * b; P.eL -= 0.05 * b; P.eR -= 0.05 * c; P.wLz += 0.10 * S(t * 1.25 - 0.9); P.wRz += 0.10 * S(t * 0.8 + 0.1); sag(P, g);
    return [P, mix(6.5, 8.5, k)];
  }
  if (p.mode === 'fly') {
    const v = p.speed, gp = p.glidePitch, fast = sstep(28, 46, v), go = sstep(3, 17, h), up = sstep(4, 12, vy) * (1 - go), dn = sstep(3, 11, -vy) * (1 - go), near = 1 - sstep(0.08, 0.5, p.eta), P = blend({ aloft: (1 - go) * (1 - fast) + 1e-3, waft: go * (1 - fast), comet: fast });
    P.pitch -= gp * mix(0.18, 0.55, fast) * go; P.lkX -= clamp(gp * 0.8, -0.6, 0.45) * go; P.spX -= up * 0.10; P.lkX -= up * 0.26; P.lkX += dn * 0.24; P.tRx -= dn * 0.16; P.kR += dn * 0.22; // bay lên thì ưỡn ngực ngẩng nhìn, hạ xuống thì nhìn chỗ đáp
    P.lkY += clamp(p.yawRate * 0.10, -0.4, 0.4); touch(P, h, near); P.bank = g.bank; breathe(P, g, mix(0.34, 0.5, fast) * (1 - near)); P.hipX += g.side * 0.034 * (1 - fast); sag(P, g);
    return [P, mix(mix(4.6, 6.2, go), 10, near)];
  }
  if (p.mode === 'dive') { // mới nhào thì còn co, càng lao nhanh càng duỗi thành một đường
    const s = sstep(5, 32, -vy), P = blend({ dive: 1 }), d1 = S(t * 2.3), d2 = S(t * 2.3 - 1.1);
    P.pitch += mix(-0.45, 0.28, s) + d1 * 0.02; P.hpX += (1 - s) * 0.12; P.spX += (1 - s) * 0.30 + d2 * 0.02; P.kR += (1 - s) * 0.25; P.tRx -= (1 - s) * 0.45; P.kL += (1 - s) * 0.35; P.tLx -= (1 - s) * 0.25; P.aLz += (1 - s) * 0.55 + d2 * 0.03; P.aRz += d1 * 0.02; P.wLz += d2 * 0.08; swing(P, g);
    P.bank = clamp(-y * 0.35, -0.6, 0.6) + d2 * 0.04; P.lkY += y * 0.15; return [P, 6.5];
  }
  // nhảy: duỗi hết người bật lên → tay chỉ gối dẫn → qua đỉnh mở như hạc → rơi thì gió đỡ tay, một chân tìm đất
  const up = sstep(1.5, 9, vy), dn = sstep(0.5, 10, -vy), big = sstep(14, 24, vy), deep = sstep(16, 34, -vy), first = 1 - sstep(0.06, 0.18, p.airT);
  const P = blend({ point: up * (1 - big), crane: up * big, bloom: 1 - up - dn, fall: dn * (1 - deep), plunge: dn * deep }); lay(P, FIG.launch, first * up);
  const near = 1 - sstep(0.05, 0.34, p.eta); P.pitch += clamp(h / 60, 0, 0.26) * (1 - big); if (g.dive > 0) lay(P, { ...FIG.dive, pitch: 2.2 }, g.dive * dn * 0.85); touch(P, h, near); // vừa buông cú lao: còn giữ dáng cá một nhịp
  swing(P, g); P.bank += g.side * 0.14 + clamp(-y * 0.12, -0.25, 0.25); P.lkY += clamp(y * 0.12, -0.3, 0.3); breathe(P, g, 0.45 + 0.35 * dn); sag(P, g);
  const q = g.spin; if (q > 0 && !p.palm) lay(P, side({ ...FIG[p.jumps > 2 || p.jumps < 1 ? 'spiral' : 'whirl'] }, g.lead), sstep(0, 0.16, q) * (1 - sstep(0.58, 0.95, q)));
  if (g.flip > 0) lay(P, side({ ...FIG.ball }, g.lead), sstep(0, 0.13, g.flip) * (1 - sstep(0.56, 0.88, g.flip)));
  return [P, g.spin || g.flip ? 11 : first ? 12 : big ? 6 : mix(6.5, 11, near)];
}
