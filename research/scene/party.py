# A table at a party, by day or by night: python party.py day|night out.png 360 640 6
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from scene import *
def build(mode='night'):
    s=reset(); random.seed(4)
    # +Y goes away from the camera. table top at z=0.75
    wood=mat('wood',(.16,.07,.03),.42,noise=(.36,.18,.08),scale=5,wood=True)
    cube('table',(1.9,.95,.05),(0,.55,.725),wood,.008)
    floor=mat('floor',(.10,.09,.085),.5,noise=(.2,.17,.15),scale=3); cube('floor',(12,12,.02),(0,3,-.01),floor)
    brick_wall(3.3,9,3.2,(.42,.13,.08),(.30,.09,.06),(.5,.46,.42))
    imp('FlightHelmet/FlightHelmet.gltf',(0.02,.62,.75),rot=math.radians(16),height=.50,name='helmet')
    imp('GlassVaseFlowers.glb',(-.33,.30,.75),rot=.4,height=.40,name='vase')
    imp('ToyCar.glb',(.27,.24,.75),rot=math.radians(205),height=.075,name='car')
    imp('DiffuseTransmissionTeacup.glb',(-.13,.17,.75),rot=1.1,height=.10,name='cup')
    imp('BoomBox.glb',(.52,1.0,.75),rot=math.radians(-28),height=.26,name='boom')
    imp('AntiqueCamera.glb',(-1.0,1.75,0),rot=math.radians(35),height=1.55,name='antique')
    imp('SheenChair.glb',(1.0,2.35,0),rot=math.radians(-150),height=.95,name='chair')
    imp('Lantern.glb',(-.55,2.6,0),rot=math.radians(90),height=2.1,name='lantern')
    # posters
    for i,(x,z,w,h,c) in enumerate([(-1.7,1.55,.55,.8,(.9,.25,.12)),(.25,1.75,.6,.85,(.05,.32,.42)),(1.55,1.6,.5,.72,(.92,.68,.15))]):
        cube('p%d'%i,(w,.012,h),(x,3.24,z),mat('p%d'%i,c,.7,noise=tuple(min(1,v*1.6+.08) for v in c),scale=3+i))
        cube('q%d'%i,(w*.62,.014,h*.3),(x,3.235,z+.1),mat('q%d'%i,(.93,.9,.82),.7,noise=(.1,.1,.12),scale=11))
    # string lights in two depths
    cols=[(1,.62,.25),(1,.35,.18),(1,.78,.45),(.35,.75,1),(1,.5,.6)]
    for row,(y,z0,sag,n,r) in enumerate([(2.2,2.02,.24,17,.028),(3.0,2.32,.2,21,.032),(1.35,1.9,.16,11,.022)]):
        for i in range(n):
            t=i/(n-1); x=(t-.5)*(3.6+row*.5); z=z0-sag*math.sin(math.pi*((t*3)%1))+random.uniform(-.015,.015)
            c=cols[(i*2+row)%5]; sphere((x,y+random.uniform(-.05,.05),z),r,mat('b%d_%d'%(row,i),c,.3,emit=c,strength=26 if mode=='night' else 7))
    if mode=='night':
        hdr('moonless_golf_1k.hdr',.35,1.0)
        light('AREA',(.12,-.62,1.32),34,(1,.965,.92),.10,(0,.7,1.0))       # on-camera flash
        light('POINT',(-.55,2.45,1.75),42,(1,.58,.25),.08)
        light('AREA',(2.2,2.2,2.6),55,(.35,.5,1),.8,(0,1.6,.8))
        light('AREA',(-2.4,1.6,2.4),34,(1,.35,.3),.8,(0,1.6,.9))
    else:
        hdr('venice_sunset_1k.hdr',1.1,2.2)
        light('AREA',(-2.0,-.6,2.6),110,(1,.93,.84),1.2,(0,.7,.9))
    cam=camera(27); s.view_settings.exposure=.15
    return s,cam
if __name__=='__main__':
    mode=sys.argv[1]; out=sys.argv[2]; w=int(sys.argv[3]); h=int(sys.argv[4]); spp=int(sys.argv[5])
    s,cam=build(mode); s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100; s.cycles.samples=spp
    look(cam,(0.0,-.42,1.13),(0,.7,1.0)); s.render.filepath=out; s.render.image_settings.file_format='PNG'
    bpy.ops.render.render(write_still=True)
