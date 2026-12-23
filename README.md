# DevKit

Bộ công cụ nhỏ gọn cho developer, chạy hoàn toàn trên trình duyệt. **Nội dung bạn dán vào không rời khỏi máy**: mọi công cụ xử lý ngay trong trình duyệt. Bản chạy tại kunkit.quanman22102000.workers.dev gửi [thống kê lượt dùng ẩn danh](#thống-kê-lượt-dùng).

## Công cụ

| Nhóm | Tool | Mô tả |
|---|---|---|
| Data Tools | JSON Formatter & Validator / Editor | Format, minify, validate, sửa dạng cây, truy vấn, so sánh |
| Data Tools | XML Formatter & Validator | Format, minify, báo lỗi theo dòng/cột |
| Encoding | JWT Decoder | Giải mã header, payload, kiểm tra hạn token |
| Encoding | Base64 Encoder/Decoder | Mã hoá / giải mã văn bản |
| Generator | UUID Generator | Sinh UUID hàng loạt |
| Writing & Docs | Markdown Preview | Xem trước Markdown (đã sanitize, không tải ảnh ngoài) |
| Color Tools | Color Picker, Palette Generator, Contrast Checker, CSS Gradient Generator | Chọn, tạo bảng màu, kiểm tra tương phản WCAG, tạo gradient |

Giao diện có sẵn chế độ sáng/tối và hỗ trợ đa ngôn ngữ.

## Cách dùng

1. Mở trang chủ, chọn tool ở thanh điều hướng hoặc ô tìm kiếm nhanh.
2. Dán hoặc nhập dữ liệu vào khung bên trái (input); kết quả hiện ở khung bên phải (output).
3. Dùng các nút ở giữa/trên đầu để chuyển chế độ, sao chép hoặc tải kết quả.

Dữ liệu chỉ nằm trong bộ nhớ của trình duyệt; tắt tab là mất, không có gì được lưu trên server.

## Thống kê lượt dùng

Chỉ bản chạy tại `https://kunkit.quanman22102000.workers.dev` gửi số liệu về KunHub (`src/lib/analytics.ts`). Bản local và preview không gửi gì. GitHub Pages chỉ chuyển hướng sang địa chỉ này (`redirect/index.html`).

- **Gửi:** tên công cụ (tên cố định trong danh mục; trang khác là `other`), loại thao tác (mở trang, dùng, sao chép, tải), thời điểm, loại thiết bị, mã sự kiện và mã phiên ngẫu nhiên.
- **Một lượt dùng:** format JSON/XML, tải hoặc sao chép QR vừa tạo, đọc được một mã QR (tính mỗi lần). Công cụ khác tính một lần cho mỗi lượt mở trang, ở thao tác đầu tiên. Mỗi lần sao chép hoặc tải còn được đếm riêng.
- **Không gửi:** nội dung nhập, kết quả, tên tệp, đường dẫn đầy đủ, query, hash. Không dùng cookie.
- **Tắt trên một thiết bị:** mở Console, chạy `localStorage.setItem("kun:kunkit-production", "off")` rồi tải lại trang.

## Clone và chạy trên máy

### Yêu cầu

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) **>= 22.22.0** (xem `.nvmrc`; có thể dùng `nvm use` / `fnm use`)

### Các bước

```bash
git clone https://github.com/Quan2210/DevKit.git
cd DevKit
npm install
npm run dev
```

Mở địa chỉ hiển thị trong terminal (thường là http://localhost:5173).

### Chạy bản build như production

```bash
npm run build
npm run serve
```

Mở http://localhost:4173. Bản build nằm trong thư mục `stage/` và là site tĩnh, có thể đưa lên Cloudflare hoặc bất kỳ static hosting nào.

### Deploy lên Cloudflare (gói Free)

Trong Cloudflare, chọn Workers & Pages, Create, nối repo GitHub, rồi điền:

| Ô | Giá trị |
|---|---|
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` (đọc `wrangler.jsonc`, phục vụ thư mục `stage/`) |
| Build variables | `NODE_VERSION=22`, `VITE_SITE_URL=<địa chỉ thật của site>`, vd `https://kunkit.quanman22102000.workers.dev` |

Không đặt `VITE_BASE` (Cloudflare phục vụ ở gốc domain). Tên project trong `wrangler.jsonc` (`kunkit`) phải trùng tên project trên Cloudflare. Biến lúc build đặt ở **Build variables**, không phải ở Variables and Secrets.

### Cấu hình (tuỳ chọn)

Sao chép `.env.example` thành `.env` nếu cần đổi:

| Biến | Ý nghĩa | Mặc định |
|---|---|---|
| `VITE_BASE` | Base path khi deploy (có `/` đầu và cuối), vd `/DevKit/` | `/` |
| `VITE_SITE_URL` | Origin của site (không kèm base path), dùng cho canonical, og:url, sitemap | `http://localhost:4173` |

## Lệnh thường dùng

| Lệnh | Tác dụng |
|---|---|
| `npm run dev` | Chạy dev server |
| `npm run build` | Build site tĩnh vào `stage/` |
| `npm run serve` | Phục vụ bản build để xem thử |
| `npm test` | Unit test (Vitest) |
| `npm run test:e2e` | E2E test (Playwright) |
| `npm run typecheck` / `npm run lint` | Kiểm tra type và lint |
| `npm run verify` | Chạy toàn bộ kiểm tra: typecheck, lint, test, build, SEO, bundle size |

Lần đầu chạy E2E có thể cần `npx playwright install`.

## Công nghệ

React 19, React Router (SPA, prerender), TypeScript, Vite, Tailwind CSS 4, CodeMirror 6, Vitest, Playwright.

## Giấy phép

[MIT](LICENSE)

## Tài liệu

- [Requirements (PRD)](docs/01_DevKit_Requirements_v1.1.md)
- [Design System](docs/02_DevKit_Design_System_v1.1.md)
