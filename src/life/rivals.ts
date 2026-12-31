import type { Hue } from '../core/burst';
import type { MoveName } from '../ma/moves';
import type { Wit } from '../ma/roster';

/** Chỉ dùng khi ngang cảnh giới với người chơi, để trận ngang sức ai cũng có thể thua: khí huyết và sức một nhát gấp mấy lúc thường, và tài đọc đòn lúc dốc sức. Kém hay hơn một cảnh giới trở lên thì chênh lệch tu vi đã quyết định, không tính phần này. */
export interface Even { hp: number; bite: number; wit: Wit }

/** Người nhận lời tỉ thí với người chơi. `hp`: khí huyết gốc, nhân với độ mạnh của cảnh giới; `bite`: một nhát lấy mấy phần khí huyết người chơi; `reach`: thích đứng cách mấy mét; `wit`: tài đọc đòn như của phe ác; `rage`: chiêu để dành tới lúc còn nửa khí huyết.
 *  Lời nói: `ask` rủ đấu ở cuối chuyện, `yes` lúc người chơi nhận lời, `no` lúc từ chối, `open` xướng tên kiếm pháp, `half` lúc bắt đầu đánh thật, `lost` khi người chơi thắng, `won` khi người chơi thua, `quit` khi người chơi bỏ đi giữa chừng; `over` vào trận mà mình cao cảnh giới hơn, `under` khi kém người chơi từ hai cảnh giới, `burst` khi người chơi đang giấu tu vi bỗng bộc phát. */
export interface Rival { style: string; hue: Hue; wit: Wit; hp: number; bite: number; reach: number; speed: number; moves: MoveName[]; rage: MoveName[]; even?: Even; ask: string[]; yes: string; no: string; open: string; half: string; lost: string[][]; won: string[][]; quit: string; over: string; under: string; burst: string }

export const RIVALS: Record<string, Rival> = {
  hac: {
    style: 'Hạc Vũ kiếm', hue: [0.55, 1.05, 1.55], wit: { react: 0.27, guard: 0.32, dodge: 0.36, counter: 0.28, sharp: 0.6 }, hp: 680, bite: 0.056, reach: 3.5, speed: 16, moves: ['chem', 'chemlien', 'dam', 'xoay', 'nhaychem'], rage: ['chemba', 'thapkiem'],
    even: { hp: 1.5, bite: 2, wit: { react: 0.22, guard: 0.38, dodge: 0.40, counter: 0.45, sharp: 0.8 } },
    ask: ['Sân đang vắng, đạo hữu thử vài chiêu với ta không?', 'Quét sân mãi cũng mỏi tay. Đạo hữu bồi ta một trận cho giãn gân cốt nhé?', 'Để ta xem chưởng pháp của đạo hữu tiến tới đâu rồi.'],
    yes: 'Vậy mời đạo hữu. Điểm tới là dừng thôi nhé.', no: '', open: 'Hạc Vũ kiếm, xin đạo hữu chỉ giáo.', half: 'Khá lắm! Vậy ta không nương tay nữa đâu.',
    lost: [['Ta thua rồi. Chưởng của đạo hữu ra sau mà lại tới trước, lạ thật đấy.', 'Lần sau ta sẽ để ý khoảng hở bên vai trái.'], ['Lại thua nữa. Chắc ta phải bớt quét sân, tập kiếm nhiều lên.'], ['Đạo hữu nương tay cho ta đúng không? Ta thấy cả đấy.']],
    won: [['Dừng ở đây thôi. Đạo hữu có đau không?', 'Thấy lưỡi kiếm loé sáng thì lướt sang bên, đừng lùi thẳng.'], ['Suýt nữa thì ta trúng chưởng rồi. Đạo hữu nghỉ một lát đi, ta rót trà.']], quit: 'Đạo hữu bận thì để hôm khác, ta vẫn ở đây.',
    over: 'Tu vi ta cao hơn, thấy không đỡ nổi thì đạo hữu cứ lùi, đừng cố.', under: 'Khí tức của đạo hữu sâu quá. Ta chỉ mong đỡ được một chưởng.', burst: 'Khí tức này… Nãy giờ đạo hữu giấu ta kỹ thật!',
  },
  chu: {
    style: 'Thủ Sơn kiếm', hue: [0.62, 1.15, 0.95], wit: { react: 0.24, guard: 0.50, dodge: 0.16, counter: 0.45, sharp: 0.7 }, hp: 760, bite: 0.062, reach: 3.6, speed: 15, moves: ['chem', 'chemba', 'dam', 'xoay', 'daokhi'], rage: ['lao', 'thapkiem'],
    ask: ['Trông cổng mãi cũng ngứa tay. Sư đệ bồi ta vài chiêu nhé?', 'Dạo này không ai chịu đấu với ta, bảo ta đỡ dai quá. Sư đệ thử không?'],
    yes: 'Tốt! Thua thì đừng mách sư phụ đấy.', no: 'Ừ, lúc nào rảnh thì ghé. Cổng này ngày nào ta chẳng trông.', open: 'Thủ Sơn kiếm, một bước không lùi!', half: 'Ối chà, đau đấy! Để ta nghiêm túc một chút.',
    lost: [['Thua rồi, thua rồi! Từ nay cái cổng này để đệ trông nhé? …Đùa thôi.'], ['Đánh hay lắm. Có điều đừng kể với sư tỷ là ta thua nhanh thế.'], ['Ta đỡ được mười chiêu, đệ lại đánh ra mười một. Thế thì ta chịu.']],
    won: [['Ha ha, sư huynh thì vẫn là sư huynh.', 'Kiếm ta giơ lên cao là sắp bổ mạnh đấy. Thấy thế thì lướt ngang, nhớ chưa?'], ['Đệ đánh dồn quá. Đợi ta chém xong hẵng vào, lúc ấy ta hở cả sườn ra.']], quit: 'Ơ, đi đâu thế? Còn chưa phân thắng bại mà!',
    over: 'Sư huynh tu trước đệ lâu rồi, đừng trách ta bắt nạt nhé!', under: 'Khoan, tu vi đệ cao thế này thì ai trông cổng cho ai đây?', burst: 'Ối trời! Đệ giấu nghề từ bao giờ thế?',
  },
  lang: {
    style: 'Vạn Kiếm Phong', hue: [1.75, 0.55, 0.36], wit: { react: 0.21, guard: 0.36, dodge: 0.40, counter: 0.55, sharp: 0.9 }, hp: 860, bite: 0.070, reach: 3.7, speed: 19, moves: ['chemlien', 'chemba', 'dam', 'damlien', 'lao', 'nhaychem'], rage: ['lienhoan', 'thapkiem'],
    ask: ['Đã lên tới đây thì ra chiêu đi. Đấu không?', 'Kiếm của ta ngân từ sáng. Nó muốn gặp đạo hữu đấy.', 'Nói nhiều làm gì, thử vài chiêu là biết ngay.'],
    yes: 'Được. Đừng nương tay, ta ghét nhất chuyện ấy.', no: '', open: 'Nhìn cho kỹ mũi kiếm của ta.', half: 'Đánh được đấy. Giờ mới là kiếm thật.',
    lost: [['…Ta thua. Thua tâm phục khẩu phục.', 'Đừng có cười. Lần sau ta đòi lại cả vốn lẫn lời.'], ['Lại kém nửa chiêu. Nửa chiêu ấy ta nghĩ cả đêm rồi cũng ra thôi.'], ['Thanh cự kiếm sau lưng ta vừa rung lên. Nó phục đạo hữu, không phục ta.']],
    won: [['Mũi kiếm này đi thêm một tấc là đạo hữu hết kể chuyện.', 'Thở đã, rồi quay lại. Ta vẫn ở đây.'], ['Chưởng nặng, nhưng chậm. Đợi ta vung xong hẵng đánh, đừng tranh.']], quit: 'Bỏ chạy à? Kiếm đài này nhớ mặt đấy.',
    over: 'Kém cảnh giới mà vẫn dám nhận lời. Được, ta không nương tay.', under: 'Biết là thua. Nhưng kiếm đã rút ra thì không cất lại.', burst: 'Thì ra từ nãy tới giờ đạo hữu chỉ đùa với ta.',
  },
};
