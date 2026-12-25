use super::*;
use std::{fs, path::PathBuf};
const ACCENTS: [(&str, [u8; 3]); 11] = [
    ("Tím", [158, 109, 225]),
    ("Cực quang", [54, 179, 159]),
    ("Hồng", [234, 118, 167]),
    ("Băng", [116, 179, 223]),
    ("Than chì", [134, 141, 146]),
    ("Đại dương", [68, 128, 222]),
    ("Bạc hà", [70, 181, 137]),
    ("Sâm panh", [198, 159, 107]),
    ("San hô", [238, 125, 98]),
    ("Mâm xôi", [179, 64, 115]),
    ("Đen vàng", [239, 184, 45]),
];
fn file() -> Option<PathBuf> {
    let home = if cfg!(windows) {
        std::env::var_os("APPDATA").map(PathBuf::from)?
    } else {
        let home = PathBuf::from(std::env::var_os("HOME")?);
        if cfg!(target_os = "macos") {
            home.join("Library/Application Support")
        } else {
            home.join(".config")
        }
    };
    Some(home.join("SonaNative").join("appearance.json"))
}
impl App {
    pub fn restore(&mut self) {
        let Some(v) = file()
            .and_then(|p| fs::read(p).ok())
            .and_then(|buf| serde_json::from_slice::<V>(&buf).ok())
        else {
            return;
        };
        self.columns = v["columns"].as_u64().unwrap_or(4).clamp(2, 7) as usize;
        self.accent = (v["accent"].as_u64().unwrap_or(0) as usize).min(ACCENTS.len() - 1);
        self.studio.device = v["device"]
            .as_str()
            .unwrap_or(&self.studio.device)
            .to_owned();
        self.ctx.set_theme(if v["dark"] == false {
            egui::Theme::Light
        } else {
            egui::Theme::Dark
        });
        self.apply_color()
    }
    pub fn apply_color(&self) {
        let [r, g, b] = ACCENTS[self.accent].1;
        self.ctx.style_mut(|st| {
            st.visuals.selection.bg_fill = egui::Color32::from_rgb(r, g, b).gamma_multiply(0.73);
            st.visuals.widgets.hovered.bg_stroke =
                egui::Stroke::new(1.5_f32, egui::Color32::from_rgb(r, g, b));
            st.spacing.button_padding = egui::vec2(9., 6.);
        });
    }
    pub fn preferences(&mut self, ui: &mut Ui) {
        ui.heading("Cài đặt");
        egui::widgets::global_theme_preference_buttons(ui);
        ui.add(egui::Slider::new(&mut self.columns, 2..=7).text("Cột ảnh"));
        ui.horizontal_wrapped(|ui| {
            for (i, (label, [r, g, b])) in ACCENTS.into_iter().enumerate() {
                if ui
                    .selectable_label(
                        self.accent == i,
                        egui::RichText::new(label).color(egui::Color32::from_rgb(r, g, b)),
                    )
                    .clicked()
                {
                    self.accent = i;
                    self.apply_color()
                }
            }
        });
        ui.label(format!("Tài khoản · {}", self.me));
        if ui.button("Lưu giao diện và thiết bị").clicked() {
            let v = json!({"columns":self.columns,"dark":ui.visuals().dark_mode,"accent":self.accent,"device":self.studio.device});
            self.notice = if file().is_some_and(|p| {
                fs::create_dir_all(p.parent().unwrap())
                    .and_then(|_| fs::write(p, v.to_string()))
                    .is_ok()
            }) {
                "Đã lưu"
            } else {
                "Không thể lưu cài đặt"
            }
            .into();
        }
        if !self.demo {
            ui.collapsing("Đồng bộ với Sona Web", |ui| {
                ui.label(
                    "Dùng tài khoản Firebase cài đặt riêng. Web hỗ trợ 3–5 cột và hai chủ đề.",
                );
                ui.add(
                    egui::TextEdit::singleline(&mut self.cloud_email).hint_text("Email Firebase"),
                );
                ui.add(
                    egui::TextEdit::singleline(&mut self.cloud_pass)
                        .password(true)
                        .hint_text("Mật khẩu Firebase"),
                );
                ui.horizontal(|ui| {
                    for (label, write) in [("Tải về", false), ("Lưu lên Firebase", true)] {
                        if ui
                            .add_enabled(
                                !self.cloud_email.trim().is_empty() && !self.cloud_pass.is_empty(),
                                egui::Button::new(label),
                            )
                            .clicked()
                        {
                            let email = self.cloud_email.clone();
                            let pass = std::mem::take(&mut self.cloud_pass);
                            let save = write.then_some((ui.visuals().dark_mode, self.columns));
                            self.run(
                                move |a| a.cloud(email, pass, save),
                                |app, (dark, cols)| {
                                    app.columns = cols;
                                    app.ctx.set_theme(if dark {
                                        egui::Theme::Dark
                                    } else {
                                        egui::Theme::Light
                                    });
                                    app.apply_color();
                                    app.notice = "Đã đồng bộ cài đặt".into();
                                },
                            )
                        }
                    }
                });
            });
        }
        if ui.button("Đăng xuất và xóa phiên").clicked() {
            self.run(Api::logout, |app, _| {
                *app = Self::new(app.ctx.clone());
                app.restore()
            })
        }
    }
}
