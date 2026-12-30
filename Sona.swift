import SwiftUI
import AVFoundation
import QuartzCore
import UniformTypeIdentifiers
@main struct SonaApp: App {
    var body: some Scene {
        Window("Sona",id:"sona") { Home().preferredColorScheme(.dark) }
            .windowStyle(.hiddenTitleBar).defaultSize(width:475,height:735)
    }
}
let pink = Color(red:0.89,green:0.52,blue:1)
let mint = Color(red:0.42,green:0.95,blue:0.78)
extension View {
    func pill(_ color: Color = .white.opacity(0.105)) -> some View {
        padding(.horizontal,17).frame(height:44).background(color,in:Capsule()).overlay(Capsule().stroke(.white.opacity(0.14)))
    }
}
struct Thumb: View {
    let url: URL
    @State var image: CGImage?
    var body: some View {
        GeometryReader { g in
            if let image { Image(decorative:image,scale:1).resizable().scaledToFill().frame(width:g.size.width,height:g.size.height).clipped() }
        }.task(id:url) { let u = url; image = await Task.detached {Store.load(u,size:180)}.value }
    }
}
struct Home: View {
    @AppStorage("cameraStyle") var style=0
    @AppStorage("appLook") var icon = -1
    @State var customizing=false
    @Environment(\.scenePhase) var phase
    @StateObject var db = Store()
    @StateObject var cam = Camera()
    @StateObject var account = Account()
    @State var localCalendar=false
    @State var chatMode=0
    @State var tab = 3
    @State private var openLatest=false
    @State var pending: CGImage?
    @State private var clip:Data?
    @State private var draftPlayer:AVPlayer?
    @State private var preparing=false
    @State private var boothIndex=0
    @State private var recording=false
    @State private var elapsed=0
    @State private var endEarly=false
    @State private var recordedURL:URL?

    @State private var boothFrames:[CGImage]=[]
    func startBooth() {
        guard pending==nil,cam.frame != nil,!recording,boothIndex==0,seconds==0 else{return}
        countdown?.cancel()
        boothFrames=[]
        boothIndex=1
    }
    func resetBooth(){
        countdown?.cancel()
        boothFrames=[]
        boothIndex=0
        seconds=0
    }
    private var boothStrip:some View {
        HStack(spacing:9) {
            ForEach(0..<4,id:\.self) { i in
                Button {boothIndex=i+1} label:{
                    ZStack {
                        Color.white.opacity(0.08)
                        if i<boothFrames.count {
                            Image(decorative:boothFrames[i],scale:1).resizable().scaledToFill()
                        } else {Text(String(i+1))}
                    }.frame(width:60,height:60).clipShape(RoundedRectangle(cornerRadius:13))
                    .overlay(RoundedRectangle(cornerRadius:13).stroke(i+1==boothIndex ? rim:Color.white.opacity(0.25),lineWidth:2))
                }.buttonStyle(.plain).disabled(seconds>0 || i>boothFrames.count)
                .accessibilityLabel(i<boothFrames.count ? "Chụp lại ảnh "+String(i+1):"Ô ảnh "+String(i+1))
            }
        }
    }
    func boothShutter(){
        if seconds>0 {countdown?.cancel();seconds=0;return}
        if boothIndex==5 {
            guard boothFrames.count==4,let sheet=CGContext(data:nil,width:1080,height:1080,bitsPerComponent:8,bytesPerRow:0,
                space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)
            else {db.error="Không tạo được ảnh ghép.";return}
            sheet.setFillColor(CGColor(gray:1,alpha:1))
            sheet.fill(CGRect(x:0,y:0,width:1080,height:1080))
            for (index,frame) in boothFrames.enumerated() {
                let x=12+(index%2)*534, y=546-(index/2)*534
                sheet.draw(frame,in:CGRect(x:CGFloat(x),y:CGFloat(y),width:522,height:522))
            }
            account.receipt=nil
            pending=sheet.makeImage()
            stop()
            return
        }
        let i=boothIndex-1
        seconds=3
        countdown=Task { @MainActor in
            for n in [3,2,1] {
                guard !Task.isCancelled else {return}
                seconds=n
                do {try await Task.sleep(for:.seconds(1))} catch {return}
            }
            guard !Task.isCancelled else {return}
            seconds=0
            guard let frame=cam.frame else {return}
            if i==boothFrames.count {boothFrames.append(frame)} else {boothFrames[i]=frame}
            boothIndex=boothFrames.count+1
        }
    }

    @State private var microphone=false
    @State private var rim=Color.yellow
    private var captureOptions:some View {
        HStack {
            Button {
                if microphone {microphone=false;return}
                Task { @MainActor in
                    microphone=await AVCaptureDevice.requestAccess(for:.audio)
                    if !microphone {db.error="Hãy cấp quyền micro trong Cài đặt hệ thống."}
                }
            } label:{Image(systemName:microphone ? "mic.fill":"mic.slash").foregroundStyle(microphone ? Color.pink:Color.white)}
            .help("Bật hoặc tắt thu âm")
            ColorPicker("Khung",selection:$rim,supportsOpacity:false).labelsHidden().help("Viền xem trước")
            Button("Photobooth 2×2",action:startBooth).pill()
            Button("Quay 30 giây",action:recordVideo).pill()
        }
    }
    private func saveMovie(_ data:Data){
        let panel=NSSavePanel()
        panel.allowedContentTypes=[.mpeg4Movie]
        panel.nameFieldStringValue="Sona.mp4"
        if panel.runModal() == .OK, let url=panel.url {
            do {try data.write(to:url,options:.atomic)} catch {db.error=error.localizedDescription}
        }
    }
    func recordVideo() {
        if recording {endEarly=true;return}
        guard pending==nil,let cover=cam.frame,boothIndex==0,seconds==0 else {return}
        countdown?.cancel()
        recording=true;elapsed=0;endEarly=false
        countdown=Task { @MainActor in
            let url=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".mp4")
            var retained=false
            defer {
                if !retained {try? FileManager.default.removeItem(at:url)}
                recording=false;endEarly=false;elapsed=0
            }
            do {
                let encoder=try SonaMovieWriter(url:url)
                let audioURL=url.deletingPathExtension().appendingPathExtension("m4a")
                var audio:AVAudioRecorder?
                defer {audio?.stop();try? FileManager.default.removeItem(at:audioURL)}
                if microphone {
                    audio=try AVAudioRecorder(url:audioURL,settings:[AVFormatIDKey:kAudioFormatMPEG4AAC,AVSampleRateKey:44100,AVNumberOfChannelsKey:1,AVEncoderBitRateKey:96000])
                    guard audio?.record(forDuration:30)==true else {throw Issue("Không thể bật micro.")}
                }
                let start=CACurrentMediaTime()
                while !Task.isCancelled {
                    let t=CACurrentMediaTime()-start
                    if t>=30 || endEarly {break}
                    guard let frame=cam.frame else{throw Issue("Mất kết nối camera.")}
                    elapsed=Int(t)
                    try encoder.append(frame,at:t)
                    try await Task.sleep(for:.milliseconds(50))
                }
                try Task.checkCancellation()
                audio?.stop()
                try await encoder.finish(at:min(30,CACurrentMediaTime()-start))
                try Task.checkCancellation()
                if audio != nil {
                    try await mixSound(url,audioURL)
                    try Task.checkCancellation()
                }
                let bytes=try Data(contentsOf:url)
                guard !bytes.isEmpty,bytes.count<=10_000_000 else {throw Issue("MP4 vượt 10 MB. Hãy quay ngắn hơn.")}
                clearClip();recordedURL=url;retained=true
                clip=bytes;pending=cover;draftPlayer=AVPlayer(url:url)
                account.receipt=nil;caption="";cam.stop()
            } catch {
                if !Task.isCancelled {db.error=error.localizedDescription}
            }
        }
    }

    func clearClip(){
        draftPlayer?.pause();draftPlayer=nil;clip=nil
        if let recordedURL {try? FileManager.default.removeItem(at:recordedURL);self.recordedURL=nil}
    }
    @State var caption = ""
    @State var reviewPost=false
    @State var sending=false
    @State var month = Date()
    @State var list = [Moment]()
    @State var pos = 0
    @State var playing = false
    @State var confirm = false
    @State var timer = false
    @State var seconds = 0
    @State var countdown: Task<Void,Never>?
    let cal = Calendar.current
    var photos: [Moment] { db.records.photos }
    var body: some View {
        ZStack {
            LinearGradient(colors:tab == 1 ? Array(palettes[style].prefix(2)) : [Color(red:0.14,green:0.085,blue:0.07),Color(red:0.22,green:0.13,blue:0.15)],startPoint:.topLeading,endPoint:.bottomTrailing).ignoresSafeArea()
            if account.signed && tab == 3 {
                Gallery(account:account,db:db,tab:$tab,openLatest:$openLatest)
            } else {
            VStack(spacing:18) {
                if tab != 3 { header }
                if account.signed && tab == 0 {
                    Picker("Nguồn",selection:$localCalendar){Text("Locket").tag(false);Text("Trên Mac").tag(true)}.pickerStyle(.segmented).labelsHidden()
                }
                if account.signed && tab == 2 {
                    Picker("Nguồn",selection:$chatMode){Text("Chat Locket").tag(0);Text("Bạn bè").tag(1)}.pickerStyle(.segmented).labelsHidden()
                }
                if tab == 1 { camera } else if tab == 0 {
                    if account.signed && !localCalendar {CloudCalendar(account:account,db:db)} else {memories}
                } else if tab == 2 {
                    if account.signed && chatMode==0 {Inbox(account:account)} else if account.signed && chatMode==1 {CloudFriends(account:account,db:db)} else {Spacer();Button("Đăng nhập Locket để xem tin nhắn"){tab=3}.pill();Spacer()}
                } else { LocketView(account:account,db:db) }
                HStack(spacing:0) {
                    ForEach(0..<4) { i in
                        Button { tab = i } label:{
                            Image(systemName:["calendar","house.fill","bubble.left.fill","heart.fill"][i]).font(.title2).frame(width:74,height:52)
                                .foregroundStyle(.white.opacity(tab == i ? 1:0.48)).background(.black.opacity(tab == i ? 0.32:0),in:Capsule())
                        }.help(["Kỷ niệm","Camera","Trò chuyện","Locket"][i])
                    }
                }.padding(5).background(.white.opacity(0.13),in:Capsule()).overlay(Capsule().stroke(.white.opacity(0.18)))
            }.padding(.horizontal,24).padding(.vertical,20).frame(maxWidth:615)
            }
        }.buttonStyle(.plain).font(.system(.body,design:.rounded,weight:.semibold)).foregroundStyle(.white)
        .frame(minWidth:390,minHeight:600)
        .background {
            if tab==1 && account.signed && pending==nil && !sending && seconds==0 && !recording && boothIndex==0 && !reviewPost {
                FeedWheel { direction in
                    if direction>0 {openLatest=true;tab=3}
                }
            }
        }
        .disabled(sending || preparing)
        .sheet(isPresented:$reviewPost) {
            if let image=pending {
                VStack(spacing:16) {
                    Text(clip==nil ? "Đăng lên Locket":"Đăng video gốc").font(.title2.bold())
                    Image(decorative:image,scale:1).resizable().scaledToFill().frame(width:270,height:270).clipped().clipShape(RoundedRectangle(cornerRadius:32))
                    if clip != nil {Text(recordedURL == nil ? "Gửi tệp gốc, gồm âm thanh và siêu dữ liệu nếu có.":(microphone ? "Video quay kèm tiếng.":"Video không thu âm.")).font(.caption).multilineTextAlignment(.center)}
                    if !caption.isEmpty {Text(caption).lineLimit(4)}
                    Label("Tất cả bạn bè trên Locket",systemImage:"person.2.fill").foregroundStyle(.yellow)
                    HStack {
                        Button("Hủy"){reviewPost=false}.keyboardShortcut(.cancelAction)
                        Button("Đăng cho tất cả bạn bè") {
                            guard !sending else{return}
                            let owner=account.me, text=caption, movie=clip
                            sending=true;reviewPost=false
                            Task { @MainActor in
                                defer {sending=false}
                                do {
                                    try await account.publish(image,caption:text,owner:owner,clip:movie)
                                    clearClip();pending=nil;caption="";tab=3
                                    db.error="Locket đã xác nhận bài đăng."
                                } catch {db.error=error.localizedDescription}
                            }
                        }.buttonStyle(.borderedProminent).disabled(sending || !account.signed)
                    }
                }.padding(24).frame(width:370)
            }
        }
        .sheet(isPresented:$customizing){LooksPanel(photos:account.photos)}
        .task {if icon>=0 {NSApp.applicationIconImage=DockArt.image(icon)};await account.restore()}
        .onChange(of:phase){if phase == .active {Task{await account.resumeSession();await account.pollRecent()}}}
        .task(id:phase) {
            while !Task.isCancelled && phase == .active {
                do {try await Task.sleep(for:.seconds(5))} catch{return}
                await account.pollRecent()
            }
        }
        .task(id:account.signed) {
            while account.signed && !Task.isCancelled {
                do {try await Task.sleep(for:.seconds(90))} catch{return}
                if phase == .active && (account.feedOK || account.historyDone) && account.historyError.isEmpty {await account.update()}
            }
        }
        .onChange(of:tab) {
            stop()
            if tab==1 && phase == .active && pending==nil && AVCaptureDevice.authorizationStatus(for:.video) == .authorized {
                cam.start()
            }
        }
        .onReceive(NotificationCenter.default.publisher(for:NSApplication.didResignActiveNotification)) { _ in stop() }
        .onReceive(NSWorkspace.shared.notificationCenter.publisher(for:NSWorkspace.willSleepNotification)) { _ in
            stop()
        }
        .onReceive(NSWorkspace.shared.notificationCenter.publisher(for:NSWorkspace.sessionDidResignActiveNotification)) { _ in
            stop()
        }
        .onChange(of:account.signed) {
            if !account.signed {clearClip();pending=nil;caption="";reviewPost=false;chatMode=0;tab=3}
        }
        .onDisappear { stop();clearClip() }
        .sheet(isPresented:Binding(get:{!list.isEmpty},set:{if !$0 {list=[];playing=false}})) { viewer }
        .alert("Sona",isPresented:Binding(get:{!db.error.isEmpty},set:{_ in db.error=""})) {Button("Đóng") {db.error=""}} message:{Text(db.error)}
    }
    var header: some View {
        ZStack {
            if tab == 1 {
                Button { chatMode=1;tab = 2 } label:{Label(account.signed ? account.friendCount+" bạn Locket" : "Bạn Locket",systemImage:"person.2.fill").pill()}
            } else { Text(tab == 0 ? "Kỷ niệm":"Trò chuyện").font(.title2.bold()) }
            HStack {
                Button { NSWorkspace.shared.open(db.root) } label:{Image(systemName:"folder.fill").pill()}.help("Mở thư mục dữ liệu trên Mac")
                Spacer()
                if tab != 2 {
                    AccountMenu(avatar:account.avatars[account.me]) {
                        Link("Sona Studio · Tổng kết và xuất album ↗",destination:URL(string:"https://sona-moments.vercel.app/memories.html")!)
                    Button("Giao diện và biểu tượng"){customizing=true}
                        Button("Nhập ảnh hoặc video…"){pick()}
                    }
                }
            }
        }.frame(height:46)
    }
    func stop() {draftPlayer?.pause();resetBooth();cam.stop()}
    func pick() {
        stop()
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.image,.mpeg4Movie]
        if panel.runModal() == .OK, let url = panel.url {
            if url.pathExtension.lowercased()=="mp4" {
                preparing=true
                Task { @MainActor in
                    defer{preparing=false}
                    do {
                        let size=try url.resourceValues(forKeys:[.fileSizeKey]).fileSize ?? 0
                        guard size>0,size<=10_000_000 else{throw Issue("Video MP4 tối đa 10 MB.")}
                        let asset=AVURLAsset(url:url)
                        let duration=try await asset.load(.duration).seconds
                        guard duration>0,duration<=30,try await asset.load(.isPlayable) else{throw Issue("Chọn video MP4 phát được, tối đa 30 giây.")}
                        let generator=AVAssetImageGenerator(asset:asset)
                        generator.appliesPreferredTrackTransform=true
                        generator.maximumSize=CGSize(width:1080,height:1080)
                        let (image,_)=try await generator.image(at:.zero)
                        let bytes=try Data(contentsOf:url)
                        guard bytes.count==size else{throw Issue("Tệp đã thay đổi.")}
                        clearClip();clip=bytes;draftPlayer=AVPlayer(playerItem:AVPlayerItem(asset:asset))
                        account.receipt=nil;pending=image;caption="";tab=1
                    }catch{db.error=error.localizedDescription}
                }
                return
            }
            guard let image = Store.load(url) else {db.error="Không đọc được ảnh.";return}
            clearClip()
            account.receipt=nil;pending=image;caption="";tab=1
        }
    }
    func shutter() {
        if recording {endEarly=true;return}
        if boothIndex>0 {boothShutter();return}
        if clip != nil {draftPlayer?.pause();if account.receipt==nil && account.signed {reviewPost=true};return}
        if let pending {
            do {try db.add(pending,caption:caption); account.receipt=nil;clearClip();self.pending=nil;caption="";month=Date();localCalendar=true;tab=0} catch {db.error=error.localizedDescription}
        } else if cam.frame == nil {cam.start()}
        else if seconds>0 {countdown?.cancel();seconds=0}
        else {
            countdown = Task { @MainActor in
                if timer {for i in [3,2,1] {seconds=i;do {try await Task.sleep(for:.seconds(1))} catch{return}}}
                guard !Task.isCancelled else {return}
                account.receipt=nil;pending=cam.frame;stop()
            }
        }
    }
    var camera: some View {
        VStack(spacing:15) {
            GeometryReader { g in
                let side = min(g.size.width,g.size.height)
                ZStack {
                    Color.black.opacity(0.28)
                    if let draftPlayer {MovieSurface(player:draftPlayer)} else if let image = pending ?? cam.frame {
                        Image(decorative:image,scale:1).resizable().scaledToFit()
                    } else {
                        VStack(spacing:17) {
                            Image(systemName:"camera.aperture").font(.system(size:82,weight:.thin)).foregroundStyle(pink)
                            Text("Khoảnh khắc của bạn").font(.title.bold())
                            if !cam.status.isEmpty {Text(cam.status).multilineTextAlignment(.center)}
                            Button("Mở camera"){cam.start()}.pill(.white).foregroundStyle(.black)
                            Button("Chọn ảnh hoặc video MP4"){pick()}.foregroundStyle(pink)
                        }.padding()
                    }
                    if seconds>0 {Text(String(seconds)).font(.system(size:80)).shadow(radius:8)}
                    if pending == nil {
                        VStack {HStack {
                            Image(systemName:"lock.fill").help("Chỉ gửi sau khi bạn xác nhận")
                            Spacer()
                            Button {timer.toggle()} label:{Label(timer ? "3s":"",systemImage:"timer").foregroundStyle(timer ? pink:.white)}.help("Hẹn giờ 3 giây")
                        }.font(.title2);Spacer()}.padding(27).shadow(radius:3)
                    }
                }.frame(width:side,height:side).clipShape(RoundedRectangle(cornerRadius:side*0.155)).overlay(RoundedRectangle(cornerRadius:side*0.155).stroke(rim,lineWidth:3)).position(x:g.size.width/2,y:g.size.height/2)
            }
            if boothIndex>0 {boothStrip}
            if pending != nil && account.receipt == nil {HStack {
                TextField("Thêm chú thích…",text:$caption).textFieldStyle(.plain).pill()
                Menu("♡"){
                    Button("Thêm giờ"){caption += " "+Date().formatted(date:.omitted,time:.shortened)}
                    Button("Thêm ngày"){caption += " "+Date().formatted(date:.numeric,time:.omitted)}
                    Button("Trái tim"){caption += " ♡"}
                }.fixedSize()
            }}
            HStack {
                Button {pick()} label:{Image(systemName:"photo.on.rectangle.angled").font(.title).frame(width:62,height:50)}.disabled(recording || boothIndex>0).help("Chọn ảnh hoặc MP4 · 30 giây, 10 MB")
                Spacer()
                Button(action:shutter) {
                    Circle().fill(.white).frame(width:67,height:67).padding(6).overlay(Circle().stroke(palettes[style][2],lineWidth:4))
                        .overlay(Image(systemName:pending == nil && boothIndex != 5 ? (recording ? "stop.fill":(seconds>0 ? "xmark":"camera.fill")):"checkmark").font(.title).foregroundStyle(.purple))
                }.help(pending == nil ? "Mở camera hoặc chụp":"Lưu ảnh")
                Spacer()
                Button {stop();account.receipt=nil;clearClip();pending=nil;caption=""} label:{Image(systemName:"xmark.circle").font(.title).frame(width:62,height:50)}.disabled(pending == nil && cam.frame == nil && cam.status.isEmpty).help("Hủy ảnh và tắt camera")
            }.padding(.horizontal,24)
            if pending != nil && account.receipt != nil {
                HStack {
                    Button(sending ? "Đang kiểm tra…" : "Kiểm tra lại") {
                        sending=true
                        Task { @MainActor in
                            defer {sending=false}
                            do {
                                try await account.checkPost()
                                clearClip();pending=nil;caption="";tab=3;db.error="Đã tìm thấy bài trong lịch sử Locket."
                            } catch {db.error=error.localizedDescription}
                        }
                    }.pill(.yellow).foregroundStyle(.black)
                    Button("Đã thấy trên iPhone"){account.receipt=nil;clearClip();pending=nil;caption="";tab=3}.pill()
                }
            } else if pending != nil {
                HStack {
                    if let clip {Button("Lưu riêng"){saveMovie(clip)}.pill()} else {Button("Lưu trên Mac",action:shutter).pill()}
                    Button {
                        if account.signed {draftPlayer?.pause();reviewPost=true} else {tab=3}
                    } label:{
                        Label(sending ? "Đang gửi…" : (account.signed ? "Đăng lên Locket":"Đăng nhập Locket"),systemImage:"paperplane.fill").pill(.yellow).foregroundStyle(.black)
                    }
                }
            }
            else if cam.frame != nil {
                HStack {
                    if recording {
                        Button("Dừng · "+String(elapsed)+"/30s"){endEarly=true}.pill(.red)
                        Text(microphone ? "Micro bật":"Không thu âm").font(.caption)
                    } else if boothIndex>0 {
                        Text(boothIndex==5 ? "Ghép 4 ảnh · Chọn ô để chụp lại":"Chụp ảnh "+String(boothIndex)+"/4 · 3s")
                        Button("Hủy"){resetBooth()}.pill()
                    } else {
                        captureOptions
                    }
                }
            }
            else {Button {if account.signed {tab=3} else {show(photos)}} label:{Label("Lịch sử  ·  \(account.signed ? account.photos.count : photos.count)",systemImage:"photo.stack.fill")}}
        }
    }
    func show(_ items:[Moment],play:Bool=false) {
        if items.isEmpty {tab=0;return}
        pos=0;playing=play;list=items
    }
    var memories: some View {
        let start = cal.dateInterval(of:.month,for:month)!.start
        let offset = (cal.component(.weekday,from:start)+5)%7
        let days = cal.range(of:.day,in:.month,for:start)!.count
        let groups = Dictionary(grouping:photos) {cal.startOfDay(for:$0.date)}
        let year = cal.component(.year,from:month)
        let reel = photos.filter{cal.component(.year,from:$0.date)==year}
        return ScrollView {
            VStack(spacing:18) {
                HStack {
                    Button {month=cal.date(byAdding:.month,value:-1,to:month)!} label:{Image(systemName:"chevron.left").padding()}
                    Spacer()
                    Button("Tháng \(cal.component(.month,from:month)) · \(String(year))"){month=Date()}.font(.title2.bold())
                    Spacer()
                    Button {month=cal.date(byAdding:.month,value:1,to:month)!} label:{Image(systemName:"chevron.right").padding()}
                }
                LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:7),count:7),spacing:8) {
                    ForEach(["T2","T3","T4","T5","T6","T7","CN"],id:\.self){Text($0).foregroundStyle(.secondary)}
                    ForEach(0..<(days+offset),id:\.self) { n in
                        let day = cal.date(byAdding:.day,value:n-offset,to:start)!
                        let items = groups[day] ?? []
                        let today = cal.isDateInToday(day)
                        Button {if items.isEmpty {tab=1} else {show(items)}} label:{
                            ZStack {
                                RoundedRectangle(cornerRadius:12).fill(.white.opacity(0.09))
                                if let m = items.first {Thumb(url:db.url(m)).clipShape(RoundedRectangle(cornerRadius:12))}
                                else {Text(today ? "+" : String(n-offset+1)).foregroundStyle(today ? pink:.white.opacity(0.6))}
                            }.aspectRatio(1,contentMode:.fit).overlay(RoundedRectangle(cornerRadius:12).stroke(today || !items.isEmpty ? pink:.clear,lineWidth:3))
                        }.disabled(!today && items.isEmpty).opacity(n<offset ? 0:1)
                    }
                }.padding(.horizontal,15).padding(.bottom,18)
            }.background(.white.opacity(0.07),in:RoundedRectangle(cornerRadius:24))
            Button {show(Array(reel.reversed()),play:true)} label:{
                HStack {
                    VStack(alignment:.leading){Text("REWIND").font(.headline);Text(String(year).replacingOccurrences(of:"0",with:"♥")).font(.largeTitle.bold())}
                    Spacer()
                    Label("Phát",systemImage:"play.fill").pill(.black.opacity(0.18))
                }.padding(23).foregroundStyle(Color(red:0.08,green:0.27,blue:0.22)).background(mint,in:RoundedRectangle(cornerRadius:28))
            }.disabled(reel.isEmpty).padding(.top,10)
            Button {if photos.isEmpty {pick()} else {show(photos)}} label:{Label(photos.isEmpty ? "Thêm ảnh đầu tiên":"Tất cả · \(photos.count) ảnh",systemImage:"heart.fill").pill()}.padding()
        }.scrollIndicators(.hidden)
    }
    @ViewBuilder var viewer: some View {
        if list.indices.contains(pos) {
            let m = list[pos]
            VStack(spacing:14) {
                HStack {
                    Button("Đóng"){playing=false;list=[]}
                    Spacer();Text("\(pos+1) / \(list.count)");Spacer()
                    Button {playing=false;confirm=true} label:{Image(systemName:"trash")}
                }
                if let image=Store.load(db.url(m),size:1300) {Image(decorative:image,scale:1).resizable().scaledToFit().frame(width:360,height:360).clipShape(RoundedRectangle(cornerRadius:28))}
                Text(m.caption).lineLimit(3)
                Text(m.date.formatted()).foregroundStyle(.secondary)
                HStack {
                    Button("Trước"){pos-=1}.disabled(pos==0)
                    Button(playing ? "Dừng":"Phát"){playing.toggle()}
                    ShareLink(item:db.url(m)){Text("Chia sẻ")}
                    Button("Sau"){pos+=1}.disabled(pos+1==list.count)
                }
            }.padding(22).task(id:"\(playing)-\(pos)") {
                guard playing else{return}
                do {try await Task.sleep(for:.seconds(2))} catch{return}
                if pos+1<list.count {pos+=1} else {playing=false}
            }.alert("Chuyển ảnh này vào Thùng rác?",isPresented:$confirm) {
                Button("Hủy",role:.cancel){}
                Button("Xóa",role:.destructive){list=[];do {try db.remove(m)} catch {db.error=error.localizedDescription}}
            }
        }
    }
}
struct CloudCard:View {
    let photo:RemotePhoto
    let by:String
    @ObservedObject var db:Store
    @State private var image:CGImage?
    @State private var problem=false
    @State private var retry=0
    @State private var saved=false
    var body:some View {
        VStack(alignment:.leading,spacing:10) {
            HStack {
                Text(by).font(.headline)
                Spacer()
                if let time=photo.date {Text(time.formatted(date:.abbreviated,time:.shortened)).foregroundStyle(.secondary)}
            }
            ZStack {
                Color.black.opacity(0.2)
                if let image {Image(decorative:image,scale:1).resizable().scaledToFit()}
                else if problem {Button("Tải lại ảnh"){retry+=1}.pill()}
                else {ProgressView()}
            }.aspectRatio(1,contentMode:.fit).clipShape(RoundedRectangle(cornerRadius:32))
            HStack {
                Text(photo.caption).lineLimit(3)
                Spacer()
                if let image {
                    Button {
                        do {try db.add(image,caption:photo.caption,date:photo.date ?? Date());saved=true}
                        catch {db.error=error.localizedDescription}
                    } label:{Label(saved ? "Đã lưu":"Lưu trên Mac",systemImage:saved ? "checkmark":"arrow.down.circle")}.disabled(saved).foregroundStyle(pink)
                }
            }
        }.padding(.bottom,16).task(id:retry) {
            guard image==nil else{return}
            problem=false
            do {
                let (data,r)=try await Network.client.data(from:photo.url)
                guard (r as? HTTPURLResponse)?.statusCode==200,data.count<20000000,
                      let src=CGImageSourceCreateWithData(data as CFData,nil),
                      let pic=CGImageSourceCreateThumbnailAtIndex(src,0,[kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceCreateThumbnailWithTransform:true,kCGImageSourceThumbnailMaxPixelSize:1600] as CFDictionary)
                else {throw Issue("Ảnh không khả dụng")}
                image=pic
            } catch {problem=true}
        }
    }
}
struct LocketView:View {
    @ObservedObject var account:Account
    @ObservedObject var db:Store
    @State var email=""
    @State var password=""
    @State var people=false
    @State var selection:RemotePhoto?
    @State var limit=120
    @State var author=""
    var visible:[RemotePhoto] {author.isEmpty ? account.photos : account.photos.filter{$0.author==author}}
    @State var work:Task<Void,Never>?
    @Environment(\.scenePhase) var phase
    func signIn(){
        guard !email.isEmpty,!password.isEmpty,!account.busy else{return}
        let secret=password
        password=""
        work=Task {await account.login(email.trimmingCharacters(in:.whitespacesAndNewlines),secret)}
    }
    var body:some View {
        VStack(spacing:14) {
            HStack {
                Label("Locket",systemImage:"heart.fill").font(.title.bold()).foregroundStyle(.yellow)
                Spacer()
                if account.busy {ProgressView().controlSize(.small)}
                if account.signed {
                    Button {work=Task{await account.update()}} label:{Image(systemName:"arrow.clockwise").pill()}.disabled(account.busy).help("Đồng bộ ngay")
                    Button("Đăng xuất"){work?.cancel();account.logout();author="";selection=nil;email="";people=false}.pill()
                } else {Text("Sona 1.17").foregroundStyle(.secondary)}
            }
            if !account.message.isEmpty {Text(account.message).foregroundStyle(.orange).textSelection(.enabled).fixedSize(horizontal:false,vertical:true)}
            if !account.signed {
                Spacer()
                Image(systemName:"heart.square.fill").font(.system(size:78)).foregroundStyle(.yellow)
                Text("Kết nối Locket").font(.largeTitle.bold())
                Link("Sona Studio · Tổng kết và xuất album ↗",destination:URL(string:"https://sona-moments.vercel.app/memories.html")!).foregroundStyle(.yellow)
                Text("Dùng email và mật khẩu của tài khoản trên iPhone.").multilineTextAlignment(.center).foregroundStyle(.secondary)
                TextField("Email Locket",text:$email).textFieldStyle(.plain).pill()
                SecureField("Mật khẩu",text:$password).textFieldStyle(.plain).pill().onSubmit{signIn()}
                Button(action:signIn){Text(account.busy ? "Đang kết nối…":"Đăng nhập và đồng bộ").frame(maxWidth:.infinity).pill(.yellow).foregroundStyle(.black)}.disabled(account.busy || password.isEmpty || email.isEmpty)
                Spacer()
            } else {
                HStack {
                    Menu {
                        Button("Mọi người"){author="";people=false}
                        Button("Ảnh của tôi"){author=account.me;people=false}
                        ForEach(account.contacts,id:\.self){id in
                            Button(account.names[id] ?? "Bạn …"+String(id.suffix(5))){author=id;people=false}
                        }
                    } label:{Text(author.isEmpty ? "Mọi người" : account.names[author] ?? "Đã lọc")}.fixedSize()
                    Button("Ảnh · "+String(visible.count)){people=false}.pill(people ? .white.opacity(0.06):.purple)
                    Button("Bạn · "+account.friendCount){people=true}.pill(people ? .purple:.white.opacity(0.06))
                }
                if !account.progress.isEmpty {Text(account.progress).font(.caption)}
                if !account.historyError.isEmpty {Text(account.historyError).font(.caption).foregroundStyle(.orange)}
                ScrollView {
                    LazyVStack(spacing:14) {
                        if people {
                            FriendRows(account:account,query:"") {id in author=id;people=false}
                        } else {
                            if account.photos.isEmpty && account.feedOK {Text("Không có ảnh mới trong phản hồi của Locket.")}
                            LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:4),count:3),spacing:4) {
                                ForEach(visible.prefix(limit)){p in
                                    Button {selection=p} label:{HistoryTile(photo:p)}.buttonStyle(.plain).help(account.names[p.author] ?? "Xem khoảnh khắc")
                                }
                            }
                            if visible.count>limit {Button("Xem thêm"){limit+=120}.pill().onAppear{limit+=120}}
                        }
                    }
                }.onChange(of:author){limit=120}
            }
            Button("Mở Phản chiếu iPhone"){NSWorkspace.shared.open(URL(fileURLWithPath:"/System/Applications/iPhone Mirroring.app"))}.foregroundStyle(pink)
        }.sheet(item:$selection){p in MomentPanel(account:account,db:db,photo:p)}
        .onDisappear {password=""}
    }
}

import AVKit
struct HistoryTile:View {
    let photo:RemotePhoto
    @State var loaded:URL?
    @State var pic:CGImage?
    @State var failed=false
    var body:some View {
        Color.white.opacity(0.07).aspectRatio(1,contentMode:.fit).overlay {
            GeometryReader { geo in
                ZStack {
                    if let pic=(loaded==photo.url ? pic : nil) ?? TileCache.images.object(forKey:photo.url as NSURL) {Image(decorative:pic,scale:1).resizable().scaledToFill()}
                    else if failed {Image(systemName:"photo.badge.exclamationmark")}
                    else if photo.video == nil {ProgressView().controlSize(.small)}
                }.frame(width:geo.size.width,height:geo.size.height).clipped()
            }
        }.overlay(alignment:.topTrailing) {
            if photo.video != nil {Image(systemName:"play.circle.fill").font(.title2).shadow(radius:4).padding(8)}
        }.clipShape(RoundedRectangle(cornerRadius:19)).task(id:photo.url) {
            let url=photo.url
            failed=false
            loaded=url
            pic=TileCache.images.object(forKey:url as NSURL)
            guard pic==nil,photo.video != url else{return}
            do {
                try await Task.sleep(nanoseconds:60_000_000)
                let (data,r)=try await Network.client.data(from:url)
                guard (r as? HTTPURLResponse)?.statusCode==200 else{throw Issue("Ảnh")}
                let im=try await TileCache.decode(data)
                try Task.checkCancellation()
                TileCache.images.setObject(im,forKey:url as NSURL,cost:im.bytesPerRow*im.height)
                pic=im
            } catch {if !Task.isCancelled {failed=true}}
        }.onDisappear{pic=nil}
    }
}
struct MomentPanel:View {
    @ObservedObject var account:Account
    @ObservedObject var db:Store
    let photo:RemotePhoto
    @Environment(\.dismiss) var dismiss
    @StateObject private var playback = Playback()
    var body:some View {
        VStack {
            HStack {
                Text(account.names[photo.author] ?? "Locket").font(.headline)
                Spacer()
                Button("Đóng"){dismiss()}.keyboardShortcut(.cancelAction)
            }
            ScrollView {
                if let player=playback.player {MovieSurface(player:player).frame(width:340,height:340)}
                else if photo.video != photo.url {CloudCard(photo:photo,by:"",db:db)}
                if let url=photo.video {
                    if !playback.error.isEmpty {Text(playback.error).foregroundStyle(.orange)}
                    Button(playback.player == nil ? (playback.error.isEmpty ? "Phát video":"Thử lại"):"Dừng video") {
                        if playback.player != nil {playback.stop()}
                        else {playback.play(url)}
                    }.padding(6)
                }
                if photo.author==account.me && !account.me.isEmpty {
                    Divider()
                    ActivityButton(account:account,photo:photo){playback.stop()}
                }
            }
        }.padding(18).frame(width:380,height:540).onDisappear{playback.stop()}.onChange(of:photo.id,initial:true){
            playback.stop()
            if let url=photo.video {playback.play(url)}
        }
    }
}

struct FriendRows:View {
    @ObservedObject var account:Account
    let query:String
    let select:(String)->Void
    var body:some View {
        if !account.friendError.isEmpty {
            Text(account.friendError).foregroundStyle(.orange)
            Button("Tải lại bạn bè"){Task{await account.readFriends()}}.pill().disabled(account.loadingFriends)
        }
        if !account.friendsReady && account.friendError.isEmpty {ProgressView("Đang tải bạn bè…")}
        if account.friendsReady && account.contacts.isEmpty {Text("Locket trả về danh sách trống.")}
        ForEach(account.contacts.filter{query.isEmpty || (account.names[$0] ?? "").localizedCaseInsensitiveContains(query)},id:\.self) {id in
            let name=account.names[id] ?? "Bạn …"+String(id.suffix(5))
            Button {select(id)} label:{
                HStack(spacing:14) {
                    if let avatar=account.avatars[id] {
                        HistoryTile(photo:avatar).frame(width:48,height:48).clipShape(Circle())
                    } else {
                        Text(String(name.prefix(1))).font(.title2).frame(width:48,height:48).background(pink.opacity(0.18),in:Circle())
                    }
                    Text(name).font(.title3.bold())
                    Spacer()
                    Image(systemName:"chevron.right").foregroundStyle(.secondary)
                }.padding(5).contentShape(Rectangle())
            }.buttonStyle(.plain)
        }
    }
}
struct CloudFriends:View {
    @State private var managing=false
    @ObservedObject var account:Account
    @ObservedObject var db:Store
    @State var search=""
    @State var person=""
    var body:some View {
        if person.isEmpty {
            Button("Kết bạn và lời mời"){managing=true}.pill()
                .sheet(isPresented:$managing){SonaFriendPanel(account:account)}
            TextField("Tìm bạn Locket",text:$search).textFieldStyle(.plain).pill()
            ScrollView {LazyVStack {FriendRows(account:account,query:search){person=$0}}}
            Button("Xem tin nhắn trên Phản chiếu iPhone"){NSWorkspace.shared.open(URL(fileURLWithPath:"/System/Applications/iPhone Mirroring.app"))}.foregroundStyle(pink)
        } else {
            Button("‹  "+(account.names[person] ?? "Bạn bè")){person=""}.pill()
            RemoteGrid(photos:account.photos.filter{$0.author==person},account:account,db:db)
        }
    }
}
struct RemoteGrid:View {
    let photos:[RemotePhoto]
    @ObservedObject var account:Account
    @ObservedObject var db:Store
    @State var selection:RemotePhoto?
    @State var count=90
    var body:some View {
        ScrollView {
            if photos.isEmpty {Text(account.historyDone ? "Không có ảnh trong lịch sử đã nhận." : "Chưa có ảnh trong phần lịch sử đã tải.")}
            LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:5),count:3),spacing:5) {
                ForEach(photos.prefix(count)){p in Button {selection=p} label:{HistoryTile(photo:p)}}
            }
            if photos.count>count {Button("Xem thêm"){count+=90}.pill()}
        }.sheet(item:$selection){p in MomentPanel(account:account,db:db,photo:p)}
    }
}
struct CloudCalendar:View {
    @ObservedObject var account:Account
    @ObservedObject var db:Store
    @State var month=Date()
    @State var selected:Date?
    let cal=Calendar.current
    var body:some View {
        if let day=selected {
            Button("‹  "+day.formatted(date:.long,time:.omitted)){selected=nil}.pill()
            RemoteGrid(photos:account.dates[day] ?? [],account:account,db:db)
        } else {
            let first=cal.dateInterval(of:.month,for:month)!.start
            let offset=(cal.component(.weekday,from:first)+5)%7
            let total=cal.range(of:.day,in:.month,for:month)!.count
            ScrollView {
                HStack {
                    Button{month=cal.date(byAdding:.month,value:-1,to:month)!} label:{Image(systemName:"chevron.left").padding()}
                    Spacer()
                    Button(month.formatted(.dateTime.month(.wide).year().locale(Locale(identifier:"vi_VN")))){month=Date()}.font(.title2.bold())
                    Spacer()
                    Button{month=cal.date(byAdding:.month,value:1,to:month)!} label:{Image(systemName:"chevron.right").padding()}
                }
                LazyVGrid(columns:Array(repeating:GridItem(.flexible(),spacing:6),count:7),spacing:7){
                    ForEach(["T2","T3","T4","T5","T6","T7","CN"],id:\.self){Text($0).foregroundStyle(.secondary)}
                    ForEach(0..<(offset+total),id:\.self){n in
                        let day=cal.date(byAdding:.day,value:n-offset,to:first)!
                        let items=account.dates[day] ?? []
                        Button {selected=day} label:{
                            ZStack {
                                if let p=items.first {HistoryTile(photo:p).id(p.id)}
                                else {RoundedRectangle(cornerRadius:12).fill(.white.opacity(0.08)).aspectRatio(1,contentMode:.fit)}
                                Text(String(n-offset+1)).shadow(color:.black,radius:3).padding(3).background(.black.opacity(items.isEmpty ? 0:0.45),in:Capsule())
                            }.overlay(RoundedRectangle(cornerRadius:12).stroke(items.isEmpty ? .clear:pink,lineWidth:2))
                        }.disabled(items.isEmpty || n<offset).opacity(n<offset ? 0:1).help(String(items.count)+" mục")
                    }
                }.padding(8)
                Text("Locket · "+String(account.photos.count)+" mục").pill()
                Text(account.progress).foregroundStyle(.secondary)
                if !account.historyError.isEmpty {Text(account.historyError).foregroundStyle(.orange)}
            }
        }
    }
}

struct Inbox:View {
    @ObservedObject var account:Account
    @State var threads=[ThreadSummary]()
    @State var lines=[ChatLine]()
    @State var selected:ThreadSummary?
    @State var cursor:String?
    @State var busy=false
    @State var error=""
    @State var reload=UUID()
    func title(_ thread:ThreadSummary)->String {
        let names=thread.members.filter{$0 != account.me}.map{account.names[$0] ?? "Bạn …"+String($0.suffix(5))}
        return names.isEmpty ? "Hội thoại Locket":names.joined(separator:", ")
    }
    func load(more:Bool) async {
        let key=reload
        busy=true;error=""
        defer {if key==reload {busy=false}}
        do {
            let (docs,next)=try await account.chatPage(selected,more ? cursor:nil)
            guard key==reload else{return}
            if selected==nil {
                let items=docs.compactMap(ThreadSummary.init)
                var seen=Set<String>()
                threads=(more ? threads+items:items+threads).filter{seen.insert($0.id).inserted}
            } else {
                let items=docs.compactMap(ChatLine.init)
                var seen=Set<String>()
                lines=(more ? lines+items:items+lines).filter{seen.insert($0.id).inserted}
            }
            if more || cursor == nil || (selected==nil ? threads.count:lines.count)<=100 {cursor=next}
        } catch {if key==reload && !Task.isCancelled {self.error=error.localizedDescription}}
    }
    @State var draft=""
    @State var sendingChat=false
    @State var delivery=""
    @ViewBuilder func avatar(_ t:ThreadSummary,_ size:CGFloat)->some View {
        Group {
            if let uid=t.recipient(account.me),let photo=account.avatars[uid] {
                HistoryTile(photo:photo)
            } else {
                Text(String(title(t).prefix(1))).frame(width:size,height:size).background(pink.opacity(0.25))
            }
        }.frame(width:size,height:size).clipShape(Circle())
    }
    func submit(_ t:ThreadSummary){
        guard !sendingChat,!draft.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty else{return}
        let message=draft
        sendingChat=true;delivery="Đang gửi…"
        Task {
            defer {sendingChat=false}
            do {
                try await account.sendChat(t,text:message)
                guard selected?.id==t.id else{return}
                draft="";delivery="Locket đã nhận tin."
            } catch {
                delivery="Chưa xác nhận. Kiểm tra trên điện thoại trước khi gửi lại."
            }
            reload=UUID()
        }
    }
    var body:some View {
        VStack {
            HStack {
                if let selected {
                    Button {self.selected=nil;lines=[];draft="";delivery="";cursor=nil;reload=UUID()} label:{Image(systemName:"chevron.left").pill()}.disabled(sendingChat)
                    Spacer()
                    VStack(spacing:2){
                        avatar(selected,56)
                        Text(title(selected)).lineLimit(1).padding(.horizontal,12).padding(.vertical,4).background(.white.opacity(0.1),in:Capsule())
                    }
                }
                else {Text("Hội thoại · "+String(threads.count))}
                Spacer()
                if busy {ProgressView().controlSize(.small)}
                Button {reload=UUID()} label:{Image(systemName:"arrow.clockwise")}.disabled(busy)
            }.padding(8)
            if !error.isEmpty {Text(error).foregroundStyle(.orange)}
            ScrollView {
                LazyVStack(spacing:14) {
                    if selected != nil && cursor != nil {Button("Tin cũ hơn"){Task{await load(more:true)}}.disabled(busy)}
                    if selected==nil {
                        ForEach(threads){t in
                            Button {selected=t;cursor=nil;lines=[];reload=UUID()} label:{
                                HStack {
                                    avatar(t,46)
                                    VStack(alignment:.leading,spacing:5) {
                                        Text(title(t)).font(.headline).lineLimit(1)
                                        Text(t.preview.isEmpty ? "Mở hội thoại":t.preview).foregroundStyle(.secondary).lineLimit(1)
                                    }
                                    Spacer()
                                    if let time=t.time {Text(time,style:.relative).font(.caption)}
                                }.padding(6).contentShape(Rectangle())
                            }
                        }
                    } else {
                        ForEach(lines.reversed()){line in
                            let mine=line.sender==account.me
                            VStack(alignment:mine ? .trailing:.leading,spacing:4){
                                if let photo=line.photo {HistoryTile(photo:photo).frame(maxWidth:280).clipShape(RoundedRectangle(cornerRadius:35))}
                                if !line.text.isEmpty {
                                    Text(line.text).foregroundStyle(mine ? Color.black:Color.white).padding(.horizontal,15).padding(.vertical,10).background(mine ? Color.white.opacity(0.93):Color.white.opacity(0.12),in:RoundedRectangle(cornerRadius:21)).textSelection(.enabled)
                                }
                                if let time=line.time {Text(time.formatted()).font(.caption).foregroundStyle(.secondary)}
                            }.frame(maxWidth:.infinity,alignment:mine ? .trailing:.leading)
                        }
                    }
                    if !busy && error.isEmpty && (selected==nil ? threads.isEmpty:lines.isEmpty){Text("Locket chưa trả về tin nhắn.")}
                    if selected==nil && cursor != nil {Button("Tải thêm"){Task{await load(more:true)}}.disabled(busy).pill()}
                }
            }.defaultScrollAnchor(selected==nil ? .top:.bottom).id(selected?.id)
            if let t=selected,t.recipient(account.me) != nil {
                if !delivery.isEmpty {Text(delivery).font(.caption).foregroundStyle(.secondary)}
                HStack(spacing:8){
                    TextField("Tin nhắn…",text:$draft).textFieldStyle(.plain).onSubmit{submit(t)}
                    ForEach(["🔥","💛","😍"],id:\.self){icon in Button(icon){draft+=icon}.font(.title2)}
                    Button {submit(t)} label:{Image(systemName:"arrow.up.circle.fill").font(.title).foregroundStyle(pink)}.help("Gửi tin nhắn").disabled(draft.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
                }.padding(12).background(.white.opacity(0.09),in:Capsule()).overlay(Capsule().stroke(.white.opacity(0.22))).disabled(sendingChat)
            }
        }.task(id:reload){
            await load(more:false)
            while !Task.isCancelled && error.isEmpty {
                do {try await Task.sleep(for:.seconds(12))} catch{return}
                if !busy && NSApp.isActive {await load(more:false)}
            }
        }
    }
}

let palettes:[[Color]] = [
    [Color(red:0.38,green:0.23,blue:0.55),Color(red:0.23,green:0.09,blue:0.36),pink],
    [Color(red:0.18,green:0.41,blue:0.45),Color(red:0.47,green:0.22,blue:0.36),Color(red:0.94,green:0.68,blue:1)],
    [Color(red:0.58,green:0.28,blue:0.44),Color(red:0.38,green:0.15,blue:0.29),Color(red:1,green:0.52,blue:0.81)],
    [Color(red:0.42,green:0.45,blue:0.47),Color(red:0.21,green:0.33,blue:0.39),Color(red:0.55,green:0.85,blue:1)],
    [Color(red:0.1412,green:0.1412,blue:0.1412),Color(red:0.0902,green:0.0902,blue:0.0902),Color(red:1.0000,green:1.0000,blue:1.0000)],
    [Color(red:0.0980,green:0.4275,blue:0.4392),Color(red:0.1137,green:0.2627,blue:0.4588),Color(red:0.0000,green:0.6039,blue:1.0000)],
    [Color(red:0.2000,green:0.5490,blue:0.6510),Color(red:0.2510,green:0.5804,blue:0.4588),Color(red:0.5294,green:1.0000,blue:0.4000)],
    [Color(red:0.4392,green:0.4157,blue:0.3725),Color(red:0.4510,green:0.3451,blue:0.1255),Color(red:1.0000,green:0.8078,blue:0.2941)],
    [Color(red:0.4549,green:0.2627,blue:0.1843),Color(red:0.4588,green:0.2235,blue:0.2627),Color(red:1.0000,green:0.3216,blue:0.4118)],
    [Color(red:0.4745,green:0.1412,blue:0.2549),Color(red:0.4549,green:0.1922,blue:0.1725),Color(red:1.0000,green:0.1686,blue:0.3765)],
    [Color(red:0.1451,green:0.1412,blue:0.1451),Color(red:0.2627,green:0.2157,blue:0.0902),Color(red:1.0000,green:0.8549,blue:0.4588)]
]
struct LooksPanel:View {
    let photos:[RemotePhoto]
    let titles=["Tím","Cực quang","Hồng","Băng","Than chì","Đại dương","Bạc hà","Sâm panh","San hô","Mâm xôi","Đen vàng"]
    @State private var icons=false
    @State private var center:Int?
    private func card(_ i:Int)->some View {
        VStack(spacing:20){
            Text("●     ▬▬▬     ●").opacity(0.35)
            Group {
                if !photos.isEmpty { HistoryTile(photo:photos[i % photos.count]) }
                else {Image(systemName:"camera.fill").font(.system(size:42))}
            }.frame(width:172,height:172).background(.black.opacity(0.18)).clipShape(RoundedRectangle(cornerRadius:32))
            HStack(spacing:22){
                Circle().fill(.white.opacity(0.15)).frame(width:22)
                Circle().fill(.white).frame(width:36,height:36).padding(4).overlay(Circle().stroke(palettes[i][2],lineWidth:3))
                Circle().fill(.white.opacity(0.15)).frame(width:22)
            }.frame(height:46)
            Text(titles[i]).bold()
        }.frame(width:172,height:360)
        .background(LinearGradient(colors:Array(palettes[i].prefix(2)),startPoint:.top,endPoint:.bottom),in:RoundedRectangle(cornerRadius:34))
        .scaleEffect(draft==i ? 1:0.86).animation(.smooth(duration:0.22),value:draft)
    }
    @Environment(\.dismiss) var dismiss
    @AppStorage("cameraStyle") var style=0
    @AppStorage("appLook") var icon = -1
    @State var draft=0
    @State var choice = -1
    var body:some View {
        VStack(spacing:16) {
            Picker("",selection:$icons){
                Text("Giao diện camera").tag(false)
                Text("Biểu tượng Dock").tag(true)
            }.labelsHidden().pickerStyle(.segmented)
            if !icons {
                Text("Vuốt ngang để chọn giao diện").foregroundStyle(.secondary)
                ScrollView(.horizontal){
                    HStack(spacing:24){
                        ForEach(palettes.indices,id:\.self){ i in
                            Button {withAnimation(.snappy){center=i}} label:{card(i)}.buttonStyle(.plain)
                        }
                    }.scrollTargetLayout()
                }.contentMargins(.horizontal,104,for:.scrollContent)
                .scrollIndicators(.hidden).scrollTargetBehavior(.viewAligned)
                .scrollPosition(id:$center,anchor:.center)
                .onChange(of:center){_,i in if let i {draft=i}}
                .frame(width:380,height:370)
                .onAppear{center=draft}
                Spacer(minLength:0)
            } else {
            ScrollView {
                LazyVGrid(columns:Array(repeating:GridItem(.flexible()),count:4),spacing:14){
                    ForEach(-1..<35,id:\.self){ i in
                        Button {choice=i} label:{
                            VStack {
                                if let art=DockArt.image(i) {
                                    Image(nsImage:art).resizable().scaledToFit().frame(width:70,height:70)
                                } else {
                                    Image(systemName:"heart.fill").font(.largeTitle).foregroundStyle(.yellow).frame(width:70,height:70)
                                }
                                Image(systemName:choice==i ? "checkmark.circle.fill":"circle").foregroundStyle(choice==i ? Color.yellow:Color.gray)
                            }
                        }.buttonStyle(.plain).accessibilityLabel(i<0 ? "Mặc định":"Biểu tượng \(i+1)")
                    }
                }
            }
            }
            HStack {
                Button("Hủy"){dismiss()}.keyboardShortcut(.cancelAction)
                Button {style=draft;icon=choice;NSApp.applicationIconImage=choice<0 ? nil:DockArt.image(choice);dismiss()} label:{Text("Lưu").bold().foregroundStyle(.black).frame(maxWidth:.infinity,minHeight:46).background(palettes[draft][2],in:Capsule())}.buttonStyle(.plain).keyboardShortcut(.defaultAction)
            }
        }.padding(20).frame(width:420,height:575)
        .background(LinearGradient(colors:Array(palettes[draft].prefix(2)),startPoint:.topLeading,endPoint:.bottomTrailing))
        .preferredColorScheme(.dark).onAppear{draft=style;center=style;choice=icon}
    }
}

@MainActor enum DockArt {
    private static let images: [NSImage?] = (-1..<35).map { index in
        let name = index < 0 ? "Icon" : "look\(index)"
        guard let path = Bundle.main.url(forResource:name,withExtension:index < 0 ? "icns" : "png"),
              let image = NSImage(contentsOf:path), image.isValid else {return nil}
        image.isTemplate = false
        return image
    }
    static func image(_ index:Int) -> NSImage? {
        guard (-1..<35).contains(index) else {return nil}
        return images[index+1]
    }
}

// Encode the existing mirrored camera preview. No second camera or microphone session.
private final class SonaMovieWriter {
    let writer:AVAssetWriter
    let input:AVAssetWriterInput
    let adapter:AVAssetWriterInputPixelBufferAdaptor
    private var wrote=false
    init(url:URL) throws {
        writer=try AVAssetWriter(outputURL:url,fileType:.mp4)
        let settings:[String:Any]=[
            AVVideoCodecKey:AVVideoCodecType.h264,AVVideoWidthKey:720,AVVideoHeightKey:720,
            AVVideoCompressionPropertiesKey:[AVVideoAverageBitRateKey:1_800_000, AVVideoMaxKeyFrameIntervalKey:40]
        ]
        input=AVAssetWriterInput(mediaType:.video,outputSettings:settings)
        input.expectsMediaDataInRealTime=true
        adapter=AVAssetWriterInputPixelBufferAdaptor(assetWriterInput:input,sourcePixelBufferAttributes:[
            kCVPixelBufferPixelFormatTypeKey as String:kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String:720,kCVPixelBufferHeightKey as String:720,
            kCVPixelBufferCGBitmapContextCompatibilityKey as String:true
        ])
        guard writer.canAdd(input) else {throw Issue("Không hỗ trợ ghi MP4.")}
        writer.add(input)
        guard writer.startWriting() else {throw Issue("Không thể bắt đầu quay.")}
        writer.startSession(atSourceTime:.zero)
    }
    deinit {if writer.status == .writing {writer.cancelWriting()}}
    func append(_ frame:CGImage,at time:Double) throws {
        guard input.isReadyForMoreMediaData else {return}
        var output:CVPixelBuffer?
        guard let pool=adapter.pixelBufferPool,
              CVPixelBufferPoolCreatePixelBuffer(nil,pool,&output)==kCVReturnSuccess,
              let buffer=output else {throw Issue("Không cấp phát được khung hình.")}
        guard CVPixelBufferLockBaseAddress(buffer,[])==kCVReturnSuccess else {throw Issue("Không đọc được khung hình.")}
        do {
            defer {CVPixelBufferUnlockBaseAddress(buffer,[])}
            guard let ctx=CGContext(data:CVPixelBufferGetBaseAddress(buffer),width:720,height:720,bitsPerComponent:8,
                bytesPerRow:CVPixelBufferGetBytesPerRow(buffer),space:CGColorSpaceCreateDeviceRGB(),
                bitmapInfo:CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue)
            else {throw Issue("Không tạo được khung hình.")}
            ctx.draw(frame,in:CGRect(x:0,y:0,width:720,height:720))
        }
        let pts=CMTime(seconds:wrote ? time:0,preferredTimescale:600)
        guard adapter.append(buffer,withPresentationTime:pts) else {throw Issue("Lỗi ghi video.")}
        wrote=true
    }
    func finish(at seconds:Double) async throws {
        guard wrote else {throw Issue("Video quá ngắn.")}
        writer.endSession(atSourceTime:CMTime(seconds:seconds,preferredTimescale:600))
        input.markAsFinished()
        await writer.finishWriting()
        guard writer.status == .completed else {throw Issue("Không tạo được MP4.")}
    }
}

@MainActor private func mixSound(_ url:URL,_ sound:URL) async throws {
    let movie=AVURLAsset(url:url), audio=AVURLAsset(url:sound)
    let mix=AVMutableComposition()
    let duration=try await movie.load(.duration)
    let soundLength=try await audio.load(.duration)
    guard let frames=try await movie.loadTracks(withMediaType:.video).first,
          let voice=try await audio.loadTracks(withMediaType:.audio).first,
          let videoTrack=mix.addMutableTrack(withMediaType:.video,preferredTrackID:kCMPersistentTrackID_Invalid),
          let audioTrack=mix.addMutableTrack(withMediaType:.audio,preferredTrackID:kCMPersistentTrackID_Invalid)
    else {throw Issue("Thiếu hình hoặc tiếng.")}
    try videoTrack.insertTimeRange(CMTimeRange(start:.zero,duration:duration),of:frames,at:.zero)
    try audioTrack.insertTimeRange(CMTimeRange(start:.zero,duration:CMTimeMinimum(duration,soundLength)),of:voice,at:.zero)
    guard let export=AVAssetExportSession(asset:mix,presetName:AVAssetExportPresetPassthrough) else {throw Issue("Không thể ghép tiếng.")}
    let output=url.deletingLastPathComponent().appendingPathComponent(UUID().uuidString+".mp4")
    defer {try? FileManager.default.removeItem(at:output)}
    try await export.export(to:output,as:.mp4)
    _=try FileManager.default.replaceItemAt(url,withItemAt:output)
}

struct SonaFriendPanel:View {
    @ObservedObject var account:Account
    @Environment(\.dismiss) private var dismiss
    @State private var group=FriendGroup.incoming
    @State private var ids=[String]()
    @State private var input="",mine="",note=""
    @State private var loading=true,writing=false
    @State private var refresh=0
    @State private var confirm=false,target="",accept=false
    private func address(_ raw:String)->URL?{
        let name=raw.trimmingCharacters(in:.whitespacesAndNewlines)
            .replacingOccurrences(of:"(?i)^(?:(?:https://)?locket[.]cam/|@)",with:"",options:.regularExpression)
            .replacingOccurrences(of:"/$",with:"",options:.regularExpression)
        guard name.range(of:"^[A-Za-z0-9_][A-Za-z0-9_.-]{0,62}$",options:.regularExpression) != nil else{return nil}
        return URL(string:"https://locket.cam/"+name)
    }
    var action:String{accept ? "Chấp nhận" : (group == .friends ? "Hủy kết bạn" : (group == .incoming ? "Từ chối":"Thu hồi"))}
    func perform(){
        guard !writing else{return}
        writing=true;note="Đang kiểm tra với Locket…"
        Task{
            defer{writing=false}
            do{
                ids=try await account.updateFriend(target,group:group,accept:accept)
                note="Đã cập nhật."
            }catch{ids=[];note="Chưa xác nhận thay đổi. Hãy tải lại để kiểm tra."}
        }
    }
    var body:some View{
        VStack(spacing:14){
            HStack{
                Text("Kết bạn Locket").font(.title.bold())
                Spacer()
                Button("Đóng"){dismiss()}.disabled(writing)
            }
            if let url=address(mine){
                HStack{
                    Text(url.absoluteString).lineLimit(1)
                    ShareLink(item:url){Text("Chia sẻ")}
                    Button("Sao chép"){NSPasteboard.general.clearContents();NSPasteboard.general.setString(url.absoluteString,forType:.string)}
                }
            }else{Text("Chưa có liên kết cá nhân. Bạn có thể chia sẻ từ Locket.").font(.caption)}
            HStack{
                TextField("locket.cam/tenban hoặc @tenban",text:$input)
                if let url=address(input),url != address(mine){Link("Mở trên Locket ↗",destination:url)}
            }
            HStack{
                Picker("Danh sách",selection:$group){
                    ForEach(FriendGroup.allCases,id:\.self){g in Text(g.rawValue).tag(g)}
                }.labelsHidden().pickerStyle(.segmented)
                Button("Tải lại"){refresh+=1}
            }.disabled(writing)
            if loading{ProgressView()}
            if !note.isEmpty{Text(note).font(.callout)}
            ScrollView{
                LazyVStack(spacing:10){
                    ForEach(ids,id:\.self){id in
                        HStack{
                            Text(account.names[id] ?? ("Bạn · "+String(id.suffix(5)))).lineLimit(1)
                            Spacer()
                            if group == .incoming{Button("Chấp nhận"){target=id;accept=true;confirm=true}}
                            Button(group == .friends ? "Hủy kết bạn" : (group == .incoming ? "Từ chối":"Thu hồi")){
                                target=id;accept=false;confirm=true
                            }
                        }.disabled(writing || loading)
                    }
                }
            }
        }.padding(22).frame(width:440,height:520)
        .interactiveDismissDisabled(writing)
        .task{mine=(try? await account.friendProfile(account.me)) ?? ""}
        .task(id:group.rawValue+String(refresh)){
            loading=true;ids=[];note=""
            do{
                let rows=try await account.friendIDs(group)
                try Task.checkCancellation()
                ids=rows;loading=false;note=rows.isEmpty ? "Danh sách trống.":""
                for id in rows where account.names[id]==nil{
                    if Task.isCancelled{return}
                    _=try? await account.friendProfile(id)
                }
            }catch{if !Task.isCancelled{loading=false;note="Chưa tải được danh sách từ Locket."}}
        }
        .alert(action+" · "+(account.names[target] ?? String(target.suffix(5)))+"?",isPresented:$confirm){
            Button("Quay lại",role:.cancel){}
            Button(action){perform()}
        }message:{if group == .friends{Text("Hai bạn sẽ không còn xem ảnh và nhắn tin với nhau.")}}
    }
}
