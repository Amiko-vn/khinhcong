import type { LookName } from '../life/looks';
import { DAIS, FLOATS, LODGE } from '../world/lands';

/** Điều các đạo hữu biết về người đang nói chuyện với mình. */
export interface Ctx { realm: number; title: string; ripe: boolean; full: boolean; talks: number; vein: string; herbs: number; slain: boolean }
export interface Person {
  id: 'hac' | 'lang' | 'nhuoc' | 'huyen'; name: string; role: string; /** Hình người trong `life/looks.ts`. */ look: LookName;
  /** Chỗ đứng, hướng quay mặt; `reach`: đứng gần chừng này thì bắt chuyện được. */
  at: [number, number, number]; yaw: number; reach: number;
  first: string[]; again: (c: Ctx) => string[]; /** Câu nói kèm quà. */ gift: string; idle: string[];
}

export const PEOPLE: Person[] = [
  {
    id: 'hac', name: 'Vân Hạc', role: 'Sư tỷ ở chùa', at: [-6.8, 43, 97.6], yaw: 0.8, reach: 4.4,
    look: 'su',
    first: ['Đạo hữu tỉnh rồi à? Ta là Vân Hạc, trông coi ngôi chùa này. Ngoài kia mây đang lên, rất hợp để tập bay.', 'Linh khí trong quần đảo tụ ở các linh mạch. Cứ theo dấu vàng mà tới, ngồi xuống tĩnh toạ là hút được.', 'Bay mệt thì về đây, lúc nào ta cũng ở quanh sân.'],
    again: c => c.ripe ? ['Khí tức của đạo hữu đầy tới miệng bình rồi. Lên đài độ kiếp trên đỉnh núi đi, đừng chần chừ.', 'Lôi kiếp nhắm vào chỗ đạo hữu đang đứng. Thấy vòng đỏ dưới chân thì lướt sang bên ngay.'] : c.full ? [`${c.title}… Ta tu ở đây đã lâu mà chưa thấy ai đi nhanh như đạo hữu.`] : c.realm >= 4 ? ['Hôm ấy con mắt trên trời mở ra, ta tưởng cả ngọn núi này không còn. Vậy mà đạo hữu vẫn đứng đó.', 'Hóa Thần rồi, cả quần đảo này chưa từng có ai. Đạo hữu còn nhớ đường về chùa là ta mừng.'] : c.realm >= 3 ? ['Hôm lôi long giáng xuống, cả chùa đều nghe tiếng. Ta đứng ở sân nhìn lên, tới lúc mây tan mới dám thở.', `Nguyên anh đã thành thì trời đất là nhà. ${c.vein} vẫn còn linh khí, đạo hữu ghé qua cho vững cảnh giới.`] : c.realm >= 1 ? [`Đã là ${c.title} rồi, bước chân nhẹ hẳn đi.`, `${c.vein} còn nhiều linh khí lắm, đạo hữu thử ghé xem.`] : [`${c.title}, căn cơ khá vững.`, `Gần đây nhất là ${c.vein}. Tĩnh toạ ở đó một lúc sẽ thấy khác.`],
    gift: 'Đưa tay đây, ta truyền cho một chút chân khí.', idle: ['Chân khí của ta cũng cần thời gian hồi lại. Lát nữa đạo hữu hãy ghé.', 'Đàn hạc trên kia ngày nào cũng bay ngang giờ này.', 'Đi đường cẩn thận, hết khí giữa biển thì lạnh lắm.'],
  },
  {
    id: 'nhuoc', name: 'Thanh Nhược', role: 'Dược sư Linh Dược Cốc', at: [LODGE.x - 6, LODGE.h, LODGE.z + 11], yaw: 0.35, reach: 4.4,
    look: 'duoc',
    first: ['Nhẹ chân thôi, mấy luống bên kia vừa nảy mầm đấy. Ta là Thanh Nhược, chăm vườn thuốc trong cốc này.', 'Tiên thảo mọc dại thì hái được ngay, còn được thêm hạt. Có hạt rồi thì đem xuống luống mà gieo.', 'Cây lớn theo ngày giờ thật, đạo hữu cứ đi chơi rồi quay lại thu hoạch.'],
    again: c => c.realm >= 4 && !c.herbs ? ['Đạo hữu bước ngang qua mà cả vườn thuốc nở hoa trái mùa. Ta còn chưa kịp ghi chép.', 'Luống đất vẫn để dành cho đạo hữu đấy, muốn gieo lúc nào cũng được.'] : c.realm >= 3 && !c.herbs ? ['Đạo hữu giờ đứng yên giữa trời cũng được, thuốc của ta chắc chẳng còn mấy tác dụng.', 'Nhưng luống đất thì vẫn cần người gieo. Đạo hữu đừng bỏ trống nó nhé.'] : c.herbs > 0 ? [`Mấy luống của đạo hữu lên tốt lắm, ta có tưới giúp rồi.`] : c.realm >= 1 ? ['Băng Tâm Lan chỉ mọc trên đảo treo, giờ đạo hữu đủ sức bay lên hái rồi đó.'] : ['Luống còn trống nhiều lắm, đạo hữu gieo thử một ít Thanh Linh Thảo xem.'],
    gift: 'Uống chén thuốc này cho lại sức, và cầm thêm ít hạt về gieo.', idle: ['Thuốc đang sắc dở, lát nữa đạo hữu quay lại nhé.', 'Huyết Linh Chi thích chỗ rậm, trong Vạn Thú Lâm nhiều lắm, mà yêu thú cũng nhiều.', 'Hồ lô này đựng rượu thuốc, không phải để uống chơi đâu.'],
  },
  {
    id: 'lang', name: 'Hồng Lăng', role: 'Kiếm tu Vạn Kiếm Phong', at: [DAIS.x - 9, DAIS.h + 0.8, DAIS.z + 6], yaw: 0.3, reach: 4.4,
    look: 'kiem',
    first: ['Dừng bước. Kiếm đài này không phải chỗ dạo chơi… Mà thôi, đạo hữu tới được tận đây cũng có bản lĩnh.', 'Ta là Hồng Lăng. Trên phong này vạn thanh kiếm gãy, mỗi thanh là một người không chịu lùi.', 'Yêu thú sắp ra đòn thì khắp mình nó ửng đỏ. Đừng đỡ, lướt ngang qua rồi hãy đánh trả.'],
    again: c => c.realm >= 4 ? ['Pháp tướng của đạo hữu cao hơn cả Vạn Kiếm Phong. Kiếm của ta ngân suốt một đêm.', 'Tỉ thí với đạo hữu bây giờ, ta biết mình thua. Biết mà vẫn muốn thử.'] : c.realm >= 3 ? [c.slain ? 'Yêu thú trong rừng nghe tiếng đạo hữu là đã lùi. Kiếm đài này cũng nên có một chỗ cho đạo hữu.' : 'Tu tới Nguyên Anh mà tay chưa từng dính máu yêu thú. Hiếm thấy.', 'Ta vẫn chưa chịu thua đâu. Kiếm của ta cũng vừa mài xong.'] : c.slain ? ['Trên người đạo hữu có mùi máu yêu thú. Đánh được đấy.', 'Giao long đau nhất là ở đầu. Tung chưởng thì nhằm vào đó, pháp thuật thì tự nó biết đường tìm.'] : c.realm >= 1 ? [`${c.realm === 1 ? 'Trúc Cơ' : 'Kim Đan'} rồi mà chưa hạ được yêu thú nào sao? Xuống Vạn Thú Lâm thử kiếm đi.`] : ['Vạn Kiếm Quyết của đạo hữu còn non, nhưng kiếm ý thì có.'],
    gift: 'Nhìn cho kỹ. Ta chỉ xuất một kiếm thôi.', idle: ['Kiếm ý không phải thứ cho liên tục được. Đi luyện đi.', 'Thanh cự kiếm sau lưng ta cắm ở đó đã nghìn năm, chưa ai rút nổi.', 'Đứng xa mũi kiếm ra một chút.'],
  },
  {
    id: 'huyen', name: 'Tử Huyền', role: 'Cầm tu trên tiên cung', at: [FLOATS[0].x + 11, FLOATS[0].top + 0.2, FLOATS[0].z + 9], yaw: -0.35, reach: 4.4,
    look: 'cam',
    first: ['Đạo hữu lên được tới tận tiên cung này, hẳn gió đã đưa đi rất xa.', 'Ta là Tử Huyền. Ở đây chỉ có mây và tiếng đàn, ai mệt thì ngồi lại nghe một khúc.', 'Đàn cho lòng lặng xuống, lòng lặng thì linh khí tự tìm tới.'],
    again: c => c.realm >= 4 ? ['Đạo hữu vừa tới, dây đàn đã tự rung. Khúc này không phải ta gảy.', 'Thần đã hoá thì nghe đàn hay nghe gió cũng như nhau. Nhưng cứ ngồi lại, ta thích có người nghe.'] : c.realm >= 3 ? ['Đạo hữu tới mà mây không động, gió cũng không hay. Đó là ngự không thật rồi.', 'Nguyên anh mới sinh còn hiếu động, nghe đàn một lúc sẽ yên.'] : c.realm >= 2 ? ['Linh lực của đạo hữu ngân lên cùng một điệu với dây đàn, có nghe thấy không?'] : c.realm >= 1 ? ['Nghe nhịp thở đã khác lần trước. Trúc Cơ rồi, chúc mừng đạo hữu.'] : ['Gió hôm nay đổi hướng, tiếng đàn cũng khác đi một chút.'],
    gift: 'Khúc này là Thanh Tâm. Nghe xong hãy đi tĩnh toạ.', idle: ['Để ta so lại dây đã. Đạo hữu cứ ngồi nghe, không cần vội.', 'Có hôm đàn hạc bay ngang, dừng lại nghe hết một khúc mới đi.', 'Mây dưới kia trông như biển, mà biển lại trông như trời.'],
  },
];
