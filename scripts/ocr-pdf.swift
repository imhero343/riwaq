import Foundation
import PDFKit
import Vision
import CoreGraphics

// Usage: riwaq-ocr <input.pdf> <output.json> [dpi=180] [startPage=1] [endPage=0]
struct PageResult: Codable {
    let page: Int
    let text: String
    let charCount: Int
}

struct OcrOutput: Codable {
    let sourcePdf: String
    let pageCount: Int
    let dpi: Double
    let method: String
    let pages: [PageResult]
}

func renderPageToCGImage(_ page: PDFPage, dpi: CGFloat) -> CGImage? {
    let rect = page.bounds(for: .mediaBox)
    let scale = dpi / 72.0
    let width = max(1, Int(rect.width * scale))
    let height = max(1, Int(rect.height * scale))

    let colorSpace = CGColorSpaceCreateDeviceRGB()
    guard let ctx = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    ) else { return nil }

    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
    ctx.scaleBy(x: scale, y: scale)
    ctx.translateBy(x: -rect.origin.x, y: -rect.origin.y)
    page.draw(with: .mediaBox, to: ctx)
    return ctx.makeImage()
}

func ocrImage(_ cgImage: CGImage) -> String {
    let req = VNRecognizeTextRequest()
    req.revision = VNRecognizeTextRequestRevision3
    req.recognitionLevel = .accurate
    req.recognitionLanguages = ["ar-SA"]
    req.usesLanguageCorrection = true

    let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
    do {
        try handler.perform([req])
    } catch {
        return ""
    }

    let observations = req.results ?? []
    // Sort top-to-bottom (higher boundingBox.midY first), then right-to-left for same line (Arabic)
    let sorted = observations.sorted { a, b in
        let dy = a.boundingBox.midY - b.boundingBox.midY
        if abs(dy) > 0.012 {
            return a.boundingBox.midY > b.boundingBox.midY
        }
        return a.boundingBox.midX > b.boundingBox.midX
    }

    var lines: [String] = []
    for obs in sorted {
        if let str = obs.topCandidates(1).first?.string {
            let trimmed = str.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty {
                lines.append(trimmed)
            }
        }
    }
    return lines.joined(separator: "\n")
}

let args = CommandLine.arguments
if args.count < 3 {
    fputs("Usage: riwaq-ocr <input.pdf> <output.json> [dpi=180] [startPage=1] [endPage=0]\n", stderr)
    exit(1)
}

let pdfPath = args[1]
let outPath = args[2]
let dpi = args.count >= 4 ? (Double(args[3]) ?? 180.0) : 180.0
let startArg = args.count >= 5 ? (Int(args[4]) ?? 1) : 1
let endArg = args.count >= 6 ? (Int(args[5]) ?? 0) : 0

guard let doc = PDFDocument(url: URL(fileURLWithPath: pdfPath)) else {
    fputs("ERROR: Failed to open PDF at \(pdfPath)\n", stderr)
    exit(2)
}

let totalPages = doc.pageCount
let startIdx = max(0, startArg - 1)
let endIdx = endArg > 0 ? min(totalPages - 1, endArg - 1) : (totalPages - 1)
let count = max(0, endIdx - startIdx + 1)

// Note: PDFPage rendering is safest sequentially or with per-worker PDFDocument instances.
// Use a bounded pool of 4 worker threads, each opening its own PDFDocument handle.
var results = Array<PageResult?>(repeating: nil, count: count)
let lock = NSLock()
var completed = 0
let concurrency = 4
let group = DispatchGroup()
let queue = DispatchQueue(label: "riwaq.ocr.workers", attributes: .concurrent)

let chunkSize = max(1, (count + concurrency - 1) / concurrency)
let t0 = Date()

for workerId in 0..<concurrency {
    let localStart = workerId * chunkSize
    let localEnd = min(count, localStart + chunkSize)
    if localStart >= localEnd { continue }

    queue.async(group: group) {
        guard let workerDoc = PDFDocument(url: URL(fileURLWithPath: pdfPath)) else { return }
        for offset in localStart..<localEnd {
            autoreleasepool {
                let pageIdx = startIdx + offset
                var text = ""
                if let page = workerDoc.page(at: pageIdx),
                   let cgImg = renderPageToCGImage(page, dpi: CGFloat(dpi)) {
                    text = ocrImage(cgImg)
                }
                let res = PageResult(page: pageIdx + 1, text: text, charCount: text.count)
                lock.lock()
                results[offset] = res
                completed += 1
                if completed % 25 == 0 || completed == count {
                    let elapsed = String(format: "%.1f", Date().timeIntervalSince(t0))
                    fputs("  OCR progress: \(completed)/\(count) pages (\(elapsed)s)\n", stderr)
                }
                lock.unlock()
            }
        }
    }
}

group.wait()

let finalPages = results.compactMap { $0 }
let output = OcrOutput(
    sourcePdf: pdfPath,
    pageCount: totalPages,
    dpi: dpi,
    method: "apple-vision-rev3-ar-SA",
    pages: finalPages
)

let encoder = JSONEncoder()
encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
let jsonData = try encoder.encode(output)
try jsonData.write(to: URL(fileURLWithPath: outPath))

let totalElapsed = String(format: "%.1f", Date().timeIntervalSince(t0))
print("DONE: \(finalPages.count)/\(totalPages) pages -> \(outPath) in \(totalElapsed)s")
