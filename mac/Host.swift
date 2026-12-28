// Runs the game's rules and scenes with the script engine built into macOS, and connects them to Metal, sound and the windows.
import AppKit
import JavaScriptCore
import Compression

final class Host {
  let js = JSContext()!, gfx: Renderer, sound: Sound, pad = Pad(); var canvases: [Canvas] = [], bodies: UnsafeMutablePointer<UInt8>!, bodyBytes = 0; private var tick: JSValue!, act: JSValue!
  var view = (1280.0, 800.0, 2.0), ui: (String, Data) -> Void = { _, _ in }, toast: (String, String) -> Void = { _, _ in }, playing: (Bool) -> Void = { _ in }, applied: (Data) -> Void = { _ in }; private(set) var problem: String?; let store: URL, res: URL; var log: (String) -> Void = { NSLog("%@", $0) }; private var dirty: String?

  init?(res: URL, store: URL) {
    guard let g = Renderer() else { return nil }; gfx = g; sound = Sound(); self.res = res; self.store = store
    js.exceptionHandler = { [weak self] _, e in let t = (e?.toString() ?? "unknown") + "\n" + (e?.objectForKeyedSubscript("stack")?.toString() ?? ""); self?.problem = t; self?.log("Script problem: " + t) }
  }
  private func bytes(_ v: JSValue) -> (UnsafeMutableRawPointer, Int) { let c = js.jsGlobalContextRef, o = JSValueToObject(c, v.jsValueRef, nil); return (JSObjectGetTypedArrayBytesPtr(c, o, nil)!, JSObjectGetTypedArrayByteLength(c, o, nil)) }

  // slow parts that do not need the main thread: shaders and the 12 MB of sculpted bodies
  func prepare() throws {
    try gfx.build(String(contentsOf: res.appendingPathComponent("Shaders.metal"), encoding: .utf8))
    let packed = try Data(contentsOf: res.appendingPathComponent("bodies.bin")), size = Int(packed.suffix(4).withUnsafeBytes { $0.loadUnaligned(as: UInt32.self) }); bodies = .allocate(capacity: size) // a gzip file: 10 byte header, deflate, 8 byte trailer
    bodyBytes = packed.withUnsafeBytes { p in compression_decode_buffer(bodies, size, p.baseAddress!.assumingMemoryBound(to: UInt8.self) + 10, packed.count - 18, nil, COMPRESSION_ZLIB) }; if bodyBytes != size { throw NSError(domain: "Capacity", code: 1, userInfo: [NSLocalizedDescriptionKey: "The monsters did not unpack."]) }
  }
  func connect() {
    let n = JSValue(newObjectIn: js)!, g = gfx, s = sound; func add(_ k: String, _ f: Any) { n.setObject(f, forKeyedSubscript: k as NSString) }
    add("now", { () -> Double in CACurrentMediaTime() * 1000 } as @convention(block) () -> Double)
    add("log", { [weak self] t in self?.log(t) } as @convention(block) (String) -> Void)
    add("mesh", { [unowned self] v, i in let a = bytes(v), b = bytes(i); return g.mesh(a.0, a.1, b.0, b.1 / 4) } as @convention(block) (JSValue, JSValue) -> Int)
    add("freeMesh", { g.freeMesh($0) } as @convention(block) (Int) -> Void); add("freeTex", { g.freeTex($0) } as @convention(block) (Int) -> Void)
    add("sculpt", { [unowned self] a in let q = a.map { Float($0) }, r = g.sculpt(bodies, Int(a[2]), Int(a[0]), Int(a[1]), [q[3], q[4], q[5], 0], [q[6], q[7], q[8], 0]); return [r.0, r.1] } as @convention(block) ([Double]) -> [Int])
    add("canvas", { [unowned self] w, h in canvases.append(Canvas(w, h)); return canvases.count - 1 } as @convention(block) (Int, Int) -> Int)
    add("ink", { [unowned self] id, op, a, t in canvases[id].ink(op, a, t) } as @convention(block) (Int, String, [Double], String) -> Void)
    add("picture", { [unowned self] id, clamp, into in let c = canvases[id]; return g.picture(c.pixels(), c.w, c.h, clamp: clamp, into: into) } as @convention(block) (Int, Bool, Int) -> Int)
    add("solid", { g.solidTex($0) } as @convention(block) ([Double]) -> Int)
    add("bake", { id, w, deep, raw in let r = g.bake(id, w, Float(deep), raw: raw); return [r.0, r.1] } as @convention(block) (Int, Int, Double, Bool) -> [Int])
    add("play", { g.play($0, detail: $1) } as @convention(block) (Int, Int) -> Void); add("shadows", { g.shadows($0) } as @convention(block) (Int) -> Void); add("gpu", { g.gpu } as @convention(block) () -> Double)
    add("faults", { g.last?.waitUntilCompleted(); return g.faults } as @convention(block) () -> Int)
    add("size", { [unowned self] in [view.0, view.1, view.2] } as @convention(block) () -> [Double])
    add("best", { let d = g.dev; return !d.supportsFamily(.apple7) ? "medium" : d.supportsFamily(.apple9) && d.recommendedMaxWorkingSetSize > 14_000_000_000 ? "ultra" : "high" } as @convention(block) () -> String)
    add("clock", { s.clock } as @convention(block) () -> Double); add("tone", { s.tone($0) } as @convention(block) ([Double]) -> Void); add("noise", { s.burst($0) } as @convention(block) ([Double]) -> Void); add("piano", { s.piano($0) } as @convention(block) ([Double]) -> Void); add("volume", { s.set(0, Float($0)) } as @convention(block) (Double) -> Void); add("duck", { s.set(6, $0 ? 0.25 : 1) } as @convention(block) (Bool) -> Void)
    add("mood", { a, b, c, d, e in for (i, v) in [a, b, c, d, e].enumerated() { s.set(i + 1, Float(v)) } } as @convention(block) (Double, Double, Double, Double, Double) -> Void)
    add("load", { [unowned self] in (try? String(contentsOf: store, encoding: .utf8)) ?? "" } as @convention(block) () -> String); add("save", { [unowned self] t in dirty = t } as @convention(block) (String) -> Void)
    add("ui", { [unowned self] k, t in ui(k, Data(t.utf8)) } as @convention(block) (String, String) -> Void); add("toast", { [unowned self] a, b in toast(a, b) } as @convention(block) (String, String) -> Void); add("playing", { [unowned self] v in playing(v) } as @convention(block) (Bool) -> Void); add("apply", { [unowned self] t in applied(Data(t.utf8)) } as @convention(block) (String) -> Void)
    add("rumble", { [unowned self] p, t in pad.shake(p, t) } as @convention(block) (Double, Double) -> Void); add("copy", { t in NSPasteboard.general.clearContents(); NSPasteboard.general.setString(t, forType: .string) } as @convention(block) (String) -> Void)
    js.setObject(n, forKeyedSubscript: "N" as NSString)
    let c = js.jsGlobalContextRef, a = JSObjectMakeTypedArrayWithBytesNoCopy(c, kJSTypedArrayTypeFloat32Array, gfx.orders, gfx.room * 4, { _, _ in }, nil, nil); js.setObject(JSValue(jsValueRef: a, in: js), forKeyedSubscript: "ORDERS" as NSString)
    for f in ["before", "maths", "bodies", "draw", "art", "actors", "world", "sound", "data", "game", "shell"] { let u = res.appendingPathComponent("scripts/\(f).js"); js.evaluateScript(try? String(contentsOf: u, encoding: .utf8), withSourceURL: u) }
    tick = js.evaluateScript("CAP.tick"); act = js.evaluateScript("(k, a) => CAP.DO[k](a)")
  }
  var steps: Int { Int(js.evaluateScript("CAP.start.length").toInt32()) }
  func step(_ i: Int) { js.evaluateScript("CAP.start[\(i)][1]()") }
  func frame(_ dt: Double, _ budget: Double) { tick.call(withArguments: [dt, budget]) }
  @discardableResult func send(_ k: String, _ a: Any = NSNull()) -> Bool { act.call(withArguments: [k, a])?.toBool() ?? false }
  // progress is written to disk away from the frame that caused it
  func flush(wait: Bool = false) { guard let t = dirty else { return }; dirty = nil; let u = store; let w = { try? FileManager.default.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true); try? Data(t.utf8).write(to: u, options: .atomic) }; if wait { w() } else { Host.disk.async { w() } } }
  static let disk = DispatchQueue(label: "capacity.save")
}
