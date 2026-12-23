# Sona Windows x64

Mở Sona.exe trên Windows 10 hoặc 11 có kết nối mạng. Chương trình khởi chạy https://sona-moments.vercel.app/ ở cửa sổ Microsoft Edge riêng. Nếu không tìm thấy Edge, chương trình mở trình duyệt mặc định. Quyền camera và dữ liệu trình duyệt do hồ sơ trình duyệt hiện tại quản lý.

Bản này không chứa máy chủ, khóa quản trị hay mật khẩu. Khi có thay đổi giao diện và chức năng web, mở lại cửa sổ để tải phiên bản mới. Thoát hoặc tải lại sẽ kết thúc phiên Locket. Bản dựng chưa có chữ ký nhà phát hành.

## Biên dịch

Cài Go 1.23 trở lên, chạy ./build.ps1 trong PowerShell. Mã nguồn chỉ dùng thư viện chuẩn Go. So sánh SHA-256 với tệp kèm bản phát hành nếu tải bản dựng có sẵn.

## Kiểm tra trước khi phát hành

- Chạy node webtest.mjs từ thư mục gốc và bash test.sh trên macOS.
- Kiểm tra đăng nhập, đăng xuất, quyền camera, lịch, tin nhắn và người xem trên cả ba nền tảng. Chỉ dùng tài khoản thử nghiệm khi gửi.
- Giữ nhánh web và windows cùng phiên bản giao diện. Đồng bộ mã Swift từ main và cập nhật các kiểm thử tương đương.
