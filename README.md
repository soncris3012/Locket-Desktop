# Sona
Ứng dụng macOS 26 cho Apple Silicon. Mã Swift độc lập. Bản tham khảo doi2523/Locket-Desktop v1.1.0 được giữ ở nhánh upstream-v1.1.0 cùng giấy phép MIT. Quá trình build không dùng mã thực thi của Locket Dio.

Chạy bash build.sh trong thư mục mã nguồn trên Mac có Command Line Tools. Mở Sona.dmg rồi kéo Sona vào Applications. Chữ ký ad hoc chỉ dùng cục bộ.
Kiểm thử bằng swiftc Store.swift Test.swift -o teststore && ./teststore.

- Bật camera bằng nút giữa, bấm lại để chụp, thêm chú thích rồi chọn dấu tích. Ảnh nhập được thu nhỏ tối đa 2400 px và lưu lại dạng JPEG theo ngày thêm.
- Lịch cho xem ảnh từng ngày. Bấm tên tháng để về tháng này. Rewind phát ảnh của năm đang xem.
- Liên hệ và nháp được nhập thủ công. Messages xử lý việc gửi theo lựa chọn của bạn. Không đọc lịch sử tin nhắn.
- Dữ liệu lưu trong ~/Library/Application Support/Sona (JPEG và JSON không mã hóa riêng). Nút thư mục mở vị trí đó. Hãy bảo vệ tài khoản Mac và bản sao lưu.
- Tab trái tim thử nghiệm đọc ảnh gần đây và bạn bè của Locket. Không gửi tin nhắn hoặc đăng ảnh lên Locket.

## Sona 1.1
Chỉ dùng tài khoản của bạn. Kết nối không chính thức, có thể bị từ chối. Email và mật khẩu đi trực tiếp đến Google Firebase Auth. Cấu hình công khai lấy từ Firebase Hosting của dự án locket-4252a. Token chỉ giữ trong RAM, không qua proxy bên thứ ba. Khi đăng xuất, bản sao đã lưu thủ công trong Kỷ niệm Mac vẫn còn. Không nhập mã OTP hoặc token vào ứng dụng.
Bảng tin đọc trang mới nhất từ api.locketcamera.com, danh sách tối đa 300 liên hệ từ Firestore. Khi tab Locket hoạt động và lần tải trước thành công, ứng dụng kiểm tra lại sau 90 giây. Chỉ ảnh tĩnh, không tải toàn bộ lịch sử. Chưa xác minh kết nối bằng tài khoản thật.
Tham khảo định dạng dữ liệu của itskevinz/locket-mini. Không dùng mã kích hoạt Gold, dịch vụ proxy, hoặc cơ chế giả lập chứng thực thiết bị.
Kiểm thử ngoại tuyến bằng swiftc Store.swift Locket.swift CloudTest.swift -o testcloud && ./testcloud.
