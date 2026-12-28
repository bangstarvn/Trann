# Galaxy 3D (Static — GitHub Pages)

Web 3D dải ngân hà thuần HTML/JS + Three.js, không cần cài Node.js hay bước build.

## 1. Thêm ảnh
1. Chép ảnh (`.jpg`, `.png`, `.webp`, ...) vào thư mục `photos/`.
2. Nháy đúp `update-manifest.bat` (hoặc chạy `powershell -ExecutionPolicy Bypass -File .\update-manifest.ps1`).
   Có thể mở `photos/manifest.json` để sửa lại `caption` cho từng hành tinh.

## 2. Chạy thử trên máy
- Nháy đúp `serve.bat` để mở server tĩnh tại `http://localhost:8080`.
- Hoặc mở thẳng `index.html` rồi nhấn nút **Chọn ảnh** ở thanh công cụ phía dưới để xem thử ngay.

## 3. Đẩy lên GitHub Pages
1. Tạo repo mới trên GitHub và push toàn bộ thư mục này lên nhánh `main`.
2. Vào **Settings → Pages → Build and deployment**: chọn `Deploy from a branch`, nhánh `main`, thư mục `/ (root)` → **Save**.
3. Sau ~1 phút, trang sẽ chạy tại `https://<username>.github.io/<repo>/`.

## Tùy chỉnh nhanh
Mở `config.js` để đổi tiêu đề, màu ngân hà, tốc độ quỹ đạo, hoặc chế độ hành tinh mặc định (`orb` / `sphere`).
