# DevKit — Product Requirements (PRD)

**Tài liệu:** Product Requirements Document
**Phiên bản:** 1.1 (tách từ `DevKit_Requirements_and_Design_System_v1`)
**Trạng thái:** Approved (2026-11-01) — nguồn sự thật cho System Design và UI/UX Design
**Phạm vi:** DevKit v1 — Frontend-only (Feedback Service hoãn sang bản sau, quyết định 2026-11-01)
**Tài liệu liên quan:** [`02_DevKit_Design_System_v1.1.md`](./02_DevKit_Design_System_v1.1.md) (design tokens, component spec, UI/UX workflow)

> PRD này chỉ mô tả **cái gì** cần xây (chức năng, phi chức năng, kiến trúc, kiểm thử, kế hoạch). Mọi quyết định về giao diện, token, component và quy trình thiết kế UI nằm trong Design System.

---

# 1. Tổng quan sản phẩm

## 1.1. Mục tiêu

DevKit là website cung cấp các tiện ích thường dùng trong quá trình phát triển phần mềm. Người dùng truy cập từng công cụ qua URL riêng, nhập dữ liệu, xử lý ngay trên trình duyệt và sao chép hoặc tải kết quả.

- Trải nghiệm đơn giản, nhất quán, tối ưu cho developer.
- Phản hồi nhanh; xử lý dữ liệu trên client.
- Không yêu cầu đăng nhập trong v1.
- Không phụ thuộc backend hoặc database riêng.
- Responsive trên desktop, tablet, mobile.
- Mở rộng thêm tool mà không đổi kiến trúc tổng thể.

## 1.2. Nguyên tắc sản phẩm

1. **Privacy first:** nội dung nhập vào tool được xử lý cục bộ, không gửi lên server (kể cả request ngầm như tải ảnh từ URL trong Markdown — xem 3.10).
2. **Frontend-first:** v1 không có backend/database riêng.
3. **Low operational cost:** ưu tiên static hosting/free tier.
4. **Consistent UX:** mọi tool dùng chung layout, editor, thông báo lỗi và thao tác.
5. **Composable:** mỗi tool là một feature độc lập, tái sử dụng shared components/utilities.
6. **Accessible:** keyboard, focus state, contrast, semantic HTML.
7. **SEO-friendly:** mỗi tool có route, title, description, metadata riêng.

## 1.3. Ngoài phạm vi v1

- Tài khoản, đăng nhập, phân quyền.
- Lưu dữ liệu tool lên cloud / đồng bộ thiết bị.
- Backend/API và database riêng cho DevKit.
- Tính năng AI cần gọi model/API trả phí.
- SQL Formatter nếu không còn thời gian sau P0/P1.

---

# 2. Phạm vi tính năng

## 2.1. Danh sách tools

| Nhóm | Tool | Priority | Phiên bản |
|---|---|---|---|
| Data Tools | JSON Formatter & Validator | P0 | v1 |
| Encoding | JWT Decoder | P0 | v1 |
| Encoding | Base64 Encoder/Decoder | P0 | v1 |
| Generator | UUID Generator | P0 | v1 |
| Data Tools | XML Formatter & Validator | P1 | v1 |
| Writing & Docs | **Markdown Preview** *(mới)* | P1 | v1 |
| Writing & Docs | **Text Compare** *(bổ sung 2026-11-05)* | P1 | v1 |
| Color Tools | Color Picker | P1 | v1 |
| Color Tools | Color Palette Generator | P1 | v1 |
| Color Tools | Color Contrast Checker | P1 | v1 |
| Color Tools | CSS Gradient Generator | P1 | v1 |
| Developer Tools | SQL Formatter | P2 | Nếu còn thời gian |

**Tổng scope:** 11 tools P0/P1 (4 P0 + 7 P1); 12 tools nếu tính SQL Formatter (P2).

> Các tool và tính năng đề xuất thêm sau v1 nằm ở **§13 (Backlog đề xuất, chưa duyệt)**; chúng không thuộc scope và DoD của v1.

## 2.2. Quy chuẩn chung cho mọi tool

Mỗi tool cần có: tên + mô tả ngắn; input area phù hợp; output/preview rõ ràng; nút thao tác chính; copy kết quả; clear/reset; loading state (nếu xử lý bất đồng bộ đáng kể); empty state; error state dễ hiểu; responsive; hướng dẫn ngắn hoặc ví dụ đầu vào.

Không bắt buộc mọi tool phải có đủ hai cột Input/Output; chọn bố cục phù hợp tác vụ và màn hình (chi tiết trong Design System).

---

# 3. Functional Requirements

## 3.1. JSON Formatter & Validator — P0

**Mục tiêu:** format JSON, kiểm tra cú pháp, hiển thị dữ liệu dễ đọc.

**Yêu cầu:**
- Nhập/paste JSON.
- Beautify với indentation 2 hoặc 4 spaces; Minify.
- Validate, hiển thị hợp lệ/không hợp lệ.
- Hiển thị lỗi parse (message, vị trí nếu runtime cung cấp).
- Copy output; Clear input/output.
- Không tự ý sửa hoặc bỏ dữ liệu không hợp lệ.

**Acceptance Criteria:**
- JSON hợp lệ được format đúng, giữ nguyên cấu trúc/giá trị.
- JSON lỗi hiển thị lỗi dễ hiểu, không crash UI.
- Minify tạo JSON hợp lệ, tương đương dữ liệu đầu vào.
- Copy hoạt động; xử lý hoàn toàn trên client.

**Giới hạn cần ghi nhận (bổ sung v1.1):** `JSON.parse` làm mất độ chính xác của số nguyên > 2^53 và gộp key trùng. Nếu muốn "giữ nguyên giá trị" tuyệt đối, cần parser giữ nguyên literal số hoặc hiển thị cảnh báo trong help text.

## 3.2. JWT Decoder — P0

**Mục tiêu:** giải mã header và payload của JWT.

**Yêu cầu:**
- Nhập JWT; decode header + payload; hiển thị claim dạng JSON dễ đọc.
- Nếu có `exp` (và nên có `iat`, `nbf`): hiển thị thời điểm + trạng thái expired/not expired theo giờ thiết bị.
- Copy header, payload hoặc nội dung đã format.
- Báo lỗi khi sai định dạng / Base64URL không hợp lệ.
- Cảnh báo rõ: chỉ decode, **không** xác minh chữ ký, không chứng minh token hợp lệ/an toàn.

**Acceptance Criteria:**
- Decode đúng JWT compact 3 phần phân tách bằng dấu chấm.
- Token sai định dạng có error state.
- Không hiển thị rằng chữ ký đã được xác minh.
- Không gửi token lên server, không ghi vào analytics/log.

## 3.3. Base64 Encoder/Decoder — P0

**Yêu cầu:** chế độ Encode/Decode; hỗ trợ Unicode/UTF-8; validate khi decode; copy; clear; báo lỗi khi Base64 không hợp lệ. *(Bổ sung v1.1: hỗ trợ tùy chọn Base64URL / URL-safe, vì JWT Decoder dùng cùng bộ utility.)*

**Acceptance Criteria:**
- Round-trip giữ nguyên Unicode.
- Decode input lỗi không crash.
- Đổi mode không gây nhầm lẫn input/output.

## 3.4. UUID Generator — P0

**Yêu cầu:** generate một hoặc nhiều UUID v4; chọn số lượng trong giới hạn (đề xuất 1–1000); copy từng item / copy all; generate lại; hiển thị số lượng.

**Acceptance Criteria:**
- Đúng định dạng UUID v4.
- Dùng Web Crypto (`crypto.randomUUID` hoặc `getRandomValues`), không dùng `Math.random()`. Cần fallback/thông báo khi không ở secure context.
- Giới hạn số lượng để không treo UI.
- Copy từng item và copy all hoạt động.

## 3.5. XML Formatter & Validator — P1

**Yêu cầu:** nhập/paste XML; beautify 2/4 spaces; minify; validate; hiển thị parse error; syntax highlighting nếu editor hỗ trợ; copy; download `.xml`; clear.

**Quy tắc xử lý dữ liệu:**
- Không làm mất text node, attribute, namespace, comment, CDATA một cách âm thầm.
- Không tự động sửa XML sai cấu trúc.
- Kiểm thử với namespace, attribute, comment, CDATA, escape, Unicode, processing instruction.
- Nếu serializer đổi quote/thứ tự attribute nhưng không đổi ý nghĩa, ghi nhận trong help text.

**Acceptance Criteria:**
- XML hợp lệ beautify/minify được và parse lại được.
- XML lỗi hiển thị lỗi, không tạo output giả như thành công.
- Không đổi nội dung text/attribute/cấu trúc.
- Download tạo `.xml` đúng nội dung; xử lý trên client.

## 3.6. Color Picker — P1

**Yêu cầu:** chọn màu qua picker UI; nhập HEX; hiển thị/chỉnh RGB, RGBA, HSL; preview realtime; copy từng định dạng; Random Color; Recent Colors (LocalStorage); xóa lịch sử; xử lý input không hợp lệ và alpha rõ ràng.

**Acceptance Criteria:**
- Chuyển đổi HEX/RGB/RGBA/HSL nhất quán trong sai số làm tròn.
- Alpha được giữ khi làm việc với RGBA.
- Recent Colors tồn tại sau reload cùng browser.
- LocalStorage không khả dụng → tool vẫn hoạt động, thông báo không gây gián đoạn.
- Copy đúng định dạng đang chọn.

## 3.7. Color Palette Generator — P1

**Yêu cầu:** chọn/nhập màu gốc; chế độ Monochromatic, Analogous, Complementary, Triadic, Tetradic; chọn số lượng màu; Randomize; preview swatch; copy từng màu / toàn bộ; Export CSS Variables.

**Acceptance Criteria:**
- Mỗi chế độ đúng quy tắc phối màu.
- Màu đầu vào không hợp lệ được validate.
- CSS Variables export hợp lệ.
- Copy từng màu và copy all hoạt động; swatch có label/giá trị rõ.

## 3.8. Color Contrast Checker — P1

**Yêu cầu:** chọn foreground/background; nhập màu theo định dạng hỗ trợ; preview text; **hỗ trợ alpha** (quyết định 2026-11-01: foreground/background có alpha < 1 được trộn thành màu đặc trước khi tính; nền trong suốt mặc định tính trên nền trắng, hiển thị rõ ghi chú và màu hiệu dụng, cho đổi nền giả định); tính Contrast Ratio; đánh giá AA Normal 4.5:1, AA Large 3:1, AAA Normal 7:1, AAA Large 4.5:1; đổi foreground/background; gợi ý màu gần nhất đạt ngưỡng (nếu không làm tăng scope đáng kể).

**Acceptance Criteria:**
- Dùng công thức luminance/contrast của WCAG, không dùng khoảng cách RGB.
- Ratio hiển thị nhất quán, làm tròn hợp lý (xem lưu ý: không làm tròn lên để "đậu" ngưỡng, ví dụ 4.499 không được hiển thị 4.5 và Pass).
- Pass/Fail đúng từng ngưỡng; không chỉ dựa vào màu để truyền đạt trạng thái.
- Copy được foreground/background.

## 3.9. CSS Gradient Generator — P1

**Yêu cầu:** Linear + Radial; thêm/xóa/sửa/reorder color stops; chỉnh màu từng stop; góc cho Linear; shape/position cơ bản cho Radial; preview realtime; generate + copy CSS; vài preset cơ bản.

**Acceptance Criteria:**
- CSS hợp lệ; preview đúng cấu hình.
- Thêm/xóa/reorder stop ổn định.
- Copy trả đúng CSS đang preview; không cần backend.

## 3.10. Markdown Preview — P1 *(tính năng mới v1.1)*

**Mục tiêu:** viết/paste Markdown và xem bản render realtime ngay trên trình duyệt, an toàn và không rò rỉ dữ liệu.

**Yêu cầu chức năng:**
- Editor Markdown (CodeMirror, syntax highlight Markdown) + vùng Preview.
- Hỗ trợ CommonMark + GFM: heading, emphasis, list, task list, table, strikethrough, autolink, blockquote, inline code, fenced code block, horizontal rule, footnote (nếu thư viện hỗ trợ ổn định).
- Syntax highlighting cho fenced code block theo ngôn ngữ (lazy-load, chỉ nạp ngôn ngữ cần thiết).
- Layout: Split (editor | preview) trên desktop; Tabs Edit/Preview trên mobile; tùy chọn ẩn một bên.
- Đồng bộ scroll giữa editor và preview (có thể bật/tắt).
- Preview realtime với debounce hợp lý khi input lớn.
- Mở file `.md`/`.markdown`/`.txt` từ máy (đọc cục bộ bằng File API) và drag & drop vào editor.
- Copy Markdown; Copy HTML (đã sanitize); Download `.md`; Download `.html` (đã sanitize, có thể kèm style cơ bản).
- Thống kê: số từ, ký tự, thời gian đọc ước tính.
- Mục lục (TOC) tự sinh từ heading, click để cuộn tới vị trí trong preview (nên có, không bắt buộc).
- Clear input; có nội dung mẫu (sample) cho empty state.
- Preview có chế độ "Document width" (cột đọc hẹp) để xem gần với kết quả thực tế.

**Quy tắc bảo mật & riêng tư (bắt buộc):**
- HTML sinh ra phải qua sanitizer (ví dụ DOMPurify hoặc rehype-sanitize); không dùng `innerHTML` với dữ liệu chưa sanitize.
- **Raw HTML trong Markdown mặc định bị tắt/được sanitize chặt**; không cho phép `<script>`, event handler, `javascript:` URL, `<iframe>`, `<form>`.
- **Ảnh từ URL bên ngoài mặc định bị chặn** (hiển thị placeholder + nút "Tải ảnh ngoài") vì việc tải ảnh gửi request tới server bên thứ ba, vi phạm nguyên tắc Privacy first. Ảnh `data:` URI được phép.
- Link ngoài mở bằng `target="_blank"` kèm `rel="noopener noreferrer"`.
- Không tự lưu nội dung Markdown vào LocalStorage mặc định. Nếu cung cấp "Nhớ bản nháp trên thiết bị này" thì phải là opt-in, có nút xóa, và ghi rõ trong UI.
- Không ghi nội dung vào console/analytics.

**Acceptance Criteria:**
- Các cú pháp CommonMark/GFM liệt kê ở trên render đúng.
- Input chứa `<script>`, `onerror=`, `javascript:` không thực thi và không xuất hiện trong HTML đã copy/download.
- Với ảnh URL ngoài và cài đặt mặc định: không có network request tới domain ngoài (kiểm chứng bằng DevTools Network).
- Copy Markdown/HTML và Download `.md`/`.html` cho đúng nội dung; download dùng Blob URL và revoke sau khi xong.
- Nội dung lớn (~1 MB) không làm đơ UI khi gõ (debounce/xử lý ngoài đường tương tác chính).
- Layout mobile dùng tab Edit/Preview, không tràn ngang toàn trang.
- Hoạt động hoàn toàn trên client.

**Ngoài phạm vi (Markdown Preview v1):** export PDF, hỗ trợ Mermaid/KaTeX, cộng tác realtime, lưu lên cloud. Có thể xem xét ở bản sau.

## 3.13. HTML Preview — P2 *(bổ sung 2026-12-16)*

**Mục tiêu:** dán/mở HTML và xem kết quả dựng ngay, kèm xem thử ở bề rộng điện thoại (375 px), máy tính bảng (768 px) và máy tính, theo trải nghiệm codeshack.io/html-viewer. UI/UX: `docs/design/html-preview-spec.md`.

**Yêu cầu:** CodeMirror (HTML) + khung xem; Soạn/Chia đôi/Xem, Xếp dọc; mở tệp (≤ 5 MB, UTF-8, kéo thả), mẫu, xóa có hoàn tác, Undo/Redo; Copy HTML, Tải `.html` (nguyên văn input); mở rộng toàn màn hình.

**Bảo mật/riêng tư:** `<iframe sandbox="">` (không script, form, popup, same-origin); CSP trong `srcdoc` chặn mọi request ra ngoài; "Tài nguyên ngoài" tắt sẵn, bật qua xác nhận (chỉ ảnh/CSS/font/media https, không script/frame/fetch). **Không chạy JavaScript** trong v1 (CSP toàn site). Không lưu nội dung.

**Ngoài phạm vi:** lấy HTML từ URL, chia sẻ link, mở tab mới (cùng origin với app), Format HTML.

## 3.12. Text Compare — P1 *(bổ sung 2026-11-05)*

**Mục tiêu:** so sánh hai văn bản thuần theo trải nghiệm của diffchecker.com/text-compare: nhập hai bên, bấm So sánh, xem hai ô canh thẳng hàng, sửa trực tiếp và sai khác tự cập nhật. UI/UX: `docs/design/text-compare-spec.md`.

**Yêu cầu chức năng:**
- Bước Nhập: hai ô (Văn bản gốc, Văn bản đã sửa), Mở tệp (UTF-8, tối đa 25 MB, kéo thả), Mẫu, Xóa, Undo/Redo, Đổi hai bên; `Ctrl/Cmd+Enter` để So sánh.
- Bước Kết quả: Hai cột canh thẳng (cuộn đồng bộ) hoặc Một cột (xen kẽ); tô dòng thêm/xóa/đổi và đoạn chữ khác trong dòng; sửa trực tiếp được (ở Một cột chỉ sửa được văn bản đã sửa).
- Tùy chọn: bỏ qua khoảng trắng, bỏ qua hoa/thường, ẩn dòng giống nhau, xuống dòng, độ chi tiết Tự động/Từ/Ký tự.
- Thanh tóm tắt: số khác biệt (thêm/xóa/đổi), nhảy tới khác biệt trước/sau; Copy từng bên.
- Xuống dòng CRLF/CR được chuẩn hóa nên không tạo khác biệt giả.

**Quy tắc:** xử lý hoàn toàn trên client, không lưu input, không gửi đi đâu. Phụ thuộc mới đã duyệt: `@codemirror/merge`.

**Acceptance Criteria:**
- Hai văn bản giống nhau cho thông báo "giống nhau"; khác nhau cho đúng số khối khác biệt và đúng dòng được tô ở mỗi bên.
- Đổi tùy chọn hoặc sửa văn bản thì kết quả cập nhật mà không cần So sánh lại.
- Văn bản lớn (~20.000 dòng, hàng chục khác biệt) so sánh được trong vài giây, không đơ UI; quá lớn thì báo kết quả gần đúng.
- Layout dưới 1024px mặc định Một cột, không tràn ngang toàn trang ở 320 px; đạt WCAG AA ở sáng và tối.
- Không có request ra ngoài origin.

**Ngoài phạm vi:** lưu/chia sẻ diff, comment, xuất PDF, tóm tắt AI, rule bỏ qua chuỗi tùy ý, merge từng thay đổi (hoãn).

## 3.13. Tùy chỉnh màu giao diện — P1 *(bổ sung 2026-11-05)*

**Mục tiêu:** người dùng chọn một màu để tô các vùng khung của app (nền trang, sidebar và top nav, header của ô, status bar), lưu trên máy, áp dụng không nháy màu và luôn đạt WCAG AA. UI/UX: `docs/design/appearance-spec.md`.

**Yêu cầu chức năng:** nút Giao diện ở top nav mở popover (dialog dưới 640px): chọn 1 trong 7 preset hoặc màu HEX tự do, bật/tắt từng vùng, kiểu Nhạt/Đậm cho sidebar và top nav, Đặt lại. Áp dụng ngay, lưu ở `localStorage`, theo dõi thay đổi giữa các tab.

**Quy tắc:** không đổi màu thân ô, vùng soạn thảo, màu trạng thái và màu nhấn. Chữ và control trên mỗi vùng luôn đạt 4.5:1 / 3:1 ở cả sáng và tối (tự chỉnh, không bao giờ lưu cấu hình chưa đạt). Chỉ lưu màu và lựa chọn, không có nội dung người dùng.

**Acceptance Criteria:** chọn màu thì vùng đổi ngay và còn sau khi tải lại; trang đã lưu màu hiện đúng màu ở lần vẽ đầu; Đặt lại trả về giao diện mặc định; giá trị lạ trong storage bị bỏ qua; axe không lỗi với nhiều cấu hình màu (sáng/tối, Nhạt/Đậm); không tràn ngang ở 320px.

## 3.11. SQL Formatter — P2

**Tối thiểu nếu triển khai:** nhập SQL; format; chọn indentation; copy; clear; dialect selector nếu thư viện hỗ trợ ổn định.

**Acceptance Criteria:** không đổi ý nghĩa câu SQL trong các trường hợp thư viện hỗ trợ; hiển thị lỗi/giới hạn nếu dialect không hỗ trợ; không chặn tiến độ P0/P1.

## 3.14. Nhóm tool mở rộng (N1–N9) — quy ước chung *(đề xuất 2026-12-16, đã duyệt 2026-12-16)*

Chín tool ở §3.15–3.23 là các mục N1–N9 của §13.1. **Đã duyệt để triển khai theo lô, ngoài scope và DoD của v1** (không chặn release v1); UI/UX ở `docs/design/new-tools-spec.md`; thư viện đã chốt: `yaml`, `smol-toml`, danh sách từ EFF Long Wordlist. Quy ước chung:

- Xử lý hoàn toàn trên client, không request ngoài origin, không lưu nội dung nhập vào storage (chỉ lưu tuỳ chọn hiển thị). Không tool nào tự mở, tải hay "thử" một URL do người dùng nhập.
- Kết quả cập nhật ngay khi gõ nếu input nhỏ (dưới 200.000 ký tự); lớn hơn thì cần bấm nút chính và hiện nhãn "Kết quả trước đó" (cùng quy tắc JSON/XML).
- Số ngẫu nhiên chỉ dùng Web Crypto, không dùng `Math.random()`; thiếu Web Crypto thì báo lỗi rõ như §3.4.
- Mỗi tool có route, metadata SEO, mẫu dữ liệu, trạng thái lỗi/rỗng và phần hướng dẫn riêng như các tool hiện có (§5, §8).
- Lô triển khai: **Lô 1** = N1, N2, N3; **Lô 2** = N4, N5, N6; **Lô 3** = N7, N8, N9.

## 3.15. Unix Timestamp — P1 (N1, Lô 1)

**Yêu cầu:**
- *Timestamp → ngày:* nhận số nguyên hoặc thập phân (có dấu âm). Tự nhận đơn vị: |n| < 1e11 giây; < 1e14 mili-giây; < 1e17 micro-giây; còn lại nano-giây; người dùng ghi đè được. Hiển thị: ISO 8601 (UTC), giờ địa phương, múi giờ đã chọn, RFC 2822, và thời điểm tương đối ("3 giờ trước").
- *Ngày → timestamp:* nhập ISO 8601 hoặc `YYYY-MM-DD HH:mm:ss` kèm chọn múi giờ (IANA); xuất giây và mili-giây.
- Nút **Bây giờ** cập nhật mỗi giây, có tạm dừng.
- **Hàng loạt:** dán nhiều dòng (tối đa 5.000) ra bảng; copy cả cột.
- **Chênh lệch:** hai thời điểm → khoảng cách theo ngày/giờ/phút/giây.
- Phạm vi hợp lệ theo `Date` (±8,64e15 ms); nano-giây xử lý bằng `BigInt`. Ngoài phạm vi hoặc không phải số thì báo lỗi nêu nguyên nhân.

**Acceptance Criteria:**
- `0` → `1970-01-01T00:00:00Z`; `1700000000` và `1700000000000` cùng ra `2023-11-14T22:13:20Z`; `2147483648` → `2038-01-19T03:14:08Z`; `-1` hợp lệ.
- `Asia/Ho_Chi_Minh` hiển thị `+07:00`.
- Giờ không tồn tại (nhảy DST) được dời tới theo độ dài khoảng nhảy; giờ trùng (lùi DST) lấy lần xảy ra sớm hơn; cả hai đều được nêu rõ trong thông báo, không âm thầm đoán.
- Đổi đơn vị hoặc múi giờ thì kết quả cập nhật ngay; chuỗi rác không làm crash.

**Ngoài phạm vi:** lịch chọn ngày nhiều tháng, đếm ngược, định dạng tuỳ biến kiểu strftime (hoãn).

## 3.16. URL Encode/Decode & Parser — P1 (N2, Lô 1)

**Yêu cầu:**
- *Encode/Decode* với ba kiểu: **Component** (`encodeURIComponent`), **Cả URL** (`encodeURI`), **Form** (`application/x-www-form-urlencoded`: khoảng trắng ↔ `+`). Decode báo lỗi kèm vị trí khi gặp `%` sai; nhắc khi chuỗi có vẻ bị encode hai lần.
- *Parser:* nhập URL tuyệt đối; tách scheme, user/password, host, port, path, query, hash. Query là bảng key=value **giữ thứ tự và key trùng**, sửa/thêm/xóa được, tự dựng lại URL. URL tương đối thì báo cần dạng tuyệt đối.
- Chuỗi hiển thị dưới dạng **văn bản, không phải link bấm được**, và không bao giờ được tải; user/password hiển thị kèm cảnh báo không nên dán credential thật.

**Acceptance Criteria:**
- `a b&c=d` → Component `a%20b%26c%3Dd`; `xin chào` → `xin%20ch%C3%A0o`; Form: `a b` → `a+b`, decode `a+b` → `a b`.
- Decode `%E0%A4%A` báo lỗi và vị trí; không crash.
- `?a=1&a=2&b=` giữ đủ hai key `a`, thứ tự không đổi, `b` rỗng vẫn hiện.
- Không có request nào phát sinh khi parse URL (kiểm bằng Network).

## 3.17. Hash Generator — P1 (N3, Lô 1)

**Yêu cầu:**
- Thuật toán: MD5, SHA-1, SHA-256, SHA-384, SHA-512. SHA dùng Web Crypto; MD5 dùng cài đặt trong repo hoặc thư viện nhỏ (quyết định ở System Design). Ghi chú rõ MD5 và SHA-1 **không an toàn cho mục đích bảo mật**.
- Đầu vào: văn bản (UTF-8) hoặc tệp (giới hạn đề xuất 100 MB, đọc cục bộ). Hiển thị cùng lúc hash của mọi thuật toán.
- **HMAC** với khoá (văn bản hoặc hex).
- Đầu ra hex (thường/hoa) hoặc Base64; ô **so sánh** với hash người dùng dán, báo khớp/không khớp (không phân biệt hoa thường với hex).

**Acceptance Criteria (vector chuẩn):**
- MD5(`""`) = `d41d8cd98f00b204e9800998ecf8427e`; MD5(`abc`) = `900150983cd24fb0d6963f7d28e17f72`.
- SHA-1(`abc`) = `a9993e364706816aba3e25717850c26c9cd0d89d`.
- SHA-256(`abc`) = `ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad`.
- HMAC-SHA256, khoá `key`, nội dung `The quick brown fox jumps over the lazy dog` = `f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8`.
- Tệp quá giới hạn báo lỗi rõ, giữ nguyên trạng thái trước; Unicode băm theo UTF-8.

## 3.18. Regex Tester — P1 (N4, Lô 2)

**Yêu cầu:**
- Ô pattern + cờ `d g i m s u y`; ô văn bản thử. Tô các match ngay trong văn bản (có số thứ tự, không chỉ dùng màu); danh sách match với vị trí, độ dài, nhóm bắt (kể cả nhóm đặt tên).
- Chế độ **thay thế**: chuỗi thay thế hỗ trợ `$1`, `$&`, `$<tên>`; xem trước kết quả.
- Chạy trong **Web Worker có timeout 1 giây**; quá hạn thì dừng worker và báo có thể do backtracking quá mức. Tối đa 1.000 match và văn bản 1 MB.
- Ghi rõ đây là regex của **JavaScript**, không phải PCRE/Python. Có bảng tra cú pháp nhanh và vài mẫu (email, URL, IPv4, UUID, ngày ISO).
- *Giai đoạn 2 của tool:* giải thích pattern theo từng token.

**Acceptance Criteria:**
- `(\d+)-(?<n>\w+)` trên `12-ab 7-z` ra 2 match với nhóm 1 và nhóm `n` đúng.
- Pattern khớp chuỗi rỗng không gây vòng lặp vô hạn.
- `(a+)+$` trên chuỗi `aaaa…ab` đủ dài bị dừng bởi timeout, UI vẫn phản hồi, không treo tab.
- Pattern sai cú pháp hiện thông báo của engine kèm gợi ý; cờ không hợp lệ bị từ chối.

## 3.19. Data Converter (JSON ↔ YAML / CSV / TOML) — P1 (N5, Lô 2)

**Yêu cầu:**
- Chọn định dạng nguồn và đích trong JSON, YAML, TOML, CSV; một ô nhập, một ô kết quả, có nút Đổi chiều. XML **chưa** nằm trong tool này (XML ↔ JSON thuộc tính năng của XML Formatter, §13.2).
- Tuỳ chọn: thụt lề; CSV: dấu phân cách (`,` `;` Tab `|`), dòng tiêu đề, suy kiểu giá trị (số/boolean/null) khi CSV → JSON, cách xử lý đối tượng lồng nhau khi JSON → CSV (làm phẳng theo đường dẫn hoặc giữ nguyên dạng chuỗi JSON).
- **Báo cáo mất thông tin** sau mỗi lần chuyển: comment YAML bị bỏ, `null` không có trong TOML, mảng không đồng nhất khi sang CSV, số vượt độ chính xác (như §3.1).
- CSV theo RFC 4180: trường có dấu nháy, dấu phân cách và xuống dòng trong trường, BOM, CRLF. TOML gốc phải là bảng (table). Giới hạn đề xuất 5 MB.

**Acceptance Criteria:**
- JSON → YAML → JSON cho kết quả tương đương với mẫu chuẩn (khoá, kiểu, thứ tự mảng).
- CSV có trường `"a,b"` và trường chứa xuống dòng được đọc đúng và xuất lại đúng.
- JSON chứa `null` sang TOML báo lỗi rõ vị trí thay vì xuất sai.
- Input lỗi cú pháp ở định dạng nguồn nêu dòng/cột; giữ kết quả hợp lệ trước đó có nhãn.

## 3.20. Cron Parser — P2 (N6, Lô 2)

**Yêu cầu:**
- Nhận cron 5 trường (phút giờ ngày tháng thứ) và tuỳ chọn 6 trường có giây; hỗ trợ `*`, `,`, `-`, `/`, tên tháng/thứ (JAN, MON), và `@hourly @daily @weekly @monthly @yearly`.
- **Giải thích bằng tiếng Việt**; liệt kê **10 lần chạy kế tiếp** theo múi giờ chọn (mặc định múi giờ thiết bị), kèm thời điểm tương đối.
- **Trình dựng**: chọn từng trường bằng UI, sinh ra biểu thức, và ngược lại.
- Khi cả "ngày trong tháng" và "thứ" đều bị giới hạn thì áp dụng quy tắc OR của Vixie cron và nói rõ trong phần giải thích.
- Không hỗ trợ cú pháp Quartz (`L`, `W`, `#`, `?`) ở bản đầu; gặp thì báo "chưa hỗ trợ" thay vì giải thích sai.

**Acceptance Criteria:**
- `*/15 * * * *` → "Mỗi 15 phút"; `0 9 * * 1-5` → "Lúc 09:00, từ thứ Hai đến thứ Sáu".
- `61 * * * *` báo "phút phải từ 0 đến 59"; thiếu/thừa trường báo số trường đúng.
- `0 0 31 2 *` báo "không có lần chạy nào trong 5 năm tới", không treo.
- Lần chạy kế tiếp đúng qua thời điểm đổi DST ở múi giờ có DST.

## 3.21. Case Converter — P2 (N7, Lô 3)

**Yêu cầu:** chuyển giữa camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, Title Case, Sentence case, dot.case, và **slug** (kebab-case, bỏ dấu tiếng Việt, `đ` → `d`). Có chế độ xử lý từng dòng. Tách từ theo dấu phân cách, ranh giới chữ hoa/thường và cụm viết tắt; chữ số dính với từ đứng trước.

**Acceptance Criteria:**
- `HTTPServerError` → snake `http_server_error`; `hello_world-foo bar` → camel `helloWorldFooBar`; `version2Beta` → snake `version2_beta`.
- `Xin chào thế giới` → slug `xin-chao-the-gioi`.
- Dán 100 dòng ở chế độ từng dòng thì giữ nguyên số dòng; dòng trống giữ nguyên.

## 3.22. Number Base Converter — P2 (N8, Lô 3)

**Yêu cầu:**
- Chuyển nhị phân, bát phân, thập phân, thập lục phân (và cơ số tuỳ ý 2–36) bằng `BigInt`; nhận tiền tố `0x`, `0b`, `0o`; bỏ qua `_` và khoảng trắng; nhóm chữ số khi hiển thị.
- Số âm: hiển thị dạng dấu trừ và dạng bù hai theo độ rộng 8/16/32/64 bit tự chọn. Hiển thị bit cho giá trị tới 64 bit.
- Tab **Đơn vị dung lượng**: B, KB, MB, GB, TB (hệ 1000) và KiB, MiB, GiB, TiB (hệ 1024).
- Chỉ số nguyên (số thực IEEE 754 ngoài phạm vi). Giới hạn 1.000 chữ số.

**Acceptance Criteria:**
- `255` → `0xFF`, `0b11111111`, `0o377`; `-1` ở 8 bit bù hai → `0xFF`; `2^64` xử lý đúng không mất độ chính xác.
- `12G` ở hệ 16 báo chữ số không hợp lệ và vị trí; `0.1` báo "chỉ nhận số nguyên".
- 1 GiB = 1.073.741.824 B; 1 GB = 1.000.000.000 B.

## 3.23. Password & Random String Generator — P2 (N9, Lô 3)

**Yêu cầu:**
- Ba chế độ: **Mật khẩu** (độ dài 8–128, mặc định 20; chữ thường/hoa/số/ký hiệu; loại ký tự dễ nhầm `0O1lI`; bắt buộc có ít nhất một ký tự mỗi nhóm đã chọn), **Passphrase** (3–10 từ, dấu nối, viết hoa, thêm số), **Chuỗi ngẫu nhiên** (hex, Base64URL, hoặc bộ ký tự tuỳ chọn).
- Tạo 1–20 giá trị một lần; copy từng giá trị và copy tất cả; hiển thị **entropy (bit)** và nhãn độ mạnh chỉ dựa trên entropy, kèm lưu ý đây không phải đánh giá an toàn tuyệt đối.
- Chỉ `crypto.getRandomValues`, chọn đều bằng **rejection sampling** (không dùng phép chia lấy dư gây lệch). Không lưu, không có lịch sử.
- Passphrase dùng **EFF Long Wordlist** (7.776 từ) đóng gói cùng trang, chỉ tải khi mở chế độ này; mặc định 6 từ, dấu nối `-`; giấy phép CC BY 3.0 nên phải ghi nguồn trong trang (đã duyệt 2026-12-16).

**Acceptance Criteria:**
- Mọi ký tự thuộc bộ ký tự đã chọn; luôn có đủ mỗi nhóm bắt buộc; độ dài đúng.
- Test với `getRandomValues` giả trả giá trị vượt ngưỡng cho thấy giá trị đó bị loại (không lệch).
- Entropy = độ dài × log2(kích thước bộ ký tự) hiển thị đúng; thiếu Web Crypto thì báo lỗi, không dùng `Math.random()`.
- Tải lại trang không còn mật khẩu nào trong storage hay URL.

## 3.24. String Escape/Unescape — P2 (N12, Lô 4) *(đề xuất 2026-12-17; thực thi theo yêu cầu "đưa vào thực thi luôn" của chủ dự án, UI chưa qua bước duyệt riêng, xem `docs/design/more-tools-spec.md`)*

**Yêu cầu:**
- Hai chiều Escape/Unescape cho **JSON, JavaScript (nháy kép/đơn/template), HTML, URL (component hoặc cả URL), Unicode (`\uXXXX` hoặc `\u{…}`), SQL, CSV, Regex**; tuỳ chọn theo định dạng (dấu nháy bao ngoài, chỉ ký tự ngoài ASCII).
- Unescape lỗi báo tiếng Việt kèm **dòng/cột** (escape thiếu số hex, `\` ở cuối chuỗi, entity lạ, nháy lẻ…), giữ kết quả hợp lệ gần nhất; không throw ra ngoài.
- HTML dùng bảng entity tên tĩnh (Latin-1, Latin mở rộng, ký hiệu thông dụng) và entity số; không dùng DOMParser.
- Tuyến tính với input lớn (1 MB trong vài giây ở mọi định dạng); đổi chiều dùng output làm input.

**Acceptance Criteria:** round-trip escape→unescape đúng với Unicode, emoji (cặp surrogate), ký tự điều khiển, `\u0000`; lỗi nêu đúng vị trí; chia sẻ liên kết chỉ mang định dạng/chiều/tuỳ chọn.

## 3.25. List Utilities — P2 (N13, Lô 4) *(đề xuất 2026-12-17; thực thi theo yêu cầu "đưa vào thực thi luôn" của chủ dự án, UI chưa qua bước duyệt riêng, xem `docs/design/more-tools-spec.md`)*

**Yêu cầu:**
- Danh sách mỗi dòng một mục, **tám bước bật/tắt theo thứ tự cố định** (hiển thị rõ thứ tự): tách, cắt khoảng trắng, bỏ dòng trống, lọc (chứa/không chứa, chuỗi hoặc regex), loại trùng (giữ lần đầu / chỉ mục duy nhất / chỉ mục bị trùng), sắp xếp (A→Z, Z→A, tự nhiên, độ dài, đảo, ngẫu nhiên bằng `crypto.getRandomValues`), tiền tố/hậu tố/đánh số, nối.
- So sánh có tuỳ chọn phân biệt hoa thường và bỏ dấu tiếng Việt; sắp xếp đúng thứ tự tiếng Việt (`Intl.Collator("vi")`).
- **Regex lọc chạy trong Worker có timeout thật** (mẫu thảm hoạ bị dừng và báo lỗi, UI không treo); đầu vào lớn (≥ 200 000 ký tự) cũng xử lý ngoài luồng chính, giữ "Kết quả trước đó" trong lúc chờ.
- Thống kê: số dòng trước/sau, số dòng bỏ (trống, lọc, trùng).

**Acceptance Criteria:** thứ tự áp dụng đúng và cố định; `(a|a)*$` trên dòng dài hết hạn trong vài giây thay vì treo; 200 000 dòng không làm ô nhập mất phản hồi; chia sẻ liên kết chỉ mang công tắc và chế độ, không mang nội dung, chuỗi lọc, tiền tố, hậu tố.

## 3.26. Time Zone Converter — P2 (N14, Lô 4) *(đề xuất 2026-12-17; thực thi theo yêu cầu "đưa vào thực thi luôn" của chủ dự án, UI chưa qua bước duyệt riêng, xem `docs/design/more-tools-spec.md`)*

**Yêu cầu:**
- Một thời điểm gốc (ô ngày giờ + múi giờ nguồn, nút "Bây giờ") so với tối đa 12 múi giờ đích; mỗi hàng có giờ, thứ/ngày, nhãn "+1 ngày/−1 ngày", độ lệch UTC (kể cả +5:30, +5:45), viết tắt thật (nếu có), ISO 8601 có offset.
- **DST:** giờ nhập không tồn tại (mùa xuân) được dời và báo; giờ lặp (mùa thu) lấy lần đầu và báo; ghi chú khi ngày đó múi giờ đổi giờ.
- **Thanh giờ làm việc** 09–18 mỗi múi giờ trên trục 24 giờ và khung họp chung (không xét cuối tuần/ngày lễ, ghi rõ trong hướng dẫn).
- Danh sách múi giờ lưu `localStorage` (tuỳ chọn, không phải nội dung nhập); tái dùng `unix-timestamp/core/timestamp.ts`, không thêm thư viện ngày giờ.
- Sao chép từng hàng ("Hà Nội 14:00 (UTC+7)") hoặc tất cả (văn bản kèm khung họp chung / ISO mỗi dòng).

**Acceptance Criteria:** test ghim UTC cho New York/London/Sydney (xuân, thu, Nam bán cầu), Kolkata, Kathmandu, ngày 23 giờ; liên kết chia sẻ chỉ mang `tz` và `zones`, không mang ngày giờ.

## 3.27. QR Code Generator — P3 (N11, Lô 4) *(đề xuất 2026-12-17; thực thi theo yêu cầu "đưa vào thực thi luôn" của chủ dự án, UI chưa qua bước duyệt riêng, xem `docs/design/more-tools-spec.md`)*

**Yêu cầu:**
- Bộ mã hoá **ISO/IEC 18004 tự cài đặt** (không thêm dependency, không dịch vụ ngoài): chế độ Số/Chữ-số/Byte UTF-8 tự chọn ngắn nhất, phiên bản 1–40 nhỏ nhất đủ chứa, mức sửa lỗi L/M/Q/H, Reed–Solomon, chọn mặt nạ theo penalty. Quá dung lượng thì báo tiếng Việt kèm mức tối đa.
- Hiển thị SVG (một path), vùng yên lặng tuỳ chọn, màu tiền cảnh/nền (cảnh báo khi tương phản dưới 4:1 hoặc đảo màu); tải SVG/PNG (canvas cục bộ), sao chép SVG/ảnh.
- Mẫu có cấu trúc: Văn bản, URL, Wi-Fi (escape `\ ; , : "`), Email, Điện thoại, Danh thiếp.
- **Riêng tư:** mật khẩu Wi-Fi chỉ ở state; không vào bản nháp, liên kết chia sẻ, DOM ẩn hay storage; dòng "nội dung được mã hoá" che mật khẩu và không có nút sao chép cho Wi-Fi. Chia sẻ chỉ mang mức sửa lỗi và cỡ.

**Acceptance Criteria:** khớp vector chuẩn (HELLO WORLD v1-M/Q, bảng format/version info, bảng dung lượng v1–40); round-trip 160 tổ hợp phiên bản × mức ở dung lượng tối đa; v40 mã hoá dưới 200 ms. **Chưa xác nhận bằng đầu đọc thật** (xem §12 và Plan D.12).

**Đọc mã QR (bổ sung, UI chủ dự án duyệt 2026-12-22, gồm cả camera):**
- Chế độ "Tạo mã | Đọc mã" trên thanh công cụ. "Tạo mã" giữ nguyên; dữ liệu đã nhập không mất khi chuyển qua lại.
- Nguồn: ảnh PNG/JPEG/WebP/GIF (kéo thả, dán Ctrl+V, chọn tệp), tối đa 10 MB và 40 triệu điểm ảnh, mỗi ảnh một mã; hoặc camera (chỉ xin quyền khi bấm, chỉ video, ưu tiên camera sau, đổi camera khi có hơn một).
- Giải mã bằng `jsqr` trong Web Worker tạo khi cần (timeout, huỷ, chạy trực tiếp khi không có Worker); thử nhiều cỡ ảnh và cả mã đảo màu; ảnh có nền trong suốt không đọc được trên nền trắng thì thử lại trên nền tối.
- Dữ liệu byte không phải UTF-8 được đọc theo ISO-8859-1 kèm cảnh báo.
- Thả tệp ngoài vùng kéo thả khi đang "Đọc mã" không làm trình duyệt rời trang.
- Kết quả: loại nội dung, các trường đã tách (Wi-Fi, Email, Điện thoại, Danh thiếp), nội dung gốc, "Sao chép".
- **An toàn và riêng tư:** URL chỉ hiện dạng chữ, không tự mở, không có liên kết. Mật khẩu Wi-Fi che mặc định, cả trong nội dung gốc (khi đang che không có nút sao chép nội dung gốc); mật khẩu chỉ được sao chép khi người dùng bấm. Mã Wi-Fi sai chuẩn: che mọi phần không nhận ra (thà che thừa hơn lộ), đuôi mật khẩu có `;` chưa escape được nối vào mật khẩu, và hiện cảnh báo. Xử lý trên máy; không tải lên, không lưu, không vào liên kết chia sẻ. Không nới CSP.

**Acceptance Criteria (đọc mã):**
1. PNG do chính công cụ tạo đọc lại đúng nguyên văn (gồm tiếng Việt) bằng Worker thật.
2. Tệp sai loại, quá 10 MB, quá nhiều điểm ảnh, ảnh hỏng, ảnh không có mã: báo lỗi tiếng Việt riêng.
3. Mật khẩu Wi-Fi không xuất hiện trên trang trước khi bấm "Hiện mật khẩu".
4. Mọi track camera dừng khi: đọc được mã, bấm "Dừng camera", chuyển "Tạo mã", rời trang/unmount, ẩn tab, chọn ảnh; kể cả khi quyền được cấp sau khi đã dừng.
5. Lỗi camera tiếng Việt: từ chối quyền, không có camera, camera đang bận, trình duyệt không hỗ trợ hoặc không phải secure context.
6. Không vi phạm axe WCAG A/AA; không tràn ngang ở 320 px.

---

# 4. Non-functional Requirements

## 4.1. Performance
- Thao tác thông thường phản hồi gần như tức thì.
- Tránh re-render không cần thiết khi nhập liệu; debounce với input lớn.
- Lazy-load editor/library nặng theo route (CodeMirror language packs, highlighter, markdown pipeline).

## 4.2. Security & Privacy
- Không gửi nội dung JSON/XML/JWT/Base64/SQL/Markdown hay dữ liệu màu riêng tư lên server.
- Không ghi input vào analytics, console log, error tracking.
- Không render input người dùng như HTML chưa sanitize.
- JWT Decoder chỉ decode, không verify chữ ký.
- Không dùng `eval` hoặc thực thi nội dung người dùng.
- Download dùng Blob/object URL và revoke sau khi hoàn tất.
- Feedback Service chỉ nhận nội dung feedback + metadata tối thiểu, không đính kèm input/output của tool.
- Áp dụng CSP phù hợp ở static hosting (hạn chế `script-src`, `img-src`, `connect-src`) để hỗ trợ cam kết "không gửi dữ liệu ra ngoài".

## 4.3. Accessibility
- Mọi input/button có label hoặc accessible name.
- Focus state rõ ràng.
- Không dùng màu là phương thức duy nhất truyền đạt trạng thái.
- Contrast text và controls đạt WCAG AA (đã kiểm tra số liệu token trong Design System).
- Thông báo lỗi có text, không chỉ icon/màu.

## 4.4. Responsive
- Desktop: input/output song song khi phù hợp.
- Tablet: layout dọc nếu không đủ chiều rộng.
- Mobile: một cột, controls dễ thao tác, editor không tràn viewport.
- Navigation/sidebar có phương án thu gọn trên màn hình nhỏ.

## 4.4b. Ngôn ngữ & i18n *(bổ sung 2026-11-01)*
- v1 chỉ có giao diện tiếng Việt (`lang="vi"`).
- Kiến trúc sẵn sàng thêm ngôn ngữ: mọi chuỗi UI, nội dung hướng dẫn và metadata tool dùng khóa dịch; số/ngày định dạng qua `Intl`; thêm ngôn ngữ mới không phải sửa logic tool. Việc thêm ngôn ngữ thứ hai (routing, prerender theo locale) nằm ngoài v1.

## 4.5. Browser support
- Chrome, Edge, Firefox, Safari phiên bản hiện đại.
- Clipboard, Web Crypto, LocalStorage, File API cần fallback hoặc thông báo khi không khả dụng.

---

# 5. Information Architecture & Navigation

## 5.1. Điều hướng

- Home / Tools overview
- Data Tools: JSON Formatter, XML Formatter
- Encoding: JWT Decoder, Base64
- Generators: UUID Generator
- **Writing & Docs: Markdown Preview** *(mới)*
- Color Tools: Color Picker, Color Palette, Color Contrast, CSS Gradient
- Developer Tools: SQL Formatter (P2)
- Feedback / About
- 404 page (route không tồn tại, có link về Home).

## 5.2. Routing

| Route | Tool |
|---|---|
| `/tools/json-formatter` | JSON Formatter |
| `/tools/xml-formatter` | XML Formatter |
| `/tools/jwt-decoder` | JWT Decoder |
| `/tools/base64` | Base64 |
| `/tools/uuid-generator` | UUID Generator |
| `/tools/markdown-preview` | **Markdown Preview** *(mới)* |
| `/tools/html-preview` | **HTML Preview** *(mới)* |
| `/tools/color-picker` | Color Picker |
| `/tools/color-palette` | Color Palette |
| `/tools/color-contrast` | Color Contrast |
| `/tools/css-gradient` | CSS Gradient |
| `/tools/sql-formatter` | SQL Formatter (P2, ẩn khỏi nav v1) |

Static hosting cần cấu hình SPA fallback để refresh trực tiếp từng route không bị 404.

## 5.3. Tool page layout
Bố cục tool page (breadcrumb, title, toolbar, workspace, status, help, feedback) được định nghĩa trong Design System §7.

---

# 6. Feedback Service Integration — HOÃN khỏi v1

> **Quyết định 2026-11-01:** Feedback Service sẽ được làm và tích hợp sau. DevKit v1 **không** có form, entry point hay mã gọi Feedback. Nội dung dưới đây giữ làm yêu cầu cho bản tích hợp sau; không thuộc DoD của v1.

**Mục tiêu:** cho phép người dùng gửi góp ý/báo lỗi.

**Yêu cầu:**
- Entry point dễ tìm nhưng không cản trở thao tác chính.
- Form: loại feedback, nội dung, thông tin bổ sung tùy chọn.
- Validate nội dung bắt buộc + giới hạn độ dài.
- Trạng thái submitting / success / error.
- Không tự đính kèm input/output của tool.
- Tích hợp theo contract/API do Feedback Service hiện có cung cấp.

**Giới hạn:**
- Không xây backend/database feedback mới.
- Không giả định endpoint, authentication, payload khi chưa có contract.
- Nếu service chưa sẵn sàng ở local: endpoint cấu hình được (env), hiển thị lỗi phù hợp, **không giả lập gửi thành công**.

**Acceptance Criteria:**
- Mở được form từ giao diện; validate trước khi submit.
- Gửi đúng contract; success chỉ khi service xác nhận.
- Lỗi mạng/service → thông báo + cho thử lại.
- Không gửi tool payload nhạy cảm ngoài ý muốn.

---

# 7. Technical Architecture

## 7.1. Định hướng (đề xuất, ưu tiên dependency đã có trong repo)

- Frontend: React + TypeScript + Vite.
- Styling: Tailwind CSS + semantic CSS variables (tokens trong Design System).
- Routing: React Router hoặc router hiện có.
- Code editor: CodeMirror.
- Color: Culori (chuyển đổi), react-colorful (picker UI).
- XML: DOMParser; serializer/formatter kiểm thử kỹ.
- **Markdown:** pipeline `unified` (remark-parse + remark-gfm + remark-rehype + rehype-sanitize + rehype-stringify) hoặc `markdown-it` + DOMPurify; highlighter lazy-load (shiki hoặc highlight.js subset). Chọn một phương án, tránh cài song song nhiều thư viện.
- LocalStorage: chỉ cho theme, preference, recent colors (và bản nháp Markdown nếu người dùng opt-in).
- Hosting: static (Cloudflare Pages hoặc tương đương).

## 7.2. Cấu trúc thư mục tham khảo

```text
src/
├── app/ (router, providers)
├── components/ (layout, common, forms, editors)
├── features/
│   ├── json-formatter/  xml-formatter/  jwt-decoder/
│   ├── base64/  uuid-generator/  sql-formatter/
│   ├── markdown-preview/
│   └── color-tools/ (color-picker, palette-generator, contrast-checker, gradient-generator, shared)
├── services/feedback/
├── hooks/  lib/  utils/
└── styles/ (tokens.css, globals.css)
```

Không bắt buộc refactor nếu repo đã có convention phù hợp.

## 7.3. Color shared module
Dùng chung: parsing/validation, conversion, normalization, alpha, contrast/luminance, CSS serialization, shared types. Không để mỗi tool tự viết bộ chuyển đổi riêng.

## 7.4. Shared text utilities
Base64URL decode (dùng chung cho JWT + Base64), download-as-file (Blob + revoke), copy-to-clipboard với fallback, sanitize-HTML wrapper (dùng cho Markdown Preview).

## 7.5. Error handling
- Phân biệt validation / processing / unexpected error.
- Không expose stack trace.
- Giữ input khi xử lý thất bại; không xóa output hợp lệ trước đó khi thao tác mới thất bại (trừ khi behavior được xác định rõ).
- Log kỹ thuật không chứa nội dung người dùng.

---

# 8. SEO & Content

Mỗi tool route: title riêng, meta description, H1 duy nhất, hướng dẫn ngắn hữu ích, Open Graph cơ bản, canonical URL nếu cần, không nhồi từ khóa.

Home giải thích DevKit là gì, liệt kê nhóm tool, dẫn tới từng tool.

**Quyết định (2026-11-01): DevKit sẽ public → bắt buộc prerender/SSG từng route.**

Lý do: với SPA (Vite) thuần, metadata đặt qua JS không được crawler mạng xã hội (Facebook, Zalo, Slack, Discord, X) đọc, và Google index chậm/không đảm bảo.

Yêu cầu:
- Lúc build, mỗi route tool + Home + 404 sinh ra file HTML tĩnh (ví dụ `/tools/json-formatter/index.html`) đã chứa sẵn `<title>`, meta description, Open Graph/Twitter Card, canonical, H1 và đoạn hướng dẫn ngắn, không phụ thuộc JS.
- Người dùng thật vẫn nhận SPA (hydrate) bình thường; vẫn là static hosting, không thêm server/backend.
- Có `sitemap.xml` và `robots.txt`; mỗi route có ảnh OG (có thể dùng chung một ảnh mặc định ở v1).
- Phương án kỹ thuật (ví dụ `vite-react-ssg` hoặc plugin prerender dựa trên headless browser) chọn ở Implementation Plan, ưu tiên cách không đổi stack và không phá lazy-load editor.
- Code chạy lúc prerender không được truy cập `window`/`localStorage` ngoài `useEffect` (tránh lỗi build và lệch hydration, nhất là theme và Recent Colors).

Acceptance: `curl` từng route (không chạy JS) trả về HTML có title/description/OG đúng của tool đó; công cụ kiểm tra preview (Facebook Sharing Debugger, v.v.) hiển thị đúng.

---

# 9. Testing Strategy

## 9.1. Functional
Happy path + invalid input từng tool; copy/download; theme + persistence; Feedback success/failure; Unicode và dữ liệu rỗng.

## 9.2. Color
HEX 3/6/8; RGB/RGBA boundary; alpha 0/0.5/1; trắng/đen và luminance gần nhau; contrast đối chiếu ví dụ WCAG; từng harmony mode; gradient nhiều stop.

## 9.3. XML
Đơn giản; nested; attribute + namespace; comment; CDATA; Unicode + entity; empty element; malformed; processing instruction.

## 9.4. Markdown Preview *(mới)*
- Cú pháp: heading 1–6, nested list, task list, table (căn lề), code fence có/không ngôn ngữ, blockquote lồng, link/autolink, ảnh, footnote, strikethrough, escape ký tự.
- Bảo mật: `<script>`, `<img onerror>`, `[x](javascript:...)`, `<iframe>`, `<style>`, SVG nhúng, `data:text/html`.
- Riêng tư: ảnh URL ngoài không phát sinh request mặc định; bật "Tải ảnh ngoài" mới có request.
- Hiệu năng: tài liệu ~1 MB, nhiều code block; gõ liên tục không giật.
- File: mở `.md` UTF-8 (có/không BOM), file rỗng, file quá lớn (đặt giới hạn, ví dụ 5 MB, và báo lỗi rõ).
- Export: `.md`/`.html` tải về đúng nội dung; HTML tải về không chứa phần tử bị chặn.
- Responsive: split trên desktop, tab trên mobile, không tràn ngang.

## 9.5. Responsive & browser
Desktop/tablet/mobile; Chrome/Edge/Firefox/Safari; keyboard + focus; không horizontal overflow ngoài vùng chủ đích cuộn.

## 9.6. Quality gates
Build thành công; TypeScript sạch; lint/test pass; không lỗi console nghiêm trọng; route tải được khi refresh; không secrets trong bundle; không request gửi tool input/output ra ngoài.

---

# 10. Delivery Plan — Week 1

**Phase 0 — UI/UX Design (mới, bắt buộc trước khi code frontend)**
Thực hiện theo *UI/UX Design Workflow* trong Design System §2: dùng skill `frontend-design`, ra design spec cho app shell, tool page template, các tool, rà soát với Design System, **được duyệt rồi mới cập nhật Implementation Plan**.

**Phase 1 — Foundation:** kiểm tra repo/convention; app shell, routing, responsive; tokens + light/dark; shared components + tool page template.

**Phase 2 — P0 tools:** JSON, JWT, Base64, UUID.

**Phase 3 — P1 tools:** XML, **Markdown Preview**, Color Picker, Palette, Contrast, Gradient.

**Phase 4 — Polish:** *(Feedback Service: hoãn)* empty/loading/error/success; SEO metadata; responsive + accessibility pass.

**Phase 5 — Validation & deploy:** functional tests; build/lint/typecheck; smoke test route; deploy static.

**P2:** SQL Formatter chỉ khi P0/P1, testing, deploy đã xong.

> Lưu ý quy mô: thêm Markdown Preview (P1) làm tăng khối lượng Week 1. Nếu bị chặn tiến độ, thứ tự cắt giảm đề xuất: SQL Formatter → các tùy chọn nâng cao của Markdown Preview (TOC, sync scroll, export HTML) → gợi ý màu ở Contrast Checker.

---

# 11. Definition of Done

- [ ] Tất cả tools P0/P1 (11 tool, gồm Markdown Preview và Text Compare) có route riêng và hoạt động đúng.
- [ ] SQL Formatter ghi nhận là P2, không block release.
- [ ] UI/UX design đã được duyệt **trước** khi implement frontend; mọi sai khác so với design đã có lý do và được review.
- [ ] Shared layout và design system nhất quán; không hard-code màu thuộc token.
- [ ] Light/Dark theme hoạt động.
- [ ] Responsive desktop/tablet/mobile.
- [ ] Copy/clear/download hoạt động đúng từng tool.
- [ ] Error/empty/success states được xử lý.
- [ ] Markdown Preview: sanitize đạt các test bảo mật; ảnh ngoài bị chặn mặc định.
- [x] ~~Feedback Service tích hợp theo contract thật~~ — hoãn sang bản sau (2026-11-01), không thuộc DoD v1.
- [ ] Không có backend/database riêng; không gửi dữ liệu tool lên server.
- [ ] SEO metadata cơ bản đầy đủ và có trong HTML prerender của từng route (kiểm bằng `curl`, không cần JS); có sitemap.xml, robots.txt.
- [ ] Build, typecheck, lint, test pass.
- [ ] Deploy được và truy cập trực tiếp từng route.

---

# 12. Implementation Notes for AI Coding Agent

1. Đọc repository, package manifest, routes, components, styles, conventions trước.
2. Đọc **cả** Requirements và Design System; áp dụng *UI/UX Design Workflow* (Design System §2). Không code UI trước khi design được duyệt.
3. Không tự ý đổi stack hoặc refactor diện rộng.
4. Đối chiếu requirement với code hiện tại, nêu assumptions/gaps.
5. Đề xuất Implementation Plan theo phase: file thay đổi, dependency mới, risk, test plan — **cập nhật dựa trên UI/UX design đã duyệt**.
6. Chờ người dùng approve plan trước khi code.
7. Triển khai từng phần, minimal diff.
8. Chạy build, typecheck, lint, test phù hợp.
9. Không tự tạo backend/database/dịch vụ trả phí; không giả định contract của Feedback Service.
10. Báo cáo rõ: đã làm, chưa làm, kết quả kiểm thử, rủi ro còn lại.

**Quy tắc quan trọng:** nếu requirement mâu thuẫn với cấu trúc/behavior hiện tại của repo, dừng ở bước phân tích và nêu lựa chọn; không âm thầm quyết định thay đổi lớn.

---

# 13. Backlog đề xuất mở rộng — *(đề xuất 2026-12-16, chưa duyệt)*

**Trạng thái:** Proposed. Mục này chỉ ghi nhận ý tưởng để chọn việc; **không** thuộc scope hay DoD của v1. Mỗi mục khi được chọn phải được tách thành requirement riêng (mục 3.x), qua *UI/UX Design Workflow* (Design System §2) và được duyệt trước khi code.

**Nguồn:** kiểm kê tính năng hiện có từ code (registry, i18n, dependency) đối chiếu với các bộ công cụ cùng loại (DevToys, CyberChef, IT-Tools, jwt.io, các bộ chuyển đổi timestamp và UUID/ULID).

**Ràng buộc chung cho mọi mục:** xử lý hoàn toàn trên client, không request ngoài origin, không backend (§1.2); mọi tool mới dùng chung layout, editor, thông báo lỗi và đạt WCAG AA; mọi dependency mới phải được duyệt riêng; sinh số ngẫu nhiên bằng Web Crypto, không dùng `Math.random()`.

## 13.1. Tool mới

| # | Tool | Nhóm | Tính năng chính | Lô |
|---|---|---|---|---|
| N1 | **Unix Timestamp** | Developer | Hai chiều timestamp ↔ ngày; tự nhận giây/mili-giây; chọn múi giờ; xuất ISO 8601, RFC 2822; nút "Now" chạy live; dán cả cột để chuyển hàng loạt; tính chênh lệch hai thời điểm | 1 |
| N2 | **URL Encode/Decode + Parser** | Encoding | Encode theo component hoặc cả URL; tách scheme/host/path/query/hash; sửa query dạng bảng key=value; dựng lại URL | 1 |
| N3 | **Hash Generator** | Encoding | MD5, SHA-1/256/384/512; HMAC với secret; hash văn bản và file; so sánh hash. SHA dùng Web Crypto; MD5 cần thư viện nhỏ (cần duyệt) | 1 |
| N4 | **Regex Tester** | Developer | Tô match và capture group; cờ `g i m s u`; chế độ thay thế; giải thích pattern; mẫu có sẵn; timeout chống ReDoS (chạy trong worker) | 2 |
| N5 | **Data Converter (JSON ↔ YAML/CSV/XML/TOML)** | Data | Chuyển đổi qua lại; tuỳ chọn delimiter, header; báo rõ phần mất thông tin khi chuyển. Cần thư viện YAML/TOML (cần duyệt) | 2 |
| N6 | **Cron Parser** | Developer | Giải thích bằng tiếng Việt; 10 lần chạy kế tiếp; cron 5 và 6 trường; chọn múi giờ; trình dựng cron bằng UI | 2 |
| N7 | **Case Converter** | Writing | camelCase, PascalCase, snake_case, kebab-case, CONSTANT_CASE, Title Case, sentence case; xử lý danh sách nhiều dòng | 3 |
| N8 | **Number Base Converter** | Developer | Bin/Oct/Dec/Hex dùng BigInt; xem bit; tuỳ chọn đổi đơn vị byte | 3 |
| N9 | **Password / Random String** | Generator | Độ dài, bộ ký tự, loại ký tự dễ nhầm, passphrase; ước lượng entropy; chỉ dùng `crypto.getRandomValues` | 3 |
| N10 | SQL Formatter | Developer | Đã có trong §3.11 (P2); giữ nguyên | — |
| N11 | Lorem ipsum, QR Code | Generator | QR Code đã làm (§3.27, 2026-12-17); Lorem ipsum vẫn là ý tưởng thấp ưu tiên | — |
| N12 | **String Escape/Unescape** | Developer | §3.24: JSON, JS, HTML, URL, Unicode, SQL, CSV, Regex, hai chiều | 4 |
| N13 | **List Utilities** | Writing | §3.25: tám bước xử lý danh sách, regex trong Worker | 4 |
| N14 | **Time Zone Converter** | Time | §3.26: một thời điểm, nhiều múi giờ, DST, giờ làm việc chung | 4 |

Lô 1 là giá trị cao, chi phí thấp; lô 2 nối với những gì đã có (JWT, JSON); lô 3 là phần còn lại.

## 13.2. Tính năng bổ sung cho tool hiện có

| Tool | Tính năng đề xuất | Ưu tiên đề xuất |
|---|---|---|
| **JSON** | Tự sửa JSON lỗi (comment, dấu phẩy thừa, nháy đơn, JSON5); escape/unescape chuỗi JSON; xuất CSV/YAML từ dạng Bảng; JSON → TypeScript interface; kiểm tra theo JSON Schema; flatten/unflatten; hỗ trợ JSON Lines | Cao |
| **XML** | XML ↔ JSON; truy vấn XPath; dạng Cây; kiểm tra theo XSD | Trung bình |
| **JWT** | **Xác minh chữ ký** (HS256/384/512 bằng secret; RS/ES/PS bằng PEM hoặc JWK, dán JWKS thủ công, không tự tải JWKS từ URL vì sẽ phát sinh request ngoài); **tạo/ký JWT** để test; cảnh báo `alg: none`; chú thích claim chuẩn (`iss`, `sub`, `aud`…); mở payload trong JSON Formatter | Cao |
| **Base64** | File/ảnh ↔ Base64; data URI; xem trước ảnh và tải về; xuất/nhập hex; ngắt dòng 76 ký tự (MIME) | Cao |
| **UUID** | v7 (RFC 9562), v1, v5; ULID, NanoID; tuỳ chọn viết hoa/bỏ gạch ngang/ngoặc nhọn; kiểm tra và phân tích UUID dán vào (đọc timestamp từ v7/ULID); UUID nil/max | Cao |
| **Markdown** | Mermaid, KaTeX, front matter YAML, xuất PDF/in, chèn bảng nhanh (nay đang ở "Ngoài phạm vi" của §3.10; nếu làm phải giữ quy tắc không request ra ngoài) | Trung bình |
| **Text Compare** | Xuất unified diff (`.patch`); copy diff; chấp nhận/bỏ từng hunk (đang hoãn ở §3.12); bỏ qua dòng trống; tiện ích sort/dedupe/trim dòng; báo khác biệt chỉ ở line ending | Trung bình |
| **Color Picker** | Thêm OKLCH, LAB/LCH, HSV/HWB và tên màu CSS (dependency `culori` đã có) | Trung bình |
| **Color Palette** | Xuất Tailwind config, SCSS, JSON/design token; thang shade 50–950 từ một màu; mô phỏng mù màu | Trung bình |
| **Color Contrast** | Thêm APCA bên cạnh WCAG 2.x; kiểm tra hàng loạt nhiều cặp màu; mô phỏng mù màu | Thấp |
| **CSS Gradient** | Conic và repeating gradient; kéo điểm màu trên thanh; dán CSS để chỉnh tiếp; xuất Tailwind; nội suy OKLCH | Thấp |

## 13.3. Tính năng chung

- **Chuyển dữ liệu giữa các tool** ("Mở trong…"): JWT payload → JSON, Base64 giải mã → JSON, timestamp trong JWT → Unix Timestamp. Dữ liệu chỉ truyền trong bộ nhớ phiên, không ghi đĩa mặc định.
- **PWA / dùng offline:** hợp với cam kết "dữ liệu không rời khỏi máy"; cần quyết định cache và cập nhật phiên bản ở bước thiết kế.
- **Yêu thích và gần đây** trên Home và Quick Search (chỉ lưu id tool, không lưu nội dung).
- **Chia sẻ trạng thái qua URL hash** (phần sau `#` không gửi lên server), có giới hạn kích thước và cảnh báo khi dữ liệu nhạy cảm.
- **Bản tiếng Anh:** hiện chỉ có catalog `vi`; kiến trúc i18n đã sẵn sàng thêm locale.

## 13.4. Việc cần xác nhận trước khi chọn

- **HTML Preview** đã được thêm vào PRD (§3.13, P2) và đang được triển khai ở một nhánh làm việc khác; không còn là điểm cần xác nhận. Tool này không thuộc backlog §13.
- Yêu cầu chi tiết của N1–N9 nằm ở §3.14–3.23 (chờ duyệt); UI/UX ở `docs/design/new-tools-spec.md`.
- Ước lượng công sức, dependency mới (MD5, YAML/TOML, cron, Mermaid/KaTeX) và ảnh hưởng tới bundle size/CSP (§4.2) chưa được đánh giá; làm ở bước System Design khi mục được chọn.

---

# Phụ lục A — Kết quả review v1 → v1.1

| # | Phát hiện trong v1 | Xử lý ở v1.1 |
|---|---|---|
| 1 | PRD và Design System trộn trong một file | Tách thành 2 file |
| 2 | Chưa có bước thiết kế UI/UX trước implement; quy trình §13 cho phép code ngay sau duyệt plan | Thêm Phase 0 và UI/UX Design Workflow (Design System §2), cập nhật Implementation Notes + DoD |
| 3 | Chưa có Markdown Preview | Thêm §3.10, route, nav, test, DoD |
| 4 | JSON: "giữ nguyên giá trị" mâu thuẫn với `JSON.parse` (mất độ chính xác số lớn, gộp key trùng) | Ghi nhận giới hạn ở §3.1 |
| 5 | Base64 thiếu Base64URL dù JWT cần | Thêm tùy chọn + shared utility |
| 6 | UUID chưa nêu secure context và giới hạn số lượng cụ thể | Bổ sung §3.4 |
| 7 | Contrast Checker: rủi ro làm tròn khiến 4.499 hiển thị 4.5 và Pass | Bổ sung §3.8 |
| 8 | Token màu: nhiều cặp không đạt AA (chi tiết trong Design System §4.3) dù NFR yêu cầu AA | Điều chỉnh token trong Design System |
| 9 | SPA metadata/SEO có thể không được crawler đọc | Đã chốt: bắt buộc prerender/SSG từng route (§8), vì DevKit public |
| 10 | Thiếu trang 404, SPA fallback khi refresh route | Bổ sung §5 |
| 11 | Thiếu CSP hỗ trợ cam kết privacy | Bổ sung §4.2 |
| 12 | Tổng số tool: 9 P0/P1 | Cập nhật 10 P0/P1 (+ SQL P2 = 11) |
