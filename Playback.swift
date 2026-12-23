import SwiftUI
import AVKit

// Use AVKit directly. The SwiftUI VideoPlayer overlay aborts during
// generic metadata initialization on affected macOS builds.
struct MovieSurface: NSViewRepresentable {
    let player: AVPlayer

    func makeNSView(context: Context) -> AVPlayerView {
        let view = AVPlayerView()
        view.controlsStyle = .inline
        view.videoGravity = .resizeAspect
        view.player = player
        return view
    }

    func updateNSView(_ view: AVPlayerView, context: Context) {
        if view.player !== player { view.player = player }
    }

    static func dismantleNSView(_ view: AVPlayerView, coordinator: ()) {
        view.player?.pause()
        view.player = nil
    }
}

@MainActor final class Playback: ObservableObject {
    @Published private(set) var player: AVPlayer?
    @Published private(set) var error = ""
    private var observation: NSKeyValueObservation?
    private var failure: NSObjectProtocol?

    func play(_ url: URL) {
        stop()
        let item = AVPlayerItem(url: url)
        let current = AVPlayer(playerItem: item)
        player = current
        observation = item.observe(\.status, options: [.initial, .new]) { [weak self] item, _ in
            if item.status == .failed {
                Task { @MainActor in self?.failed(item) }
            }
        }
        failure = NotificationCenter.default.addObserver(forName: AVPlayerItem.failedToPlayToEndTimeNotification, object: item, queue: .main) { [weak self] _ in
            Task { @MainActor in self?.failed(item) }
        }
        current.play()
    }

    private func failed(_ item: AVPlayerItem) {
        guard player?.currentItem === item else { return }
        stop()
        error = "Không phát được video. Kiểm tra kết nối hoặc làm mới Locket rồi thử lại."
    }

    func stop() {
        observation?.invalidate()
        observation = nil
        if let failure { NotificationCenter.default.removeObserver(failure) }
        failure = nil
        player?.pause()
        player?.replaceCurrentItem(with: nil)
        player = nil
        error = ""
    }
}
