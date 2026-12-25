"""Run from the web branch with python -m unittest discover -s tests."""
import os
import unittest
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

WEB = Path(__file__).resolve().parents[1] / "web"
ORIGIN = "https://sona.test"
CDN = "https://cdn.locketcamera.com/"
FILES = {"index.html", "app.js", "data.js", "visit.js", "style.css",
         "welcome.css", "publish.js", "chat.js", "viewers.js"}


def history(count):
    return {"documents": [
        {"name": f"history/me/entries/{i}", "fields": {
            "user": {"stringValue": "friend"},
            "date": {"integerValue": str(1767000000 - i * 86400)},
            "thumbnail_url": {"stringValue": f"{CDN}{i}.svg"},
        }} for i in range(count)
    ]}


class CameraBase(unittest.TestCase):
    size = (1280, 800)

    @classmethod
    def setUpClass(cls):
        pw = sync_playwright().start()
        cls.addClassCleanup(pw.stop)
        cls.browser = pw.chromium.launch(channel=os.getenv("SONA_CHANNEL"),
                                         executable_path=os.getenv("SONA_BROWSER"))
        cls.addClassCleanup(cls.browser.close)

    def mock(self, route):
        req = route.request
        url = urlsplit(req.url)
        path = url.path.lstrip("/")
        if req.method == "GET" and url.hostname == "sona.test":
            if path == "config.js":
                return route.fulfill(content_type="application/javascript",
                                     body="export const appKey='fake',locketKey='fake'")
            if path in FILES:
                return route.fulfill(path=WEB / path)
        if req.method == "POST" and url.hostname == "identitytoolkit.googleapis.com" and path == "v1/accounts:signInWithPassword":
            return route.fulfill(json={"localId": "me", "idToken": "fake"})
        if req.method == "POST" and req.url == "https://api.locketcamera.com/fetchUserV2":
            return route.fulfill(json={"result": {"first_name": "Demo"}})
        if req.method == "GET" and url.hostname == "firestore.googleapis.com":
            if path.endswith("/history/me/entries"):
                return route.fulfill(json=history(self.count))
            if path.endswith(("/users/me", "/users/friend", "/users/me/conversations")):
                return route.fulfill(json={})
        if req.method == "GET" and (req.url.startswith(CDN) or path == "memory.svg" or path.startswith("looks/")):
            return route.fulfill(content_type="image/svg+xml", body=(
                '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">'
                f'<text y="60">{path[:5]}</text></svg>'))
        self.unexpected.append((req.method, url.hostname, path))
        route.abort()

    def login(self, count):
        self.count = count
        self.unexpected = []
        ctx = self.browser.new_context(service_workers="block", reduced_motion="reduce",
                                       viewport=dict(zip(("width", "height"), self.size)))
        self.addCleanup(self.assertEqual, self.unexpected, [])
        self.addCleanup(ctx.close)
        ctx.route("**/*", self.mock)
        p = self.p = ctx.new_page()
        p.on("pageerror", lambda err: self.unexpected.append(str(err)))
        p.set_default_timeout(3000)
        p.add_init_script("""navigator.mediaDevices.getUserMedia = async () => {
          throw new DOMException('Mock denial', 'NotAllowedError')
        }""")
        p.clock.install()
        p.goto(ORIGIN + "/index.html#auth")
        self.find = p.locator
        self.find("#privacy [value=no]").click()
        self.find("#auth [name=email]").fill("demo@example.test")
        self.find("#auth [name=password]").fill("fake-password")
        self.find("#auth button").click()
        expect(self.find("#status")).to_have_text(
            f"{count} mục" if count else "Locket chưa trả về dữ liệu.")
        expect(self.find("#view .tile")).to_have_count(count)
        self.reel = self.find("#momentReel")

    def open_fake_camera(self):
        self.login(2)
        self.p.evaluate("""() => {
          navigator.mediaDevices.getUserMedia = async () => {
            const c = document.createElement('canvas')
            c.width = c.height = 320
            const g = c.getContext('2d')
            window.paint = color => {g.fillStyle = color; g.fillRect(0,0,320,320)}
            paint('red')
            window.fakeStream = c.captureStream(24)
            return fakeStream
          }
        }""")
        self.find("#shutter").click()
        self.find("#start").click()
        expect(self.find("#booth")).to_be_visible()


class Desktop(CameraBase):
    def button(self, name):
        return self.reel.get_by_role("button", name=name, exact=True)

    def slide(self, i):
        img = self.reel.locator("img").first
        expect(img).to_have_attribute("src", f"{CDN}{i}.svg")
        expect(img).to_have_js_property("naturalWidth", 120)

    def test_limit_keyboard_and_replay(self):
        self.login(61)
        self.find("#reel").click()
        self.button("Tạm dừng").click()
        self.slide(59)
        expect(self.button("Ảnh trước")).to_be_disabled()
        self.p.keyboard.press("ArrowRight")
        self.slide(58)
        self.p.keyboard.press("ArrowLeft")
        self.slide(59)
        for i in range(58, -1, -1):
            self.p.keyboard.press("ArrowRight")
            self.slide(i)
        expect(self.button("Ảnh sau")).to_be_disabled()
        self.button("Xem lại").click()
        self.slide(59)

    def test_timer(self):
        self.login(3)
        self.find("#reel").click()
        self.button("Tạm dừng").click()
        self.p.clock.fast_forward(5000)
        self.slide(2)
        self.button("Tiếp tục").click()
        self.p.clock.fast_forward(2000)
        self.slide(1)
        self.button("Ảnh sau").click()
        self.slide(0)
        self.button("Ảnh trước").click()
        self.slide(1)
        self.button("Đóng").click()
        expect(self.reel).to_be_hidden()
        self.p.clock.fast_forward(4000)
        expect(self.reel.locator("img")).to_have_count(0)
        self.find("#reel").click()
        self.slide(2)

    def test_empty(self):
        self.login(0)
        messages = []
        def dismiss(dialog):
            messages.append(dialog.message)
            dialog.accept()
        self.p.once("dialog", dismiss)
        self.find("#reel").click()
        self.assertEqual(messages, ["Chưa có ảnh để trình chiếu"])
        expect(self.reel).to_be_hidden()

    def test_single_and_layout(self):
        self.login(1)
        self.find("#reel").click()
        self.slide(0)
        for name in ("Ảnh trước", "Ảnh sau", "Xem lại", "Đóng"):
            button = self.button(name)
            expect(button).to_be_in_viewport(ratio=1)
            if name.startswith("Ảnh"):
                expect(button).to_be_disabled()
        self.p.keyboard.press("Escape")
        expect(self.reel).to_be_hidden()
        self.assertTrue(self.p.evaluate("document.documentElement.scrollWidth <= innerWidth"))

    def test_reply_and_return(self):
        self.login(2)
        self.find(".tile").first.click()
        self.p.get_by_label("Thêm cảm xúc").click()
        self.find(".emojiTray").get_by_text("🔥", exact=True).click()
        expect(self.p.get_by_label("Trả lời ảnh")).to_have_value("🔥")
        expect(self.find(".emojiTray")).to_be_hidden()
        self.find("#backGrid").click()
        expect(self.find("#view .tile")).to_have_count(2)
        expect(self.find("#reel")).to_be_visible()

    def test_booth(self):
        self.open_fake_camera()
        self.find("#booth").click()
        self.p.clock.fast_forward(15000)
        expect(self.find("#boothSlots canvas")).to_have_count(0)
        for n, color in enumerate(('red', 'lime', 'blue', 'red')):
            self.p.evaluate("color=>paint(color)", color)
            self.p.wait_for_timeout(130)
            self.find("#snap").click()
            expect(self.find("#boothCount")).to_have_text("3")
            self.p.clock.fast_forward(3100)
            self.p.clock.fast_forward(12000)
            expect(self.find("#boothSlots canvas")).to_have_count(n+1)
        self.p.get_by_label("Chụp lại ảnh 4").click()
        self.p.evaluate("paint('yellow')")
        self.p.wait_for_timeout(150)
        self.find("#snap").click()
        self.p.clock.fast_forward(3100)
        self.p.get_by_label("Ghép 4 ảnh").click()
        expect(self.find("#draft")).to_be_visible()
        pixels = self.find("#studio canvas").evaluate("""c => [270,810].flatMap(y =>
          [270,810].map(x => Array.from(c.getContext('2d').getImageData(x,y,1,1).data)
          .slice(0,3).map(v => Number(v>125))))""")
        self.assertEqual(pixels, [[1,0,0],[0,1,0],[0,0,1],[1,1,0]])
        self.assertFalse(self.p.evaluate("fakeStream.active"))

    def test_private_photo(self):
        self.open_fake_camera()
        self.find("#rim").click()
        expect(self.find("#rim")).to_contain_text("Hồng")
        self.find("#snap").click()
        self.find("#stampHeart").click()
        expect(self.find("#caption")).to_have_value("♡")
        with self.p.expect_download() as download:
            self.find("#privateSave").click()
        self.assertEqual(download.value.suggested_filename, "Sona.webp")

    def test_stop_video(self):
        self.open_fake_camera()
        self.find("#record30").click()
        self.p.wait_for_timeout(1050)
        self.find("#record30").click()
        expect(self.find("#clipPreview")).to_be_visible()
        expect(self.find("#draft")).to_be_visible()
        self.assertFalse(self.p.evaluate("fakeStream.active"))

    def test_cancel_capture(self):
        self.open_fake_camera()
        self.find("#booth").click()
        self.find("#snap").click()
        self.p.clock.fast_forward(1000)
        self.find("#snap").click()
        self.p.clock.fast_forward(6000)
        expect(self.find("#boothSlots canvas")).to_have_count(0)
        self.find("#cancelCapture").click()
        expect(self.find("#boothTray")).to_be_hidden()
        self.find("#record30").click()
        self.find("#cancelCapture").click()
        self.p.clock.fast_forward(31000)
        expect(self.find("#draft")).to_be_hidden()
        expect(self.find("#snap")).to_be_enabled()

    def test_calendar(self):
        self.login(2)
        self.find("#memories").click()
        expect(self.find("#month")).to_be_visible()
        expect(self.find("#shell")).to_have_attribute("data-tab", "calendar")
        self.find("nav [data-tab=photos]").click()
        expect(self.find("#view .tile")).to_have_count(2)

    def test_camera_denied(self):
        self.login(2)
        self.find("#shutter").click()
        self.find("#start").click()
        expect(self.find("#feedback")).to_contain_text("Không mở được camera")
        expect(self.find("#pick")).to_be_visible()
        expect(self.find("#snap")).to_be_hidden()


class NarrowWeb(Desktop):
    size = (360, 740)

class RecordingLimit(CameraBase):
    def test_automatic_stop(self):
        self.open_fake_camera()
        self.find("#record30").click()
        expect(self.find("#clipPreview")).to_be_visible(timeout=36000)
        self.assertFalse(self.p.evaluate("fakeStream.active"))
        duration = self.find("#clipPreview").evaluate("v=>v.duration")
        self.assertGreater(duration, 28)
        self.assertLessEqual(duration, 30)
