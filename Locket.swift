import SwiftUI
import ImageIO
import Security

private struct LoginTicket:Codable {
    let uid:String
    let refresh:String
    static var query:Object {
        [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:"com.soncris3012.sona.firebase",
         kSecAttrAccount as String:"active"]
    }
    static func read()->LoginTicket?{
        var q=query,result:CFTypeRef?
        q[kSecReturnData as String]=true
        guard SecItemCopyMatching(q as CFDictionary,&result)==errSecSuccess,let data=result as? Data else{return nil}
        return try? JSONDecoder().decode(Self.self,from:data)
    }
    func save()->Bool{
        guard let data=try? JSONEncoder().encode(self) else{return false}
        let values:Object=[kSecValueData as String:data,kSecAttrAccessible as String:kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        let code=SecItemUpdate(Self.query as CFDictionary,values as CFDictionary)
        if code==errSecItemNotFound {return SecItemAdd(Self.query.merging(values){_,b in b} as CFDictionary,nil)==errSecSuccess}
        return code==errSecSuccess
    }
    static func remove()->Bool{
        let code=SecItemDelete(query as CFDictionary)
        return code==errSecSuccess || code==errSecItemNotFound
    }
}


typealias Object = [String:Any]
struct Issue: LocalizedError {
    let message:String
    init(_ text:String){ message=text }
    var errorDescription:String? {message}
}
final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping (URLRequest?)->Void) { completionHandler(nil) }
}
enum Network {
    static let client:URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.httpCookieStorage=nil
        c.urlCredentialStorage=nil
        c.urlCache=nil
        c.timeoutIntervalForResource=25
        return URLSession(configuration:c,delegate:NoRedirect(),delegateQueue:nil)
    }()
    static func json(_ url:String,_ body:Object?=nil,token:String?=nil) async throws -> Object {
        guard let u=URL(string:url),u.scheme=="https",let host=u.host,
              ["locket-4252a.firebaseapp.com","identitytoolkit.googleapis.com","firestore.googleapis.com","api.locketcamera.com"].contains(host)
        else {throw Issue("Địa chỉ dịch vụ không hợp lệ.")}
        var r=URLRequest(url:u, cachePolicy:.reloadIgnoringLocalCacheData)
        if let token {
            guard ["firestore.googleapis.com","api.locketcamera.com"].contains(host) else {throw Issue("Sai máy chủ.")}
            r.setValue("Bearer "+token,forHTTPHeaderField:"Authorization")
        }
        if let body {
            r.httpMethod="POST"
            r.httpBody=try JSONSerialization.data(withJSONObject:body)
            r.setValue("application/json",forHTTPHeaderField:"Content-Type")
        }
        let (data,response)=try await client.data(for:r)
        let status=(response as? HTTPURLResponse)?.statusCode ?? 0
        let obj=(try? JSONSerialization.jsonObject(with:data)) as? Object
        guard status==200,let obj,obj["error"]==nil else {
            let code=(obj?["error"] as? Object)?["message"] as? String ?? ""
            if ["INVALID_LOGIN_CREDENTIALS","EMAIL_NOT_FOUND","INVALID_PASSWORD","INVALID_EMAIL"].contains(code) {throw Issue("Email hoặc mật khẩu không đúng.")}
            if status==429 || code.contains("TOO_MANY") {throw Issue("Quá nhiều yêu cầu. Hãy thử lại sau.")}
            throw Issue("Dịch vụ "+host+" từ chối hoặc không trả dữ liệu hợp lệ (HTTP "+String(status)+").")
        }
        return obj
    }
}
@MainActor enum TileCache {
    static let images:NSCache<NSURL,CGImage> = {
        let cache=NSCache<NSURL,CGImage>()
        cache.totalCostLimit=128*1024*1024
        cache.countLimit=360
        return cache
    }()
    nonisolated static func decode(_ data:Data) async throws -> CGImage {
        try Task.checkCancellation()
        guard data.count<20000000,let src=CGImageSourceCreateWithData(data as CFData,nil),
            let image=CGImageSourceCreateThumbnailAtIndex(src,0,[kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceCreateThumbnailWithTransform:true,kCGImageSourceThumbnailMaxPixelSize:400] as CFDictionary)
        else {throw Issue("Ảnh")}
        return image
    }
}
struct RemotePhoto:Identifiable {
    var id:String
    var url:URL
    var caption:String
    var date:Date?
    var author:String
    var video:URL?
    var reactions=[String:[String]]()
    static func media(_ raw:String?)->URL? {
        guard let raw,let u=URL(string:raw),u.scheme=="https",u.user==nil,u.password==nil,u.port==nil || u.port==443,
              ["cdn.locketcamera.com","firebasestorage.googleapis.com","storage.googleapis.com"].contains(u.host ?? "") else{return nil}
        return u
    }
    init?(_ m:Object) {
        video=Self.media((m["videoUrl"] ?? m["video_url"] ?? m["video"]) as? String)
        let thumb=(m["thumbnailUrl"] ?? m["thumbnail_url"] ?? m["image_url"] ?? m["imageUrl"] ?? m["url"]) as? String
        guard let u=Self.media(thumb) ?? video else{return nil}

        url=u
        id=(m["canonical_uid"] ?? m["moment_uid"] ?? m["id"]) as? String ?? u.absoluteString
        reactions=History.reactions(m,moment:id)
        caption=m["caption"] as? String ?? ""
        author=m["user"] as? String ?? (m["user"] as? Object)?["uid"] as? String ?? ""
        if let t=(m["date"] as? NSNumber)?.doubleValue ?? ((m["date"] as? Object)?["_seconds"] as? NSNumber)?.doubleValue {
            date=Date(timeIntervalSince1970:t>100000000000 ? t/1000:t)
        }
    }
    static func unpack(_ response:Object) throws -> [RemotePhoto] {
        let root=response["result"] ?? response
        let value=(root as? Object)?["data"] ?? root
        let rows=(value as? Object)?["moments"] ?? (value as? Object)?["data"] ?? value
        guard let array=rows as? [Object] else {throw Issue("Locket đã đổi định dạng bảng tin.")}
        var ids=Set<String>()
        let photos=array.compactMap(RemotePhoto.init).filter{ids.insert($0.id).inserted}
        if photos.isEmpty && !array.isEmpty {throw Issue("Bảng tin không có ảnh được hỗ trợ.")}
        return photos
    }
}
@MainActor final class Account:ObservableObject {
    @Published var signed=false
    @Published var posting=false
    @Published var receipt:PostReceipt?
    @Published var busy=false
    @Published var message=""
    @Published var photos=[RemotePhoto]()
    @Published var avatars=[String:RemotePhoto]()
    @Published var names=[String:String]()
    @Published var contacts=[String]()
    @Published var last:Date?
    @Published var feedOK=false
    private var uid="",token=""
    private var expiryTask: Task<Void,Never>?
    private var expiry=Date.distantPast
    private var generation=UUID()
    @Published var progress=""
    @Published var historyDone=false
    @Published var historyError=""
    private var cursor:String?
    private var pages=Set<String>()
    private var skipped=0
    @Published var friendError=""
    @Published var friendsReady=false
    @Published var loadingFriends=false
    var friendCount:String { friendsReady ? String(contacts.count) : (friendError.isEmpty ? "…" : "!") }
    private(set) var dates=[Date:[RemotePhoto]]()
    private var known=Set<String>()
    func index(_ photos:[RemotePhoto]) {
        for p in photos where known.insert(p.id).inserted {
            if let date=p.date {dates[Calendar.current.startOfDay(for:date),default:[]].append(p)}
        }
    }
    var me:String {uid}
    func readHistory(fetch: (String,String) async throws -> Object = {try await Network.json($0,token:$1)}) async throws {
        let g=generation
        let base="https://firestore.googleapis.com/v1/projects/locket-4252a/databases/locket/documents/history/"+uid+"/entries?pageSize=100&orderBy=date%20desc"
        let initial = !historyDone
        var next = initial ? cursor:nil
        historyError=""
        repeat {
            try Task.checkCancellation()
            guard g==generation else{throw CancellationError()}
            let data=try await fetch(History.page(base,next),token)
            guard g==generation else{throw CancellationError()}
            guard data.isEmpty || data["documents"] is [Object] || data["nextPageToken"] is String else{throw Issue("Định dạng lịch sử không hợp lệ.")}
            let docs=data["documents"] as? [Object] ?? []
            let entries=docs.compactMap(History.entry)
            if initial && !photos.isEmpty, let end=photos.last?.date,
               entries.allSatisfy({($0.date ?? .distantPast)<=end}) {
                var pageIDs=Set<String>()
                let fresh=entries.filter{!known.contains($0.id) && pageIDs.insert($0.id).inserted}
                index(fresh)
                photos.append(contentsOf:fresh)
            } else {
                index(entries)
                photos=History.merge(photos,entries)
            }
            if initial {skipped+=docs.count-entries.count}
            last=Date()
            if !initial {break}
            next=data["nextPageToken"] as? String
            if let n=next,!n.isEmpty {
                guard pages.insert(n).inserted else{throw Issue("Trang lịch sử bị lặp.")}
                cursor=n
                progress="Đang tải · "+String(photos.count)+" mục"
            } else {
                cursor=nil;historyDone=true
                progress="Đã tới cuối lịch sử máy chủ"
                if skipped>0 {progress+=" · "+String(skipped)+" mục không đọc được"}
                break
            }
        } while true
    }
    func activity(_ photo:RemotePhoto) async throws ->[History.Viewer] {
        guard signed,photo.author==uid,!uid.isEmpty,!photo.id.contains("://"),photos.contains(where:{$0.id==photo.id && $0.author==uid}) else{throw Issue("Không có quyền xem.")}
        let g=generation
        let response=try await Network.json("https://api.locketcamera.com/getMomentViews",["data":["moment_uid":photo.id]],token:token)
        guard generation==g else{throw CancellationError()}
        let root=response["result"] as? Object ?? response
        let data=root["data"] as? Object ?? root
        let reactions=photo.reactions.merging(History.reactions(data,moment:photo.id)){_,new in new}
        return History.activity(try History.viewers(response),reactions)
    }
    private var ticket:LoginTicket?
    private var renewing=false
    private func schedule(_ delay:Int){
        expiryTask?.cancel()
        let g=generation
        expiryTask=Task { [weak self] in
            do{try await Task.sleep(for:.seconds(delay))}catch{return}
            guard let self,g==self.generation else{return}
            self.expiryTask=nil
            await self.resumeSession()
        }
    }
    private func accept(_ t:LoginTicket,_ bearer:String,_ lifetime:String?) {
        uid=t.uid;token=bearer;ticket=t
        let seconds=max(1,min(3600,Int(lifetime ?? "") ?? 3600))
        expiry=Date().addingTimeInterval(Double(seconds))
        signed=true
        schedule(max(1,seconds-180))
    }
    func restore() async {
        guard !signed,!busy,ticket==nil,let saved=LoginTicket.read() else{return}
        ticket=saved
        await resumeSession()
    }
    func resumeSession() async {
        guard let old=ticket,!renewing,expiry.timeIntervalSinceNow<=181 else{return}
        let g=generation,restoring = !signed
        renewing=true
        if restoring {busy=true}
        defer {if generation==g {renewing=false;if restoring{busy=false}}}
        do {
            let cfg=try await Network.json("https://locket-4252a.firebaseapp.com/__/firebase/init.json")
            guard generation==g,cfg["projectId"] as? String=="locket-4252a",let k=cfg["apiKey"] as? String,
                  let url=URL(string:"https://securetoken.googleapis.com/v1/token?key="+k) else{throw Issue("Firebase")}
            var req=URLRequest(url:url)
            req.httpMethod="POST"
            req.setValue("application/x-www-form-urlencoded",forHTTPHeaderField:"Content-Type")
            var fields=URLComponents()
            fields.queryItems=[URLQueryItem(name:"grant_type",value:"refresh_token"),URLQueryItem(name:"refresh_token",value:old.refresh)]
            req.httpBody=fields.percentEncodedQuery?.replacingOccurrences(of:"+",with:"%2B").data(using:.utf8)
            let (data,r)=try await Network.client.data(for:req)
            guard generation==g else{return}
            let result=try JSONSerialization.jsonObject(with:data) as? Object
            let reason=(result?["error"] as? Object)?["message"] as? String ?? ""
            if ["INVALID_REFRESH_TOKEN","TOKEN_EXPIRED","USER_DISABLED","USER_NOT_FOUND","INVALID_GRANT"].contains(reason){
                logout();message="Locket đã kết thúc phiên. Hãy đăng nhập lại.";return
            }
            guard (r as? HTTPURLResponse)?.statusCode==200,result?["user_id"] as? String==old.uid,
                  let id=result?["id_token"] as? String,!id.isEmpty else{throw Issue("Firebase")}
            let new=LoginTicket(uid:old.uid,refresh:result?["refresh_token"] as? String ?? old.refresh)
            accept(new,id,result?["expires_in"] as? String)
            let saved=new.refresh==old.refresh || new.save()
            if restoring {busy=false;await update()}
            if g==generation {message=saved ? "" : "Không lưu được phiên mới vào Keychain."}
        }catch{
            if generation==g {message="Chưa gia hạn được phiên. Sona sẽ thử lại sau 30 giây.";schedule(30)}
        }
    }
    func logout(){
        TileCache.images.removeAllObjects()
        let cleared=ticket==nil || LoginTicket.remove()
        ticket=nil;renewing=false
        receipt=nil;dates=[:];known=[];friendError="";friendsReady=false;loadingFriends=false
        retryAfter = .distantPast;delay=5;progress="";historyDone=false;historyError="";cursor=nil;pages=[];skipped=0
        generation=UUID()
        signed=false;busy=false;message="";photos=[];avatars=[:];names=[:];contacts=[];last=nil;feedOK=false
        expiryTask?.cancel();expiryTask=nil;uid="";token="";expiry = .distantPast
        if !cleared {message="Chưa xóa được phiên trong Keychain."}
    }
    func login(_ email:String,_ password:String) async {
        guard !busy,!signed else{return}
        if ticket != nil {logout()}
        let g=generation
        busy=true;message=""
        do {
            let cfg=try await Network.json("https://locket-4252a.firebaseapp.com/__/firebase/init.json")
            guard cfg["projectId"] as? String=="locket-4252a",let k=cfg["apiKey"] as? String,k.range(of:"^AIza[A-Za-z0-9_-]{35}$",options:.regularExpression) != nil else {throw Issue("Không xác minh được cấu hình Firebase.")}
            guard generation==g else{return}
            let auth=try await Network.json("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+k,["email":email,"password":password,"returnSecureToken":true])
            guard generation==g else{return}
            guard let id=auth["localId"] as? String,id.range(of:"^[A-Za-z0-9_-]+$",options:.regularExpression) != nil,let bearer=auth["idToken"] as? String else {throw Issue("Cần xác minh thêm trong Locket trên iPhone.")}
            guard let refresh=auth["refreshToken"] as? String,!refresh.isEmpty else{throw Issue("Thiếu thông tin gia hạn.")}
            let t=LoginTicket(uid:id,refresh:refresh)
            let saved=t.save()
            accept(t,bearer,auth["expiresIn"] as? String)
            busy=false
            await update()
            if !saved && generation==g {message="Không lưu được phiên vào Keychain."}
        } catch {if generation==g {message=error.localizedDescription;busy=false}}
    }
    private var polling: UUID?
    private var retryAfter = Date.distantPast
    private var delay = 5
    func pollRecent() async {
        let g=generation
        guard signed, polling != g, Date() >= retryAfter, Date()<expiry else{return}
        polling=g
        defer {if polling==g {polling=nil}}
        let base="https://firestore.googleapis.com/v1/projects/locket-4252a/databases/locket/documents/history/"+uid+"/entries?pageSize=12&orderBy=date%20desc"
        do {
            var cursor:String?
            let hadHistory = !photos.isEmpty
            var incoming=[RemotePhoto]()
            var visited=Set<String>()
            repeat {
                let result=try await Network.json(History.page(base,cursor),token:token)
                guard g==generation,!Task.isCancelled else{return}
                let docs=result["documents"] as? [Object] ?? []
                let recent=docs.compactMap(History.entry)
                let overlap=recent.contains{known.contains($0.id)}
                incoming.append(contentsOf:recent)
                guard hadHistory,!overlap,!recent.isEmpty,let n=result["nextPageToken"] as? String,!n.isEmpty,visited.insert(n).inserted else{break}
                cursor=n
            } while true
            if incoming.contains(where:{!known.contains($0.id)}) {
                index(incoming)
                photos=History.merge(photos,incoming)
                last=Date()
            }
            delay=5
            retryAfter=Date().addingTimeInterval(1)
        } catch {
            guard g==generation else{return}
            delay=min(120,delay*2)
            retryAfter=Date().addingTimeInterval(Double(delay))
        }
    }
    func update() async {
        guard signed,!busy else{return}
        let g=generation
        busy=true;message=""
        defer {if generation==g {busy=false}}
        if Date()>=expiry {await resumeSession();guard g==generation,Date()<expiry else{return}}
        async let friendsJob:Void=readFriends()
        await readMoments(g)
        await friendsJob
    }
    private func readMoments(_ g:UUID) async {
        guard g==generation else{return}
        do {
            let feed=try await Network.json("https://api.locketcamera.com/getLatestMomentV2",["data":["excluded_users":[] as [String],"include_group_moments":true,"should_count_missed_moments":true] as Object],token:token)
            guard g==generation else{return}
            let newest=try RemotePhoto.unpack(feed);index(newest);photos=History.merge(photos,newest);last=Date();feedOK=true
        } catch {guard g==generation else{return};feedOK=false;message="Bảng tin · "+error.localizedDescription}
        guard g==generation,!Task.isCancelled else{return}
        do {
            names[uid]="Bạn"
            try await readHistory()
        } catch {
            guard g==generation else{return}
            historyError="Lịch sử · "+error.localizedDescription
            if !historyDone {progress="Tạm dừng · bấm làm mới để thử tiếp"}
        }
    }
    func applyProfile(_ profile:Object,for friend:String){
        let root=profile["result"] as? Object ?? profile
        let raw=root["data"] as? Object ?? root
        let data=(raw["user"] as? Object) ?? (raw["profile"] as? Object) ?? raw
        for field in ["profile_picture_url","profilePictureUrl","photo_url","profile_pic_url","photoURL","photoUrl"] {
            if let url=data[field] as? String,let pic=RemotePhoto(["thumbnail_url":url]){
                avatars[friend]=pic
                break
            }
        }
        if friend==uid {names[friend]="Bạn";return}
        let first=(data["first_name"] ?? data["firstName"]) as? String ?? ""
        let family=(data["last_name"] ?? data["lastName"]) as? String ?? ""
        let label=(first+" "+family).trimmingCharacters(in:.whitespaces)
        let fallback=(data["display_name"] ?? data["displayName"] ?? data["username"]) as? String
        names[friend]=label.isEmpty ? (fallback ?? names[friend] ?? "Bạn Locket"):label
    }
    func readFriends(loadProfile:(String,String) async throws -> Object = {try await Network.json("https://api.locketcamera.com/fetchUserV2",["data":["user_uid":$0]],token:$1)},fetch:(String,String) async throws -> Object = { try await Network.json($0,token:$1) }) async {
        guard signed,!loadingFriends else{return}
        let g=generation
        loadingFriends=true;friendError=""
        defer {if generation==g {loadingFriends=false}}
        do {
            let base="https://firestore.googleapis.com/v1/projects/locket-4252a/databases/(default)/documents/users/"+uid+"/friends?pageSize=300"
            var docs=[Object](),page:String?,seen=Set<String>()
            repeat {
                let result=try await fetch(History.page(base,page),token)
                guard g==generation else{return}
                docs += result["documents"] as? [Object] ?? []
                page=result["nextPageToken"] as? String
            } while page != nil && page != "" && seen.insert(page!).inserted
            var ids=Set<String>()
            contacts=docs.compactMap { doc in
                let field=(doc["fields"] as? Object)?["user"] as? Object
                return field?["stringValue"] as? String ?? (doc["name"] as? String)?.components(separatedBy:"/").last
            }.filter{!$0.isEmpty && ids.insert($0).inserted}
            friendsReady=true
            names[uid]="Bạn"
            for friend in [uid]+contacts where !friend.isEmpty {
                guard g==generation,!Task.isCancelled else{return}
                do {
                    let profile=try await loadProfile(friend,token)
                    guard g==generation,!Task.isCancelled else{return}
                    applyProfile(profile,for:friend)
                } catch {
                    guard g==generation,!Task.isCancelled else{return}
                    friendError="Một số hồ sơ chưa tải được."
                    if error.localizedDescription.contains("Quá nhiều yêu cầu"){break}
                }
            }
        } catch {if g==generation {friendError=(friendsReady ? "Cập nhật hồ sơ · ":"Bạn bè · ")+error.localizedDescription}}
    }
}

extension Account {
    func publish(_ image:CGImage,caption:String,owner:String,clip:Data?=nil,recipients:[String]=[],textColor:String="#FFFFFFE6",bgColors:[String]=[]) async throws {
        guard receipt==nil else {throw Issue("Hãy kiểm tra bài trước khi gửi lại.")}
        guard signed,uid==owner,!uid.isEmpty,!posting else {throw Issue("Hãy đăng nhập lại và kiểm tra tài khoản.")}
        guard Date()<expiry else {throw Issue("Phiên đã hết hạn. Hãy đăng nhập lại.")}
        let g=generation
        posting=true
        defer {posting=false}
        let bytes=try Publish.encode(image)
        var videoURL:String?
        if let clip {
            guard !clip.isEmpty,clip.count<=10_000_000 else{throw Issue("Video tối đa 10 MB.")}
            videoURL=try await Publish.upload(clip,uid:uid,token:token,movie:true)
            guard generation==g else{throw CancellationError()}
        }
        let url=try await Publish.upload(bytes,uid:uid,token:token)
        guard g==generation else {throw Issue("Phiên đã thay đổi. Ảnh chưa được đăng.")}
        let payload=Publish.payload(url:url,bytes:bytes,caption:caption.trimmingCharacters(in:.whitespacesAndNewlines),videoURL:videoURL,recipients:recipients,textColor:textColor,bgColors:bgColors)
        receipt=PostReceipt(owner:owner,filename:PostReceipt.filename(URL(string:url)!),videoName:videoURL.flatMap{URL(string:$0)}.map(PostReceipt.filename))
        var response:Object=[:]
        var problem=""
        do {
            response=try await Network.json("https://api.locketcamera.com/postMomentV2",payload,token:token)
        } catch { problem=error.localizedDescription }
        guard g==generation else {throw Issue("Phiên đã đổi. Hãy kiểm tra bài trên iPhone.")}
        if clip==nil && Publish.confirmed(response) {
            receipt=nil
            Task {await self.refreshPosts(g)}
            return
        }
        do {try await checkPost()} catch {
            if !problem.isEmpty {throw Issue(problem+" Kiểm tra bài trên iPhone trước khi thử lại.")}
            throw error
        }
    }
    private func refreshPosts(_ g:UUID) async {
        guard generation==g,let feed=try? await Network.json("https://api.locketcamera.com/getLatestMomentV2",["data":["excluded_users":[] as [String],"include_group_moments":true] as Object],token:token),
              let items=try? RemotePhoto.unpack(feed),g==generation else{return}
        index(items);photos=History.merge(photos,items);last=Date()
    }
    func checkPost() async throws {
        guard let receipt,signed,uid==receipt.owner else {throw Issue("Hãy kiểm tra trên iPhone.")}
        let g=generation
        let path="https://firestore.googleapis.com/v1/projects/locket-4252a/databases/locket/documents/history/"+uid+"/entries?pageSize=60&orderBy=date%20desc"
        let match=try await receipt.verify {
            guard self.generation==g else {throw CancellationError()}
            if let local=self.photos.prefix(100).first(where:receipt.matches) {return [local]}
            let result=try await Network.json(path,token:self.token)
            guard self.generation==g else {throw CancellationError()}
            return (result["documents"] as? [Object] ?? []).compactMap(History.entry)
        }
        guard g==generation,let match else {throw Issue("Chưa xác nhận được bài đăng. Chọn Kiểm tra lại để tránh gửi trùng.")}
        index([match]);photos=History.merge(photos,[match]);last=Date()
        self.receipt=nil
    }
}

struct ThreadSummary:Identifiable {
    let id:String
    let members:[String]
    let preview:String
    let time:Date?
    init?(_ doc:Object) {
        guard let key=(doc["name"] as? String)?.split(separator:"/").last,let fields=doc["fields"] as? [String:Object] else{return nil}
        id=String(key)
        let f=fields.mapValues(History.decode)
        members=f["members"] as? [String] ?? []
        let latest=f["latest_message"] as? Object
        preview=latest?["body"] as? String ?? ""
        time=((f["last_updated"] ?? latest?["created_at"]) as? Double).map(Date.init(timeIntervalSince1970:))
    }
}
struct ChatLine:Identifiable {
    let id:String,sender:String,text:String
    let photo:RemotePhoto?
    let time:Date?
    init?(_ doc:Object) {
        guard let key=doc["name"] as? String,let fields=doc["fields"] as? [String:Object] else{return nil}
        let f=fields.mapValues(History.decode)
        id=key; sender=f["sender"] as? String ?? ""
        photo=RemotePhoto(f["moment"] as? Object ?? f)
        let body=f["body"] as? String ?? ""
        let reactions=(f["reactions"] as? [Object] ?? []).compactMap{$0["emoji"] as? String}.joined()
        text=(body.isEmpty && photo==nil ? "Tin nhắn đa phương tiện":body)+(reactions.isEmpty ? "":"  "+reactions)
        time=(f["created_at"] as? Double).map(Date.init(timeIntervalSince1970:))
    }
}
extension Account {
    func chatPage(_ thread:ThreadSummary?,_ cursor:String?) async throws -> ([Object],String?) {
        let g=generation
        guard signed,!uid.isEmpty else{throw Issue("Cần đăng nhập Locket.")}
        var path="users/"+uid+"/conversations?pageSize=100&orderBy=last_updated%20desc"
        if let thread {
            guard thread.id.range(of:"^[A-Za-z0-9_-]+$",options:.regularExpression) != nil else{throw Issue("Mã hội thoại không hợp lệ.")}
            path="conversations/"+thread.id+"/messages?pageSize=100&orderBy=created_at%20desc"
        }
        let root="https://firestore.googleapis.com/v1/projects/locket-4252a/databases/(default)/documents/"
        let data=try await Network.json(History.page(root+path,cursor),token:token)
        try Task.checkCancellation()
        guard g==generation else{throw CancellationError()}
        return (data["documents"] as? [Object] ?? [],data["nextPageToken"] as? String)
    }
}

extension ThreadSummary {
    func recipient(_ me:String)->String? {
        let others=members.filter{$0 != me}
        guard others.count==1,!others[0].isEmpty else{return nil}
        return others[0]
    }
}
extension Account {
    func sendChat(_ thread:ThreadSummary,text:String) async throws {
        guard let receiver=thread.recipient(uid) else{throw Issue("Chỉ gửi được trong hội thoại cá nhân.")}
        try await sendText(receiver,text:text,threadID:thread.id,moment:nil)
    }
    func reply(to photo:RemotePhoto,text:String) async throws {
        guard !photo.id.contains("://"),!photo.id.isEmpty else{throw Issue("Không có mã ảnh.")}
        try await sendText(photo.author,text:text,threadID:nil,moment:photo.id)
    }
    private func sendText(_ receiver:String,text:String,threadID:String?,moment:String?) async throws {
        let g=generation
        let msg=text.trimmingCharacters(in:.whitespacesAndNewlines)
        guard signed,Date()<expiry,!receiver.isEmpty,receiver != uid,!msg.isEmpty else {throw Issue("Cần đăng nhập và chọn hội thoại cá nhân.")}
        let body:Object=["receiver_uid":receiver,"msg":msg,"moment_uid":(moment as Any?) ?? NSNull(),"from_memory":false,
                         "intensity":["value":"0","@type":"type.googleapis.com/google.protobuf.Int64Value"],
                         "client_token":UUID().uuidString]
        let reply=try await Network.json("https://api.locketcamera.com/sendChatMessageV2",["data":body],token:token)
        guard generation==g else{throw CancellationError()}
        let root=reply["result"] as? Object ?? reply
        let data=root["data"] as? Object ?? root
        let conversation=data["conversation_uid"] as? String
        guard ![reply,root,data].contains(where:{$0["error"] != nil || $0["success"] as? Bool == false || ($0["status"] as? Int ?? 0)>=400}),
              (conversation != nil && (threadID==nil || conversation==threadID)) || (conversation==nil && !(data["msg_id"] as? String ?? "").isEmpty)
        else {throw Issue("Chưa xác nhận được tin nhắn.")}
    }
    func apiCall(_ endpoint: String, body: Object = [:]) async -> Object? {
        guard signed, !token.isEmpty else { return nil }
        return try? await Network.json("https://api.locketcamera.com/" + endpoint, ["data": body], token: token)
    }
}

enum FriendGroup:String,CaseIterable {
    case incoming="Đã nhận",outgoing="Đã gửi",friends="Bạn bè"
    var collection:String {
        switch self {
        case .incoming:return "incoming_friend_requests"
        case .outgoing:return "outgoing_friend_requests"
        case .friends:return "friends"
        }
    }
}
extension Account {
    func friendIDs(_ kind:FriendGroup) async throws ->[String]{
        guard signed else{throw Issue("Cần đăng nhập.")}
        let g=generation
        let base="https://firestore.googleapis.com/v1/projects/locket-4252a/databases/(default)/documents/users/"+uid+"/"+kind.collection+"?pageSize=100"
        var cursor:String?,visited=Set<String>(),result=[String](),ids=Set<String>()
        repeat{
            try Task.checkCancellation()
            let data=try await Network.json(History.page(base,cursor),token:token)
            guard g==generation else{throw CancellationError()}
            for doc in data["documents"] as? [Object] ?? [] {
                let field=(doc["fields"] as? Object)?["user"] as? Object
                let user=kind == .friends ? field?["stringValue"] as? String : nil
                guard let id=user ?? (doc["name"] as? String)?.components(separatedBy:"/").last,
                      id.range(of:"^[A-Za-z0-9_-]{1,128}$",options:.regularExpression) != nil else{throw Issue("Mã hồ sơ không hợp lệ.")}
                if id != uid && ids.insert(id).inserted {result.append(id)}
            }
            cursor=data["nextPageToken"] as? String
            if let c=cursor,!c.isEmpty,!visited.insert(c).inserted{throw Issue("Trang bị lặp.")}
        }while cursor != nil && cursor != ""
        return result
    }
    func friendProfile(_ id:String) async throws ->String{
        let g=generation
        let reply=try await Network.json("https://api.locketcamera.com/fetchUserV2",["data":["user_uid":id]],token:token)
        guard g==generation else{throw CancellationError()}
        applyProfile(reply,for:id)
        let root=reply["result"] as? Object ?? reply
        let raw=root["data"] as? Object ?? root
        let user=(raw["user"] as? Object) ?? (raw["profile"] as? Object) ?? raw
        return user["username"] as? String ?? ""
    }
    func updateFriend(_ id:String,group:FriendGroup,accept:Bool) async throws ->[String]{
        let g=generation
        guard (!accept || group == .incoming),try await friendIDs(group).contains(id),g==generation else{throw Issue("Lời mời đã thay đổi.")}
        var payload:Object=["user_uid":id]
        let method=accept ? "acceptFriendRequest" : (group == .friends ? "removeFriend":"deleteFriendRequest")
        if method=="deleteFriendRequest"{payload["direction"]=group == .incoming ? "incoming":"outgoing"}
        let response=try await Network.json("https://api.locketcamera.com/"+method,["data":payload],token:token)
        let result=response["result"] as? Object ?? response
        let data=result["data"] as? Object ?? result
        guard g==generation,![response,result,data].contains(where:{$0["error"] != nil || $0["success"] as? Bool == false || ($0["status"] as? Int ?? 0)>=400}) else{throw Issue("Locket chưa xác nhận.")}
        let after=try await friendIDs(group)
        guard !after.contains(id) else{throw Issue("Đang chờ đồng bộ.")}
        if accept || group == .friends {
            let updated=try await friendIDs(.friends)
            guard updated.contains(id)==accept,g==generation else{throw Issue("Chưa đồng bộ bạn bè.")}
            contacts=updated
        }
        return after
    }
}
