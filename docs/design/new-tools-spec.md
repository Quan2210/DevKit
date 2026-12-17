# Nhóm tool mở rộng N1–N9 — UI/UX spec (bước 1–4, ĐÃ DUYỆT 2026-12-16)

> Ghi chú duyệt: Q2 (`yaml`), Q3 (`smol-toml`), Q6 (EFF Long Wordlist) đã được chốt cùng ngày ở §15; các mục còn lại làm theo đề xuất. Không còn quyết định mở nào chặn Lô 2 và Lô 3.

**Ngày:** 2026-12-16
**Nguồn:** PRD §3.14–3.23 (chờ duyệt), Design System v1.1 (token cố định), `ui-direction.md`, `layouts.md`, `components.md`, `text-compare-spec.md` (mẫu)
**Skill:** `frontend-design`, trong khuôn khổ Design System §11: token, font, spacing, radius **không đổi**; spec này chỉ quyết định bố cục, phân cấp, trạng thái, tương tác, microcopy.

**Chín tool:** N1 Unix Timestamp · N2 URL Encode/Decode & Parser · N3 Hash Generator · N4 Regex Tester · N5 Data Converter · N6 Cron Parser · N7 Case Converter · N8 Number Base Converter · N9 Password & Random String.

**Ngoài phạm vi (cố ý):** lưu lịch sử/kết quả, chia sẻ link, tự tải URL người dùng nhập, tính năng cần máy chủ, "mở trong tool khác" (§13.3 PRD, làm riêng sau).

---

# 1. Design plan (lượt 1)

## 1.1. Brief ngắn

| | |
|---|---|
| **Người dùng** | Developer đang debug dở: có một giá trị (timestamp, chuỗi encode, hash, regex, cron…) cần hiểu hoặc đổi dạng trong vài giây |
| **Việc chính** | Dán/gõ → kết quả hiện ngay → copy. Gần như không có bước "bấm chạy" |
| **Khác với tool hiện có** | JSON/XML là *soạn thảo văn bản dài*. Nhóm này là *giá trị ngắn, nhiều cách nhìn*: một đầu vào, nhiều kết quả song song |

Hệ quả: ngoài mẫu hai ô Input | Output (đã có), cần thêm **mẫu "một đầu vào, nhiều dòng kết quả"**, nên quét mắt rất nhanh và copy từng dòng.

## 1.2. Color, type, layout, nguyên tắc

- **Color:** chỉ token đã duyệt (`bg`, `surface`, `surface-muted`, `text`, `text-muted`, `primary`, `success/warning/danger/info` và `-fg`). Không thêm màu. Màu trạng thái luôn đi kèm chữ/icon.
- **Type:** Inter cho nhãn và thân; JetBrains Mono **chỉ cho dữ liệu** (timestamp, hash, regex, cron, mật khẩu, giá trị cơ số). `tabular-nums` ở mọi số có thể thay đổi liên tục (timestamp live, đếm match, entropy).
- **Layout:** ba kiểu khung, tái dùng tối đa (xem §2).
- **Nguyên tắc:** (1) kết quả hiện ngay khi gõ, nút chính chỉ là đường dự phòng; (2) mỗi giá trị ra là một hàng có nhãn + giá trị mono + Copy, vị trí cố định; (3) mọi tự đoán của tool (đơn vị timestamp, kiểu encode, định dạng đầu vào) **hiện ra thành một chip đổi được**, không đoán ngầm; (4) lỗi nêu nguyên nhân + vị trí.

## 1.3. Review so với "mặc định" (và chỉnh sửa)

| Mặc định hay gặp | Plan ban đầu có rơi vào không? | Xử lý |
|---|---|---|
| Lưới card đồng nhất cho kết quả | Ban đầu định xếp kết quả thành card | **Đổi:** bảng hàng (nhãn, giá trị, Copy) phân tách bằng đường kẻ mảnh, giống `ToolList` ở Home |
| Hàng loạt tab cho các chế độ | Hash/Password có nhiều chế độ | **Đổi:** dùng `Segmented` chỉ khi chế độ đổi *cấu trúc* màn hình (Password/Passphrase/Chuỗi); lựa chọn nhỏ là select/checkbox |
| Gradient, bóng, trang trí | Không | Giữ: viền 1px, bóng chỉ cho popover/menu |
| Nhãn ALL-CAPS, eyebrow, mono cho nhãn UI | Không | Giữ: sentence case, mono chỉ cho dữ liệu |
| Hero/số lớn trang trí | Timestamp dễ thành "đồng hồ lớn" | **Đổi:** không có đồng hồ lớn; "Bây giờ" là một hàng như mọi hàng khác, chỉ có nút tạm dừng |
| Giải thích bằng đoạn văn dài | Cron, Regex | **Đổi:** giải thích theo từng token/trường, nằm ngay cạnh phần được giải thích |

**Điểm nhấn duy nhất của nhóm này:** *tô match trong văn bản thử của Regex Tester* (§7) và *dòng "10 lần chạy kế tiếp" của Cron* (§9): hai chỗ mà màu/vị trí mang thông tin thật. Mọi tool còn lại giữ yên lặng. Chỉ báo "Xử lý trên thiết bị" (`DeviceStatus`) vẫn là điểm nhấn thương hiệu chung, không đổi.

---

# 2. Ba kiểu khung dùng chung

| Kiểu | Dùng cho | Cấu trúc |
|---|---|---|
| **A. Ô nhập → bảng giá trị** | N1 Timestamp, N2 Parser, N3 Hash, N8 Number Base | Một vùng nhập (trên hoặc trái) + danh sách `ValueRow` bên dưới/phải |
| **B. Input \| Output** | N2 Encode/Decode, N5 Data Converter, N7 Case Converter | `SplitWorkspace` hai ô như JSON/Base64; nhãn hai ô đổi theo chế độ |
| **C. Điều khiển → danh sách tạo ra** | N9 Password, N6 Cron (phần dựng) | Bảng điều khiển + danh sách kết quả có Copy từng dòng, giống UUID |
| **D. Phân tích có tô trong chính văn bản** | N4 Regex | Pattern + văn bản thử có lớp tô + danh sách match |

Mọi tool dùng `ToolShell` (breadcrumb, H1, mô tả, toolbar, workspace, status bar, hướng dẫn) và có `DeviceStatus` ở status bar.

## 2.1. Quy tắc chung cho cả chín tool

| Tình huống | Hành vi |
|---|---|
| Tự chạy khi gõ | Có (debounce 150 ms) nếu input < 200.000 ký tự; lớn hơn → nút chính + nhãn "Kết quả trước đó" |
| Nút chính | Chỉ có ở tool cần hành động tạo ra (Tạo mật khẩu) hoặc input lớn; `Ctrl/Cmd+Enter` chạy lại |
| Copy | `CopyButton` đổi nhãn "Đã copy" 1,5 s; mỗi `ValueRow` có Copy riêng; tool có nhiều hàng có thêm "Copy tất cả" |
| Xóa | `UndoBar` 6 s, không hộp thoại xác nhận |
| Lỗi nhập | `ErrorBanner` giữa toolbar và workspace; kết quả hợp lệ trước đó giữ lại, có nhãn "Kết quả trước đó" |
| Rỗng | Placeholder + nút **Mẫu**; vùng kết quả hiện gợi ý một dòng |
| Phím tắt | `Ctrl/Cmd+Enter` = chạy; `/` ở Home/sidebar = tìm. Không thêm phím mới |
| Từ vựng | **Copy, Xóa, Tải xuống, Mẫu, Đổi chiều** như `components.md` §3 |
| Chip tự nhận | Tool tự đoán gì thì hiện chip nhỏ cạnh ô nhập ("Đơn vị: mili-giây ▾"); bấm để đổi |
| Motion | ≤ 160 ms; tôn trọng `prefers-reduced-motion` |

---

# 3. Component

**Dùng lại:** `ToolShell`, `Panel`, `SplitWorkspace`/`SplitAction`, `CodeEditor`, `Segmented`, `Checkbox`, `Input`, `Button`, `IconButton`, `MenuButton`, `CopyButton`, `StatusBadge`, `Notice`, `ErrorBanner`, `UndoBar`, `DeviceStatus`, `useDebounced`, `useHotkeys`, `useNow`, `readTextFile`, `NumberField` (hiện trong `features/color-tools/shared`; nếu dùng ở nhiều feature thì chuyển sang `components/common`, đó là refactor nhỏ cần ghi lại).

**Mới (cần duyệt):**

| # | Component | Lý do | Mô tả |
|---|---|---|---|
| C1 | `ValueRow` | Timestamp, Hash, Number Base, Case, Password, Parser đều cần "nhãn + giá trị mono + Copy" | Hàng: nhãn (13px muted, cột cố định) · giá trị (mono, chọn được, xuống dòng/cuộn ngang trong hàng) · `CopyButton`. Props: `label`, `value`, `status?`, `hint?`. `role="group"` với `aria-label` = nhãn |
| C2 | `KeyValueEditor` | URL Parser sửa query (key trùng, giữ thứ tự) | Bảng hai cột Key/Value + Xóa dòng + "Thêm tham số"; sửa trực tiếp; trả về mảng cặp có thứ tự |
| C3 | `highlights` cho `CodeEditor` | Regex Tester cần tô match trong văn bản thử | Thêm prop `highlights: {from, to, group?}[]` (decoration CodeMirror, như lớp `.cm-diff-*`); không đổi các tool khác |
| C4 | `Chip` (nút chọn nhỏ có menu) | "Đơn vị tự nhận", "Múi giờ" | Có thể dựng bằng `MenuButton` + kiểu ghost; chỉ thêm component khi lặp ≥ 3 nơi |

Mỗi feature mới nằm ở `src/features/<tool>/` với `core/` thuần (không React) và test riêng, như các tool hiện có.

---

# 4. N1 — Unix Timestamp (Lô 1, nhóm Công cụ khác)

```text
┌ Timestamp ───────────────────────────────┐ ┌ Ngày giờ ────────────────────────────────┐
│ [ 1700000000                        ] ✕  │ │ [ 2023-11-14 22:13:20               ]    │
│ Đơn vị: giây ▾ (tự nhận)   [Bây giờ] ⏸    │ │ Múi giờ: Asia/Ho_Chi_Minh ▾              │
├──────────────────────────────────────────┴─┴──────────────────────────────────────────┤
│ ISO 8601 (UTC)      2023-11-14T22:13:20Z                                      [Copy]  │
│ Giờ địa phương      15/11/2023 05:13:20 (UTC+07:00)                           [Copy]  │
│ Asia/Ho_Chi_Minh    2023-11-15T05:13:20+07:00                                 [Copy]  │
│ RFC 2822            Tue, 14 Nov 2023 22:13:20 +0000                           [Copy]  │
│ Giây · Mili-giây    1700000000 · 1700000000000                                [Copy]  │
│ Tương đối           3 năm trước                                                       │
├───────────────────────────────────────────────────────────────────────────────────────┤
│ ▸ Hàng loạt (dán nhiều dòng)     ▸ Chênh lệch giữa hai thời điểm                      │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

- **Hai ô song song, hai chiều:** gõ ở ô nào thì ô kia và bảng giá trị cập nhật theo ô đó; ô đang gõ có viền `primary` (focus). Không có nút chuyển chiều.
- **Chip đơn vị** tự nhận theo PRD §3.15, đổi được; chip múi giờ có ô tìm (danh sách IANA từ `Intl.supportedValuesOf('timeZone')`, có danh sách dự phòng ngắn nếu trình duyệt thiếu).
- **Bây giờ:** điền ô timestamp bằng thời điểm hiện tại và cập nhật mỗi giây; ⏸ tạm dừng; gõ vào ô thì tự dừng. Dùng `useNow`.
- **Hàng loạt** và **Chênh lệch** là hai vùng gập (disclosure) dưới bảng: Hàng loạt = ô nhiều dòng + bảng (dòng, giá trị, UTC, múi giờ) + "Copy cột"; Chênh lệch = hai ô nhập + kết quả "2 ngày 3 giờ 15 phút".
- **Giờ không tồn tại/trùng (DST):** `Notice` warning nêu rõ ("Giờ này không tồn tại ở múi giờ đã chọn. Dùng 03:00 thay cho 02:30").
- **Trạng thái:** rỗng (gợi ý "Nhập timestamp hoặc bấm Bây giờ"); lỗi (không phải số / ngoài phạm vi → `ErrorBanner`); thành công (bảng giá trị). Không có trạng thái disabled.
- **Responsive:** < 1024px hai ô xếp dọc; bảng `ValueRow` giữ nhãn trên giá trị ở < 640px.
- **A11y:** giá trị live (Bây giờ) không dùng `aria-live` (quá ồn); chỉ `aria-live="polite"` cho thông báo lỗi/DST.

# 5. N2 — URL Encode/Decode & Parser (Lô 1, nhóm Mã hóa)

Hai chế độ bằng `Segmented`: **Mã hóa / Giải mã** và **Phân tích URL**.

```text
Mã hóa/Giải mã (kiểu B)                       Phân tích URL (kiểu A)
┌ Văn bản ───────────┐ ⇄ ┌ Đã mã hóa ─────┐   ┌ URL ───────────────────────────────────┐
│ xin chào & a=b     │   │ xin%20ch%C3%A0o…│   │ https://user@host.com:8080/a/b?x=1&x=2#h│
└────────────────────┘   └─────────────────┘   ├ Thành phần ────────────────────────────┤
Kiểu: (Component | Cả URL | Form)              │ Scheme    https                         │
                                               │ Host      host.com        Port 8080     │
                                               │ Path      /a/b                          │
                                               │ Hash      h                             │
                                               ├ Tham số query ─────────────────────────┤
                                               │ x │ 1   ✕      x │ 2   ✕   [+ Thêm]     │
                                               │ URL dựng lại  https://…            [Copy]│
                                               └────────────────────────────────────────┘
```

- Kiểu encode là `Segmented` ba lựa chọn; mỗi lựa chọn có chú thích một dòng ("Component: mã hóa mọi ký tự đặc biệt, dùng cho giá trị tham số").
- **Chuỗi bị encode hai lần:** `Notice` info "Chuỗi này có vẻ đã mã hóa hai lần" + nút "Giải mã thêm một lần".
- **Parser:** các thành phần là `ValueRow`; **user/password** có `Notice` warning cố định "Đừng dán credential thật vào đây". URL hiển thị là **chữ, không bao giờ là `<a>`**. Query dùng `KeyValueEditor`; sửa thì "URL dựng lại" cập nhật.
- **Lỗi:** `%` sai → `ErrorBanner` nêu vị trí; URL tương đối → "Cần URL tuyệt đối, ví dụ https://example.com/path".
- **Trạng thái:** rỗng có Mẫu; không có disabled.
- **Responsive:** Input | Output xếp dọc dưới 1024px; `KeyValueEditor` chuyển mỗi tham số thành hai dòng ở < 640px.

# 6. N3 — Hash Generator (Lô 1, nhóm Mã hóa)

```text
┌ Đầu vào ─────────────────────────────────┐  Nguồn: (Văn bản | Tệp)
│ (CodeEditor/textarea)  hoặc  [ Chọn tệp ] │  ☐ HMAC   Khoá: [__________] (Văn bản|Hex)
└──────────────────────────────────────────┘
Xuất: (hex thường ▾)
┌ Kết quả ──────────────────────────────────────────────────────────────────────┐
│ MD5      d41d8cd98f00b204e9800998ecf8427e   ⚠ không an toàn cho bảo mật  [Copy] │
│ SHA-1    da39a3ee5e6b4b0d3255bfef95601890afd80709  ⚠ …                    [Copy] │
│ SHA-256  e3b0c44298fc1c149afbf4c8996fb924…                                [Copy] │
│ SHA-384  …                                                                [Copy] │
│ SHA-512  …                                                                [Copy] │
├ So sánh ──────────────────────────────────────────────────────────────────────┤
│ Dán hash cần đối chiếu: [__________]   ✓ Khớp SHA-256                           │
└───────────────────────────────────────────────────────────────────────────────┘
```

- Mọi thuật toán tính **song song** và hiện cùng lúc (không chọn từng cái); MD5/SHA-1 có badge cảnh báo kèm chữ, không chỉ màu.
- **Tệp:** kéo thả hoặc chọn; hiện tên, kích thước, tiến độ "Đang tính…" (hash chạy ngoài luồng chính nếu > 5 MB); quá 100 MB → `ErrorBanner` ("Tệp lớn hơn 100 MB. Hãy dùng công cụ dòng lệnh, ví dụ `sha256sum`").
- **So sánh:** tự nhận hash khớp với thuật toán nào theo độ dài; không phân biệt hoa/thường với hex; trạng thái "Khớp / Không khớp" bằng `StatusBadge` (icon + chữ).
- **Lỗi riêng:** HMAC bật mà khoá rỗng → nhắc "Nhập khoá"; khoá hex sai → nêu ký tự và vị trí; thiếu Web Crypto → báo MD5 vẫn chạy, SHA không.
- **Responsive:** `ValueRow` cuộn ngang trong chính hàng với hash dài ở mobile; không tràn trang.

# 7. N4 — Regex Tester (Lô 2, nhóm Công cụ khác)

```text
┌ Pattern ──────────────────────────────────────────┐ Cờ: ☐g ☐i ☐m ☐s ☐u ☐y ☐d
│ /  (\d+)-(?<n>\w+)                               / │ ✓ Hợp lệ · JavaScript
├ Văn bản thử ───────────────────────┬ Kết quả ──────┤
│ [12-ab] [7-z]  ← tô match (¹ ²)     │ 2 match        │
│                                     │ ¹ 12-ab  @0    │
│                                     │   $1=12  n=ab  │
│                                     │ ² 7-z    @6    │
├─────────────────────────────────────┴───────────────┤
│ ▸ Thay thế: [ $<n>:$1 ]  → "ab:12 z:7"               │
│ ▸ Bảng tra nhanh   ▸ Mẫu có sẵn                      │
└─────────────────────────────────────────────────────┘
```

- **Tô match:** `CodeEditor` + `highlights` (C3). Match xen kẽ hai mức tô (`primary` 22% và `info` 22%) để thấy ranh giới; **mỗi match có số thứ tự nhỏ (¹ ²) ở đầu**, nhóm bắt có viền dưới, nên không phụ thuộc màu. Contrast chữ trên nền tô phải đạt AA (kiểm bằng axe, như `text-compare-spec.md` §4).
- **Danh sách match** là một danh sách có thể cuộn; bấm một match thì cuộn tới và chọn nó trong văn bản. Nhóm đặt tên hiển thị `tên=giá trị`; nhóm không tham gia hiển thị "(không tham gia)".
- **Cờ** là các `Checkbox` dạng chip (như icon-only toggle chip hiện có), mỗi cờ có tooltip một câu.
- **Thay thế** là vùng gập; kết quả dựng bằng `ValueRow`/ô chỉ đọc kèm Copy.
- **Trạng thái:** pattern sai cú pháp → `ErrorBanner` kèm thông báo của engine; không match → "Không có match nào" (không phải lỗi); chạy lâu → "Đang chạy…" sau 200 ms; **timeout 1 s** → `ErrorBanner`: "Pattern chạy quá 1 giây và đã bị dừng. Có thể do lặp lồng nhau như `(a+)+`. Hãy rút gọn pattern"; quá 1.000 match → `Notice` "Chỉ hiện 1.000 match đầu tiên".
- **Giải thích pattern (giai đoạn 2):** panel phụ liệt kê từng token và nghĩa; không làm ở bản đầu, chừa chỗ trong bố cục (vùng gập "Giải thích").
- **Responsive:** < 1024px: văn bản thử trên, danh sách match dưới; cờ xuống dòng. Pattern luôn một dòng cuộn ngang.
- **A11y:** vùng "N match" là `aria-live="polite"` có debounce; danh sách match là `listbox` có mũi tên; tô match có thêm bản đọc được qua danh sách.

# 8. N5 — Data Converter (Lô 2, nhóm Dữ liệu)

```text
Từ: (JSON ▾)  ⇄  Sang: (YAML ▾)      Tuỳ chọn ▾  (thụt lề · dấu phân cách CSV · dòng tiêu đề · suy kiểu · làm phẳng)
┌ JSON ─────────────────────────────┐ ┌ YAML ────────────────────────────────┐
│ { "name": "KunKit", "tools": [..] }│ │ name: KunKit                          │
│                                    │ │ tools: [...]                  [Copy]  │
└────────────────────────────────────┘ └──────────────────────────────────────┘
⚠ 2 điểm mất thông tin: comment YAML bị bỏ · null không có trong TOML   ✓ Hợp lệ
```

- Dùng `SplitWorkspace` như JSON; hai `Select` chọn định dạng nguồn/đích; **Đổi chiều** hoán đổi định dạng và đưa output thành input mới (cùng quy tắc Base64).
- Chọn lại định dạng thì **chuyển lại nội dung hiện có** từ ô nhập, không xoá.
- **Báo cáo mất thông tin** là `Notice` warning thường trực dưới workspace, liệt kê từng điểm cụ thể; nếu không mất gì thì không hiện (không có "Không mất gì" cho nhiễu).
- **Tuỳ chọn** nằm trong một popover; chỉ hiện các mục liên quan định dạng đang chọn (ví dụ dấu phân cách chỉ khi có CSV).
- **Lỗi nguồn:** `ErrorBanner` nêu dòng/cột (theo thư viện phân tích); **lỗi chuyển đổi** (ví dụ null sang TOML, mảng không phẳng sang CSV khi không chọn làm phẳng) nêu đúng đường dẫn khoá gây lỗi.
- **Lớn (> 200.000 ký tự):** chạy khi bấm **Chuyển đổi** (nút chính), nhãn "Kết quả trước đó".
- **Responsive:** như JSON (xếp dọc dưới 1024px). Bảng CSV không có chế độ xem bảng ở bản này (dùng Bảng của JSON Formatter nếu cần).

# 9. N6 — Cron Parser (Lô 2, nhóm Công cụ khác)

```text
┌ Biểu thức ─────────────────────────────────────────────┐ ☐ Có trường giây   Múi giờ: [Asia/Ho_Chi_Minh ▾]
│ [ 0 9 * * 1-5 ]                                         │
│   phút  giờ  ngày  tháng  thứ    ← mỗi trường có nhãn  │
├─────────────────────────────────────────────────────────┤
│ Lúc 09:00, từ thứ Hai đến thứ Sáu.                       │
├ 10 lần chạy kế tiếp ────────────────────────────────────┤
│ 1  Thứ Tư 17/12/2026 09:00     còn 17 giờ               │
│ 2  Thứ Năm 18/12/2026 09:00    còn 1 ngày …             │
├ Trình dựng ▾ ───────────────────────────────────────────┤
│ Phút [mỗi phút ▾]  Giờ […]  Ngày […]  Tháng […]  Thứ […] │
└─────────────────────────────────────────────────────────┘
```

- Dưới ô nhập là **hàng nhãn bám từng trường** (phút, giờ, ngày, tháng, thứ); khi con trỏ nằm trong một trường thì nhãn trường đó được nhấn, để người dùng biết đang sửa trường nào.
- **Giải thích** là một câu đầy đủ, cỡ thân 15px; trường hợp OR ngày/thứ thêm câu chú thích ("Chạy khi trùng ngày trong tháng hoặc trùng thứ, theo quy ước của cron").
- **Danh sách 10 lần chạy** là điểm nhấn của tool: thứ tự số có ý nghĩa (chuỗi thời gian), cột thời điểm mono + tabular-nums, cột "còn …" muted. Đây là chỗ duy nhất dùng đánh số vì nội dung thực sự là dãy thời gian.
- **Trình dựng** là vùng gập: mỗi trường một `Select` (Mỗi / Cụ thể / Khoảng / Mỗi N); đổi thì ghi lại vào ô biểu thức (và ngược lại, đồng bộ hai chiều; biểu thức không dựng được thì trình dựng báo "Biểu thức tuỳ chỉnh" thay vì ghi đè).
- **Lỗi:** nêu trường và phạm vi ("Phút phải từ 0 đến 59"); cú pháp Quartz → "Chưa hỗ trợ ký tự `L`/`W`/`#`/`?`"; không có lần chạy nào trong 5 năm → `Notice` warning thay cho danh sách.
- **Responsive:** nhãn trường xuống dòng; danh sách lần chạy giữ hai cột (thời điểm, còn…); trình dựng xếp dọc.
- **A11y:** nhãn trường liên kết với ô nhập bằng `aria-describedby`; danh sách là `<ol>`.

# 10. N7 — Case Converter (Lô 3, nhóm Viết và tài liệu)

```text
┌ Văn bản ─────────────────┐   ☐ Từng dòng riêng
│ HTTPServerError           │
│ hello_world foo-bar       │
└───────────────────────────┘
camelCase        httpServerError                         [Copy]
PascalCase       HttpServerError                         [Copy]
snake_case       http_server_error                       [Copy]
kebab-case       http-server-error                       [Copy]
CONSTANT_CASE    HTTP_SERVER_ERROR                       [Copy]
Title Case · Sentence case · dot.case · slug …           [Copy]
```

- Kiểu A: một ô nhập, nhiều `ValueRow` (mỗi kiểu một hàng). Nhiều dòng thì mỗi hàng hiển thị nhiều dòng kết quả (ô chỉ đọc nhỏ) và Copy lấy cả khối.
- `☐ Từng dòng riêng` bật thì mỗi dòng là một cụm; tắt thì cả đoạn là một cụm.
- Trạng thái: rỗng (gợi ý + Mẫu); không có lỗi (mọi chuỗi đều hợp lệ); chuỗi chỉ gồm ký hiệu → hàng kết quả hiện "(trống)".
- Responsive: nhãn trên giá trị ở mobile. Không có trạng thái disabled.

# 11. N8 — Number Base Converter (Lô 3, nhóm Công cụ khác)

```text
Tab: (Cơ số | Đơn vị dung lượng)
Giá trị: [ 255 ]  Cơ số đầu vào: (Tự nhận ▾)   Độ rộng bù hai: (32 bit ▾)
Nhị phân (2)     1111 1111                                       [Copy]
Bát phân (8)     377                                             [Copy]
Thập phân (10)   255                                             [Copy]
Thập lục (16)    FF                                              [Copy]
Cơ số khác  [36 ▾]  73                                           [Copy]
Bit              ▮▮▮▮▮▮▮▮ ▯▯▯▯▯▯▯▯ …     (≤ 64 bit, chia nhóm 8)
```

- **Cơ số đầu vào tự nhận** theo tiền tố, hiện thành chip đổi được.
- Số âm: hai dòng thêm "Bù hai (N bit)"; đổi độ rộng cập nhật ngay; số quá lớn so với độ rộng → dòng đó báo "Không vừa trong 8 bit" (không cắt ngầm).
- **Dải bit** là hình dạng thông tin thật: ô 1/0 nhóm theo 8, có nhãn chỉ số bit ở các mốc (0, 7, 15…); mỗi ô có `aria-label` "bit 3 = 1"; bấm một ô **không** lật bit (tránh tương tác ngoài phạm vi).
- Tab **Đơn vị dung lượng**: ô số thập phân + `Select` đơn vị gốc → bảng `ValueRow` cho B, KB…TB và KiB…TiB (hai nhóm, mỗi nhóm có tiêu đề nhỏ "Hệ 1000" / "Hệ 1024").
- Lỗi: chữ số không hợp lệ cho cơ số (nêu ký tự, vị trí); số thực → "Chỉ nhận số nguyên"; quá 1.000 chữ số → báo giới hạn.

# 12. N9 — Password & Random String (Lô 3, nhóm Trình tạo)

```text
Chế độ: (Mật khẩu | Passphrase | Chuỗi ngẫu nhiên)
Độ dài [ 20 ] ──●────  ☑ a–z ☑ A–Z ☑ 0–9 ☑ !@#  ☐ Bỏ ký tự dễ nhầm (0 O 1 l I)   Số lượng [ 5 ]   [Tạo mật khẩu]
Entropy ≈ 131 bit · Độ mạnh: Rất mạnh (chỉ dựa trên độ dài và bộ ký tự)
┌────────────────────────────────────────────────────────┐
│ qT7!vN2#xKp9@Lw4$Zd8                       [Copy] [👁] │
│ …                                                      │
└────────────────────────────────────────────────────────┘
                                          [Copy tất cả]
```

- Kiểu C, giống UUID (toolbar + danh sách + Copy từng dòng + Copy tất cả). Nút chính **Tạo mật khẩu** (đổi nhãn theo chế độ: "Tạo passphrase", "Tạo chuỗi"); tự tạo lần đầu khi mở trang và khi đổi tuỳ chọn; **không** tạo lại khi tải lại trang.
- **Ẩn/hiện mỗi dòng** (👁): mặc định hiện (người dùng đang tạo để copy); có tuỳ chọn "Ẩn mật khẩu" cho người đang chia sẻ màn hình, nhớ trong phiên.
- **Entropy và độ mạnh:** chỉ tính từ độ dài và kích thước bộ ký tự; nhãn đi kèm chú thích rằng đây không phải đánh giá an toàn tuyệt đối. Ngưỡng nhãn (đề xuất): < 40 bit "Yếu", 40–59 "Trung bình", 60–79 "Mạnh", ≥ 80 "Rất mạnh"; nhãn có icon + chữ.
- **Ràng buộc xung đột:** bỏ chọn hết nhóm ký tự → vô hiệu **Tạo** (`aria-disabled` + giải thích "Chọn ít nhất một nhóm ký tự"); độ dài nhỏ hơn số nhóm bắt buộc → báo "Độ dài tối thiểu là N".
- **Passphrase:** số từ, dấu nối, viết hoa, thêm số; thiếu danh sách từ (nếu chưa duyệt) thì chế độ này ẩn.
- **Riêng tư:** không có lịch sử, không có nút "lưu"; tải lại là mất; không đưa giá trị vào URL; `Notice` ngắn dưới danh sách: "Giá trị chỉ nằm trong trang này và không được lưu".
- **A11y:** danh sách là `<ul>`; sau khi tạo lại, thông báo "Đã tạo N giá trị" bằng `aria-live="polite"` **không đọc nội dung mật khẩu**.

---

# 13. Bản sắc, nav và đăng ký (cho bước nền)

| Tool | Slug | Nhóm | Icon (Lucide, kiểm tra tên khi implement) | Từ khoá bổ sung |
|---|---|---|---|---|
| Unix Timestamp | `unix-timestamp` | developer | `clock` | epoch, time, date, utc |
| URL Encode/Decode | `url-encoder` | encoding | `link` | percent, uri, query, encodeURIComponent |
| Hash Generator | `hash-generator` | encoding | `hash` | md5, sha, hmac, checksum |
| Regex Tester | `regex-tester` | developer | `regex` | regexp, pattern, match |
| Data Converter | `data-converter` | data | `arrow-left-right` | yaml, csv, toml, convert |
| Cron Parser | `cron-parser` | developer | `calendar-clock` | crontab, schedule |
| Case Converter | `case-converter` | writing | `case-sensitive` | camel, snake, kebab, slug |
| Number Base | `number-base` | developer | `calculator` | hex, binary, octal, bytes |
| Password Generator | `password-generator` | generator | `lock-keyhole` | random, passphrase, secret |

Bước nền (trước khi làm từng lô) đăng ký sẵn chín mục trong `tools.meta.ts` với `status: "planned"`, thêm khoá i18n tiêu đề/mô tả, mở rộng `ToolIconName` và `ToolIcon`, để các PR của từng lô không cùng sửa các file chung.

# 14. Responsive, a11y, trạng thái (tổng hợp)

| Hạng mục | Quy tắc |
|---|---|
| ≥ 1024 | Kiểu B hai cột; kiểu A ô nhập trên + bảng dưới; Regex ba vùng |
| 640–1023 | Hai cột xếp dọc nếu vùng nội dung < 800px |
| < 640 | Một cột; nhãn `ValueRow` nằm trên giá trị; toolbar cuộn ngang, nút phụ vào "…"; touch target ≥ 40px; không tràn ngang trang ở 320px |
| Focus | Mọi control có focus ring theo token; thứ tự Tab = thứ tự đọc (ô nhập → tuỳ chọn → kết quả) |
| Tên truy cập | Icon-only button đều có `aria-label`; trạng thái bật dùng `aria-pressed`/checkbox thật |
| Màu | Không thông tin nào chỉ bằng màu (badge, tô match, cảnh báo đều có icon/chữ/số) |
| Dark/Light | Cả hai được rà contrast bằng axe với các mức tô 22%/45% |
| Reduced motion | Không cuộn mượt khi nhảy tới match; không hoạt ảnh ngoài đổi nhãn Copy |

---

# 15. Phụ thuộc và quyết định cần duyệt

| # | Hạng mục | Đề xuất | Phương án khác |
|---|---|---|---|
| Q1 | MD5 | Cài đặt trong repo (khoảng 60 dòng, có test vector chuẩn), không thêm dependency | Thư viện nhỏ bên ngoài |
| Q2 | YAML | **ĐÃ CHỐT (2026-12-16): `yaml`** (eemeli, ISC; bản npm 2.9.1, ~686 KB gói chưa nén gồm cả CJS/ESM/types, **kích thước bundle chưa đo**; nằm trong chunk lazy của route). Dùng `parseDocument()` để đọc lỗi có vị trí; nhiều document (`parseAllDocuments()`) xử lý ở bản đầu như mảng các document kèm `Notice` | Chỉ hỗ trợ JSON/CSV/TOML ở bản đầu |
| Q3 | TOML | **ĐÃ CHỐT (2026-12-16): `smol-toml`** (BSD-3-Clause; bản npm 1.9.1, ~140 KB gói chưa nén, có type TypeScript; bundle chưa đo). `parse()`/`stringify()` không giữ comment, đã nằm trong danh sách "mất thông tin" của Data Converter. Mức hỗ trợ TOML 1.1 là theo nguồn bạn đưa, **chưa kiểm**: kiểm khi làm | Hoãn TOML |
| Q4 | CSV | Tự viết theo RFC 4180 (có test) | Thư viện CSV |
| Q5 | Cron | Tự viết bộ phân tích + tính lần chạy (cần lời giải thích tiếng Việt, múi giờ qua `Intl`) | Thư viện cron + giải thích |
| Q6 | Wordlist passphrase | **ĐÃ CHỐT (2026-12-16): EFF Long Wordlist** (7.776 từ; CC BY 3.0, phải ghi nguồn trong trang). Đóng gói cùng app, **chỉ tải khi mở chế độ Passphrase** (chunk riêng); mặc định **6 từ**, dấu nối `-`; sinh bằng `getRandomValues` + rejection sampling, từng từ độc lập; kết quả chỉ ở bộ nhớ trang | Bỏ chế độ Passphrase ở bản đầu |
| Q7 | Regex | Chạy trong Web Worker có timeout; worker đã có tiền lệ (`markdown.worker.ts`), cần kiểm CSP `worker-src` | Chạy trong luồng chính (không khuyến nghị: treo tab) |
| Q8 | Nhóm của Timestamp/Regex/Cron/Number Base | Cùng nhóm "Công cụ khác" (`developer`), nay có 4 tool; cân nhắc đổi nhãn nhóm thành "Dev utilities" | Giữ nguyên nhãn |
| Q9 | `NumberField` | Chuyển từ `features/color-tools/shared` sang `components/common` | Sao chép |

Không có đề xuất nào đổi token, font, spacing hay radius đã duyệt.

# 16. Đối chiếu checklist §2.5

- [x] Màu/spacing/radius/font dùng token (§1.2, §3); không giá trị cứng.
- [x] Đủ trạng thái empty/loading/success/error/disabled cho từng tool (§4–§12; Case Converter, Timestamp không có disabled vì thao tác luôn áp dụng được).
- [x] Layout desktop/tablet/mobile, không tràn ngang trang (§14); kiểm tra 320px khi làm.
- [x] Light và Dark: dùng token có sẵn; kiểm contrast mức tô Regex bằng axe khi làm.
- [x] Tái sử dụng component; bốn component mới C1–C4 có lý do (§3).
- [x] Focus-visible, keyboard path, tên truy cập (§2.1, §14).
- [x] `prefers-reduced-motion` (§2.1, §14).
- [ ] Ghi sai khác vào Design System §12: **sẽ ghi sau khi duyệt** (mục dưới).

## Dòng đề xuất ghi vào Design System §12 sau khi duyệt

| Ngày | Hạng mục | Thay đổi | Lý do | Trạng thái |
|---|---|---|---|---|
| (khi duyệt) | Components | Thêm `ValueRow`, `KeyValueEditor`, prop `highlights` cho `CodeEditor`, `Chip` | Chín tool mới (N1–N9) | Chờ duyệt |
| (khi duyệt) | Layout | Thêm kiểu khung "ô nhập → bảng giá trị" và "phân tích có tô trong văn bản" | Tool giá trị ngắn, nhiều kết quả | Chờ duyệt |
| (khi duyệt) | Dependency | YAML, TOML (và các mục Q1–Q6 nếu đổi) | Data Converter, Passphrase | Chờ duyệt |

---

**Trạng thái:** ĐÃ DUYỆT (2026-12-16). Đã cập nhật Design System §12 và Implementation Plan (Phụ lục D); bước nền đã làm; tiếp theo là triển khai theo lô.
