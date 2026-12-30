import SwiftUI
import AVFoundation
import ImageIO

struct Moment: Codable, Identifiable, Hashable {
    var id = UUID()
    var date: Date
    var caption: String
}
struct Friend: Codable, Identifiable, Hashable {
    var id = UUID()
    var name: String
    var address: String
    var draft = ""
}
struct Records: Codable {
    var photos = [Moment]()
    var friends = [Friend]()
}
class Store: ObservableObject {
    @Published var records = Records()
    @Published var error = ""
    let root: URL
    var index: URL { root.appendingPathComponent("library.json") }
    var ready = false
    init(_ folder: URL? = nil) {
        root = folder ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Sona")
        do {
            try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            if FileManager.default.fileExists(atPath:index.path) {
                records = try JSONDecoder().decode(Records.self, from: Data(contentsOf:index))
            }
            ready = true
        } catch { self.error = error.localizedDescription }
    }
    func commit(_ next: Records) throws {
        guard ready else { throw CocoaError(.fileReadCorruptFile) }
        try JSONEncoder().encode(next).write(to:index, options:.atomic)
        records = next
    }
    func url(_ m: Moment) -> URL { root.appendingPathComponent(m.id.uuidString+".jpg") }
    func add(_ image: CGImage, caption: String, date: Date = Date()) throws {
        let m = Moment(date:date, caption:caption)
        guard let jpg = NSBitmapImageRep(cgImage:image).representation(using:.jpeg, properties:[.compressionFactor:0.92]) else { throw CocoaError(.fileWriteUnknown) }
        try jpg.write(to:url(m), options:.atomic)
        var next = records
        next.photos.append(m)
        next.photos.sort { $0.date > $1.date }
        do { try commit(next) } catch { try? FileManager.default.removeItem(at:url(m)); throw error }
    }
    func remove(_ m: Moment) throws {
        var next = records
        next.photos.removeAll { $0.id == m.id }
        try commit(next)
        try FileManager.default.trashItem(at:url(m), resultingItemURL:nil)
    }
    func save(_ friend: Friend, delete: Bool = false) throws {
        var next = records
        next.friends.removeAll { $0.id == friend.id }
        if !delete { next.friends.insert(friend, at:0) }
        try commit(next)
    }
    static func load(_ url: URL, size: Int = 2400) -> CGImage? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL,nil) else { return nil }
        return CGImageSourceCreateThumbnailAtIndex(src,0,[kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceCreateThumbnailWithTransform:true,kCGImageSourceThumbnailMaxPixelSize:size] as CFDictionary)
    }
}
class Camera: NSObject, ObservableObject, AVCaptureVideoDataOutputSampleBufferDelegate, AVCaptureFileOutputRecordingDelegate {
    @Published var frame: CGImage?
    @Published var status = ""
    @Published var mirrored = true
    @Published var zoomed = false
    @Published var micEnabled = true
    @Published var recording = false
    @Published var recordSeconds = 0.0
    var frameTransform: ((CIImage) -> CIImage)?
    var onClipRecorded: ((URL) -> Void)?
    private let session = AVCaptureSession()
    private let movieOutput = AVCaptureMovieFileOutput()
    private var audioInput: AVCaptureDeviceInput?
    private let queue = DispatchQueue(label:"sona.capture")
    private let context = CIContext()
    private var active = false
    private var last = 0.0
    private var recordTimer: Timer?
    private var recordStart: Date?
    func stop() {
        active = false
        if recording { stopRecording() }
        frame = nil
        status = ""
        queue.async { self.session.stopRunning() }
    }
    func start() {
        guard !active else {return}
        active = true
        status = "Đang mở camera…"
        AVCaptureDevice.requestAccess(for:.video) { ok in
            DispatchQueue.main.async {
                guard self.active else {return}
                guard ok else {self.fail("Hãy cho phép Sona dùng camera trong Cài đặt hệ thống."); return}
                self.queue.async {
                    if self.session.inputs.isEmpty {
                        guard let device = AVCaptureDevice.default(for:.video), let input = try? AVCaptureDeviceInput(device:device), self.session.canAddInput(input) else { self.fail("Không tìm thấy camera."); return }
                        self.session.addInput(input)
                        let out = AVCaptureVideoDataOutput()
                        out.alwaysDiscardsLateVideoFrames = true
                        out.setSampleBufferDelegate(self,queue:self.queue)
                        guard self.session.canAddOutput(out) else { self.session.removeInput(input); self.fail("Camera không khả dụng."); return }
                        self.session.addOutput(out)
                        if self.session.canAddOutput(self.movieOutput) {
                            self.movieOutput.maxRecordedDuration = CMTime(seconds: 10, preferredTimescale: 600)
                            self.session.addOutput(self.movieOutput)
                        }
                    }
                    self.session.startRunning()
                    if !self.session.isRunning { self.fail("Không mở được camera.") }
                }
            }
        }
    }
    func startRecording() {
        guard active, !recording else { return }
        let wantMic = micEnabled
        let begin: () -> Void = {
            self.queue.async {
                self.session.beginConfiguration()
                if wantMic && self.audioInput == nil,
                   let mic = AVCaptureDevice.default(for: .audio),
                   let input = try? AVCaptureDeviceInput(device: mic),
                   self.session.canAddInput(input) {
                    self.session.addInput(input)
                    self.audioInput = input
                } else if !wantMic, let existing = self.audioInput {
                    self.session.removeInput(existing)
                    self.audioInput = nil
                }
                self.session.commitConfiguration()
                let temp = FileManager.default.temporaryDirectory.appendingPathComponent("sona-\(UUID().uuidString).mov")
                self.movieOutput.startRecording(to: temp, recordingDelegate: self)
                DispatchQueue.main.async {
                    self.recording = true
                    self.recordStart = Date()
                    self.recordSeconds = 0
                    self.recordTimer?.invalidate()
                    self.recordTimer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
                        guard let self, let start = self.recordStart else { return }
                        self.recordSeconds = min(10.0, Date().timeIntervalSince(start))
                        if self.recordSeconds >= 9.9 { self.stopRecording() }
                    }
                }
            }
        }
        if wantMic {
            AVCaptureDevice.requestAccess(for: .audio) { _ in begin() }
        } else {
            begin()
        }
    }
    func stopRecording() {
        recordTimer?.invalidate()
        recordTimer = nil
        recording = false
        recordSeconds = 0
        queue.async {
            if self.movieOutput.isRecording { self.movieOutput.stopRecording() }
        }
    }
    func fileOutput(_ output: AVCaptureFileOutput, didFinishRecordingTo outputFileURL: URL, from connections: [AVCaptureConnection], error: Error?) {
        DispatchQueue.main.async {
            self.recordTimer?.invalidate()
            self.recordTimer = nil
            self.recording = false
            self.recordSeconds = 0
            if error == nil || (error as NSError?)?.code == AVError.maximumDurationReached.rawValue {
                self.onClipRecorded?(outputFileURL)
            } else {
                try? FileManager.default.removeItem(at: outputFileURL)
            }
        }
    }
    func fail(_ message:String) {
        DispatchQueue.main.async { self.stop(); self.status = message }
    }
    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        let time = CACurrentMediaTime()
        guard time-last > 0.045, let buf = CMSampleBufferGetImageBuffer(sampleBuffer) else {return}
        last = time
        var ci = CIImage(cvPixelBuffer:buf)
        if mirrored { ci = ci.oriented(.upMirrored) }
        var w = min(ci.extent.width,ci.extent.height)
        if zoomed { w *= 0.65 }
        let cropRect = CGRect(x:ci.extent.midX - w/2,y:ci.extent.midY - w/2,width:w,height:w)
        ci = ci.cropped(to: cropRect)
        if let transform = frameTransform { ci = transform(ci) }
        let shot = context.createCGImage(ci,from:cropRect)
        DispatchQueue.main.async { if self.active { self.frame = shot } }
    }
}
