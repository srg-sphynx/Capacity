// Starts the game. With -D CHECK this builds the test tool instead.
import AppKit
import SwiftUI
import Metal
import QuartzCore

#if CHECK
// check <script.js> [width height]: runs the whole game without a window. The script can call SHOT(file), SOUND(file, seconds) and HUD().
import AVFoundation
let args = CommandLine.arguments, here = URL(fileURLWithPath: args[0]).deletingLastPathComponent(), app = NSApplication.shared; app.setActivationPolicy(.prohibited)
let W = args.count > 3 ? Int(args[2])! : 1280, H = args.count > 3 ? Int(args[3])! : 800, h = Host(res: here.appendingPathComponent("Resources"), store: here.appendingPathComponent("save-\(getpid()).json"))!, model = Model()
h.log = { print($0) }; h.view = (Double(W), Double(H), 1); h.ui = { model.take($0, $1) }; h.toast = { a, b in print("TOAST \(a): \(b)") }; let q = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba16Float, width: W, height: H, mipmapped: false); q.usage = [.renderTarget, .shaderRead]; q.storageMode = .shared; h.gfx.shot = h.gfx.dev.makeTexture(descriptor: q)!
let t0 = CACurrentMediaTime(); try h.prepare(); print(String(format: "shaders and bodies %.2f s", CACurrentMediaTime() - t0)); h.connect()
func grab() -> CGImage { h.gfx.last?.waitUntilCompleted(); var p = [Float16](repeating: 0, count: W * H * 4), b = [UInt8](repeating: 255, count: W * H * 4), top: Float16 = 0; h.gfx.shot!.getBytes(&p, bytesPerRow: W * 8, from: MTLRegionMake2D(0, 0, W, H), mipmapLevel: 0); for i in 0..<(W * H * 4) where i & 3 != 3 { let v = p[i]; if v > top { top = v }; b[i] = UInt8(max(0, min(255, v.isNaN ? 255 : v * 255))) }; print("brightest", top); return CGContext(data: &b, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!.makeImage()! }
func save(_ i: CGImage, _ f: String) { try? NSBitmapImageRep(cgImage: i).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: f)) }
let panel = NSWindow(contentRect: NSRect(x: -9000, y: -9000, width: W, height: H), styleMask: [.borderless], backing: .buffered, defer: false)
func layered(_ base: CGImage?, _ v: NSView) -> CGImage { panel.contentView = v; v.frame = NSRect(x: 0, y: 0, width: W, height: H); RunLoop.main.run(until: Date() + 0.25); v.layoutSubtreeIfNeeded(); let r = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: W, pixelsHigh: H, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!; r.size = v.frame.size; v.cacheDisplay(in: v.bounds, to: r); let g = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!, b = CGRect(x: 0, y: 0, width: W, height: H); if let base { g.draw(base, in: b) }; g.draw(r.cgImage!, in: b); return g.makeImage()! }
h.js.setObject({ (f: String) in save(grab(), f) } as @convention(block) (String) -> Void, forKeyedSubscript: "SHOT" as NSString)
h.js.setObject({ (f: String) in save(layered(grab(), NSHostingView(rootView: Root(m: model))), f) } as @convention(block) (String) -> Void, forKeyedSubscript: "SHOTUI" as NSString)
h.js.setObject({ (f: String) in save(layered(nil, NSHostingView(rootView: SettingsView(m: model))), f) } as @convention(block) (String) -> Void, forKeyedSubscript: "SHOTSET" as NSString)
h.js.setObject({ () -> [String: Any] in ["gpu": h.gfx.gpu * 1000, "draws": h.gfx.draws, "tris": h.gfx.tris, "mb": h.gfx.memory] } as @convention(block) () -> [String: Any], forKeyedSubscript: "STAT" as NSString)
h.js.setObject({ (f: String, sec: Double) -> [Double] in // render sound straight to a file and measure it
  let n = Int(sec * 48000), F = AVAudioFormat(standardFormatWithSampleRate: 48000, channels: 2)!, b = AVAudioPCMBuffer(pcmFormat: F, frameCapacity: AVAudioFrameCount(n))!; b.frameLength = AVAudioFrameCount(n); h.sound.pull(n, b.floatChannelData![0], b.floatChannelData![1]); var pk: Float = 0, s: Float = 0, bad = 0; for i in 0..<n { let v = b.floatChannelData![0][i]; if !v.isFinite { bad += 1 }; pk = max(pk, abs(v)); s += v * v }; if !f.isEmpty { try? AVAudioFile(forWriting: URL(fileURLWithPath: f), settings: F.settings).write(from: b) }; return [Double(pk), Double(sqrt(s / Float(n))), Double(bad)] } as @convention(block) (String, Double) -> [Double], forKeyedSubscript: "SOUND" as NSString)
for i in 0..<h.steps { let t = CACurrentMediaTime(); h.step(i); print("step", i, String(format: "%.2f s", CACurrentMediaTime() - t)) }
if let r = h.js.evaluateScript(try String(contentsOfFile: args[1], encoding: .utf8)), !r.isUndefined { print(r.toString()!) }; h.gfx.last?.waitUntilCompleted(); h.flush(wait: true); print("faults", h.gfx.faults, h.problem == nil ? "no script problems" : "SCRIPT PROBLEM"); exit(h.problem == nil ? 0 : 1)
#else
let app = NSApplication.shared, delegate = AppDelegate(); app.delegate = delegate; app.setActivationPolicy(.regular); app.run()
#endif
