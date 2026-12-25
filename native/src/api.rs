use base64::{engine::general_purpose::STANDARD, Engine};
use reqwest::blocking::{Client, RequestBuilder};
use serde_json::{json, Value as V};
use std::{
    io::Read,
    time::{Duration, Instant},
};
use uuid::Uuid;
pub type Res<T> = Result<T, String>;
pub fn s(v: &V) -> String {
    v.as_str().unwrap_or_default().to_owned()
}
pub fn first(v: &V, keys: &[&str]) -> String {
    keys.iter()
        .find_map(|k| v[*k].as_str().filter(|x| !x.is_empty()))
        .unwrap_or("")
        .into()
}
pub fn uid(v: &V) -> String {
    if v.is_string() {
        s(v)
    } else {
        s(&v["uid"])
    }
}
pub fn rows(v: &V) -> &[V] {
    v.as_array().map(Vec::as_slice).unwrap_or_default()
}
fn fields(v: &V) -> V {
    V::Object(
        v.as_object()
            .into_iter()
            .flatten()
            .map(|(k, v)| (k.clone(), unpack(v)))
            .collect(),
    )
}
fn unpack(v: &V) -> V {
    for k in ["stringValue", "booleanValue", "doubleValue"] {
        if let Some(x) = v.get(k) {
            return x.clone();
        }
    }
    if let Some(t) = v["timestampValue"].as_str() {
        return json!(chrono::DateTime::parse_from_rfc3339(t)
            .ok()
            .map(|t| t.timestamp_millis()));
    }
    if let Some(n) = v["integerValue"].as_str() {
        return json!(n.parse::<i64>().ok());
    }
    if let Some(r) = v["referenceValue"].as_str() {
        return json!(r.rsplit('/').next());
    }
    if let Some(m) = v.get("mapValue") {
        return fields(&m["fields"]);
    }
    if let Some(a) = v.get("arrayValue") {
        return V::Array(rows(&a["values"]).iter().map(unpack).collect());
    }
    V::Null
}
pub fn decode(d: &V) -> V {
    let mut v = fields(&d["fields"]);
    v["id"] = json!(s(&d["name"]).rsplit('/').next());
    v
}
pub fn moment(d: &V) -> V {
    let mut m = d
        .get("moment")
        .filter(|x| x.is_object())
        .unwrap_or(d)
        .clone();
    let id = ["canonical_uid", "moment_uid", "id"]
        .iter()
        .flat_map(|k| [&m[*k], &d[*k]])
        .find_map(|v| v.as_str().filter(|x| !x.is_empty()))
        .unwrap_or("")
        .to_owned();
    m["id"] = json!(id);
    let author = uid(&m["user"]);
    m["author"] = json!(if author.is_empty() {
        uid(&d["user"])
    } else {
        author
    });
    m["src"] = json!(first(
        &m,
        &["thumbnail_url", "thumbnailUrl", "image_url", "imageUrl"]
    ));
    m["movie"] = json!(first(&m, &["video_url", "videoUrl"]));
    for k in ["reactions", "moment_reactions", "date"] {
        if m[k].is_null() {
            m[k] = d[k].clone()
        }
    }
    m
}
fn valid(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 256
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b"_-".contains(&b))
}
fn checked(v: &V) -> Res<&V> {
    let r = v.get("result").unwrap_or(v);
    let data = r.get("data").unwrap_or(r);
    for x in [v, r, data] {
        if !x["error"].is_null()
            || x["success"] == false
            || x["status"]
                .as_u64()
                .or_else(|| s(&x["status"]).parse().ok())
                .unwrap_or(0)
                >= 400
        {
            return Err("Locket từ chối yêu cầu.".into());
        }
    }
    Ok(data)
}
pub fn client() -> Res<Client> {
    Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(Duration::from_secs(8))
        .timeout(Duration::from_secs(45))
        .build()
        .map_err(|_| "Không khởi tạo được HTTPS".into())
}
pub fn bytes(req: RequestBuilder, max: u64) -> Res<Vec<u8>> {
    let r = req.send().map_err(|_| "Lỗi kết nối hoặc quá thời gian.")?;
    if !r.status().is_success() {
        return Err(format!("Dịch vụ trả mã {}", r.status()));
    }
    let mut data = vec![];
    r.take(max + 1)
        .read_to_end(&mut data)
        .map_err(|_| "Lỗi đọc dữ liệu")?;
    if data.len() as u64 > max {
        return Err("Tệp vượt giới hạn".into());
    }
    Ok(data)
}
fn request(req: RequestBuilder) -> Res<V> {
    serde_json::from_slice(&bytes(req, 16_000_000)?).map_err(|_| "Phản hồi không hợp lệ".into())
}
pub fn media(c: &Client, url: &str, max: u64) -> Res<Vec<u8>> {
    let u = url::Url::parse(url).map_err(|_| "URL sai")?;
    if u.scheme() != "https"
        || !matches!(
            u.host_str(),
            Some(
                "firebasestorage.googleapis.com"
                    | "cdn.locketcamera.com"
                    | "storage.googleapis.com"
            )
        )
        || u.port().is_some()
        || !u.username().is_empty()
        || u.password().is_some()
    {
        return Err("Nguồn media không được hỗ trợ".into());
    }
    bytes(c.get(u), max)
}

pub struct Api {
    http: Client,
    pub me: String,
    key: String,
    token: String,
    refresh: String,
    remembered: bool,
    due: Instant,
    pub demo: bool,
    pub pending: Option<V>,
}
#[derive(Clone, PartialEq, Eq, Hash)]
pub enum List {
    Feed,
    Friends,
    Chats,
    Messages(String),
}
pub type Page = (Vec<V>, String);
impl Api {
    pub fn new() -> Res<Self> {
        Ok(Self {
            http: client()?,
            me: String::new(),
            key: std::env::var("SONA_FIREBASE_API_KEY").unwrap_or_default(),
            token: String::new(),
            refresh: String::new(),
            remembered: false,
            due: Instant::now(),
            demo: false,
            pending: None,
        })
    }
    pub fn login(&mut self, email: String, password: String, demo: bool) -> Res<String> {
        self.remembered = false;
        self.demo = demo;
        if demo {
            self.token.clear();
            self.refresh.clear();
            self.me = "me".into();
            return Ok(self.me.clone());
        }
        if self.key.is_empty() {
            return Err("Thiếu cấu hình SONA_FIREBASE_API_KEY.".into());
        }
        let v = request(
            self.http
                .post("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword")
                .query(&[("key", &self.key)])
                .json(&json!({"email":email.trim(),"password":password,"returnSecureToken":true})),
        )?;
        if !valid(&s(&v["localId"])) || s(&v["idToken"]).is_empty() {
            return Err("Cần xác minh tài khoản.".into());
        }
        self.me = s(&v["localId"]);
        self.token = s(&v["idToken"]);
        self.refresh = s(&v["refreshToken"]);
        self.due = Instant::now() + Duration::from_secs(3300);
        Ok(self.me.clone())
    }
    fn auth(&mut self) -> Res<()> {
        if self.demo || self.me.is_empty() {
            return Err("Chưa kết nối".into());
        }
        if Instant::now() >= self.due {
            let v = request(
                self.http
                    .post("https://securetoken.googleapis.com/v1/token")
                    .query(&[("key", &self.key)])
                    .form(&[
                        ("grant_type", "refresh_token"),
                        ("refresh_token", self.refresh.as_str()),
                    ]),
            )?;
            if v["user_id"] != self.me || s(&v["id_token"]).is_empty() {
                return Err("Phiên hết hạn. Đăng nhập lại.".into());
            }
            self.token = s(&v["id_token"]);
            if !s(&v["refresh_token"]).is_empty() {
                self.refresh = s(&v["refresh_token"])
            }
            if self.remembered {
                self.save_ticket()?
            }
            self.due = Instant::now() + Duration::from_secs(3300);
        }
        Ok(())
    }
    pub fn page(&mut self, list: &List, cursor: &str) -> Res<Page> {
        if self.demo {
            return Ok(super::demo::page(list, cursor));
        }
        self.auth()?;
        let me = &self.me;
        let (db, path, order) = match list {
            List::Feed => ("locket", format!("history/{me}/entries"), "date"),
            List::Friends => ("(default)", format!("users/{me}/friends"), ""),
            List::Chats => (
                "(default)",
                format!("users/{me}/conversations"),
                "last_updated",
            ),
            List::Messages(id) if valid(id) => (
                "(default)",
                format!("conversations/{id}/messages"),
                "created_at",
            ),
            _ => return Err("Mã hội thoại không hợp lệ".into()),
        };
        let mut req=self.http.get(format!("https://firestore.googleapis.com/v1/projects/locket-4252a/databases/{db}/documents/{path}")).bearer_auth(&self.token).query(&[("pageSize","80")]);
        if !order.is_empty() {
            req = req.query(&[("orderBy", format!("{order} desc"))])
        }
        if !cursor.is_empty() {
            req = req.query(&[("pageToken", cursor)])
        }
        let v = request(req)?;
        Ok((
            rows(&v["documents"]).iter().map(decode).collect(),
            s(&v["nextPageToken"]),
        ))
    }
    fn call(&mut self, route: &str, data: V) -> Res<V> {
        self.auth()?;
        let v = request(
            self.http
                .post(format!("https://api.locketcamera.com/{route}"))
                .bearer_auth(&self.token)
                .json(&json!({"data":data})),
        )?;
        checked(&v)?;
        Ok(v)
    }
    pub fn profile(&mut self, id: &str) -> Res<(String, String)> {
        if self.demo {
            return Ok(if id == "an" {
                ("An".into(), "demo:1".into())
            } else {
                ("Minh".into(), "demo:2".into())
            });
        }
        let v = self.call("fetchUserV2", json!({"user_uid":id}))?;
        let d = checked(&v)?;
        let p = d.get("user").or(d.get("profile")).unwrap_or(d);
        let n = format!(
            "{} {}",
            first(p, &["first_name", "firstName"]),
            first(p, &["last_name", "lastName"])
        );
        let name = if n.trim().is_empty() {
            first(p, &["display_name", "displayName", "username"])
        } else {
            n.trim().into()
        };
        Ok((
            if name.is_empty() {
                id.to_string()
            } else {
                name
            },
            first(
                p,
                &[
                    "profile_picture_url",
                    "profilePictureUrl",
                    "photo_url",
                    "profile_pic_url",
                ],
            ),
        ))
    }
    pub fn views(&mut self, m: &V) -> Res<Vec<V>> {
        if m["author"] != self.me || !valid(&s(&m["id"])) {
            return Err("Chỉ xem được lượt xem ảnh của bạn".into());
        }
        if self.demo {
            return Ok(vec![json!({"viewer_uid":"an","emoji":"❤️"})]);
        }
        let v = self.call("getMomentViews", json!({"moment_uid":m["id"]}))?;
        let d = checked(&v)?;
        ["moment_views", "views", "viewers"]
            .iter()
            .find_map(|k| d[*k].as_array())
            .cloned()
            .ok_or("Không có danh sách người xem".into())
    }
    pub fn send(
        &mut self,
        to: &str,
        text: &str,
        mid: Option<String>,
        thread: Option<&str>,
    ) -> Res<()> {
        if !valid(to)
            || to == self.me
            || text.trim().is_empty()
            || mid.as_ref().is_some_and(|x| !valid(x))
        {
            return Err("Kiểm tra người nhận và nội dung".into());
        }
        if self.demo {
            return Ok(());
        }
        let v=self.call("sendChatMessageV2",json!({"receiver_uid":to,"msg":text.trim(),"moment_uid":mid,"from_memory":false,"intensity":{"value":"0","@type":"type.googleapis.com/google.protobuf.Int64Value"},"client_token":Uuid::new_v4().to_string().to_uppercase()}))?;
        let d = checked(&v)?;
        let id = s(&d["conversation_uid"]);
        if (id.is_empty() && s(&d["msg_id"]).is_empty())
            || (!id.is_empty() && thread.is_some_and(|t| t != id))
        {
            return Err("Chưa xác nhận tin nhắn".into());
        }
        Ok(())
    }
    fn upload(&mut self, blob: &[u8], movie: bool) -> Res<V> {
        self.auth()?;
        if blob.is_empty() || blob.len() > 10_000_000 {
            return Err("Tệp phải nhỏ hơn hoặc bằng 10 MB".into());
        }
        let (bucket, dir, ext, mime) = if movie {
            ("video", "videos", "mp4", "video/mp4")
        } else {
            ("img", "thumbnails", "webp", "image/webp")
        };
        let base = format!("https://firebasestorage.googleapis.com/v0/b/locket-{bucket}/o");
        let name = format!(
            "users/{}/moments/{dir}/{}.{ext}",
            self.me,
            &Uuid::new_v4().simple().to_string()[..20]
        );
        let boundary = Uuid::new_v4();
        let meta = json!({"name":name,"contentType":mime});
        let mut body=format!("--{boundary}\r\nContent-Type: application/json; charset=utf-8\r\n\r\n{meta}\r\n--{boundary}\r\nContent-Type: {mime}\r\n\r\n").into_bytes();
        body.extend(blob);
        body.extend(format!("\r\n--{boundary}--").bytes());
        let v = request(
            self.http
                .post(&base)
                .query(&[("name", &name)])
                .header("Authorization", format!("Firebase {}", self.token))
                .header("X-Goog-Upload-Protocol", "multipart")
                .header(
                    "Content-Type",
                    format!("multipart/related; boundary={boundary}"),
                )
                .body(body),
        )?;
        let key = s(&v["downloadTokens"]);
        let key = key.split(',').next().unwrap_or("");
        if key.is_empty() || v["name"] != name {
            return Err("Tệp chưa được xác nhận".into());
        }
        let mut path = url::Url::parse(&base).unwrap();
        path.path_segments_mut().unwrap().push(&name);
        path.query_pairs_mut()
            .append_pair("alt", "media")
            .append_pair("token", key);
        if movie {
            return Ok(json!({"video_url":path.as_str(),"is_video":true}));
        }
        let hash = STANDARD
            .decode(s(&v["md5Hash"]))
            .ok()
            .filter(|v| v.len() == 16)
            .ok_or("Thiếu mã kiểm tra")?;
        Ok(
            json!({"thumbnail_url":path.as_str(),"md5":hash.iter().map(|b|format!("{b:02x}")).collect::<String>()}),
        )
    }
    pub fn publish(&mut self, cover: &[u8], clip: Option<&[u8]>, text: &str) -> Res<bool> {
        if self.pending.is_some() {
            return Err("Đang chờ xác nhận bài trước".into());
        }
        if self.demo {
            return Ok(true);
        }
        let mut data = self.upload(cover, false)?;
        if let Some(c) = clip {
            let video = self.upload(c, true)?;
            data["video_url"] = video["video_url"].clone();
            data["is_video"] = json!(true)
        }
        self.pending = Some(data.clone());
        data["analytics"] = json!({});
        data["recipients"] = json!([]);
        data["overlays"] = if text.is_empty() {
            json!([])
        } else {
            json!([{"overlay_id":"caption:standard","overlay_type":"caption","alt_text":text,"data":{"type":"standard","text":text,"text_color":"#FFFFFFE6","max_lines":4,"background":{"material_blur":"regular","colors":[]}}}])
        };
        if let Ok(v) = self.call("postMomentV2", data) {
            let d = checked(&v)?;
            if clip.is_none()
                && [&v, &v["result"], d].iter().any(|p| {
                    p["success"] == true
                        || p["status"] == 200
                        || p["status"] == "success"
                        || !s(&p["moment_uid"]).is_empty()
                })
            {
                self.pending = None;
                return Ok(true);
            }
        }
        self.verify()
    }
    pub fn verify(&mut self) -> Res<bool> {
        let Some(p) = self.pending.clone() else {
            return Ok(false);
        };
        for delay in [0, 1200, 3000] {
            std::thread::sleep(Duration::from_millis(delay));
            let Ok((items, _)) = self.page(&List::Feed, "") else {
                break;
            };
            if items
                .iter()
                .map(moment)
                .any(|m| matches_upload(&m, &p, &self.me))
            {
                self.pending = None;
                return Ok(true);
            }
        }
        Ok(false)
    }
}
fn matches_upload(m: &V, p: &V, me: &str) -> bool {
    fn same(a: &V, b: &V) -> bool {
        let a = s(a);
        let b = s(b);
        !a.is_empty() && a.split('?').next() == b.split('?').next()
    }
    m["author"] == me
        && same(&m["src"], &p["thumbnail_url"])
        && (p["video_url"].is_null() || same(&m["movie"], &p["video_url"]))
}

fn preferences(doc: &V) -> Res<(bool, usize)> {
    let v = decode(doc);
    let night = match v["theme"].as_str() {
        Some("night") => true,
        Some("plum") => false,
        _ => return Err("Chủ đề không hợp lệ".into()),
    };
    let cols = v["columns"]
        .as_u64()
        .filter(|n| (3..=5).contains(n))
        .ok_or("Số cột không hợp lệ")?;
    Ok((night, cols as usize))
}
impl Api {
    fn save_ticket(&self) -> Res<()> {
        if self.demo || self.refresh.is_empty() || !valid(&self.me) {
            return Err("Không có phiên để lưu.".into());
        }
        crate::session::write(&json!({"user":self.me,"refresh":self.refresh}).to_string())
    }
    pub fn remember(&mut self) -> Res<()> {
        self.save_ticket()?;
        self.remembered = true;
        Ok(())
    }
    pub fn resume(&mut self) -> Res<String> {
        if self.key.is_empty() {
            return Err("Thiếu SONA_FIREBASE_API_KEY.".into());
        }
        let ticket: V = serde_json::from_str(&crate::session::read()?)
            .map_err(|_| "Phiên đã lưu không hợp lệ")?;
        self.me = s(&ticket["user"]);
        self.refresh = s(&ticket["refresh"]);
        if !valid(&self.me) || self.refresh.is_empty() {
            return Err("Hãy đăng nhập lại.".into());
        }
        self.demo = false;
        self.due = Instant::now();
        self.remembered = true;
        self.auth()?;
        Ok(self.me.clone())
    }
    pub fn logout(&mut self) -> Res<()> {
        if !self.demo && self.remembered {
            crate::session::clear()?
        }
        self.token.clear();
        self.refresh.clear();
        self.me.clear();
        self.remembered = false;
        Ok(())
    }
    pub fn cloud(
        &self,
        email: String,
        pass: String,
        save: Option<(bool, usize)>,
    ) -> Res<(bool, usize)> {
        if self.demo || self.me.is_empty() {
            return Err("Không đồng bộ trong chế độ thử.".into());
        }
        let key = std::env::var("SONA_PREFERENCES_API_KEY")
            .ok()
            .filter(|v| !v.is_empty())
            .ok_or("Thiếu SONA_PREFERENCES_API_KEY.")?;
        let login = request(
            self.http
                .post("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword")
                .query(&[("key", key)])
                .json(&json!({"email":email.trim(),"password":pass,"returnSecureToken":true})),
        )?;
        let id = s(&login["localId"]);
        let token = s(&login["idToken"]);
        if !valid(&id) || token.is_empty() {
            return Err("Không xác thực được tài khoản cài đặt.".into());
        }
        let url=format!("https://firestore.googleapis.com/v1/projects/database-f972e/databases/(default)/documents/sona_preferences/{id}");
        let req = if let Some((dark, cols)) = save {
            let theme = if dark { "night" } else { "plum" };
            self.http.patch(url).query(&[("updateMask.fieldPaths","theme"),("updateMask.fieldPaths","columns")]).json(&json!({"fields":{"theme":{"stringValue":theme},"columns":{"integerValue":cols.clamp(3,5).to_string()}}}))
        } else {
            self.http.get(url)
        };
        preferences(&request(req.bearer_auth(token))?)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cloud_settings_validate_columns_and_theme() {
        let mut d =
            json!({"fields":{"theme":{"stringValue":"night"},"columns":{"integerValue":"4"}}});
        assert_eq!(preferences(&d).unwrap(), (true, 4));
        d["fields"]["columns"]["integerValue"] = json!("6");
        assert!(preferences(&d).is_err());
        d["fields"]["columns"]["integerValue"] = json!("3");
        d["fields"]["theme"]["stringValue"] = json!("unknown");
        assert!(preferences(&d).is_err());
    }
    #[test]
    fn demo_never_persists_or_syncs() {
        let mut a = Api::new().unwrap();
        a.login(String::new(), String::new(), true).unwrap();
        assert!(a.remember().is_err());
        assert!(a
            .cloud(String::new(), String::new(), Some((true, 3)))
            .is_err());
        assert_eq!(a.profile("an").unwrap().1, "demo:1");
        a.logout().unwrap();
        assert!(a.me.is_empty());
    }
    #[test]
    fn nested_history() {
        let d = decode(
            &json!({"name":"history/me/entries/a","fields":{"moment":{"mapValue":{"fields":{"user":{"referenceValue":"users/an"},"thumbnailUrl":{"stringValue":"test"},"date":{"integerValue":"123"}}}},"canonical_uid":{"stringValue":"real"},"reactions":{"arrayValue":{"values":[{"stringValue":"❤️"}]}}}}),
        );
        let m = moment(&d);
        assert_eq!(m["id"], "real");
        assert_eq!(m["src"], "test");
        assert_eq!(m["author"], "an");
        assert_eq!(m["date"], 123);
        assert_eq!(m["reactions"][0], "❤️")
    }
    #[test]
    fn nested_rejection() {
        for v in [
            json!({"success":false}),
            json!({"result":{"data":{"status":"403"}}}),
            json!({"status":200,"result":{"error":"denied"}}),
        ] {
            assert!(checked(&v).is_err())
        }
    }
    #[test]
    fn verify_requires_owner_and_video() {
        let p = json!({"thumbnail_url":"https://x/a?old","video_url":"https://x/v"});
        let m = json!({"src":"https://x/a?new","author":"me","movie":"https://x/v"});
        assert!(matches_upload(&m, &p, "me"));
        assert!(!matches_upload(&m, &p, "an"));
        assert!(!matches_upload(
            &m,
            &json!({"thumbnail_url":"https://x/a","video_url":"https://x/other"}),
            "me"
        ));
    }
    #[test]
    fn offline_guards() {
        let mut a = Api::new().unwrap();
        a.login(String::new(), String::new(), true).unwrap();
        assert!(a.send("me", "text", None, None).is_err());
        assert!(a.send("an", " ", None, None).is_err());
        assert!(a.send("an", "🔥", Some("m1".into()), None).is_ok());
        assert!(a.views(&json!({"id":"m1","author":"an"})).is_err());
        assert!(a.publish(&[1], None, "").unwrap());
        a.pending = Some(json!({}));
        assert!(a.publish(&[1], None, "").is_err());
        assert!(a.auth().is_err())
    }
    #[test]
    fn reject_external_media() {
        let c = client().unwrap();
        for u in [
            "file:///photo",
            "https://example.org",
            "http://cdn.locketcamera.com/a",
            "https://x@storage.googleapis.com/a",
        ] {
            assert!(media(&c, u, 2).is_err())
        }
    }
}
