#![cfg_attr(windows, windows_subsystem = "windows")]
mod api;
mod capture;
mod demo;
mod media;
mod screens;
mod session;
mod settings;
use api::{moment, rows, s, uid, Api, List, Res};
use chrono::{Datelike, Local, NaiveDate};
use eframe::egui::{self, Context, Key, TextureHandle, Ui};
use serde_json::{json, Value as V};
use sona_native::Reel;
use std::{
    collections::{HashMap, HashSet},
    sync::mpsc,
    time::{Duration, Instant},
};

type Done = Box<dyn FnOnce(&mut App) + Send>;
type Job = Box<dyn FnOnce(&mut Api) -> Res<Done> + Send>;
#[derive(Clone, Copy, PartialEq, Debug)]
enum Tab {
    Home,
    Calendar,
    Studio,
    Friends,
    Chat,
    Settings,
}
#[derive(Default)]
struct Collection {
    data: Vec<V>,
    next: String,
}
#[derive(Default)]
struct Studio {
    device: String,
    cameras: Vec<(String, String)>,
    capture: Option<capture::Mode>,
    mic: bool,
    mic_name: String,
    rim: usize,
    camera: Option<media::Camera>,
    draft: Option<media::Draft>,
    texture: Option<TextureHandle>,
    caption: String,
    confirm: bool,
    pending: bool,
}
struct App {
    ctx: Context,
    tx: mpsc::Sender<Job>,
    rx: mpsc::Receiver<Res<Done>>,
    busy: bool,
    notice: String,
    me: String,
    demo: bool,
    remember: bool,
    cloud_email: String,
    cloud_pass: String,
    email: String,
    password: String,
    tab: Tab,
    sets: HashMap<List, Collection>,
    avatars: HashMap<String, String>,
    names: HashMap<String, String>,
    search: String,
    author: String,
    video: bool,
    cache: media::Cache,
    accent: usize,
    columns: usize,
    month: NaiveDate,
    day: Option<NaiveDate>,
    focus: Option<V>,
    views: Vec<V>,
    slides: Vec<V>,
    reel: Reel,
    last: Instant,
    visible: bool,
    thread: Option<(String, String)>,
    drafts: HashMap<String, String>,
    sync: Instant,
    studio: Studio,
}
fn date(m: &V) -> Option<chrono::DateTime<Local>> {
    let n = m.as_i64()?;
    chrono::DateTime::from_timestamp_millis(if n < 100_000_000_000 {
        n.checked_mul(1000)?
    } else {
        n
    })
    .map(|t| t.with_timezone(&Local))
}
fn friend(d: &V) -> String {
    let u = uid(&d["user"]);
    if u.is_empty() {
        s(&d["id"])
    } else {
        u
    }
}
fn merge(old: &mut Collection, mut fresh: Vec<V>, cursor: String, more: bool, sync: bool) {
    let initial = old.data.is_empty();
    if more {
        old.data.append(&mut fresh)
    } else {
        if sync {
            fresh.append(&mut old.data)
        }
        old.data = fresh
    }
    let mut seen = HashSet::new();
    old.data.retain(|d| seen.insert(s(&d["id"])));
    if !sync || initial {
        old.next = cursor
    }
}
impl App {
    fn new(ctx: Context) -> Self {
        let (tx, queue) = mpsc::channel::<Job>();
        let (back, rx) = mpsc::channel();
        let wake = ctx.clone();
        std::thread::spawn(move || {
            let mut api = Api::new();
            while let Ok(job) = queue.recv() {
                let result = match &mut api {
                    Ok(a) => job(a),
                    Err(e) => Err(e.clone()),
                };
                if back.send(result).is_err() {
                    break;
                }
                wake.request_repaint();
            }
        });
        Self {
            cache: media::Cache::new(ctx.clone()),
            ctx,
            tx,
            rx,
            busy: false,
            notice: String::new(),
            me: String::new(),
            demo: false,
            remember: false,
            cloud_email: String::new(),
            cloud_pass: String::new(),
            email: String::new(),
            password: String::new(),
            tab: Tab::Home,
            sets: Default::default(),
            avatars: Default::default(),
            names: Default::default(),
            search: String::new(),
            author: String::new(),
            video: false,
            accent: 0,
            columns: 4,
            month: Local::now().date_naive().with_day(1).unwrap(),
            day: None,
            focus: None,
            views: vec![],
            slides: vec![],
            reel: Reel::default(),
            last: Instant::now(),
            visible: false,
            thread: None,
            drafts: Default::default(),
            sync: Instant::now(),
            studio: Studio {
                device: if cfg!(windows) {
                    "Integrated Camera"
                } else if cfg!(target_os = "macos") {
                    "0"
                } else {
                    "/dev/video0"
                }
                .into(),
                ..Default::default()
            },
        }
    }
    fn run<T: Send + 'static>(
        &mut self,
        task: impl FnOnce(&mut Api) -> Res<T> + Send + 'static,
        done: impl FnOnce(&mut Self, T) + Send + 'static,
    ) {
        if self.busy {
            return;
        }
        self.notice.clear();
        self.busy = self
            .tx
            .send(Box::new(move |a| {
                let out = task(a)?;
                Ok(Box::new(move |app: &mut App| done(app, out)) as Done)
            }))
            .is_ok();
        if !self.busy {
            self.notice = "Tác vụ nền đã dừng".into()
        }
    }
    fn poll(&mut self) {
        while let Ok(result) = self.rx.try_recv() {
            self.busy = false;
            match result {
                Ok(done) => done(self),
                Err(err) => self.notice = err,
            }
        }
    }
    fn login(&mut self, demo: bool) {
        let email = self.email.clone();
        let pass = std::mem::take(&mut self.password);
        let remember = self.remember && !demo;
        self.run(
            move |a| {
                let id = a.login(email, pass, demo)?;
                if remember {
                    a.remember()?
                }
                Ok(id)
            },
            move |app, id| app.connected(id, demo),
        )
    }
    fn connected(&mut self, id: String, demo: bool) {
        self.me = id;
        self.demo = demo;
        self.names.insert(self.me.clone(), "Bạn".into());
        self.load(List::Feed, false, false)
    }
    fn load(&mut self, list: List, more: bool, sync: bool) {
        let cursor = if more {
            self.sets
                .get(&list)
                .map(|d| d.next.clone())
                .unwrap_or_default()
        } else {
            String::new()
        };
        let key = list.clone();
        self.sync = Instant::now();
        self.run(
            move |a| {
                let (mut data, next) = a.page(&key, &cursor)?;
                if key == List::Feed {
                    data = data.iter().map(moment).collect()
                }
                Ok((data, next))
            },
            move |app, (data, next)| {
                merge(app.sets.entry(list).or_default(), data, next, more, sync);
            },
        )
    }
    fn data(&self, list: &List) -> &[V] {
        self.sets
            .get(list)
            .map(|c| c.data.as_slice())
            .unwrap_or_default()
    }
    fn more(&mut self, ui: &mut Ui, list: List) {
        if self.sets.get(&list).is_some_and(|c| !c.next.is_empty())
            && ui.button("Tải thêm").clicked()
        {
            self.load(list, true, false)
        }
    }
    fn name(&self, id: &str) -> String {
        self.names.get(id).cloned().unwrap_or_else(|| id.to_owned())
    }
    fn go(&mut self, tab: Tab) {
        self.cloud_pass.clear();
        self.studio.capture = None;
        self.studio.camera = None;
        self.studio.confirm = false;
        self.tab = tab;
        self.focus = None;
        self.views.clear();
        self.slides.clear();
        self.thread = None;
        self.day = None;
        self.notice.clear();
        let list = match tab {
            Tab::Home | Tab::Calendar => List::Feed,
            Tab::Friends => List::Friends,
            Tab::Chat => List::Chats,
            _ => return,
        };
        if !self.sets.contains_key(&list) {
            self.load(list, false, false)
        }
    }
    fn indices(&self) -> Vec<usize> {
        self.data(&List::Feed)
            .iter()
            .enumerate()
            .filter(|(_, m)| {
                (self.author.is_empty() || m["author"] == self.author)
                    && (!self.video || !s(&m["movie"]).is_empty())
                    && self
                        .day
                        .is_none_or(|d| date(&m["date"]).is_some_and(|x| x.date_naive() == d))
            })
            .map(|(index, _)| index)
            .collect()
    }
    fn selection(&self) -> Vec<V> {
        let feed = self.data(&List::Feed);
        self.indices()
            .into_iter()
            .map(|i| feed[i].clone())
            .collect()
    }
    fn start(&mut self, items: &[V]) {
        self.slides = items
            .iter()
            .filter(|m| !s(&m["src"]).is_empty())
            .take(60)
            .cloned()
            .collect();
        self.slides.reverse();
        if self.slides.is_empty() {
            self.notice = "Chưa có ảnh để trình chiếu".into();
            return;
        }
        self.reel = Reel::new(self.slides.len());
        self.last = Instant::now();
        self.visible = false
    }
    fn login_ui(&mut self, ui: &mut Ui) {
        ui.add_space(58.);
        ui.vertical_centered(|ui| {
            ui.heading(
                egui::RichText::new("Sona")
                    .size(44.)
                    .strong()
                    .color(egui::Color32::from_rgb(246, 173, 104)),
            );
            ui.label("Kỷ niệm của bạn");
            ui.add_space(24.);
            ui.add(
                egui::TextEdit::singleline(&mut self.email)
                    .desired_width(270.)
                    .hint_text("Email"),
            );
            ui.add(
                egui::TextEdit::singleline(&mut self.password)
                    .desired_width(270.)
                    .password(true)
                    .hint_text("Mật khẩu"),
            );
            if ui
                .add_enabled(
                    !self.email.trim().is_empty() && !self.password.is_empty(),
                    egui::Button::new("Đăng nhập Locket"),
                )
                .clicked()
            {
                self.login(false)
            }
            ui.add_space(16.);
            if ui.button("Dùng thử ngoại tuyến").clicked() {
                self.login(true)
            }
            if cfg!(any(windows, target_os = "macos")) {
                ui.checkbox(&mut self.remember, "Lưu phiên vào kho khóa hệ điều hành");
                if ui.button("Mở phiên đã lưu").clicked() {
                    self.password.clear();
                    self.run(Api::resume, |app, id| app.connected(id, false))
                }
                if ui.small_button("Xóa phiên đã lưu").clicked() {
                    self.run(
                        |_| session::clear(),
                        |app, _| app.notice = "Đã xóa phiên đã lưu".into(),
                    )
                }
            }
        });
    }
    fn render(&mut self, ctx: &Context) {
        self.poll();
        if !self.me.is_empty()
            && !self.demo
            && self.focus.is_none()
            && self.slides.is_empty()
            && matches!(self.tab, Tab::Home | Tab::Calendar)
            && ctx.input(|i| i.focused)
        {
            let interval = Duration::from_secs(if self.notice.is_empty() { 5 } else { 60 });
            if !self.busy && self.sync.elapsed() >= interval {
                self.load(List::Feed, false, true);
            }
            ctx.request_repaint_after(interval);
        }
        if !self.me.is_empty() && self.slides.is_empty() {
            egui::TopBottomPanel::top("nav").show(ctx, |ui| {
                ui.add_enabled_ui(!self.busy, |ui| {
                    ui.horizontal_wrapped(|ui| {
                        for (tab, label) in [
                            (Tab::Home, "Ảnh"),
                            (Tab::Calendar, "Lịch"),
                            (Tab::Studio, "Camera"),
                            (Tab::Friends, "Bạn bè"),
                            (Tab::Chat, "Tin nhắn"),
                            (Tab::Settings, "Cài đặt"),
                        ] {
                            if ui.selectable_label(self.tab == tab, label).clicked() {
                                self.go(tab)
                            }
                        }
                    });
                });
            });
        }
        egui::TopBottomPanel::bottom("status").show(ctx, |ui| {
            ui.horizontal_wrapped(|ui| {
                if self.demo {
                    ui.strong("DEMO · Ngoại tuyến");
                }
                if self.busy {
                    ui.spinner();
                    ui.label("Đang xử lý…");
                }
                ui.label(&self.notice);
            });
        });
        egui::CentralPanel::default().show(ctx, |ui| {
            ui.add_enabled_ui(!self.busy, |ui| {
                if self.me.is_empty() {
                    self.login_ui(ui);
                    return;
                }
                if !self.slides.is_empty() {
                    self.show_reel(ui);
                    return;
                }
                if let Some(m) = self.focus.clone() {
                    self.detail(ui, m);
                    return;
                }
                match self.tab {
                    Tab::Home | Tab::Calendar => self.grid(ui),
                    Tab::Friends => self.people(ui),
                    Tab::Chat => self.chat(ui),
                    Tab::Studio => self.studio(ui),
                    Tab::Settings => self.preferences(ui),
                }
            });
        });
    }
}
impl eframe::App for App {
    fn update(&mut self, ctx: &Context, _: &mut eframe::Frame) {
        self.render(ctx)
    }
}
fn main() -> eframe::Result {
    eframe::run_native(
        "Sona",
        eframe::NativeOptions {
            viewport: egui::ViewportBuilder::default()
                .with_inner_size([920., 720.])
                .with_min_inner_size([340., 480.]),
            ..Default::default()
        },
        Box::new(|cc| {
            let mut app = App::new(cc.egui_ctx.clone());
            app.apply_color();
            app.restore();
            if std::env::args().any(|arg| arg == "--demo") {
                app.login(true)
            }
            Ok(Box::new(app))
        }),
    )
}

#[cfg(test)]
mod tests;
