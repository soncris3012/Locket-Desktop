import SwiftUI
import AVKit

@main struct PlaybackTest {
    @MainActor static func main() async {
        _ = NSApplication.shared
        let url = URL(fileURLWithPath: CommandLine.arguments[1])
        let playback = Playback()
        for _ in 1...3 {
            playback.play(url)
            let player = playback.player!
            let host = NSHostingView(rootView: MovieSurface(player: player))
            host.frame = NSRect(x:0,y:0,width:340,height:340)
            host.layoutSubtreeIfNeeded()
            for _ in 0..<100 {
                if player.currentTime().seconds > 0.05 {break}
                try? await Task.sleep(for:.milliseconds(50))
            }
            precondition(player.currentTime().seconds > 0.05, "No playback")
            playback.stop()
            precondition(player.currentItem == nil && playback.player == nil)
            withExtendedLifetime(host) {}
        }
        playback.play(url.appendingPathExtension("missing"))
        for _ in 0..<100 {
            if !playback.error.isEmpty {break}
            try? await Task.sleep(for:.milliseconds(50))
        }
        precondition(!playback.error.isEmpty && playback.player == nil)
        print("PASS SwiftUI host, three playback cycles and missing video")
    }
}
