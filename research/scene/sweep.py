# A sweep of the phone past that table, with the camera's true path beside it, for tests/engine.mjs and its like: python sweep.py A night 360 640 6 36 0 1     (B day, C night: other hands; the last two: this part of so many)
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import json,math
from party import build; from scene import *
from bpy_extras.object_utils import world_to_camera_view
name,mode,W,H,spp,N=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]),int(sys.argv[6])
part,parts=int(sys.argv[7]),int(sys.argv[8])
CFG={ # travel(m), y wobble, z drift, rot noise deg, follow, diag, seed, subject motion
 'A':dict(L=.095,wy=.004,wz=.008,rn=.45,follow=.6,diag=0.0,seed=1,move=0),
 'B':dict(L=.120,wy=.009,wz=.020,rn=.9,follow=.9,diag=.22,seed=2,move=0),
 'C':dict(L=.085,wy=.004,wz=.006,rn=.5,follow=.5,diag=0.05,seed=3,move=1),
 'P':dict(L=.090,wy=.008,wz=.012,rn=1.5,follow=.7,diag=.05,seed=5,move=0)}[name]
import random; R=random.Random(CFG['seed'])
def smooth(k):
    f=[(R.uniform(.35,2.1),R.uniform(0,6.28),R.uniform(.4,1)) for _ in range(4)]; s=sum(a for _,_,a in f)
    return lambda t: sum(a*math.sin(2*math.pi*fr*t+p) for fr,p,a in f)/s*k*1.6
wy,wz,rx,ry,rz=smooth(CFG['wy']),smooth(CFG['wz']),smooth(CFG['rn']),smooth(CFG['rn']),smooth(CFG['rn']*1.6)
eg,ew=smooth(.10),smooth(.05)
s,cam=build(mode); s.render.resolution_x=W; s.render.resolution_y=H; s.cycles.samples=spp; s.render.use_persistent_data=True; s.render.threads_mode='FIXED'; s.render.threads=3
s.cycles.max_bounces=2; s.cycles.diffuse_bounces=1; s.cycles.glossy_bounces=2; s.cycles.transmission_bounces=2; s.cycles.denoising_prefilter='NONE'; s.cycles.denoising_quality='FAST'; s.cycles.use_adaptive_sampling=False
for im in bpy.data.images:
    if im.size[0]>512 and '.hdr' not in im.name.lower(): im.scale(512,512); im.pack()
s.render.image_settings.file_format='PNG'; s.render.use_motion_blur=False
helmet=bpy.data.objects['helmet']; hrot=helmet.rotation_euler.copy(); hloc=helmet.location.copy()
P0=Vector((0,-.42,1.13)); T0=Vector((0,.7,1.0))
def pose(i):
    t=i/(N-1); e=t+.10*math.sin(2*math.pi*t)*.8; x=(e-.5)*CFG['L']
    pos=P0+Vector((x,wz(t)+0,x*CFG['diag']+wy(t))); tgt=T0+Vector((x*(1-CFG['follow']),0,x*CFG['diag']*.5))
    look(cam,pos,tgt); cam.rotation_euler=(cam.rotation_euler.to_matrix()@Euler((math.radians(rx(t)),math.radians(ry(t)),math.radians(rz(t)))).to_matrix()).to_euler()
    if CFG['move']:
        helmet.rotation_euler=(hrot.x,hrot.y,hrot.z+math.radians(9*math.sin(1.7*t))); helmet.location=hloc+Vector((.012*math.sin(2.2*t),0,.004*math.sin(5*t)))
    bpy.context.view_layer.update()
    return 1+eg(t),1+ew(t)
out=os.environ.get('SEQ','/tmp/huangpian/scene')+'/seq_%s/'%name; os.makedirs(out,exist_ok=True)
ref=N//2
if part==0:
    pose(ref); dg=bpy.context.evaluated_depsgraph_get(); pts=[]
    fr=[cam.matrix_world@v for v in cam.data.view_frame(scene=s)]; o=cam.matrix_world.translation
    # view_frame order: tr, br, bl, tl
    tr,br,bl,tl=fr; nx,ny=36,64
    for j in range(ny):
        for i in range(nx):
            u=(i+.5)/nx; v=(j+.5)/ny; q=(tl*(1-u)+tr*u)*(1-v)+(bl*(1-u)+br*u)*v
            hit,loc,nrm,idx,ob,mx=s.ray_cast(dg,o,(q-o).normalized())
            if hit:
                top=ob
                while top.parent: top=top.parent
                pts.append(dict(u=u*W,v=v*H,p=list(loc),ob=top.name))
    frames=[]
    for i in range(N):
        g,w=pose(i); dg=bpy.context.evaluated_depsgraph_get(); o=cam.matrix_world.translation.copy(); uv=[]
        for p in pts:
            L=Vector(p['p'])
            if CFG['move'] and p['ob']=='helmet': uv.append(None); continue
            c=world_to_camera_view(s,cam,L); x,y=c.x*W,(1-c.y)*H; d=L-o; hit,loc,_,_,_,_=s.ray_cast(dg,o,d.normalized(),distance=d.length-.004)
            uv.append([round(x,3),round(y,3),0 if hit else 1])
        frames.append(dict(cam=[list(r) for r in cam.matrix_world],gain=g,wb=w,uv=uv))
    json.dump(dict(W=W,H=H,N=N,ref=ref,pts=pts,frames=frames,f=cam.data.lens/36*max(W,H)),open(out+'gt.json','w'))
for i in range(N):
    if i%parts!=part: continue
    f=out+'%03d.png'%i
    if os.path.exists(f): continue
    pose(i); s.cycles.seed=i; s.render.filepath=f; bpy.ops.render.render(write_still=True)
print('DONE',name,part)
