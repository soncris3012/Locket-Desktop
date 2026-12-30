import AppKit
import CryptoKit

enum Publish {
    static let storage="https://firebasestorage.googleapis.com/v0/b/locket-img/o"
    typealias Transport = (URLRequest) async throws -> (Data,HTTPURLResponse)
    static func send(_ r:URLRequest) async throws -> (Data,HTTPURLResponse) {
        let (d,h)=try await Network.client.data(for:r)
        guard let http=h as? HTTPURLResponse else {throw Issue("Không nhận được phản hồi.")}
        return (d,http)
    }
    static func encode(_ image:CGImage)throws -> Data {
        let edge=min(image.width,image.height)
        let size=min(1080,edge)
        guard let crop=image.cropping(to:CGRect(x:(image.width-edge)/2,y:(image.height-edge)/2,width:edge,height:edge)),
              let ctx=CGContext(data:nil,width:size,height:size,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue)
        else {throw Issue("Không xử lý được ảnh.")}
        ctx.setFillColor(CGColor(gray:0,alpha:1))
        ctx.fill(CGRect(x:0,y:0,width:size,height:size))
        ctx.interpolationQuality = .high
        ctx.draw(crop,in:CGRect(x:0,y:0,width:size,height:size))
        guard let pixels=ctx.data else {throw Issue("Không đọc được ảnh.")}
        var output:UnsafeMutablePointer<UInt8>?
        let length=WebPEncodeRGBA(pixels.assumingMemoryBound(to:UInt8.self),Int32(size),Int32(size),Int32(ctx.bytesPerRow),90,&output)
        guard length>0,let output else {throw Issue("Không tạo được WebP.")}
        defer {WebPFree(output)}
        return Data(bytes:output,count:length)
    }
    static func check(_ response:HTTPURLResponse,_ bytes:Data,stage:String) throws {
        let status=response.statusCode
        guard !(200..<300).contains(status) else{return}
        let parsed=(try? JSONSerialization.jsonObject(with:bytes)) as? Object
        let info=parsed?["error"] as? Object
        let reason=(info?["message"] as? String ?? "").lowercased()
        let detail:String
        if reason.contains("app check") || reason.contains("appcheck") {
            detail="Firebase yêu cầu xác minh ứng dụng. Hãy đăng bằng Locket trên iPhone."
        } else if status==401 || reason.contains("token expired") || reason.contains("token has expired") {
            detail="Phiên không còn hợp lệ. Hãy đăng nhập lại."
        } else if status==403 {
            detail="Firebase từ chối quyền tải ảnh. Ảnh chưa được đăng lên Locket. Bạn có thể lưu trên Mac."
        } else if status==429 {detail="Quá nhiều yêu cầu. Hãy thử lại sau."}
        else {detail="Tải ảnh không thành công."}
        throw Issue("Firebase · "+stage+" (HTTP "+String(status)+"). "+detail)
    }
    static func upload(_ data:Data,uid:String,token:String,movie:Bool=false,transport:Transport=send) async throws -> String {
        let mime=movie ? "video/mp4":"image/webp"
        let bucket=movie ? "locket-video":"locket-img"
        let storage="https://firebasestorage.googleapis.com/v0/b/"+bucket+"/o"
        let folder=movie ? "videos":"thumbnails"
        let name="users/"+uid+"/moments/"+folder+"/"+String(UUID().uuidString.replacingOccurrences(of:"-",with:"").prefix(20))+(movie ? ".mp4":".webp")
        let path=name.addingPercentEncoding(withAllowedCharacters:CharacterSet.alphanumerics.union(CharacterSet(charactersIn:"-._")))!
        var r=URLRequest(url:URL(string:storage+"?name="+path+"&uploadType=resumable")!)
        r.httpMethod="POST"
        r.setValue("Firebase "+token,forHTTPHeaderField:"Authorization")
        r.setValue("application/json",forHTTPHeaderField:"Content-Type")
        r.setValue("start",forHTTPHeaderField:"X-Goog-Upload-Command")
        r.setValue("resumable",forHTTPHeaderField:"X-Goog-Upload-Protocol")
        r.setValue(mime,forHTTPHeaderField:"X-Goog-Upload-Header-Content-Type")
        r.setValue(String(data.count),forHTTPHeaderField:"X-Goog-Upload-Header-Content-Length")
        r.httpBody=try JSONSerialization.data(withJSONObject:["contentType":mime,"name":name])
        let (reply,start)=try await transport(r)
        try check(start,reply,stage:"Khởi tạo")
        guard let raw=start.value(forHTTPHeaderField:"X-Goog-Upload-URL"),let u=URL(string:raw),
              u.scheme=="https",u.host=="firebasestorage.googleapis.com",u.user==nil,u.password==nil,
              u.port==nil || u.port==443,u.path=="/v0/b/"+bucket+"/o" else {throw Issue("Địa chỉ tải ảnh không hợp lệ.")}
        var upload=URLRequest(url:u)
        upload.httpMethod="POST"
        upload.setValue("Firebase "+token,forHTTPHeaderField:"Authorization")
        upload.setValue("upload, finalize",forHTTPHeaderField:"X-Goog-Upload-Command")
        upload.setValue("0",forHTTPHeaderField:"X-Goog-Upload-Offset")
        upload.setValue(mime,forHTTPHeaderField:"Content-Type")
        upload.httpBody=data
        let (bytes,end)=try await transport(upload)
        try check(end,bytes,stage:movie ? "Gửi video":"Gửi ảnh")
        guard let info=try? JSONSerialization.jsonObject(with:bytes) as? Object,
              info["name"] as? String==name,let tokens=info["downloadTokens"] as? String,
              let key=tokens.split(separator:",").first,let escaped=String(key).addingPercentEncoding(withAllowedCharacters:.alphanumerics)
        else {throw Issue("Không xác nhận được ảnh đã tải lên (HTTP "+String(end.statusCode)+").")}
        return storage+"/"+path+"?alt=media&token="+escaped
    }
    static func payload(url:String,bytes:Data,caption:String,videoURL:String?=nil,recipients:[String]=[],textColor:String="#FFFFFFE6",bgColors:[String]=[])->Object {
        let digest=Insecure.MD5.hash(data:bytes).map{String(format:"%02x",$0)}.joined()
        var overlays=[Object]()
        if !caption.isEmpty {
            let details:Object=["type":"standard","text":caption,"text_color":textColor,"max_lines":4,"background":["material_blur":"regular","colors":bgColors] as Object]
            overlays.append(["overlay_id":"caption:standard","overlay_type":"caption","alt_text":caption,"data":details])
        }
        var data:Object=["thumbnail_url":url,"md5":digest,"recipients":recipients,"overlays":overlays,"analytics":Object()]
        if let videoURL {data["video_url"]=videoURL;data["is_video"]=true}
        return ["data":data]
    }
    static func confirmed(_ result:Object)->Bool {
        let root=result["result"] as? Object ?? result
        let data=root["data"] as? Object ?? root
        for item in [result,root,data] {
            if item["error"] != nil || item["success"] as? Bool == false || item["status"] as? Int ?? 0 >= 400 {return false}
        }
        return [root,data].contains { obj in
            (obj["success"] as? Bool)==true || (obj["status"] as? Int)==200 || (obj["status"] as? String)=="success" || !(obj["moment_uid"] as? String ?? "").isEmpty
        }
    }
}

struct PostReceipt {
    let owner:String
    let filename:String
    var videoName:String?=nil
    static func filename(_ url:URL)->String {
        let path=url.path(percentEncoded:true)
        return (path.removingPercentEncoding ?? path).components(separatedBy:"/").last ?? ""
    }
    func matches(_ photo:RemotePhoto)->Bool {
        !filename.isEmpty && !owner.isEmpty && photo.author==owner && Self.filename(photo.url)==filename && (videoName==nil || photo.video.map(Self.filename)==videoName)
    }
    func verify(delays:[UInt64]=[0,1,3],read:() async throws -> [RemotePhoto]) async throws -> RemotePhoto? {
        for seconds in delays {
            try await Task.sleep(for:.seconds(seconds))
            if let match=try await read().first(where:matches) {return match}
        }
        return nil
    }
}
