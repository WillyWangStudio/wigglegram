# The example picture of the site: eight lenses side by side, 7.5 cm from the first to the last. Models: glTF sample assets, all CC0.
# python sample.py <width> <height> <samples> <lenses> <which of them: 0,1,2 …>     then node research/make-sample.mjs <the folder>
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from party import build; from scene import *
W,H,spp,N,ks=int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),[int(k) for k in sys.argv[5].split(',')]
s,cam=build('day')
for n in ('antique',):
    r=bpy.data.objects.get(n)
    if r:
        for o in list(r.children_recursive)+[r]: bpy.data.objects.remove(o,do_unlink=True)
imp('GlassVaseFlowers.glb',(-1.0,1.7,.0),rot=1.4,height=.9,name='vase2')
s.render.resolution_x=W; s.render.resolution_y=H; s.cycles.samples=spp; s.render.use_persistent_data=True; s.render.threads_mode='FIXED'; s.render.threads=3
s.cycles.max_bounces=7; s.cycles.diffuse_bounces=1; s.cycles.glossy_bounces=2; s.cycles.transmission_bounces=7; s.cycles.transparent_max_bounces=12; s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=.05; s.cycles.adaptive_min_samples=10; s.cycles.denoising_prefilter='ACCURATE'; s.cycles.denoising_quality='HIGH'
for im in bpy.data.images:
    if im.size[0]>1024 and '.hdr' not in im.name.lower(): im.scale(1024,1024); im.pack()
s.render.image_settings.file_format='PNG'; out=os.environ.get('SEQ','/tmp/huangpian/scene')+'/sample/'; os.makedirs(out,exist_ok=True)
cam.data.lens=float(os.environ.get('LENS','35'))
vase=bpy.data.objects['vase']; vase.location=(-.30,.30,.75); car=bpy.data.objects['car']; car.location=(.20,.19,.75); cup=bpy.data.objects['cup']; cup.location=(-.10,.13,.75)
for k in ks:
    x=(k/(N-1)-.5)*.075 if N>1 else 0
    look(cam,(x,-.42,1.10),(x*.35,.7,.965)); s.render.filepath=out+'%02d.png'%k; bpy.ops.render.render(write_still=True); print('FRAME',k,flush=True)
print('DONE')
