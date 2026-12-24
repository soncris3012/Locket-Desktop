# Sona Android 1.20

[Tải Sona.apk](https://github.com/soncris3012/Locket-Desktop/releases/latest/download/Sona.apk) · Android 8 trở lên.

Giao diện Android gốc bằng Java. Mở ứng dụng sau khi cập nhật từ 1.19 và đăng nhập lại. Phiên trình duyệt cũ vẫn tách biệt. Mã làm mới được mã hóa bằng khóa trong Android Keystore. Đăng xuất xóa phiên cục bộ.

- Xem lịch sử theo lưới, mở ảnh, video và danh sách người xem khi tài khoản có quyền.
- Đọc hội thoại, gửi tin nhắn cá nhân. Bấm danh sách để mở lại tin mới.
- Dùng ứng dụng camera hệ thống hoặc chọn ảnh, MP4. Xem trước và xác nhận trước khi chia sẻ với tất cả bạn bè. Ảnh được cắt vuông. MP4 tối đa 10 giây và 10 MB, gửi nguyên tệp cả âm thanh và siêu dữ liệu.

Bản đầu chưa kiểm tra trên thiết bị thật. Đây là ứng dụng độc lập, các dịch vụ Locket có thể thay đổi hoặc từ chối yêu cầu.

Build with JDK 17+, Android platform 35 and Build Tools 35.0.1. Set JAVA_HOME, BUILD_TOOLS (directory), ANDROID_JAR, OUTPUT (absolute APK path), KEYSTORE (PKCS12, alias sona) and PASSFILE (password file outside repository). Run `bash build.sh`. Tests in tests/ApiTest.java use org.json:json:20240303 before android.jar on the JVM classpath.
