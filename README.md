# Sona
Ứng dụng macOS 26 cho Apple Silicon. Mã Swift độc lập. Bản tham khảo doi2523/Locket-Desktop v1.1.0 được giữ ở nhánh upstream-v1.1.0 cùng giấy phép MIT. Quá trình build không dùng mã thực thi của Locket Dio.

Chạy bash build.sh trong thư mục mã nguồn trên Mac có Command Line Tools. Mở Sona.dmg rồi kéo Sona vào Applications. Chữ ký ad hoc chỉ dùng cục bộ.
Kiểm thử bằng swiftc Store.swift Test.swift -o teststore && ./teststore.

- Bật camera bằng nút giữa, bấm lại để chụp, thêm chú thích rồi chọn dấu tích. Ảnh nhập được thu nhỏ tối đa 2400 px và lưu lại dạng JPEG theo ngày thêm.
- Lịch cho xem ảnh từng ngày. Bấm tên tháng để về tháng này. Rewind phát ảnh của năm đang xem.
- Liên hệ và nháp được nhập thủ công. Messages xử lý việc gửi theo lựa chọn của bạn. Không đọc lịch sử tin nhắn.
- Dữ liệu lưu trong ~/Library/Application Support/Sona (JPEG và JSON không mã hóa riêng). Nút thư mục mở vị trí đó. Hãy bảo vệ tài khoản Mac và bản sao lưu.
- Không đồng bộ tài khoản, bạn bè, tin nhắn hay ảnh từ Locket. Không gửi dữ liệu đến máy chủ riêng.
