#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
use eframe::egui::{self, ColorImage, Context, Key, TextureHandle};
use sona_native::Reel;
use std::{
    path::{Path, PathBuf},
    sync::mpsc,
    time::Instant,
};

fn decode(path: &Path) -> Option<ColorImage> {
    let mut reader = image::ImageReader::open(path).ok()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(12000);
    limits.max_image_height = Some(12000);
    limits.max_alloc = Some(192 << 20);
    reader.limits(limits);
    let img = reader.decode().ok()?;
    let rgba = if img.width().max(img.height()) > 1600 {
        img.thumbnail(1600, 1600).into_rgba8()
    } else {
        img.into_rgba8()
    };
    Some(ColorImage::from_rgba_unmultiplied(
        [rgba.width() as usize, rgba.height() as usize],
        &rgba,
    ))
}

struct Viewer {
    paths: Vec<PathBuf>,
    reel: Reel,
    last: Instant,
    was_focused: bool,
    requested: Option<PathBuf>,
    loading: bool,
    texture: Option<TextureHandle>,
    jobs: mpsc::Sender<PathBuf>,
    results: mpsc::Receiver<(PathBuf, Option<ColorImage>)>,
}

impl Viewer {
    fn new(ctx: Context) -> Self {
        let (jobs, rx) = mpsc::channel::<PathBuf>();
        let (tx, results) = mpsc::sync_channel(1);
        std::thread::spawn(move || {
            while let Ok(mut path) = rx.recv() {
                // Skip obsolete requests when the user navigates quickly.
                for newer in rx.try_iter() {
                    path = newer;
                }
                let image = decode(&path);
                if tx.send((path, image)).is_err() {
                    break;
                }
                ctx.request_repaint();
            }
        });
        let mut viewer = Self {
            paths: vec![],
            reel: Reel::default(),
            last: Instant::now(),
            was_focused: false,
            requested: None,
            loading: false,
            texture: None,
            jobs,
            results,
        };
        viewer.open(std::env::args_os().skip(1).map(PathBuf::from).collect());
        viewer
    }

    fn open(&mut self, mut paths: Vec<PathBuf>) {
        paths.retain(|p| {
            matches!(
                p.extension()
                    .and_then(|x| x.to_str())
                    .unwrap_or("")
                    .to_ascii_lowercase()
                    .as_str(),
                "jpg" | "jpeg" | "webp" | "png"
            )
        });
        paths.sort_by_cached_key(|p| {
            std::cmp::Reverse(p.metadata().and_then(|m| m.modified()).ok())
        });
        paths.truncate(60);
        paths.reverse();
        self.reel = Reel::new(paths.len());
        self.paths = paths;
        self.requested = None;
        self.texture = None;
        self.loading = false;
        self.last = Instant::now();
    }
}

impl eframe::App for Viewer {
    fn update(&mut self, ctx: &Context, _: &mut eframe::Frame) {
        let dropped = ctx.input(|i| {
            i.raw
                .dropped_files
                .iter()
                .filter_map(|f| f.path.clone())
                .collect::<Vec<_>>()
        });
        if !dropped.is_empty() {
            self.open(dropped)
        }
        let now = Instant::now();
        let delta = now.duration_since(self.last);
        self.last = now;
        let focused = ctx.input(|i| i.focused);
        let active = focused && self.was_focused;
        self.was_focused = focused;
        if !self.loading {
            if let Some(wait) = self.reel.tick(delta, active) {
                ctx.request_repaint_after(wait)
            }
        }
        if ctx.input(|i| i.key_pressed(Key::Escape)) {
            self.open(vec![])
        }
        if ctx.input(|i| i.key_pressed(Key::ArrowRight)) {
            self.reel.step(1)
        }
        if ctx.input(|i| i.key_pressed(Key::ArrowLeft)) {
            self.reel.step(-1)
        }
        if ctx.input(|i| i.key_pressed(Key::Space)) {
            self.reel.toggle()
        }
        egui::TopBottomPanel::bottom("controls").show(ctx, |ui| {
            ui.horizontal_wrapped(|ui| {
                if let Some(i) = self.reel.current() {
                    ui.label(format!("{} / {}", i + 1, self.paths.len()));
                    if ui.add_enabled(i > 0, egui::Button::new("Trước")).clicked() {
                        self.reel.step(-1)
                    }
                    let caption = if self.reel.last() {
                        "Xem lại"
                    } else if self.reel.paused() {
                        "Tiếp tục"
                    } else {
                        "Tạm dừng"
                    };
                    if ui.button(caption).clicked() {
                        self.reel.toggle()
                    }
                    if ui
                        .add_enabled(!self.reel.last(), egui::Button::new("Sau"))
                        .clicked()
                    {
                        self.reel.step(1)
                    }
                    if ui.button("Đóng").clicked() {
                        self.open(vec![])
                    }
                }
            });
        });
        egui::CentralPanel::default().show(ctx, |ui| {
            ui.vertical_centered(|ui| {
                ui.heading("Sona");
                let Some(i) = self.reel.current() else {
                    ui.label("Kéo ảnh JPG, PNG hoặc WebP vào đây để trình chiếu.");
                    return;
                };
                let path = &self.paths[i];
                if self.requested.as_ref() != Some(path) {
                    self.texture = None;
                    self.requested = Some(path.clone());
                    self.loading = self.jobs.send(path.clone()).is_ok();
                }
                while let Ok((source, result)) = self.results.try_recv() {
                    if source == *path {
                        self.loading = false;
                        self.texture =
                            result.map(|img| ctx.load_texture("slide", img, Default::default()));
                    }
                }
                if self.loading {
                    ui.spinner();
                } else if let Some(tex) = &self.texture {
                    ui.add(
                        egui::Image::new(tex)
                            .fit_to_exact_size(ui.available_size())
                            .maintain_aspect_ratio(true),
                    );
                } else {
                    ui.label("Không đọc được ảnh.");
                }
                if !self.loading && focused && !self.reel.paused() && !self.reel.last() {
                    ctx.request_repaint_after(sona_native::INTERVAL);
                }
            });
        });
    }
}

fn main() -> eframe::Result {
    eframe::run_native(
        "Sona",
        Default::default(),
        Box::new(|cc| Ok(Box::new(Viewer::new(cc.egui_ctx.clone())))),
    )
}
