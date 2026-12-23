# Sona Web
Production • https://sona-moments.vercel.app

Nhánh web chứa giao diện trong web/ và bản Mac ở thư mục gốc. Chạy node webtest.mjs. Xem cục bộ bằng python3 -m http.server 8080 --directory web. Triển khai bằng vercel deploy --prod trong web/ cho dự án sona-web-soncris3012.

Chọn Chụp ảnh để bật camera hoặc chọn tệp. Khi xác nhận, ảnh vuông WebP được gửi trực tiếp tới Firebase Storage và Locket cho tất cả bạn bè. Sau khi đăng nhập, ứng dụng mở Chụp ảnh. Chọn hội thoại để xem từng trang 80 tin, tin mới ở dưới. Bấm Tải thêm để xem phần cũ. Kỷ niệm và Bạn bè dùng cùng tài khoản. Cho phép gửi văn bản trong hội thoại cá nhân. Không hỗ trợ nhóm bên ngoài Firestore hay lưu tin nhắn ngoại tuyến. Dịch vụ Locket không chính thức có thể giới hạn quyền đọc từ trình duyệt.

Email và mật khẩu được gửi từ trình duyệt tới Firebase Auth. Phiên được gia hạn qua Firebase. Trình duyệt lưu mã gia hạn trong IndexedDB. Đăng xuất khi dùng máy chung. Ảnh và tin nhắn đọc trực tiếp từ Firestore của Locket. Không lưu nội dung vào dự án SQL. Tuỳ chọn giao diện có thể lưu trên máy hoặc đồng bộ qua tài khoản Firebase email đã tồn tại ở database-f972e. Bộ sưu tập sona_preferences chỉ chứa theme và columns. sona.rules là đoạn bổ sung, không dùng để thay toàn bộ quy tắc dự án. config.js chỉ chứa cấu hình ứng dụng web Firebase công khai. Không đưa tài khoản dịch vụ hay tệp .env lên GitHub.

## Quản trị phiên web
Trang /admin dùng khóa riêng (SHA-256 của khóa nằm trong SONA_ADMIN_HASH). Giữ khóa ngoài Git và thư mục triển khai. Trang tự đăng xuất sau 15 phút. Chỉ máy khách đồng ý mới gửi nhịp hoạt động khi trang hiển thị. Thông tin chỉ là ước tính theo trình duyệt và khu vực mạng, không xác minh danh tính. Dữ liệu mã hóa trên Blob riêng, dọn mỗi ngày sau 7 ngày. CRON_SECRET cũng được dùng để dẫn xuất khóa mã hóa nên thay đổi biến này làm phiên cũ không thể đọc được.
