# 3D model of the car built out from the approved side drawing: that outline, given width, curvature and depth.
import bpy,numpy as np,math,sys
from shapely.geometry import Polygon,LineString,Point,MultiPolygon
from shapely.ops import unary_union
from shapely import prepared
from scipy.spatial import Delaunay,cKDTree
from paths import get,polys
U=.01; Z0=306.5
def P3(x,y,Y): return (x*U,Y*U,(Z0-y)*U)
def sm(a,b,v): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)
WH=[(101.4,247),(526.6,247)]
# --- outline
paint=[Polygon(p).buffer(.01) for d in get('paint') for p in polys(d)]
parts=paint+[Polygon(p).buffer(.01) for c in('roof','windscreen','lamp','tail') for d in get(c)[:1] for p in polys(d)]
clad=[Polygon(p).buffer(.01) for d in get('clad') for p in polys(d)]
body=unary_union(parts+clad).buffer(1.2).buffer(-1.2)
if isinstance(body,MultiPolygon): body=max(body.geoms,key=lambda g:g.area)
body=Polygon(body.exterior)
# fill the sides between the bumpers and the wheels, then cut round arches
body=unary_union([body,Polygon([(33,200),(60,200),(60,258),(36,260)]),Polygon([(560,190),(600,190),(597,252),(560,252)]),Polygon([(150,200),(480,200),(480,250),(150,250)])])
body=Polygon(body.exterior)
arch=unary_union([Point(*c).buffer(66,quad_segs=40) for c in WH]+[Polygon([(c[0]-66,247),(c[0]+66,247),(c[0]+62,300),(c[0]-62,300)]) for c in WH])
body=body.difference(arch); body=max(body.geoms,key=lambda g:g.area) if isinstance(body,MultiPolygon) else body
body=body.buffer(2.5).buffer(-5).buffer(2.5).simplify(.05)
body=max(body.geoms,key=lambda g:g.area) if isinstance(body,MultiPolygon) else body
panes=[Polygon(p).buffer(0) for d in get('pane') for p in polys(d)]
from scipy.interpolate import PchipInterpolator
PROF=PchipInterpolator([50,68,100,126,137,148,168,200,228,240,252,275],[97,104,116.2,125.6,132,135.6,138.3,137.2,134.6,133.2,131,127])
def ring(poly,step):
    L=poly.exterior.length;n=int(L/step);return np.array([poly.exterior.interpolate(i*L/n).coords[0] for i in range(n)])
def halfwidth(x,y):
    """Half the car's width at a point on the side view, before the edges are rounded over."""
    w=PROF(np.clip(y,55,270))
    t=np.clip((x-4)/95,0,1); w=w-46*(1-np.sqrt(1-(1-t)**2.6)) 
    t=np.clip((646-x)/80,0,1); w=w-30*(1-np.sqrt(1-(1-t)**2.6))
    # soft flares around the arches
    for c in WH:
        r=np.hypot(x-c[0],(y-c[1])); w=w+5.5*(1-sm(70,86,r))*sm(262,238,y)*0+4.5*(1-sm(76,92,r))
    w=w+3.0*np.exp(-((y-240)/7)**2)*((x>150)&(x<480)) # sill step
    w=w+4*sm(196,203,y)*((x<60)|(x>585))             # bumpers stand proud
    return w
B=ring(body,1.2)
topmask=lambda p:(p[:,1]<251)
ws=np.array([(x,y) for x,y in B if 196<x<292 and y<132])
Tall=cKDTree(np.array([q for q in ring(body,.4) if Point(q).distance(arch)>1.5 and q[1]<249]))
Tws=cKDTree(ws)
def width(x,y):
    w=halfwidth(x,y);q=np.c_[x,y]
    d,i=Tall.query(q);near=Tall.data[i]; r=np.where(near[:,1]<131,11,15.0); r=np.where((near[:,0]>196)&(near[:,0]<290)&(near[:,1]<131.5),6,r)
    u=np.clip(d/r,0,1); return w-r*(1-np.sqrt(np.clip(1-(1-u)**2,0,1)))
def tri(poly,step,off=()):
    pts=[ring(poly,1.2)]; 
    for h in poly.interiors:
        pts.append(ring(Polygon(h),1.2))
    nb=sum(map(len,pts))
    for o in off:
        q=poly.buffer(-o); 
        for g in (q.geoms if isinstance(q,MultiPolygon) else [q]):
            pts.append(ring(Polygon(g.exterior),1.6))
    x0,y0,x1,y1=poly.bounds; gx,gy=np.meshgrid(np.arange(x0,x1,step),np.arange(y0,y1,step)); g=np.c_[gx.ravel(),gy.ravel()]
    import shapely
    inn=shapely.contains_xy(poly.buffer(-(max(off)+step*.5 if off else step*.5)),g[:,0],g[:,1]); pts.append(g[inn]); V=np.vstack(pts)
    D=Delaunay(V); c=V[D.simplices].mean(1); ok=shapely.contains_xy(poly,c[:,0],c[:,1]); return V,D.simplices[ok],[len(p) for p in pts[:1+len(poly.interiors)]]
def mesh(name,verts,faces,mat=None,uv=None,smooth=True,col=None):
    m=bpy.data.meshes.new(name);m.from_pydata([tuple(map(float,v)) for v in verts],[],[tuple(map(int,f)) for f in faces]);m.update()
    if uv is not None:
        l=m.uv_layers.new(name='side');idx=np.empty(len(m.loops),int);m.loops.foreach_get('vertex_index',idx);l.data.foreach_set('uv',np.asarray(uv,float)[idx].ravel())
    if smooth: m.polygons.foreach_set('use_smooth',[True]*len(m.polygons))
    o=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(o)
    if mat:o.data.materials.append(mat)
    return o
TEX=(0,0,660,320) # side-view window that the textures cover
def uvs(x,y): return np.c_[(x-TEX[0])/TEX[2],1-(y-TEX[1])/TEX[3]]
def weld(o,d=.0005):
    import bmesh
    b=bmesh.new();b.from_mesh(o.data);bmesh.ops.remove_doubles(b,verts=b.verts,dist=d);bmesh.ops.recalc_face_normals(b,faces=b.faces);b.to_mesh(o.data);b.free()
def shell(M,open_windows=True):
    holes=body
    for p in panes: holes=holes.difference(p)
    V,F,nb=tri(holes,2.4,(.5,1.3,2.4,3.8,5.5,7.5,10,13)); w=width(V[:,0],V[:,1])
    verts=[];faces=[];uv=[]
    for s in(-1,1):
        o=len(verts);verts+= [P3(x,y,s*a) for (x,y),a in zip(V,w)];uv.append(uvs(V[:,0],V[:,1]));faces+= [tuple(f+o) if s<0 else tuple(f[::-1]+o) for f in F]
    # bridge the two sides over the hood, windscreen, roof, tail and nose
    n=nb[0];N=28;R=V[:n];wr=w[:n];nx=np.roll(R,-1,0)-np.roll(R,1,0);nx/=np.linalg.norm(nx,axis=1)[:,None]+1e-9;nrm=np.c_[nx[:,1],-nx[:,0]]
    if Polygon(R).exterior.is_ccw: nrm=nrm
    c=R+nrm*.5
    import shapely
    if shapely.contains_xy(body,c[:,0],c[:,1]).mean()>.5: nrm=-nrm
    t=np.sin(np.linspace(-1,1,N)*math.pi/2); base=len(verts)
    crown=np.interp(R[:,0],[0,15,60,185,215,290,330,560,600,640],[7,7,6,5,9,7,5,5,6,7])
    keep=np.array([q[1]<250 and Point(q).distance(arch)>.8 for q in R])
    for i in range(n):
        for a in t:
            k=crown[i]*(1-abs(a)**2.4); verts.append(P3(R[i,0]+nrm[i,0]*k,R[i,1]+nrm[i,1]*k,a*wr[i])); uv.append(uvs(R[i:i+1,0],R[i:i+1,1]))
    for i in range(n):
        j=(i+1)%n
        if keep[i] and keep[j]:
            for k in range(N-1):faces.append((base+i*N+k,base+i*N+k+1,base+j*N+k+1,base+j*N+k))
    o=mesh('body',verts,faces,M['body'],np.vstack(uv));weld(o)
    # window frames turned inwards, and panes
    for pi,p in enumerate(panes):
        r=ring(p,1.2);wd=width(r[:,0],r[:,1]);m=len(r)
        for s in(-1,1):
            vs=[P3(x,y,s*a) for (x,y),a in zip(r,wd)]+[P3(x,y,s*(a-5)) for (x,y),a in zip(r,wd)]
            mesh('frame',vs,[(i,(i+1)%m,(i+1)%m+m,i+m) for i in range(m)],M['rubber'])
    return o
def pane(M,i,s,dx=0,dy=0,rot=0,inset=3.2,grow=1.2,name='glass'):
    p=panes[i].buffer(grow);V,F,_=tri(p,4);r=ring(panes[i],2);q=lambda a:np.c_[np.ones(len(a)),a/100,(a/100)**2,a[:,:1]*a[:,1:]/1e4]
    k=np.linalg.lstsq(q(r),width(r[:,0],r[:,1]),rcond=None)[0];w=q(V)@k-inset
    c=np.array([p.centroid.x,p.centroid.y]);a=math.radians(rot);P=(V-c)@np.array([[math.cos(a),math.sin(a)],[-math.sin(a),math.cos(a)]])+c+[dx,dy]
    o=mesh(name,[P3(x,y,s*b) for (x,y),b in zip(P,w)],F,M['glass'],uvs(V[:,0],V[:,1]))
    vs=ring(p,1.2);e=(vs-c)@np.array([[math.cos(a),math.sin(a)],[-math.sin(a),math.cos(a)]])+c+[dx,dy];we=q(vs)@k-inset;m=len(e)
    mesh(name+'edge',[P3(x,y,s*b) for (x,y),b in zip(e,we)]+[P3(x,y,s*(b-1.2)) for (x,y),b in zip(e,we)],[(i,(i+1)%m,(i+1)%m+m,i+m) for i in range(m)],M['glassedge'])
    return o
def rbox(name,c,size,mat,r=2,rot=(0,0,0),seg=4,sub=None):
    bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.name=name;o.scale=[s*U for s in size];bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.location=[v*U for v in c];o.rotation_euler=[math.radians(a) for a in rot];m=o.modifiers.new('b','BEVEL');m.width=r*U;m.segments=seg;m.limit_method='NONE'
    if mat:o.data.materials.append(mat)
    for p in o.data.polygons:p.use_smooth=True
    return o
def lathe(name,prof,mat,c,s,n=160,fn=None):
    """Turn a profile of (radius, depth) around the axle."""
    vs=[];fs=[];m=len(prof)
    for i in range(n):
        a=2*math.pi*i/n
        for r,d in prof:
            if fn:r,d=fn(a,r,d)
            vs.append((c[0]*U+r*U*math.cos(a),s*d*U,(Z0-c[1])*U+r*U*math.sin(a)))
    for i in range(n):
        for k in range(m-1):
            j=(i+1)%n;fs.append((i*m+k,i*m+k+1,j*m+k+1,j*m+k))
    o=mesh(name,vs,fs,mat);weld(o,1e-6);return o
def extrude(name,poly,mat,depth,c,s,y0,bow=None,bev=.8):
    V,F,nb=tri(poly,2.2,(.5,)) ;n=len(V);f=(lambda x,y:np.zeros(len(x))) if bow is None else bow;b=f(V[:,0],V[:,1])
    vs=[(c[0]*U+x*U,s*(y0-d)*U,(Z0-c[1])*U-y*U) for (x,y),d in zip(V,b)]+[(c[0]*U+x*U,s*(y0-d-depth)*U,(Z0-c[1])*U-y*U) for (x,y),d in zip(V,b)]
    fs=[tuple(t) for t in F]+[tuple(t[::-1]+n) for t in F];m=nb[0];fs+=[(i,(i+1)%m,(i+1)%m+n,i+n) for i in range(m)]
    o=mesh(name,vs,fs,mat);import bmesh;bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(o.data);bm.free()
    md=o.modifiers.new('b','BEVEL');md.width=bev*U;md.segments=2;md.angle_limit=math.radians(50);return o
def wheel(M,c,s,turn=0):
    Y=133.5
    def tread(a,r,d):
        if r>56.5:
            k=(a*72/(2*math.pi)+ (0.5 if d>115 else 0))%1
            if k<.16 and not 112<d<118: r-=1.9
        return r,d
    tyre=[(43,Y-3),(45,Y-.6),(50,Y),(55,Y-.8),(57.6,Y-2.6),(59,Y-5),(59.5,Y-9),(59.5,Y-13.5),(57.4,Y-13.7),(57.4,Y-15),(59.5,Y-15.2),(59.5,Y-21),(57.4,Y-21.2),(57.4,Y-22.6),(59.5,Y-22.8),(59.5,Y-29),(58,Y-33),(50,Y-36),(43,Y-34)]
    lathe('tyre',tyre,M['tyre'],c,s,432,tread)
    for r in(47.2,54): lathe('tyrering',[(r-.5,Y+.05),(r-.25,Y+.6),(r+.25,Y+.6),(r+.5,Y+.0)],M['tyre'],c,s)
    lathe('rim',[(44.2,Y-3),(44.2,Y-.6),(43.2,Y+.4),(41.6,Y),(40.6,Y-3),(39.6,Y-8),(38.5,Y-30)],M['rim'],c,s)
    lathe('barrel',[(38.6,Y-30),(8,Y-31)],M['dark'],c,s)
    lathe('disc',[(27.5,Y-19),(28,Y-18.4),(27.5,Y-17.8),(15,Y-17.8),(14.5,Y-15),(9,Y-14.5)],M['steel'],c,s)
    a0=math.radians(-35);ca=[(math.cos(a)*r,math.sin(a)*r) for r,rg in((31,1),(19.5,-1)) for a in np.linspace(a0-.42,a0+.42,14)[::rg]]
    extrude('caliper',Polygon(ca).buffer(1.6),M['caliper'],9,c,s,Y-13,bev=1.2)
    bow=lambda x,y:5.5*(1-(np.hypot(x,y)/41)**2)+0
    sp=[]
    for k in range(5):
        a=math.radians(72*k+turn-90)
        R=lambda r,da:(r*math.cos(a+da),r*math.sin(a+da))
        for sg in(-1,1):
            sp.append(Polygon([R(7,sg*.05),R(17,sg*-.02),R(41.5,sg*.17),R(41.5,sg*.33),R(21,sg*.27),R(8,sg*.62)]))
    star=unary_union(sp+[Point(0,0).buffer(11)]).buffer(1.1).buffer(-2.0).buffer(.9)
    if isinstance(star,MultiPolygon):star=max(star.geoms,key=lambda g:g.area)
    extrude('spokes',Polygon(star.exterior,[h.coords for h in star.interiors if Polygon(h).area>6]) if False else Polygon(star.exterior),M['spoke'],5,c,s,Y-.6,bow,1.1)
    lathe('hub',[(6.2,Y-6),(6.2,Y-4.3),(5.4,Y-3.6),(0.01,Y-3.2)],M['rim'],c,s)
    for k in range(5):
        a=math.radians(72*k+turn-54);extrude('nut',Point(8.6*math.cos(a),8.6*math.sin(a)).buffer(1),M['dark'],1.5,c,s,Y-4.6,bev=.2)
def seat(M,x,Y,mat='seat'):
    rbox('seat',(x,Y,Z0-196),(62,50,20),M[mat],8);rbox('seat',(x+30,Y,Z0-158),(17,50,70),M[mat],8,(0,14,0));rbox('seat',(x+42,Y,Z0-112),(11,28,20),M[mat],5,(0,12,0))
    for s in(-1,1):
        rbox('seat',(x+27,Y+s*21,Z0-162),(20,9,52),M[mat],4,(0,14,0))
def liner(M,c,s):
    a=np.linspace(math.radians(-14),math.radians(194),60);vs=[];n=len(a)
    for Y in(127,78):
        vs+=[(c[0]*U+66.5*U*math.cos(t),s*Y*U,(Z0-c[1])*U+66.5*U*math.sin(t)) for t in a]
    mesh('liner',vs+[(c[0]*U,s*78*U,(Z0-c[1])*U)],[(i,i+1,i+1+n,i+n) for i in range(n-1)]+[(n+i,n+i+1,2*n) for i in range(n-1)],M['dark'])
def lay(name,p,mat,body_,off,front=True,thick=.8):
    """A thin shape laid onto the nose or tail. x is across the car, y is the height."""
    V,F,nb=tri(p,1.6,(.6,));X=-30 if front else 690
    o=mesh(name,[P3(X,y,x) for x,y in V],F,mat);md=o.modifiers.new('s','SHRINKWRAP');md.target=body_;md.wrap_method='PROJECT';md.use_project_x=True;md.use_project_y=md.use_project_z=False;md.use_negative_direction=not front;md.use_positive_direction=front;md.offset=off*U
    md=o.modifiers.new('t','SOLIDIFY');md.thickness=thick*U;md.offset=0;return o
def rr(x0,x1,y0,y1,r):
    from shapely.geometry import box
    return box(x0+r,y0+r,x1-r,y1-r).buffer(r,quad_segs=24)
def decal(name,x0,x1,y0,y1,r,mat,body_,off,front=True,nx=60): return lay(name,rr(x0,x1,y0,y1,r),mat,body_,off,front)
def wrap(name,Y0,x1,ya,yb,s,mat,off,lean=0,front=True,n=90,m=8):
    """A strip that runs from the nose (or tail) around the corner and along the side, out to x1 on the side view."""
    from scipy.ndimage import gaussian_filter1d as gf
    vs=[]
    for j in range(m+1):
        y=ya+(yb-ya)*j/m;b=x1-lean*j/m if front else x1+lean*j/m;e=b+25 if front else b-25
        xs=np.linspace(4,e,2400) if front else np.linspace(641,e,2400);w=width(xs,np.full(2400,y));w=np.maximum.accumulate(w) if front else w
        L=np.r_[0,np.cumsum(np.hypot(np.diff(xs),np.diff(w)))];q=np.linspace(0,L[-1],900);x=np.interp(q,L,xs);v=np.interp(q,L,w);k=4/(q[1]-q[0]);x=gf(x,k,mode='nearest');v=gf(v,k,mode='nearest') # one smooth sweep, without the model's own facets
        dx,dv=np.gradient(x),np.gradient(v);l=np.hypot(dx,dv)+1e-9;x,v=x-dv/l*off*(1 if front else -1),v+np.abs(dx)/l*off
        i0=np.argmax(v>=Y0);i1=np.argmax(x>=b) if front else np.argmax(x<=b);u=np.linspace(i0,i1,n);vs+=[P3(np.interp(c,np.arange(900),x),y,s*np.interp(c,np.arange(900),v)) for c in u]
    o=mesh(name,vs,[(j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i) for j in range(m) for i in range(n-1)],mat);md=o.modifiers.new('t','SOLIDIFY');md.thickness=.5*U;md.offset=0;return o
LX=79 # headlamp centers, out from the middle
def face(M,b):
    """The front and rear lights and bumpers, measured from Rivian's published front drawing and photos."""
    decal('noseband',-70,70,156,169.5,1,M['rubber'],b,.15);decal('lightbar',-67,67,157.6,165.6,.8,M['lamp'],b,.6)
    for s in(-1,1):
        wrap('noseband',LX+13,42.5,156,169.5,s,M['rubber'],.7,3);wrap('lightbar',LX+13.2,40,157.6,166.2,s,M['lamp'],1.1,3)
        pill=lambda w,h:rr(s*LX-w,s*LX+w,174.5-h,174.5+h,w-.01)
        lay('lampframe',pill(13.6,23.2),M['rubber'],b,.9);lay('halo',pill(12,21.6).difference(pill(8.2,17.8)),M['lamp'],b,1.7);lay('lampwell',pill(8.2,17.8),M['black'],b,1.2)
        for y in(165.6,174.5,183.4):lay('headlamp',rr(s*LX-5.2,s*LX+5.2,y-2.9,y+2.9,1.3),M['lamp2'],b,1.9)
        a0,z0=sorted((s*(LX-15),s*(LX+15)));lay('hookwell',rr(a0,z0,215,231.5,4),M['black'],b,.5);a0,z0=sorted((s*(LX-11.5),s*(LX+11.5)));lay('foglamp',rr(a0,z0,224.5,228.7,1.6),M['lamp2'],b,1.3)
    lay('skid',Polygon([(-94,233),(-62,233),(-56,235.5),(56,235.5),(62,233),(94,233),(90,247.5),(-90,247.5)]).buffer(-1).buffer(1),M['skid'],b,.6)
    lay('grille',Polygon([(-66,237.5),(66,237.5),(62,245.6),(-62,245.6)]),M['black'],b,1.3);lay('slat',rr(-62,62,240.8,242.2,.6),M['skid'],b,1.9)
    for s in(-1,1): # the amber marker on the front of each wheel arch
        c=WH[0];a=np.radians(np.linspace(212,224,9));V=[(c[0]+r*math.cos(q),c[1]+r*math.sin(q)) for r in(70.5,74) for q in a];V=np.array(V);w=width(V[:,0],V[:,1])+.5
        mesh('amber',[P3(x,y,s*v) for (x,y),v in zip(V,w)],[(i,i+1,i+10,i+9) for i in range(8)],M['amber'])
    # rear
    lay('tailband',rr(-97,97,137,149.5,.6),M['rubber'],b,.2,False);lay('tailbar',rr(-97,97,138.6,145.6,.5),M['tailred'],b,.8,False)
    for s in(-1,1):wrap('tailband',95,604,137,149.5,s,M['rubber'],.6,4,False);wrap('tailbar',95,607,138.6,145.8,s,M['tailred'],1.1,3,False)
    decal('platearea',-46,46,212,231,3,M['black'],b,.5,False);lay('skidr',Polygon([(-94,236),(94,236),(88,247.5),(-88,247.5)]),M['skid'],b,.6,False)
def build(M,drop=False,skin=True):
    if skin:
     b=shell(M)
     face(M,b);decal('rearglass',-92,92,78,117,7,M['rearglass'],b,.3,False)
    for i in range(len(panes)):
        for s in(-1,1):
            if drop and i==drop_pane() and s==-1: pane(M,i,s,dx=-5,dy=20,rot=7,inset=4.5,name='loose'); continue
            pane(M,i,s)
    for c in WH:
        for s in(-1,1):
            wheel(M,c,s)
            if skin:liner(M,c,s)
    if skin:rbox('floor',(320,0,Z0-246),(470,236,10),M['dark'],3)
    # cabin
    for x in(292,430):
        for Y in(-62,62): seat(M,x,Y)
    rbox('dash',(222,0,Z0-142),(40,226,26),M['dark'],8); rbox('screen',(238,0,Z0-122),(3,70,26),M['dark'],1.5,(0,-12,0))
    bpy.ops.mesh.primitive_torus_add(major_radius=17*U,minor_radius=1.7*U,major_segments=64,location=(256*U,-62*U,(Z0-138)*U),rotation=(0,math.radians(68),0));o=bpy.context.object;o.data.materials.append(M['dark']);o.name='wheelin'
    for p in o.data.polygons:p.use_smooth=True
    if skin:rbox('headliner',(440,0,Z0-72),(290,196,3),M['seat'],1)
    # mirrors
    for s in(-1,1):
        rbox('mirror',(244,s*149,Z0-124),(17,35,23),M['mirror'],6.5,(0,0,-s*9),6);rbox('mirrorarm',(255,s*127,Z0-130),(13,18,7),M['rubber'],2.5)
        rbox('mirrorglass',(252.2,s*149.6,Z0-124),(1.5,29,18),M['mirrorglass'],.6,(0,0,-s*9))
def drop_pane():
    return int(np.argmin([p.centroid.x for p in panes]))

def vcol(o,cols):
    a=o.data.color_attributes.new(name='c',type='FLOAT_COLOR',domain='POINT');a.data.foreach_set('color',np.c_[cols,np.ones(len(cols))].ravel())
def noise(x,y,seed=0,oct=4,f=1.):
    r=np.random.RandomState(seed);v=0;a=1
    for o in range(oct):
        for k in range(6):
            t=r.rand()*6.28;v=v+a*np.sin((x*math.cos(t)+y*math.sin(t))*f+r.rand()*6.28)/6
        f*=1.9;a*=.55
    return v
def burn(M,cx=548,cy=148,R=17):
    """Heat-blistered paint: bubbled edge, scorched ring, and flakes lifted down to the primer."""
    n=260;g=np.linspace(-1.5,1.5,n);a,b=np.meshgrid(g,g);a=a.ravel();b=b.ravel()
    ang=np.arctan2(b,a);r=np.hypot(a*.74,b*1.5+.12*np.sin(a*2.3))+.05*np.sin(ang*5+.4)+.16*noise(a*3,b*4,13)
    bub=np.zeros(n*n);rs=np.random.RandomState(5)
    for i in range(70):
        t=rs.rand()*6.28;q=.52+rs.rand()**1.5*.55;s=.03+rs.rand()**2*.15;bx,by=q*math.cos(t)/.76,q*math.sin(t)/1.45;d=np.hypot(a-bx,b-by)/s;bub=np.maximum(bub,np.where(d<1,np.sqrt(np.clip(1-d*d,0,1))*s*.5,0))
    flake=sm(.06,-.02,r-.40+.34*noise(a*5+1,b*6,33,4));h=.10*sm(1.1,.8,r)+bub*sm(1.25,1.0,r)+.03*noise(a*14,b*14,2,2)*sm(1.,.7,r);h=h*(1-flake)+flake*(.012+.008*noise(a*20,b*20,4,2))
    edge=sm(1.25,1.05,r);x=cx+a*R;y=cy+b*R;w=width(x,y)+.02+h*R*.62-(1-edge)*.9
    P=np.array([.045,.085,.03]);S=np.array([.05,.028,.014]);K=np.array([.012,.009,.007]);C=np.array([.42,.33,.22]);St=np.array([.5,.5,.48])
    t1=sm(1.08,.85,r)[:,None];t2=sm(.78,.58,r)[:,None];c=P*(1-t1)+S*t1;c=c*(1-t2)+K*t2;f=flake[:,None];core=sm(.16,.10,r+.2*noise(a*7,b*7,17,3))[:,None];c=c*(1-f)+f*(C*(1-core)+St*core)
    F=[(i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j) for i in range(n-1) for j in range(n-1)];keep=r<1.22;F=[f_ for f_ in F if keep[f_[0]] and keep[f_[2]]]
    o=mesh('burn',[P3(p,q,-v) for p,q,v in zip(x,y,w)],F,M['vcol']);vcol(o,c);return o
def glovebox(M):
    """The passenger side of the dashboard, seen from the seat. Across the car is y, and the windscreen is toward -x."""
    Z=lambda z:Z0-(Z0-z)
    def B(n,c,s,m,r=2,rot=(0,0,0),seg=5):return rbox(n,c,s,M[m],r,rot,seg)
    B('pad',(-8,20,64),(62,330,13),'pad',6,(0,6,0));B('padlip',(20,20,57.5),(9,330,6),'pad',2.6)
    B('back',(-6,20,40),(40,330,44),'pad',3)
    B('wood',(15.5,20,49),(6,330,8.5),'wood',1.6);B('slot',(16,20,42.2),(5,330,3.6),'dark',.6)
    for i in range(46): B('vane',(17.6,-22+i*3.05,42.2),(2.4,.55,3.4),'pad',.1,(0,0,18),1)
    for s in(44.45,39.9): B('ventlip',(18,20,s),(4,330,.8),'metal',.35)
    # knit panel in two parts around the opening
    B('knit',(13,20,35.2),(10,330,7.6),'knit',2.4)
    B('knitL',(13,-58,19),(11,98,25),'knit',3);B('knitR',(13,122,19),(11,92,25),'knit',3);B('under',(6,20,3),(26,330,8),'pad',3)
    # bin
    for c,s in(((-2,33,8.2),(30,82,1.5)),((-2,33,30.6),(30,82,1.5)),((-16,33,19),(1.5,82,24)),((-2,-7.2,19),(30,1.5,24)),((-2,73.5,19),(30,1.5,24))):B('bin',c,s,'flock',.4)
    B('binlip',(18.2,33,30.9),(1.6,82,1.3),'metal',.4)
    for y in(-7.9,74.1):B('binlip',(18.2,y,19.5),(1.6,1.3,23.5),'metal',.4)
    B('manual',(2,20,13),(21,38,5),'paper',.7,(0,-5,7));B('manualcover',(2.2,20,15.9),(21.6,38.6,.7),'green',.3,(0,-5,7));B('pouch',(1,55,14),(18,24,8),'orange',3.4,(4,0,-8))
    # the door, hanging open and sitting crooked on its hinge
    bpy.ops.object.empty_add(location=(19*U,33*U,7.5*U));e=bpy.context.object
    D=[B('door',(4,0,12.5),(5.5,80,24),'knit',2.6),B('doorin',(.6,0,12.5),(2.2,72,18),'flock',1),B('latch',(1.2,0,22.2),(3,11,2.2),'metal',.6),B('pull',(7,0,21.5),(1.6,15,2.6),'metal',.8)]
    for y in(-31,31):D.append(B('arm',(-3,y,11),(10,1.2,2.4),'metal',.5,(0,-28,0)))
    for o in D:o.parent=e
    e.rotation_euler=(math.radians(-7.5),math.radians(36),math.radians(-2.5))
    # screen on the left, door card on the right, seat in front
    B('screen',(29,-92,66),(4,86,46),'black',2.4,(0,-9,0));B('screenon',(31.2,-92,66.3),(.5,80,40),'screen',1,(0,-9,0));B('stalk',(16,-92,52),(14,30,10),'pad',3)
    B('card',(60,150,34),(150,12,62),'pad',5);B('cardknit',(66,143.2,30),(118,4,26),'knit',2);B('arm',(74,138,42),(86,15,7),'pad',3);B('pullcup',(62,134.5,46.4),(26,6,1.4),'metal',.5)
    B('cowl',(-58,20,62),(60,330,4),'dark',2)
    rbox('pillar',(-30,140,104),(9,12,110),M['pad'],4,(0,-38,0))
    B('floor',(60,20,-62),(260,330,4),'dark',1);B('kick',(-20,20,-24),(6,330,60),'dark',2);B('seat',(132,33,-26),(70,84,24),'seat',11);B('seatbolL',(132,-5,-18),(70,13,20),'seat',6);B('seatbolR',(132,71,-18),(70,13,20),'seat',6)
def tube(name,pts,r,mat):
    c=bpy.data.curves.new(name,'CURVE');c.dimensions='3D';c.bevel_depth=r*U;c.bevel_resolution=4;s=c.splines.new('POLY');s.points.add(len(pts)-1)
    for q,(x,Y,y) in zip(s.points,pts):q.co=(*P3(x,y,Y),1)
    o=bpy.data.objects.new(name,c);bpy.context.collection.objects.link(o);bpy.context.view_layer.objects.active=o;o.select_set(True);bpy.ops.object.convert(target='MESH');o=bpy.context.object;o.name=name;o.data.materials.append(mat);o.select_set(False)
    for p in o.data.polygons:p.use_smooth=True
    return o
def cyl(name,c,r,l,axis,mat,bev=1):
    rot={'x':(0,90,0),'y':(90,0,0),'z':(0,0,0)}[axis];bpy.ops.mesh.primitive_cylinder_add(radius=r*U,depth=l*U,vertices=72,location=P3(c[0],c[2],c[1]),rotation=[math.radians(a) for a in rot]);o=bpy.context.object;o.name=name;o.data.materials.append(mat);m=o.modifiers.new('b','BEVEL');m.width=bev*U;m.segments=3;m.angle_limit=.6
    for p in o.data.polygons:p.use_smooth=True
    m=o.modifiers.new('n','WEIGHTED_NORMAL');return o
def inside(M,door=False):
    """What sits under the skin: a simplified layout, not a copy of Rivian's parts."""
    b=lambda n,c,s,m,r=2,rot=(0,0,0):rbox(n,(c[0],c[1],Z0-c[2]),s,M[m],r,rot)
    b('tray',(313,0,256),(292,222,9),'motor',3)
    for i in range(9):
        for Y in(-78,-26,26,78):b('cell',(187+i*31.5,Y,246.5),(29,49,10),'battery',1.6)
    for Y in(-112,112):b('rail',(313,Y,250),(300,8,15),'motor',2)
    b('crash',(60,0,222),(9,170,12),'motor',2);b('crashr',(596,0,222),(8,170,12),'motor',2)
    for cx,sg in((101.4,1),(526.6,-1)):
        cyl('motor',(cx+sg*12,0,232),22,74,'y',M['motor'],3)
        for k in range(7):cyl('fin',(cx+sg*12,-27+k*9,232),23.4,2.4,'y',M['battery'],.5)
        b('gear',(cx+2,-46,240),(40,22,36),'motor',7);b('inverter',(cx+sg*12,8,205),(44,58,14),'battery',3)
        for s in(-1,1):
            cyl('shaft',(cx,s*78,247),3.2,60,'y',M['steelx']);cyl('boot',(cx,s*60,247),7,12,'y',M['motor'],2);cyl('boot',(cx,s*94,247),7,12,'y',M['motor'],2)
            tube('arm',[(cx-26,s*46,262),(cx,s*104,262),(cx+26,s*46,262)],3.4,M['steelx']);tube('arm',[(cx-20,s*52,216),(cx,s*100,214),(cx+20,s*52,216)],2.8,M['steelx'])
            top,bot=(cx+8*sg,s*84,158),(cx+2*sg,s*98,250);a=np.linspace(0,1,150);tube('coil',[(bot[0]+(top[0]-bot[0])*(.22+.72*t)+9.5*math.cos(t*44),bot[1]+(top[1]-bot[1])*(.22+.72*t)+9.5*math.sin(t*44),bot[2]+(top[2]-bot[2])*(.22+.72*t)) for t in a],1.9,M['coil']);tube('damper',[bot,top],4,M['steelx']);tube('mount',[(top[0]-10,top[1],top[2]),(top[0]+10,top[1],top[2])],4.5,M['motor'])
        b('subframe',(cx-22,0,258),(9,120,8),'steelx',2);b('subframe',(cx+22,0,258),(9,120,8),'steelx',2)
    for s in(-1,1):tube('hv',[(160,s*18,244),(140,s*18,236),(124,s*16,214),(112,s*14,206)],2.2,M['coil']);tube('hv',[(462,s*18,244),(486,s*18,236),(502,s*16,214),(516,s*14,206)],2.2,M['coil'])
    b('frunk',(104,0,172),(92,120,44),'motorl',9);b('hvac',(192,0,172),(30,120,34),'motorl',6)
    if door:
        for x,lean in((246,0),(322,2)):
            b('track',(x,-117,183),(6.5,3,84),'steelx',1);b('tracklip',(x-3.2,-118.6,183),(1,2,84),'steelx',.3);b('tracklip',(x+3.2,-118.6,183),(1,2,84),'steelx',.3)
            for y in(143,223):cyl('pulley',(x,-119,y),4.6,3,'y',M['motor'],.6)
        cyl('wmotor',(286,-116,202),11,9,'y',M['motor'],1.5);cyl('wmotorcap',(286,-121,202),6,3,'y',M['coil'],.8);b('wmotorbox',(300,-116,202),(22,7,10),'motor',2.5)
        for A,B in(((246,143),(322,223)),((246,223),(286,210)),((322,143),(290,194)),((246,145),(246,221)),((322,145),(322,221))):tube('cable',[(A[0],-121,A[1]),(B[0],-121,B[1])],.75,M['coil'])
        b('clamp',(322,-121,161),(13,4,9),'coil',1.2);b('clampoff',(246,-121,176),(13,4,9),'coil',1.2)
        tube('beam',[(212,-124,196),(350,-124,222)],3.6,M['motorl']);cyl('speaker',(222,-120,214),12.5,5,'y',M['motor'],1.2);cyl('cone',(222,-123,214),8,2,'y',M['battery'],.8)
        b('inner',(277,-110,182),(150,2,92),'motorl',4);b('innerr',(418,-110,182),(122,2,92),'motorl',4);b('latch',(348,-120,166),(8,6,18),'motor',1.5)
