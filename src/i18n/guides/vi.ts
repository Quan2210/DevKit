import type { GuideBlock } from "../types";

/**
 * Help content per tool: how to use it, its limits and a short FAQ. It is prerendered into the page,
 * so it doubles as the SEO text. Keyed by registry tool id.
 */
export const viGuides: Record<string, GuideBlock[]> = {
  json: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Dán JSON vào ô bên trái, kết quả tự cập nhật sau khi bạn ngừng gõ (với tài liệu trên 200.000 ký tự, hãy bấm Format hoặc Minify).",
        "Chọn Format để làm đẹp (2 hoặc 4 dấu cách) hoặc Minify để nén thành một dòng.",
        "Khi JSON sai, thông báo lỗi nêu vị trí dòng và cột; bấm vào vị trí để nhảy tới đó.",
        "Ctrl+Enter (hoặc Cmd+Enter) chạy lại thao tác đang chọn.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Số có quá nhiều chữ số có nghĩa hoặc vượt phạm vi số thực 64-bit (ví dụ 12345678901234567890 hoặc 1e999) không biểu diễn chính xác được; công cụ cảnh báo thay vì âm thầm làm tròn.",
        "JSON lồng nhau hơn khoảng 4.000 cấp có thể không định dạng được; công cụ báo lỗi thay vì treo.",
        "Cách viết số được chuẩn hóa (1.0 thành 1, 1e3 thành 1000); giá trị không đổi.",
        "Nếu có hai key trùng tên trong một đối tượng, chỉ giá trị cuối cùng được giữ.",
        "Dữ liệu được xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "JSON có chấp nhận chú thích hoặc dấu phẩy cuối không? Không. Đó là JSON không hợp lệ theo chuẩn, công cụ sẽ báo lỗi chứ không tự sửa.",
    },
  ],
  "text-compare": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Dán hoặc mở tệp vào hai ô “Văn bản gốc” và “Văn bản đã sửa”, rồi bấm So sánh (hoặc Ctrl+Enter).",
        "Kết quả hiện hai ô canh thẳng hàng; dòng thêm tô xanh, dòng xóa tô đỏ, phần chữ khác nhau trong dòng được tô đậm hơn (chữ thêm có gạch chân, chữ xóa có gạch ngang).",
        "Bạn sửa trực tiếp ở bên nào cũng được, sai khác tự cập nhật. Bấm Nhập lại để quay về hai ô nhập.",
        "Dùng Khác biệt trước / sau để nhảy giữa các chỗ khác nhau, hoặc chuyển sang Một cột để xem dạng xen kẽ.",
      ],
    },
    { type: "h2", text: "Tùy chọn" },
    {
      type: "ul",
      items: [
        "Bỏ qua khoảng trắng: dấu cách và tab không được tính (xuống dòng vẫn được tính).",
        "Bỏ qua hoa/thường: “Hello” và “hello” coi như giống nhau.",
        "Độ chi tiết: Tự động chọn mức tô theo từng thay đổi, Từ tô cả từ, Ký tự tô từng ký tự.",
        "Ẩn dòng giống nhau gập các đoạn không đổi; bấm vào dải để mở ra.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Với văn bản rất lớn, công cụ chuyển sang so sánh gần đúng và báo cho bạn biết.",
        "Ở chế độ Một cột, chỉ văn bản đã sửa được chỉnh trực tiếp; để sửa văn bản gốc hãy chuyển sang Hai cột hoặc bấm Nhập lại.",
        "Tệp mở vào phải là văn bản UTF-8, tối đa 25 MB. Dữ liệu được xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Xuống dòng kiểu Windows (CRLF) có làm hai văn bản khác nhau không? Không. Công cụ chuẩn hóa xuống dòng trước khi so sánh.",
    },
  ],
  base64: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Chọn Mã hóa để đổi văn bản thành Base64, hoặc Giải mã để làm ngược lại.",
        "Bật URL-safe để dùng bảng chữ cái Base64URL (dấu - và _, không cần dấu =), như trong JWT.",
        "Đổi chiều đưa kết quả thành đầu vào mới và đảo chế độ.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Văn bản được mã hóa theo UTF-8 nên tiếng Việt, emoji và ký tự Unicode đều giữ nguyên khi giải mã.",
        "Khoảng trắng và xuống dòng trong chuỗi Base64 được bỏ qua; thiếu dấu = ở cuối vẫn được chấp nhận.",
        "Nếu dữ liệu sau khi giải mã không phải văn bản UTF-8 (ví dụ tệp nhị phân), công cụ báo lỗi thay vì hiển thị ký tự lạ.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Base64 có phải mã hóa bảo mật không? Không. Ai cũng giải mã được; nó chỉ để biểu diễn dữ liệu bằng ký tự in được.",
    },
  ],
  jwt: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Dán JWT dạng header.payload.signature để xem header và payload dưới dạng JSON.",
        "Các claim iat, nbf, exp được hiển thị theo giờ địa phương và UTC, kèm trạng thái còn hạn hoặc đã hết hạn theo đồng hồ thiết bị của bạn.",
        "Có thể sao chép riêng header hoặc payload.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Mặc định công cụ chỉ giải mã. Chỉ khi bạn nhập secret (HS256/384/512) hoặc khóa công khai PEM/JWK (RS, PS, ES) thì chữ ký mới được kiểm tra, bằng Web Crypto ngay trong trình duyệt; khóa không được gửi đi hay lưu lại. Kết quả chỉ nói chữ ký có khớp khóa đó, không kiểm tra iss, aud, hạn dùng hay độ tin cậy của khóa.",
        "Token có alg là none không có chữ ký: công cụ cảnh báo vì máy chủ chấp nhận loại token này là lỗ hổng.",
        "Trạng thái hết hạn dựa vào đồng hồ của thiết bị bạn, có thể lệch so với máy chủ.",
        "Token không bao giờ rời khỏi trình duyệt, nhưng vẫn nên tránh dán token còn hiệu lực của hệ thống thật vào bất kỳ trang web nào.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Vì sao token hợp lệ vẫn báo lỗi? Token cần đúng ba phần cách nhau bởi dấu chấm, và header cùng payload phải là JSON dạng đối tượng.",
    },
  ],
  xml: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Dán XML vào ô bên trái, kết quả tự cập nhật sau khi bạn ngừng gõ (với tài liệu trên 200.000 ký tự, hãy bấm Format hoặc Minify).",
        "Chọn Format để thụt lề (2 hoặc 4 dấu cách) hoặc Minify để bỏ khoảng trắng thừa.",
        "Khi XML sai, thông báo lỗi nêu vị trí dòng và cột (nếu trình duyệt cung cấp); bấm vào vị trí để nhảy tới đó. Công cụ không tự sửa XML lỗi.",
        "Dùng Sao chép hoặc Tải .xml để lấy kết quả.",
        "Ctrl+Enter (hoặc Cmd+Enter) chạy lại thao tác đang chọn.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Chỉ khoảng trắng dùng để thụt lề mới bị thay đổi. Văn bản, thuộc tính (giữ nguyên dấu nháy và thứ tự), namespace, comment, CDATA, processing instruction và entity được giữ nguyên.",
        'Trong nội dung trộn văn bản và thẻ (ví dụ <p>Xin chào <b>bạn</b></p>) hoặc dưới xml:space="preserve", khoảng trắng là nội dung nên phần tử đó được giữ nguyên, không xuống dòng.',
        "Sau khi xử lý, công cụ phân tích lại kết quả và so với đầu vào; nếu không khớp, nó báo lỗi thay vì đưa ra kết quả sai.",
        "Nội dung phần DOCTYPE được giữ nguyên văn nhưng không được kiểm tra DTD.",
        "File tải về luôn là UTF-8. Nếu khai báo <?xml ... encoding=...?> khác UTF-8, khai báo được giữ nguyên và công cụ cảnh báo.",
        "Nút Tải .xml bị tắt khi XML đang lỗi hoặc kết quả đã cũ, để không lưu nhầm kết quả của lần nhập trước.",
        "Dữ liệu được xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
  ],
  "color-picker": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Kéo trên bảng chọn màu, thanh sắc độ (hue) và thanh alpha, hoặc gõ thẳng giá trị vào ô HEX, RGB, HSL. Giá trị hợp lệ áp dụng ngay, giá trị sai hiện lỗi cạnh ô và không đổi màu.",
        "Dùng HEX 3, 4, 6 hoặc 8 chữ số, rgb()/rgba() hoặc hsl()/hsla(), viết kiểu dấu phẩy hoặc dấu cách, hoặc tên màu CSS như tomato.",
        "Bấm Sao chép cạnh từng định dạng để lấy đúng chuỗi đang hiển thị. Alpha nhỏ hơn 1 được giữ trong HEX 8 chữ số, rgba() và hsla().",
        "Màu ngẫu nhiên chọn một màu dễ nhìn; màu bạn dừng lại một lúc sẽ vào danh sách Gần đây (tối đa 20).",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Giá trị ngoài phạm vi (ví dụ rgb(300, 0, 0)) bị từ chối thay vì tự cắt.",
        "Chuyển đổi làm tròn đến số nguyên nên đi vòng qua các định dạng có thể lệch tối đa 1–3 đơn vị mỗi kênh.",
        "Màu gần đây được lưu trong trình duyệt này (localStorage) và không gửi đi đâu. Nếu trình duyệt chặn lưu trữ, danh sách chỉ giữ đến khi tải lại trang.",
      ],
    },
  ],
  "color-palette": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Chọn màu gốc, chọn quy tắc phối màu và số lượng màu. Mỗi ô có mã HEX và nút Sao chép; Sao chép tất cả lấy cả bảng, mỗi màu một dòng.",
        "Đơn sắc giữ nguyên sắc độ và độ bão hòa, chia độ sáng từ 20% đến 90%, màu gốc nằm ở vị trí gần nhất.",
        "Tương tự: màu gốc rồi các màu lệch 30° mỗi bước về hai phía. Bổ túc: +180°. Tam giác: +120° và +240°. Tứ giác: +90°, +180°, +270°.",
        "Khi bạn chọn nhiều màu hơn số sắc độ cơ sở, các màu thêm là biến thể sáng hơn hoặc tối hơn của các sắc độ đó.",
        "Khối CSS Variables xuất :root với các biến --tiền-tố-1, --tiền-tố-2… hợp lệ; tiền tố được làm sạch.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Số lượng cho phép: 2–10 (Đơn sắc, Tương tự, Bổ túc), 3–10 (Tam giác), 4–10 (Tứ giác).",
        "Phối màu tính trong không gian HSL, đơn giản và dễ đoán nhưng không đảm bảo các màu có độ sáng cảm nhận như nhau.",
      ],
    },
  ],
  "color-contrast": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Nhập màu chữ và màu nền (HEX, rgb(a), hsl(a)) hoặc chọn bằng hộp màu. Bấm Đổi chỗ để hoán đổi hai màu.",
        "Tỉ lệ tương phản được tính theo công thức WCAG 2.x. Bảng kết quả cho AA và AAA, chữ thường và chữ lớn, mỗi ô có biểu tượng và chữ Đạt hoặc Không đạt.",
        "Ngưỡng: AA thường 4.5:1, AA lớn 3:1, AAA thường 7:1, AAA lớn 4.5:1.",
        "Nếu chưa đạt, mục gợi ý tìm màu chữ gần nhất (cùng sắc độ, đổi độ sáng) đạt AA hoặc AAA trên nền hiện tại.",
      ],
    },
    { type: "h2", text: "Độ trong suốt và làm tròn" },
    {
      type: "ul",
      items: [
        "Màu có alpha nhỏ hơn 1 được trộn thành màu đặc trước khi tính. Nền trong suốt được trộn lên nền giả định (mặc định trắng, có thể đổi sang đen hoặc màu tùy chọn); công cụ ghi rõ màu hiệu dụng đã dùng.",
        "Phép trộn dùng số thực, không làm tròn 8 bit trước khi tính, nên #000000 với alpha 0.5 trên nền trắng cho tỉ lệ khoảng 3.97.",
        "Tỉ lệ hiển thị được cắt (không làm tròn lên) đến hai chữ số, và Đạt hoặc Không đạt luôn so trên giá trị chưa làm tròn. Vì vậy 4.499 không bao giờ hiện là 4.5 và đạt.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "WCAG 2.x đo độ sáng, không đo sắc độ; hai màu khác sắc độ nhưng cùng độ sáng vẫn có tỉ lệ thấp.",
        "Công cụ không đánh giá kích thước và độ đậm thực tế của chữ; bạn chọn dòng chữ thường hoặc chữ lớn phù hợp.",
      ],
    },
  ],
  "css-gradient": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Chọn Linear (đặt góc) hoặc Radial (đặt hình dạng và vị trí tâm). Bản xem trước cập nhật ngay.",
        "Mỗi điểm màu có màu, vị trí 0–100% và các nút chuyển lên, chuyển xuống, xóa; dùng bàn phím được hoàn toàn. Cần ít nhất 2 và tối đa 10 điểm màu.",
        "Mẫu có sẵn nạp nhanh một bộ màu. Bấm Sao chép CSS để lấy dòng background đang xem trước.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Danh sách luôn xếp theo vị trí trong gradient (điểm mới được chèn đúng chỗ; gõ xong một vị trí thì danh sách tự sắp lại), và chuyển lên hoặc xuống đổi chỗ cả vị trí của hai điểm liền kề.",
        "Mã CSS dùng màu HEX (kèm alpha 8 chữ số khi trong suốt) và các điểm luôn được sắp theo vị trí.",
        "Chưa hỗ trợ conic-gradient, lặp (repeating) và điểm dừng giữa hai màu.",
      ],
    },
  ],
  html: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Chọn nhiều tệp, bấm Mở thư mục hoặc kéo thả thư mục để có danh sách tệp rồi bấm vào tệp cần xem. CSS, ảnh và font đường dẫn tương đối được lấy từ chính các tệp đã mở; liên kết giữa các trang trong bản xem trước không bấm được. Bản sửa chỉ giữ trong bộ nhớ, không ghi xuống đĩa.",
        "Dán hoặc viết HTML ở ô soạn, bản xem trước cập nhật sau khi bạn ngừng gõ. Mở tệp .html từ máy hoặc kéo thả vào ô soạn; tệp chỉ được đọc trong trình duyệt.",
        "Chọn Điện thoại (375 px), Máy tính bảng (768 px) hoặc Máy tính để kiểm tra bố cục responsive và media query.",
        "Dùng Soạn / Chia đôi / Xem để đổi bố cục, Xếp dọc để đặt ô soạn phía trên, và nút mở rộng để xem toàn màn hình.",
        "Sao chép hoặc tải về đúng nội dung HTML bạn đã nhập.",
      ],
    },
    { type: "h2", text: "An toàn và riêng tư" },
    {
      type: "ul",
      items: [
        "Bản xem trước nằm trong khung cách ly (sandbox): không chạy script, không gửi form, không mở cửa sổ mới, không đọc được dữ liệu của trang này.",
        "Ảnh, stylesheet, font và video từ URL ngoài bị chặn theo mặc định vì mỗi tài nguyên khiến trình duyệt gửi request tới máy chủ khác. Chỉ tài nguyên nhúng sẵn (data URI) và CSS trong trang hiển thị được. Bạn có thể bật tài nguyên ngoài khi cần.",
        "Nội dung không được lưu lại đâu cả.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "JavaScript không chạy, nên trang dựa vào script để hiển thị sẽ trống hoặc thiếu phần động.",
        "Liên kết không mở trang khác; neo trong trang (#id) vẫn hoạt động.",
        "Tệp tối đa 5 MB. Với HTML trên 1.000.000 ký tự, bản xem trước chỉ cập nhật khi bấm Cập nhật.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Vì sao trang của tôi không có hiệu ứng JavaScript? Công cụ này chỉ dựng HTML và CSS để giữ an toàn; chạy thử script hãy dùng trình duyệt hoặc trình soạn thảo của bạn.",
    },
  ],
  markdown: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Viết hoặc dán Markdown ở ô soạn và xem kết quả ngay bên cạnh. Trên màn hình nhỏ, dùng nút Soạn/Xem để chuyển.",
        "Hỗ trợ CommonMark và GFM: tiêu đề, danh sách, danh sách việc cần làm, bảng, gạch ngang chữ, đoạn mã có tô màu, trích dẫn, liên kết, chú thích cuối trang.",
        "Mở file .md từ máy hoặc kéo thả vào ô soạn; file được đọc ngay trong trình duyệt, không tải lên đâu cả.",
        "Chọn nhiều file hoặc bấm Mở thư mục để có danh sách tệp bên trái rồi bấm vào tệp cần xem. Ảnh đường dẫn tương đối (PNG, JPEG, GIF, WebP) lấy từ chính các tệp đã mở, và liên kết tới tệp .md khác sẽ chuyển sang tệp đó. Bản sửa chỉ giữ trong bộ nhớ, không ghi xuống đĩa.",
        "Sao chép hoặc tải về Markdown và HTML. HTML xuất ra đã được làm sạch.",
      ],
    },
    { type: "h2", text: "An toàn và riêng tư" },
    {
      type: "ul",
      items: [
        "HTML thô trong tài liệu bị bỏ qua, và mọi nội dung được làm sạch trước khi hiển thị, nên mã độc trong Markdown không chạy được.",
        "Ảnh từ URL ngoài bị chặn theo mặc định vì mỗi ảnh sẽ khiến trình duyệt gửi request tới máy chủ khác. Chỉ ảnh nhúng sẵn (data URI png, jpeg, gif, webp) hiển thị được. Bạn có thể bật tải ảnh ngoài khi cần.",
        "Nội dung không được lưu, trừ khi bạn tự bật tùy chọn nhớ bản nháp trên thiết bị này.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "File mở từ máy tối đa 5 MB và phải là văn bản UTF-8.",
        "Chưa hỗ trợ công thức toán, sơ đồ Mermaid và xuất PDF.",
        "Tài liệu trên khoảng 5.000 ký tự được xử lý trong luồng nền để việc gõ không bị khựng, nên bản xem trước có thể cập nhật chậm hơn một chút sau khi bạn ngừng gõ.",
      ],
    },
  ],
  uuid: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Nhập số lượng từ 1 đến 1000 rồi bấm Tạo UUID.",
        "Bấm Sao chép trên từng dòng để lấy một UUID, hoặc Sao chép tất cả để lấy cả danh sách (mỗi UUID một dòng).",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Công cụ tạo UUID phiên bản 4 bằng Web Crypto của trình duyệt, không dùng Math.random.",
        "Nếu trình duyệt không hỗ trợ Web Crypto, công cụ báo lỗi thay vì tạo giá trị kém an toàn.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "UUID v4 có thể trùng nhau không? Về lý thuyết có, nhưng xác suất cực nhỏ nên thực tế được coi là duy nhất.",
    },
  ],
  timestamp: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Nhập timestamp vào ô bên trái để xem ngày giờ, hoặc nhập ngày giờ vào ô bên phải để lấy timestamp. Gõ ở ô nào thì ô kia cập nhật theo.",
        "Công cụ tự nhận đơn vị (giây, mili-giây, micro-giây, nano-giây) theo độ lớn của số; bạn có thể chọn đơn vị khác nếu nhận sai.",
        "Chọn múi giờ bằng tên IANA, ví dụ Asia/Ho_Chi_Minh. Mặc định là múi giờ của thiết bị.",
        "Bấm Bây giờ để lấy timestamp hiện tại và cập nhật mỗi giây; bấm Tạm dừng hoặc gõ vào ô để dừng.",
        "Mục Hàng loạt đổi nhiều timestamp một lúc (mỗi dòng một giá trị); mục Chênh lệch tính khoảng cách giữa hai thời điểm.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Phạm vi là khoảng ±275.760 năm quanh năm 1970 (giới hạn của Date trong JavaScript). Số nano-giây được giữ chính xác nhưng kết quả hiển thị tới mili-giây.",
        "Ngày giờ không ghi múi giờ được hiểu theo múi giờ đã chọn. Giờ không tồn tại (đồng hồ nhảy tới) được dời tới theo độ dài khoảng nhảy; giờ xảy ra hai lần (đồng hồ lùi lại) lấy lần đầu. Công cụ luôn thông báo khi điều này xảy ra.",
        "Giờ theo múi giờ chỉ hiển thị cho các năm từ 1000 đến 9999.",
        "Dữ liệu được xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Unix timestamp là gì? Là số giây (hoặc mili-giây) tính từ 00:00:00 UTC ngày 1/1/1970, không phụ thuộc múi giờ.",
    },
  ],
  "url-encoder": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Ở chế độ Mã hóa và giải mã, nhập văn bản vào ô bên trái, kết quả hiện ở ô bên phải. Đổi chiều đưa kết quả thành đầu vào mới.",
        "Component mã hóa mọi ký tự đặc biệt, dùng cho giá trị của một tham số. Cả URL giữ nguyên : / ? # & = để URL vẫn dùng được. Form giống Component nhưng khoảng trắng thành dấu +.",
        "Chế độ Phân tích URL tách URL thành scheme, host, cổng, đường dẫn, hash và bảng tham số query. Bạn sửa, thêm, xóa tham số và công cụ dựng lại URL.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Khi giải mã, dấu % không theo sau hai chữ số hex hoặc chuỗi % không phải UTF-8 hợp lệ bị báo lỗi kèm vị trí, công cụ không tự đoán.",
        "Phân tích URL cần URL tuyệt đối (có scheme, ví dụ https://). URL chỉ được đọc như chữ: công cụ không mở và không tải nó.",
        "Tham số query giữ nguyên thứ tự và các khóa trùng nhau; một tham số không có dấu = được hiển thị với giá trị rỗng.",
        "Dữ liệu được xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Khi nào dùng Component, khi nào dùng Cả URL? Dùng Component cho từng giá trị (tên tham số, giá trị tham số); dùng Cả URL khi bạn có sẵn một URL đầy đủ và chỉ muốn mã hóa các ký tự không hợp lệ trong đó.",
    },
  ],
  hash: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Nhập văn bản (băm theo UTF-8) hoặc chọn một tệp; MD5, SHA-1, SHA-256, SHA-384, SHA-512, SHA3-224/256/384/512 và CRC32 được tính cùng lúc (CRC32 chỉ là checksum, không có HMAC).",
        "Bật HMAC và nhập khóa (dạng văn bản hoặc hex) để tính HMAC thay cho hash thường.",
        "Chọn định dạng kết quả: hex thường, HEX hoa hoặc Base64.",
        "Dán một hash vào ô So sánh để biết nó khớp thuật toán nào.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "MD5 và SHA-1 không an toàn cho mục đích bảo mật (có thể tạo đụng độ); chỉ nên dùng để kiểm tra tệp hoặc tương thích hệ thống cũ.",
        "Tệp tối đa 100 MB và được đọc ngay trong trình duyệt. Hash không phải là mã hóa và không dùng để lưu mật khẩu.",
        "SHA cần Web Crypto của trình duyệt (trang HTTPS hoặc localhost). Nếu thiếu, chỉ MD5, SHA-3 và CRC32 chạy được.",
        "Dữ liệu và khóa được xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Vì sao cùng một văn bản cho hash khác nhau ở công cụ khác? Thường do xuống dòng (CRLF và LF khác nhau), khoảng trắng cuối chuỗi hoặc bảng mã khác UTF-8.",
    },
  ],
  regex: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Nhập pattern vào ô trên cùng, chọn cờ ở bên phải, rồi dán văn bản cần thử. Các match được tô ngay trong văn bản, mỗi match có một số thứ tự nhỏ ở đầu.",
        "Danh sách bên phải cho biết vị trí, độ dài và từng nhóm bắt (kể cả nhóm đặt tên). Bấm vào một match để chọn nó trong văn bản.",
        "Mở mục Thay thế để thử chuỗi thay, dùng $1, $& hoặc $<tên>. Không bật cờ g thì chỉ match đầu tiên bị thay.",
        "Mục Mẫu có sẵn nạp pattern cho email, URL, IPv4, UUID và ngày ISO; mục Bảng tra cú pháp liệt kê các ký hiệu thường dùng.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Đây là regex của JavaScript, không phải PCRE hay Python: một số cú pháp như (?i) hoặc nhóm nguyên tử không dùng được.",
        "Pattern chạy trong một luồng riêng và bị dừng sau 1 giây. Thường do lặp lồng nhau như (a+)+ gây backtracking quá mức.",
        "Văn bản thử tối đa 1 MB và danh sách chỉ hiện 1.000 match đầu tiên.",
        "Dữ liệu được xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Vì sao pattern của tôi chạy ở nơi khác mà ở đây báo lỗi? Mỗi ngôn ngữ có cú pháp regex hơi khác nhau; công cụ này dùng đúng engine của trình duyệt nên kết quả khớp với JavaScript.",
    },
  ],
  "data-converter": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Chọn định dạng nguồn và đích trong JSON, YAML, TOML, CSV, rồi dán dữ liệu vào ô bên trái. Kết quả hiện ngay ở ô bên phải.",
        "Nút Đổi chiều đưa kết quả thành dữ liệu nguồn mới và hoán đổi hai định dạng.",
        "Mục Tùy chọn có thụt lề, dấu phân cách CSV, dòng tiêu đề, suy kiểu giá trị và làm phẳng đối tượng lồng nhau.",
        "Sau mỗi lần chuyển, công cụ liệt kê những gì định dạng đích không giữ được, ví dụ comment YAML hoặc kiểu dữ liệu trong CSV.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "TOML cần một bảng ở gốc và không có giá trị null: nếu dữ liệu có null, công cụ báo khóa gây lỗi thay vì xuất sai.",
        "CSV chỉ nhận mảng đối tượng hoặc mảng các mảng. Đối tượng lồng nhau được làm phẳng thành cột kiểu a.b hoặc giữ dưới dạng chuỗi JSON.",
        "YAML nhiều tài liệu chỉ chuyển tài liệu đầu tiên. XML chưa nằm trong công cụ này.",
        "Dữ liệu tối đa 5 MB; trên 200.000 ký tự cần bấm Chuyển đổi để chạy. Mọi thứ xử lý ngay trong trình duyệt.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Vì sao số rất lớn bị đổi? JSON dùng số dấu phẩy động nên số nguyên vượt 2^53 mất độ chính xác. Công cụ sẽ cảnh báo khi phát hiện điều này.",
    },
  ],
  cron: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Nhập biểu thức cron 5 trường (phút, giờ, ngày, tháng, thứ) hoặc bật Có trường giây để dùng 6 trường. Hỗ trợ *, dấu phẩy, khoảng a-b, bước /n, tên tháng và thứ (JAN, MON) và @hourly, @daily, @weekly, @monthly, @yearly.",
        "Công cụ giải thích biểu thức bằng tiếng Việt và liệt kê 10 lần chạy kế tiếp theo múi giờ bạn chọn (mặc định là múi giờ thiết bị).",
        "Mục Trình dựng cho chọn từng trường bằng các lựa chọn Mỗi, Cụ thể, Khoảng, Mỗi N; biểu thức được cập nhật theo.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Khi cả ngày trong tháng và thứ đều bị giới hạn, cron chạy khi trùng một trong hai (quy tắc OR của Vixie cron). Phần giải thích nói rõ điều này.",
        "Chưa hỗ trợ cú pháp Quartz (L, W, #, ?): công cụ báo chưa hỗ trợ thay vì giải thích sai.",
        "Một giờ rơi vào khoảng đồng hồ nhảy tới (DST) được dời tới sau khoảng nhảy; giờ lặp lại khi đồng hồ lùi chỉ chạy một lần. Nếu không có lần chạy nào trong 5 năm tới, công cụ sẽ báo.",
        "Mọi thứ xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Vì sao 0 0 31 2 * không bao giờ chạy? Tháng 2 không có ngày 31, nên không có thời điểm nào khớp.",
    },
  ],
  "string-escape": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Chọn định dạng (JSON, JavaScript, HTML, URL, Unicode, SQL, CSV hoặc Regex) và chiều Escape hoặc Unescape. Kết quả hiện ngay khi gõ.",
        "Đổi chiều lấy kết quả làm đầu vào và lật chiều, tiện để kiểm tra một vòng escape rồi unescape có trả về đúng chuỗi ban đầu không.",
        "JSON và JavaScript: bật Dấu nháy bao ngoài để thêm cặp nháy khi escape, hoặc bỏ cặp nháy khi unescape. JavaScript có ba kiểu nháy: kép, đơn và template.",
        "HTML: mặc định chỉ đổi & < > \" '. Chọn Cả ký tự ngoài ASCII để đổi mọi ký tự ngoài ASCII thành &#x...;. Ký tự surrogate lẻ được thay bằng U+FFFD (&#xFFFD;).",
        "URL: Component mã hóa cả / ? # & =; Cả URL giữ nguyên các ký tự cấu trúc của URL.",
        "Unicode: \\uXXXX (cặp surrogate cho emoji) hoặc \\u{...}; tùy chọn Chỉ ký tự ngoài ASCII giữ nguyên chữ Latin cơ bản.",
        "SQL gấp đôi nháy đơn, CSV gấp đôi nháy kép, Regex thêm \\ trước các ký tự đặc biệt.",
      ],
    },
    { type: "h2", text: "Khi unescape lỗi" },
    {
      type: "p",
      text: "Chuỗi escape sai (\\u thiếu chữ số hex, dấu \\ cuối chuỗi, entity lạ, nháy lẻ…) được báo kèm dòng và cột. Kết quả hợp lệ gần nhất vẫn giữ lại bên phải.",
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "HTML chỉ nhận một bộ entity tên thông dụng; entity số (&#233; hay &#xE9;) nhận đầy đủ.",
        "Regex unescape chỉ bỏ dấu \\ trước ký tự đặc biệt; các chuỗi như \\d hoặc \\n được giữ nguyên.",
        "Mọi thứ xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
  ],
  "list-utilities": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Dán danh sách mỗi dòng một mục vào ô bên trái; kết quả hiện ngay ở ô bên phải, kèm số dòng.",
        "Bật các bước cần dùng. Bước đã bật luôn chạy từ 1 đến 8 theo đúng thứ tự đánh số, bất kể bạn bật trước hay sau: tách, cắt khoảng trắng, bỏ dòng trống, lọc, loại trùng, sắp xếp, tiền tố/hậu tố/đánh số, rồi nối. Dòng “Thứ tự áp dụng” cho biết các bước đang chạy.",
        "Loại trùng giữ lần xuất hiện đầu tiên; có thể chỉ giữ mục xuất hiện đúng một lần, hoặc chỉ hiện các mục bị trùng (mỗi mục một lần).",
        "Sắp xếp có A → Z, Z → A, tự nhiên (file2 trước file10), theo độ dài, ngẫu nhiên (Web Crypto, bấm Trộn lại để trộn lần khác) và đảo ngược.",
        "Phân biệt hoa thường và Bỏ dấu tiếng Việt chỉ ảnh hưởng cách so sánh (lọc, loại trùng, sắp xếp); chữ trong kết quả không bị đổi.",
        "Tách một dòng thành nhiều dòng (ví dụ a, b, c) rồi nối lại thành một dòng bằng dấu bạn chọn.",
        "Dùng kết quả đưa kết quả vào ô nhập để xử lý tiếp.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Regex dùng cú pháp JavaScript. Mẫu quá dài (hơn 200 ký tự) hoặc có nhóm lặp lồng nhau như (a+)+ bị chặn ngay. Lọc regex chạy trong một luồng nền riêng; nếu một mẫu chạy quá 2 giây (ví dụ (a|a)*$ trên dòng dài) thì luồng đó bị dừng hẳn, báo lỗi và giữ kết quả trước đó, trang không bị treo. Khi bật Bỏ dấu tiếng Việt, cả dòng và mẫu regex đều được bỏ dấu (khoảng ký tự có dấu như [à-ỹ] cũng bị bỏ dấu theo, nên hãy tránh dùng chung).",
        "Xuống dòng kiểu Windows (CRLF) được chuẩn hóa thành xuống dòng thường. Một dấu xuống dòng ở cuối không tính là thêm một dòng.",
        "Danh sách rất lớn (từ khoảng 200 000 ký tự) được xử lý ở luồng nền nên ô nhập vẫn gõ được; trong lúc chờ, ô kết quả vẫn hiện kết quả trước đó. Dữ liệu được xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Vì sao “Hà Nội” và “Ha Noi” không bị coi là trùng? Vì mặc định dấu được tính; bật Bỏ dấu tiếng Việt để so sánh bỏ qua dấu.",
    },
  ],
  "case-converter": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Gõ hoặc dán văn bản, công cụ hiện ngay các kiểu: camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, Title Case, Sentence case, dot.case và slug. Mỗi kiểu có nút Sao chép riêng.",
        "Bật Từng dòng riêng để mỗi dòng là một cụm: số dòng và dòng trống được giữ nguyên. Tắt thì cả đoạn là một cụm.",
        "Slug bỏ dấu tiếng Việt và đổi đ thành d, ví dụ Xin chào thế giới thành xin-chao-the-gioi.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Từ được tách theo dấu phân cách, ranh giới chữ hoa/thường và cụm viết tắt (HTTPServerError thành HTTP, Server, Error). Chữ số dính với từ đứng trước nên version2Beta thành version2_beta.",
        "Ký hiệu và dấu câu bị bỏ khi ghép; chuỗi chỉ gồm ký hiệu cho kết quả trống.",
        "Các kiểu khác slug giữ nguyên dấu tiếng Việt. Văn bản được xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Title Case có viết thường các từ nhỏ như of, the không? Không, mọi từ đều được viết hoa chữ đầu để kết quả luôn dự đoán được.",
    },
  ],
  "number-base": [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Nhập một số nguyên; tiền tố 0x, 0b, 0o được nhận tự động, hoặc chọn cơ số đầu vào từ 2 đến 36. Dấu gạch dưới và khoảng trắng được bỏ qua.",
        "Kết quả có nhị phân, bát phân, thập phân, thập lục phân và một cơ số tùy chọn từ 2 đến 36.",
        "Số âm hiện thêm dạng bù hai theo độ rộng 8, 16, 32 hoặc 64 bit. Dải bit hiển thị tới 64 bit, chia nhóm 8.",
        "Tab Đơn vị dung lượng đổi giữa B, KB, MB, GB, TB (hệ 1000) và KiB, MiB, GiB, TiB (hệ 1024).",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Chỉ nhận số nguyên, tối đa 1.000 chữ số. Phép tính dùng BigInt nên không mất độ chính xác với số rất lớn.",
        "Số quá lớn so với độ rộng bù hai đã chọn được báo là không vừa, không bị cắt âm thầm.",
        "Đơn vị dung lượng chỉ nhận số thập phân thường, không dùng ký hiệu khoa học. Mọi thứ xử lý ngay trong trình duyệt.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "1 GB và 1 GiB khác nhau thế nào? 1 GB là 1.000.000.000 byte (hệ 1000), 1 GiB là 1.073.741.824 byte (hệ 1024).",
    },
  ],
  timezone: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Nhập ngày giờ gốc (ví dụ 2026-03-09 14:00 hoặc 09/03/2026 14:00) và chọn múi giờ gốc, hoặc bấm Bây giờ. Mỗi hàng bên dưới là cùng một thời điểm ở một múi giờ khác: giờ địa phương, ngày, độ lệch UTC và viết tắt múi giờ.",
        "Thêm múi giờ bằng ô tìm theo tên thành phố hoặc tên IANA, hoặc bấm các múi giờ gợi ý. Danh sách được nhớ trên thiết bị này; chỉ lưu tên múi giờ, không lưu ngày giờ bạn nhập.",
        "Hàng có dấu +1 ngày hoặc -1 ngày nghĩa là ở đó đã sang ngày khác so với múi giờ gốc. Sao chép từng hàng thành một dòng như “Hà Nội 14:00 (UTC+7)”, hoặc Sao chép tất cả thành đoạn văn bản dán vào lịch, chat; có cả dạng ISO 8601 kèm offset.",
        "Thanh giờ làm việc vẽ giờ hành chính 09:00–18:00 của từng múi giờ trên trục 24 giờ của ngày ở múi giờ gốc, và liệt kê các khung giờ mà mọi múi giờ đều đang trong giờ làm việc để chọn giờ họp.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Chuyển giờ mùa hè (DST) theo dữ liệu múi giờ của trình duyệt. Giờ không tồn tại (đồng hồ nhảy tới) được dời tới sau khoảng nhảy; giờ lặp hai lần (đồng hồ lùi lại) lấy lần đầu. Công cụ báo rõ khi ngày được chọn có chuyển giờ hoặc giờ bị lặp.",
        "Giờ làm việc cố định 09:00–18:00 mỗi ngày, chưa tính cuối tuần, ngày lễ hay giờ nghỉ trưa.",
        "Giờ theo múi giờ chỉ hiển thị cho các năm từ 1000 đến 9999. Dữ liệu được xử lý ngay trong trình duyệt, không gửi đi đâu.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Vì sao có múi giờ lệch 30 hoặc 45 phút? Một số nơi như Ấn Độ (UTC+5:30) hay Nepal (UTC+5:45) chọn độ lệch không tròn giờ; công cụ hiển thị đúng độ lệch đó.",
    },
  ],
  password: [
    { type: "h2", text: "Cách dùng" },
    {
      type: "ul",
      items: [
        "Chọn chế độ Mật khẩu, Passphrase hoặc Chuỗi ngẫu nhiên, chỉnh tùy chọn rồi bấm nút Tạo. Có thể tạo 1 đến 20 giá trị một lần, sao chép từng giá trị hoặc sao chép tất cả.",
        "Mật khẩu dài 8 đến 128 ký tự, chọn nhóm ký tự, có tùy chọn bỏ ký tự dễ nhầm; luôn có ít nhất một ký tự mỗi nhóm đã chọn.",
        "Passphrase ghép 3 đến 10 từ lấy từ EFF Long Wordlist (7.776 từ), mặc định 6 từ nối bằng dấu gạch ngang.",
        "Chuỗi ngẫu nhiên có dạng hex, Base64URL hoặc bộ ký tự tự chọn.",
      ],
    },
    { type: "h2", text: "Giới hạn" },
    {
      type: "ul",
      items: [
        "Giá trị chỉ dùng Web Crypto của trình duyệt và chọn đều bằng rejection sampling. Nếu trình duyệt không có Web Crypto, công cụ báo lỗi chứ không dùng nguồn kém an toàn.",
        "Entropy tính từ độ dài và kích thước bộ ký tự. Nhãn độ mạnh chỉ dựa trên đó, không phải đánh giá an toàn tuyệt đối.",
        "Không có lịch sử, không lưu và không đưa giá trị vào URL: tải lại trang là mất. Danh sách từ EFF theo giấy phép CC BY 3.0 US.",
      ],
    },
    { type: "h2", text: "Câu hỏi thường gặp" },
    {
      type: "p",
      text: "Passphrase hay mật khẩu ngẫu nhiên tốt hơn? Với cùng entropy thì như nhau về độ khó đoán; passphrase dễ nhớ và dễ gõ hơn, mật khẩu ngẫu nhiên ngắn hơn.",
    },
  ],
};

// Notes every tool with the feature shares (privacy of remembered text and of share links).
const DRAFT_NOTE: GuideBlock[] = [
  { type: "h2", text: "Nhớ nội dung đang làm dở" },
  {
    type: "p",
    text: "Mặc định công cụ không lưu gì bạn nhập. Nếu bạn bật “Nhớ nội dung đang làm dở” trong menu màu giao diện (biểu tượng bảng màu), ô nhập của công cụ này được lưu trên chính thiết bị này, tối đa 200 KB, và khôi phục lần mở sau. Nội dung không rời khỏi trình duyệt; trên máy dùng chung hãy để tắt, hoặc bấm “Xóa nội dung đã lưu”. JWT, Mật khẩu và Hash không bao giờ được lưu.",
  },
];
const SHARE_NOTE: GuideBlock[] = [
  { type: "h2", text: "Chia sẻ cài đặt" },
  {
    type: "p",
    text: "Nút “Chia sẻ cài đặt” sao chép một liên kết chỉ mang các tùy chọn đang chọn. Nội dung bạn nhập (văn bản, pattern, khóa, giá trị đã tạo) không bao giờ nằm trong liên kết; người mở liên kết chỉ nhận lại các tùy chọn.",
  },
];
for (const id of [
  "json",
  "xml",
  "html-preview",
  "text-compare",
  "regex",
  "case-converter",
  "list-utilities",
  "string-escape",
  "data-converter",
  "url-encoder",
  "base64",
]) {
  viGuides[id]?.push(...DRAFT_NOTE);
}
for (const id of [
  "timestamp",
  "hash",
  "password",
  "case-converter",
  "list-utilities",
  "string-escape",
  "data-converter",
  "regex",
  "cron",
  "timezone",
  "number-base",
]) {
  viGuides[id]?.push(...SHARE_NOTE);
}

// QR Code Generator: added after the shared notes so it can reuse SHARE_NOTE. It is deliberately not in
// the draft list above (nothing typed here is ever remembered, least of all a Wi-Fi password).
viGuides["qr-code"] = [
  { type: "h2", text: "Cách dùng" },
  {
    type: "ul",
    items: [
      "Chọn loại nội dung: Văn bản, URL, Wi-Fi, Email, Điện thoại hoặc Danh thiếp (vCard), điền các ô; mã QR cập nhật ngay khi bạn gõ.",
      "Mức sửa lỗi L, M, Q, H cho phép mã vẫn đọc được khi bị bẩn hoặc che một phần (khoảng 7%, 15%, 25%, 30%); mức cao làm mã dày hơn. Công cụ tự chọn phiên bản nhỏ nhất (1 đến 40) và kiểu mã hóa ngắn nhất (số, chữ và số, hoặc byte UTF-8).",
      "Tải về dạng SVG (vector) hoặc PNG (chọn 512, 1024 hay 2048 px), hoặc sao chép SVG hay ảnh. Ảnh PNG được vẽ ngay trong trình duyệt.",
      "Có thể đổi màu mã và màu nền, bật hoặc tắt vùng yên lặng 4 module quanh mã.",
    ],
  },
  { type: "h2", text: "Đọc mã QR" },
  {
    type: "ul",
    items: [
      "Chuyển sang Đọc mã, rồi kéo thả ảnh, dán bằng Ctrl+V, bấm Chọn ảnh hoặc bấm Quét bằng camera (trình duyệt sẽ hỏi quyền).",
      "Ảnh PNG, JPEG, WebP hoặc GIF, tối đa 10 MB và 40 triệu điểm ảnh, mỗi ảnh một mã. Ảnh mờ, nghiêng nhiều, mã có logo lớn hoặc mã quá dày chụp nhỏ có thể không đọc được.",
      "Nội dung được tách theo loại (Wi-Fi, Email, Điện thoại, Danh thiếp). Địa chỉ URL chỉ hiện dạng chữ, không tự mở. Mật khẩu Wi-Fi được che cho đến khi bạn bấm Hiện mật khẩu.",
      "Camera tự dừng khi đã đọc được mã, khi chuyển sang Tạo mã, rời trang hoặc ẩn tab. Ảnh, hình camera và nội dung đọc được không tải lên và không lưu.",
    ],
  },
  { type: "h2", text: "Giới hạn" },
  {
    type: "ul",
    items: [
      "Dung lượng tối đa ở phiên bản 40: mức L 2.953 byte, M 2.331, Q 1.663, H 1.273 (chữ có dấu và emoji chiếm nhiều byte hơn một ký tự). Quá dung lượng, công cụ báo kèm mức tối đa thay vì tạo mã sai.",
      "Nên dùng mã tối trên nền sáng. Mã sáng trên nền tối (đảo màu) hoặc màu ít tương phản làm nhiều ứng dụng quét không đọc được; công cụ có cảnh báo nhưng vẫn cho chọn. Khung mã luôn giữ màu nền đã chọn (mặc định trắng) kể cả khi giao diện tối.",
      "Mã được tạo bằng bộ mã hóa QR tự cài đặt, chạy hoàn toàn trong trình duyệt, không gọi dịch vụ ngoài. Hãy quét thử mã bằng điện thoại trước khi in hàng loạt.",
      "Mật khẩu Wi-Fi chỉ nằm trong trang này: không lưu nháp, không đưa vào liên kết chia sẻ. Ai quét được mã Wi-Fi đều đọc được mật khẩu, nên chỉ chia sẻ mã cho người bạn tin.",
    ],
  },
  { type: "h2", text: "Câu hỏi thường gặp" },
  {
    type: "p",
    text: "Vì sao mã quét không ra? Kiểm tra màu (mã tối trên nền sáng), giữ vùng yên lặng, in đủ lớn (mỗi module ít nhất khoảng 0,4 mm) và thử tăng mức sửa lỗi nếu mã bị nhàu hoặc có logo đè lên.",
  },
  ...SHARE_NOTE,
];
