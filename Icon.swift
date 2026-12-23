import AppKit
import ImageIO
let c = CGContext(data:nil,width:1024,height:1024,bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!
c.addPath(CGPath(roundedRect:CGRect(x:48,y:48,width:928,height:928),cornerWidth:220,cornerHeight:220,transform:nil))
c.clip()
let colors = [CGColor(red:0.70,green:0.36,blue:0.96,alpha:1),CGColor(red:0.21,green:0.055,blue:0.30,alpha:1)]
c.drawLinearGradient(CGGradient(colorsSpace:nil,colors:colors as CFArray,locations:nil)!,start:CGPoint(x:80,y:980),end:CGPoint(x:800,y:40),options:[.drawsAfterEndLocation,.drawsBeforeStartLocation])
c.setStrokeColor(CGColor(gray:1,alpha:1))
c.setLineWidth(48)
c.addPath(CGPath(roundedRect:CGRect(x:206,y:214,width:612,height:590),cornerWidth:165,cornerHeight:165,transform:nil))
c.strokePath()
c.setFillColor(CGColor(gray:1,alpha:1))
c.move(to:CGPoint(x:512,y:337))
c.addCurve(to:CGPoint(x:512,y:600),control1:CGPoint(x:148,y:596),control2:CGPoint(x:440,y:743))
c.addCurve(to:CGPoint(x:512,y:337),control1:CGPoint(x:584,y:743),control2:CGPoint(x:876,y:596))
c.fillPath()
let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath:"Icon.png") as CFURL,"public.png" as CFString,1,nil)!
CGImageDestinationAddImage(dest,c.makeImage()!,nil)
precondition(CGImageDestinationFinalize(dest))
