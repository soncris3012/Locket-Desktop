import Foundation
import CoreGraphics
@main struct CloudTest {
 static func main() async throws {
 let photo:Object=["thumbnailUrl":"https://cdn.locketcamera.com/test","date":1700000000000,"id":"1"]
 let payload:Object=["result":["data":["moments":[photo,photo]]]]
 let items=try RemotePhoto.unpack(payload)
 precondition(items.count==1 && items[0].date?.timeIntervalSince1970==1700000000)
 precondition(RemotePhoto(["thumbnailUrl":"https://cdn.locketcamera.com.evil.example/a"])==nil)
 precondition(RemotePhoto(["thumbnailUrl":"http://cdn.locketcamera.com/a"])==nil)
 precondition((try? RemotePhoto.unpack(["error":"denied"]))==nil)
 let doc:Object=["name":"entries/2","fields":["thumbnail_url":["stringValue":"https://cdn.locketcamera.com/2"],"user":["stringValue":"user"],"date":["timestampValue":"2026-12-22T05:11:33.100Z"]]]
 let older=History.entry(doc)!
 precondition(older.id=="2" && older.author=="user" && older.date != nil)
 precondition(History.merge(items,[older,older]).count==2)
 precondition(History.page("url","a+/=").hasSuffix("a%2B%2F%3D"))
 let users=try History.viewers(["result":["data":["moment_views":[["uid":"a"],["viewer_uid":"a"],["user":"b"]]]]])
 precondition(users.map{$0.id}==["a","b"] && users[0].count==nil)
 let testViews=try History.viewers(["views_count":99,"views":[["uid":"x","view_count":4,"last_viewed_at":"2026-12-23T09:00:00Z"],["uid":"x","view_count":4,"last_viewed_at":["seconds":100]]]])
 precondition(testViews.count==1 && testViews[0].count==4 && testViews[0].last==ISO8601DateFormatter().date(from:"2026-12-23T09:00:00Z"))
 let reactions=History.reactions(["reactions":[["user":"b","emoji":"😍"],["user":"b","emoji":"😍"],["user":"a","emoji":"💛","moment_uid":"another"],["sender_uid":"c","emoji":"🔥"]]],moment:"this")
 let acts=History.activity(users,reactions)
 precondition(acts.count==3 && acts.first?.id=="b" && acts.first?.emoji==["😍"] && acts[1].viewed==false && acts.last?.emoji==[])
 print("PASS activity by uid and moment")
 print("PASS viewer counts and latest explicit view")
 precondition((try? History.viewers(["error":"denied"]))==nil)
 precondition(RemotePhoto(["videoUrl":"https://cdn.locketcamera.com/video"])?.video != nil)
 let thread:Object=["name":"users/me/conversations/abc","fields":["members":["arrayValue":["values":[["stringValue":"me"],["stringValue":"you"]]]],"latest_message":["mapValue":["fields":["body":["stringValue":"hello"]]]]]]
 let t=ThreadSummary(thread)!
 precondition(t.members==["me","you"] && t.preview=="hello")
 let line:Object=["name":"messages/a","fields":["sender":["stringValue":"me"],"body":["stringValue":"Xin chào"]]]
 precondition(ChatLine(line)?.text=="Xin chào")
 print("PASS conversation parsing")
 let account=Account()
 account.signed=true
 account.names["test"]="Test"
 precondition(account.friendCount=="…")
 await account.readFriends(loadProfile:{_,_ in ["result":["data":["user":["profile_pic_url":"https://cdn.locketcamera.com/avatar"]]]]},fetch:{_,_ in ["documents":[["name":"friends/test"],["name":"friends/test"]]]})
 precondition(account.avatars["test"]?.url.lastPathComponent=="avatar")
 precondition(account.contacts==["test"] && account.friendCount=="1" && !account.historyDone)
 await account.readFriends(loadProfile:{id,_ in
    if id=="bad" {throw Issue("failed")}
    return ["profile":["profilePictureUrl":"https://cdn.locketcamera.com/good"]]
 },fetch:{_,_ in ["documents":[["name":"friends/bad"],["name":"friends/test"]]]})
 precondition(account.avatars["test"]?.url.lastPathComponent=="good")
 precondition(account.contacts==["bad","test"] && !account.friendError.isEmpty)
 print("PASS friends before history")
 var calls=0
 do {
     try await account.readHistory { _,_ in
        calls+=1
        if calls==2 {throw Issue("offline")}
        return ["documents":[doc],"nextPageToken":"a+/="]
     }
     preconditionFailure()
 } catch {}
 precondition(!account.historyDone && account.photos.count==1)
 try await account.readHistory {url,_ in
     precondition(url.hasSuffix("a%2B%2F%3D"))
     var d=doc;d["name"]="entries/3"
     return ["documents":[doc,d]]
 }
 precondition(account.historyDone && account.photos.count==2)
 try await account.readHistory {_,_ in ["documents":[doc]]}
 precondition(account.photos.count==2)
 precondition(account.dates.values.flatMap{$0}.count==2)
 print("PASS interruption, resume, duplicate pages, refresh")
 account.photos=items;account.signed=true;account.contacts=["a"];let sample=CGContext(data:nil,width:2,height:2,bitsPerComponent:8,bytesPerRow:8,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue)!.makeImage()!
 TileCache.images.setObject(sample,forKey:items[0].url as NSURL)
 precondition(TileCache.images.object(forKey:items[0].url as NSURL) != nil)
 account.logout()
 precondition(TileCache.images.object(forKey:items[0].url as NSURL)==nil && account.avatars.isEmpty)
 precondition(account.dates.isEmpty && !account.friendsReady)
 precondition(!account.signed && account.contacts.isEmpty && account.photos.isEmpty)
 print("PASS cloud parser, URL checks, logout")
 }
}
