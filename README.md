# Đạp Vân

Game khinh công 3D chạy trên trình duyệt (Three.js + TypeScript). Âm thanh, chuyển động, váy và tóc bay được sinh bằng code; thân nhân vật là khối 3D dựng từ bản vẽ mẫu trong `tripo-ref/`; tượng tiên ông cũng là khối 3D dựng từ bản vẽ; lá, hoa, đất đá, ngói gỗ của cảnh lấy từ ảnh trong `public/world/`.

    npm install
    npm run dev      # http://localhost:5188
    npm run build    # xuất bản tĩnh ra dist/

## Điều khiển

| Phím | Tác dụng |
| --- | --- |
| W A S D + chuột | di chuyển, xoay camera (cuộn chuột để kéo gần, xa) |
| Space | nhảy; trên không nhảy thêm 3 đoạn; gần ngọn cây thì đạp lá bật tiếp |
| Giữ Space | lượn: nhìn xuống để tăng tốc, ngửa lên để đổi tốc độ lấy độ cao; vòng trái phải bằng chuột hoặc A, D |
| Giữ Space, từ Nguyên Anh | ngự không: thả ra vẫn lơ lửng, W A S D bay mọi hướng theo mắt nhìn, Space lên, C hạ xuống đất, Shift vọt đi rồi giữ để bay nhanh, X buông người lao xuống |
| Shift | dưới đất chạy nhanh, trên không lướt |
| F / chuột phải | đại khinh công |
| C | lao xuống |
| Z | đổi giữa chạy và đi bộ thong thả |
| Chuột trái / J | liên hoàn ba chưởng: Thôi Vân, Phất Liễu, Song Hạc (dùng được khi lượn, khi đang nhảy) |
| Q | Hồi Phong Chưởng: xoay người, khí quét quanh |
| E | Phá Vân Chưởng: tụ khí rồi đẩy một chưởng lớn bay xa |
| 1 · 2 · 3 · 4 · 5 · 6 | pháp thuật, mỗi cảnh giới mở thêm một: Vạn Kiếm Quyết, Cửu Thiên Lôi Quyết, Kình Thiên Chưởng, Thần Long Hàng Thế, Pháp Tướng Thiên Địa, Hư Không Thôn Thiên |
| X | từ Trúc Cơ: gọi Pháp Tướng Hộ Trận ra đánh cùng 14 đến 26 giây tuỳ cảnh giới |
| 7 · 8 · 9 | bí thuật: Băng Phách Liên Hoa (từ đầu) · Hoả Phượng Liệu Nguyên (Kim Đan) · Thất Tinh Trụy (Nguyên Anh) |
| 0 · - · = · ~ | bí thuật cấp cao: Phiên Thiên Ấn (Hợp Thể) · Đại Nhật Lăng Thiên (Đại Thừa) · Vạn Kiếp Lôi Trì (Độ Kiếp) · Vạn Cổ Trường Hà (Đại Đế) |
| V | khoá mắt vào yêu thú, ma đầu, bấm lần nữa để bỏ |
| Chạy vào vách | chạy tường; gặp mái hiên thì tự lộn lên nóc |
| T | bảng chỉnh cảm giác bay (nhớ cho lần sau) |
| B | ngự kiếm: gọi phi kiếm, bay theo hướng nhìn; Shift bay nhanh, Space lên, C xuống (sát đất thì đáp), B lần nữa để thu kiếm |
| G | cạnh đạo hữu, môn sinh thì trò chuyện (1 đến 3 để trả lời); cạnh tiên thảo thì hái, ở luống đất thì gieo hoặc thu hoạch; chỗ khác thì tĩnh toạ (đi, nhảy hay ra chưởng thì đứng dậy) |
| 1 đến 5 | chọn hạt giống khi đứng ở luống trống |
| L | từ Nguyên Anh: giấu tu vi (chọn mức bằng phím số), nhấn lần nữa thì bộc phát về tu vi thật |
| Tab | bản đồ lớn: 1 đến 8 hoặc bấm vào tên để chọn miền muốn tới (chọn lại thì tắt dấu đỏ), Q đổi giữa bốn bể và quần đảo |
| R / H / M / Esc | về chùa / ẩn bảng phím / tắt tiếng / tạm dừng |

Tay cầm: kết nối (dây hoặc Bluetooth) rồi nhấn một nút bất kỳ. Chữ hướng dẫn tự đổi theo thứ đang cầm và theo loại tay cầm.

| Xbox | PlayStation | Tác dụng |
| --- | --- | --- |
| Cần trái | Cần trái | đẩy nhẹ thì đi bộ, đẩy hết thì chạy; vòng trái phải khi lượn |
| Cần phải | Cần phải | nhìn quanh (độ nhạy: `Độ nhạy cần` trong bảng T) |
| A | ✕ | nhảy; giữ thì lượn như Space |
| LT | L2 | giữ để lượn, ngón cái rảnh để xoay camera |
| RT | R2 | chạy nhanh, trên không lướt |
| RB | R1 | đại khinh công |
| LB | L1 | lao xuống |
| X | □ | liên hoàn ba chưởng |
| B · Y | ○ · △ | Hồi Phong Chưởng · Phá Vân Chưởng |
| ↑ · ← · → | ↑ · ← · → | ba pháp thuật đầu, giữ thêm LT (L2) là ba phép sau; ở luống trống thì ← → đổi hạt giống |
| ↓ | ↓ | tĩnh toạ |
| LT + ↓ | L2 + ↓ | gọi Pháp Tướng Hộ Trận |
| LT + nhấn cần trái · cần phải · View | L2 + L3 · R3 · Create | Băng Phách Liên Hoa · Hoả Phượng Liệu Nguyên · Thất Tinh Trụy |
| Nhấn cần trái · cần phải | L3 · R3 | ngự kiếm (A lên, LB xuống, RT nhanh) · khoá yêu thú |
| LT + Menu | L2 + Options | giấu tu vi, bộc phát |
| View · Menu | Create · Options | bản đồ lớn, trong đó ← → đổi miền muốn tới, X để về chùa (ở màn tập: bỏ qua) · tạm dừng |

## Chơi

- Bay tự do khắp quần đảo. Mười ba linh mạch (vòng trận và cột sáng vàng) nằm rải rác, thêm sáu linh nhãn ánh tím đặc hơn mà từ Trúc Cơ mới hút nổi; vào vòng, đứng yên, nhấn G để tĩnh toạ hút linh khí. Linh mạch cạn thì khoảng 7 phút sau đầy lại, kể cả lúc tắt game.
- Quanh quần đảo cũ có bốn vùng: rừng cũ Vạn Thú Lâm (sáu trảng: giao già ở trảng chính, điêu lớn ở năm trảng quanh), Linh Dược Cốc (linh điền, dược lư, hồ sen), Vạn Kiếm Phong (rừng trụ đá, kiếm đài) và Phù Không Tiên Đảo (chín đảo treo, tiên cung, cầu treo, thác đổ xuống biển).
- Vạn Thú Lâm nới rộng ở phía đông bắc, nối với rừng cũ: bảy khu quanh Vạn Thú Hồ là Linh Thú Nguyên, Cổ Mộc Lâm, Trúc Hải, Linh Hồ Cốc, Xích Diệp Lĩnh, Khiếu Nguyệt Lĩnh và Hắc Thuỷ Trạch, khu nào cũng có yêu thú riêng, trừ Linh Thú Nguyên. Xen giữa là tám đàn linh thú lành (Linh Lộc, Tiểu Linh Hồ, Kim Mao Viên, Tiểu Linh Quy, Thanh Ngưu): gặm cỏ, uống nước, nô đùa, xồng xộc tới gần thì cả đàn chạy. Đi nhẹ tới cạnh rồi nhấn G để vuốt ve, được hồi chút khí huyết và chân khí.
- Ngoài biển có 157 đảo lẻ, mười chín kiểu, mỗi kiểu một địa hình, một thảm cây cỏ, một loài thú hợp cảnh và một chỗ đáng ghé. Chỗ ấy có đạo vận (ánh vàng): chạm vào thì ngộ thêm tu vi, mỗi đảo một lần.
- Thế giới rộng mười sáu cây số mỗi chiều và khép vòng: bay mãi một hướng thì về lại chỗ cũ, không có rìa. Trần bay hơn hai nghìn mét. Ngoài khơi rải rác đảo núi, rừng cột đá, đảo treo, và tám miền lớn:
  - Huyết Ma Uyên (đông nam): dung nham, huyết điện của Huyết Ma Giáo
  - U Minh Cốc (tây nam): khe núi mù sương, mộ địa, minh toạ của Quỷ Mẫu
  - Huyền Băng Hải Vực (bắc): núi tuyết, băng tinh, hồ băng
  - Cổ Chiến Trường (đông): sa mạc cắm đầy cổ kiếm khổng lồ, hài cốt cự thú
  - Cửu Thiên Thiên Cung (tây, trên tầng mây gần nghìn mét): cung điện và đảo treo, không có kẻ địch
  - Dao Trì Tiên Cảnh (nam): nghìn ao ngọc xếp bậc dưới chân núi đá vôi, thác, vườn bàn đào, hươu nai; không có kẻ địch
  - Kiến Mộc Thần Vực (đông bắc): cây thần cao hơn năm trăm mét, đi được trên cành, có đình giữa tán lá; rừng rêu, nấm thần. Hợp Nguyên Anh tới Luyện Hư
  - Hải Nhãn Long Cung (tây bắc): biển thủng một lỗ tròn rộng bốn trăm mét, nước bốn bề đổ xuống; dưới đáy là cung rồng, san hô, tàu đắm, cá và sứa bơi giữa không trung. Hợp Hợp Thể tới Độ Kiếp
  - Ba miền sau có kỳ trân: Bàn Đào, Kiến Mộc linh quả, Long Châu. Chạm vào thì hồi đầy khí huyết và thêm tu vi, nửa giờ tới bốn mươi phút sau có lại
  - Mỗi miền có linh mạch thiên cấp rất đặc, từ Nguyên Anh mới hút nổi
- Phe ác đóng ở bốn miền dưới đất, ở Kiến Mộc Thần Vực, Hải Nhãn Long Cung và ở một số đảo lẻ. Quân thường: Huyết Ma đệ tử, U Minh quỷ tốt, Huyền Băng thi binh, Cổ chiến hồn; tên to hơn là đầu lĩnh, mạnh và cho nhiều tu vi hơn. Bốn trùm: Huyết Ma Lão Tổ, Cửu U Quỷ Mẫu, Huyền Băng Ma Tôn, Cổ Ma Tướng; còn nửa máu thì nổi giận, gọi thêm quân và ra chiêu mới. Trùm sống lại sau 15 phút. Từ Trúc Cơ, thỉnh thoảng Huyết Ma Giáo kéo tới tập kích quần đảo; từ Kim Đan có thể gặp Tà Kiếm Khách, sát thủ đi một mình.
- Vòng đỏ trên đất, vệt đỏ trên không là chỗ đòn sắp đánh xuống: ra khỏi đó, hoặc lướt đúng lúc để đòn xuyên qua. Trúng đủ nặng thì ma đầu choáng.
- Ngự kiếm dùng được ngay từ đầu. Luyện Khí thì tốn khí, Trúc Cơ bay rất lâu, Kim Đan không còn hao khí và nhanh hơn. Lên cảnh giới thì phi kiếm cũng đổi: Thanh Phong Kiếm, Bích Hạc Kiếm, Kim Long Kiếm, Tử Tiêu Thần Kiếm, Thái Hư Thần Kiếm, Hư Không Toái Tinh Kiếm; từ Trúc Cơ có thêm kiếm hộ vệ bay theo, tới Hóa Thần thì kết thành kiếm luân sau lưng.
- Năm loài tiên thảo mọc dại ở các vùng. Hái một khóm được hai hạt giống, đem gieo ở 24 luống trong Linh Dược Cốc; cây lớn theo giờ thật (3 đến 20 phút), kể cả lúc tắt game. Thu hoạch được 3 đến 14 tu vi, đầy khí và có hạt gieo tiếp. Khóm dại mọc lại sau 15 phút.
- Mỗi đối thủ có cảnh giới riêng, không lớn lên theo bạn; đang đánh thì mức chênh hiện ở thanh khí huyết. Hơn một cảnh giới thì đánh nhanh gấp mấy, hơn ba trở lên thì một chưởng thường là hạ quân thường, đòn của chúng tan trên hộ thể cương khí và chúng không dám tự lao vào. Kém một cảnh giới thì khó nhưng vẫn vượt cấp được, tu vi nhận gấp rưỡi.
- Nhìn thấu tu vi: ai có tu vi không cao hơn bạn thì cảnh giới và tu vi hiện ngay trên đầu, cả yêu thú, phe ác, đạo hữu, cao nhân lẫn môn sinh Quy Nhạn. Ai cao hơn thì chỉ hiện "Không nhìn thấu tu vi", nhưng màu chữ vẫn cho biết hơn kém: trắng là kém xa bạn, xanh là kém, vàng là cùng cảnh giới, cam là hơn một, đỏ là hơn từ hai cảnh giới. Đang giấu tu vi thì mắt vẫn là mắt của tu vi thật.
- Quần đảo nhà từ Luyện Khí tới Trúc Cơ, Vạn Thú Lâm tới Kim Đan; Huyết Ma Uyên Trúc Cơ tới Nguyên Anh, U Minh Cốc Kim Đan tới Hóa Thần, Huyền Băng Hải Vực Hóa Thần tới Luyện Hư, Cổ Chiến Trường Luyện Hư tới Đại Thừa. Tứ Đại Hung Thú mỗi con một cảnh giới từ Hợp Thể tới Đại Đế. Tà Kiếm Khách tới ám sát thì luôn ngang tay với bạn.
- Liễm Tức Thuật [L], từ Nguyên Anh: giấu tu vi xuống một cảnh giới thấp hơn. Giấu tới đâu thì áo, khí huyết, sức đánh và chiêu thức chỉ còn tới đó, kẻ địch cũng coi bạn như người ở mức ấy. Nhấn [L] lần nữa thì bộc phát: trở về tu vi thật, khí huyết đầy lại, kẻ kém cảnh giới quanh đó đứng khựng vì uy áp. Đang giấu mà trúng đòn đủ gục thì không gục: chân thân tự hộ thể, bạn bộc phát về tu vi thật ngay lúc đó, nên yêu thú, phe ác kém tu vi thật của bạn không hạ được bạn. Đạo hữu và người Quy Nhạn chào hỏi theo mức bạn đang tỏ ra, chỉ bốn cao nhân vẫn nhận ra bạn. Tu vi kiếm được lúc giấu vẫn tính vào tu vi thật. Đang bị để mắt tới thì không giấu được, bộc phát xong 45 giây mới giấu lại được.
- Yêu thú canh linh mạch. Xích Vũ Điêu (tám ổ ở quần đảo) bổ nhào và phóng lông lửa; Bích Thuỷ Giao (bốn linh nhãn và trảng chính Vạn Thú Lâm) húc, phun thuỷ châu, quấn vòng siết, nên có Trúc Cơ rồi hãy đánh. Chấm đỏ báo con sắp ra đòn: lướt (Shift) đúng lúc thì đòn xuyên qua, chưởng trúng lúc điêu đang lấy đà thì hỏng đòn, Phá Vân Chưởng (E) trúng lúc giao đang gầm thì nó choáng. Đầu giao là chỗ hiểm. Hạ được thì yêu đan tự bay về, luyện thành tu vi; ổ đầy lại sau 4 đến 10 phút.
- Bốn loài ở bốn vùng trước đây còn trống:
  - Linh Chi Huyền Quy ở Linh Dược Cốc: hiền, chọc vào mới đánh; rút vào mai thì gần như không đau, xoay mai xong chóng mặt là lúc đánh. Nó ngồi dưỡng thương thì phải phá
  - Thông Tý Kiếm Viên ở Vạn Kiếm Phong: vượn trắng đeo bảy thanh kiếm, đấm đất, tung người, ném kiếm
  - Kim Nghê ở Cửu Thiên Thiên Cung: sư tử vàng giữ cầu, rống vòng sóng, lăn cầu lửa
  - Bắc Minh Côn ngoài biển: cá côn khổng lồ quật đuôi, phun cột nước, gọi xoáy; còn nửa máu thì hoá bay lên trời
- Khí huyết là vạch đỏ dưới thanh khí, chỉ hiện khi bị thương; yên 4 giây thì tự hồi, tĩnh toạ hồi nhanh hơn. Cạn thì tỉnh lại ở chùa, không mất tu vi.
- Mỗi Phong Linh là một lần ngộ đạo, thêm 3 tu vi.
- Để chơi thử cho nhanh: ở bảng mở đầu (hoặc nhấn Esc lúc đang chơi) bấm Cài đặt, nhập mã `TUVI` vào phiếu rồi bấm Nhận. Mỗi lần thêm 1000 tu vi (từ Hợp Thể trở lên là một phần tư cảnh giới), tối đa tới mức viên mãn của cảnh giới đang có. Danh sách mã nằm ở `src/ui/setup.ts`.
- Luyện Khí có chín tầng, đủ 100 tu vi là viên mãn. Lúc ấy lên sân tháp chuông trên đỉnh núi, tĩnh toạ để dẫn thiên kiếp.
- Độ kiếp: chín đạo thiên lôi. Cột sáng bám theo người, chuyển đỏ là đã chốt chỗ đánh: lướt hoặc đổi hướng để thoát. Né được thì hồi khí, trúng ba lần thì thất bại nhưng không mất tu vi. Qua được là Trúc Cơ: bay lâu hơn, lướt xa hơn, đạp nước rất lâu.
- Trúc Cơ đủ 300 tu vi thì độ tử lôi kiếp, mười hai đạo đánh thành hàng, thành vòng. Đạo cuối rất to: lướt ra thật xa, hoặc tung Phá Vân Chưởng (E) lúc cột sắp đỏ để đánh tan nó. Qua được là Kim Đan: đại khinh công cao gần gấp rưỡi, chưởng ánh vàng to và xa gần gấp đôi, đang bay mà đẩy Phá Vân Chưởng xuống dưới thì tự hất mình lên.
- Kim Đan đủ 800 tu vi thì độ cửu cửu thiên kiếp, mười lăm đạo sét vàng: có cột đuổi nối nhau, có hình chữ thập, ba lượt cuối là lôi long. Thấy vệt đỏ thì lướt sang bên, hoặc đón đầu rồng mà tung Phá Vân Chưởng (E) để đánh tan luôn cả các lượt còn lại. Qua được là Nguyên Anh: kim đan vỡ, nguyên anh ra đời, từ đó ngự không (bay hẳn, không rơi, không hao khí), ngự kiếm rất nhanh.
- Nguyên Anh đủ 2000 tu vi thì độ hóa thần đại kiếp, mười tám đạo huyết lôi. Hai lần Thiên Nhãn mở ra giữa mây, tia nhìn đỏ đuổi theo chừng năm giây: vòng gấp hoặc lướt ngang thì nó trượt qua, đứng yên hay bay thẳng thì trúng. Qua được là Hóa Thần: pháp tướng hiện ra giữa trời, một bước lướt xa gần bốn mươi mét.
- Hóa Thần đủ 5000 tu vi thì độ hư không đại kiếp. Trời nứt ra, vết nứt không gian mở quanh người: thấy vệt sáng thì lách sang bên trước khi nó xé. Sau đó Tâm Ma hiện ra, giống hệt bạn, dùng kiếm khí, ám khí và tàn ảnh; còn nửa máu thì tách làm ba, chỉ một là thật. Diệt được Tâm Ma là thành Luyện Hư: mỗi bước xé không gian đi hơn sáu mươi mét, bay nhanh gấp 1,7 lần.
- Sau Luyện Hư còn bốn cảnh giới, tới Đại Đế là hết: Hợp Thể (Luyện Hư đủ 12000 tu vi), Đại Thừa (20000), Độ Kiếp (32000), Đại Đế (50000). Mỗi lần lên có thiên kiếp riêng, cảnh đột phá, bí thuật, áo, phi kiếm, pháp luân, một hung thú và một cao nhân mới. Ải cuối là đấu tay đôi với Thiên Đạo Hoá Thân: đánh dấu đỏ thì tránh, đánh vàng thì ra chưởng đúng lúc để đỡ, đỡ ba lần liền thì nó hở.
- Từ Hợp Thể, mỗi linh mạch hút được sâu hơn (cùng một chỗ cho nhiều tu vi hơn), và cạnh hang hung thú có thần mạch dành riêng cho cảnh giới ấy.
- Tứ Đại Hung Thú, con nào cũng chỉ thức dậy khi bạn tới cảnh giới của nó: Cùng Kỳ ở U Minh Cốc (Hợp Thể), Đào Ngột ở Cổ Chiến Trường (Đại Thừa), Thao Thiết ở Huyền Băng Hải Vực (Độ Kiếp), Hỗn Độn ở Huyết Ma Uyên (Đại Đế). Cho 1600 đến 6400 tu vi, hai mươi phút sau sống lại. Còn nửa máu thì phát cuồng.
- Mỗi cảnh giới một diện mạo: áo trắng xanh của Luyện Khí, trắng ngọc của Trúc Cơ, đỏ kim tuyến của Kim Đan, tím và áo choàng của Nguyên Anh, đen vàng tóc bạc với áo choàng, dải lụa của Hóa Thần, trắng ngọc bạch kim ngả sang màu ngân hà của Luyện Hư. Lên bậc thì khí đổi màu, chưởng tung ra nhiều dấu tay hơn, sen nở dưới chân (từ Kim Đan), pháp luân hiện sau đầu, lướt để lại bóng ảnh.
- Sáu pháp thuật, mỗi lần lên cảnh giới mở thêm một: Vạn Kiếm Quyết, Cửu Thiên Lôi Quyết, Kình Thiên Chưởng, Thần Long Hàng Thế (rồng vàng quấn quanh người rồi lao đi cắn xé), Pháp Tướng Thiên Địa (hoá thân khổng lồ nghìn tay ấn xuống), Hư Không Thôn Thiên (mở hắc động hút hết kẻ địch, đạn phép vào rồi nổ tung). Cảnh giới càng cao thì kiếm và sét càng nhiều. Từ Kim Đan, Vạn Kiếm Quyết kết thúc bằng thần kiếm giáng thế: mây xoáy mở cổng trời, thần kiếm trồi ra, xuyên ba tầng trận đồ mà bổ xuống, mặt đất nứt sáng, kiếm khí trồi lên, rồi kiếm tan thành linh quang; Kim Đan là kiếm rồng vàng, Nguyên Anh tử lôi, Hóa Thần thêm tám kiếm ảnh hộ vệ. Không có yêu thú thì phép đánh vào chỗ đang nhìn; đang bay thì chỗ ấy đi cùng người, luôn ở phía trước.
- Bốn bí thuật ngoài hàng phím số đầu. Pháp Tướng Hộ Trận: tượng vàng của chính bạn, to gấp năm đến tám lần người, cử động như người: vào tấn, bước theo bạn, vung tay ra chưởng, áo tóc bay; sau lưng nghìn tay và pháp luân; bạn bay thì nó bay theo; cứ một hai giây lại vung một chưởng khổng lồ vào yêu thú, bạn ra chưởng thì nó đánh theo, sắp tan thì giáng hai chưởng cuối. Băng Phách Liên Hoa: búp sen băng khép lại đóng băng yêu thú gần hai giây rồi nở bung giữa rừng trụ băng, sương trải kín mặt đất. Hoả Phượng Liệu Nguyên: phượng hoàng lửa xoè cánh, bổ xuống thành biển lửa rồi sống lại từ trong lửa mà vút lên. Thất Tinh Trụy: trời mở ra tinh hà, chòm Bắc Đẩu hiện giữa đó rồi bảy ngôi sao lần lượt rơi xuống.
- Bốn nữ đạo hữu sống trên quần đảo, thêm bốn cao nhân từ Hợp Thể; tới gần rồi nhấn G để trò chuyện (chấm hồng trên bản đồ):
  - Vân Hạc ở sân chùa: chỉ linh mạch, truyền một ít tu vi
  - Thanh Nhược ở Linh Dược Cốc: chữa thương, cho hạt giống
  - Hồng Lăng ở Kiếm đài: chỉ điểm kiếm ý, bốn phút chưởng và pháp thuật mạnh thêm một phần tư
  - Tử Huyền trên tiên cung: gảy Thanh Tâm Khúc, năm phút tĩnh toạ hút linh khí nhanh gấp rưỡi
  - Bốn cao nhân chỉ hiện thân khi bạn tới cảnh giới: Thiên Cơ Lão Nhân ở sân chùa (Hợp Thể, pháp thuật hồi nhanh gấp rưỡi), Lạc Thần trên tảng đá ven biển phía tây (Đại Thừa, đỡ bớt đòn và tự lành), Lôi Trạch Chân Quân sau đài độ kiếp (Độ Kiếp, sét giáng theo chưởng), Dao Quang Nữ Đế ở sân Thiên Cung (Đại Đế, mọi phúc duyên cùng lúc). Người nào chưa gặp thì có dấu chỉ đường
  - Mỗi người mười phút tặng một lần; các lời dặn đổi theo cảnh giới
  - Họ có việc riêng: Vân Hạc quét sân, luyện kiếm; Thanh Nhược hái thuốc, đọc sách; Hồng Lăng múa kiếm; Tử Huyền gảy đàn. Rảnh thì bay một vòng quanh đảo. Thỉnh thoảng có môn sinh Quy Nhạn ngự kiếm sang chùa hoặc Kiếm đài thỉnh giáo, hai người chào nhau rồi đấu một trận
- Tỉ thí: Vân Hạc, Hồng Lăng và Tống Hành Chu (khi bạn đã nhập môn) hay rủ đấu ở cuối câu chuyện, nhấn 1 để nhận lời. Họ đọc đòn, đỡ, xoay người né, phản kiếm; còn nửa khí huyết thì ra chiêu dày hơn. Họ đánh bằng đúng tu vi của mình, không nhường: kém cảnh giới thì rất khó thắng, muốn đấu ngang tay với người thấp hơn thì giấu tu vi về mức của họ. Ngang cảnh giới thì Vân Hạc dốc hết sức, không né là thua. Điểm tới là dừng, đang giấu mà thua vẫn là thua: thua không mất gì, khí huyết được hồi. Thắng thì được tu vi, tính theo cảnh giới của người thua, nhiều nhất là lần đầu ở mỗi cảnh giới, những lần sau cách nhau mười phút
- Quy Nhạn Kiếm Tông ở Lạc Nhạn Phong, sáu ngọn núi treo xếp hình đàn nhạn phía đông nam:
  - Đội tuần sơn do Lục Thanh Yến dẫn bay thành chữ V quanh cả quần đảo. Ngự kiếm hoặc ngự không tới kề cánh là vào hàng: theo hàng thì hồi khí, thêm chút tu vi, nghe họ chuyện vãn. Rơi từ trên cao gần đội thì có người lao xuống đỡ
  - Nhập môn: tìm Tống Hành Chu ở sơn môn (chấm xanh trên bản đồ quần đảo, nhấn Q trong bản đồ), đáp ba câu của Vấn Tâm Thạch. Sau đó nhận việc: tuần sơn, bắt thanh kiếm sổng của Tiểu Mãn, đưa thư cho đạo hữu, hái thuốc, trừ yêu, trừ ma ở Huyết Ma Uyên
  - Xong ba việc và đã Trúc Cơ thì được Vọng Quy chân nhân nhận vào nội môn, đánh yêu thú có đồng môn tới giúp. Thêm ba việc và đã Kim Đan thì Thanh Yến nhờ đi tìm kiếm của đại sư huynh, người mười hai năm chưa về. Trả kiếm xong là chân truyền, được dẫn cả đội bay đi bất cứ đâu, kể cả các miền xa: gặp vách núi thì bên vướng vút lên thành bậc thang trên đầu, thoáng lại dang cánh
- Lần đầu vào game có màn tập bảy bước ở sân chùa, bấm Enter để bỏ qua.
- Tiến độ nằm trong trình duyệt của từng máy (localStorage `dapvan.save`), xoá dữ liệu trang là mất.

## Sửa ở đâu

- Cảnh giới, tu vi cần, mỗi cảnh giới cho thêm gì: `REALMS` trong `src/play/realm.ts`
- Linh mạch (chỗ đặt, dày mỏng, cảnh giới nào hút được, thời gian đầy lại): `VEINS`, `VEIN` trong `src/world/veins.ts`
- Độ kiếp: từng đạo sét đánh kiểu gì, báo trước bao lâu ở `TRIALS`; bán kính, số lần chịu được ở `TRIAL`, đều trong `src/play/storm.ts`. Lúc phát triển gõ `trial('dodge', 0.25)` ở console để máy độ kiếp thử, thêm `, 99, 1` là kiếp lên Kim Đan, `, 99, 2` là lên Nguyên Anh. `, 99, 3` là lên Hóa Thần, `, 99, 4` là lên Luyện Hư. Vết nứt không gian: `RIFT` trong `src/play/rift.ts`; Tâm Ma: `DEMON` trong `src/ma/demon.ts`. Thiên Nhãn (tia nhanh chậm, đuổi bao lâu): `EYE` trong `src/play/eye.ts`. Lôi long (to nhỏ, tốc độ lao, chốt đường trước bao lâu): `LOONG` trong `src/play/loong.ts`
- Nguyên anh (cỡ, đầu to gấp mấy, hiện bao lâu): `INFANT` trong `src/play/infant.ts`; hình của nó chụp từ chính nhân vật lúc nạp game
- Ngự không: tốc độ `TUNE.fly`, cách bay ở `soar()` trong `src/player/controller.ts`; dáng `aloft`, `waft`, `comet` trong `src/player/pose.ts`; cảnh giới nào bay được: `fly` trong `REALMS`
- Viên kim đan lúc kết đan và lúc tĩnh toạ: `src/play/core.ts`; dấu bàn tay bay theo chưởng: `prints()` trong `src/core/qi.ts`
- Trang phục, màu khí, số dấu tay từng cảnh giới: `RANKS` trong `src/player/regalia.ts`, ảnh thêu `public/hero/ao-*.avif`, `choang-*.avif`, `gam.avif`; áo choàng và dải lụa: `src/player/cloak.ts`; pháp luân, đốm khí, sen dưới chân: `AURA` trong `src/play/aura.ts`
- Yêu thú: ổ ở đâu, cho bao nhiêu tu vi, bao lâu có con khác ở `LAIRS`, cảnh giới từng con ở `rank` ngay trong đó, chênh cảnh giới thì mạnh yếu bao nhiêu ở `RANK` (`src/play/rank.ts`), sát thương từng chiêu ở `BITE`, tầm tự ngắm ở `LOCK`, đều trong `src/beast/beasts.ts`; máu, tốc độ, sát thương từng loài: `DIEU` (`src/beast/dieu.ts`), `GIAO` (`src/beast/giao.ts`). Khí huyết người chơi: `src/play/vital.ts`
- Các pháp thuật: số kiếm, số tia sét, cỡ lôi trận, bàn tay rơi nhanh chậm ở `ARTS` trong `src/play/arts.ts`; khí tốn, hồi chiêu ở `PALMS` trong `src/player/palm.ts`; bàn tay của Kình Thiên Chưởng: `src/play/skyhand.ts` (hình ở `public/kiem/tay.*`); chỗ phép đánh xuống lúc đang bay: `lead()` trong `src/play/arts.ts`; rồng vàng: `WYRM` trong `src/play/wyrm.ts`; pháp tướng: `TITAN` trong `src/player/echo.ts`; hắc động: `HOLE` trong `src/play/hole.ts`. Hiệu ứng trúng đòn, trận đồ, tia sét, cánh hoa: `src/core/burst.ts`. Khựng hình lúc trúng, chậm lại lúc kết liễu: `struck()` trong `src/main.ts`
- Thần kiếm của Vạn Kiếm Quyết: cỡ, màu, số kiếm khí từng cảnh giới ở `KINGS`, nhịp trồi ra, lơ lửng, bổ xuống ở `REIGN`, đều trong `src/play/king.ts`; thân kiếm là tranh vẽ dựng thành khối chạm nổi, tệp `public/kiem/tk2` tới `tk4`, nạp ở `src/play/relic.ts`
- Bí thuật: phím và cảnh giới mở ra ở `RITES` (`src/player/palm.ts`), phần đánh ở `src/play/rites.ts`. Pháp Tướng đứng bao lâu, to cỡ nào, mấy giây một chưởng: `DHARMA` (`src/play/dharma.ts`), người thật bên trong nó là `src/player/puppet.ts`; băng liên: `FROST` (`frost.ts`), hoả phượng: `PHOENIX` (`phoenix.ts`, tranh phượng `public/thuat/ph`, cánh và đuôi uốn trong shader, lửa ở `src/core/flame.ts`), bảy sao: `STARS` (`stars.ts`); tranh băng, tinh hà, sao băng cũng ở `public/thuat`
- Bốn bí thuật cấp cao: `src/play/supreme.ts`; cảnh đột phá từ Hợp Thể: `src/play/ascent.ts`
- Tứ Đại Hung Thú (máu, đòn, nhịp đánh): `FIEND`, `BLOW` trong `src/beast/tuhung.ts`; chỗ ở và tu vi: cuối bảng trong `src/beast/far.ts`
- Hình yêu thú trong `public/beast/`: thân giao dựng bằng code (`src/beast/dragon.ts`), đầu và chân là khối 3D; cánh điêu gập, đập ở `src/beast/eagle.ts`
- Phe ác: từng loại (tên, cỡ, máu, sát thương, chiêu, tu vi, số đo khối) ở `FIENDS`, chỗ đóng quân ở `POSTS`, đều trong `src/ma/roster.ts`; các chiêu ở `src/ma/moves.ts`, vùng nguy hiểm trên đất và trên không ở `src/ma/perils.ts`; cách nghĩ, choáng, đầu lĩnh: `MA` trong `src/ma/fiend.ts`; bao xa thì hiện quân, bao lâu tập kích một lần: `HORDE` trong `src/ma/horde.ts`; dáng tay, thân: `POSES` trong `src/ma/body.ts`; khối và ảnh trong `public/ma/`
- Tu vi của đạo hữu, cao nhân ở `tu` trong `src/folk/people.ts`, của người Quy Nhạn ở `TU`, `TIER` trong `src/sect/lore.ts`; bảng tên hiện từ bao xa ở `TAG` trong `src/ui/tags.ts`
- Giấu tu vi: từ cảnh giới nào, nghỉ bao lâu, uy áp bao xa ở `HIDE` trong `src/play/hide.ts`. Lúc giấu thì `save.realm` là mức đang tỏ ra, `truth()` là cảnh giới thật
- Cho máy đánh thử: `duel(ổ, cảnh giới, { skill, arts })` trong console trả về mất mấy giây, trúng mấy đòn
- Đạo hữu: tên, chỗ đứng, lời thoại ở `PEOPLE` trong `src/folk/people.ts`; bao lâu tặng quà một lần, lại gần bao xa mới tải ở `FOLK` trong `src/folk/folk.ts`; quà là gì ở `gift()` trong `src/main.ts`; màu da, tóc, mí mắt ở `src/folk/figure.ts`
- Thân thể và nếp sống của đạo hữu, môn sinh, đều trong `src/life/`: các dáng tay, thân, chân ở `poses.ts` (`POSES`); khung xương, bước chân, chuyển dáng ở `frame.ts`, `body.ts`, `steps.ts`; vải và tóc ở `soft.ts`; chất liệu ở `skin.ts`; một người biết làm gì (đi, nhảy, lên kiếm, chào, trò chuyện) ở `being.ts`; việc hằng ngày ở `acts.ts`; dáng đứng trên kiếm ở `ride.ts`; hai người đấu với nhau ở `bout.ts`; chớp mắt, vẽ ba mức chi tiết ở `cast.ts`; số đo từng người ở `looks.ts` (máy ghi ra, đừng sửa tay); khối và ảnh trong `public/nguoi/`
- Tỉ thí với người chơi: ai nhận đấu, kiếm pháp, sức, lời nói ở `RIVALS` trong `src/life/rivals.ts` (`even`: khoẻ thêm bao nhiêu khi ngang cảnh giới với người chơi); sân rộng bao nhiêu, dừng lúc còn mấy phần khí huyết, thưởng bao nhiêu ở `SPAR` trong `src/life/spar.ts`; cách nghĩ dùng chung với phe ác (`src/ma/fiend.ts`)
- Quy Nhạn Kiếm Tông, đều trong `src/sect/`: cốt truyện, lời thoại, việc tông môn, tên người ở `lore.ts`; luật vào hàng, đỡ người rơi, giúp đánh, nhập môn ở `sect.ts` (`FILE`: bay gần bao nhiêu thì vào hàng, hồi bao nhiêu khí); núi, điện, đường tuần sơn (`PATROL`), đường tập bay (`CIRCUIT`) ở `home.ts`; bay thành đội, né vách, giữ khoảng cách ở `flight.ts`; thanh kiếm, dải kiếm quang, khối của Vọng Quy chân nhân ở `rider.ts`; Hành Chu, Tiểu Mãn và môn sinh dưới đất sinh hoạt ở `daily.ts`, khách sang thăm ở `guest.ts`; Vấn Tâm Thạch ở `stone.ts`; đàn kiếm bay quanh luyện kiếm bình ở `swarm.ts`. Vị trí sáu ngọn núi: `NEST` trong `src/world/lands.ts`. Khối và ảnh trong `public/nguoi/` và `public/monphai/`, quá 420 m chỉ còn đốm sáng
- Màn tập: `STEPS` trong `src/play/lesson.ts`; lưu tiến độ: `src/play/save.ts`
- Cảm giác bay (trọng lực, lực nhảy, tốc độ lượn, khí): `TUNE` trong `src/player/controller.ts`
- Bản đồ (vị trí chùa, đỉnh núi, đảo, cầu): `src/world/layout.ts`
- Thế giới rộng: vòng lặp `LOOP`, các miền `REGIONS`, sân bãi `YARDS`, đảo treo `HEAVEN`, đảo lẻ `isleAt` trong `src/world/wild/regions.ts`; công trình, đạo cụ của miền: `src/world/wild/sites.ts`; dựng ở luồng nền: `src/world/wild/forge.ts`; đất đá: `src/world/wild/look.ts`; trời, sương từng miền: `src/world/wild/air.ts`; ảnh và khối trong `public/mien/`. Ba miền mở đầu năm 2027: số liệu địa hình và cây thần ở `src/world/wild/khu.ts`, thác, tán lá, cá, sứa ở `khu-look.ts`, khối gỗ ở `kienmoc.ts`, kỳ trân ở `src/play/wonders.ts`. Mực nước biển lấy qua `seaAt(x, z)`: giữa Hải Nhãn không có biển
- Bốn vùng quanh quần đảo cũ (tâm, bán kính, trảng, linh điền, hồ, kiếm đài, đảo treo): `src/world/lands.ts`; công trình ở đó: `src/world/sites.ts`; hình thanh kiếm: `src/world/sword.ts`
- Ngự kiếm: tốc độ `TUNE.sword`, khí tốn `TUNE.qi.sword` và hàm `sword()` trong `src/player/controller.ts`; lợi thế theo cảnh giới: `sword` trong `REALMS`; phi kiếm từng cảnh giới (tên, dài ngắn, chuôi, màu, số kiếm hộ vệ): `BLADES` trong `src/play/flysword.ts`, hình chuôi ở `public/kiem/ck*`; thế đứng: `ride`, `surge` trong `src/player/pose.ts`
- Tiên thảo (loài, thời gian lớn, tu vi, chỗ mọc dại): `HERBS`, `WILD`, `HOMES` trong `src/play/herbs.ts`; ảnh `thao.avif`, `thao-a.avif` đóng gói bằng `tools/bake-world/thao.py`; động tác hái: `pick` trong `src/player/pose.ts`
- Bản đồ lớn: `src/ui/map.ts`; dấu đỏ chỉ đường tới các miền ngoài khơi: `src/ui/way.ts` (miền nào hợp cảnh giới nào: `level` trong `src/world/wild/regions.ts`)
- Vị trí Phong Linh: `src/world/orbs.ts`; cột gió: `UPDRAFTS` trong `src/world/environment.ts`
- Dáng nhân vật (đứng, nhảy, lượn, lao, lướt, đáp đất) và gió thổi khi bay (`WIND`): `src/player/pose.ts`. Mỗi dáng vẽ một lần cho bên phải dẫn, bên trái tự soi gương
- Độ trễ, độ nảy của tay chân, xoay, lộn, nghiêng khi vào cua: `update()` trong `src/player/character.ts`. Sức nặng của người (lấy đà bật lên, chùng gối khi đáp, bước lên bậc không giật): `lag` và `dip` cũng ở đó, lò xo `Heft` ở `src/player/motion.ts`
- Tự nhún người nhảy lên bệ cao 0,4 đến 1,25 m khi đang chạy: `mount()` trong `src/player/controller.ts`; gờ thấp hơn thì bước qua luôn, giữ nguyên đà: `curb()`; sắp đâm vào tường, cột thì ghìm chân: `brake()`
- Tay cầm: nút nào làm gì (`PAD`), tên nút theo từng hãng, khoảng chết của cần: `src/core/pad.ts`; tốc độ xoay camera bằng cần: `look()` trong `src/player/camera.ts`
- Phím di chuyển nhạy hay lì: `ground()`, `glide()` trong `src/player/controller.ts`; đánh chưởng xong bao lâu thì chân đi lại được: `freed` cũng ở đó
- Nhịp bước, sải chân, độ nhún của hông, hai tay đánh so le ngược chân; đứng thì chân bám đất, đổi thế thì nhấc từng chân bước tới chứ không lết (`stand()`); rời đất thì tay chân còn vung nốt theo đà rồi mới vào dáng bay (`coast()`): `src/player/motion.ts`
- Bàn chân đặt lên đúng mặt nhìn thấy (ngói, bờ nóc, bậc thềm, chân cột), tà áo tránh các gờ đó: `src/player/footing.ts`. Mặt để đặt chân là lưới `treads` riêng trong `src/world/builder.ts`, hỏi qua `World.floor`; lưới va chạm của người và máy quay vẫn như cũ
- Máy quay (độ trễ, khoảng cách, tránh tường, nghiêng khi lượn): `src/player/camera.ts`. Mái, tường, đồ đồng xen vào giữa thì mở khoảng nhìn xuyên: `thick` trong `src/world/facade.ts`; bờ nóc, xà vẽ, đèn lồng thì luôn tự mờ: `thin`, `slim`
- Thân nhân vật (đầu, mão, áo, đai, tay, quần, ủng): `public/hero/hero.bin` cùng sáu ảnh avif, rút gọn từ `tripo-ref/hero.glb` bằng `python3 tools/trim-hero.py` rồi `tools/pack/nguoi.py`; khoác lên khung xương, chất liệu, màu da, chớp mắt, hai mũi ủng xoè nhiều hay ít (`SPLAY`): `src/player/body.ts`
- Ống tay giữ nguyên độ phồng khi cánh tay vặn (xương phụ dọc bắp tay và cẳng tay): `src/player/limb.ts`
- Bộ áo dưới đai: khổ và dáng cắt ở `src/player/gown.ts`, cách vải rủ và bay ở `src/player/drape.ts`, dây ngọc bội ở `src/player/tassel.ts`
- Tóc: phần chải và các lọn dài ở `src/player/mane.ts`, mô phỏng (gồm cả chỗ ghìm cho tóc khỏi dựng ngược khi rơi) ở `src/player/hair.ts`; chất vải, chất tóc: `src/player/looks.ts`
- Ảnh trong `public/hero/`: hạc thêu, màu chuyển trên tà áo (`gown`) và ngực áo (`chest`) cắt từ `tripo-ref/` bằng `blender -b --factory-startup -P tools/bake-hero.py`; mặt (`face`), vest (`ao*`), tay áo, hộ uyển, quần, ủng (`do*`) đi kèm khối 3D
- Chưởng: thời điểm, khí tốn và từng mốc tay, hướng khuỷu (`MARKS`, tay nối các mốc bằng đường cong liền, hông và vai đi trước tay), tầm vặn của cổ tay (`ROLL`, `BEND`, `DEV`) ở `src/player/palm.ts`; bàn tay tránh tà áo: `aside()`, tay thu lại khi sát tường: `shy()`, cả hai trong `src/player/character.ts`; luồng khí, dấu tay, vòng quét ở `src/core/qi.ts`; phím ở hàm `strike` trong `src/player/controller.ts`
- Bóng riêng và cách da, tóc, lụa bắt sáng: `src/player/herolight.ts`. Gõ `clip()` trong console để đo mức xuyên của từng mảnh vải, lọn tóc
- Giữ nhịp theo màn hình (60, 100, 120 Hz…), tự vẽ nhỏ lại khi máy không kịp: `src/core/pace.ts`
- Màu trời, sương, hướng nắng: đầu file `src/core/shading.ts`
- Mây: hàm `cover` (chỗ nào có mây) và `dens` (độ xốp) trong `src/world/sky.ts`; bóng mây trên đất: `cloudShade` trong `src/world/plant.ts`; tia nắng, quầng sáng, độ tương phản, độ rực: lớp cuối (`final`) trong `src/core/fx.ts`
- Cây và bụi hoa: loài, cỡ, sắc độ ở `DEF`, khu trồng ở `ZONES` trong `src/world/vegetation.ts`; dáng thân, cành, tán ở `src/world/trees.ts`
- Cỏ và hoa dại: `src/world/grass.ts`; đất, vách đá, rêu: `src/world/land.ts`; hồ, thác, biển: `src/world/water.ts`; hạc và bướm: `src/world/life.ts`
- Chùa, tháp, cầu, hành lang: bố cục ở `src/world/structures.ts`, chi tiết mái ngói, đấu củng, lan can ở `src/world/builder.ts`, chất liệu ở `LOOK` trong `src/world/facade.ts`
- Tượng tiên ông: hình ở `public/world/tuong.bin`, nét đục và vết nước ở `tuong-n.avif`, `tuong-m.avif`, nạp ở `src/world/statue.ts`; ông quay mặt về đâu (`SAGE`) và khoảng sân không trồng cây trước tượng (`clearing`) ở `src/world/structures.ts`; màu đá, rêu, mạch ghép ở `LOOK.statue` trong `src/world/facade.ts`
- Tầm vẽ cây (giảm nếu máy yếu): `REACH` trong `src/world/forest.ts`; tầm vẽ cỏ: `REACH`, `FULL` trong `src/world/grass.ts`
- Ảnh trong `public/world/`: chạy `flora.py`, `land.py`, `facade.py`, `thao.py` trong `tools/bake-world/` với hai tham số là thư mục ảnh gốc và thư mục xuất (cần Python có numpy và OpenImageIO, dùng được bản đi kèm Blender)
- Trong `public/` chỉ để ảnh avif cho nhẹ. Các tệp trong `tools/` vẫn ghi ra jpg: ghi xong thì chạy `tools/pack/anh.py` (đầu tệp có cách dùng cho từng loại ảnh) rồi bỏ jpg đi. Khối 3D nén bằng `tools/pack/nen.py`
- Lần đầu vào trang chỉ tải những gì thấy ngay ở sân chùa, phần còn lại tải lúc đang chơi: thứ gì đợi tới lúc rảnh hay lại gần mới tải ở `src/core/larder.ts` (`ripen`, `later`), giải nén ở luồng nền ở `src/core/crew.ts` và `unpack.ts`, vẽ thử trước cho khỏi khựng ở `src/core/warm.ts`

Khi chạy `npm run dev`, console có sẵn `put(x,y,z)`, `keys(...)`, `run(giây)`, `view(...)` để thử nhanh (xem `src/debug.ts`).
