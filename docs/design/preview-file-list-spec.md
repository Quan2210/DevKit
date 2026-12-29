# HTML / Markdown Preview: mở thư mục và nhiều tệp (UI/UX spec, đã duyệt 2026-12-29)

**Mục tiêu:** chọn một thư mục hoặc nhiều tệp, rồi bấm vào từng tệp để xem. Mọi thứ đọc trong trình duyệt, không gửi đi đâu.

**Hướng thiết kế:** giữ Design System hiện tại (token, font, component). Không thêm màu hay kiểu mới.

## 1. Mở tệp

| Cách | Hành vi |
|---|---|
| Nút **Mở tệp** (có sẵn) | Cho chọn nhiều tệp. Chọn đúng 1 tệp thì như hiện nay, không hiện danh sách. |
| Nút **Mở thư mục** (mới, `FolderOpen`) | Chọn thư mục, gồm cả thư mục con. |
| Kéo thả | Nhận tệp, nhiều tệp hoặc thư mục. |

Nếu ô soạn đang có nội dung gõ tay, mở danh sách sẽ thay nội dung đó và hiện `UndoBar`.

## 2. Bố cục

Danh sách là một cột riêng bên trái workspace, nên vẫn chọn được tệp ở cả ba chế độ Soạn / Chia đôi / Xem.

```text
Desktop (≥ lg)
┌ Tệp (12)        ‹ × ┐┌ HTML: index.html ────────┐┌ Xem trước ──────────────┐
│ [Lọc theo tên…]     ││ (CodeEditor)             ││                         │
│ index.html        ◀ ││                          ││                         │
│ about.html •        ││                          ││                         │
│ pages/              ││                          ││                         │
│   contact.html      ││                          ││                         │
│ 8 tệp khác          ││                          ││                         │
└─────────────────────┘└──────────────────────────┘└─────────────────────────┘

Dưới lg
┌ [▾ Tệp 2/4: pages/contact.html]   × ┐   bấm để xổ danh sách (cao tối đa 50dvh)
├ workspace như hiện nay              ┤   chọn tệp xong thì danh sách tự đóng
```

- Cột rộng 15rem (12rem dưới 1280px), thu gọn được (`‹`) thành một dải có nút mở lại.
- Nhóm theo đường dẫn thư mục, căn trái; tên dài cắt bằng `…`, có `title` đầy đủ.
- Tệp đang xem: nền `surface-muted` và viền trái `primary`. Tệp đã sửa: chấm `primary`, tên đọc được là "đã sửa".
- `×` đóng danh sách, giữ lại tệp đang xem trong ô soạn. Nếu có tệp đã sửa thì hỏi xác nhận.
- Tiêu đề ô soạn và tên tệp tải về dùng tên tệp đang chọn.

## 3. Hành vi

- **Lọc tệp:** HTML Preview liệt kê `.html .htm .txt`; Markdown Preview liệt kê `.md .markdown .txt`. Bỏ qua thư mục ẩn và `node_modules`.
- **Chọn mặc định:** `index.html` hoặc `README.md`, nếu không có thì tệp đầu tiên theo tên.
- **Sửa tệp:** bản sửa giữ trong bộ nhớ theo từng tệp, không ghi xuống đĩa, mất khi tải lại trang (status bar có nhắc).
- **Lưu nháp:** không lưu nội dung khi đang mở danh sách. Sau khi đóng danh sách, HTML và Markdown chỉ lưu nháp từ lần sửa tiếp theo.
- **Ảnh và CSS đường dẫn tương đối:** lấy từ chính các tệp đã mở và nhúng vào bản xem trước.
  - HTML: `<img src>`, `<link rel="stylesheet">`, `url()` trong CSS.
  - Markdown: ảnh PNG, JPEG, GIF, WebP.
  - Copy và Tải nguồn vẫn dùng nguyên văn tệp (tệp đã sửa dùng xuống dòng LF). Bản HTML xuất từ Markdown nhúng ảnh cục bộ.
- **Liên kết giữa các tệp:** Markdown bấm link `.md` sẽ chuyển tệp. HTML không làm được vì iframe sandbox không chạy script, và spec này không nới sandbox.
- **Giới hạn:** kéo thả đọc tối đa 20.000 tệp (có cảnh báo), tối đa 500 tệp được liệt kê, mỗi tệp văn bản 5 MB, tổng tài nguyên nhúng cho một trang 10 MB. Nội dung chỉ đọc khi được chọn.

## 4. Trạng thái

| Trạng thái | Hiển thị |
|---|---|
| Chưa mở | Như hiện nay |
| Thư mục không có tệp xem được | `ErrorBanner`: "Không có tệp .html nào. Hãy chọn thư mục khác." (Markdown: `.md`) |
| Vượt 500 tệp | `Notice` warning: đang hiện 500 tệp đầu |
| Tệp đang chọn lỗi (quá lớn, không phải UTF-8) | `ErrorBanner`, giữ tệp đang xem trước đó |
| Lọc không ra | "Không có tệp khớp." |
| Không đọc được ảnh hoặc CSS (tệp đã đổi trên đĩa) | `Notice` warning: "Không đọc được N tài nguyên… Hãy mở lại thư mục." |
| Thiếu ảnh hoặc CSS | `Notice` info: "Không tìm thấy N tài nguyên trong các tệp đã mở." |

## 5. Accessibility

- Danh sách là `nav` có tên, mỗi tệp là `button`, tệp đang xem có `aria-current`. Di chuyển bằng Tab và phím mũi tên lên/xuống.
- Đổi tệp thông báo qua `role="status"`. Mục chạm cao ≥ 44px trên màn hình nhỏ.

## 6. Thành phần và kỹ thuật

- Dùng lại: `Panel`, `IconButton`, `Input`, `Dialog`, `Notice`, `ErrorBanner`, `UndoBar`.
- Mới, dùng chung cho hai tool: `FileList` (UI) và `lib/io/fileSet.ts` (đọc thư mục, lọc, phân giải đường dẫn tương đối; hàm thuần có unit test).
- Không thêm dependency. Không đổi CSP hay sandbox.
- Trình duyệt có thể hỏi "Tải N tệp lên trang này?" khi chọn thư mục. Đây là hộp thoại của trình duyệt; tệp không rời máy.
- Ghi `FileList` vào Design System §12 khi implement.
