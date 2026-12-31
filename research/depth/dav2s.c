// Depth Anything V2 Small (ViT-S/14 + DPT head) as one small freestanding WASM SIMD module. No imports, no threads.
// Weights stay int8 in memory (per-column scale) and are unpacked to float32 panels right before each product.
// One module does all the work, or two share it without shared memory: each keeps the numbers of half of the attention heads and of half of the hidden
// columns only, and after every step they swap their sums (tokens x 384 floats, outbox -> inbox). The head is cut into an upper and a lower part of the picture.
#include <wasm_simd128.h>
#include <stdint.h>
typedef float f32; typedef int8_t i8; typedef v128_t v;
#define EX(n) __attribute__((export_name(n)))
#define INL static inline __attribute__((always_inline))
#ifdef RELAXED
#define MADD(a,b,c) wasm_f32x4_relaxed_madd(a,b,c)
#define MR 8
#else
#define MADD(a,b,c) wasm_f32x4_add(wasm_f32x4_mul(a,b),c)
#define MR 6
#endif
#define NR 8
#define MC (MR*8)
#define ld(p) wasm_v128_load(p)
#define st(p,x) wasm_v128_store(p,x)
#define S4(x) wasm_f32x4_splat(x)
#define DIM 384
#define HID 1536
extern unsigned char __heap_base;
void *memcpy(void*d,const void*s,__SIZE_TYPE__ n){ char*a=d; const char*b=s; while(n>=16){ st(a,ld(b)); a+=16; b+=16; n-=16; } while(n--) *a++=*b++; return d; }
void *memset(void*d,int c,__SIZE_TYPE__ n){ char*a=d; v x=wasm_i8x16_splat((char)c); while(n>=16){ st(a,x); a+=16; n-=16; } while(n--) *a++=(char)c; return d; }
INL int imin(int a,int b){ return a<b?a:b; } INL int imax(int a,int b){ return a>b?a:b; }
// ---- bump allocator. dry: only count
static uintptr_t top, mark; static int dry;
static int fit(void){ uintptr_t have=(uintptr_t)__builtin_wasm_memory_size(0)<<16; return top<=have||__builtin_wasm_memory_grow(0,(top-have+65535)>>16)!=(uintptr_t)-1; }
static void* alloc(uintptr_t n){ if(!top) top=((uintptr_t)&__heap_base+63)&~63ul; uintptr_t p=top; top=(top+n+63)&~63ul; return dry||fit()?(void*)p:0; }
#define FA(n) ((f32*)alloc((uintptr_t)(n)*4))
// ---- this module's share: heads H0.. (nh of them), hidden columns C0.. (nc)
static int part, parts, H0, nh, C0, nc;
// ---- weights: in the file every matrix is [K rows x N columns], stored panel by panel (8 columns), scales first. init() makes the list of pieces that this share needs
typedef struct { uint32_t from,n,to; } Piece; static Piece pc[2048]; static int np; static uint32_t at; // at: place in the file
static void take(uint32_t from,uint32_t n,const void*to){ Piece*l=pc+np-1; if(np&&l->from+l->n==from&&l->to+l->n==(uint32_t)to) l->n+=n; else pc[np++]=(Piece){from,n,(uint32_t)to}; }
typedef struct { const f32*s; const i8*q; int K,N; const f32*b; } M;
static const f32* rf(int n){ const f32*p=FA(n); take(at,n*4,p); at+=n*4; return p; }
// of the K rows kn from k0 on, of the columns (g groups of equal size) cn from c0 on in each group. bias: 0 = there is none, -1 = the other share adds it
static M rd(int K,int N,int bias,int k0,int kn,int g,int c0,int cn){ int G=N/g; M m; m.K=kn; m.N=g*cn; f32*s=FA(m.N),*b=0; i8*q=alloc((uintptr_t)kn*m.N);
 for(int i=0;i<g;i++) take(at+(i*G+c0)*4,cn*4,s+i*cn); at+=N*4;
 for(int i=0;i<g;i++) for(int c=0;c<cn;c+=8) take(at+(uint32_t)(i*G+c0+c)*K+k0*8,kn*8,q+(uintptr_t)(i*cn+c)*kn); at=(at+(uint32_t)K*N+3)&~3u;
 if(bias>0){ b=FA(m.N); for(int i=0;i<g;i++) take(at+(i*G+c0)*4,cn*4,b+i*cn); } if(bias) at+=N*4; m.s=s; m.q=q; m.b=b; return m; }
#define ALL(K,N,bias) rd(K,N,bias,0,K,1,0,N)
typedef struct { const f32*n1w,*n1b,*l1,*n2w,*n2b,*l2; M qkv,proj,f1,f2; } Blk; static Blk B[12];
static M pe,pos,prj[4],up0,up1,dn3,rn[4],r4a,r4b,r4o,rcu[3][4],ro[3],oc1,oc2; static const f32 *cls,*nw,*nb,*o3w,*o3b;
static f32 *pB,*pA,*tmpC,*tA,*tB; // scratch: unpacked matrix, packed rows; a run of tiles before and after the products
#define TILES (MR*4)
static void weights(void){ int own=part?-1:1; np=0; at=0; top=0; pe=ALL(588,DIM,1); cls=rf(DIM); pos=ALL(1369,DIM,0);
 for(int i=0;i<12;i++){ Blk*b=B+i; b->n1w=rf(DIM); b->n1b=rf(DIM); b->qkv=rd(DIM,3*DIM,1,0,DIM,3,H0*64,nh*64); b->proj=rd(DIM,DIM,own,H0*64,nh*64,1,0,DIM); b->l1=rf(DIM); b->n2w=rf(DIM); b->n2b=rf(DIM); b->f1=rd(DIM,HID,1,0,DIM,1,C0,nc); b->f2=rd(HID,DIM,own,C0,nc,1,0,DIM); b->l2=rf(DIM); }
 nw=rf(DIM); nb=rf(DIM); static const int oc[4]={48,96,192,384}; for(int i=0;i<4;i++) prj[i]=ALL(DIM,oc[i],1); up0=ALL(48,768,1); up1=ALL(96,384,1); dn3=ALL(3456,384,1); for(int i=0;i<4;i++) rn[i]=ALL(9*oc[i],64,0);
 r4a=ALL(576,64,1); r4b=ALL(576,64,1); r4o=ALL(64,64,1); for(int i=0;i<3;i++){ for(int j=0;j<4;j++) rcu[i][j]=ALL(576,64,1); ro[i]=ALL(64,64,1); } oc1=ALL(576,32,1); oc2=ALL(288,32,1); o3w=rf(32); o3b=rf(1);
 pB=FA(3456*384); pA=FA(MC*4096); tmpC=FA(MR*NR); tA=FA(36*(TILES*96+16)); tB=FA(36*(TILES*64+16)); mark=top; }
EX("prepare") f32* prepare(int h,int w);
// share p of n (n = 1 or 2). -> size of the file of weights, 0 = no memory. pieces() then says what of it belongs where: from, length, to
EX("init") uint32_t init(int p,int n){ part=p; parts=n; H0=6*p/n; nh=6*(p+1)/n-H0; C0=HID*p/n; nc=HID*(p+1)/n-C0; dry=1; weights(); dry=0; return prepare(33,32)?at:0; } // the memory grows once, to what a usual photo needs
EX("pieces") Piece* pieces(void){ return pc; }
EX("count") int count(void){ return np; }
static f32* unpack(const M*m,f32*d){ const i8*q=m->q; f32*o=d; for(int p=0;p<m->N;p+=8){ v a=ld(m->s+p),b=ld(m->s+p+4); for(int k=0;k<m->K;k++){ v w=wasm_i16x8_load8x8(q); st(o,wasm_f32x4_mul(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_low_i16x8(w)),a)); st(o+4,wasm_f32x4_mul(wasm_f32x4_convert_i32x4(wasm_i32x4_extend_high_i16x8(w)),b)); q+=8; o+=8; } } return d; }
// ---- product kernel: MR packed rows x 8 columns
__attribute__((noinline)) static void kern(const f32*a,const f32*b,int K,const f32*bias,f32*C,int ldc){
 v c[MR][2]; 
#pragma clang loop unroll(full)
 for(int r=0;r<MR;r++){ c[r][0]=bias?ld(bias):S4(0); c[r][1]=bias?ld(bias+4):S4(0); }
 for(int k=0;k<K;k++){ v x=ld(b),y=ld(b+4);
#pragma clang loop unroll(full)
  for(int r=0;r<MR;r++){ v s=wasm_v128_load32_splat(a+r); c[r][0]=MADD(s,x,c[r][0]); c[r][1]=MADD(s,y,c[r][1]); }
  a+=MR; b+=8; }
#pragma clang loop unroll(full)
 for(int r=0;r<MR;r++){ st(C+r*ldc,c[r][0]); st(C+r*ldc+4,c[r][1]); } }
INL void tr4(const f32*a,const f32*b,const f32*c,const f32*d,v*o){ v p=ld(a),q=ld(b),r=ld(c),s=ld(d); v t0=wasm_i32x4_shuffle(p,q,0,4,1,5),t1=wasm_i32x4_shuffle(p,q,2,6,3,7),t2=wasm_i32x4_shuffle(r,s,0,4,1,5),t3=wasm_i32x4_shuffle(r,s,2,6,3,7); o[0]=wasm_i64x2_shuffle(t0,t2,0,2); o[1]=wasm_i64x2_shuffle(t0,t2,1,3); o[2]=wasm_i64x2_shuffle(t1,t3,0,2); o[3]=wasm_i64x2_shuffle(t1,t3,1,3); }
static f32 zero[4096];
// interleave MR row pieces of length n (n is a multiple of 4)
static f32* packrows(const f32*const*r,int n,f32*o){ for(int k=0;k<n;k+=4){ v a[4]; tr4(r[0]+k,r[1]+k,r[2]+k,r[3]+k,a);
#if MR==8
  v b[4]; tr4(r[4]+k,r[5]+k,r[6]+k,r[7]+k,b); for(int i=0;i<4;i++){ st(o,a[i]); st(o+4,b[i]); o+=8; }
#else
  v p=ld(r[4]+k),q=ld(r[5]+k),l=wasm_i32x4_shuffle(p,q,0,4,1,5),h=wasm_i32x4_shuffle(p,q,2,6,3,7); st(o,a[0]); wasm_v128_store64_lane(o+4,l,0); st(o+6,a[1]); wasm_v128_store64_lane(o+10,l,1); st(o+12,a[2]); wasm_v128_store64_lane(o+16,h,0); st(o+18,a[3]); wasm_v128_store64_lane(o+22,h,1); o+=24;
#endif
 } return o; }
// run packed strips against all panels
static void strips(int rows,int K,const f32*Bp,int N,const f32*bias,f32*C,int ldc){ for(int j=0;j<N;j+=8){ const f32*b=Bp+(uintptr_t)j*K; for(int i=0;i<rows;i+=MR){ if(rows-i>=MR) kern(pA+(uintptr_t)i*K,b,K,bias?bias+j:0,C+(uintptr_t)i*ldc+j,ldc); else { kern(pA+(uintptr_t)i*K,b,K,bias?bias+j:0,tmpC,8); for(int r=0;r<rows-i;r++){ st(C+(uintptr_t)(i+r)*ldc+j,ld(tmpC+r*8)); st(C+(uintptr_t)(i+r)*ldc+j+4,ld(tmpC+r*8+4)); } } } } }
// C[M x N] = A[M x K] * B + bias.  K must be a multiple of 4 (rows may be read up to that length)
static void gemm(const f32*A,int lda,int m,int K,const f32*Bp,int N,const f32*bias,f32*C,int ldc){ for(int i=0;i<m;i+=MC){ int n=m-i<MC?m-i:MC; for(int s=0;s<n;s+=MR){ const f32*r[MR]; for(int t=0;t<MR;t++) r[t]=s+t<n?A+(uintptr_t)(i+s+t)*lda:zero; packrows(r,K,pA+(uintptr_t)s*K); } strips(n,K,Bp,N,bias,C+(uintptr_t)i*ldc,ldc); } }
INL void mul(const f32*A,int lda,int m,const M*w,f32*C,int ldc){ gemm(A,lda,m,w->K,unpack(w,pB),w->N,w->b,C,ldc); }
// ---- maths
INL v vexp(v x){ x=wasm_f32x4_pmax(x,S4(-87.f)); x=wasm_f32x4_pmin(x,S4(88.f)); v n=wasm_f32x4_nearest(wasm_f32x4_mul(x,S4(1.44269504088896341f))); v r=wasm_f32x4_sub(x,wasm_f32x4_mul(n,S4(0.693359375f))); r=wasm_f32x4_sub(r,wasm_f32x4_mul(n,S4(-2.12194440e-4f)));
 v p=MADD(S4(1.9875691500e-4f),r,S4(1.3981999507e-3f)); p=MADD(p,r,S4(8.3334519073e-3f)); p=MADD(p,r,S4(4.1665795894e-2f)); p=MADD(p,r,S4(1.6666665459e-1f)); p=MADD(p,r,S4(5.0000001201e-1f)); p=MADD(p,r,S4(1.f)); p=MADD(p,r,S4(1.f)); return wasm_f32x4_mul(p,wasm_i32x4_shl(wasm_i32x4_add(wasm_i32x4_trunc_sat_f32x4(n),wasm_i32x4_splat(127)),23)); }
INL f32 hsum(v a){ return wasm_f32x4_extract_lane(a,0)+wasm_f32x4_extract_lane(a,1)+wasm_f32x4_extract_lane(a,2)+wasm_f32x4_extract_lane(a,3); }
static void softmax(f32*x,int n){ v m=S4(-1e30f); int i=0; for(;i+4<=n;i+=4) m=wasm_f32x4_pmax(m,ld(x+i)); f32 mx=-1e30f; for(int k=0;k<4;k++){ f32 t=((f32*)&m)[k]; if(t>mx) mx=t; } for(int k=i;k<n;k++) if(x[k]>mx) mx=x[k]; for(int k=n;k<((n+3)&~3);k++) x[k]=-1e30f; v M_=S4(mx),s=S4(0); for(i=0;i<n;i+=4){ v e=vexp(wasm_f32x4_sub(ld(x+i),M_)); if(i+4>n){ for(int k=n-i;k<4;k++) ((f32*)&e)[k]=0; } st(x+i,e); s=wasm_f32x4_add(s,e); } v r=S4(1.f/hsum(s)); for(i=0;i<n;i+=4) st(x+i,wasm_f32x4_mul(ld(x+i),r)); }
static void gelu(f32*x,int n){ v one=S4(1.f),half=S4(.5f),sg=wasm_i32x4_splat((int)0x80000000); for(int i=0;i<n;i+=4){ v a=ld(x+i),z=wasm_f32x4_mul(a,S4(.70710678118654752f)),u=wasm_f32x4_abs(z),t=wasm_f32x4_div(one,MADD(S4(.3275911f),u,one)); v p=MADD(S4(1.061405429f),t,S4(-1.453152027f)); p=MADD(p,t,S4(1.421413741f)); p=MADD(p,t,S4(-.284496736f)); p=MADD(p,t,S4(.254829592f)); v e=wasm_f32x4_sub(one,wasm_f32x4_mul(wasm_f32x4_mul(p,t),vexp(wasm_f32x4_neg(wasm_f32x4_mul(u,u))))); e=wasm_v128_or(e,wasm_v128_and(z,sg)); st(x+i,wasm_f32x4_mul(wasm_f32x4_mul(a,half),wasm_f32x4_add(one,e))); } }
static void lnorm(const f32*x,int m,const f32*w,const f32*b,f32*o){ for(int i=0;i<m;i++,x+=DIM,o+=DIM){ v s=S4(0); for(int k=0;k<DIM;k+=4) s=wasm_f32x4_add(s,ld(x+k)); v mu=S4(hsum(s)/DIM); s=S4(0); for(int k=0;k<DIM;k+=4){ v d=wasm_f32x4_sub(ld(x+k),mu); s=MADD(d,d,s); } v g=S4(1.f/__builtin_sqrtf(hsum(s)/DIM+1e-6f)); for(int k=0;k<DIM;k+=4) st(o+k,MADD(wasm_f32x4_mul(wasm_f32x4_sub(ld(x+k),mu),g),ld(w+k),ld(b+k))); } }
static void relu(const f32*x,f32*o,int n){ v z=S4(0); for(int i=0;i<n;i+=4) st(o+i,wasm_f32x4_pmax(z,ld(x+i))); }
static void addto(f32*a,const f32*b,int n){ for(int i=0;i<n;i+=4) st(a+i,wasm_f32x4_add(ld(a+i),ld(b+i))); }
// ---- network state
static int ph,pw,T,NP; static f32 *img,*X,*Y,*Q,*S,*Kp,*Vp,*A2,*Z,*In,*feat[4],*out; // Z: this share's sum, In: the other's
static f32 *rowb,*h1,*h2,*L[4],*path,*path2,*tt,*bnd,*bo; static int LH[4],LW[4];
#define BAND 16
// Rows a..b-1 of a map. Each share of the head makes only the rows that its part of the result hangs on: the maps below grow a little at the cut.
typedef struct { int a,b; } Rows; static Rows ro_,r2,r8,rp[4],rs[4],rl[4],rd3,rf_[4]; // result, its map at 8 rows per patch after and before the first of the last layers; per level: path, sum, lateral; before the last lateral, features
#define LEN(r) ((r).b-(r).a)
static Rows wide(Rows r,int m,int H){ return (Rows){imax(0,r.a-m),imin(H,r.b+m)}; }
static Rows under(Rows r,int H,int Ho){ f32 k=Ho>1?(f32)(H-1)/(Ho-1):0; return (Rows){imin(H-1,(int)(r.a*k)),imin(H,(int)((r.b-1)*k)+2)}; } // rows that resize() mixes rows r from
static void layout(void){ int h=ph,w=pw,ho=14*h; top=mark; LH[0]=4*h; LW[0]=4*w; LH[1]=2*h; LW[1]=2*w; LH[2]=h; LW[2]=w; LH[3]=(h+1)/2; LW[3]=(w+1)/2;
 ro_=(Rows){ho*part/parts,ho*(part+1)/parts}; r2=under(wide(ro_,1,ho),8*h,ho); r8=wide(r2,1,8*h); { Rows u=r8; int H=8*h; for(int l=0;l<4;l++){ rs[l]=under(u,LH[l],H); u=rp[l]=wide(rs[l],2,LH[l]); H=LH[l]; rl[l]=l<3?wide(u,2,H):u; } }
 { Rows r=wide(rl[0],1,LH[0]); rf_[0]=(Rows){r.a/4,(r.b+3)/4}; r=wide(rl[1],1,LH[1]); rf_[1]=(Rows){r.a/2,(r.b+1)/2}; rf_[2]=wide(rl[2],1,h); rd3=wide(rl[3],1,LH[3]); rf_[3]=(Rows){imax(0,2*rd3.a-1),imin(h,2*rd3.b)}; }
 for(int i=0;i<4;i++) feat[i]=FA(LEN(rf_[i])*w*(48<<i)); uintptr_t base=top;
 img=FA(h*14*w*14*3); X=FA(T*DIM); Y=FA(T*nc); Q=FA(T*3*nh*64); S=FA((uintptr_t)MC*NP); Kp=FA(NP*64); Vp=FA(NP*64); A2=FA(T*DIM); Z=FA(T*DIM); In=parts>1?FA(T*DIM):0; uintptr_t e=top; top=base;
 int big=LEN(r8)*8*w*64,mid=imax(imax(LEN(rf_[0])*16*w*48,LEN(rf_[1])*4*w*96),LEN(rd3)*LW[3]*384); for(int l=0;l<4;l++) mid=imax(mid,LEN(rl[l])*LW[l]*64);
 tt=FA(32*768); rowb=FA(3*(imax(14*w*32,imax(8*w*64,w*384))+768)); for(int i=0;i<4;i++) L[i]=FA(LEN(rl[i])*LW[i]*64); path=FA(imax(big,LEN(ro_)*14*w)); path2=FA(big); h1=FA(mid); h2=FA(mid); bnd=FA((BAND+2)*14*w*32); bo=FA((BAND+2)*14*w*32); if(e>top) top=e; }
// inp: 14*ph x 14*pw x 3 floats, already normalised
f32* prepare(int h,int w){ ph=h; pw=w; T=h*w+1; NP=(T+7)&~7; dry=1; layout(); dry=0; return fit()?img:0; }
static f32 cub(f32 x){ const f32 a=-.75f; x=x<0?-x:x; return x<=1?((a+2)*x-(a+3))*x*x+1:x<2?((a*x-5*a)*x+8*a)*x-4*a:0; }
static void embed(void){ int ya=ph*part/parts,yb=ph*(part+1)/parts; if(parts>1) memset(Z,0,(uintptr_t)T*DIM*4); // patches, every share its own rows
 f32*P=Y; for(int y=ya;y<yb;y++) for(int x=0;x<pw;x++) for(int j=0;j<14;j++){ const f32*s=img+((uintptr_t)(y*14+j)*pw*14+x*14)*3; for(int k=0;k<42;k++) *P++=s[k]; } mul(Y,588,(yb-ya)*pw,&pe,Z+(uintptr_t)(1+ya*pw)*DIM,DIM);
 // position grid 37x37, bicubic, half pixel centres
 const f32*g=unpack(&pos,pB); // g is panelled: g[p*1369*8 + i*8 + c]
 for(int y=ya;y<yb;y++){ f32 sy=(y+.5f)*37.f/ph-.5f; int iy=(int)__builtin_floorf(sy); f32 wy[4]; for(int k=0;k<4;k++) wy[k]=cub(sy-(iy-1+k)); for(int x=0;x<pw;x++){ f32 sx=(x+.5f)*37.f/pw-.5f; int ix=(int)__builtin_floorf(sx); f32 wx[4]; for(int k=0;k<4;k++) wx[k]=cub(sx-(ix-1+k)); f32*o=Z+(uintptr_t)(1+y*pw+x)*DIM;
   for(int j=0;j<4;j++){ int yy=iy-1+j; yy=yy<0?0:yy>36?36:yy; for(int i=0;i<4;i++){ int xx=ix-1+i; xx=xx<0?0:xx>36?36:xx; v w=S4(wy[j]*wx[i]); int c=yy*37+xx; for(int p=0;p<48;p++){ const f32*s=g+(uintptr_t)p*1369*8+c*8; st(o+p*8,MADD(ld(s),w,ld(o+p*8))); st(o+p*8+4,MADD(ld(s+4),w,ld(o+p*8+4))); } } } } }
 if(!part) for(int k=0;k<DIM;k++) Z[k]=cls[k]; }
static void attend(const Blk*b){ int D=nh*64,L=3*D; lnorm(X,T,b->n1w,b->n1b,Y); mul(Y,DIM,T,&b->qkv,Q,L); { v s=S4(.125f); for(int t=0;t<T;t++) for(int k=0;k<D;k+=4){ f32*q=Q+(uintptr_t)t*L+k; st(q,wasm_f32x4_mul(ld(q),s)); } }
 for(int h=0;h<nh;h++){ const f32*q=Q+h*64,*k=q+D,*vv=k+D;
  for(int t=0;t<NP;t+=8){ f32*o=Kp+(uintptr_t)t*64; const f32*r[8]; for(int e=0;e<8;e++) r[e]=t+e<T?k+(uintptr_t)(t+e)*L:zero; for(int d=0;d<64;d+=4){ v a[4],c[4]; tr4(r[0]+d,r[1]+d,r[2]+d,r[3]+d,a); tr4(r[4]+d,r[5]+d,r[6]+d,r[7]+d,c); for(int e=0;e<4;e++){ st(o,a[e]); st(o+4,c[e]); o+=8; } } }
  int TP=(T+3)&~3; for(int d=0;d<64;d+=8){ f32*o=Vp+(uintptr_t)d*TP; for(int t=0;t<T;t++,o+=8){ st(o,ld(vv+(uintptr_t)t*L+d)); st(o+4,ld(vv+(uintptr_t)t*L+d+4)); } for(int t=T;t<TP;t++,o+=8){ st(o,S4(0)); st(o+4,S4(0)); } }
  for(int t=0;t<T;t+=MC){ int n=T-t<MC?T-t:MC; gemm(q+(uintptr_t)t*L,L,n,64,Kp,NP,0,S,NP); for(int e=0;e<n;e++) softmax(S+(uintptr_t)e*NP,T); gemm(S,NP,n,TP,Vp,64,0,A2+(uintptr_t)t*D+h*64,D); } }
 mul(A2,D,T,&b->proj,Z,DIM); }
static void think(const Blk*b){ lnorm(X,T,b->n2w,b->n2b,A2); mul(A2,DIM,T,&b->f1,Y,nc); gelu(Y,T*nc); mul(Y,nc,T,&b->f2,Z,DIM); }
static void feature(int f){ Rows r=rf_[f]; int n=LEN(r)*pw; lnorm(X+(uintptr_t)(1+r.a*pw)*DIM,n,nw,nb,A2); mul(A2,DIM,n,prj+f,feat[f],prj[f].N); }
// step 0: patches, 1..24: attention and hidden layer of the 12 blocks in turn, 25: nothing new. Each step first puts the sums of the one before together, so between two steps outbox() of one share has to come to inbox() of the other
EX("step") void step(int s){ if(s){ int n=T*DIM; if(parts>1) addto(Z,In,n); if(s==1) memcpy(X,Z,(uintptr_t)n*4); else { const Blk*b=B+(s-2)/2; const f32*l=s&1?b->l2:b->l1; for(int t=0;t<n;t+=DIM) for(int k=0;k<DIM;k+=4) st(X+t+k,MADD(ld(Z+t+k),ld(l+k),ld(X+t+k))); } if(s>6&&s%6==1) feature(s/6-1); }
 if(!s) embed(); else if(s<25){ if(s&1) attend(B+s/2); else think(B+s/2-1); } }
EX("outbox") f32* outbox(void){ return Z; }
EX("inbox") f32* inbox(void){ return In; }
// ---- convolutions, H x W x C. in: from row ia on, o: rows r
static void conv3(const f32*in,int ia,int H,int W,int C,const M*w,f32*o,Rows r,int stride){ const f32*Bp=unpack(w,pB); int Wo=(W+stride-1)/stride,Rw=(W+2)*C,K=9*C; memset(rowb,0,(uintptr_t)Rw*12); int have[3]={-9,-9,-9};
 for(int y=r.a;y<r.b;y++,o+=Wo*w->N){ int cy=y*stride; const f32*seg[3]; for(int j=0;j<3;j++){ int yy=cy-1+j; int s=(yy+3)%3; f32*d=rowb+(uintptr_t)s*Rw; if(have[s]!=yy){ if(yy<0||yy>=H) memset(d,0,(uintptr_t)Rw*4); else memcpy(d+C,in+(uintptr_t)(yy-ia)*W*C,(uintptr_t)W*C*4); have[s]=yy; } seg[j]=d; }
  for(int x=0;x<Wo;x+=MC){ int n=Wo-x<MC?Wo-x:MC; for(int s=0;s<n;s+=MR){ f32*p=pA+(uintptr_t)s*K; for(int j=0;j<3;j++){ const f32*q[MR]; for(int t=0;t<MR;t++) q[t]=s+t<n?seg[j]+(uintptr_t)(x+s+t)*stride*C:zero; p=packrows(q,3*C,p); } } strips(n,K,Bp,w->N,w->b,o+x*w->N,w->N); } } }
// The same with stride 1 in Winograd's way, F(4x4, 3x3): every 4 x 4 pixels take 36 products per pair of channels instead of 144
INL void at6(v a,v b,v c,v d,v e,v f,v*o){ v p=MADD(S4(-4.f),c,e),q=MADD(S4(-4.f),b,d),r=wasm_f32x4_sub(e,c),s=wasm_f32x4_sub(d,b); s=wasm_f32x4_add(s,s); o[0]=MADD(S4(4.f),a,MADD(S4(-5.f),c,e)); o[1]=wasm_f32x4_add(p,q); o[2]=wasm_f32x4_sub(p,q); o[3]=wasm_f32x4_add(r,s); o[4]=wasm_f32x4_sub(r,s); o[5]=MADD(S4(4.f),b,MADD(S4(-5.f),d,f)); }
INL void of6(v a,v b,v c,v d,v e,v f,v*o){ v s=wasm_f32x4_add(b,c),t=wasm_f32x4_sub(b,c),x=wasm_f32x4_add(d,e),y=wasm_f32x4_sub(d,e); o[0]=wasm_f32x4_add(a,wasm_f32x4_add(s,x)); o[1]=MADD(S4(2.f),y,t); o[2]=MADD(S4(4.f),x,s); o[3]=wasm_f32x4_add(MADD(S4(8.f),y,t),f); }
INL void at3(v a,v b,v c,v*o){ v p=wasm_f32x4_mul(wasm_f32x4_add(a,c),S4(-1/6.f)),q=wasm_f32x4_mul(b,S4(-1/6.f)),r=MADD(a,S4(1/24.f),wasm_f32x4_mul(c,S4(1/6.f))),s=wasm_f32x4_mul(b,S4(1/12.f)); o[0]=wasm_f32x4_mul(a,S4(.25f)); o[1]=wasm_f32x4_add(p,q); o[2]=wasm_f32x4_sub(p,q); o[3]=wasm_f32x4_add(r,s); o[4]=wasm_f32x4_sub(r,s); o[5]=c; }
// the kernel at the 36 points: a [C x N] matrix in panels for each
static void kernelAt(const M*w,int C,f32*d){ int N=w->N; const f32*s=unpack(w,d+36*C*N); for(int p=0;p<N;p+=8) for(int c=0;c<C;c++) for(int h=0;h<8;h+=4){ const f32*g=s+(uintptr_t)p*9*C+c*8+h; f32*o=d+p*C+c*8+h; int k=C*8; v t[3][6],u[6];
#pragma clang loop unroll(full)
  for(int i=0;i<3;i++) at3(ld(g+i*k),ld(g+(3+i)*k),ld(g+(6+i)*k),t[i]);
#pragma clang loop unroll(full)
  for(int j=0;j<6;j++){ at3(t[0][j],t[1][j],t[2][j],u); for(int i=0;i<6;i++) st(o+(uintptr_t)(j*6+i)*C*N,u[i]); } } }
// one tile: 6 x 6 pixels (their addresses) -> 36 points, d apart; and 36 points -> 4 x 4 pixels
__attribute__((noinline)) static void tileAt(const f32*const*p,int C,f32*o,int d){ for(int c=0;c<C;c+=4){ v a[6][6],b[6];
#pragma clang loop unroll(full)
  for(int j=0;j<6;j++){ const f32*const*q=p+j*6; at6(ld(q[0]+c),ld(q[1]+c),ld(q[2]+c),ld(q[3]+c),ld(q[4]+c),ld(q[5]+c),a[j]); }
#pragma clang loop unroll(full)
  for(int i=0;i<6;i++){ at6(a[0][i],a[1][i],a[2][i],a[3][i],a[4][i],a[5][i],b); for(int j=0;j<6;j++) st(o+(uintptr_t)(j*6+i)*d+c,b[j]); } } }
__attribute__((noinline)) static void tileOf(const f32*s,int d,int N,const f32*bias,f32*const*q){ for(int n=0;n<N;n+=4,s+=4){ v a[6][4],b[4],z=ld(bias+n);
#pragma clang loop unroll(full)
  for(int j=0;j<6;j++){ const f32*g=s+(uintptr_t)j*6*d; of6(ld(g),ld(g+d),ld(g+2*d),ld(g+3*d),ld(g+4*d),ld(g+5*d),a[j]); }
#pragma clang loop unroll(full)
  for(int i=0;i<4;i++){ of6(a[0][i],a[1][i],a[2][i],a[3][i],a[4][i],a[5][i],b); for(int j=0;j<4;j++) st(q[j*4+i]+n,wasm_f32x4_add(b[j],z)); } } }
static void conv4(const f32*in,int ia,int H,int W,int C,const M*w,f32*o,Rows r){ int N=w->N,dA=TILES*C+16,dB=TILES*N+16; static f32 waste[64]; kernelAt(w,C,pB);
 for(int y=r.a;y<r.b;y+=4) for(int x0=0;x0<W;x0+=TILES*4){ int n=imin(TILES,(W-x0+3)/4);
  for(int t=0;t<n;t++){ const f32*p[36]; for(int j=0;j<6;j++){ int yy=y-1+j; const f32*s=yy<0||yy>=H||yy>r.b?0:in+(uintptr_t)(yy-ia)*W*C; for(int i=0;i<6;i++){ int x=x0+t*4-1+i; p[j*6+i]=s&&x>=0&&x<W?s+x*C:zero; } } tileAt(p,C,tA+t*C,dA); }
  for(int f=0;f<36;f++) gemm(tA+f*dA,C,n,C,pB+(uintptr_t)f*C*N,N,0,tB+f*dB,N);
  for(int t=0;t<n;t++){ f32*q[16]; for(int j=0;j<4;j++) for(int i=0;i<4;i++){ int x=x0+t*4+i; q[j*4+i]=y+j<r.b&&x<W?o+((uintptr_t)(y+j-r.a)*W+x)*N:waste; } tileOf(tB+t*N,dB,N,w->b?w->b:zero,q); } } }
static void convT(const f32*in,int H,int W,const M*w,const f32*bias,int k,int Co,f32*o){ M m=*w; m.b=0; const f32*Bp=unpack(&m,pB); int N=w->N; f32*t=tt; for(int y=0;y<H;y++) for(int x=0;x<W;x+=32){ int n=W-x<32?W-x:32; gemm(in+((uintptr_t)y*W+x)*w->K,w->K,n,w->K,Bp,N,0,t,N); for(int e=0;e<n;e++) for(int j=0;j<k;j++){ f32*d=o+((uintptr_t)(y*k+j)*W*k+(x+e)*k)*Co; const f32*s=t+e*N+j*k*Co; for(int c=0;c<k*Co;c++) d[c]=s[c]+bias[c%Co]; } } }
static void resize(const f32*in,int ia,int H,int W,int C,int Ho,int Wo,f32*o,Rows r){ f32 ky=Ho>1?(f32)(H-1)/(Ho-1):0,kx=Wo>1?(f32)(W-1)/(Wo-1):0; for(int y=r.a;y<r.b;y++){ f32 sy=y*ky; int a=(int)sy; if(a>H-1) a=H-1; int b=a+1<H?a+1:a; v fy=S4(sy-a); a-=ia; b-=ia; for(int x=0;x<Wo;x++,o+=C){ f32 sx=x*kx; int l=(int)sx; if(l>W-1) l=W-1; int e=l+1<W?l+1:l; v fx=S4(sx-l); const f32*p=in+((uintptr_t)a*W+l)*C,*q=in+((uintptr_t)a*W+e)*C,*s=in+((uintptr_t)b*W+l)*C,*t=in+((uintptr_t)b*W+e)*C; for(int c=0;c<C;c+=4){ v u=ld(p+c),z=ld(s+c); u=MADD(wasm_f32x4_sub(ld(q+c),u),fx,u); z=MADD(wasm_f32x4_sub(ld(t+c),z),fx,z); st(o+c,MADD(wasm_f32x4_sub(z,u),fy,u)); } } } }
// x += b(relu(a(relu(x)))): x holds rows i, rows r of it come out right
static void rcu2(f32*x,Rows i,Rows r,int H,int W,const M*a,const M*b){ int k=W*64; Rows m=wide(r,1,H); relu(x,h1,LEN(i)*k); conv4(h1,i.a,H,W,64,a,h2,m); relu(h2,h2,LEN(m)*k); conv4(h2,m.a,H,W,64,b,h1,r); addto(x+(r.a-i.a)*k,h1,LEN(r)*k); }
EX("head") int head(int s){ int H=ph,W=pw;
 if(s==0){
  convT(feat[0],LEN(rf_[0]),W,&up0,up0.b,4,48,h1); conv4(h1,4*rf_[0].a,4*H,4*W,48,rn,L[0],rl[0]); convT(feat[1],LEN(rf_[1]),W,&up1,up1.b,2,96,h1); conv4(h1,2*rf_[1].a,2*H,2*W,96,rn+1,L[1],rl[1]); conv3(feat[2],rf_[2].a,H,W,192,rn+2,L[2],rl[2],1); conv3(feat[3],rf_[3].a,H,W,384,&dn3,h1,rd3,2); conv3(h1,rd3.a,LH[3],LW[3],384,rn+3,L[3],rl[3],1); return 1; }
 if(s==1){ rcu2(L[3],rl[3],rs[3],LH[3],LW[3],&r4a,&r4b); resize(L[3],rl[3].a,LH[3],LW[3],64,H,W,path2,rp[2]); mul(path2,64,LEN(rp[2])*W,&r4o,path,64); return 1; }
 if(s<=4){ int l=4-s; M*c=rcu[s-2]; int h=LH[l],w=LW[l],k=w*64; Rows u=l?rp[l-1]:r8; rcu2(L[l],rl[l],rp[l],h,w,c,c+1); addto(path,L[l]+(rp[l].a-rl[l].a)*k,LEN(rp[l])*k); rcu2(path,rp[l],rs[l],h,w,c+2,c+3); int nh_=l?LH[l-1]:8*H,nw_=l?LW[l-1]:8*W; resize(path,rp[l].a,h,w,64,nh_,nw_,path2,u); mul(path2,64,LEN(u)*nw_,ro+s-2,path,64); return 1; }
 if(s==5){ conv4(path,r8.a,8*H,8*W,64,&oc1,path2,r2); return 1; }
 // last stage: 14x upsampling and the two final layers, in bands of rows
 int Ho=14*H,Wo=14*W; if(s==6){ out=path;
  for(int y=ro_.a;y<ro_.b;y+=BAND){ Rows r={y,imin(y+BAND,ro_.b)},m=wide(r,1,Ho); resize(path2,r2.a,8*H,8*W,32,Ho,Wo,bnd,m); conv4(bnd,m.a,Ho,Wo,32,&oc2,bo,r); const f32*p=bo; for(int i=0;i<LEN(r)*Wo;i++,p+=32){ v q=S4(0),z=S4(0); for(int c=0;c<32;c+=4) q=MADD(wasm_f32x4_pmax(z,ld(p+c)),ld(o3w+c),q); f32 t=hsum(q)+o3b[0]; out[(uintptr_t)(y-ro_.a)*Wo+i]=t>0?t:0; } } return 1; }
 return 0; }
// this share's rows of the depth map: from row first() on, rows() of them
EX("result") f32* result(void){ return out; }
EX("first") int first(void){ return ro_.a; }
EX("rows") int rows(void){ return LEN(ro_); }
EX("used") uint32_t used(void){ return (uint32_t)top; }
