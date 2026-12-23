import Foundation
@main struct CloudTest {
 static func main() async throws {
 let photo:Object=["thumbnailUrl":"https://cdn.locketcamera.com/test","date":1700000000000,"id":"1"]
 let payload:Object=["result":["data":["moments":[photo,photo]]]]
 let items=try RemotePhoto.unpack(payload)
 precondition(items.count==1 && items[0].date?.timeIntervalSince1970==1700000000)
 precondition(RemotePhoto(["thumbnailUrl":"https://cdn.locketcamera.com.evil.example/a"])==nil)
 precondition(RemotePhoto(["thumbnailUrl":"http://cdn.locketcamera.com/a"])==nil)
 precondition((try? RemotePhoto.unpack(["error":"denied"]))==nil)
 let account=Account()
 account.photos=items;account.signed=true;account.contacts=["a"];account.logout()
 precondition(!account.signed && account.contacts.isEmpty && account.photos.isEmpty)
 print("PASS cloud parser, URL checks, logout")
 }
}
