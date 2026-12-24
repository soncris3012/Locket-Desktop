#!/bin/bash
set -eu
cd "$(dirname "$0")"
source flags.sh
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
sed 's/@main struct SonaApp/struct SonaApp/' Sona.swift > "$tmp/App.swift"
cat >"$tmp/Test.swift" <<'SWIFT'
import SwiftUI
@main struct HeaderTest {
 @MainActor static func main(){
  _ = NSApplication.shared
  setbuf(stdout,nil)
  let photo=RemotePhoto(["thumbnail_url":"https://cdn.locketcamera.com/test"])!
  let ctx=CGContext(data:nil,width:320,height:320,bitsPerComponent:8,bytesPerRow:1280,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.setFillColor(CGColor(red:1,green:0,blue:0,alpha:1))
  ctx.fill(CGRect(x:0,y:0,width:320,height:320))
  TileCache.images.setObject(ctx.makeImage()!,forKey:photo.url as NSURL)
  let a=Account()
  let db=Store(URL(fileURLWithPath:CommandLine.arguments[1]))
  for width:CGFloat in [390,475,610] {
   for avatar in [nil,photo] {
    a.avatars[a.me]=avatar
    let g=Gallery(account:a,db:db,tab:.constant(3),openLatest:.constant(false))
    let view=NSHostingView(rootView:g.top.frame(width:width))
    let size=view.fittingSize
    print(width,size)
    precondition(size.width==width && size.height==82)
    view.frame.size=size
    let window=NSWindow(contentRect:NSRect(origin:.zero,size:size),styleMask:.borderless,backing:.buffered,defer:false)
    window.contentView=view
    window.display()
    RunLoop.current.run(until:Date().addingTimeInterval(0.12))
    defer {window.contentView=nil}
    view.layoutSubtreeIfNeeded()
    if avatar != nil {
     let renderer=ImageRenderer(content:view.rootView)
     let bitmap=NSBitmapImageRep(cgImage:renderer.cgImage!)
     let scale=CGFloat(bitmap.pixelsWide)/width
     var count=0
     for y in 0..<bitmap.pixelsHigh {for x in 0..<bitmap.pixelsWide {
      guard let c=bitmap.colorAt(x:x,y:y)?.usingColorSpace(.deviceRGB),c.redComponent>0.95,c.greenComponent<0.25 else{continue}
      precondition(abs(CGFloat(x)/scale-(width-43))<=22)
      count+=1
     }}
     print("avatar",count)
     precondition(CGFloat(count)>900*scale*scale)
    }
   }
  }
 }
}
SWIFT
swiftc "${flags[@]}" -module-cache-path /tmp/sona-cache Store.swift History.swift Publish.swift Locket.swift Playback.swift Gallery.swift "$tmp/App.swift" "$tmp/Test.swift" -o "$tmp/test"
"$tmp/test" "$tmp"
