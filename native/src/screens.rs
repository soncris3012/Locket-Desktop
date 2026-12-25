use super::*;
use api::first;
use chrono::Months;
fn show(ui: &mut Ui, t: &TextureHandle, h: f32) {
    let size = t.size_vec2();
    let scale = (ui.available_width() / size.x).min(h.max(40.) / size.y);
    ui.image((t.id(), size * scale));
}
fn camera_view(ui: &mut Ui, t: &TextureHandle, h: f32, rim: usize) {
    let side = ui.available_width().min(h);
    ui.vertical_centered(|ui| {
        let r = ui.add(egui::Image::new((t.id(), egui::vec2(side, side))).corner_radius(38));
        let color = [
            egui::Color32::WHITE,
            egui::Color32::GOLD,
            egui::Color32::LIGHT_RED,
        ][rim];
        ui.painter()
            .rect_stroke(r.rect, 38, (3., color), egui::StrokeKind::Inside);
    });
}
fn reaction(v: &V) -> String {
    if v.is_string() {
        return s(v);
    }
    if let Some(a) = v.as_array() {
        return a.iter().map(reaction).collect();
    }
    first(v, &["emoji", "reaction"])
}
impl App {
    fn avatar(&mut self, ui: &mut Ui, id: &str) {
        if let Some(url) = self.avatars.get(id) {
            if let Some(t) = self.cache.get(&self.ctx, url, 64) {
                ui.add(egui::Image::new((t.id(), egui::Vec2::splat(27.))).corner_radius(14.));
            }
        }
    }

    fn photo(&mut self, ui: &mut Ui, m: &V, h: f32) -> bool {
        let src = s(&m["src"]);
        if let Some(t) = self.cache.get(&self.ctx, &src, 1600) {
            show(ui, &t, h);
            true
        } else if src.is_empty() || self.cache.failed(&src, 1600) {
            ui.label("Không tải được ảnh");
            true
        } else {
            ui.spinner();
            false
        }
    }
    pub fn show_reel(&mut self, ui: &mut Ui) {
        let now = Instant::now();
        let elapsed = now.duration_since(self.last);
        self.last = now;
        let i = self.reel.current().unwrap();
        let m = self.slides[i].clone();
        let mut close = ui.input(|i| i.key_pressed(Key::Escape));
        ui.horizontal_wrapped(|ui| {
            close |= ui.button("Đóng").clicked();
            if ui.add_enabled(i > 0, egui::Button::new("Trước")).clicked()
                || ui.input(|i| i.key_pressed(Key::ArrowLeft))
            {
                self.reel.step(-1)
            }
            let label = if self.reel.last() {
                "Xem lại"
            } else if self.reel.paused() {
                "Tiếp tục"
            } else {
                "Tạm dừng"
            };
            if ui.button(label).clicked() || ui.input(|i| i.key_pressed(Key::Space)) {
                self.reel.toggle()
            }
            if ui
                .add_enabled(!self.reel.last(), egui::Button::new("Sau"))
                .clicked()
                || ui.input(|i| i.key_pressed(Key::ArrowRight))
            {
                self.reel.step(1)
            }
            ui.label(format!("{} / {}", i + 1, self.slides.len()));
        });
        if close {
            self.slides.clear();
            return;
        }
        let mut visible = false;
        ui.vertical_centered(|ui| {
            ui.label(format!(
                "{} · {}",
                self.name(&s(&m["author"])),
                date(&m["date"])
                    .map(|t| t.format("%d/%m/%Y").to_string())
                    .unwrap_or_default()
            ));
            visible = self.photo(ui, &m, ui.available_height() - 45.) && ui.input(|i| i.focused);
            ui.label(s(&m["caption"]));
        });
        if let Some(wait) = self.reel.tick(
            elapsed,
            visible && self.visible && self.reel.current() == Some(i),
        ) {
            self.ctx.request_repaint_after(wait)
        }
        if self.reel.current() != Some(i) {
            self.ctx.request_repaint()
        }
        self.visible = visible && self.reel.current() == Some(i);
        if self.visible && !self.reel.paused() && !self.reel.last() {
            self.ctx.request_repaint_after(sona_native::INTERVAL)
        }
    }
    fn calendar(&mut self, ui: &mut Ui) {
        ui.horizontal(|ui| {
            if ui.button("<").clicked() {
                self.month = self
                    .month
                    .checked_sub_months(Months::new(1))
                    .unwrap_or(self.month);
                self.day = None
            }
            if ui
                .button(self.month.format("%m / %Y").to_string())
                .clicked()
            {
                self.month = Local::now().date_naive().with_day(1).unwrap();
                self.day = None
            }
            if ui.button(">").clicked() {
                self.month = self
                    .month
                    .checked_add_months(Months::new(1))
                    .unwrap_or(self.month);
                self.day = None
            }
        });
        let days: HashSet<_> = self
            .data(&List::Feed)
            .iter()
            .filter_map(|m| date(&m["date"]).map(|x| x.date_naive()))
            .collect();
        egui::Grid::new("days").min_col_width(24.).show(ui, |ui| {
            for label in ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] {
                ui.label(label);
            }
            ui.end_row();
            for _ in 0..self.month.weekday().num_days_from_monday() {
                ui.label("");
            }
            for num in 1..=31 {
                let Some(d) = self.month.with_day(num) else {
                    break;
                };
                if ui
                    .add_enabled(
                        days.contains(&d),
                        egui::SelectableLabel::new(self.day == Some(d), num.to_string()),
                    )
                    .clicked()
                {
                    self.day = if self.day == Some(d) { None } else { Some(d) }
                }
                if d.weekday().number_from_monday() == 7 {
                    ui.end_row()
                }
            }
        });
    }
    pub fn grid(&mut self, ui: &mut Ui) {
        if self.tab == Tab::Calendar {
            self.calendar(ui)
        }
        ui.horizontal_wrapped(|ui| {
            if ui.button("Làm mới").clicked() {
                self.cache = media::Cache::new(self.ctx.clone());
                self.load(List::Feed, false, false)
            }
            ui.checkbox(&mut self.video, "Video");
            if !self.author.is_empty()
                && ui
                    .button(format!("{} ×", self.name(&self.author)))
                    .clicked()
            {
                self.author.clear()
            }
            if ui.button("Trình chiếu").clicked() {
                self.start(&self.selection())
            }
            self.more(ui, List::Feed);
        });
        let items = self.indices();
        if items.is_empty() {
            ui.label("Chưa có ảnh phù hợp trong các trang đã tải.");
            return;
        }
        let cols = self
            .columns
            .min((ui.available_width() / 94.) as usize)
            .max(2);
        let side = ((ui.available_width() - 16.) / cols as f32 - 10.).max(24.);
        egui::ScrollArea::vertical().show_rows(
            ui,
            side + 6.0,
            items.len().div_ceil(cols),
            |ui, range| {
                for row in range {
                    ui.horizontal(|ui| {
                        for &idx in items.iter().skip(row * cols).take(cols) {
                            let m = &self.sets[&List::Feed].data[idx];
                            let src = s(&m["src"]);
                            let size = egui::Vec2::splat(side);
                            let r = if let Some(t) = self.cache.get(&self.ctx, &src, 320) {
                                ui.add(egui::ImageButton::new((t.id(), size)).frame(false))
                            } else {
                                ui.add_sized(
                                    size,
                                    egui::Button::new(if !s(&m["movie"]).is_empty() {
                                        "Video"
                                    } else if self.cache.failed(&src, 320) {
                                        "Lỗi ảnh"
                                    } else {
                                        "…"
                                    }),
                                )
                            };
                            if r.on_hover_text(s(&m["caption"])).clicked() {
                                self.focus = Some(m.clone());
                                self.views.clear()
                            }
                        }
                    });
                }
            },
        );
    }
    pub fn detail(&mut self, ui: &mut Ui, m: V) {
        let author = s(&m["author"]);
        let movie = s(&m["movie"]);
        let items = self.selection();
        let index = items.iter().position(|v| v["id"] == m["id"]).unwrap_or(0);
        let keys = !self.ctx.wants_keyboard_input();
        ui.horizontal_wrapped(|ui| {
            if ui.button("Lưới ảnh").clicked() || ui.input(|i| i.key_pressed(Key::Escape)) {
                self.focus = None
            }
            for (label, key, step) in [("Trước", Key::ArrowLeft, -1), ("Sau", Key::ArrowRight, 1)]
            {
                let target = index.checked_add_signed(step).and_then(|n| items.get(n));
                if ui
                    .add_enabled(target.is_some(), egui::Button::new(label))
                    .clicked()
                    || (keys && ui.input(|i| i.key_pressed(key)) && target.is_some())
                {
                    self.focus = target.cloned();
                    self.views.clear()
                }
            }
            self.avatar(ui, &author);
            if ui.button(self.name(&author)).clicked() {
                self.author = author.clone();
                self.focus = None
            }
            if !movie.is_empty() && ui.button("Phát MP4").clicked() {
                self.run(
                    move |a| {
                        if a.demo {
                            return Err("Demo không tải video".into());
                        }
                        media::play(&api::media(&api::client()?, &movie, 10_000_000)?)
                    },
                    |_, _| {},
                )
            }
            if ui.button("Sao chép ảnh").clicked() {
                let src = s(&m["src"]);
                self.run(
                    move |a| media::clipboard(&src, a.demo),
                    |app, img| {
                        app.ctx.copy_image(img);
                        app.notice = "Đã sao chép ảnh để dán vào ứng dụng khác".into()
                    },
                )
            }
            if !self.demo && ui.button("Lưu ảnh").clicked() {
                if let Some(path) = rfd::FileDialog::new().set_file_name("Sona.png").save_file() {
                    let url = s(&m["src"]);
                    self.run(
                        move |_| media::save(&url, &path),
                        |app, _| app.notice = "Đã lưu ảnh".into(),
                    )
                }
            }
        });
        if self.focus.as_ref() != Some(&m) {
            return;
        }
        egui::ScrollArea::vertical().show(ui, |ui| {
            ui.vertical_centered(|ui| {
                self.photo(ui, &m, (ui.ctx().screen_rect().height() - 300.).max(180.));
                ui.label(s(&m["caption"]));
            });
            ui.label(format!(
                "{} {} {}",
                date(&m["date"])
                    .map(|d| d.format("%d/%m/%Y %H:%M").to_string())
                    .unwrap_or_default(),
                reaction(&m["reactions"]),
                reaction(&m["moment_reactions"])
            ));
            if author == self.me {
                if ui.button("Người xem").clicked() {
                    self.run(
                        move |a| a.views(&m),
                        |app, v| {
                            app.notice = format!("{} lượt trong danh sách", v.len());
                            app.views = v
                        },
                    )
                }
                for v in &self.views {
                    let mut id = first(v, &["viewer_uid", "user_uid", "uid"]);
                    if id.is_empty() {
                        id = if v.is_string() { s(v) } else { uid(&v["user"]) }
                    }
                    ui.label(format!(
                        "{} {} {}",
                        self.name(&id),
                        reaction(v),
                        reaction(&v["reactions"])
                    ));
                }
            } else if !author.is_empty() {
                self.compose(ui, author, Some(s(&m["id"])), None)
            }
        });
    }
    pub fn people(&mut self, ui: &mut Ui) {
        let ids: Vec<_> = self.data(&List::Friends).iter().map(friend).collect();
        ui.horizontal_wrapped(|ui| {
            if ui.button("Làm mới").clicked() {
                self.load(List::Friends, false, false)
            }
            self.more(ui, List::Friends);
            if ui.button("Tải tên").clicked() {
                let targets: Vec<_> = ids
                    .iter()
                    .filter(|id| !self.names.contains_key(*id))
                    .take(10)
                    .cloned()
                    .collect();
                self.run(
                    move |a| {
                        let mut out = vec![];
                        for id in targets {
                            let (name, url) = a.profile(&id)?;
                            out.push((id, name, url))
                        }
                        Ok(out)
                    },
                    |app, n| {
                        for (id, name, url) in n {
                            if !url.is_empty() {
                                app.avatars.insert(id.clone(), url);
                            }
                            app.names.insert(id, name);
                        }
                    },
                )
            }
        });
        ui.add(egui::TextEdit::singleline(&mut self.search).hint_text("Tìm bạn theo tên hoặc ID"));
        egui::ScrollArea::vertical().show(ui, |ui| {
            for id in ids {
                let name = self.name(&id);
                if format!("{name} {id}")
                    .to_lowercase()
                    .contains(&self.search.to_lowercase())
                    && ui
                        .horizontal(|ui| {
                            self.avatar(ui, &id);
                            ui.button(format!("{name} · Xem ảnh")).clicked()
                        })
                        .inner
                {
                    self.author = id;
                    self.video = false;
                    self.go(Tab::Home)
                }
            }
        });
    }
    fn compose(&mut self, ui: &mut Ui, to: String, mid: Option<String>, thread: Option<String>) {
        let key = format!("{mid:?}:{thread:?}:{to}");
        let draft = self.drafts.entry(key.clone()).or_default();
        ui.horizontal_wrapped(|ui| {
            for (icon, label) in [
                ("🥹", "Xúc động"),
                ("💛", "Tim vàng"),
                ("😍", "Yêu thích"),
                ("😂", "Cười"),
                ("🥰", "Mến"),
                ("😭", "Khóc"),
                ("❤️", "Tim"),
                ("🔥", "Lửa"),
                ("😮", "Bất ngờ"),
                ("🫶", "Thả tim"),
                ("✨", "Lấp lánh"),
                ("😘", "Hôn"),
                ("🤣", "Cười lớn"),
                ("🤍", "Tim trắng"),
                ("👍", "Thích"),
            ] {
                let font = egui::FontId::proportional(14.);
                let available = ui.fonts(|f| f.has_glyph(&font, icon.chars().next().unwrap()));
                if ui
                    .small_button(if available { icon } else { label })
                    .on_hover_text(label)
                    .clicked()
                {
                    draft.push_str(icon)
                }
            }
        });
        ui.add(
            egui::TextEdit::singleline(draft)
                .hint_text("Tin nhắn…")
                .desired_width(f32::INFINITY),
        );
        if ui
            .add_enabled(
                !draft.trim().is_empty(),
                egui::Button::new(format!("Gửi cho {}", self.names.get(&to).unwrap_or(&to))),
            )
            .clicked()
        {
            let text = draft.clone();
            let body = text.clone();
            let target = thread.clone();
            self.run(move|a|a.send(&to,&text,mid,target.as_deref()).map_err(|e|format!("{e} · Kiểm tra trước khi gửi lại.")),move|app,_|{
 app.drafts.remove(&key);
 if let Some(id)=thread{
 let list=List::Messages(id);
 if app.demo{app.sets.entry(list).or_default().data.insert(0,json!({"body":body,"sender":"me","id":uuid::Uuid::new_v4().to_string(),"created_at":Local::now().timestamp_millis()}))}else{app.load(list,false,true)}
 }
 app.notice=if app.demo{"Đã mô phỏng gửi"}else{"Đã gửi"}.into()
 })
        }
    }
    pub fn chat(&mut self, ui: &mut Ui) {
        let Some((id, to)) = self.thread.clone() else {
            if ui.button("Làm mới").clicked() {
                self.load(List::Chats, false, false)
            }
            self.more(ui, List::Chats);
            egui::ScrollArea::vertical().show(ui, |ui| {
                for d in self.data(&List::Chats).to_vec() {
                    let ids: Vec<_> = rows(&d["members"])
                        .iter()
                        .map(uid)
                        .filter(|id| !id.is_empty() && *id != self.me)
                        .collect();
                    let label = ids
                        .iter()
                        .map(|id| self.name(id))
                        .collect::<Vec<_>>()
                        .join(", ");
                    if ui
                        .button(format!("{} · {}", label, s(&d["latest_message"]["body"])))
                        .clicked()
                    {
                        let id = s(&d["id"]);
                        self.thread = Some((
                            id.clone(),
                            if ids.len() == 1 {
                                ids[0].clone()
                            } else {
                                String::new()
                            },
                        ));
                        let list = List::Messages(id);
                        if !self.demo || !self.sets.contains_key(&list) {
                            self.load(list, false, false)
                        }
                    }
                }
            });
            return;
        };
        let list = List::Messages(id.clone());
        if ui.button("Hội thoại").clicked() {
            self.thread = None;
            return;
        }
        self.more(ui, list.clone());
        egui::ScrollArea::vertical()
            .id_salt(&id)
            .stick_to_bottom(true)
            .max_height((ui.available_height() - 175.).max(100.))
            .show(ui, |ui| {
                for d in self.data(&list).iter().rev().cloned().collect::<Vec<_>>() {
                    let m = moment(&d);
                    let src = s(&m["src"]);
                    if !src.is_empty() {
                        if let Some(t) = self.cache.get(&self.ctx, &src, 320) {
                            show(ui, &t, 140.)
                        }
                    }
                    ui.label(format!(
                        "{} · {}  {} {}",
                        self.name(&uid(&d["sender"])),
                        date(&d["created_at"])
                            .map(|x| x.format("%H:%M").to_string())
                            .unwrap_or_default(),
                        s(&d["body"]),
                        reaction(&d["reactions"])
                    ));
                }
            });
        if !to.is_empty() {
            self.compose(ui, to, None, Some(id))
        } else {
            ui.label("Chỉ gửi tin nhắn cá nhân.");
        }
        if !self.demo && ui.input(|i| i.focused) {
            if self.sync.elapsed() >= Duration::from_secs(12) && !self.busy {
                self.load(list, false, true)
            }
            self.ctx.request_repaint_after(Duration::from_secs(12))
        }
    }
}
impl App {
    fn set_draft(&mut self, d: media::Draft) {
        self.studio.texture = Some(self.ctx.load_texture(
            "preview",
            d.preview.clone(),
            Default::default(),
        ));
        self.studio.draft = Some(d);
        self.studio.confirm = false;
        self.studio.camera = None;
    }
    fn clear_draft(&mut self) {
        self.studio = Studio {
            device: self.studio.device.clone(),
            ..Default::default()
        };
    }
    fn published(&mut self, ok: bool) {
        if ok {
            self.clear_draft();
            self.notice = if self.demo {
                "Đã mô phỏng đăng. Không có dữ liệu được gửi."
            } else {
                "Đã xác nhận bài đăng."
            }
            .into()
        } else {
            self.studio.pending = true;
            self.notice = "Chưa xác nhận. Kiểm tra trên điện thoại trước khi đăng lại.".into()
        }
    }
    pub fn studio(&mut self, ui: &mut Ui) {
        egui::ScrollArea::vertical().show(ui, |ui| {
            if self.studio.pending {
                if ui.button("Kiểm tra lại lịch sử").clicked() {
                    self.run(|a| a.verify(), Self::published)
                }
                if ui
                    .button("Đã kiểm tra trên điện thoại · Xóa nháp")
                    .clicked()
                {
                    self.run(
                        |a| {
                            a.pending = None;
                            Ok(())
                        },
                        |app, _| app.clear_draft(),
                    )
                }
                return;
            }
            if let Some(t) = &self.studio.texture {
                camera_view(
                    ui,
                    t,
                    (ui.ctx().screen_rect().height() - 330.).max(140.),
                    self.studio.rim,
                );
                if self.studio.confirm {
                    ui.label("Đăng cho tất cả bạn bè? Video gốc bao gồm âm thanh nếu có.");
                    if ui
                        .button(if self.demo {
                            "Mô phỏng đăng"
                        } else {
                            "Xác nhận đăng lên Locket"
                        })
                        .clicked()
                    {
                        self.studio.confirm = false;
                        let d = self.studio.draft.as_ref().unwrap();
                        let cover = d.webp.clone();
                        let clip = d.movie.clone();
                        let caption = self.studio.caption.trim().to_owned();
                        self.run(
                            move |a| a.publish(&cover, clip.as_deref(), &caption),
                            Self::published,
                        )
                    }
                    if ui.button("Quay lại").clicked() {
                        self.studio.confirm = false
                    }
                    return;
                }
                ui.add(
                    egui::TextEdit::singleline(&mut self.studio.caption)
                        .hint_text("Chú thích")
                        .char_limit(120),
                );
                if self.studio.draft.as_ref().unwrap().movie.is_some()
                    && ui.button("Xem video gốc").clicked()
                {
                    let buf = self.studio.draft.as_ref().unwrap().movie.clone().unwrap();
                    self.run(move |_| media::play(&buf), |_, _| {})
                }
                ui.horizontal(|ui| {
                    if ui.button("Lưu riêng").clicked() {
                        let d = self.studio.draft.as_ref().unwrap();
                        let (name, data) = if let Some(movie) = &d.movie {
                            ("Sona.mp4", movie)
                        } else {
                            ("Sona.webp", &d.webp)
                        };
                        if let Some(path) = rfd::FileDialog::new().set_file_name(name).save_file() {
                            self.run(
                                {
                                    let bytes = data.clone();
                                    move |_| {
                                        std::fs::write(path, bytes)
                                            .map_err(|_| "Không lưu được tệp".to_owned())
                                    }
                                },
                                |_, _| {},
                            );
                        }
                    }
                    if ui.button("Giờ").clicked() {
                        self.studio.caption = chrono::Local::now().format("%H:%M").to_string();
                    }
                    if ui.button("Ngày").clicked() {
                        self.studio.caption = chrono::Local::now().format("%d/%m/%Y").to_string();
                    }
                    if ui.button("Đăng…").clicked() {
                        self.studio.confirm = true
                    }
                    if ui.button("Hủy nháp").clicked() {
                        self.clear_draft()
                    }
                });
                return;
            }
            if let Some(cam) = &mut self.studio.camera {
                if !cam.poll(&self.ctx) {
                    self.studio.capture = None;
                    self.studio.camera = None;
                    self.notice =
                        "Không mở được camera. Kiểm tra tên thiết bị và quyền riêng tư.".into();
                    return;
                }
                if let Some(t) = &cam.texture {
                    camera_view(
                        ui,
                        t,
                        (ui.ctx().screen_rect().height() - 230.).max(100.),
                        self.studio.rim,
                    );
                } else {
                    ui.spinner();
                }
                use crate::capture::{Mode, Recording};
                if let Some(raw) = cam.frame.as_ref() {
                    if let Some(mode) = self.studio.capture.as_mut() {
                        self.ctx.request_repaint_after(Duration::from_millis(70));
                        if ui.button("Hủy").clicked() {
                            self.studio.capture = None;
                            return;
                        }
                        match mode {
                            Mode::Booth {
                                next,
                                selected,
                                frames,
                                previews,
                            } => {
                                let side = ((ui.available_width() - 36.) / 4.).clamp(28., 72.);
                                ui.horizontal(|ui| {
                                    for i in 0..4 {
                                        let button = if let Some(tex) = previews.get(i) {
                                            egui::Button::image(egui::Image::new((
                                                tex.id(),
                                                egui::vec2(side - 10., side - 10.),
                                            )))
                                        } else {
                                            egui::Button::new((i + 1).to_string())
                                        };
                                        if ui
                                            .add_enabled(
                                                next.is_none() && i <= frames.len(),
                                                button
                                                    .selected(*selected == i)
                                                    .min_size(egui::vec2(side, side)),
                                            )
                                            .clicked()
                                        {
                                            *selected = i;
                                        }
                                    }
                                });
                                if let Some(deadline) = *next {
                                    let left = deadline.saturating_duration_since(Instant::now());
                                    if left.is_zero() {
                                        let preview = self.ctx.load_texture(
                                            "booth",
                                            egui::ColorImage::from_rgb([720, 720], raw),
                                            Default::default(),
                                        );
                                        if *selected == frames.len() {
                                            frames.push(raw.clone());
                                            previews.push(preview);
                                        } else {
                                            frames[*selected] = raw.clone();
                                            previews[*selected] = preview;
                                        }
                                        *selected = frames.len();
                                        *next = None;
                                    } else if ui
                                        .button(format!(
                                            "Ảnh {}/4 · {}s · Dừng đếm",
                                            *selected + 1,
                                            left.as_secs() + 1
                                        ))
                                        .clicked()
                                    {
                                        *next = None;
                                    }
                                } else if *selected == 4 {
                                    if ui.button("Ghép 4 ảnh").clicked() {
                                        let photos = std::mem::take(frames);
                                        self.studio.capture = None;
                                        self.studio.camera = None;
                                        self.run(move |_| capture::booth(photos), Self::set_draft);
                                    }
                                } else {
                                    let action = if *selected < frames.len() {
                                        "Chụp lại"
                                    } else {
                                        "Chụp"
                                    };
                                    if ui
                                        .button(format!("{action} ảnh {}/4 · 3s", *selected + 1))
                                        .clicked()
                                    {
                                        *next = Some(Instant::now() + Duration::from_secs(3));
                                    }
                                }
                            }
                            Mode::Movie(rec) => {
                                rec.update(raw);
                                ui.label(format!(
                                    "Đang quay · {}/30s · {}",
                                    rec.start.elapsed().as_secs().min(30),
                                    if self.studio.mic {
                                        "Micro bật"
                                    } else {
                                        "Không thu âm"
                                    }
                                ));
                                if rec.done() || ui.button("Dừng quay").clicked() {
                                    if let Some(Mode::Movie(rec)) = self.studio.capture.take() {
                                        self.studio.camera = None;
                                        self.run(move |_| rec.finish(), Self::set_draft);
                                    }
                                }
                            }
                        }
                        return;
                    }
                    if ui.button("Photobooth 2×2").clicked() {
                        self.studio.capture = Some(Mode::Booth {
                            next: None,
                            selected: 0,
                            previews: vec![],
                            frames: vec![],
                        });
                        return;
                    }
                    ui.horizontal_wrapped(|ui| {
                        ui.checkbox(&mut self.studio.mic, "Micro");
                        for (i, label) in ["Trắng", "Vàng", "Hồng"].iter().enumerate() {
                            ui.selectable_value(&mut self.studio.rim, i, *label);
                        }
                    });
                    let needs_name = self.studio.mic && cfg!(target_os = "windows");
                    if needs_name {
                        ui.add(
                            egui::TextEdit::singleline(&mut self.studio.mic_name)
                                .hint_text("Tên micro DirectShow"),
                        );
                    }
                    if ui
                        .add_enabled(
                            !needs_name || !self.studio.mic_name.trim().is_empty(),
                            egui::Button::new("Quay 30 giây"),
                        )
                        .clicked()
                    {
                        self.studio.capture = Some(Mode::Movie(Recording::begin(
                            raw,
                            self.studio
                                .mic
                                .then(|| self.studio.mic_name.trim().to_owned()),
                        )));
                        return;
                    }
                }
                if ui
                    .add_enabled(cam.frame.is_some(), egui::Button::new("Chụp ảnh"))
                    .clicked()
                {
                    let raw = cam.frame.take().unwrap();
                    self.studio.camera = None;
                    self.run(
                        move |_| {
                            media::crop(
                                image::DynamicImage::ImageRgb8(
                                    image::RgbImage::from_raw(720, 720, raw).unwrap(),
                                ),
                                None,
                            )
                        },
                        Self::set_draft,
                    )
                }
                if ui.button("Tắt camera").clicked() {
                    self.studio.camera = None
                }
                return;
            }
            ui.heading("Thêm kỷ niệm");
            let mut path = ui.input(|i| i.raw.dropped_files.first().and_then(|f| f.path.clone()));
            if ui.button("Chọn ảnh hoặc video").clicked() {
                path = rfd::FileDialog::new()
                    .add_filter("Ảnh và video", &["jpg", "jpeg", "webp", "png", "mp4"])
                    .pick_file()
            }
            ui.label("Hoặc thả ảnh, video MP4 tối đa 10 MB tại đây.");
            if let Some(path) = path {
                self.run(move |_| media::load(&path), Self::set_draft);
                return;
            }
            ui.separator();
            ui.label(if cfg!(windows) {
                "Tên camera DirectShow"
            } else {
                "Thiết bị camera"
            });
            if ui.button("Tìm camera").clicked() {
                self.run(
                    |_| media::cameras(),
                    |app, v| {
                        app.studio.device = v[0].0.clone();
                        app.studio.cameras = v
                    },
                )
            }
            for (id, label) in &self.studio.cameras {
                ui.selectable_value(&mut self.studio.device, id.clone(), label);
            }
            ui.text_edit_singleline(&mut self.studio.device);
            if ui.button("Bật camera").clicked() {
                match media::Camera::start(&self.studio.device, self.ctx.clone()) {
                    Ok(cam) => {
                        self.notice.clear();
                        self.studio.camera = Some(cam)
                    }
                    Err(e) => self.notice = e,
                }
            }
        });
    }
}
