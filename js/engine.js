// WebGL2 renderer: physically based lighting in 16-bit float, shadows, reflections and bloom,
// shown through an HDR canvas where the display has one and tone-mapped to SDR everywhere else.
const CAP = {};
{
  const V = CAP.V = {
    lerp: (a, b, t) => a + (b - a) * t,
    clamp: (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
    smooth: t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); },
    // Frame-rate independent easing toward a target.
    damp: (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)),
  };

  CAP.rng = seed => {
    let a = seed >>> 0;
    const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.range = (lo, hi) => lo + f() * (hi - lo);
    f.int = (lo, hi) => Math.floor(lo + f() * (hi - lo + 1));
    f.pick = arr => arr[Math.floor(f() * arr.length)];
    f.chance = p => f() < p;
    f.shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(f() * (i + 1));[arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    return f;
  };

  // ---- matrices (column-major) ----
  const M4 = CAP.M4 = {
    ident: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    mul(a, b, o = new Float32Array(16)) {
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      return o;
    },
    persp(fovy, asp, n, f) {
      const t = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
      o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o;
    },
    // yaw 0 looks down -z; yaw PI looks down +z
    view(p, yaw, pitch, roll) {
      const s = new CAP.Stack(); s.rz(-roll); s.rx(-pitch); s.ry(yaw); s.t(-p[0], -p[1], -p[2]); return s.m;
    },
  };

  CAP.Stack = class {
    constructor() { this.m = M4.ident(); this.st = []; }
    push() { this.st.push(this.m.slice()); return this; }
    pop() { this.m = this.st.pop(); return this; }
    t(x, y, z) { const m = this.m; for (let i = 0; i < 4; i++) m[12 + i] += m[i] * x + m[4 + i] * y + m[8 + i] * z; return this; }
    s(x, y = x, z = x) { const m = this.m; for (let i = 0; i < 4; i++) { m[i] *= x; m[4 + i] *= y; m[8 + i] *= z; } return this; }
    rot(a, i, j) { const m = this.m, c = Math.cos(a), s = Math.sin(a); for (let k = 0; k < 4; k++) { const p = m[i * 4 + k], q = m[j * 4 + k]; m[i * 4 + k] = p * c + q * s; m[j * 4 + k] = q * c - p * s; } return this; }
    rx(a) { return a ? this.rot(a, 1, 2) : this; }
    ry(a) { return a ? this.rot(a, 2, 0) : this; }
    rz(a) { return a ? this.rot(a, 0, 1) : this; }
  };

  // ---- geometry builder: pos3 nrm3 uv2 col3 ----
  CAP.Geo = class {
    constructor() { this.v = []; this.i = []; }
    get n() { return this.v.length / 11; }
    vert(p, n, u, v, c) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], u, v, c[0], c[1], c[2]); }
    // corners a,b,c,d counter-clockwise; uv rect; per-corner shade optional
    quad(a, b, c, d, n, uv = [0, 0, 1, 1], col = [1, 1, 1], sh = null) {
      const k = this.n, m = i => sh ? [col[0] * sh[i], col[1] * sh[i], col[2] * sh[i]] : col;
      this.vert(a, n, uv[0], uv[1], m(0)); this.vert(b, n, uv[2], uv[1], m(1)); this.vert(c, n, uv[2], uv[3], m(2)); this.vert(d, n, uv[0], uv[3], m(3));
      this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); return this;
    }
    // axis-aligned box from centre/size. uv: metres-per-repeat, or 0 to stretch 0..1 on each face
    box(cx, cy, cz, sx, sy, sz, uv = 0, col = [1, 1, 1]) {
      const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
      const r = (a, b, o = 0) => uv ? [o / uv, 0, (o + a) / uv, b / uv] : [0, 0, 1, 1];
      this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], r(sx, sy, x0), col);
      this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], r(sx, sy, x0), col);
      this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], r(sz, sy, z0), col);
      this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], r(sz, sy, z0), col);
      this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], r(sx, sz, x0), col);
      this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], r(sx, sz, x0), col);
      return this;
    }
    // stacked elliptical rings [y, rx, rz, cx, cz]; u=0.5 faces +z
    loft(rings, seg = 10, caps = true, col = [1, 1, 1], pw = 1) {
      const y0 = rings[0][0], yN = rings[rings.length - 1][0], base = this.n;
      const sg = (v) => Math.sign(v) * Math.pow(Math.abs(v), pw);
      rings.forEach((r, ri) => {
        const a = rings[Math.max(0, ri - 1)], b = rings[Math.min(rings.length - 1, ri + 1)];
        const dy = (b[0] - a[0]) || 1e-4, dr = ((b[1] + b[2]) - (a[1] + a[2])) / 2;
        for (let s = 0; s <= seg; s++) {
          const u = s / seg, an = (u - 0.5) * Math.PI * 2, sx = Math.sin(an), cz = Math.cos(an);
          let nx = sx / (r[1] || .01), nz = cz / (r[2] || .01); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
          const ny = -dr / dy, q = Math.hypot(1, ny);
          this.vert([(r[3] || 0) + sg(sx) * r[1], r[0], (r[4] || 0) + sg(cz) * r[2]], [nx / q, ny / q, nz / q], u, (r[0] - y0) / (yN - y0), col);
        }
      });
      const w = seg + 1;
      for (let r = 0; r < rings.length - 1; r++) for (let s = 0; s < seg; s++) {
        const a = base + r * w + s; this.i.push(a, a + 1, a + w + 1, a, a + w + 1, a + w);
      }
      if (caps) for (const e of [0, rings.length - 1]) {
        const r = rings[e]; if (r[1] < .002) continue;
        const c = this.n, n = [0, e ? 1 : -1, 0]; this.vert([r[3] || 0, r[0], r[4] || 0], n, .5, e ? .98 : .02, col);
        for (let s = 0; s <= seg; s++) { const an = (s / seg - .5) * Math.PI * 2; this.vert([(r[3] || 0) + sg(Math.sin(an)) * r[1], r[0], (r[4] || 0) + sg(Math.cos(an)) * r[2]], n, s / seg, e ? .98 : .02, col); if (s) this.i.push(c, c + s, c + s + 1); }
      }
      return this;
    }
    // cylinder between two points
    tube(a, b, r0, r1 = r0, seg = 8, col = [1, 1, 1], uvr = 1) {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d) || 1, w = d.map(v => v / L);
      const t = Math.abs(w[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
      let u = [w[1] * t[2] - w[2] * t[1], w[2] * t[0] - w[0] * t[2], w[0] * t[1] - w[1] * t[0]]; const ul = Math.hypot(...u); u = u.map(v => v / ul);
      const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], k = this.n;
      for (let s = 0; s <= seg; s++) {
        const an = s / seg * Math.PI * 2, c = Math.cos(an), si = Math.sin(an), n = [0, 1, 2].map(i => u[i] * c + v[i] * si);
        this.vert(a.map((p, i) => p + n[i] * r0), n, s / seg, 0, col); this.vert(b.map((p, i) => p + n[i] * r1), n, s / seg, L / uvr, col);
        if (s < seg) { const q = k + s * 2; this.i.push(q, q + 2, q + 3, q, q + 3, q + 1); }
      }
      return this;
    }
  };

  // ---- shaders ----
  const NL = 9, NB = 21, H = '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\n';
  const VOUT = `out vec3 vP,vN,vC,vO,vON; out vec2 vT; flat out float vM; out float vA; out vec4 vK;`;
  const VS = H + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aT; layout(location=3) in vec3 aC;
  uniform mat4 uM,uVP; uniform vec4 uUV; ${VOUT}
  void main(){ vec4 w=uM*vec4(aP,1.); vP=w.xyz; mat3 m=mat3(uM); vN=mat3(cross(m[1],m[2]),cross(m[2],m[0]),cross(m[0],m[1]))*aN; vT=aT*uUV.xy+uUV.zw; vC=aC; vO=aP; vON=aN; vM=0.; vA=1.; vK=vec4(0.); gl_Position=uVP*w; }`;
  const VSK = H + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aMA; layout(location=3) in vec2 aB; layout(location=4) in float aW;
  uniform mat4 uVP,uB[${NB}]; uniform vec3 uLo,uSc; ${VOUT}
  void main(){ vec3 p=uLo+aP*65535.*uSc; mat4 m=uB[int(aB.x+.5)]*(1.-aW)+uB[int(aB.y+.5)]*aW; vec4 w=m*vec4(p,1.); vP=w.xyz; mat3 q=mat3(m); vec3 cx=cross(q[1],q[2]); vN=mat3(cx,cross(q[2],q[0]),cross(q[0],q[1]))*aN*sign(dot(cx,q[0])); vO=p; vON=aN; vT=p.xy; vC=vec3(1.); vM=aMA.x; vA=aMA.y/255.; int mi=int(aMA.x+.5); vK=vec4(mi==10||mi==1,mi==11,mi==9,mi==8); gl_Position=uVP*w; }`;
  const FD = H + `in vec2 vT; uniform sampler2D uTex; uniform float uCut; void main(){ if(uCut>.5 && texture(uTex,vT).a<.4) discard; }`;
  const FS = H + `
  in vec3 vP,vN,vC,vO,vON; in vec2 vT; flat in float vM; in float vA; in vec4 vK; out vec4 o;
  uniform sampler2D uTex,uNrm,uDet,uRefl; uniform sampler2DShadow uS0,uS1; uniform sampler2D uD0,uD1; uniform vec4 uSn0,uSn1; uniform int uTap; uniform mat4 uSV0,uSV1; uniform vec2 uShOn,uRes;
  uniform vec4 uCol; uniform float uEmis,uFog,uTri,uRK,uTime,uAoK; uniform vec3 uEye,uAmb,uFogC; uniform int uKind,uNL; uniform vec4 uLP[${NL}],uLC[${NL}],uLD[${NL}];
  uniform vec3 uPal[13]; uniform vec4 uSkin; // rot, wet, stubble, head flag
  uniform vec4 uEyeP; // pupil, black, glow, style
  vec3 lin(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
  float ign(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); }
  float lit(sampler2DShadow s,vec3 c){ return textureLod(s,c,0.); }
  // k: near, far, 1/tan, lamp size. Shadows start sharp where they touch and spread with distance.
  float shadow(sampler2DShadow s,sampler2D raw,mat4 m,vec3 p,vec3 n,vec4 k){ float cell=2.*max((m*vec4(p,1.)).w,0.)/(k.z*float(textureSize(s,0).x)); vec4 q=m*vec4(p+n*(.009+cell*2.),1.); if(q.w<=0.) return 1.; vec3 c=q.xyz/q.w*.5+.5; if(any(lessThan(c.xy,vec2(0.)))||any(greaterThan(c.xy,vec2(1.)))||c.z>1.) return 1.; float a=ign()*6.283,A=k.y/(k.y-k.x),B=A*k.x,wide=k.w*k.z*.5/q.w,bs=0.,bn=0.; int nb=uTap/2+1;
    for(int i=0;i<nb;i++){ float t=a+float(i)*2.4,z=textureLod(raw,c.xy+vec2(cos(t),sin(t))*sqrt(float(i)/float(nb))*wide,0.).r; if(z<c.z-.0016){ bs+=B/max(A-z,1e-5); bn+=1.; } }
    if(bn<.5) return 1.; float wb=bs/bn,r=clamp(k.w*(q.w-wb)/wb*k.z*.5/q.w,1.6/float(textureSize(s,0).x),.03),v=0.; for(int i=0;i<uTap;i++){ float t=a+float(i)*2.4; v+=lit(s,vec3(c.xy+vec2(cos(t),sin(t))*sqrt((float(i)+.5)/float(uTap))*r,c.z-.0011)); } return v/float(uTap); }
  vec4 tri(sampler2D t,vec3 p,vec3 w){ return texture(t,p.zy)*w.x+texture(t,p.xz)*w.y+texture(t,p.xy)*w.z; }
  vec3 triN(sampler2D t,vec3 p,vec3 w,vec3 n){ vec2 a=texture(t,p.zy).xy*2.-1.,b=texture(t,p.xz).xy*2.-1.,c=texture(t,p.xy).xy*2.-1.; return vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z; }
  struct Mt{ vec3 al; float ro,me,sss,sheen,an; vec3 n; };
  void main(){
    vec3 v=uEye-vP; float dist=length(v); v/=dist; vec3 n=normalize(vN); if(dot(n,v)<0. && uKind==0) n=-n; Mt M; M.al=vec3(1.); M.ro=.8; M.me=0.; M.sss=0.; M.sheen=0.; M.an=0.; float alpha=uCol.a; vec3 emi=vec3(0.); float ao=mix(1.,vA,uAoK);
    if(uKind==0){ vec4 t; vec4 nm; vec3 col=lin(uCol.rgb)*lin(vC);
      if(uTri>0.){ vec3 w=pow(abs(vON),vec3(4.)); w/=w.x+w.y+w.z; vec3 p=vO*uTri; t=tri(uTex,p,w); nm=tri(uNrm,p,w); n=normalize(n+(triN(uNrm,p,w,vON))*.9); }
      else { t=texture(uTex,vT); if(t.a<.35 && uCol.a>.98) discard; nm=texture(uNrm,vT); vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(vT),d2=dFdy(vT); vec3 p1=cross(dp2,n),p2=cross(n,dp1),T=p1*d1.x+p2*d2.x,B=p1*d1.y+p2*d2.y; float l=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12)); vec2 q=nm.xy*2.-1.; n=normalize(mat3(T*l,B*l,n)*vec3(q,1.)); if(dot(n,v)<.02) n=normalize(n+v*(.04-dot(n,v))); }
      M.al=t.rgb*col; M.ro=clamp(nm.b,.06,1.); M.me=nm.a; alpha*=t.a; emi=t.rgb*(uEmis>0.?uCol.rgb*vC:vec3(1.))*uEmis; if(uEmis>0.) M.al*=max(0.,1.-uEmis);
      if(uRK>0.){ vec2 s=gl_FragCoord.xy/uRes; s+=vec2(dot(n,vec3(1.,0.,0.)),dot(n,vec3(0.,0.,1.)))*.06; float f=.04+.96*pow(1.-max(dot(n,v),0.),5.); emi+=textureLod(uRefl,s,M.ro*7.).rgb*mix(uRK*.35,1.,f)*uRK*(1.-M.ro*.8); }
    } else if(uKind==2){ // eyeball. +z is the gaze
      vec3 q=normalize(vO); float r=length(q.xy),a=atan(q.y,q.x); vec4 d=texture(uDet,vec2(a*.95,r*.6)); 
      if(uEyeP.w>.5){ float px=length((q.xy-vec2(0.,-.3))*vec2(1.5,.8)); M.al=mix(vec3(.006),vec3(.75,.74,.78),smoothstep(.36,.41,px)); M.al*=1.-smoothstep(.62,.8,r); M.ro=.25; emi=M.al*uEyeP.z; }
      else { float ir=.5,pu=ir*uEyeP.x; vec3 sc=mix(vec3(.46,.42,.38),vec3(.36,.1,.08),smoothstep(.55,.95,r)*.6+smoothstep(.6,.72,d.g)*.3); sc*=mix(.22,1.,smoothstep(.62,.12,q.y))*mix(.5,1.,smoothstep(-.7,-.2,q.y));  vec3 iris=lin(uPal[0])*(.5+1.3*texture(uDet,vec2(a*1.9,r*.5)).r)*mix(1.25,.5,smoothstep(pu,ir,r)); iris*=1.-.75*smoothstep(ir*.82,ir,r); iris*=mix(.35,1.,smoothstep(.45,.0,q.y)); vec3 c=mix(iris,sc,smoothstep(ir-.03,ir+.02,r)); c*=smoothstep(pu-.02,pu+.03,r); M.al=mix(c,vec3(.004),uEyeP.y); if(uEyeP.x<0.) M.al=vec3(.5,.49,.43)*(.7+.5*d.r); M.ro=.07; emi=vec3(1.,.82,.55)*uEyeP.z*smoothstep(ir,.0,r); }
      M.al*=ao; 
    } else { int m=int(vM+.5); bool hd=uSkin.w>.5; if(hd){ if(vO.y<uEyeP.x) discard; if(m==9||m==10||m==11) m=0; } else if(uSkin.w<.1&&(m==0||m==1)) m=vK.x>.5?1:0; vec3 w=pow(abs(vON),vec3(3.)); w/=w.x+w.y+w.z; vec4 big=tri(uDet,vO*5.3+.31,w),mid=tri(uDet,vO*17.,w),fin=tri(uDet,vO*61.,w); vec3 dn=triN(uNrm,vO*(m==0||m==10?26.:m<5?34.:22.),w,vON); vec3 base=lin(uPal[m]); float rot=uSkin.x,wet=uSkin.y; M.al=base; M.ro=.85;
      if(m==0||m==10){ M.sss=1.; float bl=big.r-.5,bm=mid.g-.5; M.al*=1.+bl*.5+bm*.28; M.al*=mix(vec3(1.),vec3(1.12,.86,.82),clamp(mid.r*1.6-.6,0.,1.)*.55); M.ro=.46+fin.r*.16; 
        if(hd){ vec3 h=vO; float ck=exp(-dot((vec3(abs(h.x),h.yz)-vec3(.046,.042,.07))*vec3(1.,1.2,1.),(vec3(abs(h.x),h.yz)-vec3(.046,.042,.07)))*2200.),ns=exp(-dot(h-vec3(0.,.036,.114),h-vec3(0.,.036,.114))*3200.),ey=exp(-dot((vec3(abs(h.x),h.yz)-vec3(.032,.068,.088))*vec3(.8,1.2,1.),(vec3(abs(h.x),h.yz)-vec3(.032,.068,.088))*vec3(.8,1.2,1.))*3400.); M.al*=mix(vec3(1.),vec3(1.2,.72,.66),(ck*.5+ns*.75)*(1.-rot)); M.al*=mix(vec3(1.),vec3(.6,.42,.46),ey*(.16+rot*.84)); float sb=uSkin.z*smoothstep(.028,.0,h.y+abs(h.x)*.1)*smoothstep(-.075,-.03,h.y)*smoothstep(.0,.03,h.z); M.al*=1.-sb*(.22+.22*step(.52,fin.b)); if(h.y>.0) M.ro-=.1*exp(-h.x*h.x*900.); }
        bool lv=fract(uSkin.w)>.1&&uSkin.w>1.; float lp=uSkin.w>.1?smoothstep(.3,.75,vK.x):0.; float seam=0.; if(lv){ float u=clamp(abs(vO.x)/.0245,0.,1.),q=1.-u*u,cb=exp(-vO.x*vO.x*70000.),up=.0052+.0074*pow(q,.75)*(1.-.28*cb),lo=.0046-.0094*pow(q,.6); lp=smoothstep(-.0012,.0012,min(up-vO.y,vO.y-lo))*step(.06,vO.z)*step(abs(vO.x),.0245)*.8; seam=smoothstep(.0011,.0003,abs(vO.y-.0046-.0008*cos(vO.x*260.)))*smoothstep(.0255,.02,abs(vO.x))*step(.06,vO.z); } M.al=mix(M.al,lin(uPal[10])*(.8+.4*mid.r),lp*.85); M.ro=mix(M.ro,lv?.42:.36,lp); M.al*=1.-seam*.8;
        if(rot>0.){ vec4 lo=tri(uDet,vO*2.1+.77,w); float ve=smoothstep(.46,.5,big.a)*smoothstep(.56,.5,big.a); vec3 dead=mix(vec3(dot(M.al,vec3(.33))),M.al,.45)*vec3(.92,1.,.96); dead*=mix(vec3(1.),vec3(.62,.42,.5),smoothstep(.45,.85,lo.g)*.8); dead*=mix(vec3(1.),vec3(.6,.6,.8),ve*.45); dead*=mix(.55,1.1,smoothstep(.0,.9,ao)); dead*=1.-.35*smoothstep(.6,.9,lo.b); dead=mix(dead,vec3(.05,.006,.005),smoothstep(.70,.86,lo.a*.7+big.r*.3)*.75); M.al=mix(M.al,dead,rot); M.ro=mix(M.ro,.4+.3*mid.r,rot); }
        if(hd){ vec3 h=vO; if(uSkin.w>1.5){ float ln=mix(.035,.128,smoothstep(-.03,.052,h.z))+.014*exp(-pow((abs(h.x)-.05)/.018,2.)); ln=mix(-.015,ln,smoothstep(-.075,-.035,h.z)); float hm=smoothstep(-.007,.012,h.y-ln+(fin.r-.5)*.022+(mid.a-.5)*.012); float st=tri(uDet,vO*vec3(90.,16.,16.),w).r; M.al=mix(M.al,lin(uPal[9])*(.35+.9*st),hm*.93*(lv?.97:1.)); M.ro=mix(M.ro,.55,hm); M.sss*=1.-hm; }
          float hk=lv?smoothstep(.45,.95,vK.z)*(.55+.45*step(.4,tri(uDet,vO*vec3(120.,40.,60.),w).r)):smoothstep(.25,.7,vK.z); M.al=mix(M.al,lin(uPal[9])*(.4+.7*mid.r),hk); M.sss*=1.-hk; float dk=smoothstep(.3,.8,vK.y)*(lv?step(.02,h.y):1.); M.al=mix(M.al,lin(uPal[11]),dk); M.ro=mix(M.ro,.35,dk); M.sss*=1.-dk; float fk=smoothstep(.3,.8,vK.w); M.al=mix(M.al,lin(uPal[8])*(.6+.8*mid.r),fk); M.ro=mix(M.ro,.18,fk); }
        n=normalize(n+dn*(.32+rot*.3));
      } else if(m<5){ float we=sin(vO.x*2600.)*sin(vO.y*2600.); M.al*=(.84+.28*mid.r)*(.94+.12*fin.g)*(1.+.12*we/(1.+dist*dist*2.)); vec4 lo=tri(uDet,vO*1.9+.2,w); M.al=mix(M.al,M.al*vec3(.45,.38,.3),smoothstep(.5,.85,lo.g)*(.12+rot*.8)); M.al=mix(M.al,vec3(.035,.004,.003),smoothstep(.66,.84,lo.a*.75+mid.g*.25)*rot*.85); M.sheen=.35; M.ro=.86; n=normalize(n+dn*.28); }
      else if(m==5){ M.al*=.7+.6*mid.r; M.ro=.32+.4*fin.r; } else if(m==6){ M.me=1.; M.ro=.28+.3*mid.r; }
      else if(m==7){ M.al*=mix(vec3(.55,.36,.2),vec3(1.),smoothstep(.15,.75,vA))*(.75+.45*mid.r); M.ro=.16; M.sss=.4; }
      else if(m==8){ M.al*=.45+1.1*mid.r; M.al=mix(M.al,vec3(.4,.2,.12),smoothstep(.6,.72,mid.a)*.4); M.ro=.13+.22*fin.r; M.sss=.7; n=normalize(n+dn*.6); }
      else if(m==9){ M.an=1.; M.al*=.5+.9*tri(uDet,vO*vec3(90.,7.,90.),w).r; M.ro=mix(.42,.2,wet); }
      else if(m==11){ M.ro=.3; } else if(m==12){ M.al*=(.7+.5*big.r)*(1.-.5*smoothstep(.55,.7,mid.g)); M.ro=.42; n=normalize(n+dn*.2); }
      if(dot(uPal[0],vec3(1.))<.05){ M.ro=.95; M.al*=.4; M.sss=0.; } M.ro=mix(M.ro,M.ro*.4,wet); M.al*=mix(1.,.6,wet*float(m<5||m==9)); M.al*=lin(uCol.rgb); }
    float NV=max(dot(n,v),.001),a=max(M.ro*M.ro,.003),a2=a*a; vec3 F0=mix(vec3(.04),M.al,M.me),df=M.al*(1.-M.me); vec3 L=vec3(0.); float cav=mix(1.,ao,.85);
    for(int i=0;i<uNL;i++){ vec3 d=uLP[i].xyz-vP; float r=length(d); d/=r; float wi=clamp(1.-pow(r/uLP[i].w,4.),0.,1.); float at=wi*wi/(r*r+.36); if(at<.0004) continue; float sp=uLD[i].w; if(sp>-1.){ at*=smoothstep(sp,mix(sp,1.,.45),dot(-d,uLD[i].xyz)); if(at<=0.) continue; }
      float nl=dot(n,d); if(nl>-.4){ float si=uLC[i].w; if(si>.5 && nl>-.3){ if(si<1.5 && uShOn.x>.5) at*=shadow(uS0,uD0,uSV0,vP,n,uSn0); else if(si>1.5 && uShOn.y>.5) at*=shadow(uS1,uD1,uSV1,vP,n,uSn1); }
        vec3 li=uLC[i].rgb*at; vec3 wr=vec3(.42,.16,.1)*M.sss; vec3 D=clamp((vec3(nl)+wr)/(1.+wr),0.,1.); if(M.sss>0.) D=mix(vec3(max(nl,0.)),D*D*(3.-2.*D)*.35+D*.65,.85); else D=vec3(max(nl,0.));
        vec3 h=normalize(d+v); float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.); float sp2; if(M.an>.5){ vec3 T=normalize(vec3(0.,-1.,0.)-n*dot(vec3(0.,-1.,0.),n)+vec3(.0001)); float th=dot(T,h); sp2=pow(sqrt(max(1.-th*th,0.)),mix(60.,160.,1.-M.ro))*.55*max(nl+.2,0.); L+=li*(df*D+lin(vec3(.5,.45,.4))*sp2*.35)*cav; continue; }
        float q=nh*nh*(a2-1.)+1.,Dg=a2/(3.1416*q*q),k=a*.5,nlc=max(nl,0.),G=1./((nlc*(1.-k)+k)*(NV*(1.-k)+k)*4.); vec3 F=F0+(1.-F0)*pow(1.-vh,5.); vec3 sh=vec3(M.sheen*pow(1.-NV,3.)*.5)*df; L+=li*cav*((df+sh)*D*.95+min(F*Dg*G,vec3(24.))*nlc); } }
    vec3 am=uAmb*(.6+.4*n.y); L+=am*(df*mix(1.,ao*ao,.8)+(F0+(1.-F0)*pow(1.-NV,5.)*(1.-M.ro)*.5)*cav*(1.2-M.ro)); vec3 c=L+emi; float f=1.-exp(-dist*uFog); c=mix(c,uFogC,f*(uEmis>0.?.35:1.)); o=vec4(c,alpha);
  }`;
  const PV = H + `layout(location=0) in vec2 a; out vec2 u; void main(){ u=a*.5+.5; gl_Position=vec4(a,0.,1.); }`;
  const AOF = H + `in vec2 u; out vec4 o; uniform sampler2D uD; uniform vec4 uP; uniform vec2 uR; uniform int uN; // tan half fov x,y, near, far
  float z(vec2 q){ float d=texture(uD,q).r*2.-1.; return 2.*uP.z*uP.w/(uP.w+uP.z-d*(uP.w-uP.z)); } vec3 pos(vec2 q){ q=(floor(q*uR)+.5)/uR; float d=z(q); return vec3((q*2.-1.)*uP.xy*d,-d); }
  void main(){ vec2 c=(floor(u*uR+.25)+.5)/uR; vec3 p=pos(c); if(-p.z>uP.w*.9){ o=vec4(1.); return; } vec2 e=1./uR; vec3 dx=pos(c+vec2(e.x,0.))-p,dX=p-pos(c-vec2(e.x,0.)),dy=pos(c+vec2(0.,e.y))-p,dY=p-pos(c-vec2(0.,e.y)); dx=abs(dx.z)<abs(dX.z)?dx:dX; dy=abs(dy.z)<abs(dY.z)?dy:dY; vec3 n=normalize(cross(dx,dy)); float an=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283,s=0.; float R=.34; vec2 rr=R/(uP.xy*-p.z)*.5; rr=min(rr,vec2(.16));
    for(int i=0;i<uN;i++){ float k=(float(i)+.6)/float(uN),t=an+float(i)*2.399; vec3 q=pos(u+vec2(cos(t),sin(t))*rr*k)-p; float l=length(q); s+=max(dot(n,q/l)-.06,0.)*smoothstep(R*2.2,R*.35,l); } o=vec4(pow(clamp(1.-s/float(uN)*2.1,0.,1.),1.35)); }`;
  const DNF = H + `in vec2 u; out vec4 o; uniform sampler2D uS; uniform vec2 uR; uniform float uT; void main(){ vec2 e=1./uR; vec3 c=texture(uS,u).rgb*.25; vec3 d=vec3(0.); for(int i=0;i<4;i++){ vec2 q=vec2(i%2==0?-1.:1.,i<2?-1.:1.); c+=texture(uS,u+q*e).rgb*.125; d+=texture(uS,u+q*e*2.).rgb*.0625; } c+=d; c=min(c,vec3(60.)); if(uT>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(l-uT,0.)/(l+.001); } o=vec4(c,1.); }`;
  const UPF = H + `in vec2 u; out vec4 o; uniform sampler2D uS; uniform vec2 uR; uniform float uK; void main(){ vec2 e=1./uR; vec3 c=texture(uS,u).rgb*4.; for(int i=0;i<4;i++){ float s=i%2==0?1.:-1.; vec2 q=i<2?vec2(s,0.):vec2(0.,s); c+=texture(uS,u+q*e).rgb*2.; c+=texture(uS,u+vec2(i%2==0?-1.:1.,i<2?-1.:1.)*e).rgb; } o=vec4(c/16.*uK,1.); }`;
  const PFS = H + `in vec2 u; out vec4 o; uniform sampler2D uS,uB,uD,uA,uH; uniform vec2 uR,uTan,uDof; uniform float uHz; uniform vec4 uFl,uLP[7],uVC[7]; uniform vec3 uE,uX,uY,uZ; uniform float uT,uAb,uDark,uGr,uGl,uEx,uPk,uAoOn,uNr,uFr,uBl; uniform int uNV;
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec3 gt(vec3 x,float P){ float m=.22,l0=(P-m)*.4,S0=m+l0,C=-(P/(P-S0))/P; vec3 w0=1.-smoothstep(vec3(0.),vec3(m),x),w2=step(vec3(S0),x),w1=1.-w0-w2; return m*pow(max(x,0.)/m,vec3(1.3))*w0+x*w1+(P-(P-S0)*exp(C*(x-S0)))*w2; }
  vec3 enc(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(vec3(.0031308),c)); }
  float depth(vec2 q){ float dz=textureLod(uD,q,0.).r*2.-1.; return 2.*uNr*uFr/(uFr+uNr-dz*(uFr-uNr)); }
  void main(){ vec2 q=u; if(uGl>0.){ float row=floor(q.y*64.+floor(uT*9.)*3.); q.x+=(h(vec2(row,floor(uT*18.)))-.5)*step(1.-uGl*.42,h(vec2(row*3.1,floor(uT*14.))))*.075*uGl; }
    vec2 c=q-.5; float r2=dot(c,c); vec2 ab=c*(.0006+uAb*.011)*(.4+r2*2.6); vec3 s; if(uDof.x>.001){ float zf=uDof.y,z0=depth(q),co=clamp((z0-zf-.25)/(z0+.3),0.,1.)*uDof.x; s=texture(uS,q).rgb; float wn=1.; if(co>.01){ float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283; vec2 as=vec2(uR.y/uR.x,1.)*.021*co; for(int i=0;i<24;i++){ float t=a+float(i)*2.4; vec2 p=q+vec2(cos(t),sin(t))*sqrt((float(i)+.5)/24.)*as; float w=smoothstep(zf+.05,zf+.4,depth(p)); s+=min(textureLod(uS,p,0.).rgb,12.)*w; wn+=w; } } s/=wn; } else s=vec3(texture(uS,q+ab).r,texture(uS,q).g,texture(uS,q-ab).b);
    float dz=texture(uD,q).r*2.-1.,d=2.*uNr*uFr/(uFr+uNr-dz*(uFr-uNr)); vec3 ray=uZ+uX*(q.x*2.-1.)*uTan.x+uY*(q.y*2.-1.)*uTan.y; float rl=length(ray); ray/=rl; d*=rl;
    if(uAoOn>.5){ vec2 e=1.5/uR; float a=0.; for(int i=0;i<4;i++) a+=texture(uA,q+vec2(i%2==0?-1.:1.,i<2?-1.:1.)*e).r; a*=.25; float lum=dot(s,vec3(.3,.6,.1)); s*=mix(a,1.,clamp(lum*.35-.2,0.,1.)); }
    for(int i=0;i<uNV;i++){ vec3 e=uLP[i].xyz-uE; float b=dot(e,ray),k=max(dot(e,e)-b*b,.0009),t0=max(0.,uVC[i].w); if(d<=t0) continue; float sq=sqrt(k),v=(atan((d-b)/sq)-atan((t0-b)/sq))/sq; s+=uVC[i].rgb*max(v,0.)*uLP[i].w; }
    if(uHz>.5) s+=texture(uH,q).rgb; s+=texture(uB,q).rgb*uBl; s*=uEx; s*=1.-smoothstep(.12,.72,r2)*.72; s*=1.-uDark; s=mix(s,uFl.rgb,uFl.a);
    float l=dot(s,vec3(.2126,.7152,.0722)); s=mix(vec3(l),s,1.-.22*smoothstep(.06,.0,l)); s*=mix(vec3(.92,1.,1.08),vec3(1.04,1.,.96),smoothstep(.02,.4,l)); s=gt(s,uPk);
    vec3 e=enc(s); float g=(h(gl_FragCoord.xy+floor(uT*24.)*vec2(17.3,41.7))+h(gl_FragCoord.yx+floor(uT*24.)*vec2(9.1,23.9))-1.)*uGr; e+=g*(.35+.65*smoothstep(.7,.05,l)); e+=(h(gl_FragCoord.xy*1.7)-.5)/255.; o=vec4(max(e,0.),1.); }`;

  // Light through haze: walk along each view ray and ask the shadow maps whether the lamp can see that point.
  const HZF = H + `in vec2 u; out vec4 o; uniform sampler2D uD; uniform sampler2DShadow uS0,uS1; uniform mat4 uSV0,uSV1; uniform vec4 uLP[2],uLC[2],uLD[2]; uniform vec2 uTan,uK; uniform vec3 uE,uX,uY,uZ; // uK: density, time
  float lit(sampler2DShadow s,vec3 c){ return textureLod(s,c,0.); }
  void main(){ float dz=texture(uD,u).r*2.-1.,d=2.*.05*60./(60.05-dz*59.95); vec3 ray=uZ+uX*(u.x*2.-1.)*uTan.x+uY*(u.y*2.-1.)*uTan.y; float rl=length(ray); ray/=rl; d=min(d*rl,15.); const int N=22; float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),st=d/float(N); vec3 sum=vec3(0.);
    for(int q=0;q<N;q++){ float t=(float(q)+jit)*st; vec3 p=uE+ray*t; float drift=.75+.25*sin(p.x*3.1+uK.y*.21+sin(p.y*2.3+uK.y*.17)*1.7+p.z*1.3);
      for(int l=0;l<2;l++){ if(uLC[l].w<.5) continue; vec3 v=uLP[l].xyz-p; float r=length(v); v/=r; float w=clamp(1.-pow(r/uLP[l].w,4.),0.,1.),at=w*w/(r*r+.35); if(uLD[l].w>-1.) at*=smoothstep(uLD[l].w,mix(uLD[l].w,1.,.45),dot(-v,uLD[l].xyz)); if(at<.0005) continue;
        vec4 c=(l==1?uSV1:uSV0)*vec4(p,1.); if(c.w<=0.) continue; vec3 z=c.xyz/c.w*.5+.5; if(any(lessThan(z.xy,vec2(0.)))||any(greaterThan(z.xy,vec2(1.)))) continue; z.z-=.001; at*=l==1?lit(uS1,z):lit(uS0,z);
        float mu=dot(ray,-v),g=.45,ph=(1.-g*g)/pow(max(1.+g*g+2.*g*mu,.01),1.5); sum+=uLC[l].rgb*at*ph*drift; } }
    o=vec4(min(sum*st*uK.x,vec3(8.)),1.); }`;
  const SOF = H + `in vec2 u; out vec4 o; uniform sampler2D uS,uD; uniform vec2 uR; float dd(vec2 q){ return 1./(1.0008-textureLod(uD,q,0.).r); } void main(){ vec2 e=1./uR; float z0=dd(u),n=0.; vec3 c=vec3(0.); for(int y=-2;y<3;y++) for(int x=-2;x<3;x++){ vec2 q=u+vec2(x,y)*e; float z=dd(q),w=exp(-abs(z-z0)/(z0*.06))+.001; c+=textureLod(uS,q,0.).rgb*w; n+=w; } o=vec4(c/n,1.); }`;

  // cap: most pixels to draw. tap: shadow samples. Automatic starts from what the device looks like and then follows the clock.
  const LEVEL = { low: { cap: 9e5, ms: 0, ao: 0, refl: .5, lod: 1, shadow: 1024, tap: 8, haze: 0 }, medium: { cap: 2.2e6, ms: 4, ao: 1, aoN: 12, refl: .5, lod: 0, shadow: 2048, tap: 10, haze: 0 }, high: { cap: 4.6e6, ms: 4, ao: 1, aoN: 14, refl: .5, lod: 0, shadow: 2048, tap: 12, haze: 1 }, ultra: { cap: 1.5e7, ms: 4, ao: 1, aoN: 24, refl: 1, lod: 0, shadow: 4096, tap: 20, haze: 1 } };
  const POCKET = { low: { cap: 6e5, shadow: 512 }, medium: { cap: 1.3e6, ms: 2, aoN: 10, lod: 1, shadow: 1024, tap: 8 }, high: { cap: 2.4e6, aoN: 12, shadow: 1024, tap: 10 }, ultra: { cap: 4e6, shadow: 2048, tap: 16 } }, STEPS = ['low', 'medium', 'high', 'ultra'];

  CAP.initGL = canvas => {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) return null; const flt = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_float_linear'); const an = gl.getExtension('EXT_texture_filter_anisotropic');
    const parallel = gl.getExtension('KHR_parallel_shader_compile'), wait = [];
    // Some machines cannot compare shadow depths by themselves and call everything dark. Try it once, and do it by hand there.
    const byHand = (() => { const t = gl.createTexture(), c = gl.createTexture(), a = gl.createFramebuffer(), b = gl.createFramebuffer(), p = gl.createProgram(), out = new Uint8Array(4); try {
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 4, 4); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, a); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.clearDepth(.5); gl.clear(gl.DEPTH_BUFFER_BIT); gl.clearDepth(1);
      for (const [k, x] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.); }'], [gl.FRAGMENT_SHADER, H + 'uniform sampler2DShadow s; out vec4 o; void main(){ o=vec4(textureLod(s,vec3(.5,.5,.2),0.),textureLod(s,vec3(.5,.5,.8),0.),0.,1.); }']]) { const q = gl.createShader(k); gl.shaderSource(q, x); gl.compileShader(q); gl.attachShader(p, q); gl.deleteShader(q); }
      gl.linkProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.bindTexture(gl.TEXTURE_2D, c); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); gl.bindTexture(gl.TEXTURE_2D, t); gl.viewport(0, 0, 1, 1); gl.useProgram(p); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, out); return !(out[0] > 200 && out[1] < 50);
    } finally { gl.useProgram(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteProgram(p); gl.deleteTexture(t); gl.deleteTexture(c); gl.deleteFramebuffer(a); gl.deleteFramebuffer(b); } })();
    const prog = CAP.prog = (v, f) => { if (byHand) f = f.replace('precision highp sampler2DShadow;', '').replaceAll('sampler2DShadow', 'sampler2D').replace('return textureLod(s,c,0.);', 'return step(c.z,textureLod(s,c.xy,0.).r);');
      const p = gl.createProgram(), sh = [];
      for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); sh.push(x); }
      gl.linkProgram(p); let u = null; const o = { p, get u() { if (u) return u;
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.isContextLost() ? 'The graphics card stopped responding.' : sh.map(x => gl.getShaderInfoLog(x)).join('\n') + gl.getProgramInfoLog(p)); const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); u = {};
        for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm.replace('[0]', '')] = gl.getUniformLocation(p, nm); } for (const x of sh) gl.deleteShader(x); return u; } };
      wait.push(o); return o;
    };
    const P = { st: prog(VS, FS), sk: prog(VSK, FS), dst: prog(VS, FD), dsk: prog(VSK, FD), post: prog(PV, PFS), ao: prog(PV, AOF), dn: prog(PV, DNF), up: prog(PV, UPF), hz: prog(PV, HZF), so: prog(PV, SOF) };
    const par = (t, min, mag, wrap) => { gl.texParameteri(t, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(t, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(t, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(t, gl.TEXTURE_WRAP_T, wrap); };
    const FMT = flt ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
    // o: depth texture, mips, samples
    const target = (w0, h0, o = {}) => { const T = { w: 0, h: 0, ms: 0, tex: null, dep: null, fb: gl.createFramebuffer(), msfb: null };
      T.size = (w, h, ms = o.ms || 0) => { w = Math.max(2, w | 0); h = Math.max(2, h | 0); if (w === T.w && h === T.h && ms === T.ms) return; T.w = w; T.h = h; T.ms = ms; for (const k of ['tex', 'dep']) if (T[k]) gl.deleteTexture(T[k]); if (T.msfb) { gl.deleteFramebuffer(T.msfb); gl.deleteRenderbuffer(T.rc); gl.deleteRenderbuffer(T.rd); T.msfb = null; }
        gl.activeTexture(gl.TEXTURE0); T.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.tex); const lv = o.mips ? Math.min(7, Math.floor(Math.log2(Math.max(w, h)))) : 1, f = o.fmt || FMT; gl.texStorage2D(gl.TEXTURE_2D, lv, f[0], w, h); par(gl.TEXTURE_2D, o.mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.tex, 0); if (o.depth) { T.dep = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.dep); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h); par(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST, gl.CLAMP_TO_EDGE); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, T.dep, 0); }
        if (ms > 1) { T.msfb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.msfb); T.rc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, f[0], w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, T.rc); T.rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.rd); }
        T.levels = lv; };
      T.resolve = () => { if (T.msfb) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.msfb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.fb); gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); } if (o.mips) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.tex); gl.generateMipmap(gl.TEXTURE_2D); } R.last = null; };
      T.size(w0, h0); return T; };
    const shadowMap = n => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n); par(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); return { t, fb, n, vp: M4.ident() }; };
    let R; const tri = gl.createVertexArray(); gl.bindVertexArray(tri); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    const small = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 1100), shad = [shadowMap(1024), shadowMap(1024)], sn = [[.1, 10, 1, .05], [.1, 10, 1, .05]]; let haze = [null, null], fogD = 0, tgt = null;
    const raw = gl.createSampler(); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.NONE]]) gl.samplerParameteri(raw, k, v); gl.bindSampler(6, raw); gl.bindSampler(7, raw); if (byHand) { gl.bindSampler(4, raw); gl.bindSampler(5, raw); }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info'), chip = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)), weak = /swiftshader|llvmpipe|software|basic render/i.test(chip), modest = /intel|mali|adreno|powervr|uhd|iris/i.test(chip);
    const clock = gl.getExtension('EXT_disjoint_timer_query_webgl2'), Q = { on: false, busy: [], free: [], ms: 0 }; // real time on the graphics chip, where the browser will say
    let depth = false, cur = null, frame = null;
    R = CAP.R = {
      gl, canvas, small, hdr: null, peak: 1, chip, dof: [0, 2], kGrain: 1, kLight: 1, q: { mode: 'auto', level: 'high', scale: 1, ...LEVEL.high }, LEVEL, fx: { ab: 0, dark: 0, grain: .02, glitch: 0, flash: [0, 0, 0, 0], ex: 1 }, white: [1, 1, 1], uv0: [1, 1, 0, 0], shad,
      mesh(geo) {
        const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.v), gl.STATIC_DRAW);
        [[3, 0], [3, 12], [2, 24], [3, 32]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o); });
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(geo.i), gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, vb, ib, n: geo.i.length };
      },
      freeMesh(m) { gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); },
      // a sculpted mesh, already unpacked by web/worker.js
      sculpted(h, b, I) { const S = 20, n = h.n; const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, b, gl.STATIC_DRAW); [[3, gl.UNSIGNED_SHORT, true, 0], [3, gl.BYTE, true, 8], [2, gl.UNSIGNED_BYTE, false, 11], [2, gl.UNSIGNED_BYTE, false, 13], [1, gl.UNSIGNED_BYTE, true, 15]].forEach(([c, t, nm, of], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, c, t, nm, S, of); }); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.STATIC_DRAW); gl.bindVertexArray(null); return { vao, n: h.i, it: n < 65536 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, lo: h.lo, sc: h.sc }; },
      // a surface: a = colour, n = normal.xy, roughness, metalness; tri = repeats per metre for box mapping
      tex(cv, { repeat = true, into = null, rough = .8, metal = 0, srgb = true } = {}) { gl.activeTexture(gl.TEXTURE0); const t = into ? into.a : gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); par(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); R.last = null; if (into) return into; return { a: t, n: R.solid([128, 128, Math.round(rough * 255), Math.round(metal * 255)]), tri: 0 }; },
      solid(c) { const k = c.join(); R.sol = R.sol || {}; if (R.sol[k]) return R.sol[k]; const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c)); par(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST, gl.REPEAT); R.last = null; return R.sol[k] = t; },
      // run a painting shader once: writes colour, then turns its height into a normal map
      bake(p, w, h, set, depthK = 1, tri3 = 0, raw = false) { const mk = (f, mip) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, f, w, h); par(gl.TEXTURE_2D, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST, mip ? gl.LINEAR : gl.NEAREST, gl.REPEAT); if (mip && an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
        const a = mk(raw ? gl.RGBA8 : gl.SRGB8_ALPHA8, 1), hh = mk(flt ? gl.RGBA16F : gl.RGBA8, 0), n = mk(gl.RGBA8, 1), fb = gl.createFramebuffer(); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.viewport(0, 0, w, h); gl.bindVertexArray(tri); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, hh, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.useProgram(p.paint.p); gl.uniform2f(p.paint.u.uR, w, h); set(p.paint.u, gl); gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, n, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.useProgram(p.nrm.p); gl.bindTexture(gl.TEXTURE_2D, hh); gl.uniform1i(p.nrm.u.uS, 0); gl.uniform2f(p.nrm.u.uR, w, h); gl.uniform1f(p.nrm.u.uK, depthK); gl.drawArrays(gl.TRIANGLES, 0, 3); for (const t of [a, n]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); } gl.deleteFramebuffer(fb); gl.deleteTexture(hh); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); R.last = null; R.lastVao = null; return { a, n, tri: tri3 }; },
      bakeSoon(p, w, h, set, depthK, done) { const mk = (f, mip) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, f, w, h); par(gl.TEXTURE_2D, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST, mip ? gl.LINEAR : gl.NEAREST, gl.REPEAT); if (mip && an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
        const N = w > 1024 ? 16 : 6; let a, hh, n, fb, i = 0, dead = false; const strip = (k, of) => { const y = Math.floor(h * k / of), y1 = Math.floor(h * (k + 1) / of); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, w, y1 - y); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.viewport(0, 0, w, h); gl.bindVertexArray(tri); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); }, clean = () => { gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); cur = null; R.last = null; R.lastVao = null; };
        const job = () => { if (dead) { if (fb) { gl.deleteFramebuffer(fb); for (const t of [a, hh, n]) gl.deleteTexture(t); } return true; }
          if (!fb) { a = mk(gl.SRGB8_ALPHA8, 1); hh = mk(flt ? gl.RGBA16F : gl.RGBA8, 0); n = mk(gl.RGBA8, 1); fb = gl.createFramebuffer(); R.last = null; return false; }
          if (i < N) { strip(i, N); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, hh, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.useProgram(p.paint.p); gl.uniform2f(p.paint.u.uR, w, h); set(p.paint.u, gl); gl.drawArrays(gl.TRIANGLES, 0, 3); clean(); i++; return false; }
          if (i < N + 4) { strip(i - N, 4); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, n, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]); gl.useProgram(p.nrm.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hh); gl.uniform1i(p.nrm.u.uS, 0); gl.uniform2f(p.nrm.u.uR, w, h); gl.uniform1f(p.nrm.u.uK, depthK); gl.drawArrays(gl.TRIANGLES, 0, 3); clean(); i++; return false; }
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, i === N + 4 ? a : n); gl.generateMipmap(gl.TEXTURE_2D); R.last = null; if (i++ === N + 4) return false; gl.deleteFramebuffer(fb); gl.deleteTexture(hh); done({ a, n, tri: 0 }); return true; };
        R.jobs.push(job); return () => { dead = true; }; },
      freeTex(t) { gl.deleteTexture(t.a); if (t.own !== false) gl.deleteTexture(t.n); R.last = null; },
      use(p) { if (cur !== p) { cur = p; gl.useProgram(p.p); R.last = null; R.lastVao = null; } return p.u; },
      // shared per-pass state, sent to both the static and the skinned program
      each(f) { for (const p of depth ? [P.dst, P.dsk] : [P.st, P.sk]) f(R.use(p)); },
      shadow(i, p, dir, fov, near, far, draw) { const s = shad[i], yaw = Math.atan2(dir[0], -dir[2]), pit = Math.asin(V.clamp(dir[1], -1, 1)); s.vp = M4.mul(M4.persp(fov, 1, near, far), M4.view(p, yaw, pit)); sn[i] = [near, far, 1 / Math.tan(fov / 2), i ? .075 : .11]; gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb); gl.viewport(0, 0, s.n, s.n); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(s.n < 2048 ? 6 : 2.2, 5); depth = true; R.each(u => { gl.uniformMatrix4fv(u.uVP, false, s.vp); if (u.uTex) gl.uniform1i(u.uTex, 0); }); draw(); depth = false; gl.disable(gl.POLYGON_OFFSET_FILL); s.on = 1; },
      begin(T, cam, clear, shOn = [0, 0]) { tgt = T; if (T === R.scr) haze = [null, null];
        gl.bindFramebuffer(gl.FRAMEBUFFER, T.msfb || T.fb); gl.viewport(0, 0, T.w, T.h); gl.depthMask(true); gl.clearColor(...clear, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); depth = false;
        let vw = M4.view(cam.p, cam.yaw, cam.pitch, cam.roll || 0); R.inRefl = !!cam.flip; if (cam.flip) { vw = vw.slice(); for (let i = 4; i < 8; i++) vw[i] *= -1; } const eye = cam.flip ? [cam.p[0], -cam.p[1], cam.p[2]] : cam.p; R.vp = M4.mul(M4.persp(cam.fov, cam.asp, .05, 60), vw); R.cam = cam;
        for (const [k, t] of [[2, CAP.T && CAP.T.detail.a], [3, T === R.refl || !R.refl ? R.solid([0, 0, 0, 255]) : R.refl.tex], [4, shad[0].t], [5, shad[1].t], [6, shad[0].t], [7, shad[1].t]]) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); }
        R.each(u => { gl.uniformMatrix4fv(u.uVP, false, R.vp); gl.uniform3fv(u.uEye, eye); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uNrm, 1); gl.uniform1i(u.uDet, 2); gl.uniform1i(u.uRefl, 3); gl.uniform1i(u.uS0, 4); gl.uniform1i(u.uS1, 5); gl.uniform1i(u.uD0, 6); gl.uniform1i(u.uD1, 7); gl.uniform4fv(u.uSn0, sn[0]); gl.uniform4fv(u.uSn1, sn[1]); gl.uniform1i(u.uTap, R.q.tap); gl.uniformMatrix4fv(u.uSV0, false, shad[0].vp); gl.uniformMatrix4fv(u.uSV1, false, shad[1].vp); gl.uniform2fv(u.uShOn, shOn); gl.uniform2f(u.uRes, T.w, T.h); gl.uniform1f(u.uAoK, 1); }); R.blend(0);
      },
      // g = { amb, fog, fogC, lights: [{ p, c, r, sh?, dir?, cone? }] }
      group(g) {
        const n = Math.min(NL, g.lights.length), lp = new Float32Array(NL * 4), lc = new Float32Array(NL * 4), ld = new Float32Array(NL * 4).fill(-2); for (let i = 0; i < n; i++) { const l = g.lights[i]; lp.set(l.p, i * 4); lp[i * 4 + 3] = l.r; lc.set(l.c, i * 4); lc[i * 4 + 3] = l.sh || 0; if (l.dir) { ld.set(l.dir, i * 4); ld[i * 4 + 3] = l.cone; } if (l.sh && tgt === R.scr && !haze[l.sh - 1]) { haze[l.sh - 1] = l; fogD = g.fog; } }
        R.each(u => { gl.uniform3fv(u.uAmb, g.amb); gl.uniform1f(u.uFog, g.fog); gl.uniform3fv(u.uFogC, g.fogC); gl.uniform1i(u.uNL, n); gl.uniform4fv(u.uLP, lp); gl.uniform4fv(u.uLC, lc); gl.uniform4fv(u.uLD, ld); });
      },
      blend(m) { // 0 opaque, 1 alpha, 2 additive
        if (m) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, m === 2 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); } else { gl.disable(gl.BLEND); gl.depthMask(true); }
      },
      bind(t) { if (R.last !== t) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.n); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.a); R.last = t; } },
      draw(mesh, m, tex, col = R.white, emis = 0, a = 1, uv = R.uv0, refl = 0) {
        if (depth) { if (a < .99 || emis) return; const u = R.use(P.dst); gl.uniformMatrix4fv(u.uM, false, m); gl.uniform4fv(u.uUV, uv); gl.uniform1f(u.uCut, 0); }
        else { const u = R.use(P.st); R.bind(tex); gl.uniform1i(u.uKind, 0); gl.uniformMatrix4fv(u.uM, false, m); gl.uniform4f(u.uCol, col[0], col[1], col[2], a); gl.uniform1f(u.uEmis, emis); gl.uniform4fv(u.uUV, uv); gl.uniform1f(u.uTri, tex.tri || 0); gl.uniform1f(u.uRK, refl); }
        if (R.lastVao !== mesh.vao) { gl.bindVertexArray(mesh.vao); R.lastVao = mesh.vao; } gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_INT, 0);
      },
      // look = { pal: Float32Array(39), skin: [rot, wet, stubble, head], tint }
      skinned(mesh, bones, look) { const u = R.use(depth ? P.dsk : P.sk); gl.uniform3fv(u.uLo, mesh.lo); gl.uniform3fv(u.uSc, mesh.sc); gl.uniformMatrix4fv(u.uB, false, bones); if (depth) gl.uniform1f(u.uCut, 0); else { R.bind(CAP.T.pores); gl.uniform1i(u.uKind, 1); gl.uniform3fv(u.uPal, look.pal); gl.uniform4fv(u.uSkin, look.skin); gl.uniform4f(u.uEyeP, look.clip || -9, 0, 0, 0); gl.uniform4f(u.uCol, ...(look.tint || R.white), 1); gl.uniform1f(u.uEmis, 0); gl.uniform1f(u.uTri, 0); gl.uniform1f(u.uRK, 0); } if (R.lastVao !== mesh.vao) { gl.bindVertexArray(mesh.vao); R.lastVao = mesh.vao; } gl.drawElements(gl.TRIANGLES, mesh.n, mesh.it, 0); R.tris = (R.tris || 0) + mesh.n / 3; },
      eye(mesh, m, iris, p, ao = 1) { if (depth) return; const u = R.use(P.st); R.bind(CAP.T.white); gl.uniform1i(u.uKind, 2); gl.uniformMatrix4fv(u.uM, false, m); gl.uniform4f(u.uCol, 1, 1, 1, 1); gl.uniform4fv(u.uEyeP, p); gl.uniform4fv(u.uUV, R.uv0); const a = new Float32Array(39); a.set(iris); gl.uniform3fv(u.uPal, a); gl.uniform1f(u.uAoK, 1); if (R.lastVao !== mesh.vao) { gl.bindVertexArray(mesh.vao); R.lastVao = mesh.vao; } gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_INT, 0); },
      get depthPass() { return depth; },
      full(p, w, h, fb, set) { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); const u = R.use(p); gl.bindVertexArray(tri); set(u); gl.drawArrays(gl.TRIANGLES, 0, 3); R.lastVao = null; R.last = null; },
      texAt(i, t, loc) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, i); },
      // vol = [{ p, c, k, t0 }] lamps that glow in the haze
      present(time, vol = []) {
        const f = R.fx, S = R.scr, c = R.cam0 || R.cam, th = Math.tan(c.fov / 2), tan = [th * c.asp, th]; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(false); S.resolve();
        if (R.q.ao) { R.ao.size(S.w >> 1, S.h >> 1); R.full(P.ao, R.ao.w, R.ao.h, R.ao.fb, u => { R.texAt(0, S.dep, u.uD); gl.uniform4f(u.uP, tan[0], tan[1], .05, 60); gl.uniform2f(u.uR, S.w, S.h); gl.uniform1i(u.uN, R.q.aoN); }); }
        const m = M4.view([0, 0, 0], c.yaw, c.pitch, c.roll || 0), axes = u => { gl.uniform2fv(u.uTan, tan); gl.uniform3fv(u.uE, c.p); gl.uniform3f(u.uX, m[0], m[4], m[8]); gl.uniform3f(u.uY, m[1], m[5], m[9]); gl.uniform3f(u.uZ, -m[2], -m[6], -m[10]); }, hz = R.q.haze && (haze[0] || haze[1]);
        if (hz) { const [A, B] = R.hz; A.size(S.w >> 1, S.h >> 1); B.size(S.w >> 1, S.h >> 1); R.full(P.hz, A.w, A.h, A.fb, u => { R.texAt(0, S.dep, u.uD); R.texAt(4, shad[0].t, u.uS0); R.texAt(5, shad[1].t, u.uS1); axes(u); gl.uniformMatrix4fv(u.uSV0, false, shad[0].vp); gl.uniformMatrix4fv(u.uSV1, false, shad[1].vp); gl.uniform2f(u.uK, fogD * .16, time % 60); const lp = new Float32Array(8), lc = new Float32Array(8), ld = new Float32Array(8).fill(-2); haze.forEach((l, i) => { if (!l) return; lp.set(l.p, i * 4); lp[i * 4 + 3] = l.r; lc.set(l.c, i * 4); lc[i * 4 + 3] = 1; if (l.dir) { ld.set(l.dir, i * 4); ld[i * 4 + 3] = l.cone; } }); gl.uniform4fv(u.uLP, lp); gl.uniform4fv(u.uLC, lc); gl.uniform4fv(u.uLD, ld); });
          R.full(P.so, B.w, B.h, B.fb, u => { R.texAt(0, A.tex, u.uS); R.texAt(1, S.dep, u.uD); gl.uniform2f(u.uR, A.w, A.h); }); }
        let src = S, w = S.w >> 1, h = S.h >> 1; const n = R.bl.length; for (let i = 0; i < n; i++) { const b = R.bl[i]; b.size(w, h); R.full(P.dn, b.w, b.h, b.fb, u => { R.texAt(0, src.tex, u.uS); gl.uniform2f(u.uR, src.w, src.h); gl.uniform1f(u.uT, i ? 0 : .55); }); src = b; w >>= 1; h >>= 1; }
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = n - 2; i >= 0; i--) { const b = R.bl[i], s = R.bl[i + 1]; R.full(P.up, b.w, b.h, b.fb, u => { R.texAt(0, s.tex, u.uS); gl.uniform2f(u.uR, s.w, s.h); gl.uniform1f(u.uK, .82); }); } gl.disable(gl.BLEND);
        R.full(P.post, canvas.width, canvas.height, null, u => { R.texAt(0, S.tex, u.uS); R.texAt(1, R.bl[0].tex, u.uB); R.texAt(2, S.dep, u.uD); R.texAt(3, R.ao.tex, u.uA); R.texAt(4, hz ? R.hz[1].tex : R.solid([0, 0, 0, 255]), u.uH); gl.uniform1f(u.uHz, hz ? 1 : 0); gl.uniform2fv(u.uDof, R.dof); gl.uniform2f(u.uR, S.w, S.h); axes(u); gl.uniform1f(u.uT, time % 60); gl.uniform1f(u.uAb, f.ab); gl.uniform1f(u.uDark, f.dark); gl.uniform1f(u.uGr, f.grain * R.kGrain); gl.uniform1f(u.uGl, f.glitch); gl.uniform4fv(u.uFl, f.flash); gl.uniform1f(u.uEx, (f.ex ?? 1) * R.kLight); gl.uniform1f(u.uPk, R.peak); gl.uniform1f(u.uAoOn, R.q.ao); gl.uniform1f(u.uNr, .05); gl.uniform1f(u.uFr, 60); gl.uniform1f(u.uBl, .075); const k = Math.min(7, vol.length), lp = new Float32Array(28), vc = new Float32Array(28); for (let i = 0; i < k; i++) { lp.set(vol[i].p, i * 4); lp[i * 4 + 3] = vol[i].k; vc.set(vol[i].c, i * 4); vc[i * 4 + 3] = vol[i].t0 || 0; } gl.uniform1i(u.uNV, k); gl.uniform4fv(u.uLP, lp); gl.uniform4fv(u.uVC, vc); });
        gl.depthMask(true); R.watch(false); if (R.hdr) R.hdr.show(); R.tris = 0; if (R.jobs.length) R.jobs[0]() && R.jobs.shift();
      },
      resize() {
        const w = Math.max(2, canvas.clientWidth), h = Math.max(2, canvas.clientHeight), q = R.q; let k = Math.min(devicePixelRatio || 1, small ? 2.5 : 2); k *= Math.min(1, Math.sqrt(q.cap / (w * k * h * k))); const cw = Math.round(w * k), ch = Math.round(h * k); if (canvas.width !== cw || canvas.height !== ch || R.rebuf) { R.rebuf = 0; canvas.width = cw; canvas.height = ch; if (R.hdr) gl.drawingBufferStorage(gl.RGBA16F, cw, ch); if (R.hdr) R.hdr.size(cw, ch); }
        const s = q.scale; R.scr.size(cw * s, ch * s, q.ms); R.refl.size(cw * s * q.refl, ch * s * q.refl); R.asp = w / h; R.cw = w; R.ch = h; R.watch(true);
      },
      // time one frame in flight at a time
      watch(on) { if (!clock) return; if (on) { while (Q.busy.length && gl.getQueryParameter(Q.busy[0], gl.QUERY_RESULT_AVAILABLE)) { const q = Q.busy.shift(); if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) Q.ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e9; Q.free.push(q); } if (!Q.on && Q.busy.length < 4) { const q = Q.free.pop() || gl.createQuery(); gl.beginQuery(clock.TIME_ELAPSED_EXT, q); Q.busy.push(q); Q.on = true; } } else if (Q.on) { gl.endQuery(clock.TIME_ELAPSED_EXT); Q.on = false; } },
      get gpu() { return Q.ms; },
      // keep it smooth. Only frames that really arrive late count: many chips slow themselves down to save power, so a long time on the graphics chip alone proves nothing
      pace(dt, budget = 1 / 60) { const q = R.q; if (dt > .2 || document.hidden || R.jobs.length || R.busy) return; R.late = (R.late || 0) * .97 + (dt > budget * 1.45 ? .03 : 0); R.held = (R.held || 0) + dt; R.shy = (R.shy || 0) - dt;
        if (R.held > 1 && R.late > .2 && !(Q.ms > 0 && Q.ms < budget * .45)) { R.held = 0; R.late = .05; if (R.giveWay && R.giveWay()) return; R.shy = 45; if (q.scale > .75) q.scale = Math.max(.7, q.scale * .88); else { const i = STEPS.indexOf(q.level); if (i > 0) { R.level(STEPS[i - 1], .95); R.shy = 45; } else if (q.scale > .5) q.scale = Math.max(.5, q.scale * .88); } }
        else if (R.held > 5 && R.late < .02 && q.scale < 1 && R.shy < 0 && !(Q.ms > budget * .8)) { q.scale = Math.min(1, q.scale * 1.08); R.held = 0; }
        else if (R.held > 20 && R.late < .01 && q.mode === 'auto' && R.shy < 0 && STEPS.indexOf(q.level) < STEPS.indexOf(R.best()) && !(Q.ms > budget * .6)) { R.level(STEPS[STEPS.indexOf(q.level) + 1], .8); R.shy = 20; } },
      level(lv, scale = 1) { const mode = R.q.mode; R.q = { mode, level: lv, scale, aoN: 12, ...LEVEL[lv], ...(small ? POCKET[lv] : {}) }; if (shad[0].n !== R.q.shadow) for (const i of [0, 1]) { const old = shad[i]; gl.deleteTexture(old.t); gl.deleteFramebuffer(old.fb); gl.activeTexture(gl.TEXTURE0); shad[i] = shadowMap(R.q.shadow); shad[i].vp = old.vp; } R.last = null; R.rebuf = 1; R.held = 0; R.late = 0; },
      best: () => weak ? 'low' : small || modest ? 'medium' : 'high',
      quality(mode) { R.q.mode = mode; const a = !LEVEL[mode]; R.level(a ? R.best() : mode, a ? .85 : 1); },
      // wait for the shaders without freezing the page
      async ready(tell = () => { }) { const all = wait.splice(0); let n = 0; for (const o of all) { while (parallel && !gl.getProgramParameter(o.p, parallel.COMPLETION_STATUS_KHR) && !gl.isContextLost()) await new Promise(f => setTimeout(f, 12)); o.u; tell(++n / all.length); if (!parallel) await new Promise(f => setTimeout(f)); } },
      jobs: [],
      project(p) { const m = R.vpMain || R.vp, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w <= .05) return null; return [((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5) * R.cw, (.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5) * R.ch, w]; },
      byHand, canHDR: () => !!(flt && gl.drawingBufferStorage && navigator.gpu && window.matchMedia && matchMedia('(dynamic-range: high)').matches),
      // Show frames through a WebGPU canvas in extended range, so lamps and eyes go brighter than page white.
      async enableHDR(on) { R.wantHDR = on;
        const drop = () => { if (R.hdr) { R.hdr.cv.remove(); R.hdr = null; } R.peak = 1; R.rebuf = 1; canvas.style.opacity = ''; try { gl.drawingBufferStorage(gl.RGBA8, canvas.width, canvas.height); } catch (e) { } }; if (!on) { drop(); return false; } if (R.hdr || R.hdrWait) return true;
        R.hdrWait = 1; try { if (!R.canHDR()) return false; const ad = await navigator.gpu.requestAdapter(), dev = ad && await ad.requestDevice(); if (!dev || !R.wantHDR) return false; const cv = document.createElement('canvas'), cx = cv.getContext('webgpu'); cv.id = 'hdr'; cv.setAttribute('aria-hidden', 'true'); cv.width = canvas.width; cv.height = canvas.height; cx.configure({ device: dev, format: 'rgba16float', alphaMode: 'opaque', colorSpace: 'srgb', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST, toneMapping: { mode: 'extended' } }); if (cx.getConfiguration && (cx.getConfiguration().toneMapping || {}).mode !== 'extended') return false; gl.getError(); gl.drawingBufferStorage(gl.RGBA16F, canvas.width, canvas.height); if (gl.getError()) { gl.drawingBufferStorage(gl.RGBA8, canvas.width, canvas.height); return false; }
          canvas.after(cv); R.hdr = { cv, dev, size(w, h) { cv.width = w; cv.height = h; }, show() { dev.queue.copyExternalImageToTexture({ source: canvas }, { texture: cx.getCurrentTexture(), colorSpace: 'srgb' }, [cv.width, cv.height]); } }; dev.lost.then(() => drop()); dev.onuncapturederror = () => drop(); R.peak = 3.2; R.rebuf = 1; return true; } catch (e) { drop(); return false; } finally { R.hdrWait = 0; }
      },
    };
    R.scr = target(640, 360, { depth: 1, ms: 4 }); R.refl = target(320, 180, { depth: 1, mips: 1 }); R.mir = target(small ? 360 : 640, small ? 518 : 922, { depth: 1, ms: 4 }); R.hz = [target(320, 180), target(320, 180)]; R.ao = target(320, 180, { fmt: [gl.R8, gl.RED, gl.UNSIGNED_BYTE] }); R.bl = [0, 1, 2, 3, 4, 5].map(i => target(320 >> i, 180 >> i)); R.PV = PV; R.HD = H;
    // dust hanging in the air, bright only where a lamp catches it
    const motes = Array.from({ length: 150 }, (_, i) => { const r = CAP.rng(i * 31 + 5); return [r.range(-1.5, 1.5), r(), r.range(-9, 3.4), r.range(.0016, .0042), r() * 6.3, r.range(.4, 1.3)]; }), S = new CAP.Stack();
    R.dust = (t, vol) => { if (!R.q.haze || !CAP.M || Math.cos(R.cam.yaw) < -2) return; const c = R.cam; R.blend(2); for (const [x0, h, z0, r, ph, sp] of motes) { const y = ((h - t * .006 * sp) % 1 + 1) % 1 * 2.45, x = x0 + Math.sin(t * .23 * sp + ph) * .16, z = z0 + Math.cos(t * .19 * sp + ph * 2) * .2, dx = x - c.p[0], dy = y - c.p[1], dz = z - c.p[2], d = Math.hypot(dx, dy, dz); if (d < .35) continue; let l = [0, 0, 0]; for (const v of vol) { const q = (v.p[0] - x) ** 2 + (v.p[1] - y) ** 2 + (v.p[2] - z) ** 2, k = .3 / (q + .35); for (let i = 0; i < 3; i++) l[i] += v.c[i] * k; } const b = Math.min(1, d) * (.55 + .45 * Math.sin(t * 1.1 * sp + ph)); if ((l[0] + l[1]) * b < .06) continue; S.m = M4.ident(); S.st.length = 0; S.t(x, y, z).ry(-c.yaw).rx(c.pitch).s(r * 2.6); R.draw(CAP.M.card, S.m, CAP.T.glow, l.map(q => Math.min(1.5, q * b)), 1, .8); } R.blend(0); };
    CAP.setPeak = v => { R.peak = v; }; R.quality('auto'); return R;
  };
}
