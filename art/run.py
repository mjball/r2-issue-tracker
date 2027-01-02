import sys,json,bpy,time,scene,os
from plates3d import *
def make(n):
    s=reset();M=materials();extra(M);calls=SC[n](M);bpy.context.view_layer.update();W,H=s.render.resolution_x,s.render.resolution_y
    if calls is not None:
        o=[]
        for p,side_,t in calls:
            v=world_to_camera_view(s,s.camera,mathutils.Vector(P3(p[0],p[1],p[2]) if n not in STUDIO else [a*U for a in p]));o.append([round(v.x*100,1),round(100-v.y*100,1),side_,t])
        json.dump(o,open(f'{scene.HERE}/calls_{n}.json','w'),ensure_ascii=False)
    return s
for n in sys.argv[2:]:
    t=time.time()
    try:
        if sys.argv[1]=='test':
            s=make(n);s.render.resolution_percentage=34;s.cycles.samples=14;render(f'/tmp/s_{n}.png')
        else:
            scene.shot=lambda k:make(k);scene.passes(n,26)
        print('OK',n,round(time.time()-t),flush=True)
    except Exception as e:
        import traceback;traceback.print_exc();print('BAD',n,flush=True)
