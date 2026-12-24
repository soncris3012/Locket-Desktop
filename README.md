# Sona · Locket trên máy tính và Android

[![Tải macOS](https://sona-moments.vercel.app/api/badge?os=mac)](https://github.com/soncris3012/Locket-Desktop/releases) [![Tải Windows](https://sona-moments.vercel.app/api/badge?os=win)](https://github.com/soncris3012/Locket-Desktop/releases) [![Tải Android](https://sona-moments.vercel.app/api/badge?os=android)](https://github.com/soncris3012/Locket-Desktop/releases)

Ứng dụng độc lập cho người dùng Locket. Dùng tài khoản của chính bạn để xem kỷ niệm, chụp và đăng ảnh, trò chuyện cá nhân. Dữ liệu hiển thị phụ thuộc vào quyền Locket cung cấp.

| Nền tảng | Mở hoặc tải bản mới nhất | Yêu cầu |
| --- | --- | --- |
| Web | [Mở Sona Web](https://sona-moments.vercel.app/) | Trình duyệt hiện đại |
| Windows | [Tải Sona.exe](https://github.com/soncris3012/Locket-Desktop/releases/latest/download/Sona.exe) | Windows 10/11 x64, Internet |
| [Android](https://github.com/soncris3012/Locket-Desktop/tree/android/android) | [Tải Sona.apk](https://github.com/soncris3012/Locket-Desktop/releases/latest/download/Sona.apk) | Android 8 trở lên, ứng dụng gốc · đăng nhập lại khi nâng cấp từ 1.19 |
| Mac | [Tải Sona.dmg](https://github.com/soncris3012/Locket-Desktop/releases/latest/download/Sona.dmg) | macOS 26 trở lên, Apple Silicon |

[Thông tin bản phát hành](https://github.com/soncris3012/Locket-Desktop/releases/latest) · [SHA-256](https://github.com/soncris3012/Locket-Desktop/releases/latest/download/SHA256SUMS)

**Windows** mở Sona Web trong cửa sổ Edge hoặc trình duyệt mặc định. Tệp EXE chưa ký số và chưa kiểm thử trên máy Windows thực.

**Mac** mở DMG rồi kéo Sona vào Applications. Ứng dụng ký ad hoc và chưa được Apple công chứng. Nếu hệ điều hành chặn ứng dụng, bạn có thể dùng bản web.

## Mã nguồn

[macOS](https://github.com/soncris3012/Locket-Desktop/tree/main) · [Web](https://github.com/soncris3012/Locket-Desktop/tree/web/web) · [Windows](https://github.com/soncris3012/Locket-Desktop/tree/windows/windows)

<details>
<summary>Hướng dẫn phát triển và ghi chú phiên bản cũ</summary>

Ứng dụng macOS 26 cho Apple Silicon. Mã Swift độc lập. Bản tham khảo doi2523/Locket-Desktop v1.1.0 được giữ ở nhánh upstream-v1.1.0 cùng giấy phép MIT. Quá trình build không dùng mã thực thi của Locket Dio.

Chạy bash build.sh trong thư mục mã nguồn trên Mac có Command Line Tools. Mở Sona.dmg rồi kéo Sona vào Applications. Chữ ký ad hoc chỉ dùng cục bộ.
Kiểm thử bằng swiftc Store.swift Test.swift -o teststore && ./teststore.

- Bật camera bằng nút giữa, bấm lại để chụp, thêm chú thích rồi chọn dấu tích. Ảnh nhập được thu nhỏ tối đa 2400 px và lưu lại dạng JPEG theo ngày thêm.
- Lịch cho xem ảnh từng ngày. Bấm tên tháng để về tháng này. Rewind phát ảnh của năm đang xem.
- Liên hệ và nháp được nhập thủ công. Messages xử lý việc gửi theo lựa chọn của bạn. Không đọc lịch sử tin nhắn.
- Dữ liệu lưu trong ~/Library/Application Support/Sona (JPEG và JSON không mã hóa riêng). Nút thư mục mở vị trí đó. Hãy bảo vệ tài khoản Mac và bản sao lưu.
- Tab trái tim thử nghiệm đọc ảnh gần đây và bạn bè của Locket. Không gửi tin nhắn Locket.

## Sona 1.2
Chỉ dùng tài khoản của bạn. Kết nối không chính thức, có thể bị từ chối. Email và mật khẩu đi trực tiếp đến Google Firebase Auth. Cấu hình công khai lấy từ Firebase Hosting của dự án locket-4252a. Mã gia hạn lưu trong Keychain. Đăng xuất khi dùng máy chung. Khi đăng xuất, bản sao đã lưu thủ công trong Kỷ niệm Mac vẫn còn. Không nhập mã OTP hoặc token vào ứng dụng.
Bảng tin gộp ảnh mới và các trang lịch sử Firestore của tài khoản đến khi hết nextPageToken. Mở tab tim để xem, chọn Mọi người hoặc Ảnh của tôi. Nhấn ảnh cá nhân rồi chọn Ai đã xem để gửi yêu cầu đọc danh sách từ Locket. Chỉ có dữ liệu khi dịch vụ cấp quyền. Video phát trực tuyến. Lịch sử và danh sách người xem chỉ lưu trong phiên. Chưa xác minh bằng tài khoản thật.
Tham khảo định dạng dữ liệu của itskevinz/locket-mini. Không dùng mã kích hoạt Gold, dịch vụ proxy, hoặc cơ chế giả lập chứng thực thiết bị.
Kiểm thử ngoại tuyến bằng swiftc Store.swift History.swift Publish.swift Locket.swift CloudTest.swift -o testcloud && ./testcloud.

## Sona 1.3
Danh bạ tải song song với lịch sử. Lịch Locket nhóm theo ngày trên Mac, chọn một ngày để mở ảnh. Tab bạn bè lọc ảnh theo người và tách riêng danh bạ Messages. Không tải tin nhắn Locket. Đồng bộ định kỳ khi cửa sổ hoạt động. Phiên và mục lục ảnh không lưu xuống đĩa.

## Sona 1.4
Chụp ảnh, chọn Đăng lên Locket và kiểm tra ảnh vuông trước khi xác nhận gửi cho tất cả bạn bè. Dấu tích chỉ lưu trên Mac. Tải JPEG lên Firebase Storage và gọi postMomentV2 một lần. Nếu phản hồi không rõ, kiểm tra iPhone trước khi thử lại. Tệp đã tải lên có thể còn trong Storage nếu bước đăng bị lỗi. Kiểm thử ngoại tuyến bằng swiftc Store.swift History.swift Publish.swift Locket.swift PublishTest.swift -o testpost && ./testpost

## Sona 1.5
Yêu cầu Homebrew webp trên Apple Silicon. Dùng bash test.sh để thử ngoại tuyến và bash build.sh để đóng gói. Ảnh đăng là WebP, ảnh lưu trên máy vẫn là JPEG. Phân biệt từ chối tạo phiên tải với từ chối gửi ảnh. Không tự thử lại sau HTTP 403. Không lưu phản hồi thô hoặc token vào nhật ký.

## Sona 1.6
Khi phản hồi đăng bài chưa rõ, đối chiếu tên tệp và chủ bài với lịch sử gần đây tối đa ba lần. Nút Kiểm tra lại chỉ đọc dữ liệu. Nút Đã thấy trên iPhone đóng ảnh nháp mà không gửi lại. Trạng thái này chỉ được giữ trong phiên.

</details>
