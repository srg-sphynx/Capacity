// A small synthesiser. Nothing is recorded: every footstep, scream and chord is built from oscillators and noise as it plays.
import AVFoundation
import Accelerate

struct Voice { // one tone, burst of noise or piano note
  var kind = 0, wave = 0, bus = 0, start = 0, length = 0; var f0: Float = 0, f1: Float = 0, a: Float = 0, d: Float = 0, v: Float = 0, l: Float = 1, r: Float = 1, lp: Float = 0, q: Float = 1, sour: Float = 0
  var ph: Double = 0, ph2: Double = 0, ph3: Double = 0, k0: Float = 0, k1: Float = 0, k2: Float = 0, c1: Float = 0, c2: Float = 0, z1: Float = 0, z2: Float = 0, at = 0
}
struct Biquad { var b0: Float = 1, b1: Float = 0, b2: Float = 0, a1: Float = 0, a2: Float = 0, z1: Float = 0, z2: Float = 0
  // type: 0 low, 1 band, 2 high
  static func co(_ type: Int, _ f: Float, _ q: Float, _ sr: Float) -> (Float, Float, Float, Float, Float) { let w = 2 * Float.pi * min(f, sr * 0.49) / sr, c = cos(w), s = sin(w), al = type == 1 ? s / (2 * max(q, 0.01)) : s / (2 * pow(10, q / 20)), n = 1 / (1 + al); switch type { case 0: return ((1 - c) / 2 * n, (1 - c) * n, (1 - c) / 2 * n, -2 * c * n, (1 - al) * n); case 1: return (al * n, 0, -al * n, -2 * c * n, (1 - al) * n); default: return ((1 + c) / 2 * n, -(1 + c) * n, (1 + c) / 2 * n, -2 * c * n, (1 - al) * n) } }
  init(_ type: Int, _ f: Float, _ q: Float, _ sr: Float) { (b0, b1, b2, a1, a2) = Biquad.co(type, f, q, sr) }
  mutating func run(_ x: Float) -> Float { let y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; return y } }

// the sound of a small tiled room, laid over everything by fast convolution
final class Room {
  let N = 512, parts: Int, setup: FFTSetup, lg: vDSP_Length = 10; var hr: [UnsafeMutablePointer<Float>] = [], hi: [UnsafeMutablePointer<Float>] = [], xr: [UnsafeMutablePointer<Float>] = [], xi: [UnsafeMutablePointer<Float>] = [], last: [UnsafeMutablePointer<Float>] = []; let tr, ti, buf: UnsafeMutablePointer<Float>; var head = 0
  init(_ sr: Double) {
    let len = Int(sr * 2.2); parts = (len + N - 1) / N; setup = vDSP_create_fftsetup(lg, FFTRadix(kFFTRadix2))!; func mem(_ n: Int) -> UnsafeMutablePointer<Float> { let p = UnsafeMutablePointer<Float>.allocate(capacity: n); p.initialize(repeating: 0, count: n); return p }
    tr = mem(N); ti = mem(N); buf = mem(2 * N); var g = SystemRandomNumberGenerator(), ir = [[Float]](repeating: [Float](repeating: 0, count: parts * N), count: 2), sum: Float = 0
    for c in 0..<2 { for i in 0..<len { ir[c][i] = Float.random(in: -1...1, using: &g) * pow(1 - Float(i) / Float(len), 3.2); sum += ir[c][i] * ir[c][i] } }; let k = 0.00125 / sqrt(sum / Float(2 * len)) * 44100 / Float(sr)
    for c in 0..<2 { hr.append(mem(parts * N)); hi.append(mem(parts * N)); xr.append(mem(parts * N)); xi.append(mem(parts * N)); last.append(mem(N)); for p in 0..<parts { for i in 0..<N { buf[i] = ir[c][p * N + i] * k; buf[N + i] = 0 }; fwd(hr[c] + p * N, hi[c] + p * N) } }
  }
  private func fwd(_ r: UnsafeMutablePointer<Float>, _ i: UnsafeMutablePointer<Float>) { var s = DSPSplitComplex(realp: r, imagp: i); buf.withMemoryRebound(to: DSPComplex.self, capacity: N) { vDSP_ctoz($0, 2, &s, 1, vDSP_Length(N)) }; vDSP_fft_zrip(setup, &s, 1, lg, FFTDirection(FFT_FORWARD)) }
  // exactly N frames in, N out
  func run(_ c: Int, _ x: UnsafePointer<Float>, _ y: UnsafeMutablePointer<Float>) {
    memcpy(buf, last[c], N * 4); memcpy(buf + N, x, N * 4); memcpy(last[c], x, N * 4); fwd(xr[c] + head * N, xi[c] + head * N); memset(tr, 0, N * 4); memset(ti, 0, N * 4); var dc: Float = 0, ny: Float = 0
    for p in 0..<parts { let j = (head + parts - p) % parts, a = xr[c] + j * N, b = xi[c] + j * N, e = hr[c] + p * N, f = hi[c] + p * N; dc += a[0] * e[0]; ny += b[0] * f[0]; var A = DSPSplitComplex(realp: a, imagp: b), B = DSPSplitComplex(realp: e, imagp: f), T = DSPSplitComplex(realp: tr, imagp: ti), O = DSPSplitComplex(realp: tr, imagp: ti); vDSP_zvma(&A, 1, &B, 1, &T, 1, &O, 1, vDSP_Length(N)) }
    tr[0] = dc; ti[0] = ny; var s = DSPSplitComplex(realp: tr, imagp: ti); vDSP_fft_zrip(setup, &s, 1, lg, FFTDirection(FFT_INVERSE)); buf.withMemoryRebound(to: DSPComplex.self, capacity: N) { vDSP_ztoc(&s, 1, $0, 2, vDSP_Length(N)) }; let g = 1 / Float(8 * N); for i in 0..<N { y[i] = buf[N + i] * g }
  }
  func next() { head = (head + 1) % parts }
}

final class Sound {
  let engine = AVAudioEngine(); var node: AVAudioSourceNode!; let sr: Float; private(set) var frame = 0
  private let live: UnsafeMutablePointer<Voice>, wait: UnsafeMutablePointer<Voice>, cap = 320; private var nLive = 0, nWait = 0; private var lock = os_unfair_lock_s(); private let noise: UnsafeMutablePointer<Float>, nz: Int
  // wanted and current levels: volume, hum level, hum pitch, drone level, drone bend, music, duck
  private var want: [Float] = [0, 0, 42, 0, 0, 0.2, 1], have: [Float] = [0, 0, 42, 0, 0, 0.2, 1]; private let slow: [Float] = [0.05, 0.25, 0.2, 0.5, 0.4, 0.3, 0.12]
  private let base: [Float] = [55, 58.27, 82.4, 110.6]; private var ks: [Float] = []; private var humP = 0.0, droneP = [0.0, 0.0, 0.0, 0.0], airP = 0, humF: Biquad, droneF: Biquad, airF: Biquad, mh, ml: Biquad, env: Float = 0; private let room: Room, S: [UnsafeMutablePointer<Float>], out: [UnsafeMutablePointer<Float>]; private var have512 = 0

  init(rate: Double = 48000) {
    sr = Float(rate); live = .allocate(capacity: cap); wait = .allocate(capacity: cap); live.initialize(repeating: Voice(), count: cap); wait.initialize(repeating: Voice(), count: cap); nz = Int(rate) * 2; noise = .allocate(capacity: nz); for i in 0..<nz { noise[i] = Float.random(in: -1...1) }; room = Room(rate)
    humF = Biquad(0, 130, 1, sr); droneF = Biquad(0, 340, 1, sr); airF = Biquad(1, 260, 0.5, sr); mh = Biquad(2, 230, 1, sr); ml = Biquad(0, 1500, 1, sr)
    ks = slow.map { 1 - exp(-1 / Float(rate) / $0) }
    func mem() -> UnsafeMutablePointer<Float> { let p = UnsafeMutablePointer<Float>.allocate(capacity: 512); p.initialize(repeating: 0, count: 512); return p }; S = (0..<7).map { _ in mem() }; out = [mem(), mem()]
  }
  func start() {
    let f = AVAudioFormat(standardFormatWithSampleRate: Double(sr), channels: 2)!; node = AVAudioSourceNode(format: f) { [unowned self] _, _, n, list in let b = UnsafeMutableAudioBufferListPointer(list); pull(Int(n), b[0].mData!.assumingMemoryBound(to: Float.self), b[1].mData!.assumingMemoryBound(to: Float.self)); return noErr }
    engine.attach(node); engine.connect(node, to: engine.mainMixerNode, format: f); try? engine.start(); NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in guard let s = self else { return }; s.engine.connect(s.node, to: s.engine.mainMixerNode, format: f); try? s.engine.start() }
  }
  var clock: Double { Double(frame) / Double(sr) }
  func set(_ i: Int, _ v: Float) { want[i] = v }
  private func add(_ v: Voice) { os_unfair_lock_lock(&lock); if nWait < cap { wait[nWait] = v; nWait += 1 }; os_unfair_lock_unlock(&lock) }
  private func base(_ p: [Double], _ kind: Int) -> Voice { var v = Voice(); v.kind = kind; v.wave = Int(p[0]); v.f0 = Float(max(1, p[1])); v.start = frame + Int(max(0, p[2]) * Double(sr)); v.a = Float(max(0.0005, p[3])); v.d = Float(p[4]); v.v = max(0.0002, Float(p[5])); v.f1 = Float(max(1, p[6])); let x = Float((p[7] + 1) / 2 * .pi / 2); if p[7] != 0 { v.l = cos(x); v.r = sin(x) }; v.length = Int((v.a + v.d + 0.05) * sr); return v }
  func tone(_ p: [Double]) { var v = base(p, 0); v.lp = Float(p[8]); v.q = 1; add(v) }
  func burst(_ p: [Double]) { var v = base(p, 1); v.lp = v.f0; v.q = Float(p[8]); v.at = Int.random(in: 0..<(nz / 2)); add(v) }
  func piano(_ p: [Double]) { var v = Voice(); v.kind = 2; v.bus = 1; v.f0 = Float(p[0]); v.start = frame + Int(max(0, p[1]) * Double(sr)); v.a = 0.012; v.d = Float(p[2]); v.v = Float(p[3]); v.sour = Float(p[4]); v.length = Int((v.a + v.d + 0.1) * sr); add(v) }

  func pull(_ n: Int, _ L: UnsafeMutablePointer<Float>, _ R: UnsafeMutablePointer<Float>) { var i = 0; while i < n { if have512 == 0 { block(); have512 = 512 }; let k = min(n - i, have512), o = 512 - have512; memcpy(L + i, out[0] + o, k * 4); memcpy(R + i, out[1] + o, k * 4); i += k; have512 -= k } }
  @inline(__always) private func blep(_ t: Double, _ dt: Double) -> Float { if t < dt { let x = t / dt; return Float(x + x - x * x - 1) }; if t > 1 - dt { let x = (t - 1) / dt; return Float(x * x + x + x + 1) }; return 0 }
  @inline(__always) private func osc(_ w: Int, _ p: Double, _ dt: Double) -> Float { switch w { case 0: return Float(sin(p * 2 * .pi)); case 1: return Float(p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4); case 2: return Float(2 * p - 1) - blep(p, dt); default: var q = p + 0.5; if q >= 1 { q -= 1 }; return (p < 0.5 ? 1 : -1) + blep(p, dt) - blep(q, dt) } }

  // 512 frames: sound effects 0-1, music 2, the lift itself 3, wet 4-5
  private func block() {
    let N = 512, inv = 1 / sr; if os_unfair_lock_trylock(&lock) { while nWait > 0 && nLive < cap { nWait -= 1; live[nLive] = wait[nWait]; nLive += 1 }; os_unfair_lock_unlock(&lock) }; for s in S { memset(s, 0, N * 4) }
    var j = 0; while j < nLive {
      let v = live + j; let from = max(0, v.pointee.start - frame); if from >= N { j += 1; continue }; var done = false; let len = v.pointee.length, a = v.pointee.a, d = v.pointee.d, pk = v.pointee.v, lr = log(v.pointee.f1 / v.pointee.f0) / (a + d), fall = log(0.0001 / pk) / d, xl = v.pointee.bus == 1 ? S[2] : S[0], xr = S[1]; var f = v.pointee.f0
      for i in from..<N { let t0 = frame + i - v.pointee.start; if t0 >= len { done = true; break }; let t = Float(t0) * inv; if t0 & 15 == 0 || i == from { f = v.pointee.f0 * exp(lr * min(t, a + d)); if v.pointee.lp > 0 { (v.pointee.k0, v.pointee.k1, v.pointee.k2, v.pointee.c1, v.pointee.c2) = Biquad.co(v.pointee.kind == 1 ? v.pointee.wave : 0, v.pointee.kind == 1 ? f : v.pointee.lp, v.pointee.q, sr) } }
        let g = t < a ? 0.0001 + (pk - 0.0001) * t / a : pk * exp(fall * min(t - a, d)); var x: Float
        switch v.pointee.kind { case 0: let dt = Double(f * inv); x = osc(v.pointee.wave, v.pointee.ph, dt); v.pointee.ph += dt; if v.pointee.ph >= 1 { v.pointee.ph -= 1 }
        case 1: x = noise[(v.pointee.at + t0) % nz]
        default: let b = v.pointee.f0, s = v.pointee.sour, dep = b * 0.9 * exp(log(0.05 / 0.9) * min(t / 0.6, 1)), md = Float(sin(v.pointee.ph2 * 2 * .pi)) * dep, wb = Float(sin(v.pointee.ph3 * 2 * .pi)) * (1.5 + s * 9), hz = (b + md) * exp2(wb / 1200); x = Float(sin(v.pointee.ph * 2 * .pi)); v.pointee.ph += Double(hz * inv); v.pointee.ph -= floor(v.pointee.ph); v.pointee.ph2 += Double(b * 2.001 * inv); v.pointee.ph2 -= floor(v.pointee.ph2); v.pointee.ph3 += Double((0.8 + s * 3) * inv) }
        if v.pointee.lp > 0 { let y = v.pointee.k0 * x + v.pointee.z1; v.pointee.z1 = v.pointee.k1 * x - v.pointee.c1 * y + v.pointee.z2; v.pointee.z2 = v.pointee.k2 * x - v.pointee.c2 * y; x = y }; x *= g; if v.pointee.bus == 1 { xl[i] += x } else { xl[i] += x * v.pointee.l; xr[i] += x * v.pointee.r } }
      if done { nLive -= 1; live[j] = live[nLive] } else { j += 1 }
    }
    for i in 0..<N { for q in 0..<7 { have[q] += (want[q] - have[q]) * ks[q] }
      let hd = Double(have[2] * inv); let h = humF.run(osc(2, humP, hd)) * have[1]; humP += hd; if humP >= 1 { humP -= 1 }; var dr: Float = 0; for k in 0..<4 { let fr = base[k] * (k == 1 ? exp2(have[4] / 1200) : 1); dr += osc(1, droneP[k], 0); droneP[k] += Double(fr * inv); if droneP[k] >= 1 { droneP[k] -= 1 } }; dr = droneF.run(dr) * have[3]
      airP = (airP + 1) % nz; S[3][i] = (h + dr + airF.run(noise[airP]) * 0.05) * 0.5; let m = ml.run(mh.run(S[2][i] * have[5])); S[2][i] = m; S[4][i] = S[0][i] * 0.5 + m; S[5][i] = S[1][i] * 0.5 + m }
    room.run(0, S[4], S[6]); memcpy(S[4], S[6], N * 4); room.run(1, S[5], S[6]); memcpy(S[5], S[6], N * 4); room.next()
    // gentle limiter: threshold -16 dB, soft knee, 6 to 1
    let up = 1 - exp(-inv / 0.003), dn = 1 - exp(-inv / 0.25); for i in 0..<N { let g = have[0] * have[6]; let l = (S[0][i] + S[2][i] + S[3][i] + S[4][i] * 0.32) * g, r = (S[1][i] + S[2][i] + S[3][i] + S[5][i] * 0.32) * g, p = max(abs(l), abs(r)); env += (p - env) * (p > env ? up : dn); let db = 20 * log10(max(env, 1e-6)), ov = db + 16; var cut: Float = 0; if ov > 0 { cut = ov < 30 ? 0.8333 * ov * ov / 60 : 0.8333 * (ov - 15) }; let k = pow(10, (2.1 - cut) / 20); out[0][i] = max(-1, min(1, l * k)); out[1][i] = max(-1, min(1, r * k)) }
    frame += N
  }
}
