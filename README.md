# Webcam FX (MVP)

Web tool dùng webcam realtime, chạy 100% trên trình duyệt (không cần server xử lý), với 6 lớp effect:

1. **ASCII**: biến video thành ký tự. Chỉnh: kích thước ô, bộ ký tự, màu, tương phản, độ sáng, đảo sáng/tối.
2. **Blob Tracking**: phát hiện vùng chuyển động (hoặc vùng sáng/tối), vẽ khung cyan kèm toạ độ `x,y` và đường nối giữa các blob kiểu HUD. Chỉnh: nguồn phát hiện, ngưỡng, số blob, kích thước tối thiểu, độ lớn khung, làm mượt, nền, bật/tắt khung vuông, đường nối, nhãn.
3. **Depth Gradient Motion**: depth giả lập từ độ sáng, tô gradient màu, chuyển động để lại vệt. Chỉnh: bảng màu, độ dài vệt, độ nhạy, độ mềm, số lớp, màu vệt, đảo depth.

4. **Pixel Sort**: sắp xếp lại các đoạn pixel có độ sáng nằm giữa ngưỡng thấp/cao, tạo vệt glitch. Chỉnh: hướng (0/90/180/270°), sắp theo (độ sáng/hue/bão hoà), ngưỡng thấp, ngưỡng cao, độ dài vệt, độ phân giải, xem mask.
5. **Receipt Scans**: giả lập bản in nhiệt/photocopy đen trắng lấm tấm trên giấy, có vệt mực nhạt và glitch dòng quét. Chỉnh: kích thước hạt, ngưỡng mực, tương phản, độ lấm tấm, vệt nhạt, glitch, màu giấy, viền giấy.

6. **Text**: chèn chữ lên video. Chỉnh: nội dung (nhiều dòng), font, cỡ chữ, tracking, leading, căn lề, vị trí, xoay, màu, đậm/nghiêng/IN HOA. Text effect: **Dot** (chữ thành chấm halftone) và **Grunge** (chữ bị mòn, lấm tấm, xước). Đặt lớp Text phía trên Receipt Scans / Pixel Sort để chữ cũng bị ăn effect đó.

## Chồng nhiều effect (lớp)

Ở mục **Lớp effect** bên trái, bấm *+ Thêm effect…* để thêm lớp. Các lớp chạy từ trên xuống: lớp sau xử lý ảnh mà lớp trước tạo ra (ví dụ ASCII rồi Blob Tracking vẽ khung lên ảnh ASCII).
Mỗi lớp có: ● bật/tắt, ↑ ↓ đổi thứ tự, × xoá, và **Độ mạnh lớp** để trộn với ảnh bên dưới. Bấm vào tên lớp để hiện tinh chỉnh của lớp đó.

Chung: lật gương, chụp ảnh PNG, bộ đếm FPS.
Phím tắt: `1`–`6` thêm / bật / tắt lớp tương ứng, `S` chụp ảnh, `H` ẩn/hiện menu.

## Cách chạy

Webcam chỉ mở được trên `localhost` hoặc `https`, nên cách chắc chắn nhất là chạy một server tĩnh nhỏ.

**Cách 1 (Python, có sẵn trên đa số Mac):**

```bash
cd ~/Library/Mobile\ Documents/com~apple~CloudDocs/ascii\ tool\ web
python3 -m http.server 8000
```

Rồi mở **http://localhost:8000** bằng Chrome, bấm *Cho phép* khi được hỏi quyền camera.

**Cách 2 (Node):** `npx serve .` trong thư mục này, rồi mở địa chỉ nó in ra.

**Cách 3 (nhanh nhất, chỉ Chrome):** kéo thả `index.html` vào Chrome. Safari sẽ không cho mở webcam theo cách này.

## Cấu trúc

```
index.html
style.css
js/app.js              # webcam, UI, vòng lặp render, chụp ảnh
js/filters/ascii.js
js/filters/blob.js
js/filters/depth.js
js/filters/pixelsort.js
js/filters/receipt.js
js/filters/text.js
```

Mỗi filter là một object `{ id, label, controls, render(env) }` đăng ký vào `window.Filters`. Muốn thêm filter mới: tạo file trong `js/filters/`, thêm `<script>` trong `index.html` và thêm id vào mảng `ORDER` trong `app.js`.
