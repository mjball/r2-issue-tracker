import numpy as np,cv2,OpenEXR,json,os
H=os.path.dirname(os.path.abspath(__file__))+'/'
def load(name):
    c=H+name+'.npz'
    if os.path.exists(c) and os.path.getmtime(c)>os.path.getmtime(H+name+'.exr'): return dict(np.load(c))
    ch={(k if k.count('.')>1 or p.name() in k else (p.name() or '')+'.'+k):v for p in OpenEXR.File(H+name+'.exr',separate_channels=True).parts for k,v in p.channels.items()}
    def g(p,ks='RGB'):
        o=[]
        for k in ks:
            n=[c for c in ch if c.endswith('.'+p+'.'+k)];o.append(np.asarray(ch[n[0]].pixels,dtype=np.float32))
        return np.stack(o,-1) if len(o)>1 else o[0]
    first=lambda *a:next(x for x in a if any(('.'+x+'.') in c for c in ch))
    P=lambda *a:first(*a)
    d=dict(rgb=g('Combined'),alpha=g('Combined','A'),alb=g(P('Diffuse Color','DiffCol')),irr=g(P('Diffuse Direct','DiffDir'))+g(P('Diffuse Indirect','DiffInd')),dir=g(P('Diffuse Direct','DiffDir')),gl=g(P('Glossy Direct','GlossDir'))+g(P('Glossy Indirect','GlossInd')),n=g('Normal','XYZ'),p=g('Position','XYZ'),z=g(P('Depth'),'Z') if any('.Depth.Z' in c for c in ch) else g('Depth','V'),ao=g(P('Ambient Occlusion','AO'))[...,0],obj=g(P('Object Index','IndexOB'),[c.split('.')[-1] for c in ch if 'Object Index' in c or 'IndexOB' in c][0]),mat=g(P('Material Index','IndexMA'),[c.split('.')[-1] for c in ch if 'Material Index' in c or 'IndexMA' in c][0]))
    for k in('irr','dir','gl','rgb'): # light noise clean-up that keeps edges
        a=np.clip(d[k],0,6).astype(np.float32);a=cv2.bilateralFilter(a,7,.25,2.2);d[k]=cv2.bilateralFilter(a,7,.15,2.2)
    d['ao']=cv2.bilateralFilter(d['ao'].astype(np.float32),9,.3,3)
    return d
def meta(name):
    j=json.load(open(H+name+'.json'));return {k:{int(a):b.split('.')[0] for a,b in v.items()} for k,v in j.items()}
def mask(d,m,kind,*names):
    ids=[k for k,v in m[kind].items() if v in names];return np.isin(np.round(d['obj' if kind=='obj' else 'mat']).astype(int),ids)
lum=lambda a:a@np.array([.2126,.7152,.0722],np.float32)
sm=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
blur=lambda a,s:cv2.GaussianBlur(a.astype(np.float32),(0,0),s)
def hexc(h): h=h.lstrip('#');return np.array([int(h[i:i+2],16) for i in(0,2,4)],np.float32)/255
def fbm(h,w,scale,oct=5,seed=0,asp=1.):
    r=np.random.RandomState(seed);o=np.zeros((h,w),np.float32);a=1;t=0
    for i in range(oct):
        gh=max(2,int(h/scale*2**i)+2);gw=max(2,int(w/scale*asp*2**i)+2)
        o+=a*cv2.resize(r.rand(gh,gw).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC);t+=a;a*=.5
    return o/t
def edges(d):
    """Line strengths: outer contour, object edges, and the finer creases and color changes."""
    def jump(a,t):
        gx=np.abs(a[:,1:]-a[:,:-1]);gy=np.abs(a[1:]-a[:-1])
        if a.ndim==3:gx=gx.sum(2);gy=gy.sum(2)
        e=np.zeros(a.shape[:2],np.float32);e[:,1:]=np.maximum(e[:,1:],gx>t);e[1:]=np.maximum(e[1:],gy>t);return e
    o=jump(np.round(d['obj']),.5);z=np.minimum(d['z'],1e3)
    # depth breaks, allowing for surfaces that tilt away
    lap=np.abs(cv2.Laplacian(z.astype(np.float32),cv2.CV_32F,ksize=1));dz=(lap>.018*1.0).astype(np.float32)
    n=cv2.medianBlur(d['n'].astype(np.float32),3);gx=cv2.Sobel(n,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(n,cv2.CV_32F,0,1,ksize=3)/8;cr=np.sqrt((gx**2+gy**2).sum(2))
    a=np.sqrt(np.clip(d['alb'],0,1));gx=cv2.Sobel(a,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(a,cv2.CV_32F,0,1,ksize=3)/8;ca=np.sqrt((gx**2+gy**2).sum(2))
    return dict(obj=o,depth=dz,crease=cr,color=ca)
def save(name,a,q=92):
    a=(np.clip(a,0,1)*255+.5).astype(np.uint8);cv2.imwrite(name,cv2.cvtColor(a,cv2.COLOR_RGB2BGR),[cv2.IMWRITE_WEBP_QUALITY,q] if name.endswith('webp') else [])
def paper(h,w,col,amt=.03,seed=1,scale=1):
    f=blur(np.random.RandomState(seed).randn(h,w),.8*scale);f/=f.std();g=fbm(h,w,340*scale,5,seed)-.5
    return np.clip(hexc(col)*(1+amt*.45*f[...,None]+amt*2.2*g[...,None]),0,1)
CAMS=dict(car=((326,184,0),25,7,26,98),win=((272,122,-120),14,8,7.2,104),paint=((562,163,-132),-16,7,6.4,100))
def project(name,pts,w,h):
    """Where points on the car (side-view x, y, and depth across the car) land in the picture."""
    at,az,el,dist,lens=CAMS[name];P=lambda q:np.array([q[0]*.01,q[2]*.01,(306.5-q[1])*.01]);a,e=np.radians(az),np.radians(el);d=np.array([-np.sin(a)*np.cos(e),-np.cos(a)*np.cos(e),np.sin(e)]);C=P(at)+d*dist;f=-d;r=np.cross(f,[0,0,1]);r/=np.linalg.norm(r);u=np.cross(r,f);o=[]
    for q in pts:
        v=P(q)-C;z=v@f;s=lens/36*w;o.append((w/2+v@r/z*s,h/2-v@u/z*s))
    return np.array(o)
def window(d,m):
    """The front window in the dropped-glass picture: the open gap, and the loose glass."""
    from paths import get,polys
    h,w=d['alpha'].shape;p=min((q for s in get('pane') for q in polys(s)),key=lambda q:q[:,0].mean());Y=-np.interp(p[:,1],[68,100,126,137],[104,116.2,125.6,132])+2
    k=np.zeros((h,w),np.uint8);cv2.fillPoly(k,[np.int32(project('win',np.c_[p,Y],w,h))],1);k=cv2.erode(k,np.ones((9,9)))>0;lo=mask(d,m,'obj','loose','looseedge');mir=mask(d,m,'mat','mirror','mirrorglass')|mask(d,m,'obj','mirrorarm','frame')
    gap=k&~lo&~mir;gap=cv2.morphologyEx(gap.astype(np.uint8),cv2.MORPH_OPEN,np.ones((7,7)))>0;e=cv2.morphologyEx((lo&k).astype(np.uint8),cv2.MORPH_GRADIENT,np.ones((5,5)))>0;return gap,lo&~mir,e&~mir
def horizon(d,m):
    """Stray pixels where the empty floor meets the sky, well away from the car."""
    g=mask(d,m,'obj','ground');bg=d['alpha']<.5;K=np.ones((11,11),np.uint8);o=cv2.morphologyEx((~g&~bg).astype(np.uint8),cv2.MORPH_OPEN,np.ones((5,5),np.uint8));near=cv2.dilate(o,K)>0
    return (cv2.dilate((d['alpha']<.98).astype(np.uint8),K)>0)&(cv2.dilate(((d['alpha']>.02)).astype(np.uint8),K)>0)&~near
