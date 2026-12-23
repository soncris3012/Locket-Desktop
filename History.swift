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
    struct Viewer:Identifiable {
        let id:String
        var count:Int?
        var last:Date?
        var observed:Date?
        var viewed=true
        var emoji=[String]()
        var time:Date { last ?? observed ?? .distantPast }
    }
    static func viewDate(_ value:Any?)->Date? {
        let fields=value as? Object
        let raw=fields?["_seconds"] ?? fields?["seconds"] ?? value
        if let n=Double(String(describing:raw ?? "")),n.isFinite,n>0,n<8640000000000000 {
            return Date(timeIntervalSince1970:n<1e11 ? n:n/1000)
        }
        guard let text=raw as? String else{return nil}
        let format=ISO8601DateFormatter()
        if let d=format.date(from:text){return d}
        format.formatOptions=[.withInternetDateTime,.withFractionalSeconds]
        return format.date(from:text)
    }
    static func viewers(_ response:Object)throws->[Viewer] {
        let root=response["result"] as? Object ?? response
        let data=root["data"] as? Object ?? root
        guard let a=(data["moment_views"] ?? data["viewers"] ?? data["views"]) as? [Any] else{throw Issue("Locket chưa cung cấp danh sách người xem cho tài khoản này.")}
        guard ![response,root,data].contains(where:{$0["error"] != nil || $0["success"] as? Bool == false || ($0["status"] as? Int ?? 0)>=400}) else{throw Issue("Không có quyền xem.")}
        if a.isEmpty,let total=(data["views_count"] ?? data["count"]) as? Int,total>0 {throw Issue("Locket chưa cung cấp danh sách người xem.")}
        var rows=[String:Viewer](), order=[String]()
        for item in a {
            let m=item as? Object ?? [:]
            let user=m["user"] as? Object
            let raw=m["viewer_uid"] ?? m["user_uid"] ?? user?["uid"] ?? m["user"] ?? m["uid"]
            guard let id=(item as? String) ?? (raw as? String),!id.isEmpty else{continue}
            if rows[id]==nil {order.append(id)}
            var v=rows[id] ?? Viewer(id:id)
            let c=m["view_count"] ?? m["views_count"] ?? m["viewCount"]
            let number=(c as? Object)?["value"] ?? c
            if let n=Int(String(describing:number ?? "")),n>(v.count ?? 0){v.count=n}
            if let d=viewDate(m["last_viewed_at"] ?? m["lastViewedAt"]),d>(v.last ?? .distantPast){v.last=d}
            if let d=viewDate(m["viewed_at"] ?? m["viewedAt"]),d>(v.observed ?? .distantPast){v.observed=d}
            rows[id]=v
        }
        if !a.isEmpty && rows.isEmpty {throw Issue("Không đọc được danh sách người xem.")}
        return order.compactMap{rows[$0]}.sorted{$0.time>$1.time}
    }
    static func page(_ base:String,_ token:String?) -> String {
        guard let token else{return base}
        let encoded=token.addingPercentEncoding(withAllowedCharacters:.alphanumerics)!
        return base+"&pageToken="+encoded
    }
}

extension History {
    static func reactions(_ source:Object, moment:String)->[String:[String]] {
        var result=[String:[String]]()
        func add(_ raw:Any?,_ fallback:String?=nil) {
            if let list=raw as? [Any] {for item in list {add(item,fallback)};return}
            let r=raw as? Object ?? [:]
            if let target=r["moment_uid"] as? String,target != moment{return}
            let actor=r["user_uid"] ?? r["sender_uid"] ?? r["user"] ?? r["sender"] ?? r["uid"]
            let uid=(actor as? Object)?["uid"] as? String ?? actor as? String ?? fallback
            guard let uid,!uid.isEmpty, fallback==nil || fallback==uid else{return}
            let value=raw as? String ?? r["emoji"] as? String ?? r["reaction"] as? String
            guard let emoji=value,emoji.count==1,emoji.unicodeScalars.contains(where:{$0.properties.isEmojiPresentation || $0.value==0xfe0f || ($0.properties.isEmoji && $0.value>127)}) else{return}
            if result[uid]?.contains(emoji) != true {result[uid,default:[]].append(emoji)}
        }
        for key in ["reactions","moment_reactions"] {
            if let map=source[key] as? Object,map["emoji"]==nil {
                for (id,v) in map {add(v,id)}
            }else{add(source[key])}
        }
        for item in (source["moment_views"] ?? source["views"] ?? source["viewers"]) as? [Any] ?? [] {
            guard let m=item as? Object else{continue}
            let actor=m["viewer_uid"] ?? m["user_uid"] ?? m["user"] ?? m["uid"]
            guard let id=actor as? String ?? (actor as? Object)?["uid"] as? String else{continue}
            add(m["reaction"] ?? m["reactions"] ?? m["emoji"],id)
        }
        return result
    }
    static func activity(_ viewers:[Viewer],_ reactions:[String:[String]])->[Viewer] {
        var list=viewers
        let ids=Set(viewers.map(\.id))
        for id in reactions.keys.sorted() where !ids.contains(id){list.append(Viewer(id:id,viewed:false))}
        for i in list.indices {list[i].emoji=reactions[list[i].id] ?? []}
        return list.filter{!$0.emoji.isEmpty}+list.filter{$0.emoji.isEmpty}
    }
}
