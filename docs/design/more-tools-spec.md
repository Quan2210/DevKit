# Lô 4: String Escape, List Utilities, Time Zone Converter, QR Code — UI/UX (ghi lại sau khi làm, 2026-12-17)

> **Trạng thái:** KHÔNG qua bước thiết kế được duyệt trước như N1–N9. Chủ dự án yêu cầu "đưa vào thực thi luôn"; tài liệu này ghi lại thiết kế đã implement để rà soát và duyệt sau. Mọi sai khác với Design System nằm ở `02_DevKit_Design_System_v1.1.md` §12 (dòng 2026-12-17).

Cả bốn tool dùng `ToolShell`, token và component dùng chung; mọi chữ UI nằm ở `vi.ts`; nhãn sao chép là "Sao chép".

| Tool | Kiểu khung (new-tools-spec §2) | Bố cục | Trạng thái đặc biệt |
|---|---|---|---|
| String Escape | B: Input \| Output (`SplitWorkspace`) | Thanh công cụ chọn định dạng (8) và tuỳ chọn theo định dạng; cột giữa: chiều Escape/Unescape, Đổi chiều, Mẫu, Xóa | Lỗi unescape: `ErrorBanner` có dòng/cột và nút nhảy tới vị trí; giữ kết quả hợp lệ gần nhất |
| List Utilities | B + bảng bước phía trên | Tám bước có huy hiệu số 1–8, dòng "Thứ tự áp dụng"; Input \| Output; thống kê trước/sau/bỏ ở thanh trạng thái | "Đang xử lý…" (`role=status`, `aria-busy`) khi chạy Worker; lỗi regex quá lâu giữ "Kết quả trước đó" |
| Time Zone Converter | A: ô nhập → bảng giá trị | Thanh công cụ: ngày giờ gốc, múi giờ gốc, "Bây giờ", tìm múi giờ, chip gợi ý; bảng `ValueRow` mỗi múi giờ (hàng gốc đầu, nhãn "Gốc"); panel giờ làm việc 09–18 trên trục 24 giờ + khung họp chung | `Notice` khi giờ nhập không tồn tại/lặp (DST); tối đa 12 múi giờ |
| QR Code | C: điều khiển → xem trước | Trái: mẫu (Văn bản, URL, Wi-Fi, Email, Điện thoại, Danh thiếp), nội dung, mức sửa lỗi, vùng yên lặng, màu, cỡ; phải: xem trước SVG (nền trắng cố định) + tải SVG/PNG + sao chép | `Notice` khi tương phản dưới 4:1 hoặc đảo màu; mật khẩu Wi-Fi che trong dòng nội dung, không có nút sao chép payload |

**Responsive:** dưới `lg` các ô xếp dọc; kiểm ở 1280/768/375 và 320 px không tràn ngang (e2e `more-tools.spec.ts`). **A11y:** axe WCAG A/AA sáng/tối đạt (e2e).

**Điểm cần người duyệt xem lại bằng mắt:** thanh giờ làm việc (thanh từng múi giờ `bg-primary`, hàng "khung chung" `bg-success`), huy hiệu bước của List Utilities (`bg-primary`), khung QR nền trắng ở theme tối, thanh công cụ String Escape khi 8 định dạng xuống dòng ở màn hẹp.

## QR Code: chế độ "Đọc mã" — UI đã được chủ dự án duyệt (2026-12-22, gồm cả camera)

- **Thanh công cụ:** `Segmented` "Tạo mã | Đọc mã". "Tạo mã" giữ nguyên bố cục; "Đọc mã" chỉ còn `Segmented` này (không có nút chia sẻ).
- **Bố cục:** hai `Panel`, hai cột từ `lg`, dưới `lg` xếp dọc; dưới cùng là `Notice` về riêng tư.
- **Trái, "Ảnh mã QR":** vùng kéo thả viền đứt (chứa ảnh xem trước vẽ trên canvas, hoặc khung video khi quét); "Chọn ảnh" (nút chính), "Quét bằng camera" đổi thành "Dừng camera" tại chỗ (giữ focus), "Đổi camera" khi có hơn một thiết bị, "Xóa". Lỗi ảnh/camera: `ErrorBanner` ngay dưới.
- **Phải, "Nội dung đọc được":** `ValueRow` cho loại nội dung, từng trường và nội dung gốc; "Hiện mật khẩu" là `Checkbox` như bên "Tạo mã"; với URL có `Notice` cảnh báo, không tạo liên kết. `Notice` cảnh báo thêm khi mã Wi-Fi sai chuẩn hoặc dữ liệu không phải UTF-8.
- **Focus:** "Đổi camera" giữ nguyên (tạm vô hiệu bằng `aria-disabled`) trong lúc mở camera kia; sau "Xóa" focus về "Chọn ảnh".
- **Trạng thái:** trống, "Đang đọc mã…", "Đang mở camera…", "Đưa mã QR vào khung hình." (`role=status`).
