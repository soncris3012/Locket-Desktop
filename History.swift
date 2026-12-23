import Foundation

enum History {
    static func decode(_ value:Object) -> Any {
        if let list=value["arrayValue"] as? Object {return (list["values"] as? [Object] ?? []).map(decode)}
        if let s=value["stringValue"] {return s}
        if let s=value["referenceValue"] as? String {return String(s.split(separator:"/").last ?? "")}
        if let s=value["timestampValue"] as? String {
            let f=ISO8601DateFormatter()
            f.formatOptions=[.withInternetDateTime,.withFractionalSeconds]
            if let d=f.date(from:s) ?? ISO8601DateFormatter().date(from:s) {return d.timeIntervalSince1970}
        }
        if let s=value["integerValue"] as? String,let t=Double(s) {return t}
        if let t=value["doubleValue"] {return t}
        if let fields=(value["mapValue"] as? Object)?["fields"] as? [String:Object] {return fields.mapValues(decode)}
        return NSNull()
    }
    static func entry(_ doc:Object)->RemotePhoto? {
        guard let fields=doc["fields"] as? [String:Object] else{return nil}
        var m=fields.mapValues(decode)
        if let nested=m["moment"] as? Object {m.merge(nested){_,b in b}}
        if m["canonical_uid"]==nil {
            m["canonical_uid"]=m["moment_uid"] ?? m["id"] ?? (doc["name"] as? String)?.components(separatedBy:"/").last
        }
        return RemotePhoto(m)
    }
    static func merge(_ current:[RemotePhoto],_ incoming:[RemotePhoto])->[RemotePhoto] {
        var ids=Set<String>()
        return (incoming+current).filter{ids.insert($0.id).inserted}.sorted{($0.date ?? .distantPast)>($1.date ?? .distantPast)}
    }
    static func viewers(_ response:Object)throws->[String] {
        let root=response["result"] as? Object ?? response
        let data=root["data"] as? Object ?? root
        guard let a=(data["moment_views"] ?? data["viewers"] ?? data["views"]) as? [Any] else{throw Issue("Locket chưa cung cấp danh sách người xem cho tài khoản này.")}
        var ids=Set<String>(),out=[String]()
        for item in a {
            let m=item as? Object ?? [:]
            let user=m["user"] as? Object
            let raw=m["uid"] ?? m["user_uid"] ?? m["viewer_uid"] ?? user?["uid"] ?? m["user"]
            if let id=(item as? String) ?? (raw as? String),!id.isEmpty,ids.insert(id).inserted {out.append(id)}
        }
        if !a.isEmpty && out.isEmpty {throw Issue("Không đọc được danh sách người xem.")}
        return out
    }
    static func page(_ base:String,_ token:String?) -> String {
        guard let token else{return base}
        let encoded=token.addingPercentEncoding(withAllowedCharacters:.alphanumerics)!
        return base+"&pageToken="+encoded
    }
}
