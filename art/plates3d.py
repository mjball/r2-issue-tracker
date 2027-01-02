# One small scene for each entry in the field guide. Car scenes add a problem to the whole car; the others are small cabin or chassis sets.
import bpy,math,numpy as np,mathutils
import model
from model import *
from scene import reset,materials,principled,cam,sun,light,world,ground,render,passes as _p
from bpy_extras.object_utils import world_to_camera_view
RS=np.random.RandomState
def extra(M):
    for k,v in dict(primer=((.74,.74,.70),.6),mark=((.88,.87,.82),.9),mud=((.20,.125,.06),.95),water=((.55,.68,.72),.06),brass=((.62,.43,.13),.3,.4),red=((.6,.05,.03),.5),leather=((.43,.40,.35),.6),carpet=((.17,.165,.16),.95),mat=((.035,.035,.037),.8),glow=((.85,.45,.06),.5),seam=((.05,.045,.04),.9),plastic=((.12,.12,.125),.55)).items():M[k]=principled(k,*v)
def res(p,step=1.2):
    p=np.array(p,float);d=np.r_[0,np.cumsum(np.hypot(*np.diff(p[:,:2],axis=0).T))];t=np.linspace(0,d[-1],max(3,int(d[-1]/step)));return np.c_[[np.interp(t,d,p[:,i]) for i in range(p.shape[1])]].T
def bez(a,b,c,n=40): t=np.linspace(0,1,n)[:,None];a,b,c=map(np.array,(a,b,c));return (1-t)**2*a+2*t*(1-t)*b+t*t*c
def line(name,p,r,M_,off=.2,s=-1,step=1.2):
    """A cord lying on the side of the car, along side-view points."""
    p=res(p,step);w=width(p[:,0],p[:,1])+off;return tube(name,[(x,s*a,y) for (x,y),a in zip(p[:,:2],w)],r,M_)
def drape(name,poly,M_,off=.3,s=-1,step=2.,bulge=0,uv=False):
    V,F,_=tri(poly,step,(.5,1.2) if bulge else ());o=off(V[:,0],V[:,1]) if callable(off) else off
    if bulge:
        import shapely;dd=shapely.distance(shapely.points(V),poly.exterior);o=o+bulge*np.sqrt(np.clip(1-(1-np.clip(dd/2.5,0,1))**2,0,1))
    w=width(V[:,0],V[:,1])+o;return mesh(name,[P3(x,y,s*a) for (x,y),a in zip(V,w)],F,M_,uvs(V[:,0],V[:,1]))
def drops(name,pts,M_,off,s=-1,flat=.55):
    """Beads on a surface. pts: x, y, radius."""
    n,m=12,6;vs=[];fs=[]
    for x,y,r in pts:
        b=len(vs);w=float(width(np.array([x]),np.array([y]))[0])+off
        for j in range(m+1):
            f=j/m*math.pi/2
            for i in range(n):
                a=2*math.pi*i/n;sag=1+.35*max(0,math.sin(a))*(r>.8);vs.append(P3(x+r*math.cos(a)*math.cos(f),y+r*sag*math.sin(a)*math.cos(f),s*(w+r*flat*math.sin(f))))
        fs+=[(b+j*n+i,b+j*n+(i+1)%n,b+(j+1)*n+(i+1)%n,b+(j+1)*n+i) for j in range(m) for i in range(n)]
    return mesh(name,vs,fs,M_)
def field(name,x0,x1,y0,y1,f,h,M_,step=.6,s=-1):
    """A crust on the side of the car wherever f is above zero."""
    g=np.meshgrid(np.arange(x0,x1,step),np.arange(y0,y1,step));X,Y=[a.ravel() for a in g];nx=g[0].shape[1];v=f(X,Y);w=width(X,Y)-.15+h*np.sqrt(np.clip(v*3,0,1))+.15*noise(X*.9,Y*.9,5,2)*(v>.1)
    i=np.arange(len(X)).reshape(g[0].shape);q=np.c_[i[:-1,:-1].ravel(),i[:-1,1:].ravel(),i[1:,1:].ravel(),i[1:,:-1].ravel()];q=q[(v[q]>0).all(1)];return mesh(name,[P3(x,y,s*a) for x,y,a in zip(X,Y,w)],q,M_)
def band(name,path,half,M_,up=(0,0,1)):
    """A flat strap along 3D points, in scene units."""
    p=np.array(path,float);t=np.gradient(p,axis=0);b=np.cross(t,np.array(up));b/=np.linalg.norm(b,axis=1)[:,None]+1e-9;n=len(p);o=mesh(name,[*( (p-b*half)*U),*((p+b*half)*U)],[(i,i+1,i+1+n,i+n) for i in range(n-1)],M_);m=o.modifiers.new('s','SOLIDIFY');m.thickness=.5*U;return o
def studio(loc,at,lens=50,key=(-120,-160,220),e=90,fill=40):
    world(e=.5)
    for l,en,sz in((key,e,1.3),((-key[0]*1.3,key[1],key[2]*.35),fill,2.4)):
        o=light(0,0,0,1);o.data.energy=en;o.data.size=sz;o.location=mathutils.Vector(l)*U;o.rotation_euler=(mathutils.Vector(at)*U-o.location).to_track_quat('-Z','Y').to_euler()
    s=bpy.context.scene;c=bpy.data.cameras.new('c');c.lens=lens;o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.location=mathutils.Vector(loc)*U;o.rotation_euler=(mathutils.Vector(at)*U-o.location).to_track_quat('-Z','Y').to_euler();s.camera=o;s.render.resolution_x,s.render.resolution_y=1600,1200
def near(at,az,el,wide,lens=110,sunat=(-40,44),e=3.2):
    """Frame about `wide` units of the car."""
    ground();world();sun(*sunat,e,1);cam(at,az,el,wide*U*lens/36,lens,1600,1200)
def text(s,c,size,M_,rot=(90,0,0)):
    k=bpy.data.curves.new('text','FONT');k.body=s;k.size=size*U;k.extrude=.15*U;k.align_x='CENTER';k.align_y='CENTER';o=bpy.data.objects.new('text',k);bpy.context.collection.objects.link(o);o.location=mathutils.Vector(c)*U;o.rotation_euler=[math.radians(a) for a in rot];bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.convert(target='MESH');o=bpy.context.object;o.name='text';o.data.materials.append(M_);o.select_set(False);return o
def pad(name,w,h,depth,fn,M_,loc,rot=(0,0,0),p=5,n=170):
    """An upholstered cushion: a soft-edged shape facing the viewer, with seams pressed in by fn(u,v) (0 to 1)."""
    u,v=np.meshgrid(np.linspace(-1,1,n),np.linspace(-1,1,n));e=(np.abs(u)**p+np.abs(v)**p);s=np.maximum(np.abs(u),np.abs(v));k=np.where(e>0,s/np.maximum(e**(1/p),1e-9),1);U_,V_=u*k,v*k # map the square onto a rounded square
    d=np.clip(1-s,0,1);prof=np.sqrt(np.clip(1-(1-np.clip(d/.22,0,1))**2,0,1));X,Z=U_*w/2,V_*h/2;Y=-(depth*prof+fn(X,Z)*prof);i=np.arange(n*n).reshape(n,n);q=np.c_[i[:-1,:-1].ravel(),i[:-1,1:].ravel(),i[1:,1:].ravel(),i[1:,:-1].ravel()]
    o=mesh(name,np.c_[X.ravel(),Y.ravel(),Z.ravel()]*U,q,M_);o.location=[a*U for a in loc];o.rotation_euler=[math.radians(a) for a in rot];return o
gro=lambda d,w=1.1:-1.6*np.exp(-(d/w)**2)
B=lambda M,n,c,s,m,r=2,rot=(0,0,0),seg=5:rbox(n,c,s,M[m],r,rot,seg)
def torus(name,c,R,r,M_,rot=(90,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R*U,minor_radius=r*U,major_segments=140,minor_segments=24,location=[a*U for a in c],rotation=[math.radians(a) for a in rot]);o=bpy.context.object;o.name=name;o.data.materials.append(M_)
    for p in o.data.polygons:p.use_smooth=True
    return o
def rod(name,a,b,r,M_):
    """Straight or curved rod through scene points (x, y, z)."""
    return tube(name,[(x,y,Z0-z) for x,y,z in (a if b is None else (a,b))],r,M_)
def disc(M,name,c,r,l,m,bev=1,tilt=0):
    o=cyl(name,(c[0],c[1],Z0-c[2]),r,l,'y',M[m],bev);return o
DOOR=np.vstack([bez((199,136),(191,148),(191,168)),bez((191,168),(191,205),(199,232))])
# ---------------- on the car
def gap(M):
    build(M);q=DOOR[:,1];wd=1.0+6.5*sm(150,215,q);L=np.c_[DOOR[:,0]-.6,q];R=np.c_[DOOR[:,0]+wd,q]
    drape('void',Polygon(np.vstack([L,R[::-1]])).buffer(0),M['dark'],.25,step=1.5)
    edge=lambda y:np.interp(y,R[:,1],R[:,0]);P=Polygon(np.vstack([R,[(252,232),(252,136)]])).buffer(0)
    drape('proud',P,M['body'],lambda x,y:.1+2.6*(1-sm(0,46,x-edge(y)))*sm(138,170,y),step=1.6)
    line('lip',np.c_[R[:,0]+.2,R[:,1]][18:],.75,M['mirror'],2.0)
    H=bez((60,155.5),(120,152),(193,150));t=1.1+2.6*sm(150,80,H[:,0]);drape('void',Polygon(np.vstack([H+[0,.5],np.c_[H[:,0],H[:,1]-t][::-1]])),M['dark'],.3,step=1.2);line('lip',np.c_[H[:,0],H[:,1]-t-.5],.6,M['mirror'],.5)
    near((196,178,-130),14,9,150,sunat=(40,40));return [((160,150.5,-138),'t','Uneven hood edge'),((200,205,-137),'b','Gap too wide')]
def paint(M):
    build(M);burn(M);ground();world();sun(-62,40,3.3,.8);cam((562,163,-132),-16,7,6.4,100,1600,1200);return [((548,148,-140),'t','Burned paint')]
def scuff(M):
    build(M);r=RS(4)
    for i in range(15):
        x=262+r.rand()*18+i*.8;y=172+i*2.5+r.randn()*1.2;l=34+r.rand()*34;a=-.30+r.randn()*.05;p=[(x+l*t,y+l*t*a+1.6*math.sin(t*3+i)) for t in np.linspace(0,1,20)];line('scratch',p,.14+.34*r.rand()**2,M['primer'],0)
    f=lambda x,y:.75-np.hypot((x-300)/30,(y-190+.3*(x-300))/11)+.55*noise(x*.35+y*.1,y*1.5,8,3);field('scrape',268,336,166,212,f,.25,M['primer'],.5)
    near((296,184,-136),10,7,118,sunat=(-50,42));return [((304,189,-137),'b','Scraped paint')]
def trim(M):
    build(M);t=np.linspace(0,1,120);k=np.clip((t-.42)/.58,0,1);x=208+150*t-10*k**2;y=133.2+30*k**2.0;off=1.2+30*k**1.6;w=width(x,np.full_like(x,133.2))
    for dy0,dy1,o,m in((-2.6,2.6,0,'rubber'),(-2.9,-1.9,.5,'steel')):
        n=len(t);vs=[P3(a,b+dy0,-(c+d+o)) for a,b,c,d in zip(x,y,w,off)]+[P3(a,b+dy1,-(c+d+o+.5)) for a,b,c,d in zip(x,y,w,off)];ob=mesh('strip',vs,[(i,i+1,i+1+n,i+n) for i in range(n-1)],M[m]);md=ob.modifiers.new('s','SOLIDIFY');md.thickness=1.3*U
    drape('bare',Polygon([(270,131.2),(356,130.4),(356,134.6),(270,135.4)]),M['primer'],.35,step=1.2)
    for a in(286,304,322,340):drape('clip',Polygon([(a-2,131.5),(a+2,131.5),(a+2,135),(a-2,135)]),M['black'],.6,step=1)
    near((304,138,-140),18,10,150,sunat=(-35,40));return [((345,158,-160),'b','Loose trim')]
def windowsep(M):
    build(M,drop=True);ground();world();sun(-30,44,3.2,1);cam((272,122,-120),14,8,7.2,104,1600,1200);return [((322,96,-112),'t','Gap above the glass'),((300,122,-122),'b','Glass has dropped')]
def glass(M):
    build(M);r=RS(2)
    for i in range(11):
        x=538+r.rand()*9+i*1.2;y=111-i*1.9+r.randn();l=12+18*r.rand();p=[(x+l*t,y-l*t*(.42+.05*r.rand())+1.3*t*t) for t in np.linspace(0,1,14)];line('glassmark',p,.10+.22*r.rand(),M['mark'],-2.6)
    near((558,101,-118),-12,5,92,sunat=(-50,40));return [((559,99,-117),'b','Scratched glass')]
def lock(M):
    build(M);w=138;B(M,'handle',(461,-w-6,Z0-153.2),(36,3.6,6.4),'mirror',1.7)
    for x in(447,475):B(M,'post',(x,-w-2,Z0-153.2),(5,9,5),'rubber',1)
    y0=-w-6;t=np.linspace(math.pi,0,40);sh=[(461+9*math.cos(math.pi),y0,180)]+[(461+9*math.cos(a),y0-0.,156-9*math.sin(a)*1.05) for a in t]+[(470,y0,180)];sh=[(x,y0-(2.5 if y<172 else 0)*1.,y) for x,y0,y in sh]
    # the shackle passes behind the grip, so lean it through the handle
    sh=[(x,y0+6*math.sin(np.clip((168-y)/24,0,1)*math.pi*.5)*(1 if x<461 else -1)*.0+ (3.2 if y<150 else -4.2),y) for x,_,y in sh];tube('shackle',sh,2.0,M['steel'])
    B(M,'padlock',(461,y0-3.5,Z0-190),(31,9.5,26),'brass',2.6);B(M,'padband',(461,y0-3.5,Z0-180.6),(31.6,10.1,3.2),'brass',.8);disc(M,'keyplate',(461,y0-8.6,Z0-191.5),5.2,1.2,'steel',.3);disc(M,'keyhole',(461,y0-9.4,Z0-190.3),1.7,.5,'black',.1);B(M,'keyslot',(461,y0-9.4,Z0-193.6),(1.7,.5,5.4),'black',.1)
    near((462,172,-140),16,6,104,sunat=(-38,42));return [((452,153,-146),'t','Won’t open')]
def hood(M):
    build(M);n=ring(body,1.2);R=np.array([q for q in n if 31<q[0]<181 and q[1]<152]);R=R[np.argsort(R[:,0])];w=width(R[:,0],R[:,1]);cr=np.interp(R[:,0],[0,15,60,185],[7,7,6,5]);N=30;t=np.sin(np.linspace(-1,1,N)*math.pi/2)
    def sheet(nm,m,f,lift,ang,uv=True):
        vs=[];uu=[]
        for (x,y),a,c in zip(R,w,cr):
            for q in t:vs.append([x,y-c*(1-abs(q)**2.4)-lift,q*a*f]);uu.append((x,y))
        vs=np.array(vs);a=math.radians(ang);c=np.array([181,135.]);d=vs[:,:2]-c;vs[:,:2]=np.c_[d[:,0]*math.cos(a)-d[:,1]*math.sin(a),d[:,0]*math.sin(a)+d[:,1]*math.cos(a)]+c;uu=np.array(uu);nR=len(R);return mesh(nm,[P3(x,y,Y) for x,y,Y in vs],[(i*N+k,i*N+k+1,(i+1)*N+k+1,(i+1)*N+k) for i in range(nR-1) for k in range(N-1)],m,uvs(uu[:,0]*0+90,uu[:,1]*0+190))
    sheet('bay',M['dark'],.90,.5,0);h=sheet('hoodpanel',M['mirror'],.955,1.0,8.5);md=h.modifiers.new('s','SOLIDIFY');md.thickness=2.4*U;md.offset=-1
    for Y in(-60,60):rod('strut',(60,Y,Z0-150),(92,Y,Z0-132),1.1,M['steel'])
    B(M,'latch',(22,0,Z0-146),(7,13,7),'steel',1);near((84,164,-34),50,13,270,sunat=(-10,46));return [((14,126,-25),'t','Won’t latch')]
def port(M):
    build(M);P=Polygon(polys(get('grip')[0])[0]).buffer(0);drape('recess',P,M['dark'],.3,step=1.2);line('reclip',list(P.exterior.coords),.35,M['rubber'],.5,step=.8);w=float(width(np.array([610.]),np.array([180.]))[0])
    disc(M,'port',(609.5,-w-.8,Z0-178.5),6,2.4,'plastic',.5);disc(M,'portin',(609.5,-w-2.1,Z0-178.5),4.6,.6,'black',.1)
    for a,b in((-2,1.3),(2,1.3),(0,-.4),(-1.9,-2.2),(1.9,-2.2)):disc(M,'pin',(609.5+a,-w-2.6,Z0-178.5+b),.75,1.2,'steel',.15)
    # the door, swung out on its left edge and sitting crooked
    V,F,_=tri(P.buffer(-.3),1.5,(.5,));w0=width(V[:,0],V[:,1])+.5;a=math.radians(118);d=V[:,0]-597;tl=math.radians(-9);X=597-.5+d*math.cos(a);Y=w0+d*math.sin(a);y=V[:,1]+d*math.sin(tl)*-1
    o=mesh('flap',[P3(p,q,-r) for p,q,r in zip(X,y,Y)],F,M['mirror']);md=o.modifiers.new('s','SOLIDIFY');md.thickness=1.5*U
    for q in(174,187):tube('hinge',[(598,-w-.3,q),(595,-w-5,q)],.9,M['steel'])
    near((606,180,-138),-22,7,92,sunat=(-60,40));return [((592,178,-152),'t','Sits crooked')]
def leak(M):
    build(M);r=RS(9);p=panes[drop_pane()].buffer(-1.5);pts=[]
    while len(pts)<230:
        x,y=210+r.rand()*150,74+r.rand()*58
        if p.contains(Point(x,y)):pts.append((x,y,.35+1.5*r.rand()**3))
    drops('bead',pts,M['water'],-2.9)
    for i in range(13):
        x=238+r.rand()*108;y=88+r.rand()*22;l=10+r.rand()*26;q=[(x+.9*math.sin(t*9+i)-t*2,y+l*t) for t in np.linspace(0,1,24)];q=[a for a in q if p.contains(Point(a))]
        if len(q)>4:line('run',q,.5,M['water'],-2.9,step=.8);drops('bead',[(q[-1][0],q[-1][1],1.5)],M['water'],-2.9)
    # water finding its way past the seal and down the door
    for x,l in((262,44),(271,70),(282,30),(305,58),(318,24)):
        q=[(x+1.3*math.sin(t*11+x)-2*t,134+l*t) for t in np.linspace(0,1,40)];line('run',q,.75,M['water'],.1,step=.8);drops('bead',[(q[-1][0],q[-1][1],2.1)],M['water'],0)
    drops('bead',[(215+r.rand()*140,140+r.rand()**2*75,.35+1.1*r.rand()**3) for i in range(130)],M['water'],0);near((288,126,-132),12,7,150,sunat=(-40,44));return [((270,133,-134),'b','Leaks at the seal')]
def rattle(M):
    build(M);c=(493,140)
    for s_ in(0,math.pi):
        for R,a in((13,.75),(22,.72),(31,.68)):line('wave',[(c[0]+R*math.cos(s_+t),c[1]+R*math.sin(s_+t)) for t in np.linspace(-a,a,30)],1.15,M['mark'],1.3)
    near((496,138,-130),-10,6,150,sunat=(-45,42));return [((493,140,-133),'b','Rattle')]
def rim(M):
    build(M);c=WH[0];r=RS(6);Y=133.5;n=200;a=np.linspace(math.radians(-82),math.radians(-12),n);jag=np.cumsum(r.randn(n))*.12;jag-=np.linspace(jag[0],jag[-1],n);rr=[45.2,44.6,43.6,42.4,41.4];env=np.sin(np.linspace(0,math.pi,n))**.5;vs=[]
    for i,t in enumerate(a):
        for k,R in enumerate(rr):
            q=R+(k==4)*(-2.0*env[i]+.28*r.randn()+1.6*jag[i]);vs.append((c[0]*U+q*U*math.cos(t),-(Y+.75+.35*r.rand()*env[i]-(k in(0,))*.5)*U,(Z0-c[1])*U+q*U*math.sin(t)))
    mesh('rash',vs,[(i*5+k,i*5+k+1,i*5+k+6,i*5+k+5) for i in range(n-1) for k in range(4)],M['primer'],smooth=False)
    for i in range(14):
        t0=math.radians(-74+r.rand()*46);R=39.5+r.rand()*4;tube('gouge',[(c[0]+(R-1*q)*math.cos(t0+q*.2),-(Y+.9-(43-R)*.2),c[1]-(R-1*q)*math.sin(t0+q*.2)) for q in np.linspace(0,1,10)],.22+.3*r.rand(),M['primer'])
    near((108,256,-134),14,5,118,sunat=(-35,40));return [((128,279,-134),'t','Scraped rim')]
def brake(M):
    c=WH[1];build(M)
    for o in list(bpy.data.objects):
        if o.name.split('.')[0] in('tyre','tyrering','rim','barrel','disc','caliper','spokes','hub','nut') and len(o.data.vertices):
            v=np.array([x.co[:] for x in o.data.vertices[:40]]).mean(0)
            if v[1]<0 and v[0]>3.:bpy.data.objects.remove(o)
    bpy.data.objects.remove(bpy.data.objects['floor'])
    s=-1;Y=108;lathe('disc',[(39,Y-5),(39.4,Y-4.6),(39.4,Y-3.2),(36,Y-3.2),(36,Y-1.8),(39.4,Y-1.8),(39.4,Y-.4),(39,Y),(21,Y),(20.4,Y+6),(19,Y+7),(7,Y+7)],M['steel'],c,s,220)
    for i in range(36):
        a=i*2*math.pi/36
        for k in range(3):
            R=25+k*5;b=a+k*.06;cyl('drill',(c[0]+R*math.cos(b),s*(Y+.1),c[1]+R*math.sin(b)),.95,.5,'y',M['black'],.05)
    lathe('hub',[(8,Y+6),(8,Y+10),(7,Y+11),(.01,Y+11)],M['rim'],c,s)
    for k in range(5):a=math.radians(72*k-18);cyl('stud',(c[0]+13.5*math.cos(a),s*(Y+11),c[1]+13.5*math.sin(a)),1.3,8,'y',M['steel'],.3)
    a0=math.radians(-28);ca=[(math.cos(a)*r,math.sin(a)*r) for r,rg in((44,1),(24,-1)) for a in np.linspace(a0-.52,a0+.52,16)[::rg]];extrude('caliper',Polygon(ca).buffer(2),M['caliper'],18,c,s,Y+9,bev=2)
    for q in(-.27,.27):extrude('piston',Point(34*math.cos(a0+q),34*math.sin(a0+q)).buffer(5.4),M['caliper'],3,c,s,Y+11,bev=1)
    near((530,244,-112),14,5,158,sunat=(-25,36),e=3.6);return [((565,229,-120),'t','Brake caliper'),((505,262,-112),'b','Brake disc')]
def mirrorcam(M):
    build(M);cyl('lensring',(243,-152,137),4.6,3.4,'z',M['rubber'],.6);cyl('lens',(243,-152,138.6),3.1,2.6,'z',M['lamp2'],1)
    for R in(13,21,29):tube('wave',[(243+R*math.sin(t),-156,139+R*math.cos(t)) for t in np.linspace(-.72,.72,40)],.85,M['mark'])
    near((250,142,-146),34,-4,112,sunat=(20,40));return [((243,139,-154),'t','Mirror camera')]
def dead(M):
    M['lamp']=principled('lampoff',(.11,.11,.11),.25,0,1);M['lamp2']=M['lamp']
    for q in M['body'].node_tree.nodes:
        if q.type=='MIX' and q.inputs[7].default_value[2]>.8:q.inputs[7].default_value=(.012,.012,.013,1)
    build(M);near((30,186,-10),68,7,300,sunat=(25,42));return [((8,172,-76),'t','Lights stay dark')]
def pack(M):
    build(M,skin=False);inside(M)
    for o in list(bpy.data.objects):
        if o.name.split('.')[0] in('seat','dash','screen','wheelin','glass','glassedge','mirror','mirrorarm','mirrorglass','frunk','hvac','crash','crashr','mount','damper','coil'):bpy.data.objects.remove(o)
    near((322,250,0),28,32,640,sunat=(-20,50));return [((300,242,-30),'t','Battery pack')]
def motor(M):
    build(M,skin=False);inside(M)
    bpy.context.view_layer.update()
    for o in list(bpy.data.objects):
        if o.name.split('.')[0] in('seat','dash','screen','wheelin','glass','glassedge','mirror','mirrorarm','mirrorglass','frunk','hvac','crash','crashr','cell','tray','rail') or (o.type=='MESH' and len(o.data.vertices) and (o.matrix_world@o.data.vertices[0].co).x>2.2):bpy.data.objects.remove(o)
    near((104,226,0),70,24,250,sunat=(40,50));return [((90,214,14),'t','Drive motor')]
def lights(M):
    build(M);b=bpy.data.objects['body'];decal('deadbit',-58,-22,157.4,165.8,.8,M['black'],b,1.1)
    near((14,172,-58),62,6,120,sunat=(30,42));return [((5,161.5,-40),'b','Dead spot')]
def wrong(M):
    t=M['body'].node_tree;n=t.nodes;b=n['Principled BSDF'];old=b.inputs['Base Color'].links[0].from_socket;g=n.new('ShaderNodeNewGeometry');sp=n.new('ShaderNodeSeparateXYZ');t.links.new(g.outputs['Position'],sp.inputs[0])
    def lt(a,v,op='LESS_THAN'):
        x=n.new('ShaderNodeMath');x.operation=op;t.links.new(a,x.inputs[0]);x.inputs[1].default_value=v;return x.outputs[0]
    m=n.new('ShaderNodeMath');m.operation='MULTIPLY';t.links.new(lt(sp.outputs[0],.46),m.inputs[0]);t.links.new(lt(sp.outputs[2],(Z0-202)*U),m.inputs[1]);x=n.new('ShaderNodeMix');x.data_type='RGBA';t.links.new(m.outputs[0],x.inputs[0]);t.links.new(old,x.inputs[6]);x.inputs[7].default_value=(.50,.07,.045,1);t.links.new(x.outputs[2],b.inputs['Base Color'])
    build(M);near((56,196,-50),48,8,250,sunat=(5,42));return [((22,226,-104),'b','Wrong color')]
def dirty(M):
    build(M);r=RS(3);f=lambda x,y:sm(168,236,y)*1.25-.62+.42*noise(x*.07,y*.10,21,5)+.16*noise(x*.5,y*.5,7,3);field('mud',200,350,150,250,f,.9,M['mud'],.6)
    drops('speck',[(202+r.rand()*150,148+(1-r.rand()**1.8)*70,.3+1.5*r.rand()**3) for i in range(260)],M['mud'],0,flat=.3);near((278,194,-138),12,7,146,sunat=(-40,42));return [((276,218,-138),'t','Dirt')]
# ---------------- inside
def chair(M,wavy):
    W=lambda z:(4.2*np.sin(z*.22+1)+1.6*np.sin(z*.55))*np.exp(-((z-4)/22)**2) if wavy else 0*z
    def back(x,z):
        bol=7*sm(15,23,np.abs(x))*sm(-40,-20,z);s=gro(x+13.5)+gro(x-13.5-W(z));
        for q in(-20,-7,6,19):s=s+gro(z-q,1.0)*(x>-13.5)*(x<13.5+W(z))*.8
        return bol+s+1.0*np.cos((z+.5)*2*np.pi/13)*(np.abs(x)<13)*0
    pad('backrest',56,76,9,back,M['leather'],(0,0,48),(-12,0,0),6);B(M,'backshell',(0,9,46),(50,12,70),'plastic',6,(-12,0,0))
    def cush(x,z):return 6*sm(15,24,np.abs(x))+gro(x+13.5)+gro(x-13.5)+gro(z-3,1)*.8*(np.abs(x)<13.5)+gro(z+12,1)*.8*(np.abs(x)<13.5)
    pad('cushion',58,54,9,cush,M['leather'],(0,-30,6),(-82,0,0),6);B(M,'cushbase',(0,-28,-2),(54,50,13),'leather',5)
    pad('headrest',28,18,6,lambda x,z:0*x,M['leather'],(0,13.5,96),(-10,0,0),4);B(M,'headback',(0,17,96),(26,7,16),'leather',3,(-10,0,0))
    for x in(-6,6):rod('postt',(x,15,80),(x,16,92),.8,M['steel'])
    B(M,'base',(0,-24,-14),(44,44,14),'plastic',3);B(M,'floor',(0,20,-24),(700,400,4),'carpet',1);B(M,'wall',(0,70,60),(700,4,300),'plastic',1)
    if wavy:
        z=np.linspace(-31,31,90);a=math.radians(-12)
        for d in(-1.9,1.9):
            for i in range(0,88,2):
                p=[]
                for j in(i,i+1):
                    zz=z[j];x=13.5+float(W(np.array(zz)))+d;y=-(9+.35);p.append((x,y*math.cos(a)-zz*math.sin(a),y*math.sin(a)+zz*math.cos(a)+48))
                rod('stitch',p[0],p[1],.32,M['mark'])
def seats(M):
    chair(M,True);studio((-62,-178,96),(4,-4,50),37,key=(-150,-120,200),e=120,fill=35);return [((17,-8,56),'t','Crooked seam')]
def airbag(M):
    B(M,'roofpanel',(0,8,0),(400,6,260),'leather',2);B(M,'console',(0,0,0),(92,12,46),'plastic',7);B(M,'consolein',(0,-5.6,0),(82,2,37),'pad',5)
    B(M,'glassbar',(0,-7,7),(60,1.6,17),'black',3)
    text('PASSENGER',(9,-8,11),5.0,M['glow']);text('AIRBAG OFF',(9,-8,4.2),5.0,M['glow'])
    torus('iconring',(-21,-8,7.2),5.6,.5,M['glow']);disc(M,'iconhead',(-22.6,-8,10),1.1,.5,'glow',.1);B(M,'iconbody',(-23.2,-8,6.7),(1.6,.5,4),'glow',.2,(0,10,0));B(M,'iconleg',(-21.4,-8,4.5),(3.6,.5,1.3),'glow',.2);disc(M,'iconbag',(-18.9,-8,7.6),1.7,.4,'glow',.1);rod('iconbar',(-25,-8.6,11.2),(-17,-8.6,3.2),.5,M['glow'])
    for x in(-27,27):torus('lampring',(x,-6.6,-9.5),7,.8,M['steel']);disc(M,'maplamp',(x,-6.4,-9.5),6.4,1.6,'lamp',.7)
    for x in(-8,8):B(M,'button',(x,-7,-9.5),(11,2.4,8),'plastic',1.6)
    studio((-30,-150,-38),(0,0,1),60,key=(-120,-150,120),e=95,fill=40);return None
def dashback(M,z=0,screen=True):
    B(M,'pad',(0,40,30+z),(420,50,16),'pad',6,(8,0,0));B(M,'wood',(0,20,18+z),(420,8,10),'wood',1.6);B(M,'slot',(0,20,10.5+z),(420,6,3),'dark',.5);B(M,'knit',(0,22,-6+z),(420,9,28),'knit',4);B(M,'under',(0,34,-26+z),(420,26,14),'pad',4);B(M,'below',(0,58,-90+z),(420,4,130),'carpet',1);B(M,'cowl',(0,120,42+z),(460,100,4),'dark',1)
def steer(M):
    dashback(M,8);R=18.5;torus('rimw',(0,0,10),R*1.0,1.9,M['plastic'],(74,0,0))
    e=bpy.data.objects.new('e',None);bpy.context.collection.objects.link(e);e.location=(0,0,10*U)
    L=[B(M,'hubpad',(0,-1.5,-1),(17,6,12.5),'plastic',4),B(M,'spokeL',(-12.5,0,.2),(12,3,4.6),'plastic',1.4),B(M,'spokeR',(12.5,0,.2),(12,3,4.6),'plastic',1.4),B(M,'spokeD',(0,.4,-12),(7,2.4,12),'plastic',1.2),B(M,'spokeslit',(0,-1,-12.5),(2.6,2,7),'black',.8),B(M,'hubline',(0,-4.6,-1.2),(11,.4,7),'pad',1.6)]
    for x in(-10.2,10.2):L.append(cyl('roller',(x,-2,Z0-.3),1.9,2.6,'x',M['steel'],.5))
    for o in L:o.parent=e
    e.rotation_euler=(math.radians(-16),0,0);disc(M,'column',(0,14,9),5,24,'plastic',1)
    B(M,'cluster',(0,24,34),(50,3,17),'black',2.2,(-10,0,0));B(M,'clusteron',(0,22.2,34),(46,.6,13.6),'screen',1,(-10,0,0));B(M,'stalk',(-20,8,15),(16,2.6,2.6),'plastic',1,(0,14,0));B(M,'stalk',(20,8,15),(16,2.6,2.6),'plastic',1,(0,-14,0))
    for s in(-1,1):
        t=np.linspace(.35,1.15,30);P=[(s*25.5*math.cos(a),-6,10+25.5*math.sin(a)) for a in t];rod('turn',P,None,.85,M['mark'])
        q=P[0];
        for d in(.9,-.25):rod('turnhead',q,(q[0]+s*4.2*math.cos(1.75+d-.2),-6,q[2]+4.2*math.sin(1.75+d-.2)),.85,M['mark'])
    studio((-20,-92,34),(0,0,12),46,key=(-90,-90,130),e=42,fill=14);return [((0,-7,8),'b','Turns heavy')]
def pedals(M):
    B(M,'wall',(0,50,40),(260,4,130),'carpet',2,(-16,0,0));B(M,'tunnel',(66,0,18),(34,150,60),'plastic',8);B(M,'sidewall',(-74,0,20),(12,150,90),'plastic',6)
    B(M,'floor',(0,0,-8),(260,200,4),'carpet',1)
    def ped(x,z,w,h,n,tilt,nm):
        e=bpy.data.objects.new('e',None);bpy.context.collection.objects.link(e);e.location=(x*U,14*U,z*U);L=[B(M,nm,(0,0,0),(w,3,h),'steel',1.3)]
        for i in range(n):L.append(B(M,'rib',((i-(n-1)/2)*w*.8/n,-1.9,0) if nm=='brakepedal' else (0,-1.9,(i-(n-1)/2)*h*.86/n),(w*.07,1.6,h*.74) if nm=='brakepedal' else (w*.72,1.6,h*.05),'mat',.5))
        for o in L:o.parent=e
        e.rotation_euler=(math.radians(tilt),0,0);rod('arm',[(x,16,z),(x,26,z+16),(x-2,36,z+44)],None,1.8,M['plastic'])
    ped(-12,26,24,13,5,-28,'brakepedal');ped(25,20,12,32,8,-24,'gaspedal')
    # a loose mat that has ridden up over the foot of the accelerator
    nx,ny=130,130;u,v=np.meshgrid(np.linspace(-1,1,nx),np.linspace(0,1,ny));X=u*40+6+2*v;Y=-70+v*78;ride=sm(.62,1.,v)*np.exp(-((X-27)/17)**2);Zz=-4.6+ride*22+sm(.7,1.,v)*3+.5*np.sin(X*.16)*v;
    rid=(.55*(np.cos(X*2*np.pi/4.)>.55))*(np.abs(u)<.88)*(v<.92)*(v>.06);Zz=Zz+rid+.9*((np.abs(u)>.94)|(v>.965)|(v<.03));i=np.arange(nx*ny).reshape(ny,nx);q=np.c_[i[:-1,:-1].ravel(),i[:-1,1:].ravel(),i[1:,1:].ravel(),i[1:,:-1].ravel()]
    o=mesh('floormat',np.c_[X.ravel(),Y.ravel()-ride.ravel()*6,Zz.ravel()]*U,q,M['mat']);md=o.modifiers.new('s','SOLIDIFY');md.thickness=1.4*U
    studio((-26,-128,84),(6,-2,12),48,key=(-60,-120,170),e=85,fill=30);return [((25,10,30),'t','Accelerator'),((27,-6,15),'b','Mat on the pedal')]
def screen(M):
    dashback(M,-16);B(M,'slab',(0,6,24),(92,4,54),'black',3.4,(-6,0,0));B(M,'screenon',(0,3.6,24),(86,.6,48),'screen',2,(-6,0,0));B(M,'stand',(0,16,2),(26,12,16),'plastic',3)
    for i in range(12):
        a=i*math.pi/6;r0,r1=6.5,11.5;rod('tick',(r0*math.sin(a),2.6-.1*(r0*math.cos(a)),26+r0*math.cos(a)),(r1*math.sin(a),2.6-.1*r1*math.cos(a),26+r1*math.cos(a)),.45+.075*i,M['mark'])
    B(M,'loadbar',(0,3.6,7.2),(34,.7,1.8),'plastic',.6,(-6,0,0));B(M,'loadfill',(-12,3.2,7.2),(10,.7,1.8),'mark',.5,(-6,0,0))
    studio((-46,-150,58),(0,0,15),46,key=(-120,-110,170),e=80,fill=26);return None
def vent(M):
    dashback(M,14);B(M,'ventframe',(0,13,8),(96,10,30),'plastic',5);B(M,'venthole',(0,9.2,8),(88,4,23),'black',3)
    for z in(0,8,16):B(M,'vane',(0,6.4,z),(87,9,1.3),'steel',.5,(20,0,0))
    for x in np.linspace(-36,36,11):B(M,'vanev',(x,11,8),(.9,5,23),'plastic',.2)
    B(M,'tab',(0,1.6,8),(7,3,3.6),'plastic',1);rod('ventring',[(-46,8,8),(-46,8,20)],None,.01,M['dark'])
    for x in(-27,0,27):
        t=np.linspace(0,1,50);rod('air',[(x+3.2*math.sin(q*8.5)+(x*.12)*q,-2-22*q,-5-22*q) for q in t],None,.95*1,M['mark'])
    studio((-34,-150,38),(0,0,1),47,key=(-100,-110,150),e=75,fill=26);return [((30,5,16),'t','Heat stops')]
def glove(M):
    glovebox(M);world(e=.55);l=light(0,0,0,1);l.data.energy=130;l.data.size=1.6;l.location=(.6,2.6,2.6);l.rotation_euler=(mathutils.Vector((0,.3,.1))-l.location).to_track_quat('-Z','Y').to_euler();l=light(0,0,0,1);l.data.energy=75;l.data.size=2.5;l.location=(2.9,-1.2,.9);l.rotation_euler=(mathutils.Vector((0,.3,.1))-l.location).to_track_quat('-Z','Y').to_euler()
    s=bpy.context.scene;c=bpy.data.cameras.new('c');c.lens=40;o=bpy.data.objects.new('c',c);bpy.context.collection.objects.link(o);o.location=(1.92,-.10,1.0);o.rotation_euler=(mathutils.Vector((.12,.24,.27))-o.location).to_track_quat('-Z','Y').to_euler();s.camera=o;s.render.resolution_x,s.render.resolution_y=1600,1200;return None
def side(M):
    build(M);ground();world();sun(-20,42,3.1,1.2);o=cam((324,171,0),0,0,30,50,1980,870);o.data.type='ORTHO';o.data.ortho_scale=6.6;return []
def front(M): build(M);near((20,185,0),76,7,330,sunat=(40,42));return None
def frontq(M): build(M);near((40,185,-40),48,9,380,sunat=(20,42));return None
def rear(M): build(M);near((620,180,-40),-52,9,380,sunat=(-30,42));return None
SC=dict(front=front,frontq=frontq,rear=rear,gap=gap,paint=paint,scuff=scuff,trim=trim,win=windowsep,glass=glass,lock=lock,hood=hood,port=port,leak=leak,rattle=rattle,rim=rim,brake=brake,mirrorcam=mirrorcam,dead=dead,pack=pack,motor=motor,lights=lights,wrong=wrong,dirty=dirty,seats=seats,airbag=airbag,steer=steer,pedals=pedals,screen=screen,vent=vent,glove=glove,side=side)
STUDIO=('glove','seats','airbag','steer','pedals','screen','vent')
