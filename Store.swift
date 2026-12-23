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
class Camera: NSObject, ObservableObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    @Published var frame: CGImage?
    @Published var status = ""
    private let session = AVCaptureSession()
    private let queue = DispatchQueue(label:"sona.capture")
    private let context = CIContext()
    private var active = false
    private var last = 0.0
    func stop() {
        active = false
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
                    }
                    self.session.startRunning()
                    if !self.session.isRunning { self.fail("Không mở được camera.") }
                }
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
        let ci = CIImage(cvPixelBuffer:buf).oriented(.upMirrored)
        let w = min(ci.extent.width,ci.extent.height)
        let shot = context.createCGImage(ci,from:CGRect(x:(ci.extent.width-w)/2,y:(ci.extent.height-w)/2,width:w,height:w))
        DispatchQueue.main.async { if self.active { self.frame = shot } }
    }
}
