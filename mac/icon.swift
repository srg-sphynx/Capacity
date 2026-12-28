// swift icon.swift out.png   draws the 1024 px app icon: lift doors not quite closed on something too tall
import AppKit
let S = 1024, cs = CGColorSpace(name: CGColorSpace.sRGB)!
let c = CGContext(data: nil, width: S, height: S, bitsPerComponent: 8, bytesPerRow: 0, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
func rgb(_ r: Double, _ g: Double, _ b: Double, _ a: Double = 1) -> CGColor { CGColor(colorSpace: cs, components: [r, g, b, a])! }
func grad(_ a: [CGColor], _ l: [CGFloat]) -> CGGradient { CGGradient(colorsSpace: cs, colors: a as CFArray, locations: l)! }
let tile = CGRect(x: 100, y: 100, width: 824, height: 824), shape = CGPath(roundedRect: tile, cornerWidth: 186, cornerHeight: 186, transform: nil)
c.saveGState(); c.setShadow(offset: CGSize(width: 0, height: -12), blur: 28, color: rgb(0, 0, 0, 0.45)); c.addPath(shape); c.setFillColor(rgb(0.05, 0.08, 0.07)); c.fillPath(); c.restoreGState()
c.saveGState(); c.addPath(shape); c.clip()
// the corridor behind the doors
let L: CGFloat = 356, R: CGFloat = 668
c.saveGState(); c.clip(to: CGRect(x: L, y: 100, width: R - L, height: 824))
c.drawLinearGradient(grad([rgb(0.98, 0.80, 0.46), rgb(0.80, 0.46, 0.16), rgb(0.30, 0.11, 0.05)], [0, 0.5, 1]), start: CGPoint(x: 0, y: 924), end: CGPoint(x: 0, y: 100), options: [])
c.drawRadialGradient(grad([rgb(1, 0.96, 0.80), rgb(1, 0.85, 0.5, 0)], [0, 1]), startCenter: CGPoint(x: 512, y: 740), startRadius: 0, endCenter: CGPoint(x: 512, y: 740), endRadius: 330, options: [])
// the figure
c.setFillColor(rgb(0.015, 0.015, 0.02)); c.setStrokeColor(rgb(0.015, 0.015, 0.02)); c.setLineCap(.round); c.setLineJoin(.round)
c.fillEllipse(in: CGRect(x: 458, y: 692, width: 108, height: 150))
c.fill(CGRect(x: 490, y: 640, width: 44, height: 80))
let b = CGMutablePath(); b.move(to: CGPoint(x: 408, y: 640)); b.addQuadCurve(to: CGPoint(x: 616, y: 640), control: CGPoint(x: 512, y: 700)); b.addLine(to: CGPoint(x: 566, y: 400)); b.addLine(to: CGPoint(x: 574, y: 90)); b.addLine(to: CGPoint(x: 526, y: 90)); b.addLine(to: CGPoint(x: 512, y: 370)); b.addLine(to: CGPoint(x: 498, y: 90)); b.addLine(to: CGPoint(x: 450, y: 90)); b.addLine(to: CGPoint(x: 458, y: 400)); b.closeSubpath(); c.addPath(b); c.fillPath()
for s: CGFloat in [-1, 1] { let p = CGMutablePath(); p.move(to: CGPoint(x: 512 + s * 92, y: 640)); p.addLine(to: CGPoint(x: 512 + s * 112, y: 430)); p.addLine(to: CGPoint(x: 512 + s * 96, y: 236)); c.setLineWidth(32); c.addPath(p); c.strokePath()
  for i in 0..<3 { c.setLineWidth(9); c.move(to: CGPoint(x: 512 + s * 96, y: 236)); c.addLine(to: CGPoint(x: 512 + s * (78 + CGFloat(i) * 17), y: 158)); c.strokePath() } }
for x: CGFloat in [489, 535] { c.drawRadialGradient(grad([rgb(1, 1, 1), rgb(1, 1, 1), rgb(1, 1, 1, 0)], [0, 0.45, 1]), startCenter: CGPoint(x: x, y: 772), startRadius: 0, endCenter: CGPoint(x: x, y: 772), endRadius: 17, options: []) }
c.restoreGState()
// doors
for (x0, x1, edge) in [(CGFloat(100), L, L), (R, CGFloat(924), R)] {
  c.saveGState(); c.clip(to: CGRect(x: x0, y: 100, width: x1 - x0, height: 824)); let far = edge == L ? x0 : x1
  c.drawLinearGradient(grad([rgb(0.30, 0.42, 0.36), rgb(0.13, 0.21, 0.18), rgb(0.05, 0.09, 0.08)], [0, 0.25, 1]), start: CGPoint(x: edge, y: 0), end: CGPoint(x: far, y: 0), options: [])
  c.drawLinearGradient(grad([rgb(0, 0, 0, 0), rgb(0, 0, 0, 0.45)], [0.35, 1]), start: CGPoint(x: 0, y: 924), end: CGPoint(x: 0, y: 100), options: [])
  c.setFillColor(rgb(0.95, 0.74, 0.36)); c.fill(CGRect(x: edge == L ? edge - 12 : edge, y: 100, width: 12, height: 824)); c.restoreGState() }
c.addPath(shape); c.setStrokeColor(rgb(1, 1, 1, 0.14)); c.setLineWidth(5); c.strokePath(); c.restoreGState()
let rep = NSBitmapImageRep(cgImage: c.makeImage()!); try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
