// Only the refresh ticket goes into the OS vault. Passwords never go to disk.
use crate::api::Res;
#[cfg(any(windows, target_os = "macos"))]
fn entry() -> Res<keyring::Entry> {
    keyring::Entry::new("com.soncris3012.sona.native", "session-v1")
        .map_err(|_| "Không truy cập được kho khóa của hệ điều hành.".into())
}
#[cfg(any(windows, target_os = "macos"))]
pub fn write(ticket: &str) -> Res<()> {
    entry()?
        .set_password(ticket)
        .map_err(|_| "Không lưu được phiên đăng nhập.".into())
}
#[cfg(any(windows, target_os = "macos"))]
pub fn read() -> Res<String> {
    entry()?
        .get_password()
        .map_err(|_| "Không có phiên đã lưu hoặc không được cấp quyền đọc.".into())
}
#[cfg(any(windows, target_os = "macos"))]
pub fn clear() -> Res<()> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err("Chưa xóa được phiên trong kho khóa. Kiểm tra quyền truy cập.".into()),
    }
}
#[cfg(not(any(windows, target_os = "macos")))]
pub fn write(_: &str) -> Res<()> {
    Err("Chỉ hỗ trợ lưu phiên trên Windows và macOS.".into())
}
#[cfg(not(any(windows, target_os = "macos")))]
pub fn read() -> Res<String> {
    Err("Không có phiên đã lưu.".into())
}
#[cfg(not(any(windows, target_os = "macos")))]
pub fn clear() -> Res<()> {
    Ok(())
}
