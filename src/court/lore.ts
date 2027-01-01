import { REALMS } from '../play/realm';

/** Cửu Thiên Thiên Cung: tiên môn giữ cung khuyết của người xưa. Cửa chính điện đóng đã ba vạn năm, không ai mở được. Người chơi giấu tu vi xin vào làm đệ tử ngoại môn. */
export const COURT = 'Cửu Thiên Thiên Cung';
export type Who = 'ngu' | 'nghiem' | 'dao' | 'trieu' | 'tuyet' | 'phong' | 'cung';
export interface Member { id: Who; name: string; role: string; /** Tu vi, cách viết ở `src/play/rank.ts`. */ tu: number }
export const MEMBERS: Record<Who, Member> = {
  ngu: { id: 'ngu', name: 'Ngô Đại Ngưu', role: 'Ngoại môn đệ tử', tu: 0.72 }, nghiem: { id: 'nghiem', name: 'Nghiêm Bất Cẩu', role: 'Trưởng lão khảo hạch', tu: 3.7 }, dao: { id: 'dao', name: 'Tô Mộc Dao', role: 'Nội môn đệ tử, coi vườn thuốc', tu: 1.5 },
  trieu: { id: 'trieu', name: 'Triệu Kim Hổ', role: 'Nội môn đệ tử', tu: 1.4 }, tuyet: { id: 'tuyet', name: 'Hạ Lan Tuyết', role: 'Chân truyền đệ tử', tu: 2.2 }, phong: { id: 'phong', name: 'Tiêu Cảnh Thần', role: 'Thủ tịch đệ tử', tu: 2.95 },
  cung: { id: 'cung', name: 'Lăng Tiêu chân quân', role: 'Cung chủ', tu: 4.6 },
};
/** Thứ tự đối thủ ở đại tỷ thí. `SURGE`: Tiêu Cảnh Thần nuốt đan xong thì lên tới đây. */
export const ROUNDS: Who[] = ['trieu', 'tuyet', 'phong'], SURGE = 3.5;
/** Giấu tu vi xuống tới mức này trở xuống thì mới được dự khảo hạch (1 là Trúc Cơ). */
export const ENTRY = 1;
export const ALIAS = ['Mộc Phàm', 'Lâm Bình Thường', 'Vô Danh'];
export const RANKS = ['Khách', 'Ngoại môn đệ tử', 'Khách khanh trưởng lão'];
/** `act`: 0 khách, 1 làm việc ngoại môn, 2 bị gây sự, 3 đại tỷ thí, 4 đợi Cung chủ, 5 xong chuyện. */
export const enum Act { Guest, Chores, Bully, Contest, Called, Done }

/** Người chơi trong mắt họ: `low` đang giấu từ Trúc Cơ trở xuống, `mid` đang giấu nhưng còn cao quá, `high` để lộ tu vi thật từ Nguyên Anh, `weak` tu vi thật chưa tới Nguyên Anh. */
export type Face = 'low' | 'mid' | 'high' | 'weak';
export interface Know { face: Face; act: Act; name: string; realm: number; /** Cung chủ gọi người chơi là gì. */ call: string; met: number; stone: number; rock: number; leaves: boolean; basket: boolean; wins: number; end: string; mercy: number }
/** Một bước trong lời thoại; có `who` thì người khác nói xen vào. */
export type Step = string | { who: Who; s: string } | { q: string; who?: Who; a: string[]; pick: (i: number) => string };
const pick = (l: string[], n: number) => l[n % l.length], real = (r: number) => REALMS[r].name;

/** Gặp lúc người chơi không đóng vai đệ tử mới, mà chuyện thì chưa xong. */
const stranger: Record<Who, (k: Know) => string[]> = {
  ngu: k => k.act ? ['Tiền bối… trông giống một sư đệ của vãn bối quá.', 'Chắc người giống người thôi. Sư đệ ấy quét cái sân còn thở dốc cơ mà.'] : k.face === 'weak' ? ['Khảo hạch chưa tới ngày, bây giờ chưa nhận người đâu.', 'Đạo hữu cứ tu thêm ít lâu, năm nào Thiên Cung chẳng mở cổng.'] : k.face === 'mid' ? [`${real(k.realm)} rồi mà còn đi thi ngoại môn ạ?`, 'Khảo hạch chỉ nhận người từ Trúc Cơ trở xuống thôi. Tiền bối vào là ngồi ghế giám khảo đấy.'] : ['Vãn… vãn bối Ngô Đại Ngưu, bái kiến tiền bối!', 'Tiền bối tìm Cung chủ phải không ạ? Người ở Vấn Thiên Các, hòn đảo cao nhất phía sau chính điện.', 'Hôm nay Thiên Cung thu đệ tử, chỉ nhận người từ Trúc Cơ trở xuống. Tiền bối đứng đây, mấy đứa đi thi run hết cả rồi.'],
  nghiem: k => k.face === 'weak' ? ['Chưa tới ngày khảo hạch. Về đi.'] : k.act ? ['Tiền bối đi thong thả. Lão phu đang bận chấm công cho ngoại môn.', 'Có một đứa quét sân nhanh bất thường, lão phu phải xem lại.'] : ['Tiền bối ghé chơi, lão phu không dám thất lễ.', 'Cột đá này chỉ đo được người mới nhập đạo. Tiền bối mà đặt tay lên, lão phu lấy gì đền cho Cung chủ.', 'Hôm nay khảo hạch đệ tử mới, chỉ nhận từ Trúc Cơ trở xuống. Tu vi như tiền bối thì lão phu chỉ dám mời trà.'],
  dao: () => ['Tiền bối muốn xem vườn thuốc ạ? Mời người cứ tự nhiên.', 'Chỉ đừng giẫm vào luống bên trái, tuần trước nó vừa mọc lại.'],
  trieu: () => ['Vãn… vãn bối Triệu Kim Hổ, tham kiến tiền bối!', 'Tiền bối có sai bảo gì, vãn bối xin chạy ngay!'],
  tuyet: () => ['Tham kiến tiền bối.', 'Kiếm của vãn bối chưa thành, không dám múa rìu qua mắt thợ.'],
  phong: () => ['Thiên Cung thủ tịch, Tiêu Cảnh Thần, bái kiến tiền bối.', 'Tiền bối tu vi cao thâm. Ngày sau vãn bối cũng sẽ đi tới bước ấy.'],
  cung: k => k.act ? [`${k.call} vào vai khéo đấy. Cả cung chỉ có mình ta nhận ra.`, 'Yên tâm, ta không nói với ai. Lâu lắm trong cung mới có chuyện vui.'] : ['Khách quý từ xa tới, mời ngồi.', 'Chính điện kia đóng đã ba vạn năm. Thiên Cung chúng ta nói là giữ cung, thật ra chỉ giữ được cái cửa.'],
};
const LOW: Record<Who, (k: Know) => string[]> = {
  ngu: k => k.act === Act.Guest ? ['Sư đệ cũng tới dự khảo hạch à? Ta là Ngô Đại Ngưu, hôm nay tới phiên giữ cổng.', 'Cứ vào sân, gặp Nghiêm trưởng lão đứng cạnh cột đá. Người hỏi gì thì đáp nấy, đừng cãi.', 'Mà đo ra hạ phẩm cũng đừng buồn. Ta hạ phẩm đây, mỗi bữa vẫn ăn ba bát cơm.']
    : k.act === Act.Chores ? [pick([k.leaves ? 'Còn giỏ linh thảo ở Bách Thảo Nhai. Qua cây cầu bên trái là tới.' : 'Mấy đống lá ngoài sân ấy, quét xong là có cơm.', 'Giường đệ ở gian bên trái. Hơi dột, được cái nằm ngắm sao không mất tiền.', 'Ta ở đây bảy năm rồi. Năm nào cũng bảo sang năm vào nội môn.'], k.met)]
    : k.act === Act.Contest ? [pick(['Đệ cứ né cho giỏi là được. Thua cũng chẳng ai cười… à, có, nhưng kệ họ.', 'Ta cược cho đệ ba cái bánh bao đấy. Cả đời tích cóp đấy.', 'Hay là giả đau bụng? Ta dìu đệ xuống cho.'], k.wins)] : ['Cung chủ cho gọi đệ kìa! Mau đi đi!'],
  nghiem: k => k.act === Act.Guest ? [] : k.act === Act.Contest ? [] : ['Việc ngoại môn thì hỏi Đại Ngưu. Lão phu bận.'],
  dao: k => k.act === Act.Guest ? ['Sư đệ đi khảo hạch à? Cột đá ở Tiếp Dẫn Đài, ngay sau sơn môn ấy.'] : k.act === Act.Chores ? ['Mang giỏ thuốc về cho Đại Ngưu giúp ta nhé. Đi thong thả, gừng tím mà dập là hết thơm.'] : k.act === Act.Contest ? [k.rock === 1 ? 'Sư đệ cẩn thận nhé. …Mà ta cứ có cảm giác người phải cẩn thận là mấy vị kia.' : 'Ta mang sẵn thuốc trị thương rồi. Đừng cố quá, sư đệ.'] : ['Ta hái thuốc ở đây, sư đệ đi thong thả nhé.'],
  trieu: k => k.act === Act.Contest ? [k.wins ? 'Hừ, hôm qua ta đau bụng thôi.' : 'Ngoại môn mà cũng dám ghi tên. Lát nữa đừng khóc.'] : ['Nhìn cái gì? Tạp dịch thì đi cửa sau.'],
  tuyet: k => [k.act === Act.Contest && k.wins < 2 ? 'Bước chân của ngươi không có tiếng. Người Luyện Khí không đi như thế.' : 'Đang luyện kiếm. Đừng đứng gần.'],
  phong: k => [k.act === Act.Contest ? 'Ngươi lên được tới đây là nhờ may mắn. Gặp ta thì hết may.' : 'Ngoại môn không có việc gì ở đây.'],
  cung: () => ['Đệ tử mới à? Lạc đường rồi, ngoại môn ở đảo phía dưới cơ.', '…Ngươi tên gì nhỉ? Thôi, không cần nói. Ta đoán cũng không phải tên thật.'],
};
/** Xong chuyện rồi: ai cũng biết người chơi là ai. Giấu lại tu vi thì họ vờ như không biết. */
const AFTER: Record<Who, (k: Know) => string[]> = {
  ngu: k => k.face === 'low' ? [pick([`${k.name} sư đệ! …Ta gọi thế đúng chưa ạ?`, 'Tiền bối cứ giấu đi, ta giả vờ giỏi lắm. Ta giả vờ chăm chỉ bảy năm nay có ai biết đâu.'], k.met)] : [pick(['Hôm trước ta bảo tiền bối nằm giường dột… Giờ giường ấy ta đóng hương cúng rồi ạ.', 'Ta thắng cược được chín cái bánh bao. Ba cái ăn rồi, sáu cái phần tiền bối.', 'Cả ngoại môn giờ quét sân ai cũng phẩy tay áo. Chẳng lá nào bay cả.', k.mercy === 2 ? 'Tiêu sư huynh quét sân sạch lắm ạ. Hôm qua còn hỏi ta cách cầm chổi.' : 'Tiêu sư huynh hôm nọ gật đầu chào ta. Ta quay lại xem sau lưng có ai không.'], k.met)],
  nghiem: k => [pick([k.stone === 2 ? 'Cột đá nứt ấy lão phu để nguyên, không cho ai sửa. Khách tới đều phải đứng ngắm một lúc.' : 'Hai vạch, ánh sáng đứng yên. Ba trăm năm chấm thi, lão phu lại không nhìn ra.', 'Lão phu xin từ chức, Cung chủ không cho. Người bảo nhìn nhầm một lần thì lần sau mới tinh.'], k.met)],
  dao: k => [pick(k.rock === 1 ? ['Tảng đá hôm ấy là tiền bối phải không? Ta đoán từ lúc thấy tiền bối nhặt bụi đá trên tay áo.', 'Giỏ này ta để riêng cho tiền bối. Gừng tím, không dập củ nào.'] : ['Hôm tảng đá rơi, tiền bối đứng ngay đấy mà không nói gì nhé. Ta nhớ đấy.', 'Giỏ này ta để riêng cho tiền bối. Gừng tím, không dập củ nào.'], k.met)],
  trieu: () => ['Tiền bối! Ba viên linh thạch hôm trước, vãn bối xin trả ba trăm viên ạ!', 'Không nhận ạ? Vậy… vậy vãn bối mang chia cho ngoại môn ngay đây.'],
  tuyet: k => [pick(['Ta nói rồi, bước chân tiền bối không có tiếng. Chẳng ai chịu nghe ta cả.', 'Tiền bối đánh với ta, chiêu nào cũng đến chậm đúng nửa nhịp. Là nhường ta phải không?'], k.met)],
  phong: k => k.mercy === 2 ? [pick(['…Còn hai tháng mười chín ngày nữa. Ta có đếm.', 'Quét sân rồi mới biết sân rộng thế này. Trước kia ta toàn bay qua.', 'Lá rụng theo gió đông nam. Muốn nhanh thì quét từ góc giếng ra.'], k.met)] : [pick(['Hôm ấy tiền bối tha cho ta, ta còn khó ngủ hơn bị phạt.', 'Ta đang học lại từ kiếm pháp nhập môn. Sư đệ ngoại môn dạy ta.'], k.met)],
  cung: k => [pick([`${k.call} rảnh thì ghé uống trà. Ghế khách khanh vẫn để trống đấy.`, 'Từ hôm ấy, đệ tử nội môn gặp ai quét sân cũng cúi chào. Thiên Cung yên hẳn.', 'Ta ngồi đây nhìn cánh cửa chính điện tám trăm năm rồi. Có hôm ngỡ nó hé ra, hoá ra là ta ngủ gật.'], k.met)],
};
/** Lời chào của từng người. */
export const lines = (w: Who, k: Know) => (k.act === Act.Done ? AFTER[w](k) : k.face === 'low' ? LOW[w](k) : stranger[w](k));

/** Ghi danh ở chỗ Nghiêm trưởng lão: chọn một cái tên giả. */
export const SIGN = { call: 'Người tiếp theo. Tên gì?', a: ['Mộc Phàm. Phàm trong phàm nhân à? Ừ, hợp.', 'Lâm Bình Thường. Ít ra cũng thật thà.', 'Vô Danh? Cha mẹ ngươi vội lắm à?'], rule: ['Đặt tay lên cột. Linh căn mấy phẩm thì đá sáng bấy nhiêu vạch.', 'Một vạch là tạp dịch, hai vạch là hạ phẩm. Năm vạch thì ba trăm năm nay lão phu chưa thấy ai.'] };
/** Đo xong: 1 là đúng hai vạch, 2 là đá nứt, 3 là sáng quá hoặc yếu quá. */
export const TESTED: Record<number, string[]> = {
  1: ['Hai vạch. Hạ phẩm.', '…Khoan. Người ta đo thì ánh sáng chập chờn, sao của ngươi lại đứng yên như đóng đinh thế kia?', 'Thôi, chắc tại đá cũ.'],
  2: ['…', 'Đá nứt rồi.', 'Ba nghìn năm không sao, đúng hôm nay thì nứt. Lão phu xin thay đá từ đời sư tổ, có ai chịu nghe đâu.', 'Không đo được thì tính là hạ phẩm.'],
  3: ['Lúc lên lúc xuống, chẳng ra phẩm nào cả.', 'Linh căn tạp quá. Tính cho ngươi hạ phẩm là lão phu đã nương tay rồi đấy.'],
};
export const ACCEPT = ['Từ hôm nay ngươi là đệ tử ngoại môn.', 'Đại Ngưu! Dẫn người mới về ngoại môn!'];
export const LEAD = 'Đi theo ta! Ngoại môn ở đảo bên trái, qua hai cây cầu.';
export const CHORES = ['Tới rồi! Từ nay đệ ở đây với ta nhé.', 'Ngoại môn phải làm việc mới có cơm. Hôm nay hai việc thôi: quét sáu đống lá trong sân, rồi sang Bách Thảo Nhai lấy giỏ linh thảo ở chỗ Tô sư tỷ.', 'Tô sư tỷ hiền lắm. Còn mấy vị khác ở nội môn thì… cứ cúi đầu là xong chuyện.'];
export const SWEPT = ['Lá tự bay đi, không ai thấy', 'Phẩy nhẹ tay áo là sạch', 'Một cơn gió rất đúng lúc', 'Quét thế này mà gọi là quét à', 'Chổi dựng ở góc sân, chưa ai đụng tới', 'Sân sạch bóng'];
export const HERB = ['A, sư đệ mới à? Ta là Tô Mộc Dao, coi vườn thuốc ở đây.', 'Giỏ của ngoại môn còn thiếu mấy gốc dưới chân vách. Sư đệ đợi ta một chút nhé.'];
export const ROCK = { saved: 'Ơ… đá tự vỡ kìa?', missed: 'Á! …May quá, suýt nữa thì trúng.' };
export const BASKET = (rock: number): Step[] => rock === 1 ? ['Tảng đá to bằng cái nhà, rơi nửa chừng thì tan thành bụi. Chuyện lạ thật đấy.', { q: 'Sư đệ đứng gần thế, có thấy gì không?', a: ['Chắc là đá mục', 'Có lẽ cao nhân nào đi ngang', 'Ta sợ quá, nhắm mắt mất rồi'], pick: i => ['Đá mục à… Vách này sư phụ bảo cứng nhất Thiên Cung cơ mà.', 'Vậy ta phải tạ ơn người ta mới được. Cao nhân ơi, đa tạ!', 'Thế à? …Trên tay áo sư đệ có bụi đá kìa.'][i] }, 'Giỏ thuốc đây. Đường về cẩn thận nhé.'] : ['Ta không sao. Vách này lâu lâu lại lở, ta né quen rồi.', 'Sư đệ mặt tỉnh bơ nhỉ? Người khác là hét lên rồi.', 'Giỏ thuốc đây. Đường về cẩn thận nhé.'];
export const PAID = ['Xong cả hai việc rồi á? Ta làm cả ngày còn chưa hết nửa cái sân!', 'Khoan… Triệu sư huynh với Tiêu sư huynh tới kìa. Đệ đứng sau lưng ta.'];
/** Bị gây sự ở sân ngoại môn. */
export const BULLY = (name: string, done: (sign: boolean) => void): Step[] => [
  'Đây là đứa hạ phẩm mới vào hả?', 'Ngoại môn ở nhờ linh khí của bọn ta, mỗi tháng nộp ba viên linh thạch. Luật của ta đấy.',
  { q: 'Sao, không có à?', a: ['Móc ra ba viên linh thạch', 'Luật này ghi ở trang nào?', 'Chỉ cười, không đáp'], pick: i => ['Biết điều đấy. Tháng sau nhớ nộp sớm.', 'Trang… trang nào là sao? Ta nói là luật!', 'Ngươi cười cái gì? Này! Ta hỏi ngươi cười cái gì?'][i] },
  { who: 'phong', s: 'Triệu sư đệ, đôi co với ngoại môn làm gì. Bẩn tay áo.' }, { who: 'phong', s: `${name}, phải không? Nhớ cho kỹ, ở Thiên Cung, chỗ đứng là do tu vi định.` }, { who: 'phong', s: 'Không phục thì lên Đăng Tiên Đài mà nói. Đại tỷ thí đang ghi tên đấy.' },
  { who: 'ngu', s: 'Đệ đừng nhìn người ta như thế! Ngoại môn cũng được ghi tên, nhưng ba trăm năm nay có ai qua nổi vòng đầu đâu.' },
  { who: 'ngu', q: 'Đệ… đệ không định ghi tên thật đấy chứ?', a: ['Ghi tên', 'Để ta nghĩ đã'], pick: i => { done(!i); return i ? 'Ừ, nghĩ cho kỹ. Ta thổi cơm đã.' : 'Trời ơi! …Thôi được, để ta đi mượn cáng trước.'; } },
];
/** Lời Nghiêm trưởng lão gọi tên lên đài, theo số trận đã thắng. */
export const CALL = (name: string, n: number) => [[`Ngoại môn, ${name}. Trận đầu, gặp Triệu Kim Hổ.`, 'Điểm tới là dừng. Cố đừng để bị khiêng xuống.'], [`${name}… lại là ngươi. Trận hai, gặp Hạ Lan Tuyết.`, 'Lão phu chấm thi ba trăm năm, chưa thấy ngoại môn nào đứng ở đây.'], [`Trận cuối. ${name}, gặp Tiêu Cảnh Thần.`, 'Cung chủ đang xem. Cả Thiên Cung đang xem.']][Math.min(2, n)];
/** Tiếng xì xào trên khán đài, theo lúc. */
export const CROWD: Record<'open' | 'win0' | 'win1' | 'pill' | 'hidden' | 'burst', string[]> = {
  open: ['Ngoại môn cũng lên đài à?', 'Ta cược ba chiêu.', 'Ba chiêu? Ngươi nể hắn quá.'], win0: ['Triệu sư huynh trượt chân đấy chứ?', 'Ăn may thôi.', 'Ngoại môn thắng nội môn… có ai ghi vào sổ chưa?'], win1: ['Hạ sư tỷ thua rồi?!', 'Hắn… hắn thở còn chưa gấp.', 'Hạ phẩm linh căn? Ai đo đấy?'],
  pill: ['Phá Anh Đan! Tiêu sư huynh nuốt Phá Anh Đan rồi!', 'Nguyên Anh! Tỷ thí đệ tử mà dùng tới Nguyên Anh?', 'Ngoại môn kia mau nhận thua đi!'], hidden: ['Thắng rồi? Hắn thắng rồi?!', 'Nguyên Anh mà thua… Trúc Cơ?', 'Ta chắc chắn là mình đang mơ.'], burst: [],
};
/** Cả sân chết lặng lúc người chơi lộ tu vi thật. */
export const AWE = (r: number) => [`${real(r)}… là ${real(r)}!`, 'Ta… ta vừa bảo người ta đi cửa sau.', 'Quỳ xuống, mau quỳ xuống!', 'Hôm qua tiền bối còn quét sân cho bọn ta!'];
/** Cung chủ mời. `end`: `lo` là lộ trên đài, `kin` là thắng mà vẫn giấu, `som` là lộ trước khi lên đài. */
export const OFFER = (k: Know): Step[] => [
  ...(k.end === 'kin' ? [`${k.name}, lại đây. Ta chỉ hỏi nhỏ thôi.`, `${k.call} giấu khéo lắm. Cả cung chỉ có mình ta nhìn ra, mà cũng phải tới lúc Tiêu Cảnh Thần ngã xuống ta mới dám chắc.`] : ['Ta là Lăng Tiêu, Cung chủ Thiên Cung. Đệ tử trong cung thất lễ, mong lượng thứ.', k.end === 'som' ? `${k.call} giấu tu vi vào ngoại môn quét sân… Nghiêm trưởng lão vừa xin từ chức, ta không cho.` : `${k.call} hạ mình quét sân, hái thuốc, rồi đánh từng trận với bọn trẻ. Nghiêm trưởng lão vừa xin từ chức, ta không cho.`]),
  'Thiên Cung xin mời làm Khách khanh trưởng lão. Không phải trực, không phải họp, cơm vẫn đủ ba bữa.',
  { q: 'Ý thế nào?', a: ['Ta nhận lời', 'Từ nay còn phải quét sân không?', 'Ta chỉ tới xem cho vui'], pick: i => ['Tốt. Thiên Cung từ nay thêm một chỗ dựa.', 'Ha ha! Ai dám giao chổi cho nữa. Nhưng thích thì cứ quét.', 'Vậy cứ coi như chỗ ghé chân. Lệnh bài này cầm lấy, cổng nào cũng mở.'][i] },
  ...(k.end === 'kin' ? ['Chuyện hôm nay ta giữ kín. Muốn đóng vai đệ tử tiếp cũng được, ta thích xem lắm.'] : []),
];
/** Tiêu Cảnh Thần tới nhận lỗi. */
export const SORRY = (k: Know, done: (m: 1 | 2) => void): Step[] => [
  ...(k.end === 'kin' ? ['…Ta thua rồi. Nuốt cả Phá Anh Đan mà vẫn thua.'] : k.wins > 2 ? ['…Ta thua rồi. Thì ra từ đầu tới cuối, tiền bối chỉ chơi với ta.'] : ['…Ta còn chưa kịp lên đài đã thua rồi.']), 'Hôm ở ngoại môn ta nói chỗ đứng là do tu vi định. Giờ mới biết câu ấy là nói cho chính mình nghe.',
  { q: 'Tiền bối muốn phạt thế nào, ta xin nhận.', a: ['Bỏ qua. Lần sau nhìn người cho kỹ', 'Quét sân ngoại môn ba tháng'], pick: i => { done(i ? 2 : 1); return i ? 'Ba tháng…? Được. Quét thì quét. Chổi để ở đâu?' : '…Đa tạ tiền bối. Câu này ta nhớ cả đời.'; } },
];
/** Ở chỗ Nghiêm trưởng lão sau khi xong chuyện: đóng vai lại từ đầu. */
export const AGAIN = { q: 'Tiền bối lại định trêu đám trẻ nữa à? Muốn thi lại từ đầu thì lão phu coi như chưa thấy gì.', a: ['Thi lại từ đầu', 'Thôi, hôm khác'], yes: 'Được. Lát nữa nhớ đeo bộ mặt ngơ ngác vào. Sổ ghi danh lão phu xé trang cũ rồi.', no: 'Vậy lão phu đi lau cột đá.' };
/** Ngô Đại Ngưu hỏi lại lúc người chơi còn nghĩ. */
export const MULL = (done: () => void): Step[] => [{ q: 'Nghĩ xong chưa? Ghi tên thật à?', a: ['Ghi tên', 'Chưa'], pick: i => { if (!i) done(); return i ? 'Ừ, không vội. Cơm còn nóng đấy.' : 'Trời ơi! …Thôi được, để ta đi mượn cáng trước.'; } }];
/** Thua một trận thì hỏi có đánh lại không. */
export const RETRY = (foe: string, done: () => void): Step[] => [{ q: `Còn đứng dậy được à? Muốn đấu lại với ${foe} không?`, a: ['Đấu lại', 'Nghỉ đã'], pick: i => { if (!i) done(); return i ? 'Nghỉ đi. Lão phu chưa xoá tên ngươi đâu.' : 'Lên đài!'; } }];
/** Đệ tử đứng gần nhau thì chuyện phiếm, theo hồi: khách, làm việc, bị gây sự, đại tỷ thí, đợi Cung chủ, xong chuyện. */
export const GOSSIP: string[][] = [
  ['Nghe nói khoá này có người mang cả nồi cơm đi thi.', 'Cột đá đo linh căn kêu một tiếng là trượt, hai tiếng là đỗ. …Hay ngược lại nhỉ?', 'Cửa chính điện hôm qua lại có tiếng gì bên trong. Chắc là chuột.'],
  ['Cơm ngoại môn hôm nay có thịt. Một miếng. Cho cả bàn.', 'Lá ngoại môn hôm nay tự bay hết. Gió ngoan thật.', 'Tiêu sư huynh sắp kết Anh rồi đấy. Đi đứng cũng khác hẳn.'],
  ['Triệu sư huynh lại đi thu linh thạch kìa. Cúi đầu xuống.', 'Nghe nói có một đứa ngoại môn dám hỏi luật ở trang nào.'],
  ['Chỗ này nhìn rõ nhất. Ta xếp hàng từ canh tư đấy.', 'Cược Tiêu sư huynh một ăn một phẩy không một. Ai chơi?', 'Hạ sư tỷ nhìn sang đây kìa! …À, nhìn cái cột.'],
  ['Cung chủ xuống kìa! Đứng thẳng lên!', 'Ta từng sai người ấy múc nước…'],
  ['Từ nay gặp ai quét sân ta cũng chào một tiếng cho chắc.', 'Ngươi bảo lão bá trông bếp có khi cũng là tiền bối nào không?', 'Cột đá nứt giờ thành chỗ cầu may rồi, sờ một cái là đỗ.'],
];
/** Tên các đệ tử đi lại trong cung. */
export const NAMES = ['Đỗ Tiểu Mãn', 'Vương Thiết Trụ', 'Lý Thanh Trúc', 'Trần Tri Thu', 'Bạch Nhược Hi', 'Mạnh Phù Sinh', 'Tống Vân Kha', 'Chu Thính Vũ', 'Cố Hoài Cẩn', 'Lâm Sơ Tuyết', 'Dương Vô Ưu', 'Hứa Tinh Lan', 'Phó Trường Ninh', 'Tạ Kinh Hồng'];
