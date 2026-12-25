# Sona Native · bản thử nghiệm cho Windows và macOS

Mục tiêu là chuyển các luồng Sona Web 1.23 sang giao diện Rust dùng eframe/egui và OpenGL. Bản này độc lập với Sona đang cài. Chưa được xác nhận tương đương hoàn toàn với ứng dụng 1.23. Bản Windows x64 chưa ký. Không có WebView, Edge hay máy chủ cục bộ.

## Dùng thử an toàn

Giải nén bản Windows rồi chạy Demo.cmd hoặc chọn “Dùng thử ngoại tuyến” ở màn hình đầu. Giao diện hiện nhãn DEMO, có 80 ảnh tạo bằng mã, bạn bè, tin nhắn và lượt xem mẫu. Trong demo, các thao tác gửi và đăng được mô phỏng, không đồng bộ sang Locket. Đăng xuất để xóa phiên. Camera thật chỉ mở khi bấm nút bật camera.

Từ bản mã nguồn, dùng Rust stable và Cargo trong thư mục chứa Cargo.toml. Windows cần công cụ build C++ cho MSVC. Mac cần Xcode Command Line Tools.

```sh
cargo run --locked --release -- --demo
cargo run --locked --release --bin slideshow
```

Lệnh thứ hai mở trình chiếu cục bộ từ bản nguyên mẫu trước. Kéo các ảnh JPG, PNG hoặc WebP vào cửa sổ.

## Tính năng có trong mã

- Đăng nhập email và mật khẩu qua Firebase, gia hạn phiên trong bộ nhớ. Tài khoản thật cần biến môi trường SONA_FIREBASE_API_KEY là cấu hình client Firebase hợp lệ do chủ dự án cung cấp khi khởi động. Không kèm khóa hay tài khoản. Không nhập khóa quản trị. Trên Mac, chạy trực tiếp binary từ terminal đã có biến này.
- Đọc Firestore, tải thêm trang, làm mới khi cửa sổ có tiêu điểm, lọc video, lọc theo bạn bè và lịch. Lịch và bộ lọc chỉ dùng các trang đã tải. Dùng “Tải tên” để tra tên và ảnh đại diện của tối đa 10 hồ sơ mỗi lần.
- Lưới tự điều chỉnh số cột, chỉ tạo ô nằm trong vùng hiển thị. Bộ nhớ đệm giới hạn 96 ảnh nhỏ và 3 ảnh lớn. Mở ảnh, sao chép ảnh vào clipboard, lưu PNG, xem người xem bài của bạn, trả lời ảnh bạn bè, nhắn tin cá nhân và chọn emoji. Phông chữ có thể hiển thị tên thay cho một số emoji.
- Trình chiếu chọn 60 ảnh mới nhất trong bộ lọc, đảo thứ tự, phát mỗi hai giây. Phím mũi tên chuyển ảnh, Space tạm dừng hoặc phát lại, Esc đóng. Tạm ngưng khi mất tiêu điểm.
- Chọn ảnh, kéo thả hoặc chụp. Cắt vuông tối đa 1080 px, tạo WebP và thêm chú thích. Video MP4 tối đa 30 giây và 10 MB, giữ cả âm thanh gốc. Gửi bài cho toàn bộ bạn bè cần xác nhận. Khi trạng thái chưa rõ, kiểm tra lịch sử tối đa ba lần và chặn đăng lại cho tới khi xử lý bài chờ. Trạng thái này chỉ giữ trong phiên. Kiểm tra điện thoại trước khi gửi lại.
- Trong chế độ tài khoản thật, nút gửi tin và xác nhận đăng tạo yêu cầu thật. Không dùng để thử trên tài khoản chính khi chưa xác minh tích hợp.
- Cài đặt lưu màu, chế độ sáng tối, số cột và tên thiết bị vào SonaNative/appearance.json trong APPDATA hoặc ~/Library/Application Support. Không lưu mật khẩu và token vào tệp này.

## Phiên và đồng bộ

- Mặc định chỉ dùng phiên trong bộ nhớ. Nếu bật lưu phiên trước khi đăng nhập, ứng dụng lưu một mã gia hạn và ID tài khoản trong Windows Credential Manager hoặc macOS Keychain. Lần sau bấm “Mở phiên đã lưu”. Đăng xuất phiên đó để xóa, hoặc chọn “Xóa phiên đã lưu” ngay màn hình đăng nhập. Chế độ demo không mở hay ghi phiên.
- Đồng bộ với Web trong Cài đặt cần biến SONA_PREFERENCES_API_KEY và tài khoản Firebase cài đặt riêng. Chỉ đồng bộ hai trường theme và columns. Web giới hạn 3 đến 5 cột và ánh xạ hai chủ đề night, plum sang tối, sáng. Sau khi tải, chọn lưu giao diện để giữ cài đặt trên máy.

## Camera và MP4

Cần FFmpeg, ffprobe và ffplay bên ngoài. Các chương trình không đi kèm. Thêm thư mục chứa chúng vào PATH, trên macOS cũng hỗ trợ /opt/homebrew/bin và /usr/local/bin. Cấp quyền camera cho ứng dụng khi được hỏi. Windows dùng DirectShow, macOS dùng AVFoundation. Bấm Tìm camera, chọn thiết bị, bật camera, chụp rồi xem trước. Nếu không dò được, nhập tên DirectShow hoặc chỉ số thiết bị trên Mac. Video phát bằng cửa sổ ffplay. Tệp tạm được xóa khi xử lý xong bình thường.

## Kiểm thử và đóng gói

```sh
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
cargo test --locked -- --include-ignored
```

Lệnh cuối bao gồm test cần ffmpeg, tự tạo video ngắn không có âm thanh. Không gửi ảnh hay tin nhắn thật trong các test. Chạy scripts/windows.ps1 trong PowerShell hoặc bash scripts/macos.sh trên Mac. Script Mac tạo bundle ký ad hoc và DMG theo kiến trúc máy, chưa công chứng. Đây là script đóng gói chưa chạy trên máy đích.

## Phạm vi đã xác minh

- Rust 1.101 trên Linux, 22 test đạt gồm 2 test thư viện và 20 test ứng dụng. Đã kiểm tra các khung hình egui 360 × 720 và 1280 × 720 bằng dữ liệu giả, điều hướng bàn phím và video tổng hợp. Xvfb không mở được socket hiển thị, chưa kiểm tra cửa sổ thật.
- Build Linux debug và Windows x64 GNU release. Đã kiểm tra kiểu cho Windows MSVC x64 và macOS Apple Silicon. Chưa chạy trên Windows hoặc Mac, chưa có DMG. Không có benchmark tốc độ so với Swift hoặc Web.
- Chưa xác nhận API thật, tải lên, giao nhận tin, lịch sử xem, camera, quyền hệ điều hành hoặc phát video trên máy đích. Chưa kiểm chứng kho khóa hệ điều hành và đồng bộ cài đặt bằng tài khoản thật. Chưa có trọn bộ biểu tượng Web hoặc lịch sử cảm xúc đầy đủ. Chưa hỗ trợ chia sẻ qua bảng chia sẻ hệ điều hành. 11 màu giao diện là màu nhấn, không tái tạo nguyên bộ giao diện Web.

Khi kiểm thử bản phát hành, kiểm tra quyền camera từ chối và được cấp, đóng cửa sổ khi đang xem trước, chuyển thiết bị, ngắt mạng giữa lúc tải tệp, phân trang, hết phiên và đăng xuất. Đo thời gian khởi động, bộ nhớ và độ trễ chuyển ảnh trên cùng thiết bị, cùng bộ ảnh.

## Photobooth và quay 30 giây

Vào Camera, bật thiết bị và chọn Photobooth 2×2. Bấm chụp khi đã căn xong từng ảnh. Sona đếm 3 giây, hiển thị ảnh và chờ bạn. Chọn ô bất kỳ để chụp lại, sau đó nhấn Ghép 4 ảnh để tạo ảnh vuông 1080 × 1080. Nút Hủy bỏ cả lượt chụp. Chọn Quay 30 giây để thu video vuông 720p (mặc định tắt micro, trên Windows nhập tên micro DirectShow khi bật), nhấn Dừng quay để kết thúc sớm. Cần FFmpeg có bộ mã hóa libx264 và ffprobe để kiểm tra tệp. Xem trước và xác nhận riêng trước khi đăng. Máy chủ có thể áp dụng giới hạn khác cho từng tài khoản.
