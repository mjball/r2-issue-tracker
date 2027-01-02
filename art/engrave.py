import sys;from lib import *
STUDIO=('glove','seats','airbag','steer','pedals','screen','vent')
U=.01
def coords(d,m,name):
    p=d['p'];x,y,z=p[...,0],p[...,1],p[...,2]
    if name=='glove': return z*1.0-x*1.0+.02*y, y+.35*z, y*.7+(z-x)*.7
    if name in STUDIO: return z*1.0+y*.55+.12*x, x+.3*z+.15*y, z-x*.9+y*.4
    if name=='motor' or name=='pack': return z*1.0+y*.5, x*.9+y*.6, z+y-.9*x
    v1=z+y*1.0; v2=x+.35*z; v3=z+y-.9*x
    g=mask(d,m,'obj','ground');v1=np.where(g,y,v1);v2=np.where(g,y*.9+x*.35,v2);v3=np.where(g,y-x*.35,v3)
    for cx in(1.014,5.266):
        w=mask(d,m,'obj','tyre','tyrering','rim','barrel','disc','hub')&(np.abs(x-cx)<.75);dx=x-cx;dz=z-.595;r=np.hypot(dx,dz);a=np.arctan2(dz,dx)
        v1=np.where(w,a*.6,v1);v2=np.where(w,r+y*.6,v2);v3=np.where(w,a*.6+r,v3)
    return v1,v2,v3
def ruling(v,cov,sp,wob):
    """Ruled lines that follow the surface. Extra lines fade in where the form opens up, so the spacing stays even on paper."""
    v=v.astype(np.float32);gx=cv2.Sobel(v,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(v,cv2.CV_32F,0,1,ksize=3)/8;g=np.hypot(gx,gy);ok=g<.2;g=np.where(ok,g,0);g=blur(g,4)/np.maximum(blur(ok.astype(np.float32),4),.05);g=np.maximum(g,1e-6)
    L=-np.log2(g*sp);l=np.floor(L);f=L-l;per=2.**-l;ph=v/per+wob
    def dist(a,b): t=np.abs((a-b)-np.round(a-b));return t*per/g
    # cov: how much of the paper the ink covers
    w=cov*sp/(1+f*0)*.5*2**(f)*.5
    d0=dist(ph,0);d1=dist(ph,.5);w0=w*(1.0);w1=w*sm(.25,1.,f)
    a=np.maximum(np.clip(w0-d0+.5,0,1),np.clip(w1-d1+.5,0,1)*(w1>.12));return a*ok
def engrave(name,sp=None,tint=True,crop=None,out=None):
    d=load(name);m=meta(name);h,w=d['alpha'].shape;sp=sp or (5.0 if name in('car','side') else 7.2)
    g=mask(d,m,'obj','ground');bg=(d['alpha']<.5);alb=d['alb'];body=~g&~bg
    # tone: light on the form, the color's own darkness, then reflections
    irr=lum(d['irr']);ref=np.percentile(irr[body],92);t=np.clip(irr/ref,0,1.25)
    own=np.power(np.clip(lum(alb),.0,1)/.45,.44);own=np.clip(own,.0,1);glass=mask(d,m,'mat','glass','mirrorglass','rearglass')
    gl=np.clip(lum(d['gl'])*np.where(glass,.10,.034)*6,0,.5)
    T=np.power(t,.75)*(.16+.84*own)+gl
    T=np.where(d['ao']<.999,T*(.55+.45*np.power(np.clip(d['ao'],0,1),.8)),T)
    if name not in STUDIO:
        gi=irr/np.percentile(irr[g],85) if g.any() else irr;yy=d['p'];far=np.hypot(yy[...,0]-3.2,(yy[...,1])*1.2);T=np.where(g,1-.95*(1-np.clip(gi*1.06,0,1)),T)
        T=np.where(g,1-np.clip((1-T)-.12,0,1)*1.12*sm(5.2,3.2,far),T)
    T=np.where(bg,1,T);T=np.clip(T,0,1);T=.75*T+.25*blur(T,1.2)
    met=mask(d,m,'mat','steel','metal');T=np.where(met,np.clip(.12+1.02*np.power(np.clip(blur(lum(d['rgb']),1)/.85,0,1),.6),0,1),T) # bare metal is all reflection
    T=np.where(mask(d,m,'obj','void','bay','recess'),np.minimum(T*.25,.06),T)
    if name in STUDIO and name!='glove':
        for k_,f_ in(('plastic',.62),('pad',.6),('mat',.55),('black',.3),('carpet',.9)):T=np.where(mask(d,m,'mat',k_)&~mask(d,m,'obj','wall','console','sidewall'),T*f_,T)
        T=np.clip(T,.02,1)
    pale=mask(d,m,'mat','mark');T=np.where(pale,1,T);T=np.where(mask(d,m,'mat','glow'),np.maximum(T,.9),T);T=np.where(mask(d,m,'mat','primer'),np.maximum(T,.86),T)
    T=np.where(mask(d,m,'mat','lamp'),np.maximum(T,.965),T);T=np.where(mask(d,m,'obj','lampframe','lampwell','noseband','hookwell','tailband','deadbit'),T*.45,T) # lit lamps are bare paper, their housings near black
    trim=mask(d,m,'mat','body')&(lum(alb)<.03)&(np.abs(alb[...,0]-alb[...,1])<.004);T=np.where(trim,T*.62-.05,T);T=np.clip(T,0,1)
    if name=='win':
        gap,lo,ed=window(d,m);T=np.where(gap,np.clip(T*.30,0,.22),T);xx=np.mgrid[0:h,0:w][1]+np.mgrid[0:h,0:w][0]*.55;T=np.where(lo,np.clip(.66+.20*T+.16*(np.sin(xx/46.)>.72),0,.97),T);body=body|gap;g=g&~gap
    v1,v2,v3=coords(d,m,name);wob=(fbm(h,w,90,3,4)-.5)*.35
    jit=1+.35*(fbm(h,w,26,3,8)-.5)
    a=ruling(v1,np.clip((.97-T)*1.02,0,.80)*jit,sp,wob);b=ruling(v2,np.clip((.60-T)*1.25,0,.66)*jit,sp,wob);c=ruling(v3,np.clip((.30-T)*1.9,0,.60),sp,wob)
    ink=1-(1-a)*(1-b)*(1-c);ink=np.where(bg|(g&(T>.93)),0,ink);ink=np.where(g,np.minimum(ink,np.maximum(a,c*.9)),ink)
    for a_,b_ in(('proud','body'),):
        i_=[k for k,v in m['obj'].items() if v==b_]
        if i_ and mask(d,m,'obj',a_).any():d['obj']=np.where(mask(d,m,'obj',a_),i_[0],d['obj']);sk=cv2.dilate(mask(d,m,'mat','body').astype(np.uint8),np.ones((3,3)))
    scr=blur(mask(d,m,'obj','scratch','glassmark','gouge').astype(np.float32),.9);scr=sm(.15,.5,scr)
    e=edges(d);solid=body|False
    near=cv2.dilate(solid.astype(np.uint8),np.ones((3,3)))>0
    obj=e['obj']*near;sil=np.zeros((h,w),np.float32);s=body.astype(np.uint8);sil=(cv2.dilate(s,np.ones((3,3)))-s).astype(np.float32)
    press=.55+.9*fbm(h,w,70,3,12) # the hand leans in and lets up
    shade=1.25-.75*blur(T,6)
    k=h/1200
    sil*=1-cv2.dilate(bg.astype(np.uint8),np.ones((3,3)))*0;L=np.clip(blur(sil,1.5*k)*3.4*press*shade*1.25,0,1)
    L=np.maximum(L,np.clip(blur(obj,1.0*k)*2.5*press*shade,0,1)*near)
    L=np.maximum(L,np.clip((blur(e['depth'],.8*k)*1.7-.35)*press,0,1)*body)
    L=np.maximum(L,sm(.035,.16,blur(e['color'],.7))*.95*body*~glass);L=np.maximum(L,sm(.10,.32,blur(e['crease'],.7))*.8*body)
    ink=1-(1-ink)*(1-L)
    ink*=(body|(blur(((g)&(T<.93)).astype(np.float32),4)>.25)|(cv2.dilate(cv2.morphologyEx(body.astype(np.uint8),cv2.MORPH_OPEN,np.ones((7,7))),np.ones((11,11)))>0))
    if name=='car':ink=np.where(mask(d,m,'obj','halo','lightbar'),0,ink) # too small for outlines on both sides
    ink=sm(.28,.72,blur(ink,.55)+.10*(fbm(h,w,5,2,3)-.5)) # ink spread on damp paper
    P=paper(h,w,'#f4ecd9',.028,2)
    img=P.copy()
    if tint: # hand coloring: thin washes that pool at their edges and miss the lines a little
        def shift(a,dx,dy):return cv2.warpAffine(a.astype(np.float32),np.float32([[1,0,dx],[0,1,dy]]),(w,h))
        wa=fbm(h,w,300,5,31);wob2=(fbm(h,w,60,3,77)-.5)
        def wash(mk,col,den=1.,dx=2,dy=1.5):
            nonlocal img
            mk=shift(mk.astype(np.float32),dx,dy);q=blur(mk,2.6)+wob2*.5*(blur(mk,6)*(1-blur(mk,6))*4);q=sm(.42,.58,q);edge=np.clip(q-blur(q,7),0,1)
            dn=q*(.62+.55*(wa-.25)+.8*edge)*den*(.60+.55*(1-T));dn=np.clip(dn,0,1)[...,None];img=img*(1-dn*(1-hexc(col)))
        ar,ag,ab=[alb[...,i] for i in range(3)];bodyp=mask(d,m,'mat','body','mirror','vcol')
        green=bodyp&(ag<9)&(ag>ar*1.12)&(ag>ab*1.3)&(ag>.022);wash(green,'#6d8f4e',1.0);wash(green&(blur(T,7)<.45),'#3f6b52',.6,3,2)
        wash((body&(ar>.3)&(ag<.1))|mask(d,m,'mat','tailred'),'#d2452f',1.05);wash(body&(ar>.45)&(ag>.1)&(ag<.35)&(ab<.1),'#e2912f',1.05)
        wash(glass|(bodyp&(ab>ar*1.15)&(ab<.06)),'#9dbcc0',.75)
        for k_,c_,q_ in(('mud','#9a7046',1.),('water','#a9cdd6',.8),('brass','#dfae4e',1.05),('red','#c8452f',1.),('leather','#d8c6a2',.85),('glow','#eda93c',1.1),('wood','#c98f4e',1.05),('knit','#d9cdb0',.8),('screen','#8fb3c0',.9),('coil','#dd7a33',1.),('carpet','#cdb78d',.8),('mat','#8f9fa3',.8)):
            mk=mask(d,m,'mat',k_)
            if mk.any() and name!='glove':wash(mk,c_,q_)
        if name=='pack':wash(mask(d,m,'obj','cell'),'#e2b65c',1.05)
        if name=='motor':wash(mask(d,m,'obj','motor','fin','gear','inverter'),'#a9bfbd',1.)
        if name=='wrong':wash(bodyp&(ar>.2)&(ar<.6)&(ag<.12),'#c8452f',1.05)
        if name=='paint':wash(bodyp&(ar>ag*1.15)&(ar<.2),'#8a5a34',1.1);wash(bodyp&(ar>.2)&(ar<.5)&(ag>.15),'#e6c98f',.9)
        if name=='glove':wash(mask(d,m,'mat','wood'),'#c98f4e',1.05);wash(mask(d,m,'mat','knit'),'#d9cdb0',.9);wash(mask(d,m,'mat','green'),'#6d8f4e',1.);wash(mask(d,m,'mat','screen'),'#8fb3c0',.9)
        if g.any(): wash(g&(T<.8),'#c9b48c',.7,0,0)
    if name=='win':ek=blur(ed.astype(np.float32),1.2)[...,None];ink=ink*(1-.9*ek[...,0]);ink=np.maximum(ink,np.clip(blur((blur(ed.astype(np.float32),2.6)>.10).astype(np.float32)-(blur(ed.astype(np.float32),2)>.45),.7),0,1)*(lo|gap))
    ink=np.where(horizon(d,m),0,ink);ink=ink*(1-np.clip(blur(scr,1.4)*2.2,0,1));img=img*(1-.95*scr[...,None])+hexc('#fbf6e8')*.95*scr[...,None]
    ic=hexc('#2a211a')*np.ones(3,np.float32);ink=ink*(.93+.10*(fbm(h,w,8,2,6)))
    img=img*(1-ink[...,None])+ic*ink[...,None]
    save(out or f'out/engrave_{name}.png',img);return img
if __name__=='__main__':
    os.makedirs('out',exist_ok=True)
    for n in sys.argv[1:]: engrave(n)
