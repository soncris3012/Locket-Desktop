use crate::api::{List, Page};
use serde_json::json;
pub fn page(list: &List, cursor: &str) -> Page {
    let now = chrono::Utc::now().timestamp_millis();
    let data = match list {
        List::Feed => {
            let start = if cursor.is_empty() { 0 } else { 64 };
            let end = if start == 0 { 64 } else { 80 };
            let items=(start..end).map(|i|json!({"id":format!("m{i}"),"date":now-86400000_i64*i,"user":(["me","an","minh"][i as usize%3]),"caption":format!("Kỷ niệm số {}",i+1),"thumbnail_url":format!("demo:{i}")})).collect();
            return (
                items,
                if start == 0 {
                    "next".into()
                } else {
                    String::new()
                },
            );
        }
        List::Friends => vec![
            json!({"id":"an","user":"an"}),
            json!({"id":"minh","user":"minh"}),
        ],
        List::Chats => vec![
            json!({"id":"chat","members":["me","an"],"latest_message":{"body":"Hẹn gặp lại!"}}),
        ],
        List::Messages(_) => vec![
            json!({"id":"2","body":"Hẹn gặp lại!","sender":"an","created_at":now}),
            json!({"id":"1","body":"Chào An","sender":"me","created_at":now-60000}),
        ],
    };
    (data, String::new())
}
