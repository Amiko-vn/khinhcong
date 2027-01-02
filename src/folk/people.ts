import type { LookName } from '../life/looks';
import { DAIS, FLOATS, LODGE } from '../world/lands';

/** Điều các đạo hữu biết về người đang nói chuyện với mình. */
export interface Ctx { realm: number; title: string; ripe: boolean; full: boolean; talks: number; vein: string; herbs: number; slain: boolean }
export interface Person {
  id: 'hac' | 'lang' | 'nhuoc' | 'huyen' | 'coco' | 'lacthan' | 'loitrach' | 'nude' | 'diep' | 'hoa' | 'lien' | 'phi' | 'tinh' | 'long' | 'phuong' | 'nguyet'; name: string; /** Chỉ hiện thân khi người chơi đã tới cảnh giới này. */ rank?: number; /** Tu vi của người ấy, cách viết ở `src/play/rank.ts`. Trên quần đảo chưa ai tới Hóa Thần, Hồng Lăng chỉ chịu thua khi người chơi đã Hóa Thần: đừng để lời thoại nói khác. */ tu: number; role: string; /** Hình người trong `life/looks.ts`. */ look: LookName;
  /** Chỗ đứng, hướng quay mặt; `reach`: đứng gần chừng này thì bắt chuyện được. */
  at: [number, number, number]; yaw: number; reach: number;
  first: string[]; again: (c: Ctx) => string[]; /** Câu nói kèm quà. */ gift: string; /** Câu mở đầu khi người chơi tới mà đang giấu tu vi; chỉ cao nhân mới nhận ra. */ veiled?: string; idle: string[];
}

export const PEOPLE: Person[] = [
  {
    id: 'hac', name: 'Vân Hạc', tu: 2.7, role: 'Sư tỷ ở chùa', at: [-6.8, 43, 97.6], yaw: 0.8, reach: 4.4,
    look: 'su',
    first: ['Đạo hữu tỉnh rồi à? Ta là Vân Hạc, trông coi ngôi chùa này. Ngoài kia mây đang lên, rất hợp để tập bay.', 'Linh khí trong quần đảo tụ ở các linh mạch. Cứ theo dấu vàng mà tới, ngồi xuống tĩnh toạ là hút được.', 'Bay mệt thì về đây, lúc nào ta cũng ở quanh sân.'],
    again: c => c.ripe ? ['Khí tức của đạo hữu đầy tới miệng bình rồi. Lên đài độ kiếp trên đỉnh núi đi, đừng chần chừ.', 'Lôi kiếp nhắm vào chỗ đạo hữu đang đứng. Thấy vòng đỏ dưới chân thì lướt sang bên ngay.'] : c.full ? [`${c.title}… Ta tu ở đây đã lâu mà chưa thấy ai đi nhanh như đạo hữu.`] : c.realm >= 4 ? ['Hôm ấy con mắt trên trời mở ra, ta tưởng cả ngọn núi này không còn. Vậy mà đạo hữu vẫn đứng đó.', 'Hóa Thần rồi, cả quần đảo này chưa từng có ai. Đạo hữu còn nhớ đường về chùa là ta mừng.'] : c.realm >= 3 ? ['Hôm lôi long giáng xuống, cả chùa đều nghe tiếng. Ta đứng ở sân nhìn lên, tới lúc mây tan mới dám thở.', `Nguyên anh đã thành thì trời đất là nhà. ${c.vein} vẫn còn linh khí, đạo hữu ghé qua cho vững cảnh giới.`] : c.realm >= 1 ? [`Đã là ${c.title} rồi, bước chân nhẹ hẳn đi.`, `${c.vein} còn nhiều linh khí lắm, đạo hữu thử ghé xem.`] : [`${c.title}, căn cơ khá vững.`, `Gần đây nhất là ${c.vein}. Tĩnh toạ ở đó một lúc sẽ thấy khác.`],
    gift: 'Đưa tay đây, ta truyền cho một chút chân khí.', idle: ['Chân khí của ta cũng cần thời gian hồi lại. Lát nữa đạo hữu hãy ghé.', 'Đàn hạc trên kia ngày nào cũng bay ngang giờ này.', 'Đi đường cẩn thận, hết khí giữa biển thì lạnh lắm.'],
  },
  {
    id: 'nhuoc', name: 'Thanh Nhược', tu: 2.25, role: 'Dược sư Linh Dược Cốc', at: [LODGE.x - 6, LODGE.h, LODGE.z + 11], yaw: 0.35, reach: 4.4,
    look: 'duoc',
    first: ['Nhẹ chân thôi, mấy luống bên kia vừa nảy mầm đấy. Ta là Thanh Nhược, chăm vườn thuốc trong cốc này.', 'Tiên thảo mọc dại thì hái được ngay, còn được thêm hạt. Có hạt rồi thì đem xuống luống mà gieo.', 'Cây lớn theo ngày giờ thật, đạo hữu cứ đi chơi rồi quay lại thu hoạch.'],
    again: c => c.realm >= 4 && !c.herbs ? ['Đạo hữu bước ngang qua mà cả vườn thuốc nở hoa trái mùa. Ta còn chưa kịp ghi chép.', 'Luống đất vẫn để dành cho đạo hữu đấy, muốn gieo lúc nào cũng được.'] : c.realm >= 3 && !c.herbs ? ['Đạo hữu giờ đứng yên giữa trời cũng được, thuốc của ta chắc chẳng còn mấy tác dụng.', 'Nhưng luống đất thì vẫn cần người gieo. Đạo hữu đừng bỏ trống nó nhé.'] : c.herbs > 0 ? [`Mấy luống của đạo hữu lên tốt lắm, ta có tưới giúp rồi.`] : c.realm >= 1 ? ['Băng Tâm Lan chỉ mọc trên đảo treo, giờ đạo hữu đủ sức bay lên hái rồi đó.'] : ['Luống còn trống nhiều lắm, đạo hữu gieo thử một ít Thanh Linh Thảo xem.'],
    gift: 'Uống chén thuốc này cho lại sức, và cầm thêm ít hạt về gieo.', idle: ['Thuốc đang sắc dở, lát nữa đạo hữu quay lại nhé.', 'Huyết Linh Chi thích chỗ rậm, trong Vạn Thú Lâm nhiều lắm, mà yêu thú cũng nhiều.', 'Hồ lô này đựng rượu thuốc, không phải để uống chơi đâu.'],
  },
  {
    id: 'lang', name: 'Hồng Lăng', tu: 3.4, role: 'Kiếm tu Vạn Kiếm Phong', at: [DAIS.x - 9, DAIS.h + 0.8, DAIS.z + 6], yaw: 0.3, reach: 4.4,
    look: 'kiem',
    first: ['Dừng bước. Kiếm đài này không phải chỗ dạo chơi… Mà thôi, đạo hữu tới được tận đây cũng có bản lĩnh.', 'Ta là Hồng Lăng. Trên phong này vạn thanh kiếm gãy, mỗi thanh là một người không chịu lùi.', 'Yêu thú sắp ra đòn thì khắp mình nó ửng đỏ. Đừng đỡ, lướt ngang qua rồi hãy đánh trả.'],
    again: c => c.realm >= 4 ? ['Pháp tướng của đạo hữu cao hơn cả Vạn Kiếm Phong. Kiếm của ta ngân suốt một đêm.', 'Tỉ thí với đạo hữu bây giờ, ta biết mình thua. Biết mà vẫn muốn thử.'] : c.realm >= 3 ? [c.slain ? 'Yêu thú trong rừng nghe tiếng đạo hữu là đã lùi. Kiếm đài này cũng nên có một chỗ cho đạo hữu.' : 'Tu tới Nguyên Anh mà tay chưa từng dính máu yêu thú. Hiếm thấy.', 'Ta vẫn chưa chịu thua đâu. Kiếm của ta cũng vừa mài xong.'] : c.slain ? ['Trên người đạo hữu có mùi máu yêu thú. Đánh được đấy.', 'Giao long đau nhất là ở đầu. Tung chưởng thì nhằm vào đó, pháp thuật thì tự nó biết đường tìm.'] : c.realm >= 1 ? [`${c.realm === 1 ? 'Trúc Cơ' : 'Kim Đan'} rồi mà chưa hạ được yêu thú nào sao? Xuống Vạn Thú Lâm thử kiếm đi.`] : ['Vạn Kiếm Quyết của đạo hữu còn non, nhưng kiếm ý thì có.'],
    gift: 'Nhìn cho kỹ. Ta chỉ xuất một kiếm thôi.', idle: ['Kiếm ý không phải thứ cho liên tục được. Đi luyện đi.', 'Thanh cự kiếm sau lưng ta cắm ở đó đã nghìn năm, chưa ai rút nổi.', 'Đứng xa mũi kiếm ra một chút.'],
  },
  {
    id: 'huyen', name: 'Tử Huyền', tu: 3.75, role: 'Cầm tu trên tiên cung', at: [FLOATS[0].x + 11, FLOATS[0].top + 0.2, FLOATS[0].z + 9], yaw: -0.35, reach: 4.4,
    look: 'cam',
    first: ['Đạo hữu lên được tới tận tiên cung này, hẳn gió đã đưa đi rất xa.', 'Ta là Tử Huyền. Ở đây chỉ có mây và tiếng đàn, ai mệt thì ngồi lại nghe một khúc.', 'Đàn cho lòng lặng xuống, lòng lặng thì linh khí tự tìm tới.'],
    again: c => c.realm >= 4 ? ['Đạo hữu vừa tới, dây đàn đã tự rung. Khúc này không phải ta gảy.', 'Thần đã hoá thì nghe đàn hay nghe gió cũng như nhau. Nhưng cứ ngồi lại, ta thích có người nghe.'] : c.realm >= 3 ? ['Đạo hữu tới mà mây không động, gió cũng không hay. Đó là ngự không thật rồi.', 'Nguyên anh mới sinh còn hiếu động, nghe đàn một lúc sẽ yên.'] : c.realm >= 2 ? ['Linh lực của đạo hữu ngân lên cùng một điệu với dây đàn, có nghe thấy không?'] : c.realm >= 1 ? ['Nghe nhịp thở đã khác lần trước. Trúc Cơ rồi, chúc mừng đạo hữu.'] : ['Gió hôm nay đổi hướng, tiếng đàn cũng khác đi một chút.'],
    gift: 'Khúc này là Thanh Tâm. Nghe xong hãy đi tĩnh toạ.', idle: ['Để ta so lại dây đã. Đạo hữu cứ ngồi nghe, không cần vội.', 'Có hôm đàn hạc bay ngang, dừng lại nghe hết một khúc mới đi.', 'Mây dưới kia trông như biển, mà biển lại trông như trời.'],
  },
  // Bốn vị cao nhân, mỗi người chỉ hiện thân khi người chơi tới đúng cảnh giới. Thứ tự trong danh sách này được lưu theo số, thêm người thì viết vào cuối.
  {
    id: 'coco', name: 'Thiên Cơ Lão Nhân', tu: 6.8, role: 'Các chủ Quan Tinh Các', rank: 6, at: [13.2, 42.2, 81.6], yaw: -0.9, reach: 4.4, look: 'coco',
    first: ['Đêm qua bàn cờ của lão tự xoay nửa vòng. Lão biết có người hợp thể thành công, nên xuống đây chờ.', 'Lão là Thiên Cơ, ngồi xem sao đã tám trăm năm. Chuyện trên trời lão biết một ít, chuyện dưới đất thì đạo hữu phải tự tay làm.', 'Tứ Đại Hung Thú bị phong ấn từ thời thượng cổ. Đạo hữu vừa đột phá thì phong ấn thứ nhất cũng nứt. Cùng Kỳ đang nằm ở bờ đông U Minh Cốc.', 'Nó cưỡi gió mà đánh. Khi vòng sáng đuổi theo chân đạo hữu thì đừng đứng lại, chờ nó bổ xuống rồi hãy lướt.'],
    again: c => c.ripe ? ['Sao của đạo hữu đã sáng tới đỉnh. Lên đài đi, nhưng nhớ lời lão: kiếp sau nặng hơn kiếp trước.'] : c.realm >= 9 ? ['Từ ngày đạo hữu chứng đế, bàn cờ của lão không còn quân nào nằm yên. Lão đành cất nó đi rồi.', 'Hỗn Độn ngủ ở mép đông Huyết Ma Uyên. Trước khi có trời đất đã có nó, vậy mà muôn đời vẫn kẹt dưới ngôi đế. Thú mạnh tới đâu cũng không chứng đế được, đó là thiên quy.'] : c.realm >= 8 ? ['Thao Thiết đã tỉnh trên cánh đồng tuyết Huyền Băng. Nó há miệng hút cả trời đất, đứng yên là bị nuốt.', 'Nhưng lúc nó há miệng cũng là lúc nó yếu nhất. Một đòn thật nặng vào đó, nó sẽ sặc.'] : c.realm >= 7 ? ['Phong ấn thứ hai vỡ rồi. Đào Ngột đang cày nát bãi cát phía bắc Cổ Chiến Trường.', 'Con ấy chỉ biết húc tới. Đứng trước vách đá mà đợi, nó sẽ tự đâm đầu vào.'] : ['Cùng Kỳ vẫn ở U Minh Cốc. Lão xem quẻ thấy đạo hữu thắng, nhưng quẻ không nói thắng dễ hay khó.', `${c.title}. Từ đây trở lên, mỗi bước đều là chưa ai đi.`],
    veiled: 'Khí tức giấu kín thế kia, Vân Hạc cũng chẳng nhận ra đâu. Nhưng sao của đạo hữu thì vẫn sáng trên bàn cờ của lão.',
    gift: 'Đưa tay ra. Lão vặn lại vòng thiên cơ cho đạo hữu, trong chốc lát pháp thuật sẽ về tay nhanh hơn.', idle: ['Thiên cơ hé một lần là đủ. Hé nữa thì lão tổn thọ.', 'Lão đang tính nước cờ của một trăm năm sau. Đừng làm lão quên.', 'Trong chùa có trà ngon. Vân Hạc bảo lão muốn ở bao lâu cũng được.'],
  },
  {
    id: 'lacthan', name: 'Lạc Thần', tu: 7.7, role: 'Thần nữ sông Lạc', rank: 7, at: [-303, 2.54, 102], yaw: 0.65, reach: 5.2, look: 'lacthan',
    first: ['Sóng nói với ta rằng có người toả ánh mặt trời đi ngang biển này. Thì ra là đạo hữu.', 'Ta là thần của sông Lạc. Sông đổ về biển, nên biển này ta cũng xem là nhà.', 'Đại Thừa là chở được người khác qua sông. Đạo hữu đã mạnh rồi, giờ hãy học cách không gục trước.', 'Đào Ngột đã phá phong ấn ở Cổ Chiến Trường. Trước khi đi hãy ghé ta, nước sông Lạc che được cho đạo hữu một đoạn đường.'],
    again: c => c.ripe ? ['Mặt nước lặng như gương. Lôi kiếp sắp tới, đạo hữu nên lên đài khi lòng còn yên.'] : c.realm >= 9 ? ['Nay ta phải gọi một tiếng Đế quân. Nhưng ở đây vẫn chỉ có sóng và ta, đạo hữu cứ như cũ mà ngồi.'] : c.realm >= 8 ? ['Lôi vân theo đạo hữu cả ngày lẫn đêm, cá dưới biển đều lặn sâu. Ta không trách đâu.', 'Thao Thiết nuốt cả sông băng. Đừng để nó nuốt luôn đạo hữu.'] : ['Đào Ngột càng bị thương càng điên. Nó dừng thở thì mới là lúc đánh.', 'Mặt trời của đạo hữu soi xuống tới đáy, ta thấy cả những thứ chìm từ nghìn năm trước.'],
    veiled: 'Đạo hữu thu hết khí tức rồi, nhưng nước dưới chân vẫn rẽ ra nhường đường. Biển không nhận lầm người.',
    gift: 'Nhận lấy một giọt Lạc Thủy. Nó sẽ đỡ bớt đòn, và chậm rãi khép vết thương lại.', idle: ['Nước cần thời gian để đầy trở lại. Người cũng vậy.', 'Nghe kìa, thuỷ triều đang đổi hướng.', 'Tảng đá này nhỏ, nhưng nhìn được cả biển.'],
  },
  {
    id: 'loitrach', name: 'Lôi Trạch Chân Quân', tu: 8.7, role: 'Chúa tể Lôi Trạch', rank: 8, at: [-40, 182.6, -178], yaw: 0, reach: 4.6, look: 'loitrach',
    first: ['Hai trăm năm nay ta giữ sấm sét của trời. Đạo hữu lấy đi một nửa trong một đêm, ta phải tới xem mặt.', 'Ta là Lôi Trạch. Kiếp vân tụ trên đỉnh núi này đều do ta dẫn tới. Đừng nhìn ta như thế, đó là việc của ta.', 'Lần tới lên đài, đạo hữu sẽ không gặp sấm nữa mà gặp chính Thiên Đạo. Nó mang hình của một người, và nó không biết mệt.', 'Đi hạ Thao Thiết ở Huyền Băng Hải Vực trước đã. Thắng được cái miệng ấy rồi hãy nói chuyện chứng đế.'],
    again: c => c.ripe ? ['Đủ rồi. Bước lên đài đi, ta sẽ tự tay gọi mây.', 'Nhớ kỹ: Thiên Đạo ra đòn theo nhịp. Đỡ được ba đòn liền thì nó hở.'] : c.realm >= 9 ? ['Đế quân. Từ nay sấm trên núi này đợi lệnh của người.', 'Ta chưa từng nghĩ sẽ có ngày nói câu đó.'] : ['Thao Thiết còn nằm trên cánh đồng tuyết. Tiếng nó nuốt gió, ở đây ta vẫn nghe.', 'Lôi Trì của đạo hữu còn thô lắm. Sét không phải để ném, mà để gọi.'],
    veiled: 'Giấu tu vi à? Người khác thì không thấy, nhưng sấm sét nhận ra đạo hữu từ dưới chân núi.',
    gift: 'Chìa bàn tay ra. Ta đóng cho một đạo lôi ấn, chưởng của đạo hữu tới đâu thì sét theo tới đó.', idle: ['Ấn cần hấp thụ thêm lôi khí. Đợi đi.', 'Trời quang như thế này làm ta khó chịu.', 'Kẻ bị sét đánh trúng mà còn cười, tới giờ ta mới gặp một người.'],
  },
  {
    id: 'nude', name: 'Dao Quang Nữ Đế', tu: 9.98, role: 'Đế quân đời trước', rank: 9, at: [-1898.1, 930.2, -649.35], yaw: 1.2412, reach: 5, look: 'nude',
    first: ['Cửa cung này đóng ba vạn năm. Hôm nay nó tự mở, trẫm liền biết người kế vị đã tới.', 'Trẫm là Dao Quang, đế quân đời trước. Vạn cổ trường hà đã cuốn trẫm đi, chỉ để lại một luồng thần niệm giữ cung.', 'Chứng đế không phải là hết đường. Hết đường là khi không còn ai để che chở nữa.', 'Còn một việc trẫm chưa làm xong. Hỗn Độn đang ngủ ở mép đông Huyết Ma Uyên. Trời không cho thú chứng đế, nên nó hận mọi đế quân. Ngày trước trẫm chỉ kịp lấy đế ấn giữ nó lại, người mới chứng đế thì ấn ấy vỡ. Đế quân hãy làm tốt hơn trẫm.'],
    again: c => c.full ? ['Chí Tôn rồi. Trẫm không còn gì để dạy, chỉ còn cung điện này để tặng.', 'Đứng đây nhìn xuống, chùa cũ của Đế quân chỉ bằng hạt cát. Vậy mà người vẫn hay về đó. Tốt lắm.'] : ['Hỗn Độn tan vào sương rồi hiện ra sau lưng. Đừng tin mắt, hãy nghe tiếng gió đổi chiều.', 'Khi nó thu cả trời đất về một điểm, hãy chạy. Đến trẫm ngày ấy cũng phải chạy.'],
    veiled: 'Đế quân thu liễm khí tức mà vẫn bước qua được cửa cung này, trẫm liền biết là ai.',
    gift: 'Trẫm cho Đế quân mượn uy thế ngày trước. Dùng cho đáng.', idle: ['Thần niệm mỏng lắm rồi, để trẫm nghỉ một lát.', 'Ba vạn năm, hoa trong cung vẫn nở đúng mùa.', 'Đừng quỳ. Ở đây chỉ có hai đế quân nói chuyện với nhau.'],
  },
  // Tám vị tiên tử tới sau, mỗi người một chốn. Cũng chưa ai tới Hóa Thần.
  {
    id: 'diep', name: 'Mộng Điệp', tu: 1.7, role: 'Điệp tiên trên đảo hoa', at: [177.8, 246.33, -507.4], yaw: 0.5, reach: 4.4, look: 'diep',
    first: ['Suỵt… Có con bướm vừa đậu trên vai đạo hữu. Đừng cử động, để nó nghỉ một chút.', 'Ta là Mộng Điệp. Ngày trước ta nằm mơ thấy mình là bướm, tỉnh dậy thì đã có đôi cánh lụa này.', 'Đảo này hoa nở quanh năm. Đạo hữu bay mệt thì cứ ghé, ở đây chẳng có ai giục ai cả.'],
    again: c => c.ripe ? ['Bướm hôm nay bay thành vòng quanh đạo hữu. Chúng nó biết sắp có sấm đấy, lên đài đi.'] : c.realm >= 4 ? ['Đạo hữu hạ xuống mà cánh hoa không rụng một cánh nào. Ta phải học mãi mới làm được như thế.', 'Trong mơ ta thấy đạo hữu cao như ngọn núi. Tỉnh ra thấy cũng không sai lắm.'] : c.realm >= 2 ? [`${c.title} rồi cơ à? Lần trước đạo hữu đáp xuống còn làm bướm của ta bay toán loạn.`, `Con bướm xanh kia vừa từ ${c.vein} về, cánh nó còn dính linh khí.`] : ['Đạo hữu tới đúng lúc hoa đỏ vừa nở. Ngồi xuống đây, đừng giẫm lên chúng nhé.', `Linh khí ở ${c.vein} thơm lắm, bướm của ta hay sang đó chơi.`],
    gift: 'Xoè tay ra nào. Ta gửi cho một giấc mộng, mơ thấy gì thì được nấy.', idle: ['Giấc mộng mới còn chưa dệt xong. Lát nữa quay lại nhé.', 'Ban đêm mà nhìn thấy đốm sáng bay qua cửa sổ, ấy là ta đi dạo đấy.', 'Có lúc ta cũng không chắc, mình đang tỉnh hay con bướm kia đang mơ.'],
  },
  {
    id: 'hoa', name: 'Mẫu Uyển', tu: 2.4, role: 'Hoa tiên vườn đào', at: [-84.4, 35.1, 142], yaw: 0.7, reach: 4.4, look: 'hoa',
    first: ['Khách quý tới mà vườn còn chưa quét. Thôi, cánh hoa rụng để vậy cũng đẹp, mời đạo hữu vào.', 'Ta là Mẫu Uyển, coi sóc vườn hoa dưới chân bảo tháp này. Người ta gọi mẫu đơn là hoa của phú quý, còn ta thì chỉ thấy nó chịu nắng giỏi.', 'Hoa nở có lúc, người tu cũng vậy. Đừng nôn nóng, cứ tưới đều tay là được.'],
    again: c => c.ripe ? ['Nụ căng lắm rồi, chỉ chờ một trận mưa. Trận mưa của đạo hữu thì có cả sấm, nhớ cẩn thận.'] : c.herbs > 0 ? ['Nghe Thanh Nhược khen luống thuốc của đạo hữu lên tốt. Người biết trồng cây thì lòng dạ không xấu được.', 'Ta có để dành ít hạt giống tốt, lát nữa đạo hữu cầm về.'] : c.realm >= 3 ? ['Đạo hữu vừa bước vào, mẫu đơn trong vườn đều quay về một phía. Chúng nó chưa từng làm thế với ta.'] : ['Đạo hữu ngắm xem bông nào đẹp nhất? Đừng nói là ta nhé, câu ấy nghe nhiều rồi.', `Gió từ ${c.vein} thổi sang, hôm nay hoa thơm hơn hẳn.`],
    gift: 'Hạt giống này ta chọn từng hạt một. Cầm về gieo, đừng bỏ quên.', idle: ['Hạt giống cần phơi đủ nắng mới gieo được. Đạo hữu chờ ta ít lâu.', 'Bộ xiêm y này thêu mất ba mùa hoa. Đạo hữu thấy có đáng không?', 'Chiều xuống nhìn từ vườn này, bảo tháp đẹp nhất đảo.'],
  },
  {
    id: 'lien', name: 'Liên Tâm', tu: 2.85, role: 'Liên hoa tiên tử', at: [-635.1, 32.78, 513.6], yaw: 2.9, reach: 4.4, look: 'lien',
    first: ['Nước hồ vừa lặng. Đạo hữu đi nhẹ thật, sen không hề động.', 'Ta là Liên Tâm, sinh ra từ một đoá sen trong hồ này. Thanh Nhược tưới nước cho ta suốt ba trăm năm mà không biết.', 'Sen mọc từ bùn mà không dính bùn. Đạo hữu đánh nhau với yêu ma nhiều, cũng nhớ giữ lòng mình cho sạch.'],
    again: c => c.ripe ? ['Linh khí trong người đạo hữu đã đầy như hồ sau mưa. Để nó tràn ra đi.'] : c.slain ? ['Trên tay áo đạo hữu có vết máu yêu thú. Ngồi xuống đây, rửa tay rồi hãy nói chuyện.', 'Hạ yêu thú là để che chở cho người, đừng để tới lúc quên mất vì sao mình đánh.'] : c.realm >= 3 ? ['Nguyên anh của đạo hữu ngồi trong đài sen, phải không? Ta nhìn thấy nó cười với ta.'] : ['Ngắm mặt hồ một lúc đi. Cái gì nên lắng thì sẽ lắng.', `Ở ${c.vein} có mạch nước ngầm chảy về hồ này, linh khí rất trong.`],
    gift: 'Uống giọt sương trên lá sen này. Nó sẽ hộ thân cho đạo hữu một đoạn đường.', idle: ['Sương trên lá tan rồi, phải đợi thêm.', 'Hoa sen khép lại vào buổi chiều. Ta cũng hơi buồn ngủ.', 'Trong hồ có một con cá chép già lắm rồi, nó cũng đang tu.'],
  },
  {
    id: 'phi', name: 'Phi Yên', tu: 3.15, role: 'Vũ tiên bên thuỷ đình', at: [-326.8, 65.01, 100.3], yaw: -1.1, reach: 4.4, look: 'phi',
    first: ['Đạo hữu xem hết điệu múa rồi mới lên tiếng, thật là người biết lễ.', 'Ta là Phi Yên. Trên vách đá ở miền tây có vẽ những người bay giữa trời, ta học múa từ họ.', 'Bay và múa vốn là một. Đừng chống lại gió, hãy để gió đưa tay mình đi.'],
    again: c => c.ripe ? ['Bước chân đạo hữu hôm nay có nhịp trống. Trống trận của trời đấy, sắp độ kiếp rồi.'] : c.realm >= 5 ? ['Đạo hữu lướt qua mặt biển, ta đứng đây nhìn mà quên cả điệu. Cho ta mượn dáng ấy đưa vào bài múa nhé?'] : c.realm >= 2 ? ['Người đạo hữu nhẹ đi nhiều. Lụa của ta bay theo đạo hữu chứ không theo gió nữa.', 'Lúc rẽ gấp thì thả lỏng vai. Ta nhìn từ đây thấy vai đạo hữu còn cứng lắm.'] : ['Đạo hữu bay còn nặng chân. Không sao, ta tập mười năm mới nhấc được gót.', `Bay sang ${c.vein} rồi bay về đây, ta xem dáng cho.`],
    gift: 'Đưa tay cho ta. Xoay một vòng thôi, người sẽ nhẹ đi, pháp thuật cũng trôi chảy hơn.', idle: ['Để ta thở một chút, điệu vừa rồi dài quá.', 'Tử Huyền trên tiên cung hứa gảy đàn cho ta múa. Hẹn từ mùa thu năm ngoái rồi.', 'Lá phong rơi đúng nhịp ba. Đạo hữu có nghe ra không?'],
  },
  {
    id: 'tinh', name: 'Tinh Lan', tu: 3.45, role: 'Tinh nữ gác đảo mây', at: [392, 226, -556], yaw: 0.5, reach: 4.4, look: 'tinh',
    first: ['Ban ngày sao vẫn ở trên kia, chỉ là người ta không nhìn thấy. Ta là Tinh Lan, ta nhìn thấy.', 'Mỗi người tu hành đều có một vì sao. Sao của đạo hữu mới mọc, ở phía đông, sáng hơi chói.', 'Đi lạc thì ngẩng đầu lên. Sao không bao giờ chỉ sai đường.'],
    again: c => c.ripe ? ['Sao của đạo hữu chạm tới thiên đỉnh rồi. Đêm nay, hoặc ngay lúc này, lên đài đi.'] : c.realm >= 6 ? ['Thiên Cơ tiền bối xuống núi chờ đạo hữu đúng không? Ta tính trước ngài ấy một canh giờ đấy.', 'Sao của đạo hữu bây giờ kéo theo cả một chòm. Ta phải vẽ lại bản đồ trời.'] : c.realm >= 3 ? ['Hôm đạo hữu kết anh, có một vì sao đổi màu. Ta ghi lại rồi, ngày giờ đầy đủ.'] : [`Quẻ đêm qua nói đạo hữu nên tới ${c.vein}. Ta chỉ đọc lại thôi, không phải ta bịa.`, `${c.title}. Sao của đạo hữu nhích lên một khoảng bằng ngón tay.`],
    gift: 'Ta hái cho một mảnh ánh sao. Có nó soi đường, pháp thuật sẽ hồi lại nhanh hơn.', idle: ['Ánh sao phải chờ trời tối mới đầy. Đạo hữu cũng nghỉ một chút đi.', 'Hôm nay ta đếm được chín nghìn không trăm mười hai vì sao. Thiếu một vì, đang tìm.', 'Đừng chạm vào cây trâm của ta, nó vẫn còn nóng.'],
  },
  {
    id: 'long', name: 'Ngao Lam', tu: 3.6, role: 'Công chúa Long cung', at: [-315, 2.31, 357.5], yaw: 1.3, reach: 5.2, look: 'long',
    first: ['Người trên bờ! Khoan đã, đừng đi. Ta ngoi lên đây cả buổi sáng mà chưa gặp ai nói chuyện được.', 'Ta là Ngao Lam, con gái út của Long Vương. Phụ vương bảo trên bờ nguy hiểm lắm. Ta thấy cũng thường thôi.', 'Nếu có ai hỏi thì đạo hữu cứ nói là chưa từng gặp ta nhé. Nhất là mấy vị tướng cua.'],
    again: c => c.ripe ? ['Sấm đang gom lại trên đầu đạo hữu. Ở nhà ta, rồng con tới lúc hoá rồng cũng y như thế.'] : c.realm >= 7 ? ['Lạc Thần nương nương cũng lên đây rồi à? Chết thật, người ấy quen phụ vương ta.', 'Đạo hữu mạnh ngang phụ vương rồi đấy. Nhưng đừng nói với người là ta bảo thế.'] : c.slain ? ['Con giao long kia à? Nó chẳng có họ hàng gì với ta đâu, đạo hữu cứ đánh.', 'Ta thấy đạo hữu đánh yêu thú rồi. Giỏi hơn mấy vị tướng tôm nhà ta nhiều.'] : ['Trên bờ có gì ngon? Ta nghe nói có bánh hoa quế ở chùa.', `Sóng kể là đạo hữu hay ngồi ở ${c.vein}. Sóng kể nhiều chuyện lắm.`],
    gift: 'Cho đạo hữu mượn hơi của long châu. Đánh tới đâu sấm theo tới đó, oai lắm.', idle: ['Long châu mượn nhiều là phụ vương biết. Để lát nữa.', 'Cái sừng này không tháo ra được, đạo hữu đừng nhìn mãi thế.', 'Có con cá voi bơi ngang, ta phải nấp một chút.'],
  },
  {
    id: 'phuong', name: 'Phượng Minh', tu: 3.75, role: 'Hoàng nữ tộc Phượng', at: [167.4, 38.1, 32.3], yaw: 2.4, reach: 4.4, look: 'phuong',
    first: ['Đứng đó được rồi. Ngươi là người đầu tiên bước vào rừng phong này mà không bị lửa của ta đẩy ra.', 'Bản cung là Phượng Minh, hoàng nữ tộc Phượng. Rừng này lá đỏ quanh năm là vì ta ở đây.', 'Phượng hoàng chết rồi sống lại từ tro. Người tu hành ngã thì đứng dậy, cũng cùng một lẽ.'],
    again: c => c.ripe ? ['Lửa trong người ngươi đã cháy tới đỉnh. Đi độ kiếp đi, bản cung đứng đây xem.'] : c.realm >= 5 ? ['Bản cung từng nghĩ người phàm không đi được tới bước này. Xem ra phải xin lỗi ngươi một câu. Chỉ một câu thôi.', 'Ngồi xuống đi. Cho phép ngươi ngồi cạnh bản cung.'] : c.slain ? ['Trên người ngươi có sát khí của yêu thú. Không tệ, ra dáng rồi đấy.', 'Lúc yêu thú ửng đỏ là nó sắp ra đòn. Màu đỏ ấy so với lửa của ta còn kém xa.'] : ['Ngươi bay như chim non mới rời tổ. Vỗ cánh mạnh lên.', `${c.title} mà dám nhìn thẳng vào bản cung. Gan cũng lớn.`],
    gift: 'Bản cung ban cho ngươi một sợi phượng hoả. Chưởng và pháp thuật đều sẽ nóng hơn.', idle: ['Phượng hoả không phải thứ xin lúc nào cũng có.', 'Thanh Loan trên đảo mây là em họ xa của bản cung. Nó nhút nhát lắm, đừng doạ nó.', 'Lá rơi lên áo rồi kìa. Không, áo của ngươi cơ.'],
  },
  {
    id: 'nguyet', name: 'Nguyệt Ly', tu: 3.85, role: 'Nguyệt tiên Đình đón gió', at: [-68.4, 299.14, -711.2], yaw: 0.2, reach: 4.4, look: 'nguyet',
    first: ['Lâu lắm rồi mới có người bay lên tới tận đây. Gió trên này lạnh, đạo hữu có quen không?', 'Ta là Nguyệt Ly. Trăng soi xuống trần gian nghìn năm, ta cũng nhìn theo nghìn năm.', 'Trăng có lúc tròn lúc khuyết mà chưa bao giờ mất đi. Tu vi cũng thế, hôm nay vơi thì mai lại đầy.'],
    again: c => c.ripe ? ['Trăng tròn rồi. Đạo hữu cũng tròn rồi. Đi đi, ta sẽ giữ cho trời quang.'] : c.realm >= 4 ? ['Hôm con mắt trên trời mở ra, ta đưa tay che trăng lại, sợ nó nhìn thấy đạo hữu.', 'Đứng cạnh đạo hữu, ánh trăng của ta cũng ấm hơn một chút.'] : c.realm >= 2 ? [`${c.title}. Ta đã thấy đạo hữu từ hôm còn tập bay quanh sân chùa.`, `Đêm qua trăng soi vào ${c.vein}, linh khí ở đó đang đầy.`] : ['Đạo hữu lên tới đây bằng chừng ấy tu vi, hẳn là mệt lắm. Ngồi xuống nghỉ đi.', 'Trên này nhìn xuống, mỗi ngọn đèn là một người đang thức. Ta hay đếm chúng.'],
    gift: 'Nhắm mắt lại. Ta rót cho đạo hữu một chén nguyệt hoa.', idle: ['Chén nguyệt hoa phải hứng cả đêm mới đầy. Đạo hữu chờ trăng lên nhé.', 'Thỏ ngọc đi đâu mất rồi. Đạo hữu có thấy nó không?', 'Có những đêm không ai ngẩng đầu lên cả. Những đêm ấy hơi dài.'],
  },
];
