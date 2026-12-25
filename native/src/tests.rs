use super::*;
fn wait(app: &mut App) {
    let start = Instant::now();
    while app.busy {
        assert!(start.elapsed() < Duration::from_secs(8));
        std::thread::sleep(Duration::from_millis(5));
        app.poll()
    }
    assert!(app.notice.is_empty(), "{}", app.notice);
}
fn demo_app() -> App {
    let mut a = App::new(Context::default());
    a.login(true);
    wait(&mut a);
    assert_eq!(a.me, "me");
    a
}
fn frame(a: &mut App, width: f32, key: Option<Key>) -> Vec<String> {
    let mut input = egui::RawInput {
        screen_rect: Some(egui::Rect::from_min_size(
            egui::Pos2::ZERO,
            egui::vec2(width, 720.),
        )),
        ..Default::default()
    };
    if let Some(key) = key {
        input.events.push(egui::Event::Key {
            key,
            physical_key: None,
            pressed: true,
            repeat: false,
            modifiers: Default::default(),
        })
    }
    let result = a.ctx.clone().run(input, |ctx| a.render(ctx));
    result
        .shapes
        .into_iter()
        .filter_map(|shape| {
            if let egui::Shape::Text(t) = shape.shape {
                Some(t.galley.text().to_string())
            } else {
                None
            }
        })
        .collect()
}
#[test]
fn navigation_and_layout() {
    let mut app = demo_app();
    for w in [360., 1280.] {
        for (tab, label) in [
            (Tab::Home, "Trình chiếu"),
            (Tab::Calendar, "T2"),
            (Tab::Friends, "Tải tên"),
            (Tab::Studio, "Bật camera"),
            (Tab::Chat, "Làm mới"),
            (Tab::Settings, "Đăng xuất"),
        ] {
            app.go(tab);
            wait(&mut app);
            let labels = frame(&mut app, w, None);
            assert!(
                labels.iter().any(|s| s.contains(label)),
                "{tab:?}: {labels:?}"
            );
        }
    }
}
#[test]
fn reel_keyboard() {
    let mut app = demo_app();
    app.start(&app.selection());
    assert_eq!(app.slides.len(), 60);
    assert_eq!(app.slides[0]["id"], "m59");
    assert_eq!(app.slides[59]["id"], "m0");
    frame(&mut app, 360., Some(Key::Space));
    assert!(app.reel.paused());
    frame(&mut app, 360., Some(Key::ArrowRight));
    assert_eq!(app.reel.current(), Some(1));
    frame(&mut app, 360., Some(Key::ArrowLeft));
    assert_eq!(app.reel.current(), Some(0));
    frame(&mut app, 360., Some(Key::Escape));
    assert!(app.slides.is_empty());
}
#[test]
fn pagination_and_filter() {
    let mut app = demo_app();
    app.load(List::Feed, true, false);
    wait(&mut app);
    assert_eq!(app.selection().len(), 80);
    app.load(List::Feed, false, true);
    wait(&mut app);
    assert_eq!(app.selection().len(), 80);
    app.author = "an".into();
    assert_eq!(app.selection().len(), 27);
    app.video = true;
    assert!(app.selection().is_empty());
}
#[test]
fn reply_and_own_views() {
    let mut app = demo_app();
    app.focus = Some(app.selection()[1].clone());
    assert!(frame(&mut app, 800., None)
        .iter()
        .any(|s| s.contains("Gửi cho an")));
    app.focus = Some(app.selection()[0].clone());
    assert!(frame(&mut app, 800., None)
        .iter()
        .any(|s| s.contains("Người xem")));
}
#[test]
fn image_draft() {
    let draft = media::crop(image::DynamicImage::new_rgb8(1200, 1150), None).unwrap();
    assert_eq!(draft.preview.size, [1080, 1080]);
    assert_eq!(&draft.webp[8..12], b"WEBP");
}
#[test]
fn rejects_bad_mp4() {
    let f = tempfile::Builder::new().suffix(".mp4").tempfile().unwrap();
    f.as_file().set_len(10_000_001).unwrap();
    assert!(media::load(f.path()).is_err());
    f.as_file().set_len(12).unwrap();
    assert!(media::load(f.path()).is_err());
}
#[test]
fn date_units() {
    assert_eq!(date(&json!(1700000000)), date(&json!(1700000000000_i64)));
    assert!(date(&V::Null).is_none())
}

#[test]
#[ignore = "requires ffmpeg on PATH"]
fn synthetic_mp4() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("test.mp4");
    let status = std::process::Command::new("ffmpeg")
        .args([
            "-loglevel",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=c=blue:size=320x240:rate=5",
            "-t",
            "1",
            "-c:v",
            "mpeg4",
        ])
        .arg(&path)
        .status()
        .unwrap();
    assert!(status.success());
    let d = media::load(&path).unwrap();
    assert_eq!(d.preview.size, [240, 240]);
    assert_eq!(d.movie.unwrap(), std::fs::read(path).unwrap());
}
#[test]
fn clipboard_offline() {
    assert_eq!(media::clipboard("demo:4", true).unwrap().size, [480, 480]);
    assert!(media::clipboard("https://example.org", true).is_err());
}
