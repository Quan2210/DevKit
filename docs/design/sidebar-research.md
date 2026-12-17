# Tham khảo thiết kế sidebar (12 site hiện đại cho dev)

Cách làm: mở từng site trong trình duyệt ở màn 1440x900, chụp vùng sidebar. Với shadcn/ui và Tailwind CSS có đo thêm bằng script (kích thước, cỡ chữ, bo góc). Các site còn lại chỉ xem bằng mắt, nên số liệu cho chúng là ước lượng.
Ngày xem: 2026-12-17. Các site có thể đổi giao diện sau này.

## Bảng quan sát

| Site | Rộng | Nhóm cha | Mục con | Mục đang chọn | Điểm đáng học |
|---|---|---|---|---|---|
| [shadcn/ui](https://ui.shadcn.com/docs/components/button) | 224px (đo) | nhãn nhỏ 12px, màu mờ, không viền, không nền | cao 30px, chữ 12,8px, bo 8px, không icon | chữ sáng + nền chìm nhẹ | Rất thoáng: chỉ nhãn nhỏ và khoảng trắng, không hộp, không đường kẻ |
| [Tailwind CSS](https://tailwindcss.com/docs/installation/using-vite) | 288px (đo) | CHỮ HOA 12px, giãn chữ 1,2px, màu mờ | chữ 14px, cao 24px, không icon | chữ đậm 600 và sáng hơn | Nhãn nhóm chữ hoa nhỏ là cách phân cấp rõ nhất với ít "mực" nhất; có thanh dọc mảnh bên trái danh sách con |
| [Vercel Docs](https://vercel.com/docs/getting-started-with-vercel) | khoảng 250px | nhãn nhỏ mờ, có chevron ở mục có con | khoảng 32px | nền đặc bo tròn, chữ trắng | Ô tìm kiếm ghim đầu sidebar, có gợi ý phím tắt (⌘K) |
| [Supabase Docs](https://supabase.com/docs/guides/auth) | khoảng 260px | chữ hoa rất nhỏ, đứng trên đường kẻ mảnh | chữ nhỏ, sát nhau | chữ đổi màu xanh, không nền | Icon chỉ có ở mục cấp cao nhất; nhóm cách nhau bằng khoảng trắng lớn |
| [Stripe Docs](https://docs.stripe.com/payments) | khoảng 250px | chữ hoa nhỏ, có mũi tên thu gọn cả sidebar | cây 2–3 cấp, thụt vào ~12px | chữ đổi màu xanh (ảnh nhỏ, chưa xác nhận có nền hay thanh nhấn) | Nhãn nhóm chữ hoa nhỏ, mục có con có chevron; thanh tab ngang trên cùng chọn "bộ menu" |
| [Next.js Docs](https://nextjs.org/docs) | khoảng 260px | tiêu đề đậm, chevron bên trái | thụt vào, chữ nhỏ hơn | chữ đậm hơn + nền xám nhạt | Hai cấp rõ: cấp 1 đậm, cấp 2 nhạt và thụt |
| [Astro Docs](https://docs.astro.build/en/getting-started/) | khoảng 260px | chữ đậm vừa, chevron bên phải | thụt nhẹ, chữ mờ hơn | nền tím nhạt + chữ tím | Tab lớn ở đầu (Tutorial / Guide / Reference) chọn "bộ menu" đang xem; chevron đặt bên phải |
| [GitHub Docs](https://docs.github.com/en/get-started) | khoảng 270px | mục cha đậm, chevron bên phải | thụt, cùng cỡ chữ | chưa xem được trang con nên chưa rõ | Mục cha là hàng rộng có chevron bên phải; thanh cuộn riêng cho sidebar |
| [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/flex) | khoảng 280px | mục có con có mũi tên nhỏ | chữ mono, danh sách rất dài | mục đang xem nổi bật hơn bằng màu chữ và nền (ảnh nhỏ, chưa đo) | Ô lọc ("Filter") ghim đầu danh sách dài |
| [IT Tools](https://it-tools.tech/) | khoảng 300px | nhãn nhóm nhỏ, mờ | icon bên trái MỌI mục, cao khoảng 40px | nền chìm | Cùng loại sản phẩm với DevKit: dùng icon ở từng công cụ, nhóm chỉ là nhãn |
| [10015 Tools](https://10015.io/) | không có sidebar | — | — | — | Tìm kiếm là cách chính để vào công cụ, không có menu cây |

## Điểm chung rút ra

1. **Nhóm cha là nhãn chứ không phải một hộp.** Tailwind, shadcn, Supabase, IT Tools đều dùng nhãn nhỏ (11–12px), thường chữ hoa, màu mờ. Không site nào tô nền nguyên hàng cho nhóm như sidebar hiện tại của DevKit.
2. **Phân cấp bằng ba thứ: cỡ chữ, màu và khoảng trắng.** Nhóm cách nhóm 16–24px; mục trong nhóm cách nhau 2px. Đường kẻ ngang giữa các nhóm hầu như không có.
3. **Mục con thụt vào một bậc** (Next.js, Astro, Stripe). Tailwind dùng thêm thanh dọc mảnh bên trái danh sách. Thanh dọc giúp mắt đi theo cột và là chỗ có thể gắn dấu "đang chọn".
4. **Trạng thái đang chọn rõ nhưng nhẹ:** nền chìm nhẹ + chữ đổi màu (Vercel, shadcn, Astro, Stripe), hoặc chỉ đổi màu chữ (Supabase). Trong những site mình xem, không site nào dùng nền đặc màu chủ đạo cho cả hàng.
5. **Icon:** site tài liệu thường không có icon ở mục con; riêng IT Tools (công cụ, như DevKit) có icon ở mọi mục. Icon giúp nhận diện nhanh khi thu gọn thành thanh icon.
6. **Tìm kiếm ghim ở đầu sidebar** (Vercel, MDN), có gợi ý phím tắt. DevKit đang có ô tìm ở thanh trên.
7. **Độ rộng 224–290px.** DevKit hiện khoảng 208px (chật hơn).
8. **Sticky đầu và thanh cuộn mảnh**; phần dưới mờ dần để biết còn nội dung.

## So với sidebar hiện tại của DevKit

| Hạng mục | Hiện tại | Hướng tham khảo |
|---|---|---|
| Nhóm cha | Hộp nền xám, chữ hoa đậm, thêm số đếm | Nhãn chữ hoa nhỏ mờ, có chevron, bỏ nền; số đếm chỉ hiện khi thu gọn |
| Đường kẻ giữa nhóm | Có, ở mọi nhóm | Bỏ, thay bằng khoảng trắng lớn hơn |
| Mục con | Thụt 16px, có thanh dọc | Giữ thanh dọc, đưa dấu "đang chọn" lên thanh dọc |
| Đang chọn | Nền xám nhạt + chữ màu chủ đạo | Nền chủ đạo nhạt + chữ chủ đạo + thanh nhấn 2px |
| Độ rộng | khoảng 208px | 240px |
| Hàng | cao 32px | 34px, chữ 13,5px |
