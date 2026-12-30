import SwiftUI
import CoreImage
import CoreImage.CIFilterBuiltins
import AppKit

// MARK: - Camera Filters & Color Presets (Quick Modes + Meitu / Xingtu)

enum CameraFilter: String, CaseIterable, Identifiable {
    case original = "Gốc"
    case digicam = "DIGICAM"
    case pointAndShoot = "POINT & SHOOT"
    case noir = "NOIR"
    case disposable = "DISPOSABLE"
    case fisheye = "FISHEYE"
    // Color filter presets (Meitu / Xingtu style)
    case toneTay = "Tone Tây Trong Trẻo"
    case filmPhai = "Film Phai Màu"
    case nauSocola = "Nâu Socola"
    case trangHong = "Trắng Hồng Ngọc Trai"
    case kemMin = "Da Trắng Kem Mịn"
    case muoiBien = "Muối Biển Douyin"
    case demLungLinh = "Đêm Lung Linh"
    case fuji800 = "Film Fuji Superia 800"
    case camXanhNeon = "Cam Xanh Neon"

    var id: String { rawValue }

    static var quickModes: [CameraFilter] {
        [.original, .digicam, .pointAndShoot, .noir, .disposable, .fisheye]
    }
    static var colorPresets: [CameraFilter] {
        [.toneTay, .filmPhai, .nauSocola, .trangHong, .kemMin, .muoiBien, .demLungLinh, .fuji800, .camXanhNeon]
    }

    var icon: String {
        switch self {
        case .original: return "camera.aperture"
        case .digicam: return "camera.fill"
        case .pointAndShoot: return "camera.on.rectangle.fill"
        case .noir: return "circle.lefthalf.filled"
        case .disposable: return "film.fill"
        case .fisheye: return "circle.dashed"
        default: return "wand.and.stars"
        }
    }

    var accent: Color {
        switch self {
        case .original: return .white
        case .digicam: return Color(red: 0.72, green: 0.86, blue: 1.0)
        case .pointAndShoot: return Color(red: 1.0, green: 0.62, blue: 0.78)
        case .noir: return Color(white: 0.78)
        case .disposable: return Color(red: 0.45, green: 0.92, blue: 0.52)
        case .fisheye: return Color(red: 1.0, green: 0.78, blue: 0.35)
        default: return pink
        }
    }

    func apply(to input: CIImage) -> CIImage {
        let extent = input.extent
        var img = input
        switch self {
        case .original:
            return img
        case .digicam:
            img = adjust(img, sat: 1.18, contrast: 1.14, bright: 0.03)
            img = temp(img, neutral: CIVector(x: 6900, y: 0))
            img = vignette(img, intensity: 0.45, radius: 1.6)
        case .pointAndShoot:
            img = adjust(img, sat: 1.12, contrast: 1.06, bright: 0.04)
            img = temp(img, neutral: CIVector(x: 6800, y: 24))
            img = vignette(img, intensity: 0.35, radius: 1.8)
        case .noir:
            let noir = CIFilter.photoEffectNoir()
            noir.inputImage = img
            img = noir.outputImage ?? img
            img = adjust(img, sat: 0, contrast: 1.18, bright: 0.01)
        case .disposable:
            let fade = CIFilter.photoEffectFade()
            fade.inputImage = img
            img = fade.outputImage ?? img
            img = temp(img, neutral: CIVector(x: 7200, y: -14))
            img = adjust(img, sat: 1.15, contrast: 1.08, bright: 0.02)
            img = vignette(img, intensity: 0.75, radius: 1.45)
        case .fisheye:
            let bump = CIFilter.bumpDistortion()
            bump.inputImage = img
            bump.center = CGPoint(x: extent.midX, y: extent.midY)
            bump.radius = Float(min(extent.width, extent.height) * 0.56)
            bump.scale = 0.55
            if let out = bump.outputImage { img = out.cropped(to: extent) }
            img = vignette(img, intensity: 1.1, radius: 1.25)
        case .toneTay:
            img = adjust(img, sat: 0.88, contrast: 1.12, bright: 0.04)
            img = temp(img, neutral: CIVector(x: 5900, y: -6))
        case .filmPhai:
            let fade = CIFilter.photoEffectFade()
            fade.inputImage = img
            img = fade.outputImage ?? img
            img = adjust(img, sat: 0.85, contrast: 0.94, bright: 0.04)
        case .nauSocola:
            img = temp(img, neutral: CIVector(x: 7800, y: 12))
            img = adjust(img, sat: 0.78, contrast: 1.1, bright: -0.04)
        case .trangHong:
            img = adjust(img, sat: 1.06, contrast: 0.98, bright: 0.08)
            img = temp(img, neutral: CIVector(x: 6400, y: 22))
        case .kemMin:
            img = adjust(img, sat: 0.95, contrast: 0.96, bright: 0.09)
            img = temp(img, neutral: CIVector(x: 6750, y: 8))
        case .muoiBien:
            img = temp(img, neutral: CIVector(x: 5600, y: -10))
            img = adjust(img, sat: 1.08, contrast: 1.05, bright: 0.05)
        case .demLungLinh:
            img = temp(img, neutral: CIVector(x: 5300, y: 18))
            img = adjust(img, sat: 1.22, contrast: 1.16, bright: -0.02)
            img = vignette(img, intensity: 0.65, radius: 1.5)
        case .fuji800:
            let chrome = CIFilter.photoEffectChrome()
            chrome.inputImage = img
            img = chrome.outputImage ?? img
            img = temp(img, neutral: CIVector(x: 6900, y: -12))
        case .camXanhNeon:
            img = adjust(img, sat: 1.32, contrast: 1.2, bright: 0.0)
            img = temp(img, neutral: CIVector(x: 7400, y: -18))
        }
        return img.cropped(to: extent)
    }

    private func adjust(_ img: CIImage, sat: Float, contrast: Float, bright: Float) -> CIImage {
        let f = CIFilter.colorControls()
        f.inputImage = img
        f.saturation = sat
        f.contrast = contrast
        f.brightness = bright
        return f.outputImage ?? img
    }
    private func temp(_ img: CIImage, neutral: CIVector) -> CIImage {
        let f = CIFilter.temperatureAndTint()
        f.inputImage = img
        f.neutral = neutral
        f.targetNeutral = CIVector(x: 6500, y: 0)
        return f.outputImage ?? img
    }
    private func vignette(_ img: CIImage, intensity: Float, radius: Float) -> CIImage {
        let f = CIFilter.vignette()
        f.inputImage = img
        f.intensity = intensity
        f.radius = radius
        return f.outputImage ?? img
    }

    func apply(to cgImage: CGImage) -> CGImage {
        guard self != .original else { return cgImage }
        let ci = CIImage(cgImage: cgImage)
        let out = apply(to: ci)
        return StudioContext.shared.createCGImage(out, from: ci.extent) ?? cgImage
    }
}

enum StudioContext {
    static let shared = CIContext()
}

// MARK: - Photobooth & Dual Capture Templates

enum CaptureMode: Equatable {
    case single
    case dual(topLeft: Bool)
    case photobooth(PhotoboothTemplate)

    var requiredShots: Int {
        switch self {
        case .single: return 1
        case .dual: return 2
        case .photobooth(let t): return t.slots
        }
    }

    var title: String {
        switch self {
        case .single: return "Chụp đơn"
        case .dual(let left): return left ? "Chụp Kép (Góc Trái)" : "Chụp Kép"
        case .photobooth(let t): return t.name
        }
    }
}

struct PhotoboothTemplate: Identifiable, Equatable {
    let id: String
    let name: String
    let slots: Int
    let bgHex: [UInt32]
    let borderHex: UInt32
    let label: String
    let badge: String

    static let all: [PhotoboothTemplate] = [
        // 4 Ảnh
        PhotoboothTemplate(id: "pb4-locket", name: "Locket", slots: 4, bgHex: [0x17171A, 0x262118], borderHex: 0xFFD84D, label: "LOCKET", badge: "✦"),
        PhotoboothTemplate(id: "pb4-gold", name: "Locket Gold", slots: 4, bgHex: [0xF5B82E, 0xD98A12], borderHex: 0xFFF3B0, label: "LOCKET GOLD", badge: "👑"),
        PhotoboothTemplate(id: "pb4-blue", name: "Locket Blue", slots: 4, bgHex: [0x1C64F2, 0x0F3482], borderHex: 0x93C5FD, label: "LOCKET BLUE", badge: "💙"),
        PhotoboothTemplate(id: "pb4-kpop", name: "Photobooth K-Pop", slots: 4, bgHex: [0x3D1C59, 0x9D4EDD], borderHex: 0xFF99C8, label: "K-POP STUDIO", badge: "✨"),
        PhotoboothTemplate(id: "pb4-gem", name: "Đính Đá", slots: 4, bgHex: [0x12131A, 0x2A2D3E], borderHex: 0xE2E8F0, label: "DIAMOND", badge: "💎"),
        // 3 Ảnh
        PhotoboothTemplate(id: "pb3-pink", name: "Hồng nhẹ nhàng", slots: 3, bgHex: [0xFFC8DD, 0xFFAFCC], borderHex: 0xFFFFFF, label: "SOFT PINK", badge: "🌸"),
        PhotoboothTemplate(id: "pb3-purple", name: "Tím mộng mơ", slots: 3, bgHex: [0xCDB4DB, 0xA984C6], borderHex: 0xFFFFFF, label: "DREAMY", badge: "🦋"),
        PhotoboothTemplate(id: "pb3-blue", name: "Xanh nhẹ nhàng", slots: 3, bgHex: [0xBDE0FE, 0x90CDF4], borderHex: 0xFFFFFF, label: "SKY BLUE", badge: "☁️"),
        PhotoboothTemplate(id: "pb3-cute", name: "Photo Cute", slots: 3, bgHex: [0x1E1B24, 0x342840], borderHex: 0xFFE066, label: "PHOTO CUTE", badge: "🎞️"),
        // 2 Ảnh
        PhotoboothTemplate(id: "pb2-love", name: "Yêu nhau", slots: 2, bgHex: [0xFF5D8F, 0xFF87AB], borderHex: 0xFFF0F3, label: "LOVE YOU", badge: "💕"),
        PhotoboothTemplate(id: "pb2-sis", name: "Chị em", slots: 2, bgHex: [0xFF70A6, 0xFF9770], borderHex: 0xFFFFFF, label: "BESTIES", badge: "🎀"),
        PhotoboothTemplate(id: "pb2-bro", name: "Chí Cốt", slots: 2, bgHex: [0x2B59C3, 0x253C78], borderHex: 0xFFD166, label: "CHÍ CỐT", badge: "⚡"),
        PhotoboothTemplate(id: "pb2-wedding", name: "Đám cưới", slots: 2, bgHex: [0xD90429, 0xEF233C], borderHex: 0xFFD166, label: "HAPPY DAY", badge: "💍"),
        // 1 Ảnh
        PhotoboothTemplate(id: "pb1-spotify", name: "Photobooth Spotify", slots: 1, bgHex: [0x121212, 0x1DB954], borderHex: 0x1ED760, label: "NOW PLAYING", badge: "♫"),
        PhotoboothTemplate(id: "pb1-kitty", name: "Hello Kitty", slots: 1, bgHex: [0xFFB3C6, 0xFF8FAB], borderHex: 0xFFFFFF, label: "HELLO KITTY", badge: "🎀"),
        PhotoboothTemplate(id: "pb1-y2k", name: "Y2K Party", slots: 1, bgHex: [0x240046, 0x00BBF9], borderHex: 0xF15BB5, label: "Y2K PARTY", badge: "💿"),
        PhotoboothTemplate(id: "pb1-kawaii", name: "Kawaii", slots: 1, bgHex: [0xFDE2E4, 0xFAD2E1], borderHex: 0xFF85A1, label: "KAWAII", badge: "🍓")
    ]

    var colors: [Color] { bgHex.map(Color.init(hex:)) }
    var borderColor: Color { Color(hex: borderHex) }
}

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255.0,
            green: Double((hex >> 8) & 0xFF) / 255.0,
            blue: Double(hex & 0xFF) / 255.0
        )
    }
}

enum StudioCompositor {
    static func compose(mode: CaptureMode, shots: [CGImage]) -> CGImage? {
        guard let first = shots.first else { return nil }
        switch mode {
        case .single:
            return first
        case .dual(let topLeft):
            guard shots.count >= 2 else { return first }
            return renderDual(main: shots[0], pip: shots[1], topLeft: topLeft)
        case .photobooth(let template):
            return renderPhotobooth(template: template, shots: shots)
        }
    }

    private static func makeContext(size: Int = 1080) -> CGContext? {
        CGContext(
            data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
            space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGBitmapInfo.byteOrder32Big.rawValue | CGImageAlphaInfo.premultipliedLast.rawValue
        )
    }

    private static func drawCropped(_ image: CGImage, in rect: CGRect, radius: CGFloat, ctx: CGContext) {
        ctx.saveGState()
        let path = CGPath(roundedRect: rect, cornerWidth: radius, cornerHeight: radius, transform: nil)
        ctx.addPath(path)
        ctx.clip()
        let iw = CGFloat(image.width), ih = CGFloat(image.height)
        let scale = max(rect.width / iw, rect.height / ih)
        let dw = iw * scale, dh = ih * scale
        let drawRect = CGRect(x: rect.midX - dw / 2, y: rect.midY - dh / 2, width: dw, height: dh)
        ctx.interpolationQuality = .high
        ctx.draw(image, in: drawRect)
        ctx.restoreGState()
    }

    private static func cgColor(_ hex: UInt32, alpha: CGFloat = 1) -> CGColor {
        CGColor(
            red: CGFloat((hex >> 16) & 0xFF) / 255.0,
            green: CGFloat((hex >> 8) & 0xFF) / 255.0,
            blue: CGFloat(hex & 0xFF) / 255.0,
            alpha: alpha
        )
    }

    private static func renderDual(main: CGImage, pip: CGImage, topLeft: Bool) -> CGImage? {
        let size = 1080
        guard let ctx = makeContext(size: size) else { return main }
        let full = CGRect(x: 0, y: 0, width: size, height: size)
        drawCropped(main, in: full, radius: 0, ctx: ctx)
        let pipSize: CGFloat = 320
        let margin: CGFloat = 46
        // CoreGraphics origin is bottom-left, so top is size - margin - pipSize
        let x = topLeft ? margin : CGFloat(size) - margin - pipSize
        let y = CGFloat(size) - margin - pipSize
        let pipRect = CGRect(x: x, y: y, width: pipSize, height: pipSize)
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 0, height: -8), blur: 24, color: CGColor(gray: 0, alpha: 0.45))
        let borderRect = pipRect.insetBy(dx: -8, dy: -8)
        let borderPath = CGPath(roundedRect: borderRect, cornerWidth: 52, cornerHeight: 52, transform: nil)
        ctx.setFillColor(CGColor(gray: 1, alpha: 0.96))
        ctx.addPath(borderPath)
        ctx.fillPath()
        ctx.restoreGState()
        drawCropped(pip, in: pipRect, radius: 44, ctx: ctx)
        return ctx.makeImage()
    }

    private static func renderPhotobooth(template: PhotoboothTemplate, shots: [CGImage]) -> CGImage? {
        let size = 1080
        guard let ctx = makeContext(size: size), !shots.isEmpty else { return shots.first }
        let colors = template.bgHex.map { cgColor($0) } as CFArray
        if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: nil) {
            ctx.drawLinearGradient(grad, start: CGPoint(x: 0, y: CGFloat(size)), end: CGPoint(x: CGFloat(size), y: 0), options: [])
        }
        let border = cgColor(template.borderHex, alpha: 0.9)
        let rects: [CGRect]
        switch template.slots {
        case 4:
            let pad: CGFloat = 54, gap: CGFloat = 24, bottomH: CGFloat = 96
            let cellW = (CGFloat(size) - pad * 2 - gap) / 2
            let cellH = (CGFloat(size) - pad - bottomH - gap) / 2
            let topY = CGFloat(size) - pad - cellH
            let botY = bottomH
            rects = [
                CGRect(x: pad, y: topY, width: cellW, height: cellH),
                CGRect(x: pad + cellW + gap, y: topY, width: cellW, height: cellH),
                CGRect(x: pad, y: botY, width: cellW, height: cellH),
                CGRect(x: pad + cellW + gap, y: botY, width: cellW, height: cellH)
            ]
        case 3:
            let pad: CGFloat = 54, gap: CGFloat = 24, bottomH: CGFloat = 96
            let topW = (CGFloat(size) - pad * 2 - gap) / 2
            let topH = (CGFloat(size) - pad - bottomH - gap) / 2
            let topY = CGFloat(size) - pad - topH
            rects = [
                CGRect(x: pad, y: topY, width: topW, height: topH),
                CGRect(x: pad + topW + gap, y: topY, width: topW, height: topH),
                CGRect(x: pad, y: bottomH, width: CGFloat(size) - pad * 2, height: topH)
            ]
        case 2:
            let pad: CGFloat = 52, gap: CGFloat = 24, bottomH: CGFloat = 110
            let cellW = (CGFloat(size) - pad * 2 - gap) / 2
            let cellH = CGFloat(size) - pad - bottomH - 40
            rects = [
                CGRect(x: pad, y: bottomH, width: cellW, height: cellH),
                CGRect(x: pad + cellW + gap, y: bottomH, width: cellW, height: cellH)
            ]
        default:
            let pad: CGFloat = 72, bottomH: CGFloat = 132
            rects = [CGRect(x: pad, y: bottomH, width: CGFloat(size) - pad * 2, height: CGFloat(size) - pad - bottomH)]
        }

        for (i, rect) in rects.enumerated() {
            let shot = shots[min(i, shots.count - 1)]
            let framePath = CGPath(roundedRect: rect.insetBy(dx: -5, dy: -5), cornerWidth: 34, cornerHeight: 34, transform: nil)
            ctx.setFillColor(border)
            ctx.addPath(framePath)
            ctx.fillPath()
            drawCropped(shot, in: rect, radius: 30, ctx: ctx)
        }

        // Draw footer label using NSGraphicsContext
        let nsCtx = NSGraphicsContext(cgContext: ctx, flipped: false)
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = nsCtx
        let text = "\(template.badge)  \(template.label)  ·  SONA" as NSString
        let attrs: [NSAttributedString.Key: Any] = [
            .font: NSFont.systemFont(ofSize: 30, weight: .heavy),
            .foregroundColor: NSColor(cgColor: border) ?? NSColor.white
        ]
        let tSize = text.size(withAttributes: attrs)
        text.draw(at: CGPoint(x: (CGFloat(size) - tSize.width) / 2, y: 34), withAttributes: attrs)
        NSGraphicsContext.restoreGraphicsState()

        return ctx.makeImage()
    }
}

// MARK: - Rich Caption Studio Styles

struct CaptionStyle: Equatable {
    var id: String
    var title: String
    var overlayType: String
    var textColor: String
    var bgColors: [String]
    var prefix: String

    static let standard = CaptionStyle(id: "standard", title: "Văn bản", overlayType: "standard", textColor: "#FFFFFFE6", bgColors: [], prefix: "")
    static let time = CaptionStyle(id: "time", title: "Giờ", overlayType: "standard", textColor: "#FFFFFF", bgColors: ["#2B2D42", "#1B1D2E"], prefix: "⏰ ")
    static let location = CaptionStyle(id: "location", title: "Vị trí", overlayType: "standard", textColor: "#FFFFFF", bgColors: ["#2D3748", "#1A202C"], prefix: "📍 ")
    static let weather = CaptionStyle(id: "weather", title: "Thời tiết", overlayType: "standard", textColor: "#FFFFFF", bgColors: ["#00B4D8", "#0077B6"], prefix: "☀️ ")
    static let music = CaptionStyle(id: "music", title: "Đang phát", overlayType: "standard", textColor: "#FFFFFF", bgColors: ["#1DB954", "#126E34"], prefix: "🎵 ")
    static let breaking = CaptionStyle(id: "breaking", title: "Tin nóng", overlayType: "standard", textColor: "#FFFFFF", bgColors: ["#E50914", "#A4060E"], prefix: "LIVE · ")
    static let streak = CaptionStyle(id: "streak", title: "Streak", overlayType: "standard", textColor: "#1A1200", bgColors: ["#FFD166", "#F77F00"], prefix: "🔥 ")
    static let pinkGlow = CaptionStyle(id: "pink", title: "Hồng rực rỡ", overlayType: "standard", textColor: "#FFFFFF", bgColors: ["#FF5D8F", "#9D4EDD"], prefix: "✨ ")
    static let quote = CaptionStyle(id: "quote", title: "Trích dẫn", overlayType: "standard", textColor: "#1A1A1A", bgColors: ["#F8F9FA", "#E2E8F0"], prefix: "❝ ")
    static let review = CaptionStyle(id: "review", title: "Review", overlayType: "standard", textColor: "#FFFFFF", bgColors: ["#3A2E0F", "#6B4E16"], prefix: "⭐ ")
    static let link = CaptionStyle(id: "link", title: "Liên kết", overlayType: "standard", textColor: "#FFFFFF", bgColors: ["#334155", "#1E293B"], prefix: "🔗 ")

    static let presets: [CaptionStyle] = [.standard, .pinkGlow, .weather, .music, .breaking, .streak, .quote]

    var swiftTextColor: Color { Color(hexString: textColor) ?? .white }
    var swiftBgColors: [Color] {
        let mapped = bgColors.compactMap(Color.init(hexString:))
        return mapped.isEmpty ? [Color.black.opacity(0.45), Color.black.opacity(0.35)] : mapped
    }
}

extension Color {
    init?(hexString: String) {
        let cleaned = hexString.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        guard cleaned.count >= 6, let val = UInt32(cleaned.prefix(6), radix: 16) else { return nil }
        self.init(hex: val)
    }
}

// MARK: - Effects & Photobooth Sheet (matches 00:08, 00:10, 02:07–02:09)

struct EffectsStudioSheet: View {
    @Binding var selectedFilter: CameraFilter
    @Binding var captureMode: CaptureMode
    let onSelectMode: (CaptureMode) -> Void
    @Environment(\.dismiss) var dismiss

    private func boothSection(_ title: String, slots: Int) -> some View {
        let items = PhotoboothTemplate.all.filter { $0.slots == slots }
        return VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.headline)
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 12) {
                    ForEach(items) { t in
                        let active = captureMode == .photobooth(t)
                        Button {
                            onSelectMode(.photobooth(t))
                            dismiss()
                        } label: {
                            VStack(spacing: 6) {
                                ZStack {
                                    LinearGradient(colors: t.colors, startPoint: .topLeading, endPoint: .bottomTrailing)
                                    VStack(spacing: 3) {
                                        if t.slots == 4 {
                                            HStack(spacing: 3) { slotBox; slotBox }
                                            HStack(spacing: 3) { slotBox; slotBox }
                                        } else if t.slots == 3 {
                                            HStack(spacing: 3) { slotBox; slotBox }
                                            slotBox
                                        } else if t.slots == 2 {
                                            HStack(spacing: 3) { slotBox; slotBox }
                                        } else {
                                            slotBox
                                        }
                                    }.padding(9)
                                    Text(t.badge).font(.caption).padding(3).background(.black.opacity(0.45), in: Circle())
                                }
                                .frame(width: 74, height: 74)
                                .clipShape(RoundedRectangle(cornerRadius: 16))
                                .overlay(RoundedRectangle(cornerRadius: 16).stroke(active ? Color.yellow : t.borderColor.opacity(0.6), lineWidth: active ? 3 : 1.5))
                                Text(t.name).font(.caption).lineLimit(2).multilineTextAlignment(.center).frame(width: 76)
                            }
                        }.buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private var slotBox: some View {
        RoundedRectangle(cornerRadius: 4).fill(.black.opacity(0.55))
    }

    var body: some View {
        VStack(spacing: 12) {
            Capsule().fill(.secondary).frame(width: 36, height: 5)
            HStack {
                Text("Hiệu ứng & Photobooth").font(.title3.bold())
                Spacer()
                if captureMode != .single || selectedFilter != .original {
                    Button("Mặc định") {
                        selectedFilter = .original
                        onSelectMode(.single)
                        dismiss()
                    }.font(.caption.bold()).foregroundStyle(.yellow)
                }
                Button { dismiss() } label: { Image(systemName: "xmark.circle.fill").font(.title2).foregroundStyle(.secondary) }
                    .buttonStyle(.plain).keyboardShortcut(.cancelAction)
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    // Chụp Kép (Dual Capture)
                    VStack(alignment: .leading, spacing: 10) {
                        Text("📷 Chụp Kép (Ảnh Lồng Ảnh)").font(.headline)
                        HStack(spacing: 14) {
                            dualButton("Chụp Kép", topLeft: false)
                            dualButton("Chụp Kép\n(Góc Trái)", topLeft: true)
                        }
                    }

                    // Photobooth 4 / 3 / 2 / 1
                    boothSection("📸 Photobooth 4 Ảnh", slots: 4)
                    boothSection("📸 Photobooth 3 Ảnh", slots: 3)
                    boothSection("📸 Photobooth 2 Ảnh", slots: 2)
                    boothSection("📸 Photobooth 1 Ảnh", slots: 1)

                    // Color Filters (Meitu / Xingtu)
                    VStack(alignment: .leading, spacing: 10) {
                        Text("🎨 Bộ Lọc Màu Meitu & Xingtu").font(.headline)
                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 10) {
                            ForEach(CameraFilter.colorPresets) { f in
                                let active = selectedFilter == f
                                Button {
                                    selectedFilter = f
                                    dismiss()
                                } label: {
                                    VStack(spacing: 6) {
                                        ZStack {
                                            LinearGradient(colors: [f.accent.opacity(0.6), Color(white: 0.16)], startPoint: .topLeading, endPoint: .bottomTrailing)
                                            Image(systemName: "sparkles").font(.title2)
                                        }
                                        .frame(height: 54).clipShape(RoundedRectangle(cornerRadius: 14))
                                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(active ? Color.yellow : .white.opacity(0.15), lineWidth: active ? 2.5 : 1))
                                        Text(f.rawValue).font(.caption).lineLimit(2).multilineTextAlignment(.center)
                                    }
                                }.buttonStyle(.plain)
                            }
                        }
                    }
                }.padding(.bottom, 16)
            }.scrollIndicators(.hidden)
        }
        .padding(18).frame(width: 410, height: 560)
        .background(Color(white: 0.11)).preferredColorScheme(.dark)
    }

    private func dualButton(_ label: String, topLeft: Bool) -> some View {
        let active = captureMode == .dual(topLeft: topLeft)
        return Button {
            onSelectMode(.dual(topLeft: topLeft))
            dismiss()
        } label: {
            VStack(spacing: 6) {
                ZStack(alignment: topLeft ? .topLeading : .topTrailing) {
                    RoundedRectangle(cornerRadius: 16).fill(LinearGradient(colors: [Color(hex: 0x38BDF8), Color(hex: 0x2563EB)], startPoint: .topLeading, endPoint: .bottomTrailing))
                    RoundedRectangle(cornerRadius: 7).fill(Color(hex: 0xF97316)).frame(width: 24, height: 24)
                        .overlay(RoundedRectangle(cornerRadius: 7).stroke(.white, lineWidth: 2)).padding(7)
                }.frame(width: 68, height: 68)
                .overlay(RoundedRectangle(cornerRadius: 16).stroke(active ? Color.yellow : .clear, lineWidth: 3))
                Text(label).font(.caption).multilineTextAlignment(.center)
            }
        }.buttonStyle(.plain)
    }
}

// MARK: - Rich Caption Studio Sheet ("Chú thích" — matches 00:09, 02:03–02:04)

struct CaptionStudioSheet: View {
    @ObservedObject var account: Account
    @Binding var caption: String
    @Binding var style: CaptionStyle
    @Environment(\.dismiss) var dismiss

    private let songs = [
        ("ANH BIẾT RỒI · RHYDER", ["#166534", "#064E3B"]),
        ("Xin Đừng Lặng Im · SOOBIN", ["#1E3A8A", "#1E40AF"]),
        ("Anh Nhớ Ra · Vũ.", ["#7C2D12", "#9A3412"]),
        ("Đoạn Kết Mới · Hoàng Dũng", ["#581C87", "#7E22CE"]),
        ("Dự báo thời tiết hôm nay…", ["#9D174D", "#BE185D"])
    ]
    private let trends = [
        "Đang trong quá trình ✨",
        "Ví mỏng nhưng lòng dày 💸",
        "Hết tiền nhưng vẫn chill 🧋",
        "Đi làm để đóng tiền mạng 😭",
        "Siêu đẹp trai 😎",
        "Hôm nay trời đẹp quá 🌤️"
    ]
    private let tagColors: [[String]] = [
        ["#7C3AED", "#EC4899"], ["#EA580C", "#F59E0B"], ["#EF4444", "#F43F5E"],
        ["#10B981", "#059669"], ["#2563EB", "#4F46E5"], ["#8B5CF6", "#6366F1"]
    ]

    private func pickChip(_ newStyle: CaptionStyle, text: String? = nil) {
        style = newStyle
        if let text { caption = text }
        dismiss()
    }

    var body: some View {
        let now = Date().formatted(date: .omitted, time: .shortened)
        VStack(spacing: 12) {
            Capsule().fill(.secondary).frame(width: 36, height: 5)
            HStack {
                Spacer()
                Text("Chú thích").font(.title3.bold())
                Spacer()
                Button { dismiss() } label: { Image(systemName: "xmark.circle.fill").font(.title2).foregroundStyle(.secondary) }
                    .buttonStyle(.plain).keyboardShortcut(.cancelAction)
            }
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    Text("✨ Tính năng Locket").font(.subheadline.bold()).foregroundStyle(.secondary)
                    FlowWrap(spacing: 8) {
                        chip("Aa Văn bản", colors: ["#2C2C2E", "#2C2C2E"]) { pickChip(.standard) }
                        chip("⏰ \(now)", colors: ["#2B2D42", "#1B1D2E"]) { pickChip(.time, text: now) }
                        chip("📍 Vị trí", colors: ["#2D3748", "#1A202C"]) { pickChip(.location, text: caption.isEmpty ? "Hà Nội, VN" : caption) }
                        chip("☀️ Thời tiết", colors: ["#00B4D8", "#0077B6"]) { pickChip(.weather, text: "24°C · Trời quang") }
                        chip("🎵 Đang phát", colors: ["#1DB954", "#126E34"]) { pickChip(.music, text: caption.isEmpty ? "Đang nghe nhạc…" : caption) }
                        chip("🎨 Màu sắc", colors: ["#FF5D8F", "#9D4EDD"]) { pickChip(.pinkGlow) }
                        chip("LIVE Tin nóng", colors: ["#E50914", "#A4060E"]) { pickChip(.breaking, text: caption.isEmpty ? "Tin nóng hôm nay!" : caption) }
                        let streakCount = StreakInfo.compute(from: account.photos, author: account.me).current
                        chip("🔥 Streak \(streakCount > 0 ? "(\(streakCount))" : "")", colors: ["#FFD166", "#F77F00"], darkText: true) {
                            pickChip(.streak, text: streakCount > 0 ? "Chuỗi \(streakCount) ngày liên tiếp" : "Bắt đầu chuỗi hôm nay!")
                        }
                        chip("❝ Trích dẫn", colors: ["#F8F9FA", "#E2E8F0"], darkText: true) { pickChip(.quote) }
                        chip("⭐ Review", colors: ["#6B4E16", "#3A2E0F"]) { pickChip(.review, text: "10/10 đáng thử!") }
                        chip("🔗 Liên kết", colors: ["#334155", "#1E293B"]) { pickChip(.link) }
                    }

                    Text("🎵 Nhạc Spotify").font(.subheadline.bold()).foregroundStyle(.secondary)
                    VStack(alignment: .leading, spacing: 8) {
                        ForEach(songs, id: \.0) { song, cols in
                            chip("🎧  \(song)", colors: cols) {
                                pickChip(CaptionStyle(id: "song", title: "Nhạc", overlayType: "standard", textColor: "#FFFFFF", bgColors: cols, prefix: "🎵 "), text: song)
                            }
                        }
                    }

                    if !account.contacts.isEmpty {
                        Text("🏷️ Tag Bạn Bè").font(.subheadline.bold()).foregroundStyle(.secondary)
                        FlowWrap(spacing: 8) {
                            ForEach(Array(account.contacts.prefix(16).enumerated()), id: \.element) { idx, uid in
                                let name = account.names[uid] ?? "Bạn"
                                let cols = tagColors[idx % tagColors.count]
                                chip("🏷️ @\(name)", colors: cols) {
                                    let tag = "@\(name)"
                                    caption = caption.isEmpty ? tag : "\(caption) \(tag)"
                                    style = CaptionStyle(id: "tag", title: "Tag", overlayType: "standard", textColor: "#FFFFFF", bgColors: cols, prefix: "")
                                    dismiss()
                                }
                            }
                        }
                    }

                    Text("💬 Câu Nói Trend").font(.subheadline.bold()).foregroundStyle(.secondary)
                    FlowWrap(spacing: 8) {
                        ForEach(Array(trends.enumerated()), id: \.offset) { idx, line in
                            let cols = tagColors[(idx + 2) % tagColors.count]
                            chip(line, colors: cols) {
                                pickChip(CaptionStyle(id: "trend", title: "Trend", overlayType: "standard", textColor: "#FFFFFF", bgColors: cols, prefix: ""), text: line)
                            }
                        }
                    }
                }.padding(.bottom, 16)
            }.scrollIndicators(.hidden)
        }
        .padding(18).frame(width: 400, height: 540)
        .background(Color(white: 0.11)).preferredColorScheme(.dark)
    }

    private func chip(_ label: String, colors: [String], darkText: Bool = false, action: @escaping () -> Void) -> some View {
        let cols = colors.compactMap(Color.init(hexString:))
        return Button(action: action) {
            Text(label)
                .font(.subheadline.bold())
                .foregroundStyle(darkText ? Color.black : Color.white)
                .padding(.horizontal, 14).padding(.vertical, 9)
                .background(LinearGradient(colors: cols.isEmpty ? [.gray] : cols, startPoint: .leading, endPoint: .trailing), in: Capsule())
        }.buttonStyle(.plain)
    }
}

// Simple wrapping layout for caption chips
struct FlowWrap: Layout {
    var spacing: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxW = proposal.width ?? 360
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0
        for view in subviews {
            let s = view.sizeThatFits(.unspecified)
            if x + s.width > maxW && x > 0 { x = 0; y += rowH + spacing; rowH = 0 }
            rowH = max(rowH, s.height)
            x += s.width + spacing
        }
        return CGSize(width: maxW, height: y + rowH)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, rowH: CGFloat = 0
        for view in subviews {
            let s = view.sizeThatFits(.unspecified)
            if x + s.width > bounds.maxX && x > bounds.minX { x = bounds.minX; y += rowH + spacing; rowH = 0 }
            view.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(s))
            rowH = max(rowH, s.height)
            x += s.width + spacing
        }
    }
}
