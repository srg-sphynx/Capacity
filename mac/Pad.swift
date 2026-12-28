// Game controllers: buttons, sticks and rumble.
import GameController
import CoreHaptics

final class Pad {
  var send: (String, Bool) -> Void = { _, _ in }, look: (Double, Double) -> Void = { _, _ in }, changed: (String?) -> Void = { _ in }; private(set) var name: String?; var rumble = true; private var buzz: CHHapticEngine?, held = [String: Bool]()
  func start() { let c = NotificationCenter.default; c.addObserver(forName: .GCControllerDidConnect, object: nil, queue: .main) { [weak self] n in if let g = n.object as? GCController { self?.take(g) } }; c.addObserver(forName: .GCControllerDidDisconnect, object: nil, queue: .main) { [weak self] _ in self?.name = nil; self?.buzz = nil; self?.changed(nil); if let g = GCController.controllers().first { self?.take(g) } }; if let g = GCController.controllers().first { take(g) } }
  private func hit(_ k: String, _ on: Bool) { if held[k] ?? false != on { held[k] = on; send(k, on) } }
  private func take(_ g: GCController) { guard let p = g.extendedGamepad else { return }; name = g.vendorName ?? "Controller"; changed(name); g.handlerQueue = .main
    for (k, b) in [("a", p.buttonA), ("b", p.buttonB), ("x", p.buttonX), ("y", p.buttonY), ("lb", p.leftShoulder), ("rb", p.rightShoulder), ("menu", p.buttonMenu), ("left", p.dpad.left), ("right", p.dpad.right), ("up", p.dpad.up), ("down", p.dpad.down)] { b.pressedChangedHandler = { [weak self] _, _, on in self?.hit(k, on) } }; p.rightTrigger.pressedChangedHandler = { [weak self] _, _, on in self?.hit("a", on) }
    p.leftThumbstick.valueChangedHandler = { [weak self] _, x, y in for (k, v) in [("left", -x), ("right", x), ("up", y), ("down", -y)] { if v > 0.6 { self?.hit(k, true) } else if v < 0.35, self?.held[k] == true { self?.hit(k, false) } } }; p.rightThumbstick.valueChangedHandler = { [weak self] _, x, y in self?.look(Double(x) * 1.4, Double(y) * 1.4) }
    buzz = g.haptics?.createEngine(withLocality: .default); try? buzz?.start(); buzz?.resetHandler = { [weak self] in try? self?.buzz?.start() } }
  func shake(_ power: Double, _ time: Double) { guard rumble, let e = buzz else { return }; let ev = CHHapticEvent(eventType: .hapticContinuous, parameters: [.init(parameterID: .hapticIntensity, value: Float(power)), .init(parameterID: .hapticSharpness, value: 0.3)], relativeTime: 0, duration: time); if let p = try? CHHapticPattern(events: [ev], parameters: []), let q = try? e.makePlayer(with: p) { try? q.start(atTime: 0) } }
}
