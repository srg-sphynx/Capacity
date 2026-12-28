// The Mac app: window, menu bar, keyboard, frame timing.
import AppKit
import SwiftUI
import Metal
import QuartzCore

func keyFor(_ e: NSEvent) -> String { switch e.keyCode { case 49: return "space"; case 36, 76: return "return"; case 53: return "escape"; case 123: return "left"; case 124: return "right"; case 125: return "down"; case 126: return "up"; case 48: return "tab"; case 51: return "delete"; default: return (e.charactersIgnoringModifiers ?? "").lowercased() } }

final class GameView: NSView {
  let metal = CAMetalLayer(); override var acceptsFirstResponder: Bool { true }
  init(_ d: MTLDevice) { super.init(frame: .zero); wantsLayer = true; metal.device = d; metal.pixelFormat = .rgba16Float; metal.colorspace = CGColorSpace(name: CGColorSpace.extendedSRGB); metal.framebufferOnly = true; metal.maximumDrawableCount = 3; metal.isOpaque = true; metal.backgroundColor = .black }
  required init?(coder: NSCoder) { nil }
  override func makeBackingLayer() -> CALayer { metal }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, NSMenuItemValidation {
  let model = Model(); var host: Host!, window: NSWindow!, view: GameView!, link: CADisplayLink?, options: NSWindow?, last = 0.0, ready = false, act: NSObjectProtocol?, idle = 0.0, saveT = 0.0, peak = 1.0, budget = 1 / 60.0, drawn = 0
  // open Capacity.app --args --report FILE writes frame times once a second, and keeps drawing while covered
  let report = CommandLine.arguments.firstIndex(of: "--report").flatMap { CommandLine.arguments.indices.contains($0 + 1) ? CommandLine.arguments[$0 + 1] : nil }; var gaps: [Double] = [], work = 0.0

  func applicationDidFinishLaunching(_ n: Notification) {
    let store = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Capacity/save.json"); host = Host(res: Bundle.main.resourceURL!, store: store); menus()
    window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 800), styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
    window.title = "Capacity"; window.titlebarAppearsTransparent = true; window.titleVisibility = .hidden; window.backgroundColor = .black; window.contentMinSize = NSSize(width: 900, height: 600); window.collectionBehavior = [.fullScreenPrimary]; window.appearance = NSAppearance(named: .darkAqua); window.isReleasedWhenClosed = false; window.delegate = self; window.acceptsMouseMovedEvents = true
    let box = NSView(frame: window.contentLayoutRect), over = NSHostingView(rootView: Root(m: model)); if let h = host { view = GameView(h.gfx.dev); box.addSubview(view); h.gfx.layer = view.metal }; box.addSubview(over); for v in box.subviews { v.frame = box.bounds; v.autoresizingMask = [.width, .height] }; window.contentView = box
    window.center(); window.setFrameAutosaveName("game"); window.makeKeyAndOrderFront(nil); NSApp.activate()
    guard host != nil else { model.trouble = "This Mac has no graphics chip that Metal can use."; return }
    host.ui = { [model] k, d in model.take(k, d) }; host.toast = { [model] a, b in model.pop(a, b) }; host.applied = { [weak self] d in self?.apply(d) }; model.send = { [weak self] k, a in guard let s = self, s.ready else { return }; s.host.send(k, a) }
    host.playing = { [weak self] on in guard let s = self else { return }; if on, s.act == nil { s.act = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleDisplaySleepDisabled], reason: "Playing") } else if !on, let a = s.act { ProcessInfo.processInfo.endActivity(a); s.act = nil } }
    DispatchQueue.global(qos: .userInitiated).async { [self] in do { try host.prepare(); DispatchQueue.main.async { self.model.progress = 0.35; self.host.connect(); self.load(0) } } catch { DispatchQueue.main.async { self.model.trouble = error.localizedDescription } } }
  }
  private func load(_ i: Int) { if let p = host.problem { model.trouble = p; return }; if i == host.steps { begin(); return }; model.progress = 0.35 + 0.65 * Double(i) / Double(host.steps); DispatchQueue.main.asyncAfter(deadline: .now() + 0.02) { [self] in host.step(i); load(i + 1) } }
  private func begin() {
    ready = true; host.sound.start(); let p = host.pad; p.changed = { [model] n in model.pad = n }; p.send = { [weak self] b, on in guard let s = self, NSApp.isActive else { return }; s.host.send("pad", [b, on]) }; p.look = { [weak self] x, y in self?.host.send("look", [x, y]) }; p.start()
    NSEvent.addLocalMonitorForEvents(matching: [.keyDown, .keyUp, .mouseMoved, .leftMouseDragged]) { [weak self] e in self?.input(e) ?? e }
    link = view.displayLink(target: self, selector: #selector(tick)); rate(model.set.fps); link!.add(to: .main, forMode: .common)
  }
  private func rate(_ f: Double) { let top = Double(window.screen?.maximumFramesPerSecond ?? 60), v = min(f, top); budget = 1 / v; link?.preferredFrameRateRange = CAFrameRateRange(minimum: Float(min(60, v)), maximum: Float(v), preferred: Float(v)) }
  private func apply(_ d: Data) { guard let s = try? JSONDecoder().decode(SetupIn.self, from: d) else { return }; view.metal.wantsExtendedDynamicRangeContent = s.hdr; host.pad.rumble = s.rumble; rate(s.fps) }
  struct SetupIn: Decodable { var hdr: Bool, rumble: Bool, fps: Double }

  @objc func tick(_ l: CADisplayLink) {
    let t = l.timestamp, dt = last == 0 ? 1 / 60 : t - last; last = t; guard drawn < 3 || report != nil || (window.occlusionState.contains(.visible) && !window.isMiniaturized) else { return }; drawn += 1; let c0 = CACurrentMediaTime()
    // how much brighter than white this screen can go at this moment
    let sc = window.screen, can = sc?.maximumPotentialExtendedDynamicRangeColorComponentValue ?? 1; if model.hdrOK != (can > 1.01) { model.hdrOK = can > 1.01 }; let room = model.set.hdr ? min(4.5, max(1, sc?.maximumExtendedDynamicRangeColorComponentValue ?? 1)) : 1; if abs(room - peak) > 0.01 { peak += (room - peak) * min(1, dt * 3); host.js.evaluateScript("CAP.setPeak(\(peak))") }
    host.view = (Double(view.bounds.width), Double(view.bounds.height), Double(window.backingScaleFactor)); host.frame(dt, budget); if report != nil { note(dt, CACurrentMediaTime() - c0) }
    if let p = host.problem, model.trouble == nil { ready = false; link?.invalidate(); model.trouble = p; model.screen = "load"; return }
    idle += dt; if idle > 2.5, model.screen == "play", window.isKeyWindow { NSCursor.setHiddenUntilMouseMoves(true); idle = 0 }; saveT += dt; if saveT > 1 { saveT = 0; host.flush() }
  }
  private func note(_ dt: Double, _ w: Double) {
    gaps.append(dt); work = max(work, w); guard gaps.reduce(0, +) >= 1, let f = report else { return }; let n = Double(gaps.count), late = gaps.filter { $0 > budget * 1.5 }.count
    let line = String(format: "%@ %.0f fps, longest gap %.0f ms, late %d, script and drawing orders up to %.1f ms, gpu %.1f ms, %@, brightest %.2f, visible %@, %d MB\n", model.screen, n / gaps.reduce(0, +), gaps.max()! * 1000, late, work * 1000, host.gfx.gpu * 1000, host.js.evaluateScript("CAP.R.q.mode+' '+CAP.R.scr.w+'x'+CAP.R.scr.h")?.toString() ?? "", peak, window.occlusionState.contains(.visible) ? "yes" : "no", host.gfx.memory); gaps = []; work = 0
    if let h = FileHandle(forWritingAtPath: f) { h.seekToEndOfFile(); h.write(Data(line.utf8)); try? h.close() } else { try? line.write(toFile: f, atomically: false, encoding: .utf8) } }
  private func input(_ e: NSEvent) -> NSEvent? {
    if e.type == .mouseMoved || e.type == .leftMouseDragged { idle = 0; if e.window === window { let b = view.bounds, p = e.locationInWindow; host.send("look", [max(-1, min(1, (p.x / b.width - 0.5) * 2)), max(-1, min(1, (p.y / b.height - 0.5) * 2))]) }; return e }
    if e.modifierFlags.contains(.command) || e.modifierFlags.contains(.control) { return e }; let k = keyFor(e); if let w = KeyCatcher.want, e.type == .keyDown { KeyCatcher.want = nil; if k != "escape", !k.isEmpty { w(k) } else { model.send("set", ["calm", model.set.calm]) }; return nil }
    guard e.window === window, ready else { return e }; return host.send("key", [k, e.type == .keyDown, e.type == .keyDown && e.isARepeat]) || model.screen == "play" ? nil : e
  }

  func applicationDidResignActive(_ n: Notification) { if ready { host.send("pause"); host.flush() } }
  func windowDidMiniaturize(_ n: Notification) { if ready { host.send("pause") } }
  func windowDidChangeScreen(_ n: Notification) { rate(model.set.fps) }
  func windowWillClose(_ n: Notification) { if n.object as? NSWindow === window { NSApp.terminate(nil) } }
  func applicationWillTerminate(_ n: Notification) { host?.flush(wait: true); Host.disk.sync { } }
  func applicationSupportsSecureRestorableState(_ a: NSApplication) -> Bool { true }

  @objc func showSettings() { if ready, model.screen == "play" { host.send("pause") }; if options == nil { let w = NSWindow(contentViewController: NSHostingController(rootView: SettingsView(m: model))); w.title = "Settings"; w.styleMask = [.titled, .closable]; w.isReleasedWhenClosed = false; w.appearance = NSAppearance(named: .darkAqua); w.collectionBehavior = [.fullScreenAuxiliary]; w.center(); options = w }; options!.makeKeyAndOrderFront(nil) }
  @objc func doPause() { model.send("toggle", NSNull()) }; @objc func doRestart() { model.send("restart", NSNull()) }; @objc func doLeave() { model.send("title", NSNull()) }
  @objc func doNotes() { model.send("notes", "notes") }; @objc func doFeats() { model.send("notes", "feats") }; @objc func doStats() { model.send("notes", "stats") }; @objc func doStart() { model.send("ride", NSNull()) }
  @objc func doGuide() { model.send("guide", NSNull()) }; @objc func doHint() { model.send("hint", NSNull()) }
  @objc func doMute() { model.send("set", ["sound", !model.set.sound]) }
  func validateMenuItem(_ i: NSMenuItem) -> Bool { let s = model.screen; switch i.action { case #selector(doPause): i.title = s == "pause" ? "Carry On" : "Pause"; return s == "play" || s == "pause"; case #selector(doRestart), #selector(doLeave): return ["play", "pause", "end", "brief"].contains(s); case #selector(doStart), #selector(doNotes), #selector(doFeats), #selector(doStats): return s == "title" || (s == "notes" && i.action != #selector(doStart)); case #selector(doGuide): return ready && s != "load"; case #selector(doHint): return s == "play"; case #selector(doMute): i.state = model.set.sound ? .off : .on; return ready; default: return true } }
  private func menus() {
    let bar = NSMenu(); func menu(_ t: String, _ rows: [(String, Selector?, String, NSEvent.ModifierFlags)]) -> NSMenu { let m = NSMenu(title: t); for r in rows { if r.0.isEmpty { m.addItem(.separator()); continue }; let i = NSMenuItem(title: r.0, action: r.1, keyEquivalent: r.2); i.keyEquivalentModifierMask = r.3; m.addItem(i) }; let h = NSMenuItem(); h.submenu = m; bar.addItem(h); return m }
    _ = menu("Capacity", [("About Capacity", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), "", []), ("", nil, "", []), ("Settings…", #selector(showSettings), ",", .command), ("", nil, "", []), ("Hide Capacity", #selector(NSApplication.hide(_:)), "h", .command), ("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), ("Show All", #selector(NSApplication.unhideAllApplications(_:)), "", []), ("", nil, "", []), ("Quit Capacity", #selector(NSApplication.terminate(_:)), "q", .command)])
    _ = menu("Game", [("Start the Ride", #selector(doStart), "n", .command), ("Pause", #selector(doPause), "p", .command), ("Ask for a Hint", #selector(doHint), "", []), ("Restart Ride", #selector(doRestart), "r", .command), ("Leave Ride", #selector(doLeave), "l", .command), ("", nil, "", []), ("Field Notes", #selector(doNotes), "1", .command), ("Achievements", #selector(doFeats), "2", .command), ("Record", #selector(doStats), "3", .command), ("", nil, "", []), ("Mute", #selector(doMute), "m", [.command, .shift])])
    _ = menu("View", [("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])]); NSApp.windowsMenu = menu("Window", [("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m", .command), ("Zoom", #selector(NSWindow.performZoom(_:)), "", []), ("Close", #selector(NSWindow.performClose(_:)), "w", .command)]); let help = menu("Help", [("How to Play", #selector(doGuide), "?", .command)]); NSApp.helpMenu = help; NSApp.mainMenu = bar
  }
}
