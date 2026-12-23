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
              let ctx=CGContext(data:nil,width:size,height:size,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)
        else {throw Issue("Không xử lý được ảnh.")}
        ctx.interpolationQuality = .high
        ctx.draw(crop,in:CGRect(x:0,y:0,width:size,height:size))
        guard let pic=ctx.makeImage(),let jpeg=NSBitmapImageRep(cgImage:pic).representation(using:.jpeg,properties:[.compressionFactor:0.87]) else {throw Issue("Không tạo được JPEG.")}
        return jpeg
    }
    static func upload(_ data:Data,uid:String,token:String,transport:Transport=send) async throws -> String {
        let name="users/"+uid+"/moments/thumbnails/"+UUID().uuidString+".jpg"
        let path=name.addingPercentEncoding(withAllowedCharacters:CharacterSet.alphanumerics.union(CharacterSet(charactersIn:"-._")))!
        var r=URLRequest(url:URL(string:storage+"?name="+path+"&uploadType=resumable")!)
        r.httpMethod="POST"
        r.setValue("Firebase "+token,forHTTPHeaderField:"Authorization")
        r.setValue("application/json",forHTTPHeaderField:"Content-Type")
        r.setValue("start",forHTTPHeaderField:"X-Goog-Upload-Command")
        r.setValue("resumable",forHTTPHeaderField:"X-Goog-Upload-Protocol")
        r.setValue("image/jpeg",forHTTPHeaderField:"X-Goog-Upload-Header-Content-Type")
        r.setValue(String(data.count),forHTTPHeaderField:"X-Goog-Upload-Header-Content-Length")
        r.httpBody=try JSONSerialization.data(withJSONObject:["contentType":"image/jpeg","name":name])
        let (_,start)=try await transport(r)
        guard (200..<300).contains(start.statusCode) else {throw Issue("Firebase từ chối tạo lượt tải ảnh (HTTP "+String(start.statusCode)+").")}
        guard let raw=start.value(forHTTPHeaderField:"X-Goog-Upload-URL"),let u=URL(string:raw),
              u.scheme=="https",u.host=="firebasestorage.googleapis.com",u.user==nil,u.password==nil,
              u.port==nil || u.port==443,u.path=="/v0/b/locket-img/o" else {throw Issue("Địa chỉ tải ảnh không hợp lệ.")}
        var upload=URLRequest(url:u)
        upload.httpMethod="POST"
        upload.setValue("Firebase "+token,forHTTPHeaderField:"Authorization")
        upload.setValue("upload, finalize",forHTTPHeaderField:"X-Goog-Upload-Command")
        upload.setValue("0",forHTTPHeaderField:"X-Goog-Upload-Offset")
        upload.setValue("image/jpeg",forHTTPHeaderField:"Content-Type")
        upload.httpBody=data
        let (bytes,end)=try await transport(upload)
        guard (200..<300).contains(end.statusCode),let info=try? JSONSerialization.jsonObject(with:bytes) as? Object,
              info["name"] as? String==name,let tokens=info["downloadTokens"] as? String,
              let key=tokens.split(separator:",").first,let escaped=String(key).addingPercentEncoding(withAllowedCharacters:.alphanumerics)
        else {throw Issue("Không xác nhận được ảnh đã tải lên (HTTP "+String(end.statusCode)+").")}
        return storage+"/"+path+"?alt=media&token="+escaped
    }
    static func payload(url:String,bytes:Data,caption:String)->Object {
        let digest=Insecure.MD5.hash(data:bytes).map{String(format:"%02x",$0)}.joined()
        var overlays=[Object]()
        if !caption.isEmpty {
            let details:Object=["type":"standard","text":caption,"text_color":"#FFFFFFE6","max_lines":4,"background":["material_blur":"regular","colors":[String]()] as Object]
            overlays.append(["overlay_id":"caption:standard","overlay_type":"caption","alt_text":caption,"data":details])
        }
        let data:Object=["thumbnail_url":url,"md5":digest,"recipients":[String](),"overlays":overlays,"analytics":Object()]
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
