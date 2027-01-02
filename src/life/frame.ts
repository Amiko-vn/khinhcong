import * as THREE from 'three';

export type P3 = [number, number, number];
/** Khúc xương. Khúc nào có đôi thì bên trái (x dương) đứng trước, bên phải liền sau. */
export const HIP = 0, BELLY = 1, CHEST = 2, NECK = 3, HEAD = 4, CLAV = 5, UPPER = 7, FORE = 9, HAND = 11, THIGH = 13, SHIN = 15, FOOT = 17, FINGER = 19, TIP = 21, THUMB = 23, RIGID = 25;
/** Điểm vải: mỗi tay áo 4 cột 3 hàng, tóc một chuỗi 6 điểm, váy 12 cột 4 hàng. */
export const SLV = { c: 4, r: 3 }, TRESS = 6, GOWN = { c: 12, r: 4 };
export const SLEEVE = RIGID, HAIR = SLEEVE + SLV.c * SLV.r * 2, SKIRT = HAIR + TRESS, BONES = SKIRT + GOWN.c * GOWN.r;
/** Khớp cha của từng khúc. */
export const PARENT = [-1, HIP, BELLY, CHEST, NECK, CHEST, CHEST, CLAV, CLAV + 1, UPPER, UPPER + 1, FORE, FORE + 1, HIP, HIP, THIGH, THIGH + 1, SHIN, SHIN + 1, HAND, HAND + 1, FINGER, FINGER + 1, HAND, HAND + 1];

/** Số đo của một người lúc đứng dang tay (dáng gốc của khối): mét, bàn chân ở y = 0, mặt nhìn về +Z, bên trái là +X. */
export interface Rest {
  file: string; /** Gốc của 25 khúc xương. */ j: P3[]; /** Hướng ngón và hướng lòng bàn tay, tay trái rồi tay phải. */ hand: [P3, P3][];
  /** Chỗ nghỉ của mọi điểm vải, theo đúng thứ tự khúc xương từ `SLEEVE`; và chỗ buộc: 4 của tay áo trái, 4 của tay phải, 1 của tóc, 12 của váy. */ soft: number[]; tie: number[];
  /** Khuỷu tay buông phải cách giữa thân bao xa thì ống tay áo mới nằm ngoài hông. */ room?: number;
  /** Tay áo bó, không có vải rủ. */ slim?: boolean; /** Mỗi khúc tóc dài phải cách khớp ngực bao xa về phía sau để nằm ngoài lưng áo; 0 là không đo được. */ back?: number[]; /** Đế giày cách mắt cá bao nhiêu; từ mắt cá ra mũi bàn chân. */ sole: number; toe: number;
  /** Hai mắt: tâm x, y, nửa bề rộng, nửa bề cao; phần mặt nằm trước z nào. */ eyes: [number, number, number, number][]; front: number;
}

/** Hệ trục dựng từ hướng `d` (trục y ngược lại) và hướng trước mặt `f`; ghi 9 số theo hàng. */
export function axes(dx: number, dy: number, dz: number, tx: number, ty: number, tz: number, out: Float64Array | number[], o: number) {
  let l = Math.hypot(dx, dy, dz) || 1; const yx = -dx / l, yy = -dy / l, yz = -dz / l, k = tx * yx + ty * yy + tz * yz; tx -= yx * k; ty -= yy * k; tz -= yz * k; l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
  out[o] = tx; out[o + 1] = yx; out[o + 2] = ty * yz - tz * yy; out[o + 3] = ty; out[o + 4] = yy; out[o + 5] = tz * yx - tx * yz; out[o + 6] = tz; out[o + 7] = yz; out[o + 8] = tx * yy - ty * yx;
}
const N = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
/** Hướng xoay có trục y ngược với `d`, mặt trước quay về `f`. */
export function limb(d: THREE.Vector3, f: THREE.Vector3, out: THREE.Quaternion) { Y.copy(d).negate().normalize(); X.crossVectors(Y, f); if (X.lengthSq() < 1e-8) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y); return out.setFromRotationMatrix(N.makeBasis(X, Y, Z)); }
/** Hướng xoay của bàn tay: ngón chỉ về `f`, lòng bàn tay ngửa về `n`. */
export function palm(f: THREE.Vector3, n: THREE.Vector3, out: THREE.Quaternion) { Z.copy(f).normalize(); Y.copy(n).addScaledVector(Z, -Z.dot(n)); if (Y.lengthSq() < 1e-8) Y.set(0, 1, 0); Y.normalize(); X.crossVectors(Y, Z); return out.setFromRotationMatrix(N.makeBasis(X, Y, Z)); }
