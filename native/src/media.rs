use super::api::{self, Res};
use eframe::egui::{ColorImage, Context, TextureHandle};
use image::{DynamicImage, ImageFormat, ImageReader};
use std::{
    collections::{HashMap, HashSet},
    io::{Cursor, Read, Write},
    path::Path,
    process::{Child, Command, Stdio},
    sync::mpsc,
    time::{Duration, Instant},
};

fn decode(data: &[u8]) -> Res<DynamicImage> {
    let mut reader = ImageReader::new(Cursor::new(data))
        .with_guessed_format()
        .map_err(|_| "Sai định dạng")?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(12000);
    limits.max_image_height = Some(12000);
    limits.max_alloc = Some(192 << 20);
    reader.limits(limits);
    reader.decode().map_err(|_| "Không giải mã được ảnh".into())
}
fn color(img: &DynamicImage) -> ColorImage {
    let rgba = img.to_rgba8();
    ColorImage::from_rgba_unmultiplied([img.width() as usize, img.height() as usize], &rgba)
}
fn sample(n: u32) -> DynamicImage {
    DynamicImage::ImageRgb8(image::RgbImage::from_fn(480, 480, |x, y| {
        let sky = [
            (n * 39 + x / 5) as u8,
            (y / 3 + 85) as u8,
            (n * 17 + 140) as u8,
        ];
        let sun =
            (x as i32 - 100 - (n * 23 % 270) as i32).pow(2) + (y as i32 - 150).pow(2) < 55 * 55;
        image::Rgb(if sun {
            [255, 221, 125]
        } else if (y as f32) > 325. + 60. * (x as f32 / 81. + n as f32).sin() {
            [36, 45, 68]
        } else {
            sky
        })
    }))
}
pub struct Cache {
    jobs: mpsc::SyncSender<(String, u32)>,
    rx: mpsc::Receiver<(String, u32, Option<ColorImage>)>,
    pending: HashSet<(String, u32)>,
    items: HashMap<(String, u32), (Option<TextureHandle>, Instant)>,
}
impl Cache {
    pub fn new(ctx: Context) -> Self {
        let (jobs, queue) = mpsc::sync_channel::<(String, u32)>(12);
        let (tx, rx) = mpsc::sync_channel(4);
        std::thread::spawn(move || {
            let client = api::client();
            while let Ok((url, max)) = queue.recv() {
                let img = if let Some(n) = url.strip_prefix("demo:") {
                    n.parse::<u32>().ok().filter(|n| *n < 1000).map(sample)
                } else {
                    client
                        .as_ref()
                        .ok()
                        .and_then(|c| api::media(c, &url, 16_000_000).ok())
                        .and_then(|d| decode(&d).ok())
                };
                let result = img.map(|img| {
                    color(&if img.width().max(img.height()) > max {
                        img.thumbnail(max, max)
                    } else {
                        img
                    })
                });
                if tx.send((url, max, result)).is_err() {
                    break;
                }
                ctx.request_repaint()
            }
        });
        Self {
            jobs,
            rx,
            pending: Default::default(),
            items: Default::default(),
        }
    }
    pub fn get(&mut self, ctx: &Context, url: &str, max: u32) -> Option<TextureHandle> {
        while let Ok((key, size, img)) = self.rx.try_recv() {
            let k = (key, size);
            self.pending.remove(&k);
            let limit = if size > 400 { 3 } else { 96 };
            if self.items.keys().filter(|k| k.1 == size).count() >= limit {
                if let Some(old) = self
                    .items
                    .iter()
                    .filter(|(k, _)| k.1 == size)
                    .min_by_key(|(_, (_, t))| *t)
                    .map(|(k, _)| k.clone())
                {
                    self.items.remove(&old);
                }
            }
            self.items.insert(
                k,
                (
                    img.map(|i| ctx.load_texture("photo", i, Default::default())),
                    Instant::now(),
                ),
            );
        }
        let k = (url.to_string(), max);
        if let Some((t, at)) = self.items.get_mut(&k) {
            *at = Instant::now();
            return t.clone();
        }
        if !url.is_empty() && !self.pending.contains(&k) && self.jobs.try_send(k.clone()).is_ok() {
            self.pending.insert(k);
        }
        None
    }
    pub fn failed(&self, url: &str, max: u32) -> bool {
        self.items
            .get(&(url.to_owned(), max))
            .is_some_and(|v| v.0.is_none())
    }
}
pub struct Draft {
    pub webp: Vec<u8>,
    pub movie: Option<Vec<u8>>,
    pub preview: ColorImage,
}
pub fn crop(img: DynamicImage, movie: Option<Vec<u8>>) -> Res<Draft> {
    let side = img.width().min(img.height());
    if side == 0 {
        return Err("Ảnh trống".into());
    }
    let square = img.crop_imm(
        (img.width() - side) / 2,
        (img.height() - side) / 2,
        side,
        side,
    );
    let square = if side > 1080 {
        square.thumbnail(1080, 1080)
    } else {
        square
    };
    let mut out = Cursor::new(vec![]);
    square
        .write_to(&mut out, ImageFormat::WebP)
        .map_err(|_| "Lỗi WebP")?;
    Ok(Draft {
        webp: out.into_inner(),
        movie,
        preview: color(&square),
    })
}
pub(crate) fn tool(name: &str) -> Command {
    #[cfg(target_os = "macos")]
    let binary = ["/opt/homebrew/bin", "/usr/local/bin"]
        .iter()
        .map(|p| Path::new(p).join(name))
        .find(|p| p.is_file())
        .unwrap_or_else(|| name.into());
    #[cfg(not(target_os = "macos"))]
    let binary = name;
    let mut c = Command::new(binary);
    c.env_remove("SONA_FIREBASE_API_KEY");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x08000000);
    }
    c.stdin(Stdio::null()).stderr(Stdio::null());
    c
}
fn temp(data: &[u8]) -> Res<tempfile::NamedTempFile> {
    let mut f = tempfile::Builder::new()
        .suffix(".mp4")
        .tempfile()
        .map_err(|_| "Không tạo được tệp tạm")?;
    f.write_all(data).map_err(|_| "Không ghi được video")?;
    Ok(f)
}
pub(crate) fn wait(child: &mut Child, limit: u64) -> Res<()> {
    let start = Instant::now();
    while start.elapsed() < Duration::from_secs(limit) {
        if let Ok(Some(code)) = child.try_wait() {
            return if code.success() {
                Ok(())
            } else {
                Err("Không xử lý được video".into())
            };
        }
        std::thread::sleep(Duration::from_millis(50))
    }
    let _ = child.kill();
    let _ = child.wait();
    Err("Quá thời gian xử lý video".into())
}
pub fn load(path: &Path) -> Res<Draft> {
    let movie = path
        .extension()
        .is_some_and(|x| x.eq_ignore_ascii_case("mp4"));
    let max = if movie { 10_000_000 } else { 32_000_000 };
    let mut data = vec![];
    std::fs::File::open(path)
        .and_then(|f| f.take(max + 1).read_to_end(&mut data))
        .map_err(|_| "Không đọc được tệp")?;
    if data.is_empty() || data.len() as u64 > max {
        return Err("Ảnh tối đa 32 MB, MP4 tối đa 10 MB".into());
    }
    if !movie {
        return crop(decode(&data)?, None);
    }
    if data.get(4..8) != Some(b"ftyp") {
        return Err("MP4 không hợp lệ".into());
    }
    let f = temp(&data)?;
    let probe = tool("ffprobe")
        .args([
            "-v",
            "error",
            "-protocol_whitelist",
            "file",
            "-f",
            "mov",
            "-show_entries",
            "format=duration",
            "-of",
            "csv=p=0",
        ])
        .arg(f.path())
        .output()
        .map_err(|_| "Cần ffprobe để kiểm tra MP4")?;
    if !probe.status.success()
        || !String::from_utf8_lossy(&probe.stdout)
            .trim()
            .parse::<f64>()
            .is_ok_and(|n| n > 0. && n <= 30.)
    {
        return Err("MP4 phải phát được và dài tối đa 30 giây.".into());
    }
    let dir = tempfile::tempdir().map_err(|_| "Không tạo được thư mục tạm")?;
    let cover = dir.path().join("cover.png");
    let mut child = tool("ffmpeg")
        .args(["-protocol_whitelist", "file", "-f", "mov", "-i"])
        .arg(f.path())
        .args([
            "-frames:v",
            "1",
            "-vf",
            "scale='min(iw,1080)':'min(ih,1080)':force_original_aspect_ratio=decrease",
        ])
        .arg(&cover)
        .spawn()
        .map_err(|_| "Cần FFmpeg để đọc MP4")?;
    wait(&mut child, 20)?;
    crop(
        decode(&std::fs::read(cover).map_err(|_| "Thiếu ảnh bìa")?)?,
        Some(data),
    )
}
pub fn play(data: &[u8]) -> Res<()> {
    let f = temp(data)?;
    let mut child = tool("ffplay")
        .args([
            "-autoexit",
            "-protocol_whitelist",
            "file",
            "-f",
            "mov",
            "-i",
        ])
        .arg(f.path())
        .spawn()
        .map_err(|_| "Cần ffplay để phát video")?;
    wait(&mut child, 300)
}
pub struct Camera {
    child: Child,
    rx: mpsc::Receiver<Vec<u8>>,
    pub frame: Option<Vec<u8>>,
    pub texture: Option<TextureHandle>,
}
impl Camera {
    pub fn start(device: &str, ctx: Context) -> Res<Self> {
        let mut cmd = tool("ffmpeg");
        if cfg!(windows) {
            cmd.args(["-f", "dshow", "-i", &format!("video={device}")]);
        } else if cfg!(target_os = "macos") {
            cmd.args([
                "-f",
                "avfoundation",
                "-framerate",
                "30",
                "-i",
                &format!("{device}:none"),
            ]);
        } else {
            cmd.args(["-f", "v4l2", "-i", device]);
        }
        let mut child = cmd
            .args([
                "-an",
                "-vf",
                "fps=15,crop=min(iw\\,ih):min(iw\\,ih),scale=720:720,hflip",
                "-pix_fmt",
                "rgb24",
                "-f",
                "rawvideo",
                "pipe:1",
            ])
            .stdout(Stdio::piped())
            .spawn()
            .map_err(|_| "Thiếu FFmpeg. Có thể chọn ảnh từ máy.")?;
        let mut stdout = child.stdout.take().unwrap();
        let (tx, rx) = mpsc::sync_channel(1);
        std::thread::spawn(move || loop {
            let mut buf = vec![0; 720 * 720 * 3];
            if stdout.read_exact(&mut buf).is_err() || tx.send(buf).is_err() {
                break;
            }
            ctx.request_repaint();
        });
        Ok(Self {
            child,
            rx,
            frame: None,
            texture: None,
        })
    }
    pub fn poll(&mut self, ctx: &Context) -> bool {
        match self.rx.try_recv() {
            Ok(buf) => {
                let pixels = ColorImage::from_rgb([720, 720], &buf);
                if let Some(t) = &mut self.texture {
                    t.set(pixels, Default::default())
                } else {
                    self.texture = Some(ctx.load_texture("camera", pixels, Default::default()))
                }
                self.frame = Some(buf);
                true
            }
            Err(mpsc::TryRecvError::Empty) => true,
            _ => false,
        }
    }
}
impl Drop for Camera {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
pub fn save(url: &str, path: &Path) -> Res<()> {
    let img = decode(&api::media(&api::client()?, url, 16_000_000)?)?;
    img.save_with_format(path, ImageFormat::Png)
        .map_err(|_| "Không ghi được ảnh".into())
}

pub fn cameras() -> Res<Vec<(String, String)>> {
    let mut cmd = tool("ffmpeg");
    if cfg!(windows) {
        cmd.args(["-list_devices", "true", "-f", "dshow", "-i", "dummy"]);
    } else if cfg!(target_os = "macos") {
        cmd.args(["-f", "avfoundation", "-list_devices", "true", "-i", ""]);
    } else {
        return Err("Chỉ hỗ trợ tự dò trên Windows và macOS".into());
    }
    let output = cmd
        .stderr(Stdio::piped())
        .output()
        .map_err(|_| "Không tìm thấy FFmpeg")?;
    let devices = parse_devices(&String::from_utf8_lossy(&output.stderr), cfg!(windows));
    if devices.is_empty() {
        return Err("Chưa tìm thấy camera. Nhập tên thiết bị hoặc chọn ảnh.".into());
    }
    Ok(devices)
}
fn parse_devices(log: &str, win: bool) -> Vec<(String, String)> {
    let mut out = vec![];
    let mut video = false;
    for line in log.lines() {
        if win {
            if line.contains("(video)") {
                if let Some(name) = line.split('"').nth(1) {
                    out.push((name.into(), name.into()))
                }
            }
        } else {
            if line.contains("video devices:") {
                video = true;
                continue;
            }
            if line.contains("audio devices:") {
                break;
            }
            if video {
                if let Some((index, label)) =
                    line.rsplit_once('[').and_then(|(_, s)| s.split_once("] "))
                {
                    if index.parse::<usize>().is_ok() {
                        out.push((index.into(), label.into()))
                    }
                }
            }
        }
    }
    out
}
pub fn clipboard(src: &str, demo: bool) -> Res<ColorImage> {
    if demo {
        let n = src
            .strip_prefix("demo:")
            .and_then(|n| n.parse::<u32>().ok())
            .filter(|n| *n < 1000)
            .ok_or("Ảnh mẫu không hợp lệ")?;
        return Ok(color(&sample(n)));
    }
    let image = decode(&api::media(&api::client()?, src, 16_000_000)?)?;
    Ok(color(&if image.width().max(image.height()) > 2400 {
        image.thumbnail(2400, 2400)
    } else {
        image
    }))
}

#[cfg(test)]
mod devices {
    use super::*;
    #[test]
    fn exclude_audio() {
        assert_eq!(
            parse_devices("[dshow] \"Webcam\" (video)\n[dshow] \"Mic\" (audio)", true),
            vec![("Webcam".into(), "Webcam".into())]
        );
        assert_eq!(parse_devices("AVFoundation video devices:\n[av] [1] Camera\nAVFoundation audio devices:\n[av] [0] Mic",false),vec![("1".into(),"Camera".into())]);
    }
}
