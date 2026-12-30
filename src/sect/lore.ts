import type { Stance } from './rider';

/** Quy Nhạn Kiếm Tông: môn sinh ngự kiếm bay thành hàng như đàn nhạn về tổ. Trong hàng bao giờ cũng chừa một chỗ cho vị đại sư huynh đi mười hai năm chưa về. */
export const SECT = 'Quy Nhạn Kiếm Tông';
export type Who = 'yen' | 'chu' | 'man' | 'quy';
/** Điều người trong tông môn biết về người đang nói chuyện với mình. */
export interface Know { rank: number; realm: number; title: string; ripe: boolean; met: number; ask: number[]; sword: number; slain: boolean; /** Đang bay trong hàng. */ file: boolean }
export interface Ask { q: string; a: [string, string][] }
export interface Member { id: Who; name: string; role: string; /** Người ở xa hơn chừng này mét thì chưa trò chuyện được. */ reach: number }
export const MEMBERS: Record<Who, Member> = {
  yen: { id: 'yen', name: 'Lục Thanh Yến', role: 'Đại sư tỷ, dẫn đội tuần sơn', reach: 15 }, chu: { id: 'chu', name: 'Tống Hành Chu', role: 'Nhị sư huynh, giữ sơn môn', reach: 6.5 },
  man: { id: 'man', name: 'Diệp Tiểu Mãn', role: 'Môn sinh mới nhập môn', reach: 6.5 }, quy: { id: 'quy', name: 'Vọng Quy chân nhân', role: 'Tông chủ', reach: 8.5 },
};
export const RANKS = ['Khách', 'Ngoại môn đệ tử', 'Nội môn đệ tử', 'Chân truyền đệ tử'];
/** Tên môn sinh trong hàng: đội tuần sơn rồi tới lớp tập bay. */
export const NAMES = ['Bạch Tiểu Vũ', 'Hứa Thanh Sơn', 'Đỗ Minh Hà', 'Kỷ Vô Ưu', 'Lâm Bán Hạ', 'Trình An', 'Tạ Tri Thu', 'Phương Đại Lực', 'Ôn Như Ngọc', 'Hà Cát Tường', 'Nguyễn Tiểu Đậu', 'Mạc Vấn Tình', 'Chu Thất Thất', 'Triệu Bất Phàm', 'Vân Khởi', 'Tô Hoài', 'Liễu Khinh Yên', 'Cố Tiểu Tam', 'Dương Quá Vãng', 'Lý Thập Nhất', 'Diêu Diêu', 'Thẩm Mặc'];
export const RULES = ['Đi một hàng, về một hàng.', 'Một người rơi, hai người xuống.', 'Chỗ của ai, để nguyên cho người ấy.'];

/** Vấn Tâm Thạch hỏi ba câu, câu nào đáp thật lòng cũng qua. */
export const HEART: Ask[] = [
  { q: 'Câu thứ nhất. Đạo hữu tu tiên để làm gì?', a: [['Để sống thật lâu', 'Thật thà đấy. Sống lâu thì mới kịp đi hết chỗ đẹp.'], ['Để che chở người mình thương', 'Năm xưa đại sư huynh cũng đáp đúng câu này.'], ['Để được bay', 'Ha, ta cũng thế! Có điều hồi ấy ta ngại, không dám nói ra.']] },
  { q: 'Câu thứ hai. Đang đánh nhau với yêu thú thì một đồng môn rơi xuống. Làm gì trước?', a: [['Lao xuống đỡ người ấy', 'Môn quy thứ hai đấy. Chưa học mà đã thuộc rồi.'], ['Chém yêu thú trước, kẻo mất cả hai', 'Cũng có lý. Nhưng chém xong nhớ ngoái xuống nhìn người ta một cái.'], ['Gọi cả đội cùng xuống', 'Đông vui! Môn quy chỉ bắt hai người xuống, chứ có cấm xuống cả đàn đâu.']] },
  { q: 'Câu cuối, sư phụ mới thêm vào mười hai năm trước. Có một người đi mãi chưa về. Chỗ của người ấy, nên để trống tới bao giờ?', a: [['Tới khi người ấy về', '…Ừ. Cả tông môn này cũng đáp như vậy.'], ['Ai bay vào cũng được, miễn là còn nhớ tên người ấy', 'Câu này khó nghe đấy. Nhưng sư phụ bảo sớm muộn cũng phải có người nói ra.'], ['Ta không biết', 'Ta cũng không biết. Mười hai năm rồi vẫn chưa biết.']] },
];
export const PASSED = ['Đá sáng rồi kìa! Thấy chưa, ta đã bảo là không khó.', 'Cầm lấy Nhạn lệnh này. Từ nay sư đệ là người của Quy Nhạn.', 'Muốn bay cùng đội tuần sơn thì cứ vào chỗ trống bên cánh trái, hàng thứ hai. Sư phụ dặn thế, đừng hỏi ta vì sao.'];

/** Việc tông môn. `day`: lời giao việc; `wait`: lời nhắc khi chưa xong; `well`: lời khen khi xong; `need`: phải làm được bao nhiêu. */
export interface Duty { id: string; name: string; need: number; day: string; wait: string; well: string }
export const DUTIES: Duty[] = [
  { id: 'tuan', name: 'Tuần sơn', need: 60, day: 'Đội của sư tỷ đang tuần ngoài kia. Sư đệ bay cùng họ một đoạn đi, cứ vào chỗ trống bên cánh trái là được.', wait: 'Sư tỷ vẫn đang chừa chỗ cho đệ đấy. Tìm đàn sáng bay thành chữ V là thấy.', well: 'Nghe nói sư đệ giữ hàng khéo lắm. Sư tỷ mà khen thì cả năm mới có một lần.' },
  { id: 'kiem', name: 'Bắt kiếm cho Tiểu Mãn', need: 1, day: 'Tiểu Mãn lại để sổng kiếm rồi. Thanh kiếm ấy đang chạy lung tung quanh núi, sư đệ bay kèm nó một lúc cho nó nguôi là bắt được.', wait: 'Kiếm của Tiểu Mãn vẫn còn chạy ngoài kia. Đừng chụp, cứ bay cạnh nó thôi.', well: 'Bắt được rồi à? Lần trước ta đuổi cả buổi, về tới nơi còn bị nó gõ vào đầu.' },
  { id: 'thu', name: 'Đưa thư', need: 1, day: '', wait: 'Thư còn trong áo sư đệ đấy. Người ta chắc đang ngóng.', well: 'Đưa tới tay rồi thì tốt. Thư mà để lâu, chữ nào cũng nguội.' },
  { id: 'thao', name: 'Hái ba gốc tiên thảo', need: 3, day: 'Tàng thư lâu vừa có người luyện công quá sức, nằm liệt ba hôm. Sư đệ kiếm giúp ba gốc tiên thảo, mọc dại hay trồng trong luống đều được.', wait: 'Ba gốc tiên thảo nhé. Người nằm kia vẫn đang kêu đói, chắc là sắp khoẻ rồi.', well: 'Thuốc sắc xong rồi. Uống một bát là dậy đòi bánh bao ngay.' },
  { id: 'yeu', name: 'Trừ yêu', need: 1, day: 'Yêu thú lại quấy thuyền chài ngoài kia. Sư đệ hạ giúp một con, con nào cũng được, nhưng nhớ mang cả mình về.', wait: 'Chưa gặp yêu thú à? Trong Vạn Thú Lâm lúc nào chẳng có.', well: 'Người dưới bến vừa gửi lên một giỏ cá, bảo là tạ ơn sư đệ. Ta ăn giúp một nửa rồi.' },
  { id: 'ma', name: 'Trừ ma', need: 3, day: 'Người của Huyết Ma Giáo dạo này lảng vảng sang tận bến chài, sư phụ lo lắm. Sư đệ sang Huyết Ma Uyên hạ ba tên cho chúng biết sợ. Ba thôi nhé, đừng ham.', wait: 'Huyết Ma Uyên ở phía đông nam, cứ thấy chỗ nào trời đỏ rực thì tới. Đi một mình ngại thì dẫn đội tuần sơn theo.', well: 'Nghe nói đêm qua bên ấy đóng chặt cổng, không đứa nào dám ló mặt ra. Sư phụ ăn thêm được nửa bát cơm đấy.' },
];
/** Thư gửi cho bốn đạo hữu: lời giao việc của Hành Chu, và câu người nhận nói khi cầm thư. Thứ tự như trong `PEOPLE`. */
export const LETTERS: [string, string][] = [
  ['Sư phụ gửi thư cho Vân Hạc ở chùa Đạp Vân. Hình như lại hỏi chuyện bánh hoa quế.', 'Thư của Vọng Quy chân nhân à? Lại hỏi bánh hoa quế… Đạo hữu nhắn giúp, mùa này quế vừa nở.'],
  ['Thư này gửi Thanh Nhược dưới Linh Dược Cốc, xin thêm thuốc trặc chân. Lớp mới ngày nào cũng có người ngã kiếm.', 'Lại thuốc trặc chân… Bên ấy dạy bay hay dạy ngã vậy? Được rồi, mai ta gửi lên.'],
  ['Thư này của sư tỷ, gửi Hồng Lăng trên Vạn Kiếm Phong. Đừng mở ra xem, ta mở một lần rồi, bị phạt chép môn quy ba trăm lượt.', 'Của Thanh Yến à. Năm nào cũng hỏi đúng một câu, có thấy thanh kiếm nào buộc dải lụa đỏ không. …Để ta trả lời sau.'],
  ['Thư mời Tử Huyền trên tiên cung sang gảy một khúc, hôm tông môn làm lễ. Sư phụ viết đi viết lại năm lần đấy.', 'Chân nhân viết chữ vẫn run như thế. Đạo hữu thưa lại giúp, ta sẽ sang, mang theo cả đàn.'],
];

const pick = (l: string[], n: number) => l[n % l.length];
/** Lời của từng người: `n` là đã trò chuyện mấy lần ở bậc này. */
export const LINES: Record<Who, (k: Know, n: number) => string[]> = {
  yen: (k, n) => k.sword === 1 ? [pick(['Dải lụa đỏ, buộc ở chuôi. Huynh ấy buộc vụng lắm, nhìn là biết.', 'Phía Vạn Kiếm Phong. Ta dẫn đội bay qua đó mười hai năm, vậy mà chưa lần nào dám đáp xuống.'], n)]
    : k.sword === 2 ? ['…Đệ tìm thấy rồi à.', 'Đừng đưa ta. Mang về cho sư phụ đi, người đợi lâu hơn ta.']
    : k.rank > 2 ? (n ? [pick(['Đệ dẫn đi, bọn ta theo sau. Đội nào đi trước cũng phải ngoái lại nhìn người bay cuối.', 'Dải lụa ta giặt lại rồi, màu vẫn không đỏ như xưa. Thôi, để vậy cũng đẹp.', 'Huynh ấy mà thấy đệ rẽ khúc vừa rồi thể nào cũng cười.'], n)] : ['Đại sư huynh để kiếm lại, nghĩa là huynh ấy tự chọn ở lại. Ta giận mười hai năm, giờ thì thôi.', 'Hôm nay đệ dẫn đội đi. Bọn ta theo sau.'])
    : k.rank === 2 ? (n ? [pick(['Sư phụ không cho ai bay vào chỗ đó. Vậy mà hôm đệ nhập môn, người lại bảo: để nó vào.', 'Đệ biết vì sao nhạn bay thành chữ V không? Con trước rẽ gió cho con sau. Mỏi thì đổi chỗ, không ai phải bay một mình.', 'Giữ hàng tốt lắm. Đừng nói với bọn kia là ta khen.'], n)] : ['Chỗ trống ấy là của đại sư huynh, Cố Vân Quy.', 'Mười hai năm trước huynh ấy đuổi theo một bóng đen về phía tây bắc, dặn bọn ta cứ giữ hàng, lát nữa huynh ấy về.', 'Bọn ta vẫn đang giữ hàng đây.'])
    : k.rank === 1 ? (n ? [k.file ? pick(['Cổ tay thả lỏng. Kiếm dưới chân chứ có phải ngựa đâu mà ghì.', 'Rẽ thì nhìn vai người trước, đừng nhìn mũi kiếm của mình.', 'Được đấy. Lần sau thử nhắm mắt nghe gió xem.'], n) : 'Muốn nói chuyện thì vào hàng đã. Cánh trái, chỗ thứ hai.'] : ['Nhạn lệnh à. Vậy từ nay gọi ta là sư tỷ.', 'Chỗ của đệ là thứ hai bên cánh trái. Giữ nhịp theo ta, đừng nhìn xuống.'])
    : n ? [pick(['Muốn học bay trong hàng thì tới Lạc Nhạn Phong, phía đông nam. Cứ nhìn chùm núi treo xếp hình đàn nhạn là thấy.', 'Đạo hữu bay một mình mãi không chán à?'], n)] : ['Đạo hữu ngự kiếm cũng vững đấy. Ta là Lục Thanh Yến của Quy Nhạn Kiếm Tông, đang dẫn các sư đệ sư muội đi tuần.', 'Bọn ta bay thành hàng như nhạn. Người trước rẽ gió, người sau đỡ mệt, đi bao xa cũng về đủ.', 'Chỗ trống bên cánh trái kia à? Có người rồi. Chỉ là người ấy chưa về.', 'Muốn học bay trong hàng thì tới Lạc Nhạn Phong, phía đông nam. Cứ nhìn chùm núi treo là thấy.'],
  chu: (k, n) => k.sword === 2 ? ['Thanh kiếm này…', 'Sư phụ ở trước điện ấy. Đệ mang lên đi. Ta… ta coi cổng.'] : k.rank ? [pick(['Rảnh thì uống với ta một chén. À quên, môn quy cấm uống lúc trực. Đây là nước mơ.', 'Ngày xưa ta bay vị trí thứ ba, ngay sau lưng đại sư huynh. Huynh ấy bay êm tới mức ta ngủ gật được.', 'Sơn môn này có thềm, có cổng, có biển, chỉ thiếu mỗi đường đi bộ lên. Ai xây thế không biết.', 'Tiểu Mãn vừa bay qua đầu ta. Nói cho đúng là rơi qua đầu ta.'], n)]
    : n ? ['Đạo hữu lại tới à? Đá Vấn Tâm vẫn ở kia, lúc nào muốn thì hỏi.'] : ['Ấy, khách quý! Ta là Tống Hành Chu, hôm nay tới phiên giữ sơn môn. Nói là giữ, chứ cả năm có ai trèo lên tới đây đâu.', `Quy Nhạn Kiếm Tông chỉ có ba điều môn quy. ${RULES[0]} ${RULES[1]} ${RULES[2]} Hết rồi, dễ nhớ không?`],
  man: (k, n) => k.rank ? (n ? [pick(['Hôm nay ta lên được ba trượng! …Hai trượng rưỡi.', 'Sư tỷ bảo cứ nhìn đường chân trời thì hết sợ. Nhưng đường chân trời nó cứ nghiêng!', 'Đệ bay giỏi thế, có bao giờ sợ không? Nói thật đi, ta không kể với ai đâu.', 'Ta đặt tên cho kiếm rồi. Tên là Đứng Yên. Nó không nghe.'], n)] : ['Đệ nhập môn rồi à? Vậy là vào sau ta! Phải gọi ta là sư tỷ!', 'Ba tháng nay ai ta cũng phải gọi là sư huynh sư tỷ, cuối cùng cũng có người để ta sai… à để ta chỉ bảo.'])
    : n ? [pick(['Khoan khoan, đừng lại gần, ta đang giữ thăng bằng!', 'Hôm nay ta lên được ba trượng! …Hai trượng rưỡi.'], n)] : ['Khoan khoan khoan, đừng lại gần, ta đang giữ thăng bằng!', '…Được rồi. Ta là Diệp Tiểu Mãn, nhập môn ba tháng, bay được hai trượng rưỡi.', 'Đừng nói với ai là ta sợ độ cao nhé.'],
  quy: (k, n) => k.sword === 1 ? ['Nhạn lệnh của nó sáng lên, ta cũng thấy.', 'Đi đi con. Tìm được hay không cũng nhớ về, ta để đèn.'] : k.rank > 2 ? [pick(['Hôm nay gió tốt. Con dẫn chúng nó đi xa một chút cũng được.', 'Ta tính đổi đạo hiệu, mà ngồi mãi chưa nghĩ ra tên nào. Thôi, Vọng Quy cũng quen miệng rồi.', 'Chuông ngoài kia mỗi chiều vẫn đánh. Không phải để đợi ai nữa, để chúng nó biết giờ về ăn cơm.'], n)]
    : k.rank ? [pick(['Kiếm của tông môn chỉ dạy một chiêu: đi được thì phải về được.', 'Người ta hỏi ta sao lấy đạo hiệu là Vọng Quy. Có người đi chưa về thì phải có người ngồi đợi chứ.', 'Thanh Yến nghiêm với con là phải. Đêm nào nó cũng đi đếm đủ người rồi mới ngủ.', 'Ngày nào cũng có đứa hỏi ta bao giờ đại sư huynh về. Ta bảo sắp rồi. Nói mười hai năm, tự mình cũng tin.'], n)]
    : n ? ['Cứ tự nhiên. Trà ở trong điện, tự rót nhé, ta ngồi quen chỗ này rồi.'] : ['Khách ở Đạp Vân sang à? Bánh hoa quế bên chùa còn làm không?', 'Cứ đi xem quanh núi đi. Chỉ đừng ngồi vào chỗ trống ở đầu bàn ăn, chỗ ấy có người rồi.'],
};
/** Lễ nhận vào nội môn, ở chỗ tông chủ. */
export const INNER = ['Hành Chu kể với ta rồi. Việc nào con cũng làm tới nơi tới chốn.', 'Từ hôm nay con là nội môn đệ tử. Gặp yêu thú thì cứ gọi một tiếng, đội nào ở gần cũng sẽ tới.', 'Còn chỗ trống bên cánh trái… cứ bay ở đó đi. Đừng ngại.'];
/** Chuyện thanh kiếm: Thanh Yến nhờ đi tìm. */
export const OMEN = ['Đêm qua Nhạn lệnh của đại sư huynh sáng lên một lần. Chỉ một lần thôi, ở phía Vạn Kiếm Phong.', 'Kiếm của huynh ấy có buộc một dải lụa đỏ ở chuôi. Ta buộc.', 'Ta phải giữ đội, không đi được. Đệ đi thay ta nhé?'];
export const FOUND = ['Thanh kiếm cắm bên gốc tùng già, mũi núi trông thẳng ra biển. Dải lụa ở chuôi đã bạc gần hết màu đỏ.', 'Chạm vào chuôi, bên tai chợt nghe gió ù ù và một giọng nói rất gần: “Giữ hàng nhé. Lát nữa ta về.”', 'Có thứ gì rất lớn đã từ ngoài biển kéo vào, tới trước mũi kiếm này thì dừng lại, và không đi thêm được bước nào nữa.'];
/** Trả kiếm: `ask` là câu người chơi đã đáp ở Vấn Tâm Thạch. */
export const RETURN = (ask: number) => ['…Đúng là kiếm của nó. Dải lụa này Thanh Yến buộc cho nó hồi mới nhập môn.', 'Vân Quy không lạc. Nó ở lại chặn thứ kia, để mấy đứa nhỏ kịp bay về. Mười hai năm nay ta vẫn đoán thế, mà không dám nói.', ['Hôm Vấn Tâm con đáp: để trống tới khi người ấy về. Giờ thì nó về rồi.', 'Hôm Vấn Tâm con đáp: ai bay vào cũng được, miễn là còn nhớ tên người ấy. Ta nghĩ mãi, thấy con đáp đúng.', 'Hôm Vấn Tâm con đáp: không biết. Giờ thì cả ta với con đều biết rồi.'][ask] ?? 'Giờ thì nó về rồi.', `${RULES[2]} Từ nay chỗ ấy là của con, chân truyền đệ tử của Quy Nhạn Kiếm Tông.`, 'Hành Chu, đánh chuông đi. Gọi cả nhà về.'];

/** Chuyện vãn giữa hàng: mỗi mẩu vài câu, số là người nói (0 người dẫn đầu, từ 1 là các môn sinh). `at`: chỉ nói khi bay ngang nơi ấy; `rank`: từ bậc nào của người chơi. */
export interface Gossip { l: [number, string][]; at?: 'chua' | 'kiem' | 'thuoc' | 'khuyet'; min?: number; max?: number }
export const GOSSIP: Gossip[] = [
  { l: [[1, 'Chiều nay nhà bếp làm bánh bao đấy.'], [2, 'Nhân gì?'], [0, 'Giữ hàng.'], [1, '…Nhân thịt.']] },
  { l: [[3, 'Gió hôm nay êm nhỉ.'], [4, 'Êm thế này dễ ngủ gật lắm. Hôm qua có người ngủ gật tuột khỏi hàng đấy.'], [3, 'Là huynh chứ ai.']] },
  { l: [[2, 'Đừng nhìn xuống, đừng nhìn xuống…'], [5, 'Muội lẩm bẩm cả buổi rồi đấy.']] },
  { l: [[5, 'Cách nhau hai thân kiếm thôi, đừng dính vào đuôi ta.'], [6, 'Là đuôi của huynh cứ lùi vào mũi ta.']] },
  { l: [[1, 'Có khi nào đại sư huynh đang ở dưới kia nhìn lên không nhỉ?'], [4, 'Có chứ. Thế nên mới phải bay cho đẹp.']], max: 2 },
  { l: [[6, 'Hôm trước ta mơ thấy kiếm biết nói.'], [3, 'Nó nói gì?'], [6, 'Bảo ta nặng quá.']] },
  { l: [[4, 'Tuần xong ai đi tắm suối không?'], [1, 'Nhạn Tuyền là linh mạch, không phải chỗ tắm.'], [4, 'Ta có nói tắm ở Nhạn Tuyền đâu.'], [0, 'Chép môn quy, hai trăm lượt.']] },
  { l: [[2, 'Sư đệ mới bay khá đấy chứ.'], [5, 'Suỵt, khen nhiều là rơi đấy.']], min: 1 },
  { l: [[1, 'Từ ngày có người bay chỗ kia, hàng mình cân hẳn.'], [3, 'Ừ. Gió đỡ tạt hẳn.']], min: 1, max: 2 },
  { l: [[0, 'Đi một hàng.'], [1, 'Về một hàng!'], [2, 'Về một hàng!']] },
  { l: [[3, 'Phía đông nam lại đỏ rực cả chân trời. Huyết Ma Uyên đấy.'], [2, 'Đừng nhìn, đừng nhìn…'], [0, 'Còn đội tuần sơn ở đây thì chúng chưa dám sang đâu.']] },
  { l: [[5, 'Lần ấy bay lạc qua U Minh Cốc, ta nghe có người gọi tên mình.'], [1, 'Huynh có thưa không?'], [5, '…Có.'], [1, 'Trời ơi!']] },
  { l: [[6, 'Người ta bảo trên chín tầng mây có một toà thiên cung bỏ không.'], [4, 'Bỏ không thì mình dọn lên ở.'], [3, 'Huynh quét sân nhé.']] },
  { l: [[0, 'Thứ năm ấy từ ngoài biển kéo vào, là từ phía đông nam.'], [1, 'Giờ hàng mình đủ người rồi, sang đòi được chưa ạ?'], [0, 'Giữ hàng. …Sắp rồi.']], min: 3 },
  { l: [[3, 'Dưới kia là chùa Đạp Vân. Bánh hoa quế ở đó ngon nhất vùng.'], [6, 'Huynh chỉ nhớ mỗi chuyện ăn.']], at: 'chua' },
  { l: [[4, 'Có ai đứng dưới sân chùa vẫy tay kìa.'], [2, 'Là cái cây.']], at: 'chua' },
  { l: [[0, 'Qua Vạn Kiếm Phong thì bay khẽ thôi. Kiếm dưới ấy đều có chủ cả.']], at: 'kiem' },
  { l: [[5, 'Vạn thanh kiếm… không biết có thanh nào buộc dải lụa đỏ không.'], [0, 'Giữ hàng.']], at: 'kiem', max: 2 },
  { l: [[1, 'Thơm quá, Linh Dược Cốc đang mùa hoa.'], [6, 'Hắt xì!'], [4, 'Bịt mũi lại, sổng kiếm bây giờ.']], at: 'thuoc' },
  { l: [[0, 'Tới chỗ khuyết rồi. Chào đại sư huynh đi.'], [1, 'Đại sư huynh, bọn đệ đi tuần về rồi đây!']], at: 'khuyet', max: 2 },
  { l: [[0, 'Tới ngọn Vân Quy rồi.'], [2, 'Đại sư huynh, hôm nay về đủ cả!']], at: 'khuyet', min: 3 },
];
export const CATCH = ['Một người rơi, hai người xuống!', 'Đỡ được rồi, đừng vùng!', 'Nắm lấy tay ta!'];
export const JOIN = ['Vào hàng rồi thì theo nhịp ta.', 'Chỗ ấy đón gió hơi mạnh, hạ thấp người xuống một chút.', 'Tốt. Giữ nguyên như thế.'];

/** Số đo từng kiểu người: đo trên khối 3D trong `public/monphai`, viết bằng `dang.py` lúc đóng gói. */
export type Look = 'nu' | 'nam' | 'nu2' | 'nam2' | Who;
export const STANCES: Record<Look, Stance> = {
  nu: { file: 'nu', hip: 0.92, chest: 1.24, yaw: 1.76, neck: [-0.12, 1.358, 0.159], head: 0.75, nod: -0.08, toHead: [0.7107, 0.0588, -0.6589, 0.1105, 0.0118, 0.9657, 0.0989, -1.3259, 0.6614, -0.0804, 0.7062, 0.076], back: -0.12, eyes: [[-0.0295, 0.1162, 0.0155, 0.0082], [0.0301, 0.1152, 0.0155, 0.0082]], tilt: 0.25, front: 0.05, lid: [0.798, 0.668, 0.605], sword: [2.3, 0.105, 0] },
  nam: { file: 'nam', hip: 0.92, chest: 1.3, yaw: 1.68, neck: [-0.142, 1.42, 0.027], head: 0.66, nod: -0.1, toHead: [0.7893, 0.0267, -0.6134, 0.0911, 0.0385, 0.9949, 0.0928, -1.4099, 0.6128, -0.0969, 0.7843, 0.2036], back: -0.12, eyes: [[-0.0336, 0.1313, 0.0155, 0.0082], [0.0295, 0.13, 0.0155, 0.0082]], tilt: 0.25, front: 0.05, lid: [0.754, 0.596, 0.517], sword: [2.3, 0.105, 0] },
  nu2: { file: 'nu', alt: 'nu', hip: 0.92, chest: 1.24, yaw: 1.76, neck: [-0.12, 1.358, 0.159], head: 0.75, nod: -0.08, toHead: [0.7107, 0.0588, -0.6589, 0.1105, 0.0118, 0.9657, 0.0989, -1.3259, 0.6614, -0.0804, 0.7062, 0.076], back: -0.12, eyes: [[-0.0295, 0.1162, 0.0155, 0.0082], [0.0301, 0.1152, 0.0155, 0.0082]], tilt: 0.25, front: 0.05, lid: [0.798, 0.668, 0.605], sword: [2.3, 0.105, 0] },
  nam2: { file: 'nam', alt: 'nam', hip: 0.92, chest: 1.3, yaw: 1.68, neck: [-0.142, 1.42, 0.027], head: 0.66, nod: -0.1, toHead: [0.7893, 0.0267, -0.6134, 0.0911, 0.0385, 0.9949, 0.0928, -1.4099, 0.6128, -0.0969, 0.7843, 0.2036], back: -0.12, eyes: [[-0.0336, 0.1313, 0.0155, 0.0082], [0.0295, 0.13, 0.0155, 0.0082]], tilt: 0.25, front: 0.05, lid: [0.754, 0.596, 0.517], sword: [2.3, 0.105, 0] },
  yen: { file: 'yen', hip: 0.92, chest: 1.17, yaw: 0.57, neck: [-0.098, 1.288, 0.194], head: 0.15, nod: -0.11, toHead: [0.9883, 0.0124, -0.1522, 0.1108, 0.0044, 0.994, 0.1097, -1.3008, 0.1526, -0.1091, 0.9822, -0.0348], back: -0.12, eyes: [[-0.0291, 0.1201, 0.0155, 0.0082], [0.0301, 0.1189, 0.0155, 0.0082]], tilt: 0.25, front: 0.05, lid: [0.752, 0.611, 0.551], sword: [2.3, 0.105, 0] },
  chu: { file: 'chu', hip: 0.92, chest: 1.36, yaw: 1.01, neck: [0.006, 1.484, 0.162], head: 0.29, nod: -0.12, toHead: [0.9579, -0.0151, -0.2865, 0.0628, 0.0478, 0.9931, 0.1073, -1.4916, 0.2829, -0.1164, 0.952, 0.0172], back: -0.12, eyes: [[-0.0291, 0.1236, 0.0155, 0.0082], [0.0327, 0.1238, 0.0155, 0.0082]], tilt: 0.25, front: 0.05, lid: [0.769, 0.629, 0.559], sword: [2.3, 0.105, 0] },
  man: { file: 'man', hip: 0.92, chest: 0.89, yaw: 1.57, neck: [0.091, 1.009, 0.168], head: 0.83, nod: -0.23, toHead: [0.6441, 0.0326, -0.6885, 0.0238, 0.1334, 0.9186, 0.1682, -0.9676, 0.6763, -0.2122, 0.6226, 0.0482], back: -0.12, eyes: [[-0.0319, 0.1198, 0.0155, 0.0082], [0.0271, 0.118, 0.0155, 0.0082]], tilt: 0.25, front: 0.05, lid: [0.826, 0.656, 0.59], sword: [2.3, 0.105, 0] },
  quy: { file: 'quy', hip: 0.34, chest: 0.71, yaw: 1.57, neck: [-0.066, 0.833, -0.006], head: 1.54, nod: -0.14, toHead: [0.0349, 0, -0.9994, -0.0042, 0.1391, 0.9903, 0.0049, -0.816, 0.9897, -0.1392, 0.0346, 0.1813], back: -0.12, eyes: [[-0.0314, 0.1283, 0.0155, 0.0082], [0.0311, 0.1272, 0.0155, 0.0082]], tilt: 0.25, front: 0.05, lid: [0.661, 0.526, 0.485], sword: [4.2, 0.25, 0], sit: true },
};
