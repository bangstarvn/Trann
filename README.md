# Galaxy 3D (Static — GitHub Pages)

Web 3D dải ngân hà thuần HTML/JS + Three.js, tối ưu cho cả máy tính và điện thoại (Messenger/Zalo), không cần cài Node.js hay bước build.

## 1. Thêm ảnh & nhạc nền
1. Chép ảnh (`.jpg`, `.png`, `.webp`, ...) vào thư mục `photos/`.
2. Nháy đúp `update-manifest.bat` để cập nhật `photos/manifest.json`.
   - Các tên file kỹ thuật (`photo_001`, `IMG_...`) sẽ tự động ẩn trên giao diện.
   - Nếu muốn hiện lời nhắn dưới 1 ảnh cụ thể, mở `photos/manifest.json` và sửa `caption` của ảnh đó.
3. *(Tùy chọn)* Thả bài nhạc nền yêu thích vào thư mục gốc và đặt tên là `music.mp3`. Nếu chưa có `music.mp3`, web tự phát giai điệu không gian nhẹ tích hợp sẵn.

## 2. Sửa chữ mở đầu & lời chúc Mặt Trời
Mở `config.js` để sửa mục `intro` (màn hình mở đầu) và `sunWish` (lời chúc hiện dần khi nhấn vào Mặt Trời ở giữa).

## 3. Chạy thử & đẩy lên GitHub Pages
- Xem thử trên máy: nháy đúp `serve.bat` (`http://localhost:8080`).
- Đẩy toàn bộ thư mục lên nhánh `main` của repo GitHub → **Settings → Pages → Deploy from a branch (`main` / `/root`)**.
