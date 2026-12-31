# Building blocks for the made-up scene of the tests and of the example, for Blender's Python (pip install bpy). See README.md.
import bpy, math, sys, json, os, random
from mathutils import Vector, Matrix, Euler
GL=os.environ.get('MODELS','/tmp/huangpian/models')+'/'
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try: bpy.ops.preferences.addon_enable(module='io_scene_gltf2')
    except Exception as e: print('addon', e)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'
    s.cycles.use_denoising=True; s.cycles.denoiser='OPENIMAGEDENOISE'
    s.view_settings.view_transform='AgX'; s.view_settings.look='None'
    s.cycles.max_bounces=5; s.cycles.transparent_max_bounces=12; s.cycles.caustics_reflective=False; s.cycles.caustics_refractive=False
    return s
def imp(path, loc=(0,0,0), rot=0, height=None, name=None, tilt=0):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=GL+path)
    new=[o for o in bpy.data.objects if o not in before]
    for o in new:
        if o.type in('CAMERA','LIGHT'): bpy.data.objects.remove(o, do_unlink=True)
    new=[o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    pts=[o.matrix_world@Vector(c) for o in new if o.type=='MESH' for c in o.bound_box]
    lo=Vector([min(p[i] for p in pts) for i in range(3)]); hi=Vector([max(p[i] for p in pts) for i in range(3)])
    k=(height/(hi.z-lo.z)) if height else 1
    root=bpy.data.objects.new(name or path,None); bpy.context.scene.collection.objects.link(root)
    c=(lo+hi)/2; base=Matrix.Translation(Vector((-c.x,-c.y,-lo.z)))
    for o in new:
        if o.parent is None:
            o.parent=root; o.matrix_parent_inverse=Matrix.Identity(4); o.matrix_basis=base@o.matrix_basis
    root.scale=(k,k,k); root.location=loc; root.rotation_euler=(tilt,0,rot)
    return root
def mat(name,color,rough=.6,metal=0,emit=None,strength=0,noise=None,scale=8,wood=False):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=n.get('Principled BSDF')
    b.inputs['Base Color'].default_value=(*color,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(*emit,1); b.inputs['Emission Strength'].default_value=strength
    if noise:
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale; t.inputs['Detail'].default_value=8; t.inputs['Roughness'].default_value=.65
        co=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); l.new(co.outputs['Object'],mp.inputs['Vector']); l.new(mp.outputs['Vector'],t.inputs['Vector'])
        if wood: mp.inputs['Scale'].default_value=(.6,9,1)
        r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=(*color,1); r.color_ramp.elements[1].color=(*noise,1); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[1].position=.68
        l.new(t.outputs['Fac'],r.inputs['Fac']); l.new(r.outputs['Color'],b.inputs['Base Color'])
    return m
def cube(name,size,loc,m,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object; o.name=name; o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel: b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=3
    o.data.materials.append(m); return o
def sphere(loc,r,m):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r,location=loc,segments=16,ring_count=8); o=bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(m); return o
def brick_wall(y,w,h,c1,c2,cm):
    m=bpy.data.materials.new('brick'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; b=n.get('Principled BSDF'); b.inputs['Roughness'].default_value=.85
    t=n.new('ShaderNodeTexBrick'); t.inputs['Color1'].default_value=(*c1,1); t.inputs['Color2'].default_value=(*c2,1); t.inputs['Mortar'].default_value=(*cm,1); t.inputs['Scale'].default_value=1; t.inputs['Brick Width'].default_value=.24; t.inputs['Row Height'].default_value=.075; t.inputs['Mortar Size'].default_value=.007
    co=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(math.pi/2,0,0); l.new(co.outputs['Object'],mp.inputs['Vector']); l.new(mp.outputs['Vector'],t.inputs['Vector'])
    nz=n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=6; nz.inputs['Detail'].default_value=8; mx=n.new('ShaderNodeMixRGB'); mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.6
    l.new(co.outputs['Object'],nz.inputs['Vector']); l.new(t.outputs['Color'],mx.inputs[1]); l.new(nz.outputs['Color'],mx.inputs[2]); l.new(mx.outputs['Color'],b.inputs['Base Color'])
    bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.5; bp.inputs['Distance'].default_value=.01; l.new(t.outputs['Fac'],bp.inputs['Height']); bp.invert=True; l.new(bp.outputs['Normal'],b.inputs['Normal'])
    o=cube('wall',(w,.1,h),(0,y,h/2),m); return o
def hdr(file,strength,rot=0):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; n=w.node_tree.nodes; l=w.node_tree.links; bg=n.get('Background')
    e=n.new('ShaderNodeTexEnvironment'); e.image=bpy.data.images.load(GL+file); co=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,rot)
    l.new(co.outputs['Generated'],mp.inputs['Vector']); l.new(mp.outputs['Vector'],e.inputs['Vector']); l.new(e.outputs['Color'],bg.inputs['Color']); bg.inputs['Strength'].default_value=strength
def light(kind,loc,energy,color=(1,1,1),size=.2,target=None):
    d=bpy.data.lights.new('l',kind); d.energy=energy; d.color=color
    if kind=='AREA': d.size=size
    if kind in('POINT','SPOT'): d.shadow_soft_size=size
    o=bpy.data.objects.new('l',d); bpy.context.scene.collection.objects.link(o); o.location=loc
    if target: o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    return o
def camera(lens_eq=27,portrait=True):
    d=bpy.data.cameras.new('cam'); d.sensor_fit='AUTO'; d.sensor_width=36; d.lens=lens_eq; o=bpy.data.objects.new('cam',d); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera=o; return o
def look(cam,pos,target,roll=0):
    cam.location=pos; q=(Vector(target)-Vector(pos)).to_track_quat('-Z','Y'); cam.rotation_euler=(q.to_matrix()@Matrix.Rotation(roll,3,'Z')).to_euler()
