use crate::{api::Res, media};
use image::{imageops, DynamicImage, RgbImage};
use std::{
    io::Write,
    process::Stdio,
    sync::{mpsc, Arc, Mutex},
    thread,
    time::{Duration, Instant},
};
pub const LIMIT: Duration = Duration::from_secs(30);
const FPS: u32 = 15;
const FRAMES: u32 = 30 * FPS;

pub fn booth(frames: Vec<Vec<u8>>) -> Res<media::Draft> {
    if frames.len() != 4 {
        return Err("Cần đủ bốn ảnh".into());
    }
    let mut sheet = RgbImage::from_pixel(1080, 1080, image::Rgb([255; 3]));
    for (i, pixels) in frames.into_iter().enumerate() {
        let source = RgbImage::from_raw(720, 720, pixels).ok_or("Thiếu dữ liệu camera")?;
        let tile = imageops::resize(&source, 522, 522, imageops::FilterType::Triangle);
        imageops::replace(
            &mut sheet,
            &tile,
            12 + (i as i64 % 2) * 534,
            12 + (i as i64 / 2) * 534,
        );
    }
    media::crop(DynamicImage::ImageRgb8(sheet), None)
}
pub enum Mode {
    Booth {
        next: Option<Instant>,
        selected: usize,
        frames: Vec<Vec<u8>>,
        previews: Vec<eframe::egui::TextureHandle>,
    },
    Movie(Recording),
}
pub struct Recording {
    pub start: Instant,
    latest: Arc<Mutex<Vec<u8>>>,
    stop: mpsc::Sender<()>,
    worker: thread::JoinHandle<Res<media::Draft>>,
}
impl Recording {
    pub fn begin(first: &[u8], mic: Option<String>) -> Self {
        let start = Instant::now();
        let latest = Arc::new(Mutex::new(first.to_vec()));
        let source = latest.clone();
        let (stop, rx) = mpsc::channel();
        let worker = thread::spawn(move || encode(start, source, rx, mic));
        Self {
            start,
            latest,
            stop,
            worker,
        }
    }
    pub fn update(&self, frame: &[u8]) {
        if let Ok(mut f) = self.latest.try_lock() {
            f.copy_from_slice(frame)
        }
    }
    pub fn done(&self) -> bool {
        self.start.elapsed() >= LIMIT || self.worker.is_finished()
    }
    pub fn finish(self) -> Res<media::Draft> {
        let _ = self.stop.send(());
        self.worker.join().map_err(|_| "Không hoàn tất video")?
    }
}
fn encode(
    start: Instant,
    latest: Arc<Mutex<Vec<u8>>>,
    stop: mpsc::Receiver<()>,
    mic: Option<String>,
) -> Res<media::Draft> {
    let dir = tempfile::tempdir().map_err(|_| "Không tạo được thư mục tạm")?;
    let path = dir.path().join("Sona.mp4");
    let mut cmd = media::tool("ffmpeg");
    cmd.args([
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "720x720", "-r", "15", "-i", "pipe:0",
    ]);
    if let Some(name) = mic {
        cmd.args(["-thread_queue_size", "512"]);
        if cfg!(target_os = "windows") {
            cmd.args(["-f", "dshow", "-i", &format!("audio={name}")]);
        } else if cfg!(target_os = "macos") {
            cmd.args(["-f", "avfoundation", "-i", ":0"]);
        } else {
            cmd.args(["-f", "pulse", "-i", "default"]);
        }
        cmd.args(["-c:a", "aac", "-b:a", "96k", "-shortest"]);
    } else {
        cmd.arg("-an");
    }
    let mut child = cmd
        .args([
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-pix_fmt",
            "yuv420p",
            "-b:v",
            "1800k",
            "-maxrate",
            "2100k",
            "-bufsize",
            "2100k",
            "-movflags",
            "+faststart",
            "-t",
            "30",
        ])
        .arg(&path)
        .stdin(Stdio::piped())
        .spawn()
        .map_err(|_| "Cần FFmpeg hỗ trợ H.264")?;
    let mut input = child.stdin.take().unwrap();
    let mut cancel = false;
    let mut frame = vec![0; 720 * 720 * 3];
    for n in 1..=FRAMES {
        frame.copy_from_slice(&latest.lock().unwrap());
        if input.write_all(&frame).is_err() {
            break;
        }
        let deadline = start + Duration::from_secs_f64(n as f64 / FPS as f64);
        match stop.recv_timeout(deadline.saturating_duration_since(Instant::now())) {
            Ok(()) => break,
            Err(mpsc::RecvTimeoutError::Disconnected) => {
                cancel = true;
                break;
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {}
        }
    }
    drop(input);
    if cancel {
        let _ = child.kill();
        let _ = child.wait();
        return Err("Đã hủy".into());
    }
    media::wait(&mut child, 20)?;
    media::load(&path)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn order_and_border() {
        let d = booth([15, 55, 99, 185].map(|c| vec![c; 720 * 720 * 3]).into()).unwrap();
        assert_eq!(d.preview.pixels[0].r(), 255);
        for (i, value) in [15, 55, 99, 185].into_iter().enumerate() {
            assert_eq!(
                d.preview.pixels[(270 + i / 2 * 540) * 1080 + 270 + i % 2 * 540].r(),
                value
            )
        }
        assert!(booth(vec![]).is_err());
    }
    #[test]
    #[ignore = "requires FFmpeg and ffprobe"]
    fn timed_record() {
        let rec = Recording::begin(&vec![70; 720 * 720 * 3], None);
        thread::sleep(Duration::from_secs(1));
        let draft = rec.finish().unwrap();
        assert!(draft.movie.unwrap().len() < 10_000_000);
    }

    #[test]
    #[ignore = "30 seconds, requires FFmpeg and ffprobe"]
    fn automatic_stop() {
        let rec = Recording::begin(&vec![25; 720 * 720 * 3], None);
        let draft = rec.worker.join().unwrap().unwrap();
        let video = draft.movie.unwrap();
        assert!(video.len() <= 10_000_000);
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("video.mp4");
        std::fs::write(&p, video).unwrap();
        let result = media::tool("ffprobe")
            .args([
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "csv=p=0",
            ])
            .arg(&p)
            .output()
            .unwrap();
        assert_eq!(
            String::from_utf8_lossy(&result.stdout)
                .trim()
                .parse::<f64>()
                .unwrap(),
            30.
        );
    }
}
