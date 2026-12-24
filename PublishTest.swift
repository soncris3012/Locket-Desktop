import AppKit
@main struct PublishTest {
    static func main() async throws {
        let image=CGContext(data:nil,width:1200,height:1100,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!.makeImage()!
        let bytes=try Publish.encode(image)
        precondition(String(decoding:bytes[8..<12],as:UTF8.self)=="WEBP")
        let pic=NSBitmapImageRep(data:bytes)!
        precondition(pic.pixelsWide==1080 && pic.pixelsHigh==1080)
        var n=0,name=""
        let url=try await Publish.upload(bytes,uid:"test",token:"dummy") { req in
            n+=1
            if n==1 {
                name=(try JSONSerialization.jsonObject(with:req.httpBody!) as! Object)["name"] as! String
                precondition(name.hasSuffix(".webp") && req.value(forHTTPHeaderField:"X-Goog-Upload-Header-Content-Type")=="image/webp")
                return (Data(),HTTPURLResponse(url:req.url!,statusCode:200,httpVersion:nil,headerFields:["X-Goog-Upload-URL":Publish.storage+"?upload_id=offline"])!)
            }
            precondition(req.httpBody==bytes)
            return (try JSONSerialization.data(withJSONObject:["downloadTokens":"example","name":name]),HTTPURLResponse(url:req.url!,statusCode:200,httpVersion:nil,headerFields:nil)!)
        }
        precondition(n==2 && url.hasSuffix("token=example"))
        var movieName=""
        let clip=Data([1,2,3])
        let movie=try await Publish.upload(clip,uid:"test",token:"dummy",movie:true){req in
            precondition(req.url!.path=="/v0/b/locket-video/o")
            if movieName.isEmpty {
                movieName=(try JSONSerialization.jsonObject(with:req.httpBody!) as! Object)["name"] as! String
                precondition(movieName.hasSuffix(".mp4") && movieName.hasPrefix("users/test/moments/videos/"))
                return (Data(),HTTPURLResponse(url:req.url!,statusCode:200,httpVersion:nil,headerFields:["X-Goog-Upload-URL":"https://firebasestorage.googleapis.com/v0/b/locket-video/o?upload_id=test"])!)
            }
            precondition(req.httpBody==clip && req.value(forHTTPHeaderField:"Content-Type")=="video/mp4")
            return (try JSONSerialization.data(withJSONObject:["downloadTokens":"example","name":movieName]),HTTPURLResponse(url:req.url!,statusCode:200,httpVersion:nil,headerFields:nil)!)
        }
        let data=Publish.payload(url:url,bytes:bytes,caption:"Test",videoURL:movie)["data"] as! Object
        precondition(data["video_url"] as? String==movie && data["thumbnail_url"] as? String==url)
        let proof=PostReceipt(owner:"test",filename:PostReceipt.filename(URL(string:url)!),videoName:PostReceipt.filename(URL(string:movie)!))
        precondition(proof.matches(RemotePhoto(["user":"test","thumbnail_url":url,"video_url":movie])!))
        precondition(!proof.matches(RemotePhoto(["user":"test","thumbnail_url":url])!))
        print("PASS MP4 upload, payload and video receipt")
        let payload=Publish.payload(url:url,bytes:bytes,caption:"Ảnh thử")["data"] as! Object
        precondition((payload["recipients"] as! [String]).isEmpty && (payload["overlays"] as! [Object]).count==1)
        precondition(!Publish.confirmed([:]) && !Publish.confirmed(["result":["status":403]]) && Publish.confirmed(["result":["status":200]]))
        var count=0
        do {
            _=try await Publish.upload(bytes,uid:"test",token:"dummy") {r in
                count+=1
                return (Data(),HTTPURLResponse(url:r.url!,statusCode:200,httpVersion:nil,headerFields:["X-Goog-Upload-URL":"https://invalid.example/"])!)
            }
            preconditionFailure()
        } catch {precondition(count==1)}
        for stage in 1...2 {
            var attempts=0
            do {
                _=try await Publish.upload(bytes,uid:"test",token:"dummy") { r in
                    attempts+=1
                    let response=HTTPURLResponse(url:r.url!,statusCode:attempts==stage ? 403:200,httpVersion:nil,headerFields:["X-Goog-Upload-URL":Publish.storage+"?upload_id=mock"])!
                    return (try JSONSerialization.data(withJSONObject:["error":["message":"Permission denied private-token"]]),response)
                }
                preconditionFailure()
            } catch {
                precondition(attempts==stage && error.localizedDescription.contains("403") && error.localizedDescription.contains(stage==1 ? "Khởi tạo":"Gửi ảnh") && !error.localizedDescription.contains("private-token"))
            }
        }
        let receipt=PostReceipt(owner:"test",filename:"item.webp")
        let own=RemotePhoto(["user":"test","thumbnail_url":"https://cdn.locketcamera.com/files/item.webp?token=changed"])!
        let other=RemotePhoto(["user":"other","thumbnail_url":"https://cdn.locketcamera.com/files/item.webp"])!
        precondition(!receipt.matches(other))
        precondition(PostReceipt.filename(URL(string:"https://firebasestorage.googleapis.com/o/users%2Ftest%2Fitem.webp?alt=media")!)=="item.webp")
        var reads=0
        let found=try await receipt.verify(delays:[0,0,0]) {reads+=1;return reads==3 ? [own] : [other]}
        precondition(found != nil && reads==3)
        let missing=try await receipt.verify(delays:[0]) {[]}
        precondition(missing==nil)
        print("PASS delayed history, URL normalization, author check, missing post")
        print("PASS 403 start/finalize, WebP, upload sequence, recipients, caption, confirmation, rejected redirect")
    }
}
