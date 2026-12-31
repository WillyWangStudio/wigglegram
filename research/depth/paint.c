// One photo + its small depth map -> pictures from other viewpoints, as one small freestanding WASM SIMD module. No imports, no threads.
// Nothing is stretched across a step in depth: every pixel near one takes the depth of the side whose colours it matches, there the picture is cut, and
// behind every nearer surface lies a second layer: the hidden part of the background, painted on from what is visible of it.
// Order of calls: room (the photo goes in), input, shrink, map (the depth goes in), mapped, layers, view, view, ... Later again from map or layers on.
// Everything runs row by row or in short runs: engines translate a function well only once it has been called a few times.
#include <wasm_simd128.h>
#include <stdint.h>
typedef float f32; typedef double f64; typedef uint8_t u8; typedef uint16_t u16; typedef uint32_t u32; typedef uintptr_t up; typedef v128_t v;
#define EX(n) __attribute__((export_name(n)))
#define INL static inline __attribute__((always_inline))
#define ROW static __attribute__((noinline)) void
#define ld(p) wasm_v128_load(p)
#define st(p,x) wasm_v128_store(p,x)
#define S4(x) wasm_f32x4_splat(x)
#define I4(x) wasm_i32x4_splat(x)
#define ADD wasm_f32x4_add
#define SUB wasm_f32x4_sub
#define MUL wasm_f32x4_mul
#define MIN wasm_f32x4_pmin
#define MAX wasm_f32x4_pmax
#define ABS wasm_f32x4_abs
#define AND wasm_v128_and
#define LANE wasm_f32x4_extract_lane
enum { R=3, P=4, OUT=4, WIDE=10, IN=3, F=2, RUN=256 }; // window of the small map and its frame; margin outside a near surface, its limit where the photo is soft, margin inside; frame of the big maps
#define TAU .05f // smaller differences within a window are no step
#define KC (1.f/512) // likeness of colours: 1 / (2 * 16 * 16)
#define NO (-9.f) // depth of a pixel that does not count
void *memcpy(void*d,const void*s,__SIZE_TYPE__ n){ char*a=d; const char*b=s; while(n>=16){ st(a,ld(b)); a+=16; b+=16; n-=16; } while(n--) *a++=*b++; return d; }
void *memset(void*d,int c,__SIZE_TYPE__ n){ char*a=d; v x=wasm_i8x16_splat((char)c); while(n>=16){ st(a,x); a+=16; n-=16; } while(n--) *a++=(char)c; return d; }
INL int imin(int a,int b){ return a<b?a:b; } INL int imax(int a,int b){ return a>b?a:b; } INL int rnd(f32 x){ return (int)__builtin_floorf(x+.5f); }
INL f32 fmin_(f32 a,f32 b){ return a<b?a:b; } INL f32 fmax_(f32 a,f32 b){ return a>b?a:b; } INL f32 abs_(f32 x){ return __builtin_fabsf(x); } INL f32 unit(f32 x){ return x<0?0:x>1?1:x; }
INL f32 rgb(v a){ return LANE(a,0)+LANE(a,1)+LANE(a,2); } INL f32 hsum(v a){ return rgb(a)+LANE(a,3); }
INL v wide(u32 c){ return wasm_u16x8_extend_low_u8x16(wasm_i32x4_make(c,0,0,0)); } INL v px(u32 c){ return wasm_f32x4_convert_i32x4(wasm_u32x4_extend_low_u16x8(wide(c))); } // a pixel as four floats
INL u32 pack(v c){ v i=wasm_i32x4_sub(ADD(MAX(c,S4(0)),S4(8388608)),I4(0x4b000000)); i=wasm_i16x8_narrow_i32x4(i,i); return wasm_i32x4_extract_lane(wasm_u8x16_narrow_i16x8(i,i),0); } // 2^23: the whole number stands in the lowest bits
INL v fade(v t){ v x=MAX(MUL(t,S4(-1.44269504f)),S4(-40)),i=ADD(x,S4(12582912)),f=SUB(x,SUB(i,S4(12582912))),p=ADD(MUL(ADD(MUL(ADD(MUL(S4(.055171664f),f),S4(.242611122f)),f),S4(.693260986f)),f),S4(.999928074f)); return wasm_i32x4_add(p,wasm_i32x4_shl(i,23)); } // exp(-t) to 1e-4, t >= 0
// ---- what is where. w x h: the views, dw x dh: the depth map. Both have a frame that never counts, W and ds are the rows with it
extern unsigned char __heap_base; static up top; static void* A(up n){ up p=top; top=(top+n+63)&~63ul; return (void*)p; }
static int w,h,N,W,dw,dh,ds,W0,H0,cap; static u32 *I,*V,*big; static f32 *D; // photo and depth of every pixel; once the layers are there: the layer behind
static f32 *sr,*sg,*sb,*z,*fl,*mn,*mx,*ta,*tb,*xw,*hrA,*hrB,*xf,inv[400]; static int *xc,*xi,*xs; static u8 *stp,*side,*out,*rch,*lev; static u32 *hid;
static u32 *Q,*Qs,*Op,*Or,*Oi,*Dt,*Fc,*Zi,*Sc,*cf,*io; static f32 *Qf,*Qd,*Oz,*Fz,*Sz,*zf,*zu,*zo,*fo; static u8 *On,*Of; static u16 *Sx; static int *rows; static v *line;
#define ROWAT(m,y) ((m)+(up)((y)+F)*W+F)
/** Room for a photo of w0 x h0, painted at w x h with a depth map of dw x dh. -> where the RGBA goes, 0 = no memory */
EX("room") u32* room(int w0,int h0,int w_,int h_,int dw_,int dh_){ w=w_; h=h_; W=w+2*F; N=W*(h+2*F); dw=dw_; dh=dh_; ds=dw+2*P; W0=w0; H0=h0; cap=N/2; int s=ds*(dh+2*P); up base=((up)&__heap_base+63)&~63ul,old=top; top=base; I=A(N*4);
 D=A(N*4); V=A((up)w*h*4+16); big=(u32*)D; up e=(up)D+(up)w0*h0*4; if(top<e) top=e; // the photo as it comes lies where the depth and the views are later
 f32**maps[]={&sr,&sg,&sb,&z,&fl,&mn,&mx,&ta,&tb}; for(int i=0;i<9;i++) *maps[i]=A(s*4+16); stp=A(s); xw=A(w*32); xc=A(w*4); xi=A(w*4); xf=A(w*4); xs=A((dw+1)*4); hrA=A(w*4+16); hrB=A(w*4+16); line=A((imax(w0,w)+4)*16); rows=A((h+1)*4); zf=A(W*4+32); cf=A(W*4+32); zu=A(W*4+32); zo=A(W*4+32); io=A(W*4+32); fo=A(W*4+32);
 side=A(N+16); out=A(N+16); rch=A(N); lev=A(N); hid=A(N*4); u32**l[]={&Q,&Qs,&Op,&Or,&Oi,&Dt,&Fc,&Zi,&Sc,(u32**)&Qf,(u32**)&Qd,(u32**)&Oz,(u32**)&Fz,(u32**)&Sz}; for(int i=0;i<14;i++) *l[i]=A(cap*4); On=A(cap); Of=A(cap); Sx=A(cap*2); if(old) memset((void*)base,0,imin(old,top)-base);
 up have=(up)__builtin_wasm_memory_size(0)<<16; if(top>have&&__builtin_wasm_memory_grow(0,(top-have+65535)>>16)==(up)-1) return 0; for(int i=1;i<400;i++) inv[i]=1.f/i; return big; }
// ---- the photo at other sizes
ROW sumRow(const u32*s,f32 k,v*o){ v f=S4(k); int x=0; for(;x+4<=W0;x+=4){ v a=ld(s+x),l=wasm_u16x8_extend_low_u8x16(a),g=wasm_u16x8_extend_high_u8x16(a); o[x]=ADD(o[x],MUL(f,wasm_f32x4_convert_i32x4(wasm_u32x4_extend_low_u16x8(l)))); o[x+1]=ADD(o[x+1],MUL(f,wasm_f32x4_convert_i32x4(wasm_u32x4_extend_high_u16x8(l)))); o[x+2]=ADD(o[x+2],MUL(f,wasm_f32x4_convert_i32x4(wasm_u32x4_extend_low_u16x8(g)))); o[x+3]=ADD(o[x+3],MUL(f,wasm_f32x4_convert_i32x4(wasm_u32x4_extend_high_u16x8(g)))); } for(;x<W0;x++) o[x]=ADD(o[x],MUL(f,px(s[x]))); }
ROW netRow(const v*t,int n,f32*o){ static const f32 M[3]={.485f,.456f,.406f},G[3]={.229f,.224f,.225f}; f64 q=(f64)W0/n; for(int x=0;x<n;x++,o+=3){ f64 a=x*q,b=(x+1)*q; v c=S4(0); for(int i=(int)a;i<b-1e-9;i++) c=ADD(c,MUL(t[i],S4((f32)(((b<i+1?b:i+1)-(a>i?a:i))/q)))); f32 k[4]; st(k,c); for(int e=0;e<3;e++) o[e]=(k[e]/255-M[e])/G[e]; } }
/** What the network sees: the photo at the size of the depth map, every pixel the mean of its area. -> dw x dh x 3 floats, until shrink */
EX("input") f32* input(void){ f32*o=sr; f64 q=(f64)H0/dh; for(int y=0;y<dh;y++){ f64 a=y*q,b=(y+1)*q; memset(line,0,W0*16); for(int j=(int)a;j<b-1e-9;j++) sumRow(big+(up)j*W0,(f32)(((b<j+1?b:j+1)-(a>j?a:j))/q),line); netRow(line,dw,o+(up)y*dw*3); } return o; }
// Lanczos with three lobes, widened to the size of the step
static f64 sinpi(f64 x){ x-=2*__builtin_floor(x/2+.5); f64 s=x<0?-1:1; x*=s; if(x>.5) x=1-x; f64 a=x*3.14159265358979,b=a*a; return s*a*(1-b/6*(1-b/20*(1-b/42*(1-b/72*(1-b/110))))); }
static int taps(int i,int n,int m,int*at,f32*k){ f64 q=(f64)n/m,c=(i+.5)*q-.5,s=0,t[32]; int a=(int)__builtin_floor(c-3*q)+1,b=imin(a+31,(int)__builtin_floor(c+3*q)),l=b-a+1; for(int j=0;j<l;j++){ f64 x=(a+j-c)/q,e=x*3.14159265358979; t[j]=e<1e-6&&e>-1e-6?1:3*sinpi(x)*sinpi(x/3)/(e*e); s+=t[j]; } for(int j=0;j<l;j++){ at[j]=imin(n-1,imax(0,a+j)); k[j]=(f32)(t[j]/s); } return l; }
ROW fitRow(int n,const int*at,const f32*k,u32*o){ for(int x=0;x<w;x++,at+=n,k+=n){ v c=S4(0); for(int j=0;j<n;j++) c=ADD(c,MUL(line[at[j]],S4(k[j]))); o[x]=pack(c)|0xff000000u; } }
ROW meanRow(int y0,int y1,int r){ int p=(r+P)*ds+P; for(int g=0;g<dw;g++,p++){ v s=I4(0); for(int y=y0;y<y1;y++) for(const u32*a=ROWAT(I,y)+xs[g],*e=ROWAT(I,y)+xs[g+1];a<e;a++) s=wasm_i32x4_add(s,wasm_u32x4_extend_low_u16x8(wide(*a))); int n=(y1-y0)*(xs[g+1]-xs[g]); v m=MUL(wasm_f32x4_convert_i32x4(s),S4(1.f/imax(n,1))); sr[p]=LANE(m,0); sg[p]=LANE(m,1); sb[p]=LANE(m,2); } }
/** The photo at the size of the views, and its colours on the grid of the depth map */
EX("shrink") void shrink(void){
 if(W0==w&&H0==h) for(int y=0;y<h;y++){ u32*o=ROWAT(I,y); memcpy(o,big+(up)y*w,w*4); for(int x=0;x<w;x++) o[x]|=0xff000000u; }
 else { static int ay[32]; static f32 ky[32]; int n=0; for(int x=0;x<w;x++) n=imax(n,taps(x,W0,w,ay,ky)); int*at=(int*)Q; f32*k=(f32*)Qs; memset(at,0,w*n*4); memset(k,0,w*n*4); for(int x=0;x<w;x++) taps(x,W0,w,at+x*n,k+x*n); for(int y=0;y<h;y++){ int l=taps(y,H0,h,ay,ky); memset(line,0,W0*16); for(int j=0;j<l;j++) sumRow(big+(up)ay[j]*W0,ky[j],line); fitRow(n,at,k,ROWAT(I,y)); } }
 for(int g=0,x=0;g<=dw;g++){ while(x<w&&(int)((f64)x*dw/w)<g) x++; xs[g]=g<dw?x:w; } for(int r=0,y=0;r<dh;r++){ int a=y; while(y<h&&(r==dh-1||(int)((f64)y*dh/h)<=r)) y++; meanRow(a,y,r); }
 for(int y=-F;y<h+F;y++) for(int x=-F;x<w+F;x++){ if(!x&&y>=0&&y<h) x=w; ROWAT(D,y)[x]=NO; ROWAT(out,y)[x]=1; } }
// ---- the small map: where are steps, and where slopes?
static void frame(f32*m){ for(int y=0;y<dh;y++){ f32*r=m+(y+P)*ds; for(int i=0;i<P;i++){ r[i]=r[P]; r[P+dw+i]=r[P+dw-1]; } } for(int i=0;i<P;i++){ memcpy(m+i*ds,m+P*ds,ds*4); memcpy(m+(P+dh+i)*ds,m+(P+dh-1)*ds,ds*4); } } // carries the edge on
#define CELLS(y) for(int x=0,p=((y)+P)*ds+P;x<dw;x+=4,p+=4)
ROW wideRow(const f32*s,int y,f32*lo,f32*hi){ CELLS(y){ v a=ld(s+p-R),b=a; for(int i=1-R;i<=R;i++){ v c=ld(s+p+i); a=MIN(a,c); b=MAX(b,c); } if(lo) st(lo+p,a); st(hi+p,b); } }
ROW tallRow(const f32*lo,const f32*hi,int y,f32*a,f32*b){ CELLS(y){ if(lo){ v c=ld(lo+p-R*ds); for(int i=1-R;i<=R;i++) c=MIN(c,ld(lo+p+i*ds)); st(a+p,c); } v c=ld(hi+p-R*ds); for(int i=1-R;i<=R;i++) c=MAX(c,ld(hi+p+i*ds)); st(b+p,c); } }
ROW flatRow(int y,f32*g){ CELLS(y){ v c=ld(z+p),l=ld(z+p-1),r=ld(z+p+1),u=ld(z+p-ds),d=ld(z+p+ds),k=SUB(ld(mx+p),ld(mn+p)); st(g+p,MAX(MAX(ABS(SUB(r,c)),ABS(SUB(c,l))),MAX(ABS(SUB(d,c)),ABS(SUB(c,u))))); v s=wasm_f32x4_div(ADD(ABS(SUB(r,l)),ABS(SUB(d,u))),k),e=wasm_f32x4_div(S4(1),ADD(S4(1),MUL(S4(40),MUL(s,s)))); st(fl+p,wasm_v128_bitselect(S4(1),e,wasm_f32x4_lt(k,S4(TAU)))); } }
/** z -> mn, mx: range within the window; fl: 1 = flat ground, less on the ramp of a step; stp: is there a step in the window? */
static void steps(void){ frame(z); for(int y=-P;y<dh+P;y++) wideRow(z,y,ta,tb); for(int y=0;y<dh;y++) tallRow(ta,tb,y,mn,mx); for(int y=0;y<dh;y++) flatRow(y,ta); frame(ta); for(int y=-P;y<dh+P;y++) wideRow(ta,y,0,tb); for(int y=0;y<dh;y++) tallRow(0,tb,y,0,ta);
 for(int y=0;y<dh;y++) for(int x=0,p=(y+P)*ds+P;x<dw;x++,p++){ f32 k=mx[p]-mn[p]; stp[p]=k>=TAU&&ta[p]>.24f*k; } for(int y=-P;y<dh+P;y++){ f32*r=fl+(y+P)*ds; if(y<0||y>=dh) memset(r,0,ds*4); else for(int i=0;i<P;i++) r[i]=r[P+dw+i]=0; } }
/** The network draws a step as a ramp a few cells wide. Its cells belong to neither surface: each gets the depth of the nearer level (no colours involved), so that no pixel can end up floating between the two. */
ROW hardRow(int y,f32*o){ for(int x=0,p=(y+P)*ds+P;x<dw;x++,p++){ f32 c=z[p]; if(stp[p]&&!(fl[p]>.5f)){ f32 mid=(mn[p]+mx[p])*.5f,wt=0,s=0; int near=c>mid; for(int j=-R;j<=R;j++) for(int i=-R;i<=R;i++){ int q=p+j*ds+i; f32 e=z[q]; if((e>mid)!=near) continue; f32 u=fl[q]*fl[q]*inv[1+i*i+j*j]; wt+=u; s+=u*e; } if(wt>0) c=s/wt; } o[p]=c; } }
// ---- depth for every pixel
INL void reach(f32*o){ for(int k=0;k<8;k+=4){ v d=ld(o+k); st(o+k,fade(MUL(MUL(d,d),S4(1/(2*(R*.7f)*(R*.7f)))))); } }
ROW stretchRow(const f32*s,f32*o){ for(int x=0;x<w;x++){ const f32*a=s+xi[x]; o[x]=a[0]+(a[1]-a[0])*xf[x]; } }
ROW blendRow(const f32*a,const f32*b,f32 f,f32*o){ int x=0; for(;x+4<=w;x+=4){ v c=ld(a+x); st(o+x,ADD(c,MUL(SUB(ld(b+x),c),S4(f)))); } for(;x<w;x++) o[x]=a[x]+(b[x]-a[x])*f; }
/** Near a step the pixel's colour decides: every cell of the window votes, by likeness and distance, for the near or the far side. Its depth is the mean of the side that wins. */
INL void vote(u32 c,int g,const f32*wx,const f32*wy,f32*d,u8*s){ v r=S4((f32)(c&255)),e=S4((f32)(c>>8&255)),b=S4((f32)(c>>16&255)),mid=S4((mn[g]+mx[g])*.5f),wn=S4(0),zn=wn,wa=wn,za=wn; int q=g-R*ds-R; for(int j=0;j<2*R+1;j++,q+=ds) for(int k=0;k<8;k+=4){ v a=SUB(ld(sr+q+k),r),i=SUB(ld(sg+q+k),e),u=SUB(ld(sb+q+k),b),t=ld(z+q+k),m=MUL(MUL(MUL(ld(fl+q+k),ld(wx+k)),S4(wy[j])),ADD(fade(MUL(ADD(ADD(MUL(a,a),MUL(i,i)),MUL(u,u)),S4(KC))),S4(.002f))),n=AND(m,wasm_f32x4_gt(t,mid)); wa=ADD(wa,m); za=ADD(za,MUL(m,t)); wn=ADD(wn,n); zn=ADD(zn,MUL(n,t)); }
 f32 a=hsum(wn),f=hsum(wa)-a; if(a>=f){ *d=hsum(zn)/(a+1e-12f); *s=2; } else { *d=(hsum(za)-hsum(zn))/f; *s=1; } }
ROW voteRow(int y,int r,const f32*wy){ const u8*s=stp+(r+P)*ds+P; const u32*c=ROWAT(I,y); f32*d=ROWAT(D,y); u8*o=ROWAT(side,y); for(int g=0;g<dw;g++) if(s[g]) for(int x=xs[g];x<xs[g+1];x++) vote(c[x],(r+P)*ds+P+g,xw+x*8,wy,d+x,o+x); }
static int hrAt; // rows hrAt and hrAt + 1 of the small map, stretched to the width of the photo
ROW depthRow(int y){ f64 e=(y+.5)*dh/h-.5,c=e<0?0:e>dh-1?dh-1:e; int j=imin((int)c,imax(0,dh-2)),r=imin(dh-1,imax(0,(int)__builtin_floor(e+.5))); if(j!=hrAt){ if(j==hrAt+1){ f32*t=hrA; hrA=hrB; hrB=t; } else stretchRow(z+(j+P)*ds+P,hrA); stretchRow(z+(j+1+P)*ds+P,hrB); hrAt=j; } blendRow(hrA,hrB,(f32)(c-j),ROWAT(D,y));
 f32 wy[8]; for(int k=0;k<8;k++) wy[k]=(f32)(r-R+k-e); reach(wy); voteRow(y,r,wy); }
/** The neighbours of a pixel within 5 x 5 as six vectors: four columns of every row; the place of the pixel itself and the sixth vector take the last column */
INL void around(const void*m,int p,v*o){ const u32*r=(const u32*)m+p-2-2*W; o[0]=ld(r); o[1]=ld(r+W); o[2]=wasm_v128_load32_lane(r+4*W+4,ld(r+2*W),2); o[3]=ld(r+3*W); o[4]=ld(r+4*W); o[5]=wasm_v128_load32_lane(r+3*W+4,wasm_v128_load32_lane(r+2*W+4,wasm_v128_load32_lane(r+W+4,wasm_v128_load32_zero(r+4),1),2),3); }
INL void around8(const u8*m,int p,v*o){ const u8*r=m+p-2-2*W; for(int i=0;i<5;i++) o[i]=wasm_v128_load32_zero(r+i*W); o[2]=wasm_i8x16_replace_lane(o[2],2,r[4*W+4]); o[5]=wasm_i32x4_make(r[4]|r[W+4]<<8|r[2*W+4]<<16|(u32)r[3*W+4]<<24,0,0,0); for(int i=0;i<6;i++) o[i]=wasm_u32x4_extend_low_u16x8(wasm_u16x8_extend_low_u8x16(o[i])); }
// Tidy the outline: majority of 5 x 5 pixels, weighed by likeness, only where both sides meet. The changes of a round wait until it is over.
static int nt; INL void tidyAt(int p){ int s=side[p]; v c[6],d[6],m[6],own=I4(I[p]&0xffffff),wn=S4(0),zn=wn,wa=wn,za=wn; around(I,p,c); around(D,p,d); around8(side,p,m); for(int i=0;i<6;i++){ v a=AND(c[i],I4(0xffffff)),e=wasm_v128_or(wasm_u8x16_sub_sat(a,own),wasm_u8x16_sub_sat(own,a)),l=wasm_u16x8_extend_low_u8x16(e),g=wasm_u16x8_extend_high_u8x16(e); l=wasm_i32x4_dot_i16x8(l,l); g=wasm_i32x4_dot_i16x8(g,g); v t=ADD(fade(MUL(wasm_f32x4_convert_i32x4(wasm_i32x4_add(wasm_i32x4_shuffle(l,g,0,2,4,6),wasm_i32x4_shuffle(l,g,1,3,5,7))),S4(KC))),S4(.15f)); t=AND(t,wasm_i32x4_ne(m[i],I4(0))); v n=AND(t,wasm_i32x4_eq(m[i],I4(2))); wa=ADD(wa,t); za=ADD(za,MUL(t,d[i])); wn=ADD(wn,n); zn=ADD(zn,MUL(n,d[i])); }
 f32 a=hsum(wn),f=hsum(wa)-a,za_=hsum(zn),zf_=hsum(za)-za_; if(s==2) a+=1.15f; else f+=1.15f; if((s==2?f>a:a>f)&&nt<cap){ Q[nt]=p; Qf[nt++]=s==2?zf_/f:za_/a; } }
#define APART(o) m=wasm_v128_or(m,wasm_i8x16_ne(c,ld(s+x+(o))))
ROW tidyRow(int y){ const u8*s=ROWAT(side,y); for(int x=2;x<w-2;x+=16){ v c=ld(s+x),m=wasm_i8x16_ne(c,ld(s+x-1)); APART(1); APART(-2); APART(2); APART(-W); APART(W); APART(-2*W); APART(2*W); m=AND(m,wasm_i8x16_ne(c,wasm_i8x16_splat(0))); for(u32 b=wasm_i8x16_bitmask(m);b;b&=b-1){ int i=x+__builtin_ctz(b); if(i<w-2) tidyAt((y+F)*W+F+i); } } }
static void turn(void){ for(int k=0;k<nt;k++){ side[Q[k]]^=3; D[Q[k]]=Qf[k]; } }
/** The depth map (dw x dh floats 0..1, bigger = nearer) goes to map(), then mapped() */
EX("map") f32* map(void){ return tb; }
static void undo(void);
EX("mapped") void mapped(void){ undo(); for(int y=0;y<dh;y++) memcpy(z+(y+P)*ds+P,tb+y*dw,dw*4); steps(); for(int y=0;y<dh;y++) hardRow(y,ta); f32*t=z; z=ta; ta=t; steps();
 for(int x=0;x<w;x++){ f64 u=(x+.5)*dw/w-.5,c=u<0?0:u>dw-1?dw-1:u; int i=xi[x]=imin((int)c,imax(0,dw-2)),m=xc[x]=imin(dw-1,imax(0,(int)__builtin_floor(u+.5))); xf[x]=(f32)(c-i); for(int k=0;k<8;k++) xw[x*8+k]=(f32)(m-R+k-u); reach(xw+x*8); xw[x*8+7]=0; } for(int x=0,g=0;g<=dw;g++){ while(x<w&&xc[x]<g) x++; xs[g]=g<dw?x:w; }
 memset(side,0,N); hrAt=-9; for(int y=0;y<h;y++) depthRow(y); nt=0; for(int y=2;y<h-2;y++) tidyRow(y); turn();
 int n=0,e=nt; for(int k=0;k<e;k++) for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ int p=Q[k]+j*W+i,x=p%W-F,y=p/W-F; if(!lev[p]&&side[p]&&x>1&&y>1&&x<w-2&&y<h-2&&n<cap){ lev[p]=1; Zi[n++]=p; } } nt=0; // a second round, only where the first has changed something
 for(int k=0;k<n;k++){ int p=Zi[k],s=side[p]; lev[p]=0; if(side[p-1]!=s||side[p+1]!=s||side[p-2]!=s||side[p+2]!=s||side[p-W]!=s||side[p+W]!=s||side[p-2*W]!=s||side[p+2*W]!=s) tidyAt(p); } turn(); }
// ---- layers. Pixels in lists are y << 16 | x, both with the frame
#define PX(q) ((int)((q)&0xffff))
#define PY(q) ((int)((q)>>16))
#define AT(q) (PY(q)*W+PX(q))
#define TO(q,k) ((q)+NX[k]+(NY[k]<<16))
static const int NX[8]={-1,1,0,0,-1,1,-1,1},NY[8]={0,0,-1,1,-1,-1,1,1}; static f32 cut,gain; static int n0,n1,b0,b1,nz,level[IN+WIDE+3];
/** 1. Outward margin: far pixels beside a nearer surface hold a mix of both colours. Qf: depth of that surface, Qs: its closest rim pixel, out: distance to it */
INL void rim(int x,int y){ int p=(y+F)*W+F+x,k=p; f32 m=D[p],t=m+cut; if(D[p-1]>m) m=D[k=p-1]; if(D[p+1]>m) m=D[k=p+1]; if(D[p-W]>m) m=D[k=p-W]; if(D[p+W]>m) m=D[k=p+W]; if(m>t&&n1<cap){ out[p]=1; rch[k]=OUT; Q[n1]=(u32)(y+F)<<16|(x+F); Qs[n1]=(u32)(k/W)<<16|k%W; Qf[n1++]=m; } }
ROW rimRow(int y){ const f32*d=ROWAT(D,y); for(int x=0;x<w;x+=4) for(u32 m=wasm_i32x4_bitmask(wasm_f32x4_gt(MAX(MAX(ld(d+x-1),ld(d+x+1)),MAX(ld(d+x-W),ld(d+x+W))),ADD(ld(d+x),S4(cut))));m;m&=m-1){ int i=x+__builtin_ctz(m); if(i<w) rim(i,y); } }
#define INSIDE(x,y) ((u32)((x)-F)<(u32)w&&(u32)((y)-F)<(u32)h)
/** Beyond OUT pixels the margin goes on only where the photo still shows the near colour (out of focus, soft lenses) */
static int soft(int i,int L){ u32 q=Q[i]; int p=AT(q),x=PX(q),y=PY(q),sx=PX(Qs[i]),sy=PY(Qs[i]); f32 ux=(f32)(x-sx)/L,uy=(f32)(y-sy)/L; int fx=rnd(sx+ux*(L+6)),fy=rnd(sy+uy*(L+6)),nx=rnd(sx-ux*3),ny=rnd(sy-uy*3); if(!INSIDE(fx,fy)||!INSIDE(nx,ny)) return 0; int f=fy*W+fx,n=ny*W+nx; if(Qf[i]-D[f]<=cut||Qf[i]-D[n]>cut*1.5f) return 0;
 v b=px(I[f]),r=SUB(px(I[n]),b); f32 s=rgb(MUL(r,r)),t=rgb(MUL(SUB(px(I[p]),b),r))/s; return s>1600&&t>.07f&&t<1.4f; }
ROW marginRun(int e){ for(;n0<e;n0++){ u32 q=Q[n0],s=Qs[n0]; f32 near=Qf[n0]; int d=out[AT(q)]; for(int k=0;k<4;k++){ u32 t=TO(q,k); int n=AT(t); if(out[n]||near-D[n]<=cut||n1>=cap) continue; int dx=PX(t)-PX(s),dy=PY(t)-PY(s); f32 L=__builtin_sqrtf((f32)(dx*dx+dy*dy)); if(L>OUT+.3f){ if(L>WIDE||!soft(n0,d)) continue; if(L>rch[AT(s)]) rch[AT(s)]=(u8)__builtin_ceilf(L); } out[n]=imax(1,rnd(L)); Q[n1]=t; Qs[n1]=s; Qf[n1++]=near; } } }
/** From here on D carries the near surface over its margin, and rch says there how wide that is */
static void carry(void){ for(int i=0;i<n1;i++){ int p=AT(Q[i]); Qd[i]=D[p]; D[p]=Qf[i]; rch[p]=rch[AT(Qs[i])]; } }
/** 2. Hidden zone: from the outer rim of the margin inwards, as far as the largest step can lay bare. Oz: the far depth, Or: the nearest clean far pixel, On: ring, Of: where it began, hid: place in this list + 1 */
INL void hide(u32 q,f32 far,u32 ref,int ring,int from){ if(b1>=cap) return; hid[AT(q)]=b1+1; Op[b1]=q; Oz[b1]=far; Or[b1]=ref; On[b1]=ring; Of[b1++]=from; }
ROW seedRun(int a,int e){ for(;a<e;a++) for(int k=0;k<4;k++){ u32 t=TO(Q[a],k); int n=AT(t); if(!out[n]&&Qf[a]-D[n]>cut){ hide(Q[a],D[n],t,1,out[AT(Q[a])]); break; } } }
INL int dist2(u32 a,u32 b){ int x=PX(a)-PX(b),y=PY(a)-PY(b); return x*x+y*y; }
static int ringEnd; ROW hideRun(int e){ f32 half=gain*w*.5f; for(;b0<e;b0++){ if(b0==ringEnd) ringEnd=b1; u32 q=Op[b0],ref=Or[b0]; int r=On[b0],p=AT(q),b[3]; f32 far=Oz[b0]; if(r>=imin(250,Of[b0]+3+(int)__builtin_ceilf((D[p]-far)*half+1))) continue;
  for(int j=0;j<3;j++){ int i=p+(j-1)*W-1; v m=ld(hid+i); b[j]=wasm_i32x4_bitmask(AND(wasm_f32x4_gt(SUB(ld(D+i),S4(far)),S4(cut)),wasm_v128_or(wasm_i32x4_eq(m,I4(0)),wasm_i32x4_gt(m,I4(ringEnd))))); } // near enough, and not reached yet or only by the same ring
  for(int m=(b[1]&1)|(b[1]>>1&2)|(b[0]<<1&4)|(b[2]<<2&8)|(b[0]<<4&16)|(b[0]<<3&32)|(b[2]<<6&64)|(b[2]<<5&128);m;m&=m-1){ u32 t=TO(q,__builtin_ctz(m)); int n=(int)hid[AT(t)]-1; if(n<0) hide(t,far,ref,r+1,Of[b0]); else if(dist2(t,ref)<dist2(t,Or[n])){ Or[n]=ref; Oz[n]=far; } } } }
/** 3. Soft outline: which pixels, sorted by their place across it. lev = IN + distance outside, IN + 1 - distance inside */
INL void inwards(int k,int l,int*n){ for(int i=0;i<4;i++){ int p=AT(TO(Op[k],i)); if(!lev[p]&&!out[p]&&hid[p]&&D[p]-Oz[k]>cut){ lev[p]=l; Zi[(*n)++]=hid[p]-1; } } }
static void zone(void){ int a=0,b=0; for(int k=0;k<b1;k++){ int p=AT(Op[k]); if(out[p]) lev[p]=IN+out[p]; } for(int k=0;k<b1;k++) if(out[AT(Op[k])]==1) inwards(k,IN,&b); for(int s=IN-1;s>0;s--) for(int e=b;a<e;a++) inwards(Zi[a],s,&b);
 memset(level,0,sizeof level); for(int k=0;k<b1;k++) level[lev[AT(Op[k])]+1]++; level[1]=0; for(int l=1;l<IN+WIDE+3;l++) level[l]+=level[l-1]; nz=level[IN+WIDE+1]; int at[IN+WIDE+3]; memcpy(at,level,sizeof at); for(int k=0;k<b1;k++){ int l=lev[AT(Op[k])]; if(l) Zi[at[l]++]=k; } } // level[l] .. level[l + 1]: the pixels of level l
/** Mean colour of the neighbours that count, by distance (in fortieths) */
static const int32_t NEAR[6][4]={{5,8,10,8},{8,20,40,20},{10,40,5,40},{8,20,40,20},{5,8,10,8},{5,8,10,8}};
INL u32 mean(int p,const v*m,u32 none){ v c[6],s=I4(0),a=s,b=s; around(I,p,c); for(int i=0;i<6;i++){ v k=AND(m[i],ld(NEAR[i])),t=wasm_i8x16_shuffle(c[i],c[i],0,4,8,12,1,5,9,13,2,6,10,14,3,7,11,15); s=wasm_i32x4_add(s,k); k=wasm_i16x8_narrow_i32x4(k,k); a=wasm_i32x4_add(a,wasm_i32x4_dot_i16x8(wasm_u16x8_extend_low_u8x16(t),k)); b=wasm_i32x4_add(b,wasm_i32x4_dot_i16x8(wasm_u16x8_extend_high_u8x16(t),k)); }
 s=wasm_i32x4_add(s,wasm_i32x4_shuffle(s,s,2,3,0,1)); int n=wasm_i32x4_extract_lane(s,0)+wasm_i32x4_extract_lane(s,1); return n?pack(MUL(wasm_f32x4_convert_i32x4(wasm_i32x4_add(wasm_i32x4_shuffle(a,b,0,2,4,6),wasm_i32x4_shuffle(a,b,1,3,5,7))),S4(inv[n])))|0xff000000u:none; }
/** 4. The colour of the near surface, carried outwards across that zone, level by level */
ROW frontRun(int g,int e){ for(;g<e;g++){ int k=Zi[g],p=AT(Op[k]); v d[6]; around(D,p,d); for(int i=0;i<6;i++) d[i]=wasm_f32x4_lt(SUB(S4(Fz[k]),d[i]),S4(cut*1.5f)); I[p]=mean(p,d,I[p]); } }
/** 5. The fine grain of the picture, mirrored at the edge of the hidden zone (in quarters); hard structure is held back */
INL v four_(const void*m,int a,int b,int c,int d){ const u32*r=m; return wasm_v128_load32_lane(r+d,wasm_v128_load32_lane(r+c,wasm_v128_load32_lane(r+b,wasm_v128_load32_zero(r+a),1),2),3); }
ROW grainRun(int k,int e){ for(;k<e;k++){ Dt[k]=0; if(On[k]<2) continue; f32 far=Oz[k]; int x=PX(Op[k]),y=PY(Op[k]),nx=PX(Or[k]),ny=PY(Or[k]); f32 m=1+2/__builtin_sqrtf((f32)dist2(Op[k],Or[k])); int sx=rnd(nx+(nx-x)*m),sy=rnd(ny+(ny-y)*m); if(!INSIDE(sx-3,sy-3)||!INSIDE(sx+3,sy+3)) continue; int s=sy*W+sx; if(!(abs_(D[s]-far)<cut*1.5f)) continue;
  v l=S4(cut*1.5f),z=S4(far),a=wasm_f32x4_lt(ABS(SUB(four_(D,s+3,s-3,s+3*W,s-3*W),z)),l),b=wasm_f32x4_lt(ABS(SUB(four_(D,s+2*W+2,s+2*W-2,s-2*W+2,s-2*W-2),z)),l),u=AND(four_(I,s+3,s-3,s+3*W,s-3*W),a),g=AND(four_(I,s+2*W+2,s+2*W-2,s-2*W+2,s-2*W-2),b),t=wasm_i16x8_add(wasm_i16x8_add(wasm_u16x8_extend_low_u8x16(u),wasm_u16x8_extend_high_u8x16(u)),wasm_i16x8_add(wasm_u16x8_extend_low_u8x16(g),wasm_u16x8_extend_high_u8x16(g))); t=wasm_i32x4_add(wasm_u32x4_extend_low_u16x8(t),wasm_u32x4_extend_high_u16x8(t)); int n=1+__builtin_popcount(wasm_i32x4_bitmask(a)|wasm_i32x4_bitmask(b)<<4);
  v o=px(I[s]),c=SUB(o,MUL(ADD(wasm_f32x4_convert_i32x4(t),o),S4(inv[n]))); c=MUL(c,S4(4*fmin_(1,(On[k]-1)/3.f)/(1+rgb(MUL(c,c))*6e-4f))); c=wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_nearest(c)); c=wasm_i16x8_narrow_i32x4(c,c); Dt[k]=wasm_i32x4_extract_lane(wasm_i8x16_narrow_i16x8(c,c),0); } }
/** 6. Colours of the hidden zone, ring by ring from the clean far side. I and D become the layer behind */
ROW backRun(int k,int e){ for(;k<e;k++){ int p=AT(Op[k]); f32 far=Oz[k]; v d[6]; around(D,p,d); for(int i=0;i<6;i++) d[i]=wasm_f32x4_le(ABS(SUB(d[i],S4(far))),S4(cut*1.5f)); I[p]=mean(p,d,I[AT(Or[k])]); D[p]=far; } }
/** 7. The layer in front: where the photo's colour lies between the two, it is translucent. The grain comes on the layer behind */
ROW layerRun(int k,int e){ for(;k<e;k++){ int p=AT(Op[k]),l=lev[p]; v col=px(I[p]); if(l){ int d=l-IN,M=d>0?rch[p]:OUT; v c=px(Oi[k]),f=px(Fc[k]),r=SUB(f,col); f32 prior=unit(.5f-(d-.5f)/(M-1)),len=rgb(MUL(r,r)),al=len>1?unit(rgb(MUL(SUB(c,col),r))/len):prior,sure=unit((__builtin_sqrtf(len)-10)/40); al=al*sure+prior*(1-sure);
   if(d>0){ al=fmin_(al,1-(f32)(d-1)/M); if(al<.05f) al=0; } else { al=fmax_(al,(f32)(1-d)/(IN+1)); if(al>.95f) al=1; }
   if(al<1){ f32 m=unit(al*3); v u=MUL(SUB(c,MUL(col,S4(1-al))),S4(1/fmax_(al,.3f))); u=MIN(MAX(u,SUB(MIN(c,f),S4(6))),ADD(MAX(c,f),S4(6))); Fc[k]=(pack(ADD(MUL(u,S4(m)),MUL(f,S4(1-m))))&0xffffff)|(u32)rnd(al*255)<<24; } else Fc[k]=Oi[k]; }
  if(Dt[k]) I[p]=pack(ADD(col,MUL(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(wasm_i16x8_extend_low_i8x16(wasm_i32x4_make(Dt[k],0,0,0)))),S4(.25f))))|0xff000000u; } }
/** The pixels of the layer in front in the order in which a view needs them */
ROW sortRow(int y){ int n=rows[y]; const u32*r=ROWAT(hid,y); for(int x=0;x<w;x++){ if(!r[x]) continue; Sx[n]=x; Sc[n]=Fc[r[x]-1]; Sz[n++]=Fz[r[x]-1]; } rows[y+1]=n; }
static int built; static void undo(void){ if(!built) return; built=0; for(int k=0;k<b1;k++){ int p=AT(Op[k]); I[p]=Oi[k]; D[p]=Fz[k]; } for(int i=0;i<n1;i++) D[AT(Q[i])]=Qd[i]; }
#define RUNS(f,n) for(int k=0;k<(n);k+=RUN) f(k,imin(n,k+RUN))
/** parallax: how far the camera goes, as a share of the width; pivot: depth of the subject. Smaller steps than cut move under two pixels either way: stretched, not cut */
EX("layers") void layers(f32 parallax,f32 pivot){ undo(); gain=fmin_(parallax/fmax_(pivot,.12f),parallax*2.2f); cut=fmin_(.08f,fmax_(.03f,4/(gain*w))); n0=n1=b0=b1=0; for(int y=0;y<h;y++) rimRow(y); while(n0<n1) marginRun(imin(n1,n0+RUN)); carry(); RUNS(seedRun,n1); ringEnd=b1; while(b0<b1) hideRun(imin(b1,b0+RUN)); zone();
 for(int k=0;k<b1;k++){ int p=AT(Op[k]); Oi[k]=Fc[k]=I[p]; Fz[k]=D[p]; if(lev[p]) D[p]=NO; } for(int i=0;i<n1;i++) D[AT(Q[i])]=NO; for(int l=1;l<=IN+WIDE;l++){ for(int g=level[l];g<level[l+1];g+=RUN) frontRun(g,imin(level[l+1],g+RUN)); for(int g=level[l];g<level[l+1];g++) D[AT(Op[Zi[g]])]=Fz[Zi[g]]; }
 for(int g=0;g<nz;g++) Fc[Zi[g]]=I[AT(Op[Zi[g]])]; for(int k=0;k<b1;k++) D[AT(Op[k])]=NO; RUNS(grainRun,b1); RUNS(backRun,b1); RUNS(layerRun,b1); rows[0]=0; for(int y=0;y<h;y++) sortRow(y);
 for(int i=0;i<n1;i++){ int p=AT(Q[i]); if(!hid[p]) D[p]=Qd[i]; out[p]=rch[p]=rch[AT(Qs[i])]=0; } for(int k=0;k<b1;k++) hid[AT(Op[k])]=lev[AT(Op[k])]=0; built=1; }
// ---- a view: every row of both layers is moved by its depth, with a depth buffer. Within a surface it is interpolated
static f32 S,piv; // how far a difference of 1 moves, and the depth that stands still
INL u32 mix(const u32*c,f32 f){ v a=wasm_u16x8_extend_low_u8x16(wasm_v128_load64_zero(c)),b=wasm_i64x2_shuffle(a,a,1,1); a=wasm_i16x8_add(a,wasm_i16x8_q15mulr_sat(wasm_i16x8_sub(b,a),wasm_i16x8_splat((short)(f*32767)))); return wasm_i32x4_extract_lane(wasm_u8x16_narrow_i16x8(a,a),0); }
/** zu, o: nearest opaque sample of either layer and its colour; zo, io, fo: nearest sample of the translucent rim */
INL void put(const u32*C,int x,int solid,int a,f32 d,f32 f,u32*o){ if((u32)a>=(u32)w) return; if(!solid){ if(d>zo[a]){ zo[a]=d; io[a]=x; fo[a]=f; } } else if(d>zu[a]){ zu[a]=d; o[a]=f>0?mix(C+x,f):C[x]; } }
INL void pair(const f32*Z,const u32*C,int x,u32*o){ f32 z0=Z[x],z1=Z[x+1],X0=x+S*(z0-piv),X1=x+1+S*(z1-piv); int s0=C[x]>>24==255,s1=C[x+1]>>24==255; if(abs_(z1-z0)<=cut){ int a=imax(0,(int)__builtin_ceilf(X0)),b=imin(w,(int)__builtin_ceilf(X1)); if(a>=b) return; f32 k=1/(X1-X0); for(;a<b;a++){ f32 f=(a-X0)*k; put(C,x,s0&&s1,a,z0+(z1-z0)*f,f,o); } }
 else { put(C,x,s0,(int)__builtin_floorf(X0+.5f),z0,0,o); put(C,x+1,s1,(int)__builtin_ceilf(X1-.5f),z1,0,o); } } // a cut: both rims reach half a pixel further, so that no crack opens between a surface and its continuation in the other layer
/** Four pairs at once: straight into the row where they come to lie side by side, otherwise one after the other */
INL void four(const f32*Z,const u32*C,int x,u32*o,int front){ v z0=ld(Z+x),z1=ld(Z+x+1),d=SUB(z1,z0),at=ADD(S4(x),wasm_f32x4_const(0,1,2,3)),X0=ADD(at,MUL(S4(S),SUB(z0,S4(piv)))),X1=ADD(ADD(at,S4(1)),MUL(S4(S),SUB(z1,S4(piv)))),a=wasm_f32x4_ceil(X0),b=wasm_f32x4_ceil(X1),ok=wasm_f32x4_le(ABS(d),S4(cut)),c=ld(C+x),e=ld(C+x+1); if(front) ok=AND(ok,wasm_i32x4_eq(wasm_u32x4_shr(AND(c,e),24),I4(255)));
 v f=wasm_f32x4_div(SUB(a,X0),SUB(X1,X0)),y=ADD(z0,MUL(d,f)),k=wasm_i32x4_trunc_sat_f32x4(MUL(f,S4(32767))),l=wasm_u16x8_extend_low_u8x16(c),g=wasm_u16x8_extend_high_u8x16(c); l=wasm_i16x8_add(l,wasm_i16x8_q15mulr_sat(wasm_i16x8_sub(wasm_u16x8_extend_low_u8x16(e),l),wasm_i8x16_shuffle(k,k,0,1,0,1,0,1,0,1,4,5,4,5,4,5,4,5))); g=wasm_i16x8_add(g,wasm_i16x8_q15mulr_sat(wasm_i16x8_sub(wasm_u16x8_extend_high_u8x16(e),g),wasm_i8x16_shuffle(k,k,8,9,8,9,8,9,8,9,12,13,12,13,12,13,12,13))); l=wasm_u8x16_narrow_i16x8(l,g);
 int i=(int)LANE(a,0); if(i>=0&&i+4<=w&&wasm_i32x4_all_true(AND(ok,wasm_f32x4_eq(SUB(b,a),S4(1))))){ v old=ld(zu+i),m=wasm_f32x4_gt(y,old); st(zu+i,wasm_v128_bitselect(y,old,m)); st(o+i,wasm_v128_bitselect(l,ld(o+i),m)); return; }
#define ONE(q) if(!wasm_i32x4_extract_lane(ok,q)) pair(Z,C,x+q,o); else { int i=(int)LANE(a,q),n=(int)LANE(b,q)-i; if(n>1) pair(Z,C,x+q,o); else if(n==1&&(u32)i<(u32)w&&LANE(y,q)>zu[i]){ zu[i]=LANE(y,q); o[i]=wasm_i32x4_extract_lane(l,q); } }
 ONE(0) ONE(1) ONE(2) ONE(3) }
ROW moveRow(const f32*Z,const u32*C,int x,int e,u32*o){ for(;x+4<=e;x+=4) four(Z,C,x,o,0); for(;x<e;x++) pair(Z,C,x,o); }
ROW moveRun(const f32*Z,const u32*C,int x,int e,u32*o){ for(;x+4<=e;x+=4) four(Z,C,x,o,1); for(;x<e;x++) pair(Z,C,x,o); }
/** Nothing there at all (edge of the frame, or a third surface behind two others): the picture of the farther neighbour is mirrored into the gap */
ROW mendRow(const u32*C,u32*o,f32 soft_){ for(int x=0;x<w;x++){ if(x+4<=w&&!wasm_v128_any_true(wasm_f32x4_lt(ld(zu+x),S4(0)))){ x+=3; continue; } if(zu[x]>=0) continue; int r=x; while(r<w&&zu[r]<0) r++; int left=x>0&&(r>=w||zu[x-1]<=zu[r]),n=left?x-1:r,ok=n<w?n:-1; f32 zn=ok<0?0:zu[n]; for(int c=0;c<r-x;c++){ int k=left?x+c:r-1-c,m=left?x-1-c:r+c; if(ok>=0&&m>=0&&m<w&&abs_(zu[m]-zn)<soft_) ok=m; o[k]=ok<0?C[k]:o[ok]; } for(int k=x;k<r;k++) zu[k]=zn; x=r-1; }
 // cracks of one or two pixels inside a surface (noise of the depth) take the pixel beside them instead of the background behind
 for(int x=1;x<w-1;x++){ if(x+4<w&&!wasm_v128_any_true(wasm_f32x4_lt(ld(zu+x),SUB(ld(zu+x-1),S4(soft_))))){ x+=3; continue; } f32 d=zu[x-1],e=d-soft_; if(zu[x]>=e) continue; int n=zu[x+1]>e?1:x<w-2&&zu[x+2]>e?2:0; if(!n||abs_(zu[x+n]-d)>soft_) continue; zu[x]=d; o[x]=o[x-1]; if(n==2){ zu[x+1]=zu[x+2]; o[x+1]=o[x+2]; } x+=n-1; } }
/** The translucent rim of the near surface goes over that */
ROW rimsRow(const u32*C,u32*o){ for(int x=0;x<w;x++){ if(x+4<=w&&!wasm_v128_any_true(wasm_f32x4_gt(ld(zo+x),SUB(ld(zu+x),S4(.002f))))){ x+=3; continue; } if(!(zo[x]>zu[x]-.002f)) continue; f32 u=fo[x]; u32 p=C[io[x]],q=C[io[x]+1]; f32 a=(p>>24)*(1-u)/255,b=u>0?(q>>24)*u/255:0; o[x]=pack(ADD(MUL(px(o[x]),S4(1-a-b)),ADD(MUL(px(p),S4(a)),MUL(px(q),S4(b)))))|0xff000000u; } }
/** How near each pixel of the row is goes into its fourth byte, 0 .. 250 (255 is left for pictures of which nobody knows it). In the translucent rim it lies between the two, as the colour does */
ROW nearRow(const u32*C,u32*o,int rim){ int x=0; if(rim) for(int k=0;k<w;k++) if(zo[k]>zu[k]-.002f){ f32 u=fo[k],a=((C[io[k]]>>24)*(1-u)+(u>0?(C[io[k]+1]>>24)*u:0))/255; zu[k]+=(zo[k]-zu[k])*a; }
 for(;x+4<=w;x+=4){ v z=wasm_i32x4_trunc_sat_f32x4(MUL(MIN(MAX(ld(zu+x),S4(0)),S4(1)),S4(250))); st(o+x,wasm_v128_or(AND(ld(o+x),I4(0xffffff)),wasm_i32x4_shl(z,24))); } for(;x<w;x++) o[x]=(o[x]&0xffffff)|(u32)(unit(zu[x])*250)<<24; }
/** t: place of the camera, -1 .. 1; pivot: the depth that stands still. -> RGBN, until the next view: colour and nearness */
EX("view") u32* view(f32 t,f32 pivot){ S=-t*.5f*gain*w; piv=pivot; for(int y=0;y<h;y++){ const u32*C=ROWAT(I,y); u32*o=V+(up)y*w,*cr=cf+F; f32*zr=zf+F; int a=rows[y],e=rows[y+1],over=0; for(int x=0;x<w;x+=4) st(zu+x,S4(-1)); moveRow(ROWAT(D,y),C,0,w,o);
  if(e>a){ memcpy(cf,C-F,W*4); memcpy(zf,ROWAT(D,y)-F,W*4); for(int k=a;k<e;k++){ cr[Sx[k]]=Sc[k]; zr[Sx[k]]=Sz[k]; over|=Sc[k]>>24!=255; } if(over) for(int x=0;x<w;x+=4) st(zo+x,S4(-1)); for(int k=a;k<e;k++){ int x=Sx[k]; while(k+1<e&&Sx[k+1]==Sx[k]+1) k++; moveRun(zr,cr,imax(0,x-1),Sx[k]+1,o); } } // the layer in front is another picture only at the hidden pixels
  mendRow(C,o,fmax_(cut*1.5f,.08f)); if(over) rimsRow(cr,o); nearRow(cr,o,over); } return V; }
EX("used") u32 used(void){ return (u32)top; }
