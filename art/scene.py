import bpy,math,numpy as np,sys,os
from model import *
HERE=os.path.dirname(os.path.abspath(__file__))
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=48;s.cycles.use_denoising=True;s.view_settings.view_transform='Standard';s.render.film_transparent=True
    w=bpy.data.worlds.new('w');s.world=w;return s
def img(n,cs):
    i=bpy.data.images.load(f'{HERE}/{n}');i.colorspace_settings.name=cs;return i
def principled(name,col,rough=.5,metal=0,coat=0,tr=0,alpha=1):
    m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*col,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal;b.inputs['Coat Weight'].default_value=coat;b.inputs['Alpha'].default_value=alpha;return m
def materials(paint=(.045,.085,.03)):
    M={k:principled(k,*v) for k,v in dict(rubber=((.012,.012,.012),.6),glass=((.02,.025,.028),.05,0,1,0,.55),tyre=((.018,.018,.018),.75),rim=((.03,.03,.032),.35,.6),spoke=((.16,.16,.165),.32,.7),dark=((.012,.012,.013),.7),steel=((.45,.45,.45),.35,1),caliper=((.75,.22,.02),.4),seat=((.16,.15,.14),.7),mirror=(paint,.3,0,.8),mirrorglass=((.5,.55,.6),.05,1),lamp=((.95,.95,.92),.2,0,1),lamp2=((.6,.62,.62),.12,.3,1),skid=((.17,.17,.17),.5,.3),amber=((.85,.3,.02),.3),tailred=((.55,.012,.012),.25,0,1),rearglass=((.02,.026,.03),.05,0,1),glassedge=((.35,.5,.45),.15)).items()}
    for k,v in dict(pad=((.03,.031,.032),.62),wood=((.42,.25,.12),.45),metal=((.42,.42,.41),.3,.9),knit=((.36,.35,.32),.85),flock=((.03,.03,.033),.95),paper=((.75,.72,.64),.8),green=((.06,.13,.05),.5),orange=((.75,.24,.03),.6),black=((.01,.01,.01),.15),screen=((.03,.045,.06),.12,0,1),motor=((.2,.2,.2),.5,.3),motorl=((.5,.5,.5),.6),battery=((.33,.33,.33),.5),steelx=((.6,.6,.6),.4,.2),coil=((.8,.2,.03),.5)).items(): M[k]=principled(k,*v)
    vm=principled('vcol',(1,1,1),.42,0,.25);at=vm.node_tree.nodes.new('ShaderNodeVertexColor');at.layer_name='c';vm.node_tree.links.new(at.outputs[0],vm.node_tree.nodes['Principled BSDF'].inputs['Base Color']);M['vcol']=vm
    gt=M['wood'].node_tree;wv=gt.nodes.new('ShaderNodeTexNoise');mp=gt.nodes.new('ShaderNodeMapping');tc=gt.nodes.new('ShaderNodeTexCoord');gt.links.new(tc.outputs['Object'],mp.inputs[0]);mp.inputs['Scale'].default_value=(40,1.3,60);gt.links.new(mp.outputs[0],wv.inputs['Vector']);wv.inputs['Scale'].default_value=1.4;wv.inputs['Detail'].default_value=6;cr=gt.nodes.new('ShaderNodeValToRGB');gt.links.new(wv.outputs[0],cr.inputs[0]);cr.color_ramp.elements[0].position=.35;cr.color_ramp.elements[0].color=(.22,.115,.05,1);cr.color_ramp.elements[1].position=.68;cr.color_ramp.elements[1].color=(.55,.34,.17,1);gt.links.new(cr.outputs[0],gt.nodes['Principled BSDF'].inputs['Base Color'])
    m=principled('body',paint,.32,0,.9);t=m.node_tree;n=t.nodes;b=n['Principled BSDF']
    ti=n.new('ShaderNodeTexImage');ti.image=img('ids.png','Non-Color');ti.interpolation='Linear'
    sp=n.new('ShaderNodeSeparateColor');t.links.new(ti.outputs[0],sp.inputs[0])
    def mix(fac,a,bcol):
        x=n.new('ShaderNodeMix');x.data_type='RGBA';t.links.new(fac,x.inputs[0]);
        if isinstance(a,tuple):x.inputs[6].default_value=(*a,1)
        else:t.links.new(a,x.inputs[6])
        x.inputs[7].default_value=(*bcol,1);return x.outputs[2]
    def math_(op,a,bb):
        x=n.new('ShaderNodeMath');x.operation=op
        for i,v in enumerate((a,bb)):
            if isinstance(v,(int,float)):x.inputs[i].default_value=v
            else:t.links.new(v,x.inputs[i])
        return x.outputs[0]
    R,G,Bl=sp.outputs
    notblue=math_('SUBTRACT',1,Bl);col=mix(notblue,paint,(.013,.013,.014)) # trim and roof
    isglass=math_('MULTIPLY',R,math_('MULTIPLY',math_('SUBTRACT',1,G),math_('SUBTRACT',1,Bl)));col=mix(isglass,col,(.02,.026,.03))
    tail=math_('MULTIPLY',math_('MULTIPLY',R,Bl),math_('SUBTRACT',1,G));col=mix(tail,col,(.55,.012,.012))
    lamp=math_('MULTIPLY',math_('MULTIPLY',R,Bl),G);col=mix(lamp,col,(.9,.9,.88))
    amb=math_('MULTIPLY',math_('MULTIPLY',R,math_('GREATER_THAN',G,.3)),math_('SUBTRACT',1,Bl));col=mix(amb,col,(.85,.3,.02))
    li=n.new('ShaderNodeTexImage');li.image=img('line.png','Non-Color');col=mix(math_('MULTIPLY',li.outputs[0],.85),col,(.004,.004,.004))
    t.links.new(col,b.inputs['Base Color'])
    clad=math_('MULTIPLY',notblue,math_('SUBTRACT',1,math_('GREATER_THAN',G,.8)));ro=math_('ADD',.28,math_('MULTIPLY',math_('MULTIPLY',clad,math_('SUBTRACT',1,R)),.42));t.links.new(ro,b.inputs['Roughness'])
    t.links.new(math_('SUBTRACT',.9,math_('MULTIPLY',math_('MULTIPLY',clad,math_('SUBTRACT',1,R)),.9)),b.inputs['Coat Weight'])
    hi=n.new('ShaderNodeTexImage');hi.image=img('height.png','Non-Color');hi.interpolation='Cubic';bu=n.new('ShaderNodeBump');bu.inputs['Distance'].default_value=.045;bu.inputs['Strength'].default_value=1;t.links.new(hi.outputs[0],bu.inputs['Height']);t.links.new(bu.outputs[0],b.inputs['Normal'])
    M['body']=m;return M
def cam(at,az,el,dist,lens,sx=1600,sy=900):
    """az 0 looks straight at the driver's side; positive swings toward the nose."""
    s=bpy.context.scene;a,e=math.radians(az),math.radians(el);t=np.array(P3(*at));d=np.array([-math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)])*dist
    c=bpy.data.cameras.new('c');c.lens=lens;o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.location=t+d
    import mathutils
    o.rotation_euler=mathutils.Vector(tuple(-d)).to_track_quat('-Z','Y').to_euler();s.camera=o;s.render.resolution_x=sx;s.render.resolution_y=sy;c.clip_end=500;return o
def light(az,el,energy,size,at=(320,160,0),col=(1,1,1)):
    l=bpy.data.lights.new('l','AREA');l.energy=energy;l.size=size;l.color=col;o=bpy.data.objects.new('l',l);bpy.context.collection.objects.link(o);import mathutils
    a,e=math.radians(az),math.radians(el);d=mathutils.Vector((-math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))*12;o.location=mathutils.Vector(P3(*at))+d;o.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler();return o
def sun(az,el,e=3,ang=1):
    l=bpy.data.lights.new('s','SUN');l.energy=e;l.angle=math.radians(ang);o=bpy.data.objects.new('s',l);bpy.context.collection.objects.link(o);import mathutils
    a,el=math.radians(az),math.radians(el);d=mathutils.Vector((-math.sin(a)*math.cos(el),-math.cos(a)*math.cos(el),math.sin(el)));o.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler();return o
def world(sky=(.42,.55,.72),hor=(.95,.96,1),gnd=(.16,.15,.13),e=.8):
    """A plain sky: pale at the horizon and deeper overhead, so the paint has something to reflect."""
    w=bpy.context.scene.world;w.use_nodes=True;t=w.node_tree;n=t.nodes;bg=n.get('Background') or n.new('ShaderNodeBackground');out=n.get('World Output') or n.new('ShaderNodeOutputWorld');t.links.new(bg.outputs[0],out.inputs[0])
    co=n.new('ShaderNodeTexCoord');se=n.new('ShaderNodeSeparateXYZ');t.links.new(co.outputs['Generated'],se.inputs[0]);mr=n.new('ShaderNodeMapRange');mr.inputs['From Min'].default_value=-1;t.links.new(se.outputs[2],mr.inputs[0])
    r=n.new('ShaderNodeValToRGB');t.links.new(mr.outputs[0],r.inputs[0]);el=r.color_ramp.elements;el[0].position=.47;el[0].color=(*gnd,1);el[1].position=.505;el[1].color=(*hor,1);x=el.new(.62);x.color=(*[(a+b)/2 for a,b in zip(sky,hor)],1);x=el.new(.85);x.color=(*sky,1);t.links.new(r.outputs[0],bg.inputs[0]);bg.inputs[1].default_value=e
def ground():
    bpy.ops.mesh.primitive_plane_add(size=60);o=bpy.context.object;o.name='ground';o.data.materials.append(principled('ground',(.5,.5,.48),.9));return o
def render(path):
    s=bpy.context.scene;s.render.filepath=path;s.render.image_settings.file_format='PNG';bpy.ops.render.render(write_still=True)

def shot(name):
    s=reset();M=materials()
    if name=='glove':
        glovebox(M);world(e=.55);sun(0,0,0);
        l=light(0,0,0,1);l.data.energy=130;l.data.size=1.6;import mathutils
        l.location=(.6,2.6,2.6);l.rotation_euler=(mathutils.Vector((0,.3,.1))-l.location).to_track_quat('-Z','Y').to_euler()
        l=light(0,0,0,1);l.data.energy=75;l.data.size=2.5;l.location=(2.9,-1.2,.9);l.rotation_euler=(mathutils.Vector((0,.3,.1))-l.location).to_track_quat('-Z','Y').to_euler()
        c=bpy.data.cameras.new('c');c.lens=40;o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.location=(1.92,-.10,1.0);o.rotation_euler=(mathutils.Vector((.12,.24,.27))-o.location).to_track_quat('-Z','Y').to_euler();s.camera=o;s.render.resolution_x,s.render.resolution_y=1600,1200
        return s
    X=name.endswith('x');name=name.rstrip('x');build(M,drop=name=='win',skin=not X)
    if X:inside(M,name=='win')
    g=ground();world()
    if name=='car': sun(24,44,3.1,1.2);cam((322,186,0),38,7,26,98,2400,1150)
    if name=='low': sun(62,20,3.6,.8);cam((322,172,0),38,1.6,17,52,2600,1500)
    if name=='win': sun(-30,44,3.2,1);cam((272,122,-120),14,8,7.2,104,1600,1200)
    if name=='paint': burn(M);sun(-62,40,3.3,.8);cam((562,163,-132),-16,7,6.4,100,1600,1200)
    return s
def passes(name,samples=96,scale=100):
    s=shot(name);s.cycles.samples=samples;s.render.resolution_percentage=scale;v=s.view_layers[0];s.cycles.use_denoising=False
    for p in('use_pass_z','use_pass_normal','use_pass_position','use_pass_object_index','use_pass_material_index','use_pass_diffuse_direct','use_pass_diffuse_indirect','use_pass_diffuse_color','use_pass_glossy_direct','use_pass_glossy_indirect','use_pass_ambient_occlusion'):
        setattr(v,p,True)
    for i,o in enumerate([o for o in bpy.data.objects if o.type=='MESH']):o.pass_index=i+1
    for i,m in enumerate(bpy.data.materials):m.pass_index=i+1
    import json;json.dump(dict(obj={o.pass_index:o.name for o in bpy.data.objects if o.type=='MESH'},mat={m.pass_index:m.name for m in bpy.data.materials}),open(f'{HERE}/{name}.json','w'))
    i=s.render.image_settings
    try:i.media_type='MULTI_LAYER_IMAGE'
    except Exception:pass
    s.cycles.max_bounces=3;s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.06;i.file_format='OPEN_EXR_MULTILAYER';i.color_depth='16';s.render.filepath=f'{HERE}/{name}.exr';bpy.ops.render.render(write_still=True)
if __name__=='__main__':
    for n in sys.argv[2:]:
        if sys.argv[1]=='test':
            s=shot(n);s.render.resolution_percentage=50;s.cycles.samples=32;render(f'/tmp/s_{n}.png')
        else: passes(n,32 if n.endswith('x') else 96)
