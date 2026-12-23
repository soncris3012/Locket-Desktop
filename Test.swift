import AppKit
@main struct Test {
 static func main() throws {
 let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
 defer {try? FileManager.default.removeItem(at:root)}
 let s = Store(root)
 let img = CGContext(data:nil,width:60,height:30,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!.makeImage()!
 try s.add(img,caption:"Kỷ niệm")
 var f = Friend(name:"A",address:"")
 try s.save(f)
 f.draft = "Xin chào"
 try s.save(f)
 let t = Store(root)
 precondition(t.records.photos.first?.caption == "Kỷ niệm" && t.records.friends == [f])
 precondition(Store.load(t.url(t.records.photos[0]),size:12)?.width == 12)
 try t.save(f,delete:true)
 precondition(Store(root).records.friends.isEmpty)
 print("PASS")
 }
}
