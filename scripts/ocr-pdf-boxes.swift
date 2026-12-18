import Foundation
import PDFKit
import Vision
import CoreGraphics

// OCR with line positions, used to read printed tables of contents
// (title on one side, page number on the other).
// Usage: riwaq-ocr-boxes <input.pdf> <output.json> <dpi> <startPage> <endPage>
// Output: [{page, lines:[{text, x, y, w, h}]}], coordinates normalised 0..1, y from the top.

struct Line: Codable { let text: String; let x: Double; let y: Double; let w: Double; let h: Double }
struct Page: Codable { let page: Int; let lines: [Line] }

func render(_ page: PDFPage, dpi: CGFloat) -> CGImage? {
    let rect = page.bounds(for: .mediaBox)
    let s = dpi / 72.0
    let w = max(1, Int(rect.width * s)), h = max(1, Int(rect.height * s))
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                              space: CGColorSpaceCreateDeviceRGB(),
                              bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
    ctx.scaleBy(x: s, y: s)
    ctx.translateBy(x: -rect.origin.x, y: -rect.origin.y)
    page.draw(with: .mediaBox, to: ctx)
    return ctx.makeImage()
}

func isNumber(_ t: String) -> Bool {
    let digits = CharacterSet(charactersIn: "0123456789٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹")
    let core = t.trimmingCharacters(in: CharacterSet(charactersIn: " .-…ـ"))
    return !core.isEmpty && core.unicodeScalars.allSatisfy { digits.contains($0) }
}

func recognize(_ img: CGImage, x0: Double, w0: Double) -> [Line] {
    let req = VNRecognizeTextRequest()
    req.revision = VNRecognizeTextRequestRevision3
    req.recognitionLevel = .accurate
    req.recognitionLanguages = ["ar-SA"]
    req.usesLanguageCorrection = ProcessInfo.processInfo.environment["OCR_LC"] != "0"
    req.minimumTextHeight = 0
    try? VNImageRequestHandler(cgImage: img, options: [:]).perform([req])
    var out: [Line] = []
    for o in req.results ?? [] {
        guard let t = o.topCandidates(1).first?.string.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { continue }
        let b = o.boundingBox
        out.append(Line(text: t, x: x0 + b.minX * w0, y: 1 - b.maxY, w: b.width * w0, h: b.height))
    }
    return out
}

let a = CommandLine.arguments
guard a.count >= 6, let doc = PDFDocument(url: URL(fileURLWithPath: a[1])) else {
    print("usage: riwaq-ocr-boxes in.pdf out.json dpi start end"); exit(1)
}
let dpi = CGFloat(Double(a[3]) ?? 200)
let start = max(1, Int(a[4]) ?? 1), end = min(doc.pageCount, Int(a[5]) ?? doc.pageCount)
var pages: [Page] = []
if start <= end {
for p in start...end {
    guard let pg = doc.page(at: p - 1), let img = render(pg, dpi: dpi) else { continue }
    var lines = recognize(img, x0: 0, w0: 1)
    // Isolated page numbers in a side column are often skipped on the full
    // page: read each outer third on its own and keep the numbers it finds.
    for (x0, w0) in [(0.0, 0.34), (0.66, 0.34)] {
        let px = Int(Double(img.width) * x0), pw = Int(Double(img.width) * w0)
        guard let crop = img.cropping(to: CGRect(x: px, y: 0, width: pw, height: img.height)) else { continue }
        for l in recognize(crop, x0: x0, w0: w0) where isNumber(l.text) {
            let dup = lines.contains { abs(($0.y + $0.h / 2) - (l.y + l.h / 2)) < 0.006 && abs($0.x - l.x) < 0.05 }
            if !dup { lines.append(l) }
        }
    }
    pages.append(Page(page: p, lines: lines))
}
}
let enc = JSONEncoder()
try! enc.encode(pages).write(to: URL(fileURLWithPath: a[2]))
