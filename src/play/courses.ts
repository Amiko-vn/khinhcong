/** Sáu đường bay. Mỗi vòng gió: [x, y tâm vòng, z, bán kính (bỏ trống là 5 m)]. Mặt vòng tự quay theo hướng bay tới vòng kế tiếp. */
export type RingAt = [number, number, number, number?];
export interface Course {
  id: string; /** Tăng lên mỗi khi đổi chỗ đặt vòng: kỷ lục và bóng mờ của đường cũ không còn so được. */ rev: number;
  name: string; skill: string; start: [number, number, number]; /** Hướng nhìn lúc xuất phát, radian: 0 là nam, π là bắc. */ yaw: number;
  /** Mốc vàng, bạc, đồng (giây). Vàng vào khoảng 1,3 lần giờ của máy bay thử (`pilot()` trong console khi chạy dev). */ medals: [number, number, number]; rings: RingAt[];
}
const { PI } = Math;
export const COURSES: Course[] = [
  { id: 'san-chua', rev: 1, name: 'Mái Chùa', skill: 'Chạy, nhảy và đạp mái', start: [0, 43, 108], yaw: PI + 0.5, medals: [22, 29, 42],
    rings: [[-14, 47, 92, 4], [-40, 58, 80], [-41, 74, 38], [0, 72, 46], [41, 74, 38], [40, 58, 80], [0, 57, 119]] },
  { id: 'gio-nam', rev: 1, name: 'Xuôi Gió Nam', skill: 'Lượn dài, luồn dưới cầu treo', start: [0, 70, 49], yaw: 0, medals: [24, 32, 48],
    rings: [[0, 68, 84], [-6, 62, 128], [-18, 56, 172], [-6, 40, 226], [-26, 24, 262], [-30, 72, 268, 7], [-55, 84, 318, 6], [-30, 80, 372, 6], [-4, 62, 330]] },
  { id: 'thac-bac', rev: 1, name: 'Theo Dòng Thác', skill: 'Lao xuống thác rồi mượn cột gió vòng về', start: [-165, 76, 22], yaw: 0, medals: [35, 46, 68],
    rings: [[-166, 66, 42], [-168, 42, 62], [-190, 38, 84], [-228, 26, 84], [-262, 78, 66, 11], [-292, 112, 76, 7], [-345, 84, 100], [-408, 124, 22, 6], [-300, 112, -10, 6], [-222, 104, 6, 6], [-165, 98, 9, 6]] },
  { id: 'tru-da', rev: 1, name: 'Trụ Đá Biển Đông', skill: 'Chuyền từ trụ này sang trụ kia', start: [196, 40, 78], yaw: 0.9, medals: [34, 45, 66],
    rings: [[214, 48, 92], [236, 100, 108, 8], [262, 94, 168], [284, 100, 200, 7], [228, 114, 236], [306, 72, 232, 6], [352, 82, 142, 6], [360, 104, 44, 8], [398, 107, 24, 6]] },
  { id: 'thap-chuong', rev: 1, name: 'Lên Tháp Chuông', skill: 'Leo cao, giữ khí tới phút cuối', start: [0, 45, 14], yaw: PI + 0.6, medals: [25, 34, 52],
    rings: [[-20, 60, -10], [-76, 80, -20], [-92, 110, -62, 7], [-92, 170, -62, 7], [-66, 200, -120, 6], [-40, 214, -150], [-22, 206, -178], [-40, 218, -170]] },
  { id: 'vong-dao', rev: 1, name: 'Vòng Quanh Đảo', skill: 'Đường dài, dùng hết mọi chiêu', start: [0, 70, 49], yaw: PI / 2 + 0.2, medals: [75, 96, 135],
    rings: [[41, 76, 38], [110, 74, 60, 6], [196, 90, 48, 6], [236, 80, 108, 8], [262, 94, 168, 6], [160, 60, 215, 7], [60, 60, 222, 8], [-30, 70, 268, 8], [-120, 60, 215, 7], [-262, 60, 66, 9], [-250, 118, 10, 7], [-165, 98, 8, 6], [-92, 120, -62, 8], [-40, 208, -150, 6], [0, 73, 46]] },
];
export const courseKey = (c: Course) => `${c.id}.${c.rev}`;
export const MEDALS = ['Vàng', 'Bạc', 'Đồng'] as const;
/** 0 vàng, 1 bạc, 2 đồng, -1 chưa có hạng. */
export const medalOf = (c: Course, t: number) => c.medals.findIndex(m => t <= m);
