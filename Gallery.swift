import SwiftUI
import AVKit

// Keep the bitmap outside the native menu label, which uses the original image size.
struct AccountMenu<Content:View>:View {
    let avatar:RemotePhoto?
    @ViewBuilder var content:()->Content
    var body:some View {
        ZStack {
            Menu {content()} label:{Image(systemName:"person.crop.circle.fill").font(.system(size:36))}
                .menuStyle(.borderlessButton).menuIndicator(.hidden)
                .frame(width:42,height:42)
                .accessibilityLabel("Tài khoản")
            if let avatar {
                HistoryTile(photo:avatar).id(avatar.url)
                    .frame(width:42,height:42).background(Color(white:0.18))
                    .clipShape(Circle()).allowsHitTesting(false).accessibilityHidden(true)
            }
        }.frame(width:42,height:42).clipped()
    }
}

struct Gallery: View {
    @ObservedObject var account: Account
    @ObservedObject var db: Store
    @Binding var tab: Int
    @Binding var openLatest:Bool
    @State private var customizing=false
    @State private var showStreak=false
    @State private var showRollcall=false
    @State private var forward=true
    func beginFeed(){
        guard openLatest,let first=items.first else{return}
        openLatest=false
        selected=first
    }
    func step(_ direction:Int){
        guard !friends,details==nil,let current=selected else{return}
        let feed=items
        guard let i=feed.firstIndex(where:{$0.id==current.id}) else{return}
        let target=i+direction
        if target<0 {tab=1;return}
        guard feed.indices.contains(target) else{return}
        forward=direction>0
        picture=nil
        withAnimation(.smooth(duration:0.26)){selected=feed[target]}
    }
    @State private var newPhoto=false
    @State private var author = ""
    @State private var clips = false
    struct Playlist:Identifiable {let id=UUID();let photos:[RemotePhoto]}
    @State private var reel:Playlist?
    @State private var selected: RemotePhoto?
    @State private var details: RemotePhoto?
    @State private var limit = 120
    @State private var picture: NSImage?
    @State private var query = ""
    @State private var friends = false
    private var items: [RemotePhoto] {
        if author.isEmpty && !clips { return account.photos }
        return account.photos.filter{(author.isEmpty || $0.author==author) && (!clips || $0.video != nil)}
    }
    func choose(_ id:String){
        openLatest=false;author=id;selected=nil;limit=120;friends=false;query="";clips=false
    }
    func albumChoices()->[(String,[RemotePhoto])]{
        let calendar=Calendar.current,now=Date()
        let all=items.filter{$0.url != $0.video}
        let year=all.filter { p in
            guard let d=p.date,d<=now else{return false}
            return calendar.isDate(d,equalTo:now,toGranularity:.year)
        }
        let month=year.filter { p in
            guard let d=p.date else{return false}
            return calendar.isDate(d,equalTo:now,toGranularity:.month)
        }
        let past=all.filter { p in
            guard let d=p.date,d<now else{return false}
            return calendar.component(.year,from:d)<calendar.component(.year,from:now)
                && calendar.component(.month,from:d)==calendar.component(.month,from:now)
                && calendar.component(.day,from:d)==calendar.component(.day,from:now)
        }
        return [("Tháng này",month),("Năm nay",year),("Ngày này năm xưa",past)]
    }
    var top: some View {
        ZStack {
            HStack(spacing: 8) {
                Button {
                    if newPhoto,let first=items.first {picture=nil;forward=false;withAnimation(.smooth){selected=first};newPhoto=false}
                    else {Task{await account.pollRecent();await account.update()}}
                } label:{
                    Image(systemName:newPhoto ? "arrow.up.circle.fill":"megaphone.fill").foregroundStyle(newPhoto ? Color.yellow:Color.white).frame(width:40,height:40).background(.thinMaterial,in:Circle())
                }.help(newPhoto ? "Xem ảnh mới":"Làm mới bảng tin")
                let streak = StreakInfo.compute(from: account.photos, author: account.me)
                Button { showStreak = true } label: {
                    HStack(spacing: 3) {
                        Text("🔥").font(.subheadline)
                        Text("\(streak.current)").font(.subheadline.bold()).monospacedDigit()
                    }
                    .foregroundStyle(streak.postedToday ? Color.yellow : (streak.atRisk ? Color.orange : Color.white.opacity(0.85)))
                    .padding(.horizontal, 10).frame(height: 36)
                    .background(.thinMaterial, in: Capsule())
                    .overlay(Capsule().stroke(streak.atRisk ? Color.orange.opacity(0.7) : Color.clear, lineWidth: 1.5))
                }.help("Chuỗi Streak (\(streak.current) ngày)")
                Spacer()
                Button { showRollcall = true } label: {
                    Image(systemName: "sparkles.rectangle.stack.fill")
                        .foregroundStyle(.yellow)
                        .frame(width: 40, height: 40).background(.thinMaterial, in: Circle())
                }.help("Rollcall · Photo Dump tuần")
                AccountMenu(avatar:account.avatars[account.me]) {
                    Button("🔥 Chuỗi Streak"){showStreak=true}
                    Button("🎞 Rollcall tuần này"){showRollcall=true}
                    Menu("Kỷ niệm · Ảnh đã tải"){
                        let choices=albumChoices()
                        ForEach(choices.indices,id:\.self){ index in
                            let choice=choices[index]
                            Button(choice.0+" · "+String(choice.1.count)){
                                reel=Playlist(photos:Array(choice.1.prefix(60).reversed()))
                            }.disabled(choice.1.isEmpty)
                        }
                        Text("Phát tối đa 60 ảnh")
                    }
                    Link("Sona Studio · Tổng kết và xuất album ↗",destination:URL(string:"https://sona-moments.vercel.app/memories.html")!)
                    Button("Giao diện và biểu tượng"){customizing=true}
                    Button("Ảnh của tôi"){choose(account.me)}
                    Button("Mở thư mục ảnh"){NSWorkspace.shared.open(db.root)}
                    Link("Locket Gold · App Store",destination:URL(string:"https://apps.apple.com/vn/app/locket-widget/id1600525061")!)
                    Button("Đăng xuất"){account.logout()}
                }
            }
            Button {friends.toggle()} label:{
                HStack{
                    Text(author.isEmpty ? "Mọi người" : account.names[author] ?? "Bạn Locket").lineLimit(1)
                    Image(systemName:"chevron.down").foregroundStyle(.secondary)
                }.font(.headline).frame(maxWidth:160).pill()
            }.popover(isPresented:$friends){
                VStack {
                    TextField("Tìm bạn bè",text:$query)
                    Button("Mọi người"){choose("")}
                    Button("Giao diện và biểu tượng"){customizing=true}
                    Button("Ảnh của tôi"){choose(account.me)}
                    ScrollView {FriendRows(account:account,query:query){choose($0)}}
                }.padding().frame(width:300,height:390)
            }
        }.frame(height:46).padding(.horizontal,22).padding(.top,24).padding(.bottom,12)
    }
    var dock: some View {
        ZStack {
            HStack(spacing:0){
                Button {tab=0} label:{Image(systemName:"calendar").frame(width:64,height:50)}.help("Kỷ niệm")
                Button {tab=1} label:{Circle().fill(.white).frame(width:30,height:30).padding(5).overlay(Circle().stroke(pink,lineWidth:3)).frame(width:64,height:50)}.help("Camera")
                Button {tab=2} label:{Image(systemName:"bubble.left.fill").frame(width:64,height:50)}.help("Tin nhắn")
            }.padding(4).background(.ultraThinMaterial,in:Capsule()).overlay(Capsule().stroke(.white.opacity(0.2)))
            HStack{
                if let p=selected {
                    Button{withAnimation(.smooth(duration:0.2)){selected=nil}}label:{Image(systemName:"square.grid.2x2").frame(width:44,height:44).background(.thinMaterial,in:Circle())}.keyboardShortcut(.cancelAction)
                    Spacer()
                    if let picture,p.video==nil{
                        ShareLink(item:Image(nsImage:picture),preview:SharePreview("Sona",image:Image(nsImage:picture))){
                            Image(systemName:"square.and.arrow.up").frame(width:44,height:44).background(.thinMaterial,in:Circle())
                        }
                    } else {
                        Button{details=p}label:{Image(systemName:"ellipsis").frame(width:44,height:44).background(.thinMaterial,in:Circle())}
                    }
                } else {
                    Button{clips.toggle();limit=120}label:{
                        Image(systemName:"video.fill").foregroundStyle(clips ? pink:.white).frame(width:44,height:44).background(.thinMaterial,in:Circle())
                    }.help("Lọc video")
                    Spacer()
                    Button{
                        let reelItems=Array(items.lazy.filter{$0.url != $0.video}.prefix(60).reversed())
                        if !reelItems.isEmpty {reel=Playlist(photos:reelItems)}
                    }label:{
                        Image(systemName:"film").frame(width:44,height:44).background(.thinMaterial,in:Circle())
                    }.help("Trình chiếu ảnh gần đây").disabled(!items.contains{$0.url != $0.video})
                }
            }
        }.font(.title2).padding(.horizontal,22).padding(.bottom,16)
    }
    var grid: some View {
        let list=items
        return ScrollView {
            if list.isEmpty {Text(account.busy ? "Đang tải…" : "Chưa có khoảnh khắc").padding()}
            LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:3),count:3),spacing:3){
                ForEach(list.prefix(limit)){p in
                    Button {openLatest=false;picture=nil;forward=true;withAnimation(.smooth(duration:0.24)){selected=p}} label:{HistoryTile(photo:p)}.help(account.names[p.author] ?? "Xem ảnh")
                }
            }
            if list.count>limit {Color.clear.frame(height:1).id(limit).onAppear{limit+=120}}
            Color.clear.frame(height:88)
        }.scrollIndicators(.hidden).id(author+String(clips))
    }
    var body: some View {
        VStack(spacing:0){
            top
            if !account.historyError.isEmpty {Text(account.historyError).foregroundStyle(.orange)}
            if !account.message.isEmpty {Text(account.message).foregroundStyle(.orange)}
            ZStack(alignment:.bottom){
                grid.opacity(selected==nil ? 1:0).allowsHitTesting(selected==nil).accessibilityHidden(selected != nil)
                if let p=selected {
                    GalleryPost(account:account,advance:step,photo:p,picture:$picture,details:$details).id(p.id).padding(.bottom,88)
                        .transition(.asymmetric(insertion:.move(edge:forward ? .bottom:.top),removal:.opacity))
                }
                dock
            }
        }.frame(maxWidth:610,maxHeight:.infinity)
        .frame(maxWidth:.infinity,maxHeight:.infinity)
        .background(LinearGradient(colors:[Color(red:0.09,green:0.055,blue:0.05),Color(red:0.24,green:0.14,blue:0.07),Color(white:0.055)],startPoint:.top,endPoint:.bottom).ignoresSafeArea())
        .sheet(item:$reel){MomentReel(photos:$0.photos,account:account)}
        .sheet(isPresented:$customizing){LooksPanel(photos:account.photos)}
        .sheet(isPresented:$showStreak){StreakSheet(account:account){tab=1}}
        .sheet(isPresented:$showRollcall){RollcallSheet(account:account){tab=1}}
        .onAppear{beginFeed()}
        .onChange(of:account.photos.first?.id){
            if selected != nil && selected?.id != items.first?.id && items.first?.id == account.photos.first?.id {newPhoto=true}
            beginFeed()
        }
        .onChange(of:selected?.id){if selected==nil || selected?.id==items.first?.id {newPhoto=false}}
        .onDisappear{openLatest=false}
        .sheet(item:$details){p in MomentPanel(account:account,db:db,photo:p)}
    }
}

struct GalleryPost:View {
    @State private var emojiMenu=false
    @ObservedObject var account:Account
    let advance:(Int)->Void
    let photo:RemotePhoto
    @Binding var picture:NSImage?
    @Binding var details:RemotePhoto?
    @StateObject private var playback=Playback()
    @State private var draft=""
    @State private var info=""
    @State private var sending=false
    @State private var failed=false
    @State private var retry=0
    func submit(){
        guard !sending,!draft.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty else{return}
        sending=true;info="Đang gửi…"
        let text=draft
        Task {
            defer{sending=false}
            do{try await account.reply(to:photo,text:text);draft="";info="Đã gửi"}
            catch{info="Chưa xác nhận. Kiểm tra trên điện thoại trước khi gửi lại."}
        }
    }
    var media:some View {
        GeometryReader {geo in
            let side=min(geo.size.width,geo.size.height)
            ZStack(alignment:.bottom){
                Color.black.opacity(0.25)
                if let player=playback.player {MovieSurface(player:player)}
                else if let picture {Image(nsImage:picture).resizable().scaledToFill().frame(width:side,height:side)}
                else if !failed,let cached=TileCache.images.object(forKey:photo.url as NSURL){Image(decorative:cached,scale:1).resizable().scaledToFill().frame(width:side,height:side)}
                else if failed {Button("Thử lại"){retry+=1}.pill()}
                else if photo.video==nil {ProgressView()}
                if let url=photo.video,playback.player==nil {
                    Button{playback.play(url)}label:{Image(systemName:"play.circle.fill").font(.system(size:52)).shadow(radius:4)}.frame(width:side,height:side)
                }
                if !photo.caption.isEmpty && playback.player==nil{
                    Text(photo.caption).lineLimit(3).multilineTextAlignment(.center).padding(10).background(.thinMaterial,in:Capsule()).padding(18)
                }
            }.frame(width:side,height:side).clipShape(RoundedRectangle(cornerRadius:side*0.15))
            .frame(maxWidth:.infinity,maxHeight:.infinity)
        }
    }
    var body:some View{
        VStack(spacing:12){
            media
            Button {playback.stop();details=photo} label:{
                HStack {
                    if let a=account.avatars[photo.author]{HistoryTile(photo:a).frame(width:32,height:32).clipShape(Circle())}
                    Text(account.names[photo.author] ?? "Bạn Locket").font(.headline)
                    if let d=photo.date{Text(d,style:.relative).foregroundStyle(.secondary)}
                    Image(systemName:"ellipsis")
                }
            }.help("Chi tiết và lưu ảnh")
            if !playback.error.isEmpty{Text(playback.error).font(.caption)}
            if !info.isEmpty{Text(info).font(.caption)}
            if photo.author==account.me{
                ActivityButton(account:account,photo:photo){playback.stop()}
            }else if !photo.author.isEmpty {
                HStack{
                    TextField("Tin nhắn…",text:$draft).textFieldStyle(.plain).onSubmit{submit()}
                    ForEach(["🥹","💛","😍"],id:\.self){emoji in Button(emoji){draft+=emoji}.font(.title2)}
                    if draft.isEmpty {
                        Button{emojiMenu=true}label:{Image(systemName:"face.smiling").font(.title2)}.help("Thêm cảm xúc")
                        .popover(isPresented:$emojiMenu){
                            LazyVGrid(columns:Array(repeating:GridItem(.fixed(36)),count:4)){
                                ForEach(["😂","🥰","😭","❤️","🔥","😮","🫶","✨","😘","🤣","🤍","👍"],id:\.self){symbol in
                                    Button(symbol){draft+=symbol;emojiMenu=false}.buttonStyle(.plain).font(.title)
                                }
                            }.padding()
                        }
                    } else {
                        Button(action:submit){Image(systemName:"arrow.up.circle.fill").font(.title2)}
                    }
                }.disabled(sending).pill().padding(.horizontal,20)
            }
        }.background {
            if draft.isEmpty && !sending && !emojiMenu { FeedWheel(action:advance) }
        }.onAppear{
            if let url=photo.video {playback.play(url)}
        }.task(id:retry){
            guard photo.video != photo.url else{return}
            failed=false
            do {
                let (data,r)=try await Network.client.data(from:photo.url)
                try Task.checkCancellation()
                guard (r as? HTTPURLResponse)?.statusCode==200,data.count<20000000,let image=NSImage(data:data) else{throw Issue("Ảnh")}
                picture=image
            }catch{if !Task.isCancelled{failed=true}}
        }.onDisappear{playback.stop()}
    }
}

// Ignore trackpad inertia across a camera / photo transition.
struct FeedWheel:NSViewRepresentable {
    let action:(Int)->Void
    final class Surface:NSView {
        var action:((Int)->Void)?
        var monitor:Any?
        var total:CGFloat=0
        static var last:TimeInterval=0
        static var consumed=false
        override func hitTest(_ point:NSPoint)->NSView? { nil }
        override func viewDidMoveToWindow(){
            super.viewDidMoveToWindow()
            if let monitor {NSEvent.removeMonitor(monitor);self.monitor=nil}
            guard window != nil else{return}
            monitor=NSEvent.addLocalMonitorForEvents(matching:.scrollWheel){[weak self] event in
                guard let self,let window=self.window,event.window===window,window.isKeyWindow,
                      window.attachedSheet==nil,window.contentView?.bounds.contains(event.locationInWindow)==true,
                      event.modifierFlags.intersection([.command,.option,.control,.shift]).isEmpty,
                      abs(event.scrollingDeltaY)>abs(event.scrollingDeltaX) else{return event}
                guard event.momentumPhase.isEmpty else{return nil}
                let delta = -event.scrollingDeltaY
                if event.phase.contains(.began) || event.timestamp-Surface.last>0.22 {
                    self.total=0;Surface.consumed=false
                }
                Surface.last=event.timestamp
                guard !Surface.consumed else{return nil}
                if self.total*delta<0 {self.total=0}
                self.total+=delta
                if !event.hasPreciseScrollingDeltas || abs(self.total)>=32 {
                    Surface.consumed=true
                    self.action?(delta>0 ? 1 : -1)
                }
                return nil
            }
        }
    }
    func makeNSView(context:Context)->Surface{Surface()}
    func updateNSView(_ view:Surface,context:Context){view.action=action}
    static func dismantleNSView(_ view:Surface,coordinator:()){
        if let monitor=view.monitor {NSEvent.removeMonitor(monitor);view.monitor=nil}
        view.action=nil
    }
}

struct ActivityButton:View {
    @ObservedObject var account:Account
    let photo:RemotePhoto
    let pause:()->Void
    @State private var rows=[History.Viewer]()
    @State private var opened=false
    @State private var note=""
    @State private var refresh=0
    @State private var loading=true
    func avatar(_ uid:String,_ size:CGFloat)->some View{
        ZStack{
            Color.white.opacity(0.12)
            if let pic=account.avatars[uid]{HistoryTile(photo:pic)}
            else{Text(String((account.names[uid] ?? "?").prefix(1)))}
        }.frame(width:size,height:size).clipShape(Circle()).overlay(Circle().stroke(.black.opacity(0.5),lineWidth:2))
    }
    var body:some View{
        Button{pause();if !loading {refresh+=1};opened=true}label:{
            HStack(spacing:12){
                Label("Hoạt động",systemImage:"sparkles").font(.headline)
                HStack(spacing:-8){ForEach(rows.prefix(5)){row in avatar(row.id,32)}}
            }.padding(.horizontal,16).frame(height:52).background(.thinMaterial,in:Capsule())
        }.task(id:refresh){
            loading=true;note=""
            do{
                if refresh==0 {try await Task.sleep(for:.milliseconds(320))}
                rows=try await account.activity(photo)
            }catch{
                if Task.isCancelled{return}
                rows=History.activity([],photo.reactions)
                note="Chưa tải được danh sách người xem."
            }
            loading=false
        }.sheet(isPresented:$opened){
            VStack(spacing:12){
                Capsule().fill(.secondary).frame(width:36,height:5)
                ZStack{
                    Text(loading || !note.isEmpty ? "Hoạt động" : "\(rows.filter { $0.viewed }.count) người đã xem").font(.headline)
                    HStack{
                        Button{refresh+=1}label:{Image(systemName:"arrow.clockwise")}.disabled(loading)
                        Spacer()
                        Button{opened=false}label:{Image(systemName:"xmark.circle.fill")}.keyboardShortcut(.cancelAction)
                    }.buttonStyle(.plain)
                }
                if loading{ProgressView()}
                if !note.isEmpty{Text(note).foregroundStyle(.secondary)}
                if !loading && note.isEmpty && rows.isEmpty{Text("Chưa có hoạt động")}
                ScrollView{
                    LazyVStack(spacing:16){
                        ForEach(rows){row in
                            HStack(spacing:12){
                                avatar(row.id,46)
                                VStack(alignment:.leading,spacing:4){
                                    Text(account.names[row.id] ?? "Bạn Locket · "+String(row.id.suffix(5))).font(.headline)
                                    Text(row.viewed ? "Đã xem ✨" : "Đã thả cảm xúc").foregroundStyle(.secondary)
                                    if row.viewed {
                                        Text(row.count.map { "\($0) lượt xem" } ?? "Chưa rõ số lượt").font(.caption)
                                        if row.last == nil && row.observed == nil {Text("Chưa rõ thời gian").font(.caption).foregroundStyle(.secondary)}
                                    }
                                    if let date=row.last ?? row.observed {Text((row.last==nil ? "Ghi nhận · ":"Lần cuối · ")+date.formatted()).font(.caption).foregroundStyle(.secondary)}
                                }
                                Spacer()
                                Text(row.emoji.joined()).font(.title).frame(maxWidth:105,alignment:.trailing)
                            }
                        }
                    }
                }
            }.padding(20).frame(width:370,height:450).background(Color(white:0.12)).preferredColorScheme(.dark)
        }
    }
}

struct MomentReel:View {
    let photos:[RemotePhoto]
    @ObservedObject var account:Account
    @Environment(\.dismiss) var dismiss
    @Environment(\.accessibilityReduceMotion) var reduced
    @State private var index=0
    @State private var paused=false
    var body:some View {
        let photo=photos[index]
        VStack(spacing:16){
            HStack{
                Button("Đóng"){dismiss()}.keyboardShortcut(.cancelAction)
                Spacer()
                Text("\(index+1) / \(photos.count)").monospacedDigit()
            }.padding(.horizontal)
            Spacer()
            HistoryTile(photo:photo).frame(width:344,height:344)
                .clipShape(RoundedRectangle(cornerRadius:54))
                .overlay(alignment:.bottomLeading){
                    if let avatar=account.avatars[photo.author]{
                        HistoryTile(photo:avatar).frame(width:38,height:38).clipShape(Circle()).padding(18)
                    }
                }.id(photo.id).transition(.opacity)
                .animation(reduced ? nil:.easeOut(duration:0.18),value:index)
            if let date=photo.date {Text(date,style:.date).bold()}
            Text("♥  SONA").font(.caption.bold()).foregroundStyle(.secondary)
            Spacer()
            HStack(spacing:38){
                Button{index-=1}label:{Image(systemName:"backward.end.fill")}.disabled(index==0)
                Button{if index==photos.count-1 {index=0;paused=false}else{paused.toggle()}}label:{
                    Image(systemName:index==photos.count-1 ? "arrow.clockwise":paused ? "play.fill":"pause.fill")
                }.keyboardShortcut(.space,modifiers:[])
                Button{index+=1}label:{Image(systemName:"forward.end.fill")}.disabled(index==photos.count-1)
            }.font(.title2).padding()
        }.frame(width:344,height:560).padding(.vertical)
        .background(Color(white:0.07)).preferredColorScheme(.dark)
        .task(id:"\(index)-\(paused)"){
            guard !paused,index+1<photos.count else{return}
            do {try await Task.sleep(for:.seconds(2))}catch{return}
            if !Task.isCancelled && index+1<photos.count {index+=1}
        }
    }
}
