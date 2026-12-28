// Signs, screens, writing on the walls: a drawing surface for the scene scripts, using Core Graphics and Core Text.
import AppKit
import CoreText

final class Canvas {
  let w: Int, h: Int, g: CGContext; private var font: CTFont = CTFontCreateWithName("AvenirNextCondensed-Bold" as CFString, 40, nil), align = "left", path = CGMutablePath(); static let space = CGColorSpace(name: CGColorSpace.sRGB)!
  init(_ w: Int, _ h: Int) { self.w = w; self.h = h; g = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: Canvas.space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!; g.translateBy(x: 0, y: CGFloat(h)); g.scaleBy(x: 1, y: -1) }
  private func colour(_ a: ArraySlice<Double>) -> CGColor { let q = Array(a); return CGColor(colorSpace: Canvas.space, components: [q[0], q[1], q[2], q[3]].map { CGFloat($0) })! }
  private func gradient(_ a: ArraySlice<Double>) { let q = Array(a), r = q[0] == 1; var co: [CGFloat] = [], lo: [CGFloat] = []; for i in stride(from: 7, to: q.count, by: 5) { lo.append(q[i]); co += q[(i + 1)...(i + 4)].map { CGFloat($0) } }; let gr = CGGradient(colorSpace: Canvas.space, colorComponents: co, locations: lo, count: lo.count)!, all: CGGradientDrawingOptions = [.drawsBeforeStartLocation, .drawsAfterEndLocation]
    if r { g.drawRadialGradient(gr, startCenter: CGPoint(x: q[1], y: q[2]), startRadius: q[3], endCenter: CGPoint(x: q[4], y: q[5]), endRadius: q[6], options: all) } else { g.drawLinearGradient(gr, start: CGPoint(x: q[1], y: q[2]), end: CGPoint(x: q[4], y: q[5]), options: all) } }
  func ink(_ op: String, _ a: [Double], _ s: String) {
    switch op {
    case "rect": g.setFillColor(colour(a[4...])); g.fill(CGRect(x: a[0], y: a[1], width: a[2], height: a[3]))
    case "rectGrad": g.saveGState(); g.clip(to: CGRect(x: a[0], y: a[1], width: a[2], height: a[3])); gradient(a[4...]); g.restoreGState()
    case "fill": g.setFillColor(colour(a[0...])); g.addPath(path); g.fillPath()
    case "fillGrad": g.saveGState(); g.addPath(path); g.clip(); gradient(a[0...]); g.restoreGState()
    case "stroke": g.setStrokeColor(colour(a[0...])); g.addPath(path); g.strokePath()
    case "begin": path = CGMutablePath()
    case "path": var t = CGAffineTransform.identity; switch Int(a[0]) {
      case 0: path.move(to: CGPoint(x: a[1], y: a[2])); case 1: path.addLine(to: CGPoint(x: a[1], y: a[2])); case 2: path.addQuadCurve(to: CGPoint(x: a[3], y: a[4]), control: CGPoint(x: a[1], y: a[2]))
      case 3: t = t.translatedBy(x: a[1], y: a[2]).rotated(by: a[5]); path.addEllipse(in: CGRect(x: -a[3], y: -a[4], width: a[3] * 2, height: a[4] * 2), transform: t)
      case 4: path.addRect(CGRect(x: a[1], y: a[2], width: a[3], height: a[4])); default: path.addRoundedRect(in: CGRect(x: a[1], y: a[2], width: a[3], height: a[4]), cornerWidth: min(a[5], a[3] / 2, a[4] / 2), cornerHeight: min(a[5], a[3] / 2, a[4] / 2)) }
    case "lw": g.setLineWidth(a[0]); case "alpha": g.setAlpha(a[0]); case "align": align = s
    case "font": let px = Double(s.split(separator: " ").first { $0.hasSuffix("px") }?.dropLast(2) ?? "20") ?? 20; if s.contains("Bradley") { var t = CGAffineTransform(a: 1, b: 0, c: 0.2, d: 1, tx: 0, ty: 0); font = CTFontCreateWithName("BradleyHandITCTT-Bold" as CFString, px, &t) } else { font = CTFontCreateWithName("ArialNarrow-Bold" as CFString, px, nil) }
    case "text": let l = CTLineCreateWithAttributedString(NSAttributedString(string: s, attributes: [NSAttributedString.Key(kCTFontAttributeName as String): font, NSAttributedString.Key(kCTForegroundColorAttributeName as String): colour(a[2...])])), wd = CTLineGetTypographicBounds(l, nil, nil, nil); g.saveGState(); g.translateBy(x: a[0] - (align == "center" ? wd / 2 : 0), y: a[1]); g.scaleBy(x: 1, y: -1); g.textMatrix = .identity; g.textPosition = .zero; CTLineDraw(l, g); g.restoreGState()
    case "save": g.saveGState(); case "restore": g.restoreGState(); case "move": g.translateBy(x: a[0], y: a[1]); case "turn": g.rotate(by: a[0]); case "shear": g.concatenate(CGAffineTransform(a: a[0], b: a[1], c: a[2], d: a[3], tx: a[4], ty: a[5]))
    default: break }
  }
  // bottom row first, colour not multiplied by alpha
  func pixels() -> [UInt8] { let p = g.data!.assumingMemoryBound(to: UInt8.self); var o = [UInt8](repeating: 0, count: w * h * 4); for y in 0..<h { let s = p + y * w * 4, d = (h - 1 - y) * w * 4; for x in 0..<w { let a = Int(s[x * 4 + 3]); if a > 0 { for k in 0..<3 { o[d + x * 4 + k] = UInt8(min(255, (Int(s[x * 4 + k]) * 255 + a / 2) / a)) } }; o[d + x * 4 + 3] = UInt8(a) } }; return o }
}
