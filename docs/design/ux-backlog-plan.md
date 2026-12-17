# Kế hoạch xử lý phản hồi "người dùng khó tính"

Nguồn: hai phiên kiểm thử độc lập trên giao diện thật (9 tool mới, 12 tool gốc) và hai vòng QA/review.
Mục tiêu: xử lý hết các ý còn mở, theo thứ tự giá trị/rủi ro, mỗi pha đều qua test, e2e và rà soát độc lập trước khi sang pha sau.

## 0. Hiện trạng

Đã xong (không lặp lại): header 375/768 (cần xem lại, mục A1), ligature, ngày `dd/MM/yyyy`, Cron builder mở sẵn, nhãn Từ/Sang/Thụt lề, Case thêm lower/UPPER/Train/Bỏ dấu, tìm không dấu, lỗi JSON/XML tiếng Việt, UUID sinh sẵn, JWT bỏ Bearer, Base64URL tự nhận, ReDoS query, giới hạn diff, nhóm Thời gian/Lập trình, skip link.

Quyết định đã chốt: giữ hai ô tìm ở trang chủ (khác chức năng); giữ nhãn "Copy" (thuật ngữ chung toàn app) trừ khi bạn muốn đổi toàn bộ ở pha E.

## Quy tắc chung cho mọi pha

- Theo Design System: chỉ dùng token; mọi lệch ghi §12. Mỗi pha thêm test hồi quy trong `review-fixes.test.tsx` hoặc file riêng và cập nhật e2e liên quan.
- Cuối pha: `prettier`, `tsc`, `eslint`, `vitest`, build, `check:seo`, `check:bundle`, Playwright Edge. Pha B, C, D thêm một vòng QA độc lập và `6-review-code`.
- Không commit; không thêm dependency trừ khi ghi rõ bên dưới.

## Pha A. Lỗi bố cục và trạng thái (nhỏ, giá trị cao, 1 phiên)

| # | Việc | Nơi sửa | Nghiệm thu |
|---|------|---------|------------|
| A1 | Kiểm tra lại header ở 375 và 768 sau bản sửa: tên tool không bị cắt ("Base…", "JSON F…"); gộp 3 nút theme + nút bảng màu thành một menu ở dưới `sm` | `AppShell.tsx`, `ThemeSwitcher.tsx`, `AppearanceMenu.tsx` | Chụp 375/768, tên tool hiện đủ hoặc có dấu "…"; e2e 320px và axe vẫn đạt |
| A2 | Banner lỗi không đẩy bố cục (JSON, XML, Base64, Cron, Hash, URL): giữ chỗ cố định hoặc đặt banner dạng overlay ở cuối panel | `ErrorBanner.tsx`, `ToolShell`, các tool | Đo layout shift = 0 khi lỗi bật/tắt (test e2e đo `boundingBox` editor trước/sau) |
| A3 | Huy hiệu "Hợp lệ" trễ so với banner lỗi (JSON, XML): dùng cùng một nguồn trạng thái, bỏ debounce riêng | `DualPaneTool.tsx`, XML | Không bao giờ thấy "Hợp lệ" cùng lúc với banner lỗi |
| A4 | Base64 sau "Đổi chiều" nháy banner lỗi: tính lỗi theo chế độ mới trước khi vẽ | `Base64Tool.tsx` | Không có frame nào hiện lỗi cũ |
| A5 | HTML Preview: nút "Máy tính (vừa khung)" ở chế độ chia đôi kích hoạt media query mobile (khung ~490px). Đặt chiều rộng viewport giả cho iframe (ví dụ 1280 rồi scale) hoặc ghi rõ "rộng bằng khung"; ẩn nút chọn thiết bị trên phone | `html-preview/*` | Chọn "Máy tính" ở chia đôi cho layout desktop |
| A6 | Status bar trống ở Cron, Case, Number Base: điền giá trị hiện tại như Color tools | các tool đó, `ToolShell` | Status bar luôn có nội dung có ích |
| A7 | Cron builder biến mất khi giá trị ngoài dải (phút 65): giữ builder, đánh dấu field lỗi (`aria-invalid`), hiện mọi lỗi chứ không chỉ lỗi đầu | `CronParser.tsx`, `core/cron.ts` | Test nhập 65: builder còn, field đỏ, thông báo nêu rõ dải |
| A8 | Number Base: ô "cơ số khác" im lặng bỏ giá trị ngoài dải: hiện lỗi; thống nhất số chữ thập phân; thêm tiền tố `0b`/`0x` khi sao chép | `NumberBase.tsx`, `core/` | Test cho từng trường hợp |

Ước lượng: 1 ngày làm việc. Rủi ro: A2 chạm nhiều tool, dễ vỡ e2e layout, làm sau cùng của pha.

## Pha B. Khả năng khám phá và nhãn (UI, cần chụp trước/sau)

| # | Việc | Nghiệm thu |
|---|------|------------|
| B1 | JSON Formatter: toolbar icon có nhãn chữ (hoặc nhóm "Sắp xếp / Lọc / Mở hết") ở ≥768px; ở phone gom vào menu "Thêm"; toolbar không chiếm quá 2 hàng ở 1280 | Chụp 1280 và 375, editor còn ≥60% chiều cao |
| B2 | Regex: chú thích chữ cho cờ (g i m s u y d) hiện cạnh chip, không chỉ tooltip | Nhìn thấy nghĩa mà không cần hover |
| B3 | URL: hiện path và fragment đã giải mã; `flag` đơn thành `flag` chứ không `flag=`; khối "URL dựng lại" lên trên bảng tham số; dịch "credential"; nút "Đổi chiều" không dùng kiểu primary | Cập nhật test URL |
| B4 | Hash: tô dòng khớp khi so sánh; ô so sánh đặt ngay dưới ô nhập | Test hành vi khớp |
| B5 | Password: thanh trượt độ dài kèm preset (16, 24, 32, 64); cảnh báo trước "Copy tất cả" khi đang ẩn | Test slider và cảnh báo |
| B6 | Cron: popover preset rộng hơn (tối thiểu 20rem), không bị cắt ở 375 | Chụp 375 |
| B7 | Sidebar: nhóm gập/mở được và nhớ trạng thái (`localStorage`, khóa mới trong `STORAGE_KEYS`); chuyển Case Converter sang "Lập trình"; ghi chú số mục khi tab được đếm | e2e sidebar, a11y `aria-expanded` |
| B8 | Phone: editor rỗng khổng lồ: đặt chiều cao tối thiểu hợp lý, tăng dần theo nội dung | Chụp 375 các tool |

Ước lượng: 1,5 ngày. B7 và B1 là việc lớn nhất.

## Pha C. Hành vi và độ đúng của các tool gốc

| # | Việc | Nghiệm thu |
|---|------|------------|
| C1 | XML: nội dung hỗn hợp (`<name>..</name><![CDATA[..]]><!-- c -->`) tách dòng đều như phần còn lại | Test định dạng mixed content |
| C2 | Markdown Preview: gộp hai banner thông tin thành một; hỗ trợ emoji shortcode `:smile:` (bảng nhỏ nội bộ); công thức toán để Pha E | Test banner và emoji |
| C3 | Text Compare: thống kê +N −M theo dòng (kèm số khối); chế độ "Một cột" hiện số dòng cũ của dòng bị xóa | Test thống kê trên ví dụ có chèn, xóa, đổi |
| C4 | Color Picker: chuẩn hóa chuỗi gõ vào ô HEX khi rời ô (`rgb(...)` thành `#RRGGBBAA`); nhận tên màu CSS | Test parse tên màu và chuẩn hóa |
| C5 | Color Palette: "Tương tự" dùng ±30°; sắp theo hue; thêm thang shade 50–900 và xuất Tailwind/SCSS/JSON | Test số học màu, xuất đúng định dạng |
| C6 | CSS Gradient: báo khi góc/vị trí bị kẹp (hiện ghi chú thay vì im lặng); sửa `generateHarmony` với NaN trả danh sách rỗng | Test kẹp và thông báo |
| C7 | Ctrl+K: xác nhận Enter chọn ngay kết quả đầu khi chưa dùng mũi tên (QA báo chưa chắc) | Test component và e2e |
| C8 | Query JSON: chặn mọi dạng backtrack bằng cách chạy `$regex` trong Worker có timeout (thay bộ lọc nhóm lồng) | Test `(a\|a)+` không treo; không đổi API công khai |

Ước lượng: 1,5 ngày. C8 cần Worker mới và thay đổi `runQuery` thành bất đồng bộ nên ảnh hưởng UI query; để cuối pha, có thể tách riêng.

## Pha D. Tính năng còn thiếu, giá trị cao (mỗi mục độc lập, làm theo thứ tự)

1. **JWT:** tô màu ba đoạn, nút copy từng đoạn, cảnh báo `alg: none`, chú thích claim. Xác minh chữ ký (HS256 với secret nhập tại chỗ, RS256/ES256 với public key) dùng WebCrypto, khóa không rời trình duyệt, không lưu.
2. **UUID:** thêm v7, ULID, NIL; tùy chọn viết hoa, bỏ gạch, ngoặc nhọn; thêm ô kiểm tra UUID hợp lệ và phiên bản.
3. **Base64:** mã hóa/giải mã tệp và ảnh (data URI), xem trước ảnh khi giải mã; giới hạn kích thước và không gửi đi đâu.
4. **Unix Timestamp:** chip múi giờ nhanh (UTC, Hà Nội, các múi hay dùng), "sao chép dạng mã" (JS, Python, SQL, Go).
5. **Hash:** thêm CRC32 và SHA-3 (cần thư viện nhỏ hoặc tự cài; ghi rõ dependency và dung lượng bundle).
6. **JSON:** sửa JSON lỗi tự động (nháy đơn, dấu phẩy thừa, comment, khóa không nháy) có xem trước thay đổi; hiển thị đường dẫn khi bấm node; chuyển JSON sang TypeScript.
7. **XML:** XPath, chuyển XML sang JSON (đã có Data Converter, nên liên kết thay vì làm lại).
8. **Color:** OKLCH, HWB, CMYK; Contrast thêm ngưỡng UI 3:1 và đảo màu nhanh; Gradient thêm conic và nhập CSS có sẵn.
9. **Text Compare:** nhảy giữa các khác biệt bằng phím, chấp nhận từng khối trái/phải.

Ước lượng: 4–6 ngày. Mục 1, 5 có dependency/bundle: kiểm `check:bundle` từng bước. Mục 3 chạm giới hạn bộ nhớ: đặt trần tệp và test.

## Pha E. Chung và dài hơi (cần bạn quyết định trước khi làm)

- Liên kết chia sẻ chỉ mang tùy chọn, không mang dữ liệu nhập (không rò input).
- Lịch sử và "gần đây" chỉ lưu cục bộ, có nút xóa; cần xác nhận phù hợp quy tắc "không gửi input ra ngoài" (lưu cục bộ thì được, nhưng nên mặc định tắt đối với nội dung nhạy cảm như JWT, mật khẩu).
- Công thức toán và sơ đồ Mermaid trong Markdown (thêm dependency lớn: cần quyết định).
- Phím tắt hiện cho từng thao tác; lưu nội dung đang làm dở giữa các lần mở (mặc định tắt cho JWT, Password, Hash).
- Đổi "Copy" thành "Sao chép" toàn app (một lượt, ảnh hưởng nhiều test).

## Thứ tự và cách chạy

A → B → C (C8 tách cuối) → D từng mục → E chỉ khi bạn chốt. Sau mỗi pha: một vòng QA độc lập và một vòng review code; riêng pha B và A chạy thêm phiên "người dùng khó tính" ngắn trên đúng các màn đã sửa. Mỗi pha ghi vào Implementation Plan (D.11, D.12…) và Design System §12 khi có lệch chuẩn.

## Điểm cần bạn quyết

1. Pha E: làm mục nào, bỏ mục nào (đặc biệt Mermaid/toán, lịch sử, lưu nháp).
2. Pha D mục 1 và 5: chấp nhận thêm thư viện cho SHA-3, và gửi khóa JWT chỉ trong trình duyệt.
3. Có đổi "Copy" thành "Sao chép" toàn app không.

## Kết quả Pha E

Làm E1 đến E5; không làm Mermaid/toán và lịch sử nội dung. Chi tiết ở Implementation Plan D.11 và Design System §12.

- E1: "Copy" thành "Sao chép" trong `vi.ts`, hướng dẫn và mọi test truy vấn tên truy cập được (vitest và `tests/e2e`).
- E2: nút "Chia sẻ cài đặt" ở Unix Timestamp, Hash, Password, Case, Data Converter, Regex, Cron, Number Base; tham số whitelist, kiểm hợp lệ khi đọc; `share-settings.test.tsx` chứng minh không rò dữ liệu nhập.
- E3: "Gần đây" (5 id) ở Trang chủ và Ctrl+K, khóa `devkit:v1:recent-tools`, có nút xóa.
- E4: "Nhớ nội dung đang làm dở", tắt mặc định, danh sách cho phép, trần 200.000 ký tự, nút "Xóa nội dung đã lưu"; JWT, Password, Hash không bao giờ lưu.
- E5: `title` và `aria-keyshortcuts` cho nút đã có Ctrl+Enter.
- Rủi ro cần chạy lại e2e: `privacy.qa.spec.ts` (số khóa localStorage ở test màu, nay có thêm `recent-tools`), `new-tools.qa2/qa3`, `states.qa`, `html-preview`, `menu-overflow`, `batch3`, `tools.spec` (đổi tên nút Sao chép; nút Chia sẻ cài đặt mới nằm trong các vòng "bấm mọi nút").

## Kết quả Pha A (shell)

- A1: dưới `sm` ba nút theme nằm trong hộp thoại của nút bảng màu (`AppearanceMenu`), thanh trên chỉ còn nút menu, tên tool, tìm, bảng màu; đã kiểm ở 375, tên tool hiện đủ. e2e `tests/e2e/layout-shell.spec.ts` (375, 768).
- A2: `ToolShell` đặt `notice` ngay dưới vùng làm việc (không còn lớp phủ, vì lớp phủ che nội dung); mọi tool hưởng chung; e2e đo `boundingBox` editor: góc trên-trái và chiều rộng không đổi khi banner hiện, chỉ chiều cao co lại.
- A3: `DualPaneTool` truyền `flagged` cho `DataPane`; huy hiệu không bao giờ "Hợp lệ" khi banner đang nêu ô đó (kể cả lỗi từ thao tác Format/Query).
- B7: nhóm sidebar gập được, nhớ ở khóa `sidebarCollapsedGroups`, `aria-expanded`, bàn phím; thanh icon và lúc đang tìm luôn hiện hết; Case Converter chuyển sang "Lập trình". Test `SidebarNav.test.tsx`.
- B8: ô editor trên phone cao theo nội dung (tối thiểu 14rem, tối đa 70dvh); vùng làm việc tối thiểu 16rem dưới `sm`.
- C7: Enter đã chọn kết quả đầu khi chưa dùng mũi tên (code đúng sẵn); thêm test trong `QuickSearch.test.tsx`.

## Kết quả (tool mới)

Phạm vi: Unix Timestamp, URL, Hash, Password, Number Base, Cron, Regex, Case. Không thêm dependency.

| # | Kết quả |
|---|---------|
| A6 | Status bar có nội dung ở Cron (trống / Hợp lệ + biểu thức / Không hợp lệ + số lỗi), Case (số ký tự, từ, dòng) và Number Base (giá trị thập phân = hex, hoặc "số lượng + đơn vị" ở tab dung lượng). Lựa chọn cơ số và đơn vị được nâng lên component cha để status bar đọc được. |
| A7 | `validateCron` (core/cron.ts) trả mọi trường lỗi. Builder luôn hiện khi đủ số trường; trường sai có `aria-invalid`, viền danger và thông báo dải giá trị; banner liệt kê tất cả lỗi (một lỗi thì giữ nguyên thông điệp cũ). Sửa trong builder thì lỗi tự hết. |
| A8 | Ô "Cơ số khác" dùng `Input` với lỗi "Cơ số phải là số nguyên từ 2 đến 36." thay vì ẩn kết quả. Bảng dung lượng đệm số thập phân cho mọi dòng bằng nhau (`alignDecimals`; dòng nguyên có thêm `,000…`). Tùy chọn "Copy kèm tiền tố 0b, 0o, 0x" (mặc định tắt; dấu trừ đứng trước tiền tố). |
| B2 | Dòng chú thích hiển thị cạnh chip cờ (7 cờ, cờ đang bật đậm), `aria-hidden` vì checkbox đã có nhãn. |
| B3 | Hiện "Đường dẫn (đã giải mã)" và "Hash (đã giải mã)" khi khác bản gốc (escape UTF-8 sai thì giữ nguyên). `flag` đơn được dựng lại là `flag` (`bareKeys` trong `UrlParts`). Khối "URL dựng lại" nằm trên bảng tham số. "credential" đổi thành "thông tin đăng nhập". Nút Đổi chiều dùng kiểu mặc định, không còn primary. |
| B4 | Dòng khớp được tô nền (tint success + vạch trái) và có badge "Khớp" (không chỉ màu). Ô so sánh chuyển lên ngay dưới ô nhập; "Copy tất cả" chuyển sang header bảng Kết quả. |
| B5 | Thanh trượt độ dài (8-128) cùng ô số và preset 16/24/32/64 (`aria-pressed`). Khi đang ẩn giá trị, "Copy tất cả" mở cảnh báo xác nhận ("Vẫn copy tất cả" / "Đóng") thay vì copy ngay. |
| B6 | Mẫu cron dùng `PresetMenu` cục bộ (rộng 20rem, tối đa `100vw - 1.5rem`, hiện cả nhãn lẫn biểu thức). Đo ở 375px: menu 12 -> 332, không tràn ngang. Xem mục "Cần phối hợp". |
| D4 | Hàng chip múi giờ (UTC, Hà Nội, Tokyo, Singapore, London, New York, Los Angeles) và menu "Copy dạng mã" (JavaScript, Python, SQL PostgreSQL, SQL MySQL, Go) ở header bảng Kết quả; mã luôn theo UTC (`codeSnippet`). |
| D5 | CRC32 và SHA3-224/256/384/512 tự cài, không thêm thư viện: `core/keccak.ts` (Keccak-f[1600] dùng hai từ 32 bit, hằng số vòng sinh từ định nghĩa), `core/crc32.ts`. HMAC-SHA3 theo RFC 2104 với block = rate (144/136/104/72). CRC32 không có HMAC: dòng báo "CRC32 là checksum, không có HMAC." và các thuật toán khác vẫn tính. SHA-3 và CRC32 chạy theo lát 4 MB có tiến độ như MD5. Bundle: chỉ thêm khoảng vài KB mã vào chunk của tool Hash. |

### Test thêm

- `hash-generator/core/sha3-crc32.test.ts`: known-answer FIPS 202, đối chiếu `node:crypto` quanh các biên block và dữ liệu ngẫu nhiên, hash chia lát, CRC32 `cbf43926`, HMAC-SHA3 (khóa ngắn, bằng và dài hơn block), CRC32 + HMAC.
- `cron-parser/core/validate.test.ts`, và các khối bổ sung trong `number-base/core/base.test.ts`, `unix-timestamp/core/timestamp.test.ts`, `url-encoder/core/url.test.ts`.
- `ux-backlog-new-tools.test.tsx` (21 test giao diện): A6, A7, A8, B2, B3, B4, B5, B6, D4.
- Sửa test cũ cho hành vi mới: `tools-ui.qa.test.tsx` (chuỗi "thông tin đăng nhập"; ví dụ không khớp đổi `deadbeef` thành `dead` vì 8 ký tự hex giờ khớp độ dài CRC32), `batch1-tools.test.tsx`, `batch3-tools.test.tsx` (số thập phân đệm), `digest.test.ts` và `digest.qa.test.ts` (bỏ qua CRC32 khi có khóa HMAC).

### Cần phối hợp

- `MenuButton` dùng `min-w-48` và không cho đổi bề rộng; chưa sửa vì là component dùng chung, nên Cron có `PresetMenu` riêng. Nếu muốn gộp: thêm prop `menuClassName` vào `MenuButton` rồi xóa `PresetMenu.tsx`.
- Design System §12: không có sai khác so với token.

## Kết quả (viết, so sánh, màu)

Phạm vi: `html-preview`, `markdown-preview`, `text-compare`, `color-tools`, `components/editors/DiffEditor*`. Không thêm dependency.

| # | Kết quả |
|---|---------|
| A5 | Thiết bị "Máy tính" bố cục ở 1280 px (`DESKTOP_VIRTUAL_WIDTH`) rồi thu bằng `transform: scale` cho vừa khung (đo bằng `ResizeObserver`; khung rộng hơn 1280 thì không thu). Nhãn đổi thành "Máy tính (1280 px, thu vừa khung)". Trên phone ẩn nhóm nút thiết bị (khung dùng chiều rộng màn hình). Khi chưa bật "Tải tài nguyên ngoài", hiện ghi chú "Có N tài nguyên ngoài ... đang bị chặn" (`countExternalResources`: img/source/video/audio/link/`url()`). Đã đo ở khung 362 px: scale 0.283, iframe 1280 px. |
| C2 | Hai banner (riêng tư và "HTML thô đã bị bỏ qua") gộp thành một `Notice`; nút "Đã hiểu" chỉ ẩn phần riêng tư, dòng HTML thô vẫn hiện khi cần. Emoji `:smile:` với bảng nội bộ hơn 150 tên (`core/emoji.ts`, không chạm code span/block, không đổi `10:30:15`). Toán `$..$`, `$$..$$`: **không dùng KaTeX/Mermaid** vì cần thêm dependency lớn (KaTeX khoảng 270 KB JS cộng font và CSS, Mermaid vài trăm KB đến hơn 1 MB) và chưa có sẵn trong `node_modules`; thay bằng bộ chuyển TeX sang Unicode tự viết (`core/math.ts`: chữ Hy Lạp, toán tử, `\frac`, `\sqrt`, chỉ số trên/dưới, `\text`). Giá tiền như `$5 và $10` không bị coi là toán. Không vẽ được công thức phức tạp (ma trận, căn bậc cao, tích phân nhiều cận); phần chưa hỗ trợ giữ nguyên chữ gõ. Mermaid bỏ qua; nếu sau này duyệt thêm thư viện thì cần `import()` động và đo lại `check:bundle`. Không tải gì từ CDN. |
| C3 | Thống kê `+N −M dòng` (thêm chút nhãn đọc màn hình "thêm N dòng, xóa M dòng") cùng huy hiệu số khối. Mỗi dòng trong khối đổi tính một `-` và một `+` như `git diff --shortstat` (`lineStats`, `countLines`). Chế độ "Một cột": dòng bị xóa hiện số dòng cũ (thuộc tính `data-old-line` đặt theo vị trí widget, hiển thị bằng CSS `::before`); đã kiểm trên trình duyệt thật. |
| D9 | `F7` / `Shift+F7` nhảy khác biệt sau/trước (cả khi con trỏ đang ở trong ô soạn; phím tắt hiển thị cạnh hai nút mũi tên). "Sao chép khối khác biệt": Tắt / Trái → phải / Phải → trái. Hai cột dùng `revertControls` của `@codemirror/merge`, một cột dùng nút "Giữ bản sửa" / "Về bản gốc". Nút có nhãn tiếng Việt. Không dùng Alt+mũi tên vì trùng "quay lại" của trình duyệt và lệnh di chuyển dòng của CodeMirror. Đổi chế độ chép sẽ dựng lại trình soạn (mất lịch sử hoàn tác, giống các nút gạt khác). |
| C4 | Gõ `rgb(255 99 71 / 50%)` vào ô HEX, rời ô thì thành `#FF634780` (ô trở về giá trị chuẩn, đã có test). Nhận 148 tên màu CSS (không phân biệt hoa thường, thêm `transparent`), bảng `core/names.ts`, tra bằng `Object.hasOwn` nên `constructor`/`__proto__` bị từ chối. Thông báo lỗi nhắc tên màu. |
| C5 | "Tương tự" là gốc ±30°, ±60°... xếp theo hue tăng dần (gốc nằm giữa, không còn đứng đầu). Thang shade 50 đến 900 trong OKLCH (500 là màu gốc; sáng thì giảm chroma; ép vào sRGB bằng cách giảm chroma). Xuất Tailwind (config), Tailwind v4 (`@theme`), SCSS, CSS variables, JSON, có ô "Tên màu". |
| C6 | Góc và vị trí điểm màu bị kẹp thì hiện ghi chú vàng (`role=status`) ngay dưới ô. `generateHarmony(NaN)` (và Infinity) giờ trả số màu tối thiểu thay vì danh sách rỗng. Thêm conic gradient (góc bắt đầu và vị trí tâm) và ô "Nhập CSS có sẵn" (`parseGradientCss`: góc deg/turn/rad/grad, `to right bottom`, circle/ellipse + `at top left`, `from 30deg at ...`, tên màu, bỏ `background:` và `;`, điểm không có vị trí được rải đều). Không hỗ trợ `repeating-*`, kích thước `closest-side`, đơn vị px và hơn 10 điểm: báo lỗi tiếng Việt. |
| D8 | Color Picker thêm HWB, OKLCH, CMYK (chỉ đọc, có nút Copy; CMYK là công thức nhanh từ RGB, không ICC). Contrast thêm dòng "Thành phần giao diện và đồ họa (3,00 : 1)" (WCAG 1.4.11, hằng `UI_COMPONENT_RATIO`, không đổi `THRESHOLDS` nên các test cũ giữ nguyên) và nút "Đổi màu chữ và màu nền" ngay giữa hai ô chọn màu (nút "Đổi chỗ" trên toolbar vẫn còn). |

### Test thêm

- `color-tools/shared/color-core/color-core.ux.test.ts`, `color-tools/color-tools.ux.test.tsx` (tên màu, chuẩn hóa khi blur, HWB/OKLCH/CMYK, shade, xuất 5 định dạng, NaN, ghi chú kẹp, conic, nhập CSS, lỗi nhập, đảo màu, dòng 3:1).
- `markdown-preview/core/pipeline.ux.test.ts`, `markdown-preview/MarkdownPreview.ux.test.tsx` (emoji, toán, giá tiền, code span, đầu vào độc hại, banner gộp).
- `html-preview/HtmlFrame.ux.test.tsx` (scale ảo, thiết bị cố định, đếm tài nguyên ngoài, ghi chú bị chặn).
- `text-compare/core/diff.test.ts` (`lineStats`, `countLines`), `TextCompare.test.tsx` (thống kê +N −M, F7, chế độ chép khối).
- Sửa test cũ có lý do: `parseColor("red")` không còn bị từ chối (đổi thành `notacolor`); `it.fails` của `generateHarmony(NaN)` thành `it`; thứ tự "Tương tự"; bốn test đếm ô Copy và danh sách Copy của Color Picker; `TextCompare.test.tsx` (báo cáo có thêm hai trường dòng); e2e `html-preview.spec.ts` đổi tên nút "Máy tính".

### Cần phối hợp / chưa làm

- Mermaid và toán đầy đủ (KaTeX): chờ quyết định thêm dependency (xem C2).
- `check:bundle` và Playwright chưa chạy theo yêu cầu (chỉ chạy vitest các file liên quan).
- `Data Converter` không có việc trong lượt này.

## Kết quả (tool gốc dữ liệu/mã hóa)

Phạm vi: JSON Formatter, XML Formatter, JWT, Base64, UUID. Mọi thay đổi đã qua vitest các file liên quan, `tsc`, `eslint`; chưa chạy Playwright, build và `check:bundle`.

| # | Trạng thái | Nội dung |
|---|-----------|----------|
| A4 | Xong | `Base64Tool`: văn bản debounce chỉ có giá trị với đúng chế độ và bảng chữ cái lúc gõ; sau "Đổi chiều" dùng ngay văn bản hiện tại nên không còn khung nào ghép chữ cũ với chế độ mới. Test dùng `MutationObserver` bắt mọi khung có `alert`. |
| B1 | Xong | `ToolbarButton` và `DataToolbar` (chữ từ 768px, menu "Thêm" dưới 768px) đã gắn vào `DataPane`; XML không truyền `tree`, `sort`, `filter`, `search`. |
| C1 | Xong | XML: phần tử có con là phần tử cùng CDATA/chú thích tách dòng đều (`isElementOnly` coi CDATA cạnh phần tử là một dòng; phần tử chỉ có CDATA hoặc có chữ xen kẽ giữ nguyên). Kiểm tra tương đương tài liệu đổi theo. |
| C8 | Xong | Query có `$regex`, `/`, hoặc dấu `\` chạy trong Worker (`queryRunner.ts`), timeout 2 s, mỗi lần gọi một worker riêng nên hai ô không hủy lẫn nhau; `DataPane` truyền `AbortSignal` để lần chạy bị thay thế hoặc ô bị đóng dừng worker ngay. Không có Worker thì chạy trực tiếp. Bộ lọc nhóm lặp lồng nhau giữ làm kiểm tra nhanh. |
| D1 | Xong | JWT: tô 3 đoạn kèm chấm và chữ, copy từng đoạn (Base64URL), cảnh báo `alg: none`, giải thích 7 claim chuẩn, xác minh chữ ký HS/RS/PS/ES bằng WebCrypto (secret hoặc khóa công khai PEM/JWK/JWKS gõ tại chỗ). Giao diện nêu rõ chỉ kiểm tra chữ ký khớp khóa, không kiểm tra iss, aud, hạn. Test vector: jwt.io HS256, RFC 7515 A.1, cặp khóa sinh bằng WebCrypto cho RS256/ES256/PS256/ES384. |
| D2 | Xong | UUID v4/v7/ULID/NIL, viết hoa/bỏ gạch/ngoặc nhọn, ô kiểm tra (phiên bản, biến thể, thời điểm trong v7 và ULID). Giữ một mã sẵn khi mở trang. v7 và ULID tăng đơn điệu trong một lượt. |
| D3 | Xong | Base64: tab "Tệp / ảnh", mã hóa tệp (Base64 hoặc data URI, tải .txt), giải mã ra tệp kèm xem trước ảnh và tải xuống. Trần 10 MB (`MAX_FILE_BYTES`), không gửi đi đâu. |
| D6 | Xong | Sửa JSON lỗi (`repair.ts`, tuyến tính, chỉ quét tới 400.000 ký tự, chỉ đề xuất khi sau sửa là JSON hợp lệ, chỉ áp dụng khi bấm), JSON sang TypeScript (`typescript.ts`); đã gắn qua `extraNotice` và `setText`. |
| D7 | Xong | XML: nút XPath (`document.evaluate`, tối đa 200 kết quả hiển thị, báo tổng) và liên kết "Chuyển XML sang JSON" sang Data Converter (không mang dữ liệu qua URL). |
