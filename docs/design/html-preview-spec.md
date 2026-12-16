# HTML Preview — UI/UX spec (bước 1–4, CHỜ DUYỆT)

**Mục tiêu:** tool dán/mở HTML và xem kết quả dựng ngay, kèm xem thử theo bề rộng điện thoại / máy tính bảng / máy tính, theo trải nghiệm của codeshack.io/html-viewer. Cùng nhóm **Viết và tài liệu**, cạnh Markdown Preview, dùng lại bố cục Markdown Preview (editor | preview).

**Lấy từ html-viewer:** ô nhập HTML, mẫu, mở tệp, copy, tải về, xóa, xem trực tiếp, chuyển Mobile / Tablet / Desktop / toàn màn hình, xếp dọc editor trên preview.

**Ngoài phạm vi (cố ý):**
- *Lấy HTML từ URL* và *Chia sẻ link preview*: cần gửi request / dữ liệu ra ngoài, trái CLAUDE.md ("không gửi input ra ngoài").
- *Mở preview ở tab mới*: tab blob kế thừa origin của DevKit, nên HTML người dùng sẽ chạy cùng origin với app. Thay bằng chế độ toàn màn hình trong trang (`Panel.expandable`).
- *Chạy JavaScript trong preview* (v1): CSP toàn site (`script-src 'self' <hash>`, `scripts/gen-csp.mjs`) chặn script inline trong iframe `srcdoc`, và nới CSP cho cả site chỉ vì một tool là không chấp nhận được. Preview hiển thị HTML + CSS; script không chạy và có `Notice` khi input có `<script>`. Nếu cần chạy JS sẽ làm sau, ở tài liệu riêng.
- *Format HTML*: cần formatter HTML (nặng). Hoãn.
- *Lưu bản nháp*: không lưu nội dung vào storage (chỉ lưu tuỳ chọn hiển thị).

---

## 1. Bố cục

**Desktop (≥ lg)** — `SplitWorkspace` (kéo chia 20–80%), `ToolShell fill`:

```text
┌ Toolbar: [Soạn|Chia đôi|Xem]  [📱 Điện thoại|▭ Máy tính bảng|🖥 Máy tính]  ☐ Xếp dọc  ☐ Tài nguyên ngoài ┐
├ HTML ───────────────────────────┬ Xem trước ────────────────────── Copy▾ Tải▾ ⤢ ┤
│ 📂 ✎ 🗑 ↶ ↷                      │   ┌──────────── 375 × auto ───┐                  │
│ (CodeEditor, language html)     │   │  <iframe sandbox>         │   nền ô xem        │
│                                 │   └───────────────────────────┘                  │
├─────────────────────────────────┴──────────────────────────────────────────────────┤
│ Status: 1.240 ký tự · 38 dòng · 375 px                          ?  ◉ Chỉ trong máy │
└────────────────────────────────────────────────────────────────────────────────────┘
```

- **Chế độ xem** (`Segmented`, icon-only như Markdown): Soạn / Chia đôi / Xem. Lưu tuỳ chọn trong LocalStorage.
- **Xếp dọc** (checkbox dạng chip, như html-viewer "stacked layout"): editor trên, preview dưới, thay cho cột trái/phải. Dưới `lg` luôn xếp dọc nên chip ẩn.
- **Thiết bị** (`Segmented`): Điện thoại 375 px · Máy tính bảng 768 px · Máy tính (vừa khít khung). Mặc định Máy tính. Lưu tuỳ chọn.
  Khung iframe rộng đúng số px (tối đa bằng khung xem, `max-width:100%`), căn giữa trên nền `--color-surface-muted`, cao bằng khung xem và cuộn trong iframe. Nhãn kích thước ("375 px") ở status bar, không đặt trên khung.
- **Mobile (< 640px):** `Segmented` Soạn | Xem (không có Chia đôi, như Markdown). Chip Thiết bị vẫn có nhưng khung bị giới hạn theo chiều rộng màn hình.
- **Tablet (640–1023px):** chia đôi dọc.

## 2. Thành phần dùng lại (không tạo token / kiểu mới)

`ToolShell`, `Panel`, `SplitWorkspace`, `Segmented`, `Checkbox` (chip), `IconButton`, `MenuButton`, `Dialog`, `Notice`, `ErrorBanner`, `UndoBar`, `CodeEditor`. Duy nhất component mới: `HtmlFrame` (iframe + nền xem + chiều rộng thiết bị) trong `features/html-preview/`. Màu/khoảng cách chỉ dùng token (`bg-surface-muted`, `border-border`…).

Icon mới cho registry: `app-window` (lucide). Nhóm `writing`.

## 3. Toolbar từng ô

| Ô | Điều khiển |
|---|---|
| **HTML** | Mở tệp (`.html .htm .txt`, ≤ 5 MB, UTF-8, kéo thả lên ô), Mẫu, Xóa (có `UndoBar`), Undo, Redo |
| **Xem trước** | Mục `Copy ▾`: Copy HTML; `Tải ▾`: Tải `.html`; Mở rộng `⤢` (Esc để thu nhỏ) |

Copy/Tải dùng **nguyên văn input**, không phải tài liệu đã bọc CSP.

## 4. Bảo mật và riêng tư (quan trọng nhất)

HTML người dùng là mã không tin cậy. Mọi lớp dưới đây đều bắt buộc, mỗi lớp có test:

1. `<iframe sandbox="">` (rỗng): không script, không form, không popup, không điều hướng top, origin mờ (không đọc được cookie/storage của DevKit).
2. `srcdoc` luôn có tiền tố `<!doctype html><meta http-equiv="Content-Security-Policy" …>`; doctype của người dùng bị bỏ để meta nằm trong `<head>` (không rơi vào quirks mode).
3. CSP trong meta, mặc định: `default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:`. Chặn mọi request ra ngoài (ảnh, CSS, font, iframe lồng, `<link>`, `@import`, `fetch`, `<form action>`…). Người dùng không thể nới vì CSP chỉ cộng dồn hạn chế; `<meta>` thứ hai của họ không gỡ được.
4. **Tài nguyên ngoài** (chip, tắt sẵn), cùng cơ chế với "Tải ảnh ngoài" của Markdown: bật phải qua `Dialog` xác nhận ("sẽ gửi request tới tên miền trong HTML"); khi bật, thêm `https:` vào `img-src`, `style-src`, `font-src`, `media-src`; `ToolShell externalRequestsEnabled` đổi chỉ báo DeviceStatus. Vẫn không cho script, frame, `connect-src`, form.
5. Liên kết `<a href>` không điều hướng được (sandbox + CSP frame). Neo `#id` trong trang vẫn hoạt động.
6. Không dùng `innerHTML` / `dangerouslySetInnerHTML`; chỉ gán thuộc tính `srcdoc` qua React.
7. `Notice` thông tin khi phát hiện `<script` trong input: "Script không chạy trong bản xem trước, chỉ HTML và CSS." (Chỉ nhắc, không sửa input.)

## 5. Trạng thái (checklist §2.5)

| Trạng thái | Thiết kế |
|---|---|
| Empty | Editor có placeholder; ô xem hiện "Bản xem trước sẽ hiện ở đây." + nút "Chèn nội dung mẫu" |
| Đang gõ | iframe cập nhật sau debounce 400 ms; không nhấp nháy khi chưa đổi |
| Input lớn (> 1.000.000 ký tự) | `Notice` warning; xem trước chỉ cập nhật khi bấm nút "Cập nhật" thay vì mỗi lần gõ |
| Lỗi mở tệp (quá lớn / không phải UTF-8) | `ErrorBanner`, giữ nguyên nội dung |
| HTML sai cú pháp | Không báo lỗi (trình duyệt tự sửa như html-viewer); xem trước là kết quả trình duyệt dựng |
| Disabled | Copy/Tải disabled khi input rỗng (cùng Markdown) |

## 6. Accessibility

- iframe có `title` ("Bản xem trước HTML"); vùng xem là `region` có `aria-label`.
- Mọi điều khiển là `button`/`radio`/`checkbox` có tên; thao tác bàn phím theo `Segmented`; mục tiêu chạm ≥ 44px trên màn hình nhỏ (đã có ở component chung).
- Đổi thiết bị thông báo qua `role="status"` trong status bar ("Xem ở 375 px").
- Không có thành phần bẫy phím Tab (iframe không nhận Tab vì không script; nội dung bên trong chỉ để xem).

## 7. Kỹ thuật (tóm tắt, chi tiết ở bước 5 sau khi duyệt)

- Route `/tools/html-preview`; id `html`; thêm vào `tools.meta.ts`, `vi.ts` (title, description, nhãn), guide (cách dùng, giới hạn: không chạy JS, chặn tài nguyên ngoài; FAQ), `ToolIcon`, prerender/SEO tự theo registry.
- Phụ thuộc: **`@codemirror/lang-html`** (đã có trong lockfile qua `lang-markdown`; chỉ nâng thành dependency trực tiếp, nạp lazy trong chunk editor như các ngôn ngữ khác). Thêm `"html"` vào `CodeEditorLanguage`.
- Khóa storage mới: `htmlView`, `htmlDevice`, `htmlStacked` (chỉ tuỳ chọn hiển thị, cập nhật chú thích đầu `storage.ts`).
- `core/frame.ts` (thuần): `buildSrcDoc(html, allowExternal)`, `hasScript(html)`; có unit test.
- Test: unit `frame.ts` (CSP mặc định, bỏ doctype, bật ngoài, input có meta CSP riêng), component (render, đổi thiết bị đổi chiều rộng, xác nhận tài nguyên ngoài, empty/undo), e2e: payload `<script>`/`onerror`/`<img src=https://…>` không tạo request ra ngoài và không chạy mã (như `privacy.qa.spec.ts`), axe light/dark, mobile không tràn ngang.
- PRD cần bổ sung §3.x HTML Preview (P2), cập nhật route/nav/DoD; Design System §12 **không** có sai khác (không token/kiểu mới).

## 8. Điểm cần bạn quyết khi duyệt

1. Chấp nhận **không chạy JavaScript** trong v1 (khác html-viewer, vì CSP site và nguyên tắc riêng tư)?
2. Chấp nhận bỏ **Fetch URL / Share / Mở tab mới / Format** (lý do ở đầu tài liệu)?
3. Thêm dependency trực tiếp `@codemirror/lang-html`?
