import SwiftUI

// MARK: - Streak Computation (Chuỗi lửa)

struct StreakInfo {
    let current: Int
    let best: Int
    let postedToday: Bool
    let atRisk: Bool
    let weekDays: [Bool] // T2..CN (7 days of current week)
    let totalDays: Int

    static func compute(from photos: [RemotePhoto], author: String, now: Date = Date(), calendar: Calendar = .current) -> StreakInfo {
        let cal = calendar
        let today = cal.startOfDay(for: now)
        let days = Set(photos.compactMap { p -> Date? in
            guard p.author == author, let d = p.date else { return nil }
            return cal.startOfDay(for: d)
        })
        let postedToday = days.contains(today)
        let yesterday = cal.date(byAdding: .day, value: -1, to: today)!

        // Current streak: count backwards from today (if posted today) or yesterday (if at risk)
        var current = 0
        var cursor = postedToday ? today : (days.contains(yesterday) ? yesterday : nil)
        while let d = cursor, days.contains(d) {
            current += 1
            cursor = cal.date(byAdding: .day, value: -1, to: d)
        }
        let atRisk = !postedToday && current > 0

        // Longest streak across all loaded history
        let sorted = days.sorted()
        var best = 0, run = 0
        var prev: Date?
        for d in sorted {
            if let p = prev, let next = cal.date(byAdding: .day, value: 1, to: p), cal.isDate(d, inSameDayAs: next) {
                run += 1
            } else {
                run = 1
            }
            if run > best { best = run }
            prev = d
        }

        // Current week Monday..Sunday (T2..CN)
        let weekday = cal.component(.weekday, from: today) // 1=Sun, 2=Mon..7=Sat
        let mondayOffset = -((weekday + 5) % 7)
        let monday = cal.date(byAdding: .day, value: mondayOffset, to: today)!
        let weekDays = (0..<7).map { offset -> Bool in
            guard let day = cal.date(byAdding: .day, value: offset, to: monday) else { return false }
            return days.contains(day)
        }

        return StreakInfo(current: current, best: best, postedToday: postedToday, atRisk: atRisk, weekDays: weekDays, totalDays: days.count)
    }
}

// MARK: - Rollcall Models

struct RollcallPost: Identifiable {
    let id: String
    let author: String
    let date: Date?
    let caption: String
    let photos: [RemotePhoto]
    let isLiveAPI: Bool

    static func parse(_ response: Object) -> [RollcallPost] {
        let root = response["result"] as? Object ?? response
        let data = root["data"] as? Object ?? root
        let list = (data["posts"] ?? data["rollcall_posts"] ?? data["rollcalls"] ?? data["items"] ?? data["data"]) as? [Object] ?? []
        var out = [RollcallPost]()
        for obj in list {
            let id = (obj["uid"] ?? obj["id"] ?? obj["post_uid"] ?? obj["rollcall_uid"]) as? String ?? UUID().uuidString
            let userObj = obj["user"] as? Object
            let author = (obj["user_uid"] ?? obj["author_uid"] ?? obj["user"] ?? userObj?["uid"]) as? String ?? ""
            let caption = (obj["caption"] ?? obj["title"] ?? "") as? String ?? ""
            var date: Date?
            if let t = (obj["created_at"] ?? obj["date"] ?? obj["timestamp"]) as? NSNumber {
                let s = t.doubleValue
                date = Date(timeIntervalSince1970: s > 1e11 ? s / 1000 : s)
            }
            let rawItems = (obj["items"] ?? obj["photos"] ?? obj["moments"] ?? obj["assets"]) as? [Object] ?? []
            var items = rawItems.compactMap(RemotePhoto.init)
            if items.isEmpty, let single = RemotePhoto(obj) { items = [single] }
            if !items.isEmpty {
                out.append(RollcallPost(id: id, author: author, date: date ?? items.first?.date, caption: caption, photos: items, isLiveAPI: true))
            }
        }
        return out
    }

    static func weeklyDumps(from photos: [RemotePhoto], now: Date = Date()) -> [RollcallPost] {
        let cutoff = now.addingTimeInterval(-7 * 86400)
        let recent = photos.filter { ($0.date ?? .distantPast) >= cutoff }
        let grouped = Dictionary(grouping: recent) { $0.author }
        return grouped.compactMap { author, list -> RollcallPost? in
            guard !author.isEmpty, !list.isEmpty else { return nil }
            let sorted = list.sorted { ($0.date ?? .distantPast) > ($1.date ?? .distantPast) }
            return RollcallPost(id: "week-\(author)", author: author, date: sorted.first?.date, caption: "\(sorted.count) khoảnh khắc tuần này", photos: Array(sorted.prefix(12)), isLiveAPI: false)
        }.sorted { ($0.date ?? .distantPast) > ($1.date ?? .distantPast) }
    }
}

// MARK: - Streak Sheet UI

struct StreakSheet: View {
    @ObservedObject var account: Account
    let onCaptureNow: () -> Void
    @Environment(\.dismiss) var dismiss

    private let dayLabels = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]

    var body: some View {
        let mine = StreakInfo.compute(from: account.photos, author: account.me)
        let friends = account.contacts.compactMap { uid -> (String, StreakInfo)? in
            let s = StreakInfo.compute(from: account.photos, author: uid)
            return s.current > 0 ? (uid, s) : nil
        }.sorted { $0.1.current > $1.1.current }

        VStack(spacing: 16) {
            Capsule().fill(.secondary).frame(width: 36, height: 5)
            HStack {
                Text("Chuỗi Streak").font(.title3.bold())
                Spacer()
                Button { dismiss() } label: { Image(systemName: "xmark.circle.fill").font(.title2).foregroundStyle(.secondary) }
                    .buttonStyle(.plain).keyboardShortcut(.cancelAction)
            }

            ScrollView {
                VStack(spacing: 16) {
                    // Hero Flame Card
                    VStack(spacing: 10) {
                        Text(mine.current > 0 ? "🔥" : "🕯️").font(.system(size: 56))
                        Text("\(mine.current) ngày liên tiếp").font(.title.bold())
                        Text(mine.postedToday ? "Đã giữ chuỗi hôm nay ✓" : (mine.atRisk ? "Chưa đăng hôm nay — chụp ngay để giữ chuỗi!" : "Chụp ảnh hôm nay để bắt đầu chuỗi mới"))
                            .font(.subheadline)
                            .foregroundStyle(mine.atRisk ? Color.orange : Color.secondary)
                            .multilineTextAlignment(.center)

                        // 7-day calendar bar (T2..CN)
                        HStack(spacing: 8) {
                            ForEach(0..<7, id: \.self) { i in
                                VStack(spacing: 6) {
                                    Text(dayLabels[i]).font(.caption2.bold()).foregroundStyle(.secondary)
                                    ZStack {
                                        Circle().fill(mine.weekDays[i] ? Color.orange : Color.white.opacity(0.1))
                                        Text(mine.weekDays[i] ? "🔥" : "·").font(.caption)
                                    }.frame(width: 34, height: 34)
                                }
                            }
                        }.padding(.top, 6)

                        HStack(spacing: 16) {
                            Label("Kỷ lục: \(mine.best) ngày", systemImage: "trophy.fill").font(.caption.bold()).foregroundStyle(.yellow)
                            Label("Tổng: \(mine.totalDays) ngày đăng", systemImage: "calendar").font(.caption).foregroundStyle(.secondary)
                        }.padding(.top, 4)

                        if !mine.postedToday {
                            Button {
                                dismiss()
                                onCaptureNow()
                            } label: {
                                Label("Chụp giữ chuỗi ngay", systemImage: "camera.fill")
                                    .font(.headline.bold()).foregroundStyle(.black)
                                    .frame(maxWidth: .infinity).frame(height: 44)
                                    .background(LinearGradient(colors: [Color(hex: 0xFFD166), Color(hex: 0xF77F00)], startPoint: .leading, endPoint: .trailing), in: Capsule())
                            }.buttonStyle(.plain).padding(.top, 6)
                        }
                    }
                    .padding(18)
                    .background(Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 24))
                    .overlay(RoundedRectangle(cornerRadius: 24).stroke(mine.atRisk ? Color.orange.opacity(0.6) : Color.white.opacity(0.12)))

                    // Friends Streaks Leaderboard
                    VStack(alignment: .leading, spacing: 10) {
                        Text("🔥 Chuỗi của bạn bè").font(.headline)
                        if friends.isEmpty {
                            Text("Chưa có bạn bè nào giữ chuỗi trong lịch sử đã tải.").font(.caption).foregroundStyle(.secondary)
                        } else {
                            ForEach(friends.prefix(15), id: \.0) { uid, info in
                                HStack(spacing: 12) {
                                    if let av = account.avatars[uid] {
                                        HistoryTile(photo: av).frame(width: 40, height: 40).clipShape(Circle())
                                    } else {
                                        Text(String((account.names[uid] ?? "?").prefix(1))).font(.headline)
                                            .frame(width: 40, height: 40).background(pink.opacity(0.25), in: Circle())
                                    }
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(account.names[uid] ?? "Bạn Locket").font(.subheadline.bold())
                                        Text(info.postedToday ? "Đã đăng hôm nay" : "Kỷ lục \(info.best) ngày").font(.caption).foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Text("🔥 \(info.current)").font(.headline.bold()).foregroundStyle(.orange)
                                        .padding(.horizontal, 10).padding(.vertical, 5)
                                        .background(Color.orange.opacity(0.16), in: Capsule())
                                }
                                .padding(10).background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 16))
                            }
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
            }.scrollIndicators(.hidden)
        }
        .padding(18).frame(width: 400, height: 550)
        .background(Color(white: 0.10)).preferredColorScheme(.dark)
    }
}

// MARK: - Rollcall Sheet UI (Weekly Photo Dump)

struct RollcallSheet: View {
    @ObservedObject var account: Account
    let onCreateDump: () -> Void
    @Environment(\.dismiss) var dismiss
    @State private var livePosts = [RollcallPost]()
    @State private var loading = false
    @State private var note = ""
    @State private var commentText = [String: String]()
    @State private var statusMsg = ""

    private var daysUntilSunday: Int {
        let w = Calendar.current.component(.weekday, from: Date()) // 1 = Sun
        return w == 1 ? 0 : (8 - w)
    }

    private func fetchLive() async {
        loading = true
        note = ""
        defer { loading = false }
        let fetched = await account.fetchRollcallPosts()
        livePosts = fetched
        if fetched.isEmpty {
            note = "Chưa có Rollcall trực tiếp mới — hiển thị Photo Dump 7 ngày qua từ bạn bè."
        }
    }

    var body: some View {
        let dumps = RollcallPost.weeklyDumps(from: account.photos)
        VStack(spacing: 12) {
            Capsule().fill(.secondary).frame(width: 36, height: 5)
            HStack {
                Label("Rollcall", systemImage: "sparkles.rectangle.stack.fill").font(.title3.bold()).foregroundStyle(.yellow)
                Spacer()
                Button { Task { await fetchLive() } } label: { Image(systemName: "arrow.clockwise") }.disabled(loading)
                Button { dismiss() } label: { Image(systemName: "xmark.circle.fill").font(.title2).foregroundStyle(.secondary) }
                    .buttonStyle(.plain).keyboardShortcut(.cancelAction)
            }

            // Rollcall Weekly Banner
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(daysUntilSunday == 0 ? "🎉 Hôm nay là ngày Rollcall!" : "Rollcall tuần này · còn \(daysUntilSunday) ngày")
                        .font(.subheadline.bold())
                    Text("Tổng hợp Photo Dump 7 ngày qua của bạn & bạn bè.")
                        .font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                Button {
                    dismiss()
                    onCreateDump()
                } label: {
                    Text("Đăng Dump").font(.caption.bold()).foregroundStyle(.black)
                        .padding(.horizontal, 12).padding(.vertical, 8)
                        .background(Color.yellow, in: Capsule())
                }.buttonStyle(.plain)
            }
            .padding(14)
            .background(LinearGradient(colors: [Color(hex: 0x3A245B), Color(hex: 0x1E1B2E)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 20))

            if loading { ProgressView("Đang đồng bộ Rollcall…").controlSize(.small) }
            if !statusMsg.isEmpty { Text(statusMsg).font(.caption).foregroundStyle(.yellow) }
            if !note.isEmpty { Text(note).font(.caption).foregroundStyle(.secondary) }

            ScrollView {
                VStack(spacing: 16) {
                    if !livePosts.isEmpty {
                        Text("✦ Rollcall trực tiếp từ Locket").font(.subheadline.bold()).frame(maxWidth: .infinity, alignment: .leading)
                        ForEach(livePosts) { post in rollcallCard(post) }
                    }
                    Text("📸 Photo Dump 7 ngày qua (\(dumps.count) người)").font(.subheadline.bold()).frame(maxWidth: .infinity, alignment: .leading)
                    if dumps.isEmpty {
                        Text("Chưa có khoảnh khắc nào trong 7 ngày qua.").font(.caption).foregroundStyle(.secondary).padding()
                    } else {
                        ForEach(dumps) { post in rollcallCard(post) }
                    }
                }.padding(.bottom, 12)
            }.scrollIndicators(.hidden)
        }
        .padding(18).frame(width: 420, height: 580)
        .background(Color(white: 0.10)).preferredColorScheme(.dark)
        .task { await fetchLive() }
    }

    private func rollcallCard(_ post: RollcallPost) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                if let av = account.avatars[post.author] {
                    HistoryTile(photo: av).frame(width: 34, height: 34).clipShape(Circle())
                } else {
                    Text(String((account.names[post.author] ?? "?").prefix(1))).font(.subheadline.bold())
                        .frame(width: 34, height: 34).background(pink.opacity(0.25), in: Circle())
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(post.author == account.me ? "Bạn" : (account.names[post.author] ?? "Bạn Locket")).font(.subheadline.bold())
                    if let d = post.date { Text(d, style: .relative).font(.caption2).foregroundStyle(.secondary) }
                }
                Spacer()
                Text("\(post.photos.count) ảnh").font(.caption.bold()).foregroundStyle(.yellow)
                    .padding(.horizontal, 8).padding(.vertical, 4).background(Color.yellow.opacity(0.15), in: Capsule())
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(post.photos) { p in
                        HistoryTile(photo: p).frame(width: 112, height: 112).clipShape(RoundedRectangle(cornerRadius: 18))
                    }
                }
            }

            if !post.caption.isEmpty {
                Text(post.caption).font(.caption).foregroundStyle(.secondary)
            }

            if post.isLiveAPI {
                HStack(spacing: 8) {
                    ForEach(["🔥", "💛", "😍", "😂"], id: \.self) { emoji in
                        Button(emoji) {
                            Task {
                                let ok = await account.reactRollcall(postID: post.id, emoji: emoji)
                                statusMsg = ok ? "Đã thả \(emoji) vào Rollcall!" : "Chưa gửi được cảm xúc Rollcall."
                            }
                        }.font(.title3).buttonStyle(.plain)
                    }
                    TextField("Bình luận Rollcall…", text: Binding(
                        get: { commentText[post.id] ?? "" },
                        set: { commentText[post.id] = $0 }
                    )).textFieldStyle(.plain).padding(.horizontal, 10).padding(.vertical, 6).background(Color.white.opacity(0.1), in: Capsule())
                    Button("Gửi") {
                        let txt = (commentText[post.id] ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !txt.isEmpty else { return }
                        commentText[post.id] = ""
                        Task {
                            let ok = await account.commentRollcall(postID: post.id, text: txt)
                            statusMsg = ok ? "Đã gửi bình luận Rollcall!" : "Chưa gửi được bình luận."
                        }
                    }.font(.caption.bold()).foregroundStyle(.yellow).buttonStyle(.plain)
                }
            }
        }
        .padding(12)
        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 20))
    }
}

extension Account {
    func fetchRollcallPosts() async -> [RollcallPost] {
        for endpoint in ["getRollcallPosts", "getRollcallHistory"] {
            if let res = await apiCall(endpoint) {
                let parsed = RollcallPost.parse(res)
                if !parsed.isEmpty { return parsed }
            }
        }
        return []
    }
    func reactRollcall(postID: String, emoji: String) async -> Bool {
        guard !postID.isEmpty else { return false }
        return await apiCall("postRollcallReaction", body: ["post_uid": postID, "emoji": emoji]) != nil
    }
    func commentRollcall(postID: String, text: String) async -> Bool {
        guard !postID.isEmpty, !text.isEmpty else { return false }
        return await apiCall("postRollcallComment", body: ["post_uid": postID, "text": text]) != nil
    }
}
