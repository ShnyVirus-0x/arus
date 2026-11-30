import ExpoModulesCore
import PDFKit
import UIKit
import Vision

/// Modul native Arus: OCR dengan Apple Vision dan ekstraksi teks PDF dengan PDFKit.
/// Semua pemrosesan terjadi di perangkat; tidak ada data yang dikirim ke jaringan.
public class ArusNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ArusNative")

    // Mengembalikan baris teks + kotak posisinya (piksel, origin kiri-atas) agar JS bisa
    // menggabungkan kolom kiri ("TOTAL") dan kanan ("74.300") menjadi satu baris.
    AsyncFunction("recognizeText") { (uri: URL, promise: Promise) in
      guard let image = UIImage(contentsOfFile: uri.path), let cgImage = image.cgImage else {
        promise.reject(ImageUnreadableException())
        return
      }

      let request = VNRecognizeTextRequest { request, error in
        if let error {
          promise.reject(RecognitionFailedException(error.localizedDescription))
          return
        }
        let width = Double(cgImage.width)
        let height = Double(cgImage.height)
        let observations = (request.results as? [VNRecognizedTextObservation]) ?? []
        let lines: [[String: Any]] = observations.compactMap { obs in
          guard let candidate = obs.topCandidates(1).first else { return nil }
          let box = obs.boundingBox // ternormalisasi, origin kiri-BAWAH
          return [
            "text": candidate.string,
            "confidence": Double(candidate.confidence),
            "left": box.minX * width,
            "top": (1 - box.maxY) * height,
            "width": box.width * width,
            "height": box.height * height,
          ]
        }
        promise.resolve(lines)
      }
      request.recognitionLevel = .accurate
      // Koreksi bahasa bisa "membetulkan" angka/nama toko menjadi kata lain; untuk struk lebih aman mati.
      request.usesLanguageCorrection = false
      let wanted = ["id-ID", "en-US"]
      if let supported = try? request.supportedRecognitionLanguages() {
        let usable = wanted.filter { supported.contains($0) }
        if !usable.isEmpty { request.recognitionLanguages = usable }
      }

      let handler = VNImageRequestHandler(cgImage: cgImage, orientation: Self.orientation(of: image), options: [:])
      do {
        try handler.perform([request])
      } catch {
        promise.reject(RecognitionFailedException(error.localizedDescription))
      }
    }
    .runOnQueue(.global(qos: .userInitiated))

    // Teks PDF per baris visual. PDF terkunci: kembalikan locked=true agar JS meminta password.
    AsyncFunction("extractPdfText") { (uri: URL, password: String?, promise: Promise) in
      guard let document = PDFDocument(url: uri) else {
        promise.reject(PdfUnreadableException())
        return
      }
      if document.isLocked {
        guard let password, document.unlock(withPassword: password) else {
          promise.resolve(["locked": true, "wrongPassword": password != nil, "text": "", "pageCount": document.pageCount])
          return
        }
      }

      var lines: [String] = []
      for index in 0..<document.pageCount {
        guard let page = document.page(at: index) else { continue }
        let byLine = page.selection(for: page.bounds(for: .mediaBox))?.selectionsByLine() ?? []
        let pageLines = byLine.compactMap { $0.string?.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        if pageLines.isEmpty, let text = page.string {
          lines.append(contentsOf: text.components(separatedBy: .newlines))
        } else {
          lines.append(contentsOf: pageLines)
        }
      }
      promise.resolve(["locked": false, "wrongPassword": false, "text": lines.joined(separator: "\n"), "pageCount": document.pageCount])
    }
    .runOnQueue(.global(qos: .userInitiated))
  }

  private static func orientation(of image: UIImage) -> CGImagePropertyOrientation {
    switch image.imageOrientation {
    case .up: return .up
    case .down: return .down
    case .left: return .left
    case .right: return .right
    case .upMirrored: return .upMirrored
    case .downMirrored: return .downMirrored
    case .leftMirrored: return .leftMirrored
    case .rightMirrored: return .rightMirrored
    @unknown default: return .up
    }
  }
}

internal final class ImageUnreadableException: Exception {
  override var reason: String { "Gambar tidak bisa dibuka." }
}

internal final class PdfUnreadableException: Exception {
  override var reason: String { "File PDF tidak bisa dibuka atau rusak." }
}

internal final class RecognitionFailedException: GenericException<String> {
  override var reason: String { "Pengenalan teks gagal: \(param)" }
}
