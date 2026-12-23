import AppKit
@main struct PublishTest {
    static func main() async throws {
        let image=CGContext(data:nil,width:1200,height:1100,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!.makeImage()!
        let bytes=try Publish.encode(image)
        let pic=NSBitmapImageRep(data:bytes)!
        precondition(pic.pixelsWide==1080 && pic.pixelsHigh==1080)
        var n=0,name=""
        let url=try await Publish.upload(bytes,uid:"test",token:"dummy") { req in
            n+=1
            if n==1 {
                name=(try JSONSerialization.jsonObject(with:req.httpBody!) as! Object)["name"] as! String
                return (Data(),HTTPURLResponse(url:req.url!,statusCode:200,httpVersion:nil,headerFields:["X-Goog-Upload-URL":Publish.storage+"?upload_id=offline"])!)
            }
            precondition(req.httpBody==bytes)
            return (try JSONSerialization.data(withJSONObject:["downloadTokens":"example","name":name]),HTTPURLResponse(url:req.url!,statusCode:200,httpVersion:nil,headerFields:nil)!)
        }
        precondition(n==2 && url.hasSuffix("token=example"))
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
        print("PASS JPEG, upload sequence, recipients, caption, confirmation, rejected redirect")
    }
}
