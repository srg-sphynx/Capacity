// Draws the game with Metal. The scene scripts write one frame's drawing orders into shared memory; this file carries them out.
import Metal
import QuartzCore
import simd

final class Mesh { let v: MTLBuffer, i: MTLBuffer, n: Int, wide: Bool, box: (SIMD4<Float>, SIMD4<Float>)?
  init(_ v: MTLBuffer, _ i: MTLBuffer, _ n: Int, _ wide: Bool, _ box: (SIMD4<Float>, SIMD4<Float>)? = nil) { self.v = v; self.i = i; self.n = n; self.wide = wide; self.box = box } }
final class Tex { var t: MTLTexture; let clamp, holes: Bool; init(_ t: MTLTexture, clamp: Bool = false, holes: Bool = false) { self.t = t; self.clamp = clamp; self.holes = holes } }

final class Target {
  var w = 0, h = 0, ms = 0, tex: MTLTexture!, dep: MTLTexture!, mtex: MTLTexture?, mdep: MTLTexture?; let mips: Bool
  init(mips: Bool = false) { self.mips = mips }
  func size(_ d: MTLDevice, _ W: Int, _ H: Int, _ M: Int) {
    if W == w && H == h && M == ms { return }; w = W; h = H; ms = M
    func mk(_ f: MTLPixelFormat, _ s: Int, _ m: Bool) -> MTLTexture { let q = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: f, width: W, height: H, mipmapped: m); q.usage = s > 1 ? .renderTarget : [.renderTarget, .shaderRead]; q.storageMode = s > 1 && d.supportsFamily(.apple1) ? .memoryless : .private; if s > 1 { q.textureType = .type2DMultisample; q.sampleCount = s }; return d.makeTexture(descriptor: q)! }
    tex = mk(.rgba16Float, 1, mips); dep = mk(.depth32Float, 1, false); mtex = M > 1 ? mk(.rgba16Float, M, false) : nil; mdep = M > 1 ? mk(.depth32Float, M, false) : nil
  }
}

final class Renderer {
  let dev: MTLDevice, queue: MTLCommandQueue; private(set) var lib: MTLLibrary!
  let orders: UnsafeMutablePointer<Float>, room = 4_000_000
  var meshes: [Mesh?] = [nil], texs: [Tex?] = []
  let scr = Target(), refl = Target(mips: true), mir = Target()
  var shad: [MTLTexture] = [], shadowSize = 0, layer: CAMetalLayer?, shot: MTLTexture? // shot: draw here instead of the screen
  private var kept: [String: MTLTexture] = [:], pipes: [Int: MTLRenderPipelineState] = [:], full: [String: MTLRenderPipelineState] = [:]
  private var dOn: MTLDepthStencilState!, dRead: MTLDepthStencilState!, sRep: MTLSamplerState!, sClamp: MTLSamplerState!
  private let gate = DispatchSemaphore(value: 3); private let lock = NSLock()
  private(set) var gpu = 0.0, faults = 0, draws = 0, tris = 0; var last: MTLCommandBuffer?

  init?() { guard let d = MTLCreateSystemDefaultDevice(), let q = d.makeCommandQueue() else { return nil }; dev = d; queue = q; orders = .allocate(capacity: room); orders.initialize(repeating: 0, count: room) }

  // Compiling takes a moment the first time, so this runs away from the main thread.
  func build(_ source: String) throws {
    lib = try dev.makeLibrary(source: source, options: nil)
    let d = MTLDepthStencilDescriptor(); d.depthCompareFunction = .less; d.isDepthWriteEnabled = true; dOn = dev.makeDepthStencilState(descriptor: d); d.isDepthWriteEnabled = false; dRead = dev.makeDepthStencilState(descriptor: d)
    let s = MTLSamplerDescriptor(); s.minFilter = .linear; s.magFilter = .linear; s.mipFilter = .linear; s.maxAnisotropy = 16; s.sAddressMode = .repeat; s.tAddressMode = .repeat; sRep = dev.makeSamplerState(descriptor: s); s.sAddressMode = .clampToEdge; s.tAddressMode = .clampToEdge; sClamp = dev.makeSamplerState(descriptor: s)
    for (n, f, v, add) in [("fsOcclude", MTLPixelFormat.r8Unorm, "vsFull", false), ("fsDown", .rgba16Float, "vsFull", false), ("fsUp", .rgba16Float, "vsFull", true), ("fsHaze", .rgba16Float, "vsFull", false), ("fsSoften", .rgba16Float, "vsFull", false), ("fsFinish", .rgba16Float, "vsFull", false), ("fsRelief", .rgba8Unorm, "vsPaint", false)] {
      let p = MTLRenderPipelineDescriptor(); p.vertexFunction = lib.makeFunction(name: v); p.fragmentFunction = lib.makeFunction(name: n); let c = p.colorAttachments[0]!; c.pixelFormat = f; if add { c.isBlendingEnabled = true; c.sourceRGBBlendFactor = .one; c.destinationRGBBlendFactor = .one }; full[n] = try dev.makeRenderPipelineState(descriptor: p) }
    for (n, f) in [("paint", MTLPixelFormat.rgba8Unorm_srgb), ("paintRaw", .rgba8Unorm)] { let p = MTLRenderPipelineDescriptor(); p.vertexFunction = lib.makeFunction(name: "vsPaint"); p.fragmentFunction = lib.makeFunction(name: "fsPaint"); p.colorAttachments[0].pixelFormat = f; p.colorAttachments[1].pixelFormat = .rgba16Float; full[n] = try dev.makeRenderPipelineState(descriptor: p) }
    for ms in [1, 4] { for b in 0...2 { _ = pipe(0, b, ms) }; _ = pipe(1, 0, ms); _ = pipe(1, 0, ms, true); _ = pipe(0, 0, ms, true); _ = pipe(2, 0, ms) }; _ = pipe(3, 0, 1); _ = pipe(4, 0, 1)
    texs = [Tex(solid(0, 0, 0, 255)), nil]; mir.size(dev, 640, 922, 4); texs[1] = Tex(mir.tex, clamp: true); shadows(2048); refl.size(dev, 320, 180, 1)
  }
  func shadows(_ n: Int) { if n == shadowSize { return }; shadowSize = n; let q = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .depth32Float, width: n, height: n, mipmapped: false); q.usage = [.renderTarget, .shaderRead]; q.storageMode = .private; shad = [dev.makeTexture(descriptor: q)!, dev.makeTexture(descriptor: q)!] }

  // kind: 0 room and props, 1 body, 2 eye, 3 and 4 the same for shadow maps
  private func pipe(_ kind: Int, _ blend: Int, _ ms: Int, _ cut: Bool = false) -> MTLRenderPipelineState {
    let key = kind * 100 + blend * 10 + ms + (cut ? 1000 : 0); if let p = pipes[key] { return p }; let p = MTLRenderPipelineDescriptor(); p.depthAttachmentPixelFormat = .depth32Float
    if kind > 2 { p.vertexFunction = lib.makeFunction(name: kind == 3 ? "vsFlatDepth" : "vsSkinDepth") } else {
      let k = MTLFunctionConstantValues(); var v = Int32(kind); k.setConstantValue(&v, type: .int, index: 0); var u = cut; k.setConstantValue(&u, type: .bool, index: 1); p.vertexFunction = lib.makeFunction(name: kind == 1 ? "vsSkin" : "vsFlat"); p.fragmentFunction = try! lib.makeFunction(name: "fsSurface", constantValues: k); p.rasterSampleCount = ms
      let c = p.colorAttachments[0]!; c.pixelFormat = .rgba16Float; if blend > 0 { c.isBlendingEnabled = true; c.sourceRGBBlendFactor = .sourceAlpha; c.sourceAlphaBlendFactor = .sourceAlpha; let o: MTLBlendFactor = blend == 2 ? .one : .oneMinusSourceAlpha; c.destinationRGBBlendFactor = o; c.destinationAlphaBlendFactor = o } }
    let s = try! dev.makeRenderPipelineState(descriptor: p); pipes[key] = s; return s
  }

  // ---- things the scripts make ----
  private func add(_ m: Mesh) -> Int { meshes.append(m); return meshes.count - 1 }
  func mesh(_ v: UnsafeRawPointer, _ vb: Int, _ i: UnsafeRawPointer, _ n: Int) -> Int { add(Mesh(dev.makeBuffer(bytes: v, length: vb)!, dev.makeBuffer(bytes: i, length: n * 4)!, n, true)) }
  // a sculpted body, unpacked from the streams tools/build.mjs writes
  func sculpt(_ d: UnsafePointer<UInt8>, _ off: Int, _ n: Int, _ L: Int, _ lo: SIMD4<Float>, _ sc: SIMD4<Float>) -> (Int, Int) {
    let vb = dev.makeBuffer(length: n * 16)!, u16 = vb.contents().bindMemory(to: UInt16.self, capacity: n * 8), u8 = vb.contents().assumingMemoryBound(to: UInt8.self); var o = off
    for a in 0..<3 { var p = 0; for i in 0..<n { let z = Int(d[o + i]) | Int(d[o + n + i]) << 8; p = (p + ((z >> 1) ^ -(z & 1))) & 65535; u16[i * 8 + a] = UInt16(p) }; o += 2 * n }
    for a in 0..<8 { var p: UInt8 = 0; for i in 0..<n { p = p &+ d[o + i]; u8[i * 16 + 8 + a] = p }; o += n }
    let wide = n >= 65536, ib = dev.makeBuffer(length: L * (wide ? 4 : 2))!, i16 = ib.contents().assumingMemoryBound(to: UInt16.self), i32 = ib.contents().assumingMemoryBound(to: UInt32.self); var p = 0
    for i in 0..<L { let z = Int(d[o + i]) | Int(d[o + L + i]) << 8 | Int(d[o + 2 * L + i]) << 16; p += (z >> 1) ^ -(z & 1); if wide { i32[i] = UInt32(p) } else { i16[i] = UInt16(p) } }; o += 3 * L
    return (add(Mesh(vb, ib, L, wide, (lo, sc))), o)
  }
  func freeMesh(_ i: Int) { if i > 0 && i < meshes.count { meshes[i] = nil } }
  func freeTex(_ i: Int) { if i > 1 && i < texs.count { texs[i] = nil } }
  private func solid(_ r: UInt8, _ g: UInt8, _ b: UInt8, _ a: UInt8) -> MTLTexture { let q = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: 1, height: 1, mipmapped: false), t = dev.makeTexture(descriptor: q)!; t.replace(region: MTLRegionMake2D(0, 0, 1, 1), mipmapLevel: 0, withBytes: [r, g, b, a], bytesPerRow: 4); return t }
  func solidTex(_ c: [Double]) -> Int { texs.append(Tex(solid(UInt8(c[0]), UInt8(c[1]), UInt8(c[2]), UInt8(c[3])))); return texs.count - 1 }
  func picture(_ px: UnsafeRawPointer, _ w: Int, _ h: Int, clamp: Bool, into: Int) -> Int {
    let q = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm_srgb, width: w, height: h, mipmapped: true), t = dev.makeTexture(descriptor: q)!; t.replace(region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0, withBytes: px, bytesPerRow: w * 4)
    let c = queue.makeCommandBuffer()!, b = c.makeBlitCommandEncoder()!; b.generateMipmaps(for: t); b.endEncoding(); c.commit(); if into > 0, let x = texs[into] { x.t = t; return into }; texs.append(Tex(t, clamp: clamp, holes: true)); return texs.count - 1
  }
  // paint a surface: colour first, then its height turned into a relief map
  func bake(_ id: Int, _ n: Int, _ deep: Float, raw: Bool) -> (Int, Int) {
    func mk(_ f: MTLPixelFormat, _ m: Bool) -> MTLTexture { let q = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: f, width: n, height: n, mipmapped: m); q.usage = [.renderTarget, .shaderRead]; q.storageMode = .private; return dev.makeTexture(descriptor: q)! }
    let a = mk(raw ? .rgba8Unorm : .rgba8Unorm_srgb, true), h = mk(.rgba16Float, false), r = mk(.rgba8Unorm, true), c = queue.makeCommandBuffer()!; var p = SIMD4<Float>(Float(n), Float(n), Float(id), deep)
    var d = MTLRenderPassDescriptor(); for (i, t) in [a, h].enumerated() { d.colorAttachments[i].texture = t; d.colorAttachments[i].loadAction = .dontCare; d.colorAttachments[i].storeAction = .store }
    var e = c.makeRenderCommandEncoder(descriptor: d)!; e.setRenderPipelineState(full[raw ? "paintRaw" : "paint"]!); e.setFragmentBytes(&p, length: 16, index: 0); e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3); e.endEncoding()
    d = MTLRenderPassDescriptor(); d.colorAttachments[0].texture = r; d.colorAttachments[0].loadAction = .dontCare; d.colorAttachments[0].storeAction = .store; e = c.makeRenderCommandEncoder(descriptor: d)!; e.setRenderPipelineState(full["fsRelief"]!); e.setFragmentBytes(&p, length: 16, index: 0); e.setFragmentTexture(h, index: 0); e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3); e.endEncoding()
    let b = c.makeBlitCommandEncoder()!; b.generateMipmaps(for: a); b.generateMipmaps(for: r); b.endEncoding(); c.commit(); texs.append(Tex(a)); texs.append(Tex(r)); return (texs.count - 2, texs.count - 1)
  }
  private func keep(_ k: String, _ w: Int, _ h: Int, _ f: MTLPixelFormat) -> MTLTexture { let W = max(2, w), H = max(2, h); if let t = kept[k], t.width == W, t.height == H { return t }; let q = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: f, width: W, height: H, mipmapped: false); q.usage = [.renderTarget, .shaderRead]; q.storageMode = .private; let t = dev.makeTexture(descriptor: q)!; kept[k] = t; return t }

  // ---- one frame ----
  func play(_ count: Int, detail: Int) {
    gate.wait(); let c = queue.makeCommandBuffer()!; let O = orders; var i = 0, enc: MTLRenderCommandEncoder?, depth = false, ms = 1, blend = 0, cur = -1, target: Target?, boundT = -1, boundN = -1, clampOn = false; draws = 0; tris = 0
    let end = { enc?.endEncoding(); enc = nil }
    func state(_ kind: Int, _ cut: Bool) { let k = depth ? (kind == 1 ? 4 : 3) : kind, key = k * 100 + blend + (cut && !depth ? 1000 : 0); if key == cur { return }; cur = key; enc!.setRenderPipelineState(pipe(k, depth ? 0 : blend, depth ? 1 : ms, cut && !depth)) }
    func index(_ m: Mesh) { enc!.setVertexBuffer(m.v, offset: 0, index: 0); enc!.drawIndexedPrimitives(type: .triangle, indexCount: m.n, indexType: m.wide ? .uint32 : .uint16, indexBuffer: m.i, indexBufferOffset: 0); draws += 1; tris += m.n / 3 }
    func surface(_ a: Int, _ n: Int) { if a != boundT, let t = texs[a] { boundT = a; enc!.setFragmentTexture(t.t, index: 0); if t.clamp != clampOn { clampOn = t.clamp; enc!.setFragmentSamplerState(clampOn ? sClamp : sRep, index: 0) } }; if n != boundN, let t = texs[n] { boundN = n; enc!.setFragmentTexture(t.t, index: 1) } }
    while i < count {
      let op = Int(O[i]); i += 1
      switch op {
      case 1: // shadow map: which, 16 matrix
        end(); let d = MTLRenderPassDescriptor(); d.depthAttachment.texture = shad[Int(O[i])]; d.depthAttachment.loadAction = .clear; d.depthAttachment.storeAction = .store; d.depthAttachment.clearDepth = 1; enc = c.makeRenderCommandEncoder(descriptor: d); depth = true; cur = -1; blend = 0; enc!.setDepthStencilState(dOn); enc!.setDepthBias(5, slopeScale: 2.2, clamp: 0); enc!.setVertexBytes(O + i + 1, length: 64, index: 1); i += 17
      case 2: // view: target, w, h, samples, clear colour, 64 floats of Pass
        end(); let t = [scr, refl, mir][Int(O[i])]; t.size(dev, Int(O[i + 1]), Int(O[i + 2]), Int(O[i + 3])); if t === mir { texs[1]!.t = t.tex }; target = t; ms = t.ms
        let d = MTLRenderPassDescriptor(), a = d.colorAttachments[0]!, z = d.depthAttachment!; a.loadAction = .clear; a.clearColor = MTLClearColor(red: Double(O[i + 4]), green: Double(O[i + 5]), blue: Double(O[i + 6]), alpha: 1); z.loadAction = .clear; z.clearDepth = 1
        if ms > 1 { a.texture = t.mtex; a.resolveTexture = t.tex; a.storeAction = .multisampleResolve; z.texture = t.mdep; if t === scr { z.resolveTexture = t.dep; z.storeAction = .multisampleResolve; z.depthResolveFilter = .sample0 } else { z.storeAction = .dontCare } } else { a.texture = t.tex; a.storeAction = .store; z.texture = t.dep; z.storeAction = t === scr ? .store : .dontCare }
        enc = c.makeRenderCommandEncoder(descriptor: d); depth = false; cur = -1; blend = 0; boundT = -1; boundN = -1; clampOn = false; let e = enc!; e.setDepthStencilState(dOn); e.setFragmentSamplerState(sRep, index: 0); e.setVertexBytes(O + i + 7, length: 256, index: 1); e.setFragmentBytes(O + i + 7, length: 256, index: 1)
        if let t = texs[detail] { e.setFragmentTexture(t.t, index: 2) }; e.setFragmentTexture(t === refl ? texs[0]!.t : refl.tex, index: 3); e.setFragmentTexture(shad[0], index: 4); e.setFragmentTexture(shad[1], index: 5); i += 71
      case 3: enc!.setFragmentBytes(O + i, length: 464, index: 5); i += 116 // lights and fog
      case 4: blend = Int(O[i]); enc!.setDepthStencilState(blend > 0 ? dRead : dOn); i += 1
      case 5, 7: // prop or eye: mesh, colour, relief, 36 floats of Draw (39 more for an eye)
        let m = Int(O[i]), a = Int(O[i + 1]), n = Int(O[i + 2]), D = O + i + 3; i += op == 5 ? 39 : 78; guard m < meshes.count, let mesh = meshes[m] else { continue }
        state(op == 5 ? 0 : 2, op == 5 && !depth && texs[a]?.holes == true); enc!.setVertexBytes(D, length: 144, index: 2); if !depth { surface(a, n); enc!.setFragmentBytes(D, length: 144, index: 2); if op == 7 { enc!.setFragmentBytes(D + 36, length: 156, index: 6) } else { enc!.setFragmentBytes(D, length: 156, index: 6) } }; index(mesh)
      case 6: // body: mesh, colour, relief, bones, 36 Draw, 39 colours, bones
        let m = Int(O[i]), a = Int(O[i + 1]), n = Int(O[i + 2]), b = Int(O[i + 3]), D = O + i + 4; i += 79 + b * 16; guard let mesh = meshes[m], let (lo, sc) = mesh.box else { continue }
        state(1, D[24] > -8); withUnsafeTemporaryAllocation(of: SIMD4<Float>.self, capacity: 2) { p in p[0] = lo; p[1] = sc; enc!.setVertexBytes(p.baseAddress!, length: 32, index: 3) }; enc!.setVertexBytes(D + 75, length: b * 64, index: 4)
        if !depth { surface(a, n); enc!.setFragmentBytes(D, length: 144, index: 2); enc!.setFragmentBytes(D + 36, length: 156, index: 6) }; index(mesh)
      case 8: end(); if let t = target, t.mips { let b = c.makeBlitCommandEncoder()!; b.generateMipmaps(for: t.tex); b.endEncoding() }
      case 9: end(); finish(c, O + i); i += 152
      default: i = count
      }
    }
    end(); c.addCompletedHandler { [self] b in lock.lock(); gpu = b.gpuEndTime - b.gpuStartTime; if b.status == .error { faults += 1 }; lock.unlock(); gate.signal() }; c.commit(); last = c
  }

  // resolve, contact shading, light shafts, bloom, then tone and grain onto the screen
  private func finish(_ c: MTLCommandBuffer, _ o: UnsafeMutablePointer<Float>) {
    let W = Int(o[0]), H = Int(o[1]), ao = o[2] > 0, hz = o[3] > 0, post = o + 4, S = scr, half = (S.w / 2, S.h / 2)
    func pass(_ n: String, _ t: MTLTexture, load: Bool = false, _ set: (MTLRenderCommandEncoder) -> Void) { let d = MTLRenderPassDescriptor(); d.colorAttachments[0].texture = t; d.colorAttachments[0].loadAction = load ? .load : .dontCare; d.colorAttachments[0].storeAction = .store; let e = c.makeRenderCommandEncoder(descriptor: d)!; e.setRenderPipelineState(full[n]!); set(e); e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3); e.endEncoding() }
    func small(_ e: MTLRenderCommandEncoder, _ p: SIMD4<Float>, _ r: SIMD4<Float>) { withUnsafeTemporaryAllocation(of: SIMD4<Float>.self, capacity: 2) { q in q[0] = p; q[1] = r; e.setFragmentBytes(q.baseAddress!, length: 32, index: 0) } }
    let aot = keep("ao", o[2] > 1 ? S.w : half.0, o[2] > 1 ? S.h : half.1, .r8Unorm); if ao { pass("fsOcclude", aot) { e in e.setFragmentTexture(S.dep, index: 0); small(e, [post[2], post[3], 0.05, 60], [Float(S.w), Float(S.h), 0, 0]) } }
    let h0 = keep("haze", half.0, half.1, .rgba16Float), h1 = keep("haze1", half.0, half.1, .rgba16Float)
    if hz { pass("fsHaze", h0) { e in e.setFragmentBytes(post, length: 352, index: 0); e.setFragmentBytes(post + 88, length: 240, index: 1); e.setFragmentTexture(S.dep, index: 0); e.setFragmentTexture(shad[0], index: 1); e.setFragmentTexture(shad[1], index: 2) }; pass("fsSoften", h1) { e in e.setFragmentTexture(h0, index: 0); e.setFragmentTexture(S.dep, index: 1); small(e, .zero, [Float(half.0), Float(half.1), 0, 0]) } }
    var bl: [MTLTexture] = [], w = half.0, h = half.1; for k in 0..<7 { bl.append(keep("b\(k)", w, h, .rgba16Float)); w /= 2; h /= 2 }
    for k in 0..<7 { let s = k == 0 ? S.tex! : bl[k - 1]; pass("fsDown", bl[k]) { e in e.setFragmentTexture(s, index: 0); small(e, .zero, [Float(s.width), Float(s.height), k == 0 ? 0.55 : 0, 0]) } }
    for k in stride(from: 5, through: 0, by: -1) { let s = bl[k + 1]; pass("fsUp", bl[k], load: true) { e in e.setFragmentTexture(s, index: 0); small(e, .zero, [Float(s.width), Float(s.height), 0, 0.82]) } }
    var out = shot, drawable: CAMetalDrawable?; if out == nil, let l = layer { let z = CGSize(width: W, height: H); if l.drawableSize != z { l.drawableSize = z }; drawable = l.nextDrawable(); out = drawable?.texture }; guard let out else { return }
    pass("fsFinish", out) { e in e.setFragmentBytes(post, length: 352, index: 0); e.setFragmentTexture(S.tex, index: 0); e.setFragmentTexture(bl[0], index: 1); e.setFragmentTexture(S.dep, index: 2); e.setFragmentTexture(ao ? aot : texs[0]!.t, index: 3); e.setFragmentTexture(hz ? h1 : texs[0]!.t, index: 4) }
    if let d = drawable { c.present(d) }
  }
  var memory: Int { dev.currentAllocatedSize / 1_048_576 }
}
