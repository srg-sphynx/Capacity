// Capacity for Mac: every shader in the game. Compiled by Metal when the game starts.
#include <metal_stdlib>
using namespace metal;
constant bool CUT [[function_constant(1)]]; // may this surface have holes? Solid ones let the chip skip hidden pixels
constant int KIND [[function_constant(0)]]; // 0 room and props, 1 sculpted body, 2 eyeball
constexpr sampler smRep(filter::linear, mip_filter::linear, address::repeat, max_anisotropy(8));
constexpr sampler smMip(filter::linear, mip_filter::linear, address::clamp_to_edge);
constexpr sampler smLin(filter::linear, address::clamp_to_edge);
constexpr sampler smNear(filter::nearest, address::clamp_to_edge);
constexpr sampler smCmp(filter::linear, address::clamp_to_edge, compare_func::less_equal);
inline float mod(float a, float b) { return a - b * floor(a / b); }
inline float2 mod(float2 a, float b) { return a - b * floor(a / b); }
inline float2 mod(float2 a, float2 b) { return a - b * floor(a / b); }
inline float atan(float y, float x) { return atan2(y, x); }
inline float2 fy(float2 q) { return float2(q.x, 1. - q.y); } // pictures are stored top row first
inline float3x3 m3(float4x4 m) { return float3x3(m[0].xyz, m[1].xyz, m[2].xyz); }

struct Pass { float4x4 vp; float4 eye; float4x4 sv0, sv1; float4 sr, sn0, sn1; }; // sr: shadows on, target size. sn: near, far, 1/tan, lamp size
struct Group { float4 amb, fogC, lp[9], lc[9], ld[9]; };                          // amb.w fog, fogC.w lights
struct Draw { float4x4 m; float4 uv, col, eyeP, skin, mis; };                     // mis: glow, box mapping, reflection, ao
struct Vary { float4 pos [[position]]; float3 P, N, C, O, ON; float2 T; float M [[flat]]; float A; float4 K; };
struct Flat { packed_float3 p, n; packed_float2 t; packed_float3 c; };
struct Sculpt { packed_ushort3 p; ushort pad; packed_char3 n; uchar mat, ao, b0, b1, w; };
inline float4 clip(float4 p) { p.z = (p.z + p.w) * .5; return p; }

vertex Vary vsFlat(uint i [[vertex_id]], constant Flat* v [[buffer(0)]], constant Pass& P [[buffer(1)]], constant Draw& D [[buffer(2)]]) {
  Vary o; float3 p = v[i].p, n = v[i].n; float4 w = D.m * float4(p, 1.); float3x3 m = m3(D.m);
  o.P = w.xyz; o.N = float3x3(cross(m[1], m[2]), cross(m[2], m[0]), cross(m[0], m[1])) * n; o.T = float2(v[i].t) * D.uv.xy + D.uv.zw; o.C = v[i].c; o.O = p; o.ON = n; o.M = 0.; o.A = 1.; o.K = 0.; o.pos = clip(P.vp * w); return o; }
struct Skin { float4 lo, sc; };
inline float4x4 blend(constant float4x4* B, constant Sculpt& v) { float w = float(v.w) / 255.; return B[v.b0] * (1. - w) + B[v.b1] * w; }
vertex Vary vsSkin(uint i [[vertex_id]], constant Sculpt* v [[buffer(0)]], constant Pass& P [[buffer(1)]], constant Skin& S [[buffer(3)]], constant float4x4* B [[buffer(4)]]) {
  Vary o; float3 p = S.lo.xyz + float3(ushort3(v[i].p)) * S.sc.xyz, n = max(float3(char3(v[i].n)) / 127., -1.); float4x4 m = blend(B, v[i]); float4 w = m * float4(p, 1.); float3x3 q = m3(m); float3 cx = cross(q[1], q[2]);
  o.P = w.xyz; o.N = float3x3(cx, cross(q[2], q[0]), cross(q[0], q[1])) * n * sign(dot(cx, q[0])); o.O = p; o.ON = n; o.T = p.xy; o.C = 1.; int k = v[i].mat; o.M = k; o.A = float(v[i].ao) / 255.; o.K = float4(float(k == 10 || k == 1), float(k == 11), float(k == 9), float(k == 8)); o.pos = clip(P.vp * w); return o; }
vertex float4 vsFlatDepth(uint i [[vertex_id]], constant Flat* v [[buffer(0)]], constant float4x4& vp [[buffer(1)]], constant Draw& D [[buffer(2)]]) { return clip(vp * (D.m * float4(float3(v[i].p), 1.))); }
vertex float4 vsSkinDepth(uint i [[vertex_id]], constant Sculpt* v [[buffer(0)]], constant float4x4& vp [[buffer(1)]], constant Skin& S [[buffer(3)]], constant float4x4* B [[buffer(4)]]) { return clip(vp * (blend(B, v[i]) * float4(S.lo.xyz + float3(ushort3(v[i].p)) * S.sc.xyz, 1.))); }

#define uCol D->col
#define uEmis D->mis.x
#define uTri D->mis.y
#define uRK D->mis.z
#define uAoK 1.
#define uEyeP D->eyeP
#define uSkin D->skin
#define uEye P->eye.xyz
#define uSV0 P->sv0
#define uSV1 P->sv1
#define uShOn P->sr.xy
#define uRes P->sr.zw
#define uAmb G->amb.xyz
#define uFog G->amb.w
#define uFogC G->fogC.xyz
#define uNL int(G->fogC.w)
#define uLP G->lp
#define uLC G->lc
#define uLD G->ld
#define uPal(i) float3(pal[i])
struct Surface {
  constant Pass* P; constant Group* G; constant Draw* D; constant packed_float3* pal; texture2d<float> uTex, uNrm, uDet, uRefl; depth2d<float> uS0, uS1; sampler smTex;
  float3 vP, vN, vC, vO, vON; float2 vT; float vM, vA; float4 vK, fc, o;
  // rot, wet, stubble, head flag
  // pupil, black, glow, style
  float3 lin(float3 c){ return pow(max(c,0.),float3(2.2)); }
  float ign(){ return fract(52.9829189*fract(dot(fc.xy,float2(.06711056,.00583715)))); }
  float shadow(depth2d<float> s,float4x4 m,float3 p,float4 k){ float4 q=m*float4(p,1.); if(q.w<=0.) return 1.; float3 c=q.xyz/q.w*.5+.5; if(any(c.xy<0.)||any(c.xy>1.)||c.z>1.) return 1.; float2 at=float2(c.x,1.-c.y); float a=ign()*6.283,A=k.y/(k.y-k.x),B=A*k.x,wide=k.w*k.z*.5/q.w,bs=0.,bn=0.;
    for(int i=0;i<10;i++){ float t=a+float(i)*2.4,z=s.sample(smNear,at+float2(cos(t),sin(t))*sqrt((float(i)+.5)/10.)*wide); if(z<c.z-.0016){ bs+=B/max(A-z,1e-5); bn+=1.; } }
    if(bn<.5) return 1.; float wb=bs/bn,r=clamp(k.w*(q.w-wb)/wb*k.z*.5/q.w,1.6/float(s.get_width()),.03),v=0.; for(int i=0;i<20;i++){ float t=a+float(i)*2.4; v+=s.sample_compare(smCmp,at+float2(cos(t),sin(t))*sqrt((float(i)+.5)/20.)*r,c.z-.0011); } return v/20.; }
  float4 tri(texture2d<float> t,float3 p,float3 w){ return t.sample(smRep,p.zy)*w.x+t.sample(smRep,p.xz)*w.y+t.sample(smRep,p.xy)*w.z; }
  float3 triN(texture2d<float> t,float3 p,float3 w,float3 n){ float2 a=t.sample(smRep,p.zy).xy*2.-1.,b=t.sample(smRep,p.xz).xy*2.-1.,c=t.sample(smRep,p.xy).xy*2.-1.; return float3(0.,a.y,a.x)*w.x+float3(b.x,0.,b.y)*w.y+float3(c.x,c.y,0.)*w.z; }
  struct Mt{ float3 al; float ro,me,sss,sheen,an; float3 n; };
  void run(){
  float3 v=uEye-vP; float dist=length(v); v/=dist; float3 n=normalize(vN); if(dot(n,v)<0. && KIND==0) n=-n; Mt M; M.al=float3(1.); M.ro=.8; M.me=0.; M.sss=0.; M.sheen=0.; M.an=0.; float alpha=uCol.a; float3 emi=float3(0.); float ao=mix(1.,vA,uAoK);
  if(KIND==0){ float4 t; float4 nm; float3 col=lin(uCol.rgb)*lin(vC);
  if(uTri>0.){ float3 w=pow(abs(vON),float3(4.)); w/=w.x+w.y+w.z; float3 p=vO*uTri; t=tri(uTex,p,w); nm=tri(uNrm,p,w); n=normalize(n+(triN(uNrm,p,w,vON))*.9); }
  else { t=uTex.sample(smTex,vT); if(CUT && t.a<.35 && uCol.a>.98) discard_fragment(); nm=uNrm.sample(smTex,vT); float3 dp1=dfdx(vP),dp2=-dfdy(vP); float2 d1=dfdx(vT),d2=-dfdy(vT); float3 p1=cross(dp2,n),p2=cross(n,dp1),T=p1*d1.x+p2*d2.x,B=p1*d1.y+p2*d2.y; float l=rsqrt(max(max(dot(T,T),dot(B,B)),1e-12)); float2 q=nm.xy*2.-1.; n=normalize(float3x3(T*l,B*l,n)*float3(q,1.)); if(dot(n,v)<.02) n=normalize(n+v*(.04-dot(n,v))); }
  M.al=t.rgb*col; M.ro=clamp(nm.b,.06,1.); M.me=nm.a; alpha*=t.a; emi=t.rgb*(uEmis>0.?uCol.rgb*vC:float3(1.))*uEmis; if(uEmis>0.) M.al*=max(0.,1.-uEmis);
  if(uRK>0.){ float2 s=fc.xy/uRes; s+=float2(dot(n,float3(1.,0.,0.)),-dot(n,float3(0.,0.,1.)))*.06; float f=.04+.96*pow(1.-max(dot(n,v),0.),5.); emi+=uRefl.sample(smMip,s,level(M.ro*7.)).rgb*mix(uRK*.35,1.,f)*uRK*(1.-M.ro*.8); }
  } else if(KIND==2){ // eyeball. +z is the gaze
  float3 q=normalize(vO); float r=length(q.xy),a=atan(q.y,q.x); float4 d=uDet.sample(smRep,float2(a*.95,r*.6));
  if(uEyeP.w>.5){ float px=length((q.xy-float2(0.,-.3))*float2(1.5,.8)); M.al=mix(float3(.006),float3(.75,.74,.78),smoothstep(.36,.41,px)); M.al*=1.-smoothstep(.62,.8,r); M.ro=.25; emi=M.al*uEyeP.z; }
  else { float ir=.5,pu=ir*uEyeP.x; float3 sc=mix(float3(.46,.42,.38),float3(.36,.1,.08),smoothstep(.55,.95,r)*.6+smoothstep(.6,.72,d.g)*.3); sc*=mix(.22,1.,smoothstep(.62,.12,q.y))*mix(.5,1.,smoothstep(-.7,-.2,q.y));  float3 iris=lin(uPal(0))*(.5+1.3*uDet.sample(smRep,float2(a*1.9,r*.5)).r)*mix(1.25,.5,smoothstep(pu,ir,r)); iris*=1.-.75*smoothstep(ir*.82,ir,r); iris*=mix(.35,1.,smoothstep(.45,.0,q.y)); float3 c=mix(iris,sc,smoothstep(ir-.03,ir+.02,r)); c*=smoothstep(pu-.02,pu+.03,r); M.al=mix(c,float3(.004),uEyeP.y); if(uEyeP.x<0.) M.al=float3(.5,.49,.43)*(.7+.5*d.r); M.ro=.07; emi=float3(1.,.82,.55)*uEyeP.z*smoothstep(ir,.0,r); }
  M.al*=ao;
  } else { int m=int(vM+.5); bool hd=uSkin.w>.5; if(hd){ if(CUT && vO.y<uEyeP.x) discard_fragment(); if(m==9||m==10||m==11) m=0; } else if(uSkin.w<.1&&(m==0||m==1)) m=vK.x>.5?1:0; float3 w=pow(abs(vON),float3(3.)); w/=w.x+w.y+w.z; float4 big=tri(uDet,vO*5.3+.31,w),mid=tri(uDet,vO*17.,w),fin=tri(uDet,vO*61.,w); float3 dn=triN(uNrm,vO*(m==0||m==10?26.:m<5?34.:22.),w,vON); float3 base=lin(uPal(m)); float rot=uSkin.x,wet=uSkin.y; M.al=base; M.ro=.85;
  if(m==0||m==10){ M.sss=1.; float bl=big.r-.5,bm=mid.g-.5; M.al*=1.+bl*.5+bm*.28; M.al*=mix(float3(1.),float3(1.12,.86,.82),clamp(mid.r*1.6-.6,0.,1.)*.55); M.ro=.46+fin.r*.16;
  if(hd){ float3 h=vO; float ck=exp(-dot((float3(abs(h.x),h.yz)-float3(.046,.042,.07))*float3(1.,1.2,1.),(float3(abs(h.x),h.yz)-float3(.046,.042,.07)))*2200.),ns=exp(-dot(h-float3(0.,.036,.114),h-float3(0.,.036,.114))*3200.),ey=exp(-dot((float3(abs(h.x),h.yz)-float3(.032,.068,.088))*float3(.8,1.2,1.),(float3(abs(h.x),h.yz)-float3(.032,.068,.088))*float3(.8,1.2,1.))*3400.); M.al*=mix(float3(1.),float3(1.2,.72,.66),(ck*.5+ns*.75)*(1.-rot)); M.al*=mix(float3(1.),float3(.6,.42,.46),ey*(.16+rot*.84)); float sb=uSkin.z*smoothstep(.028,.0,h.y+abs(h.x)*.1)*smoothstep(-.075,-.03,h.y)*smoothstep(.0,.03,h.z); M.al*=1.-sb*(.22+.22*step(.52,fin.b)); if(h.y>.0) M.ro-=.1*exp(-h.x*h.x*900.); }
  bool lv=fract(uSkin.w)>.1&&uSkin.w>1.; float lp=uSkin.w>.1?smoothstep(.3,.75,vK.x):0.; float seam=0.; if(lv){ float u=clamp(abs(vO.x)/.0245,0.,1.),q=1.-u*u,cb=exp(-vO.x*vO.x*70000.),up=.0052+.0074*pow(q,.75)*(1.-.28*cb),lo=.0046-.0094*pow(q,.6); lp=smoothstep(-.0012,.0012,min(up-vO.y,vO.y-lo))*step(.06,vO.z)*step(abs(vO.x),.0245)*.8; seam=smoothstep(.0011,.0003,abs(vO.y-.0046-.0008*cos(vO.x*260.)))*smoothstep(.0255,.02,abs(vO.x))*step(.06,vO.z); } M.al=mix(M.al,lin(uPal(10))*(.8+.4*mid.r),lp*.85); M.ro=mix(M.ro,lv?.42:.36,lp); M.al*=1.-seam*.8;
  if(rot>0.){ float4 lo=tri(uDet,vO*2.1+.77,w); float ve=smoothstep(.46,.5,big.a)*smoothstep(.56,.5,big.a); float3 dead=mix(float3(dot(M.al,float3(.33))),M.al,.45)*float3(.92,1.,.96); dead*=mix(float3(1.),float3(.62,.42,.5),smoothstep(.45,.85,lo.g)*.8); dead*=mix(float3(1.),float3(.6,.6,.8),ve*.45); dead*=mix(.55,1.1,smoothstep(.0,.9,ao)); dead*=1.-.35*smoothstep(.6,.9,lo.b); dead=mix(dead,float3(.05,.006,.005),smoothstep(.70,.86,lo.a*.7+big.r*.3)*.75); M.al=mix(M.al,dead,rot); M.ro=mix(M.ro,.4+.3*mid.r,rot); }
  if(hd){ float3 h=vO; if(uSkin.w>1.5){ float ln=mix(.035,.128,smoothstep(-.03,.052,h.z))+.014*exp(-pow((abs(h.x)-.05)/.018,2.)); ln=mix(-.015,ln,smoothstep(-.075,-.035,h.z)); float hm=smoothstep(-.007,.012,h.y-ln+(fin.r-.5)*.022+(mid.a-.5)*.012); float st=tri(uDet,vO*float3(90.,16.,16.),w).r; M.al=mix(M.al,lin(uPal(9))*(.35+.9*st),hm*.93*(lv?.97:1.)); M.ro=mix(M.ro,.55,hm); M.sss*=1.-hm; }
  float hk=lv?smoothstep(.45,.95,vK.z)*(.55+.45*step(.4,tri(uDet,vO*float3(120.,40.,60.),w).r)):smoothstep(.25,.7,vK.z); M.al=mix(M.al,lin(uPal(9))*(.4+.7*mid.r),hk); M.sss*=1.-hk; float dk=smoothstep(.3,.8,vK.y)*(lv?step(.02,h.y):1.); M.al=mix(M.al,lin(uPal(11)),dk); M.ro=mix(M.ro,.35,dk); M.sss*=1.-dk; float fk=smoothstep(.3,.8,vK.w); M.al=mix(M.al,lin(uPal(8))*(.6+.8*mid.r),fk); M.ro=mix(M.ro,.18,fk); }
  n=normalize(n+dn*(.32+rot*.3));
  } else if(m<5){ float we=sin(vO.x*2600.)*sin(vO.y*2600.); M.al*=(.84+.28*mid.r)*(.94+.12*fin.g)*(1.+.12*we/(1.+dist*dist*2.)); float4 lo=tri(uDet,vO*1.9+.2,w); M.al=mix(M.al,M.al*float3(.45,.38,.3),smoothstep(.5,.85,lo.g)*(.12+rot*.8)); M.al=mix(M.al,float3(.035,.004,.003),smoothstep(.66,.84,lo.a*.75+mid.g*.25)*rot*.85); M.sheen=.35; M.ro=.86; n=normalize(n+dn*.28); }
  else if(m==5){ M.al*=.7+.6*mid.r; M.ro=.32+.4*fin.r; } else if(m==6){ M.me=1.; M.ro=.28+.3*mid.r; }
  else if(m==7){ M.al*=mix(float3(.55,.36,.2),float3(1.),smoothstep(.15,.75,vA))*(.75+.45*mid.r); M.ro=.16; M.sss=.4; }
  else if(m==8){ M.al*=.45+1.1*mid.r; M.al=mix(M.al,float3(.4,.2,.12),smoothstep(.6,.72,mid.a)*.4); M.ro=.13+.22*fin.r; M.sss=.7; n=normalize(n+dn*.6); }
  else if(m==9){ M.an=1.; M.al*=.5+.9*tri(uDet,vO*float3(90.,7.,90.),w).r; M.ro=mix(.42,.2,wet); }
  else if(m==11){ M.ro=.3; } else if(m==12){ M.al*=(.7+.5*big.r)*(1.-.5*smoothstep(.55,.7,mid.g)); M.ro=.42; n=normalize(n+dn*.2); }
  if(dot(uPal(0),float3(1.))<.05){ M.ro=.95; M.al*=.4; M.sss=0.; } M.ro=mix(M.ro,M.ro*.4,wet); M.al*=mix(1.,.6,wet*float(m<5||m==9)); M.al*=lin(uCol.rgb); }
  float NV=max(dot(n,v),.001),a=max(M.ro*M.ro,.003),a2=a*a; float3 F0=mix(float3(.04),M.al,M.me),df=M.al*(1.-M.me); float3 L=float3(0.); float cav=mix(1.,ao,.85);
  for(int i=0;i<uNL;i++){ float3 d=uLP[i].xyz-vP; float r=length(d); d/=r; float wi=clamp(1.-pow(r/uLP[i].w,4.),0.,1.); float at=wi*wi/(r*r+.36); if(at<.0004) continue; float sp=uLD[i].w; if(sp>-1.){ at*=smoothstep(sp,mix(sp,1.,.45),dot(-d,uLD[i].xyz)); if(at<=0.) continue; }
  float nl=dot(n,d); if(nl>-.4){ float si=uLC[i].w; if(si>.5 && nl>-.3){ if(si<1.5 && uShOn.x>.5) at*=shadow(uS0,uSV0,vP+n*.012,P->sn0); else if(si>1.5 && uShOn.y>.5) at*=shadow(uS1,uSV1,vP+n*.012,P->sn1); }
  float3 li=uLC[i].rgb*at; float3 wr=float3(.42,.16,.1)*M.sss; float3 D=clamp((float3(nl)+wr)/(1.+wr),0.,1.); if(M.sss>0.) D=mix(float3(max(nl,0.)),D*D*(3.-2.*D)*.35+D*.65,.85); else D=float3(max(nl,0.));
  float3 h=normalize(d+v); float nh=max(dot(n,h),0.),vh=max(dot(v,h),0.); float sp2; if(M.an>.5){ float3 T=normalize(float3(0.,-1.,0.)-n*dot(float3(0.,-1.,0.),n)+float3(.0001)); float th=dot(T,h); sp2=pow(sqrt(max(1.-th*th,0.)),mix(60.,160.,1.-M.ro))*.55*max(nl+.2,0.); L+=li*(df*D+lin(float3(.5,.45,.4))*sp2*.35)*cav; continue; }
  float q=nh*nh*(a2-1.)+1.,Dg=a2/(3.1416*q*q),k=a*.5,nlc=max(nl,0.),G=1./((nlc*(1.-k)+k)*(NV*(1.-k)+k)*4.); float3 F=F0+(1.-F0)*pow(1.-vh,5.); float3 sh=float3(M.sheen*pow(1.-NV,3.)*.5)*df; L+=li*cav*((df+sh)*D*.95+min(F*Dg*G,float3(24.))*nlc); } }
  float3 am=uAmb*(.6+.4*n.y); L+=am*(df*mix(1.,ao*ao,.8)+(F0+(1.-F0)*pow(1.-NV,5.)*(1.-M.ro)*.5)*cav*(1.2-M.ro)); float3 c=L+emi; float f=1.-exp(-dist*uFog); c=mix(c,uFogC,f*(uEmis>0.?.35:1.)); o=float4(c,alpha);
  }
};

fragment float4 fsSurface(Vary i [[stage_in]], constant Pass& P [[buffer(1)]], constant Draw& D [[buffer(2)]], constant Group& G [[buffer(5)]], constant packed_float3* pal [[buffer(6)]], texture2d<float> t0 [[texture(0)]], texture2d<float> t1 [[texture(1)]], texture2d<float> t2 [[texture(2)]], texture2d<float> t3 [[texture(3)]], depth2d<float> t4 [[texture(4)]], depth2d<float> t5 [[texture(5)]], sampler s0 [[sampler(0)]]) {
  Surface f; f.P = &P; f.G = &G; f.D = &D; f.pal = pal; f.uTex = t0; f.uNrm = t1; f.uDet = t2; f.uRefl = t3; f.uS0 = t4; f.uS1 = t5; f.smTex = s0; f.vP = i.P; f.vN = i.N; f.vC = i.C; f.vO = i.O; f.vON = i.ON; f.vT = i.T; f.vM = i.M; f.vA = i.A; f.vK = i.K; f.fc = i.pos; f.o = 0.; f.run(); return f.o; }

// ---- full-screen passes: u runs left to right and bottom to top ----
struct Full { float4 pos [[position]]; float2 u; };
vertex Full vsFull(uint i [[vertex_id]]) { float2 a = float2(i == 1 ? 3. : -1., i == 2 ? 3. : -1.); Full o; o.pos = float4(a, 0., 1.); o.u = a * .5 + .5; return o; }
struct Small { float4 p, r; };
#define uP U->p
#define uR U->r.xy
struct Occlude {
  constant Small* U; depth2d<float> uD; float2 u; float4 fc, o;
  // tan half fov x,y, near, far
  float z(float2 q){ float d=uD.sample(smNear,fy(q))*2.-1.; return 2.*uP.z*uP.w/(uP.w+uP.z-d*(uP.w-uP.z)); } float3 pos(float2 q){ float2 T=float2(uD.get_width(),uD.get_height()); q=(floor(q*T)+.5)/T; float d=z(q); return float3((q*2.-1.)*uP.xy*d,-d); }
  void run(){ float2 T=float2(uD.get_width(),uD.get_height()),c=(floor(u*T+.25)+.5)/T; float3 p=pos(c); if(-p.z>uP.w*.9){ o=float4(1.); return; } float2 e=1./T; float3 dx=pos(c+float2(e.x,0.))-p,dX=p-pos(c-float2(e.x,0.)),dy=pos(c+float2(0.,e.y))-p,dY=p-pos(c-float2(0.,e.y)); dx=abs(dx.z)<abs(dX.z)?dx:dX; dy=abs(dy.z)<abs(dY.z)?dy:dY; float3 n=normalize(cross(dx,dy)); float an=fract(52.9829189*fract(dot(fc.xy,float2(.06711056,.00583715))))*6.283,s=0.; float R=.34; float2 rr=R/(uP.xy*-p.z)*.5; rr=min(rr,float2(.16));
  for(int i=0;i<24;i++){ float k=(float(i)+.6)/24.,t=an+float(i)*2.399; float3 q=pos(u+float2(cos(t),sin(t))*rr*k)-p; float l=length(q); s+=max(dot(n,q/l)-.06,0.)*smoothstep(R*2.2,R*.35,l); } o=float4(pow(clamp(1.-s/24.*2.1,0.,1.),1.35)); }
};

fragment float4 fsOcclude(Full i [[stage_in]], constant Small& U [[buffer(0)]], depth2d<float> t [[texture(0)]]) { Occlude f; f.U = &U; f.uD = t; f.u = i.u; f.fc = i.pos; f.o = 0.; f.run(); return f.o; }
#define uT U->r.z
struct Down {
  constant Small* U; texture2d<float> uS; float2 u; float4 o;
  void run(){ float2 e=1./uR; float3 c=uS.sample(smLin,fy(u)).rgb*.25; float3 d=float3(0.); for(int i=0;i<4;i++){ float2 q=float2(i%2==0?-1.:1.,i<2?-1.:1.); c+=uS.sample(smLin,fy(u+q*e)).rgb*.125; d+=uS.sample(smLin,fy(u+q*e*2.)).rgb*.0625; } c+=d; c=min(c,float3(60.)); if(uT>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(l-uT,0.)/(l+.001); } o=float4(c,1.); }
};

fragment float4 fsDown(Full i [[stage_in]], constant Small& U [[buffer(0)]], texture2d<float> t [[texture(0)]]) { Down f; f.U = &U; f.uS = t; f.u = i.u; f.o = 0.; f.run(); return f.o; }
#define uK U->r.w
struct Up {
  constant Small* U; texture2d<float> uS; float2 u; float4 o;
  void run(){ float2 e=1./uR; float3 c=uS.sample(smLin,fy(u)).rgb*4.; for(int i=0;i<4;i++){ float s=i%2==0?1.:-1.; float2 q=i<2?float2(s,0.):float2(0.,s); c+=uS.sample(smLin,fy(u+q*e)).rgb*2.; c+=uS.sample(smLin,fy(u+float2(i%2==0?-1.:1.,i<2?-1.:1.)*e)).rgb; } o=float4(c/16.*uK,1.); }
};

fragment float4 fsUp(Full i [[stage_in]], constant Small& U [[buffer(0)]], texture2d<float> t [[texture(0)]]) { Up f; f.U = &U; f.uS = t; f.u = i.u; f.o = 0.; f.run(); return f.o; }
#undef uR
#undef uT
#undef uK
#undef uP
struct Post { float4 rt, e, x, y, z, a, b, fl, lp[7], vc[7]; }; // rt size+tan; a time ab dark grain; b glitch exposure peak ao; e.w lamps
#define uR U->rt.xy
#define uTan U->rt.zw
#define uE U->e.xyz
#define uNV int(U->e.w)
#define uX U->x.xyz
#define uY U->y.xyz
#define uZ U->z.xyz
#define uT U->a.x
#define uAb U->a.y
#define uDark U->a.z
#define uGr U->a.w
#define uGl U->b.x
#define uEx U->b.y
#define uPk U->b.z
#define uAoOn U->b.w
#define uFl U->fl
#define uNr .05
#define uFr 60.
#define uBl .075
#undef uLP
#define uLP U->lp
#define uVC U->vc
struct Finish {
  constant Post* U; texture2d<float> uS, uB, uA, uH; depth2d<float> uD; float2 u; float4 fc, o;
  float h(float2 p){ float3 q=fract(float3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float3 gt(float3 x,float P){ float m=.22,l0=(P-m)*.4,S0=m+l0,C=-(P/(P-S0))/P; float3 w0=1.-smoothstep(float3(0.),float3(m),x),w2=step(float3(S0),x),w1=1.-w0-w2; return m*pow(max(x,0.)/m,float3(1.3))*w0+x*w1+(P-(P-S0)*exp(C*(x-S0)))*w2; }
  float3 enc(float3 c){ return mix(c*12.92,1.055*pow(max(c,float3(.0031308)),float3(1./2.4))-.055,step(float3(.0031308),c)); }
  float depth(float2 q){ float dz=uD.sample(smNear,fy(q))*2.-1.; return 2.*uNr*uFr/(uFr+uNr-dz*(uFr-uNr)); }
  void run(){ float2 q=u; if(uGl>0.){ float row=floor(q.y*64.+floor(uT*9.)*3.); q.x+=(h(float2(row,floor(uT*18.)))-.5)*step(1.-uGl*.42,h(float2(row*3.1,floor(uT*14.))))*.075*uGl; }
  float2 c=q-.5; float r2=dot(c,c); float2 ab=c*(.0006+uAb*.011)*(.4+r2*2.6); float3 s; if(U->y.w>.001){ float zf=U->z.w,z0=depth(q),co=clamp((z0-zf-.25)/(z0+.3),0.,1.)*U->y.w; s=uS.sample(smLin,fy(q)).rgb; float wn=1.; if(co>.01){ float a=fract(52.9829189*fract(dot(fc.xy,float2(.06711056,.00583715))))*6.283; float2 as=float2(uR.y/uR.x,1.)*.021*co; for(int i=0;i<28;i++){ float t=a+float(i)*2.4; float2 p=q+float2(cos(t),sin(t))*sqrt((float(i)+.5)/28.)*as; float w=smoothstep(zf+.05,zf+.4,depth(p)); s+=min(uS.sample(smLin,fy(p)).rgb,12.)*w; wn+=w; } } s/=wn; } else s=float3(uS.sample(smLin,fy(q+ab)).r,uS.sample(smLin,fy(q)).g,uS.sample(smLin,fy(q-ab)).b);
  float dz=uD.sample(smNear,fy(q))*2.-1.,d=2.*uNr*uFr/(uFr+uNr-dz*(uFr-uNr)); float3 ray=uZ+uX*(q.x*2.-1.)*uTan.x+uY*(q.y*2.-1.)*uTan.y; float rl=length(ray); ray/=rl; d*=rl;
  if(uAoOn>.5){ float2 e=1.5/uR; float a=0.; for(int i=0;i<4;i++) a+=uA.sample(smLin,fy(q+float2(i%2==0?-1.:1.,i<2?-1.:1.)*e)).r; a*=.25; float lum=dot(s,float3(.3,.6,.1)); s*=mix(a,1.,clamp(lum*.35-.2,0.,1.)); }
  for(int i=0;i<uNV;i++){ float3 e=uLP[i].xyz-uE; float b=dot(e,ray),k=max(dot(e,e)-b*b,.0009),t0=max(0.,uVC[i].w); if(d<=t0) continue; float sq=sqrt(k),v=(atan((d-b)/sq)-atan((t0-b)/sq))/sq; s+=uVC[i].rgb*max(v,0.)*uLP[i].w; }
  if(U->x.w>.5) s+=uH.sample(smLin,fy(q)).rgb; s+=uB.sample(smLin,fy(q)).rgb*uBl; s*=uEx; s*=1.-smoothstep(.12,.72,r2)*.72; s*=1.-uDark; s=mix(s,uFl.rgb,uFl.a);
  float l=dot(s,float3(.2126,.7152,.0722)); s=mix(float3(l),s,1.-.22*smoothstep(.06,.0,l)); s*=mix(float3(.92,1.,1.08),float3(1.04,1.,.96),smoothstep(.02,.4,l)); s=gt(s,uPk);
  float3 e=enc(s); float g=(h(fc.xy+floor(uT*24.)*float2(17.3,41.7))+h(fc.yx+floor(uT*24.)*float2(9.1,23.9))-1.)*uGr; e+=g*(.35+.65*smoothstep(.7,.05,l)); e+=(h(fc.xy*1.7)-.5)/255.; o=float4(max(e,0.),1.); }
};

fragment float4 fsFinish(Full i [[stage_in]], constant Post& U [[buffer(0)]], texture2d<float> s [[texture(0)]], texture2d<float> b [[texture(1)]], depth2d<float> d [[texture(2)]], texture2d<float> a [[texture(3)]], texture2d<float> hz [[texture(4)]]) { Finish f; f.U = &U; f.uH = hz; f.uS = s; f.uB = b; f.uD = d; f.uA = a; f.u = i.u; f.fc = i.pos; f.o = 0.; f.run(); return f.o; }
#undef uR

// Light through haze: walk along each view ray and ask the shadow maps whether the lamp can see that point.
struct Haze { float4x4 sv0, sv1; float4 p0, c0, d0, p1, c1, d1, k; }; // p.w reach, c.w on, d.w cone, k: density, time
fragment float4 fsHaze(Full i [[stage_in]], constant Post& U [[buffer(0)]], constant Haze& H [[buffer(1)]], depth2d<float> dep [[texture(0)]], depth2d<float> s0 [[texture(1)]], depth2d<float> s1 [[texture(2)]]) {
  float dz = dep.sample(smNear, fy(i.u)) * 2. - 1., d = 2. * .05 * 60. / (60.05 - dz * 59.95); float3 ray = U.z.xyz + U.x.xyz * (i.u.x * 2. - 1.) * U.rt.z + U.y.xyz * (i.u.y * 2. - 1.) * U.rt.w; float rl = length(ray); ray /= rl; d = min(d * rl, 15.);
  const int N = 26; float jit = fract(52.9829189 * fract(dot(i.pos.xy, float2(.06711056, .00583715)))), st = d / float(N); float3 sum = 0.;
  for (int q = 0; q < N; q++) { float t = (float(q) + jit) * st; float3 p = U.e.xyz + ray * t; float drift = .75 + .25 * sin(p.x * 3.1 + H.k.y * .21 + sin(p.y * 2.3 + H.k.y * .17) * 1.7 + p.z * 1.3) ;
    for (int l = 0; l < 2; l++) { float4 lp = l ? H.p1 : H.p0, lc = l ? H.c1 : H.c0, ld = l ? H.d1 : H.d0; if (lc.w < .5) continue; float3 v = lp.xyz - p; float r = length(v); v /= r; float w = clamp(1. - pow(r / lp.w, 4.), 0., 1.), at = w * w / (r * r + .35); if (ld.w > -1.) at *= smoothstep(ld.w, mix(ld.w, 1., .45), dot(-v, ld.xyz)); if (at < .0005) continue;
      float4 c = (l ? H.sv1 : H.sv0) * float4(p, 1.); if (c.w <= 0.) continue; float3 z = c.xyz / c.w * .5 + .5; if (any(z.xy < 0.) || any(z.xy > 1.)) continue; float2 e = float2(z.x, 1. - z.y); at *= l ? s1.sample_compare(smCmp, e, z.z - .001) : s0.sample_compare(smCmp, e, z.z - .001);
      float mu = dot(ray, -v), g = .45, ph = (1. - g * g) / pow(max(1. + g * g + 2. * g * mu, .01), 1.5); sum += lc.rgb * at * ph * drift; } }
  return float4(min(sum * st * H.k.x, 8.), 1.); }
fragment float4 fsSoften(Full i [[stage_in]], constant Small& U [[buffer(0)]], texture2d<float> t [[texture(0)]], depth2d<float> dep [[texture(1)]]) { float2 e = 1. / U.r.xy; float z0 = 1. / (1.0008 - dep.sample(smNear, fy(i.u))), n = 0.; float3 c = 0.; for (int y = -2; y < 3; y++) for (int x = -2; x < 3; x++) { float2 q = i.u + float2(x, y) * e; float z = 1. / (1.0008 - dep.sample(smNear, fy(q))), w = exp(-abs(z - z0) / (z0 * .06)) + .001; c += t.sample(smLin, fy(q)).rgb * w; n += w; } return float4(c / n, 1.); }

// ---- painted surfaces: colour, relief, roughness and metal, worked out once when first needed ----
vertex Full vsPaint(uint i [[vertex_id]]) { float2 a = float2(i == 1 ? 3. : -1., i == 2 ? 3. : -1.); Full o; o.pos = float4(a, 0., 1.); o.u = float2(a.x * .5 + .5, .5 - a.y * .5); return o; }
struct Paint2 { float4 c [[color(0)]], h [[color(1)]]; };
struct Paint {
  float2 u, uR; int uId; float4 oA, oH;
  float h1(float2 p){ float3 q=fract(float3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  float n(float2 p,float2 r){ float2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); float2 a=mod(i,r),b=mod(i+1.,r); return mix(mix(h1(a),h1(float2(b.x,a.y)),f.x),mix(h1(float2(a.x,b.y)),h1(b),f.x),f.y); }
  float2 gr(float2 i,float2 r){ float a=h1(mod(i,r)+.5)*6.2832; return float2(cos(a),sin(a)); }
  float gn(float2 p,float2 r){ float2 i=floor(p),f=p-i,w=f*f*f*(f*(f*6.-15.)+10.); return .5+.72*mix(mix(dot(gr(i,r),f),dot(gr(i+float2(1.,0.),r),f-float2(1.,0.)),w.x),mix(dot(gr(i+float2(0.,1.),r),f-float2(0.,1.)),dot(gr(i+1.,r),f-1.),w.x),w.y); }
  float gf(float k,float o){ float s=0.,a=.5; float2 p=u*k+floor(o*k),r=float2(k); for(int i=0;i<5;i++){ s+=a*gn(p,r); p*=2.; r*=2.; a*=.5; } return s/.97; }
  float gR(float k,float o){ float s=0.,a=.5; float2 p=u*k+floor(o*k),r=float2(k); for(int i=0;i<4;i++){ s+=a*(1.-abs(gn(p,r)*2.-1.)); p*=2.; r*=2.; a*=.5; } return s/.94; }
  float fb(float2 p,float2 r){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p,r); p*=2.; r*=2.; a*=.5; } return s/.97; }
  float fbs(float2 k,float o){ return fb(u*k+o*k,k); } // tiling noise with k cells across
  float rg(float2 k,float o){ float s=0.,a=.5; float2 p=u*k+floor(o*k),r=k; for(int i=0;i<4;i++){ s+=a*(1.-abs(n(p,r)*2.-1.)); p*=2.; r*=2.; a*=.5; } return s/.94; }
  float S(float a,float b,float x){ return smoothstep(a,b,x); }
  float bx(float2 p,float2 b,float r){ float2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
  float3 tl(float2 k,float g,thread float2& id){ float2 p=u*k; id=floor(p); float2 f=abs(fract(p)-.5); float e=.5-max(f.x,f.y); return float3(S(g,g*2.2,e),h1(mod(id,k)+3.),e); } // face mask, random, edge
  float crack(float2 k,float o,float w){ float a=n(u*k+n(u*k*3.+o,k*3.)*.9+floor(o*7.),k); return S(w,0.,abs(a-.5))*S(.45,.62,fbs(float2(4.),o)); }
  float drip(float k,float top,float len,float o){ float c=floor(u.x*k),f=fract(u.x*k)-.5,r=h1(float2(c,o)); float l=top-len*r*r-(.02); return S(.42,.05,abs(f+(n(float2(c*3.,u.y*9.),float2(999.))-.5)*.3))*S(l,l+.12,u.y)*S(top+.01,top-.01,u.y)*step(.42,r); }
  
  #define RUST float3(.15,.062,.028)
  
  void grime(thread float3& c,thread float& ro,float k){ float d=fbs(float2(3.,2.),.3)*fbs(float2(9.,7.),.7); c*=mix(1.,.45+1.1*d,k); float b=S(.22,.0,u.y+fbs(float2(12.,3.),.1)*.1-.05); c*=1.-b*.55*k; ro+=d*.12; }
  // mould ring stains, like damp coming through plaster
  float stain(float o){ float a=fbs(float2(3.,2.),o); return S(.50,.56,a)*.55+S(.03,.0,abs(a-.53))*.6; }
  void wallpaper(thread float3& c,thread float& ht,thread float& ro){ float2 k=float2(10.,8.),p=u*k; p.y+=mod(floor(p.x),2.)*.5; float2 f=fract(p)-.5; f.x*=.8; float r=length(f*float2(1.75,1.)),pt=S(.032,.012,abs(r-.36))+S(.02,.004,abs(r-.30))*.8+S(.1,.07,length(f*float2(1.5,1.)))+S(.012,.0,abs(length(f*float2(1.6,1.))-.17)); float a=atan(f.y,f.x); pt+=S(.03,.0,abs(r-.235-.022*sin(a*10.)))*.6; float2 g=abs(f); pt+=S(.018,.0,abs(length((g-float2(.4,.5))*float2(1.6,1.))-.12))*.8+S(.05,.03,length((g-float2(.4,.5))*float2(1.6,1.))); pt=clamp(pt,0.,1.); float wear=.45+.55*S(.3,.55,fbs(float2(20.),.4)); c=mix(float3(.50,.31,.12),float3(.12,.05,.018),pt*wear); c*=.82+.3*fbs(float2(40.,60.),.2); ht+=pt*.0012; ro=.68; }
  void run(){ float3 c=float3(.5); float ht=0.,ro=.8,me=0.,al=1.; float2 id; float f1=fbs(float2(4.),.1),f2=fbs(float2(16.),.5),f3=fbs(float2(64.),.9);
  if(uId==0){ oA=float4(clamp((gf(6.,.1)-.5)*1.9+.5,0.,1.),clamp((gf(11.,.3)-.5)*1.9+.5,0.,1.),clamp((gf(37.,.6)-.5)*2.+.5,0.,1.),clamp((gR(7.,.2)-.66)*2.+.5,0.,1.)); oH=float4(0.); return; }
  if(uId==1){ ht=(gf(48.,.2)*.5+gR(30.,.4)*.6+(1.-S(.0,.5,n(u*96.,float2(96.))))*-.35)*.02; oA=float4(.5); oH=float4(ht,.5,0.,1.); return; }
  if(uId==10){ // hotel: amber paper gone black at the seams, dark panelling below
  float dado=.345; if(u.y>dado){ wallpaper(c,ht,ro); float st=stain(.13); c*=mix(float3(1.),float3(.30,.17,.1),clamp(st,0.,1.)); float top=S(.62,1.,u.y+fbs(float2(6.,3.),.6)*.35); c=mix(c,float3(.09,.075,.065),top*.7); c*=1.-.35*drip(22.,1.,.5,3.); float seam=S(.004,.0,abs(fract(u.x*4.)-.5)*.25); c*=1.-seam*.7; ht-=seam*.002; float peel=S(.665,.672,gf(3.,.87)*.75+gf(11.,.3)*.25+(u.y-.6)*.12); c=mix(c,float3(.36,.33,.28)*(.6+.6*f2),peel); ht-=peel*.004; ro=mix(ro,.95,peel); }
  else { float2 p=float2(fract(u.x*5.)-.5,u.y-.185); float d=bx(p*float2(.56,1.),float2(.205,.105),.004); ht=S(.0,.012,d)*.012+S(-.028,-.012,d)*.006*step(d,0.); float g=fb(float2(u.x*160.,u.y*10.)+n(u*float2(20.,6.),float2(20.,6.))*3.,float2(160.,10.)); c=mix(float3(.105,.045,.022),float3(.21,.095,.042),g); ro=.34+.25*f2; ht+=g*.0007; if(u.y>.318){ float m=(u.y-.318)/.027; ht=.018*sin(m*3.14); c*=1.15; } if(u.y<.052){ ht=.014; } c*=1.-.6*S(.06,.0,u.y)*f1; } }
  else if(uId==11){ float dv=.4; c=mix(float3(.47,.455,.39),float3(.235,.27,.26),step(u.y,dv)); ht=f3*.0012+f2*.001; ro=.72; c*=.86+.25*f1; float st=stain(.37); c*=mix(float3(1.),float3(.52,.40,.24),clamp(st,0.,1.)*step(dv,u.y)); float rl=S(.012,.008,abs(u.y-dv)); ht+=rl*.012; c=mix(c,float3(.12,.13,.13),rl); if(u.y<.055){ ht=.01; c=float3(.07,.075,.075); ro=.45; } float cr=crack(float2(5.),.2,.012); c*=1.-cr*.7; ht-=cr*.004; float sc=S(.985,1.,n(float2(u.x*5.,u.y*220.),float2(5.,220.)))*step(u.y,dv); c+=sc*.05; grime(c,ro,.8); c*=1.-.45*drip(26.,1.,.6,7.); }
  else if(uId==12){ float dv=.53; if(u.y<dv){ float3 t=tl(float2(18.),.035,id); c=mix(float3(.10,.095,.075),mix(float3(.30,.44,.37),float3(.42,.53,.46),t.y),t.x); ht=t.x*.004+S(.0,.2,t.z)*.0012; ro=mix(.9,.12+.14*f2,t.x); if(h1(mod(id,18.)+9.)>.952){ c=float3(.25,.22,.17)*(.6+.7*f3); ht=-.004+f3*.003; ro=.95; } float g=S(.56,.78,fbs(float2(3.),.72)); c=mix(c,float3(.09,.012,.008),g*S(.5,.1,u.y)*.75); c*=1.-.3*drip(18.,.52,.45,5.); } else { c=float3(.50,.55,.49)*(.84+.25*f1); ro=.75; ht=f3*.0012; c*=mix(float3(1.),float3(.55,.48,.3),clamp(stain(.61),0.,1.)); float pe=S(.585,.592,fbs(float2(5.),.23)); c=mix(c,float3(.31,.29,.25)*(.6+.7*f3),pe); ht-=pe*.003; } float rl=S(.011,.007,abs(u.y-dv)); ht+=rl*.012; c=mix(c,float3(.10,.22,.18),rl); grime(c,ro,.85); }
  else if(uId==13){ if(u.y>.79||u.y<.045){ c=u.y<.045?float3(.05,.05,.045):float3(.46,.40,.255)*(.8+.3*f1); ht=f3*.001; c*=mix(float3(1.),float3(.45,.36,.2),clamp(stain(.2),0.,1.)); } else { float k=7.,ci=floor(u.x*k),fx=fract(u.x*k)-.5,r=h1(float2(ci,4.)); float fy=(u.y-.045)/.745; float2 q=float2(fx,(fract(fy*1.)-.5)*5.2); float d=bx(q,float2(.455,2.55),.03); c=mix(float3(.075,.155,.185),float3(.10,.20,.21),r); if(r>.86) c=float3(.02,.025,.028); float bow=(r-.5)*.006; ht=S(.02,-.02,d)*.01+bow*fx; float v=step(abs(fx),.24)*step(.80,fy)*step(fy,.93); float sl=S(.35,.5,abs(fract(fy*52.)-.5)); ht-=v*sl*.007; c*=1.-v*sl*.75; float hd=bx(float2(fx-.34,(fy-.52)*4.),float2(.045,.17),.02); if(hd<0.){ c=float3(.42,.42,.4); me=1.; ht+=.008; ro=.3; } else { ro=.36+.2*f2; } float ru=S(.55,.75,fbs(float2(14.),.31)+S(.25,.0,fy)*.22); c=mix(c,RUST*(.5+f3),ru); ro=mix(ro,.9,ru); float sc=S(.72,.76,fbs(float2(9.,30.),.8)); c=mix(c,float3(.28,.3,.3),sc*.5); c*=S(.03,-.01,d)*.8+.2; } grime(c,ro,.8); c*=1.-.4*drip(20.,.8,.4,2.); }
  else if(uId==14){ float k=5.5; float row=floor(u.y*k),fy=fract(u.y*k); if(fy<.07){ c=float3(.10,.105,.10); me=.7; ro=.5; ht=.02; } else { float x=u.x*34.+row*7.3,ci=floor(mod(x,34.)),fx=fract(x),r=h1(float2(ci,row)),hgt=.62+.3*h1(float2(ci,row+20.)); float lean=(h1(float2(ci,row+40.))-.5)*.0; if(fy<hgt&&r>.06){ float3 pa=r<.3?float3(.33,.27,.17):r<.5?float3(.21,.165,.10):r<.65?float3(.19,.06,.04):r<.8?float3(.09,.11,.08):float3(.40,.34,.23); c=pa*(.6+.6*f2); float e=abs(fx-.5)*2.; ht=(1.-e*e*e)*.016+.004*h1(float2(ci,row+9.)); c*=S(1.,.82,e); if(abs(fy-hgt*.72)<.07&&e<.7){ c=float3(.5,.45,.33)*(.7+.3*f3); if(abs(fract(fy*60.)-.5)<.18&&e<.5) c*=.4; } ro=.88; } else { c=float3(.006); ht=-.03; } } if(abs(fract(u.x*2.)-.5)>.487){ c=float3(.12,.125,.12); me=.7; ro=.45; ht=.026; } c*=.8+.3*f1; c=mix(c,float3(.25,.23,.19),S(.45,.7,f2)*.12); }
  else if(uId==15||uId==55){ if(uId==15){ c=mix(float3(.17,.155,.14),float3(.30,.285,.26),fbs(float2(5.),.2)*.6+f3*.4); ht=f3*.003+S(.62,.5,n(u*40.,float2(40.)))*.0; float pit=S(.80,.86,n(u*70.,float2(70.))); ht-=pit*.004; c*=1.-pit*.35; float2 q=abs(fract(u*2.+.5)-.5); float j=S(.0045,.002,min(q.x,q.y)); ht-=j*.008; c*=1.-j*.6; float2 b=abs(fract(u*2.)-.5); float bo=length(b-float2(.34,.34)); c*=1.-S(.03,.024,bo)*.6; ht-=S(.03,.024,bo)*.008; float hz=step(u.y,.062)*step(fract((u.x*14.+u.y*14.)),.5); c=mix(c,float3(.42,.27,.035)*(.5+.6*f2),hz*S(.35,.5,f2+.1)); } else { float2 k=float2(7.,28.),p=u*k; p.x+=mod(floor(p.y),2.)*.5; id=floor(p); float2 f=abs(fract(p)-.5)*float2(4.,1.); float e=min(2.-f.x,.5-f.y),r=h1(mod(id,k)); float m=S(.05,.12,e); c=mix(float3(.16,.15,.135),mix(float3(.17,.075,.05),float3(.26,.14,.095),r),m); ht=m*(.010+r*.005)+f3*.003; } ro=.9; float cr=crack(float2(4.),.6,.01); c*=1.-cr*.8; ht-=cr*.006; c*=1.-.55*drip(16.,1.,.9,9.); c*=mix(float3(1.),float3(.5,.4,.28),clamp(stain(.9),0.,1.)); float wt=S(.55,.68,fbs(float2(4.,2.),.44)); ro-=wt*.55; c*=1.-wt*.35; grime(c,ro,.7); }
  else if(uId==16){ float3 t=tl(float2(14.),.03,id); c=mix(float3(.045,.055,.045),mix(float3(.10,.20,.21),float3(.17,.29,.28),t.y),t.x); ht=t.x*.004+S(0.,.2,t.z)*.0015; ro=mix(.9,.10+.16*f2,t.x); if(h1(mod(id,14.)+2.)>.93){ c=float3(.13,.13,.11)*(.5+f3); ht=f3*.003-.004; ro=.95; } float tide=S(.52,.30,u.y+(f1-.5)*.16); c=mix(c,float3(.018,.036,.014)*(.5+1.2*f2),tide*(.4+.6*S(.35,.6,fbs(float2(12.),.3)))); ht+=tide*f3*.004; float ln=S(.012,.0,abs(u.y-.40-(f1-.5)*.03)); c=mix(c,float3(.32,.34,.26),ln*.35); c*=1.-.6*drip(28.,1.,.8,4.); ro-=.05; }
  else if(uId==17){ float sh=step(.075,u.y)*step(u.y,.74); if(sh>.5){ float r=fract(u.y*42.); c=float3(.11,.105,.14)*(.7+.4*f1); ht=sin(r*3.14)*.009; ro=.34+.2*f2; me=.75; float gr=S(.05,.03,abs(n(u*float2(6.,4.)+f2*.5,float2(6.,4.))-.52))*S(.45,.6,fbs(float2(3.),.15)); c=mix(c,mix(float3(.45,.05,.14),float3(.04,.34,.36),step(.5,fract(u.x+.2))),gr*.8); me*=1.-gr; c=mix(c,RUST*f3,S(.6,.75,fbs(float2(9.),.7))); } else { c=float3(.055,.05,.075)*(.7+.5*f1); ht=.012+f3*.001; ro=.5; if(u.y>.76&&u.y<.94){ c=float3(.02,.017,.03); ht=.02; ro=.15; } } float pil=S(.482,.486,abs(fract(u.x)-.5)); c=mix(c,float3(.05),pil); ht+=pil*.02; grime(c,ro,.7); }
  else if(uId==18||uId==36){ float a=fbs(float2(3.,4.),.2); float2 k=float2(7.,3.); float ve=rg(float2(8.,5.),a*0.+.3); ht=ve*.028+f2*.012+f3*.004; float v2=S(.74,.86,rg(float2(11.,6.),.8)); c=mix(float3(.13,.012,.012),float3(.36,.075,.055),f2*.7+ve*.35); c=mix(c,float3(.09,.016,.045),v2*.7); ht+=v2*.012; c=mix(c,float3(.45,.32,.2),S(.63,.75,fbs(float2(12.),.5))*.35); ro=.12+.28*f3; if(uId==18){ float2 q=u*float2(4.,3.); id=floor(q); float r=h1(id+5.); if(r>.55){ float2 f=fract(q)-.5-(float2(h1(id+1.),h1(id+2.))-.5)*.4; f=float2x2(cos(r*9.),sin(r*9.),-sin(r*9.),cos(r*9.))*f; float l=length(f*float2(1.,2.1)); if(l<.2){ float i=length(f); c=mix(float3(.55,.45,.36),float3(.4,.05,.03),S(.06,.2,i)); c=mix(float3(.22,.13,.03),c,S(.052,.058,i)); c*=S(.022,.027,i); ht=.03*S(.2,.0,l); ro=.05; } ht+=S(.05,.0,abs(l-.23))*.014; c*=1.-.6*S(.03,.0,abs(l-.2)); } } }
  else if(uId==19){ if(u.y>.33){ c=float3(.62,.55,.42)*(.92+.1*f1); ht=f3*.0006; ro=.6; float p=S(.004,.001,abs(fract(u.x*3.)-.5)*.33); c*=1.-p*.35; ht-=p*.003; } else { float ve=S(.03,.0,abs(fbs(float2(4.),.4)-.5)); c=mix(float3(.20,.125,.07),float3(.42,.32,.2),ve*.6+f2*.25); ro=.12; } float r=S(.012,.008,abs(u.y-.335)); c=mix(c,float3(.66,.45,.16),r); me=r; ro=mix(ro,.2,r); ht+=r*.01; }
  else if(uId==30){ float2 p=u*3.; p.y+=0.; float2 f=abs(fract(p)-.5); float d=f.x+f.y; float pt=S(.03,.018,abs(d-.36))+S(.02,.012,abs(d-.27))+S(.10,.08,d); c=mix(float3(.115,.018,.022),float3(.30,.17,.055),clamp(pt,0.,1.)); float pile=n(u*420.,float2(420.)); c*=.55+.75*pile; c*=.7+.5*f1; ht=pile*.0028+f2*.003; ro=.97; float b=S(.58,.7,fbs(float2(3.),.33)); c*=1.-b*.75; ro-=b*.3; }
  else if(uId==31){ float3 t=tl(float2(6.),.008,id); c=float3(.215,.21,.175)*(.8+.3*t.y)*(.75+.45*f2); c=mix(float3(.03),c,t.x); ht=t.x*.0012+t.y*.0005; ro=.22+.35*fbs(float2(7.),.2); float sp=S(.72,.76,n(u*120.,float2(120.))); c*=1.-sp*.3; float st=S(.56,.7,fbs(float2(3.),.8)); c*=1.-st*.55; ro+=st*.2-S(.55,.62,f1)*.15; float sk=S(.03,.0,abs(n(u*float2(4.,9.),float2(4.,9.))-.5))*S(.5,.7,f2); c*=1.-sk*.4; }
  else if(uId==32||uId==33){ float k=uId==32?14.:6.; float3 t=tl(float2(k),uId==32?.03:.012,id); float ck=mod(id.x+id.y,2.); float3 a=uId==32?float3(.36,.42,.38):float3(.40,.355,.24),b=uId==32?float3(.09,.13,.115):float3(.035,.05,.052); c=mix(a,b,ck)*(.8+.3*t.y)*(.8+.3*f2); c=mix(float3(.035,.032,.028),c,t.x); ht=t.x*.0022; ro=.14+.3*fbs(float2(6.),.4); if(h1(mod(id,k)+7.)>.965){ c=float3(.12,.11,.09)*f3*1.6; ht-=.003; ro=.95; } float st=S(.55,.72,fbs(float2(3.),.6)); c*=1.-st*.55; if(uId==32) c=mix(c,float3(.07,.006,.004),S(.64,.7,fbs(float2(4.),.13))*.85); }
  else if(uId==34){ c=float3(.115,.108,.1)*(.55+.9*fbs(float2(6.),.2)); ht=f3*.0035+f2*.003; ro=.9; float wt=S(.48,.58,fbs(float2(3.),.7)); ro=mix(ro,.05,wt); c*=1.-wt*.5; ht*=1.-wt*.93; float cr=crack(float2(4.),.1,.012)*(1.-wt); c*=1.-cr*.7; ht-=cr*.005; float oil=S(.63,.68,fbs(float2(5.),.05)); c*=1.-oil*.7; }
  else if(uId==35){ ht=(fbs(float2(5.),.2)+fbs(float2(9.),.6)*.6)*.03; c=float3(.006,.022,.024); ro=.04; float al2=S(.62,.7,fbs(float2(8.),.4)); c=mix(c,float3(.03,.045,.012),al2*.7); ro+=al2*.4; }
  else if(uId==37){ float3 t=tl(float2(2.),.0035,id); float ve=S(.035,.0,abs(fbs(float2(5.),h1(mod(id,2.)))-.5)); c=mix(float3(.50,.44,.35),float3(.24,.19,.14),ve*.7)*(.9+.15*f2); c=mix(float3(.08),c,t.x); ro=.07+.05*f1; ht=t.x*.0004; }
  else if(uId==38){ float3 t=tl(float2(3.),.02,id); float r=h1(mod(id,3.)+1.); c=float3(.33,.325,.29)*(.85+.2*f1); float ho=S(.60,.72,n(u*float2(90.),float2(90.))); c*=1.-ho*.45; ht=t.x*-.004-ho*.002; c*=mix(float3(1.),float3(.42,.30,.13),clamp(stain(.52),0.,1.)); if(r>.80){ c=float3(.004); ht=-.05; } c=mix(float3(.18,.18,.17),c,t.x); ro=.92; }
  else if(uId==39){ c=float3(.16,.148,.13)*(.7+.5*f1); ht=f3*.002+f2*.002; c*=mix(float3(1.),float3(.4,.32,.22),clamp(stain(.31),0.,1.)); float pe=S(.58,.59,fbs(float2(6.),.77)); c=mix(c,float3(.10,.095,.085)*(.5+f3),pe); ht-=pe*.004; ro=.95; float cr=crack(float2(4.),.4,.01); c*=1.-cr*.6; }
  else if(uId==50){ c=mix(float3(.10,.165,.14),float3(.135,.205,.172),u.y)*(.86+.25*f1); ro=.26+.22*f2; ht=f2*.0012+n(u*float2(150.),float2(150.))*.00035; float cq=gf(7.,.21)*.8+gf(23.,.4)*.2+S(.25,.0,u.y)*.07; float ch=S(.675,.69,cq); float ru=S(.62,.70,cq); c=mix(c,c*float3(.75,.55,.4),ru*(1.-ch)); c=mix(c,RUST*(.35+1.1*f3),ch); ro=mix(ro,.92,ch); ht-=ch*.0016; ht+=ch*f3*.0012; float sc=S(.986,.996,n(float2(u.x*260.+u.y*90.,u.y*4.),float2(260.,4.)))*S(.45,.6,f1); c=mix(c,float3(.36,.42,.39),sc*.55); float dr=drip(24.,.98,.85,6.); c*=1.-dr*.08; ro+=dr*.2; float ha=S(.6,.72,fbs(float2(5.),.66))*S(.3,.42,u.y)*S(.72,.55,u.y); ro+=ha*.25; c*=1.-ha*.14; c*=1.-.5*S(.10,.0,u.y); }
  else if(uId==51){ float br=n(float2(u.x*4.,u.y*700.),float2(4.,700.)); c=float3(.30,.295,.275)*(.75+.35*br)*(.8+.35*f1); me=.85; ro=.30+.16*br+.14*f2; ht=br*.00025; float ru=S(.60,.72,fbs(float2(8.,9.),.4)+S(.22,.0,u.y)*.12); c=mix(c,RUST*(.4+f3),ru); me*=1.-ru; ro=mix(ro,.92,ru); ht-=ru*.001; for(int i=0;i<4;i++){ float x=.34+float(i)*.055+(n(float2(u.y*7.,float(i)),float2(7.,9.))-.5)*.03; float sc=S(.006,.001,abs(u.x-x-u.y*.16))*S(.36,.42,u.y)*S(.70,.60,u.y+float(i)*.015); c=mix(c,float3(.02),sc*.85); ht-=sc*.003; } c*=1.-.45*drip(14.,1.,.8,8.); float sm=S(.66,.72,fbs(float2(4.,5.),.95))*S(.25,.4,u.y); c=mix(c,float3(.05,.004,.003),sm*.7); me*=1.-sm*.8; }
  else if(uId==52){ c=mix(float3(.62,.41,.14),float3(.40,.25,.09),f2); me=1.; ro=.2+.3*fbs(float2(9.),.3); float t=S(.52,.72,fbs(float2(5.),.6)); c=mix(c,float3(.075,.055,.03),t*.75); ro+=t*.35; me-=t*.4; ht=f3*.0005; }
  else if(uId==53){ float3 t=tl(float2(9.),.006,id); float ck=mod(id.x+id.y,2.); c=mix(float3(.052,.04,.032),float3(.10,.075,.057),ck)*(.7+.5*f2); c=mix(float3(.012),c,t.x); ht=t.x*.0012; ro=.28+.4*fbs(float2(5.),.2); float st=S(.55,.72,fbs(float2(3.),.1)); c*=1.-st*.5; c=mix(c,float3(.035,.003,.002),S(.66,.72,fbs(float2(3.),.55))*.8); }
  else if(uId==54){ c=float3(.028,.031,.034)*(.6+.8*f2); me=.55; ro=.42+.3*f2; ht=f3*.0009; float ru=S(.60,.74,fbs(float2(7.),.4)); c=mix(c,RUST*.5*(.4+f3),ru); me*=1.-ru; }
  else if(uId==56){ float2 p=u-.5; float d=bx(p,float2(.42),.03); c=float3(.13,.135,.125)*(.6+.7*f2); me=.6; ro=.5; ht=S(.0,.02,d)*.008; float sl=step(abs(p.x),.28)*step(abs(p.y),.24)*S(.25,.35,abs(fract(p.y*13.)-.5)); ht-=sl*.012; c*=1.-sl*.85; for(int i=0;i<4;i++){ float2 s=float2(i%2==0?-1.:1.,i<2?-1.:1.)*.43; float r=length(p-s); ht+=S(.025,.02,r)*.006; } float ru=S(.55,.7,f1+f2*.2); c=mix(c,RUST*(.4+f3),ru*.8); me*=1.-ru; }
  else if(uId==57){ float2 p=u-.5; float g=fb(float2(u.x*46.+n(u*float2(6.,3.),float2(6.,3.))*4.,u.y*3.),float2(46.,3.)); c=mix(float3(.085,.036,.017),float3(.20,.092,.04),g); ro=.30+.25*f2; ht=g*.0006; float d1=bx(p-float2(0.,.215),float2(.335,.185),.004),d2=bx(p+float2(0.,.215),float2(.335,.185),.004),d=min(d1,d2); ht+=S(-.045,.0,d)*.010*step(d,0.)+step(0.,d)*.011-S(.0,.008,-abs(d))*.0; c*=1.-S(.012,.0,abs(d))*.6; float kn=length((p-float2(.40,-.02))*float2(.44,1.)); if(kn<.016){ c=float3(.6,.4,.14); me=1.; ro=.25; ht=.03; } c*=.75+.4*f1; float sc=S(.62,.7,fbs(float2(12.,5.),.9)); c=mix(c,float3(.24,.16,.1),sc*.25); c*=1.-.5*S(.09,.0,u.y); }
  else if(uId==58){ float2 p=u-.5; c=float3(.12,.15,.145)*(.8+.35*f1); ro=.36+.2*f2; me=.2; ht=0.; float d=bx(p-float2(0.,.24),float2(.17,.12),.012); if(d<0.){ c=float3(.012,.016,.017); ro=.08; ht=-.012; float w=S(.0025,.0008,min(abs(fract(u.x*22.)-.5)/22.,abs(fract(u.y*44.)-.5)/44.)); c+=w*.03; } ht+=S(.02,.012,abs(d))*.006; float ki=step(u.y,.12)*step(abs(p.x),.45); if(ki>.5){ c=float3(.25,.25,.24)*(.7+.4*f2); me=.8; ro=.4; ht=.002; } float hd=bx(p-float2(.40,-.015),float2(.055,.007),.004); if(hd<0.){ c=float3(.45,.45,.43); me=1.; ro=.25; ht=.03; } float ru=S(.60,.73,fbs(float2(8.),.6)); c=mix(c,RUST*(.4+f3),ru); ro=mix(ro,.9,ru); c*=1.-.35*drip(12.,1.,.7,2.); }
  else if(uId==59){ float g=fb(float2(u.x*3.,u.y*40.)+n(u*float2(3.,6.),float2(3.,6.))*2.,float2(3.,40.)); c=mix(float3(.10,.05,.024),float3(.235,.13,.06),g)*(.75+.4*f1); ro=.45+.25*f2; ht=g*.0009; }
  else if(uId==60){ c=mix(float3(.105,.09,.075),RUST*1.1,S(.4,.62,fbs(float2(6.),.2)))*(.55+.9*f3); ht=f3*.0035+f2*.0025; me=.25*S(.55,.4,f1); ro=.72+.2*f2; }
  else if(uId==61){ c=float3(.42,.40,.34)*(.75+.35*f1); ht=rg(float2(5.,4.),.2)*.02+n(u*300.,float2(300.))*.0004; ro=.93; float b=S(.60,.67,fbs(float2(3.),.42)); c=mix(c,float3(.13,.012,.008),b*.9); c*=mix(float3(1.),float3(.7,.58,.35),S(.5,.65,fbs(float2(4.),.12))*.6); }
  else if(uId==62){ c=float3(1.)*(.86+.2*f1); ht=f3*.0006; ro=.5+.2*f2; }
  else if(uId==63){ float g=fb(float2(u.x*70.,u.y*3.),float2(70.,3.)); c=float3(.7)*(.35+1.1*g); ro=.6; ht=g*.002; }
  oA=float4(pow(clamp(c,0.,1.),float3(1.)),al); oH=float4(ht,clamp(ro,.03,1.),clamp(me,0.,1.),1.); }
};

fragment Paint2 fsPaint(Full i [[stage_in]], constant float4& p [[buffer(0)]]) { Paint f; f.u = i.u; f.uR = p.xy; f.uId = int(p.z); f.oA = 0.; f.oH = 0.; f.run(); Paint2 o; o.c = f.oA; o.h = f.oH; return o; }
constexpr sampler smTexel(filter::nearest, address::repeat);
struct Relief {
  float2 u, uR; float uK; texture2d<float> uS; float4 o;
  float H(float2 d){ return uS.sample(smTexel,u+d/uR).r; } void run(){ float4 c=uS.sample(smTexel,u); float2 g=float2(H(float2(-1.,0.))-H(float2(1.,0.)),H(float2(0.,-1.))-H(float2(0.,1.)))*uK*.5*uR; g+=float2(H(float2(-2.,0.))-H(float2(2.,0.)),H(float2(0.,-2.))-H(float2(0.,2.)))*uK*.12*uR; float3 n=normalize(float3(g,1.)); o=float4(n.xy*.5+.5,c.g,c.b); }
};

fragment float4 fsRelief(Full i [[stage_in]], constant float4& p [[buffer(0)]], texture2d<float> t [[texture(0)]]) { Relief f; f.u = i.u; f.uR = p.xy; f.uK = p.w; f.uS = t; f.o = 0.; f.run(); return f.o; }
