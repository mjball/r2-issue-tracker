# Side-view textures: what each spot is made of, and the height of seams, grips and lights.
import re,numpy as np,resvg_py,base64,cv2
from paths import src
g=src[src.index('<g id="r2"'):src.index('<g class="mark"')]; g=re.sub(r'<use[^>]*>','',g); S=14
ID=dict(paint=(0,0,255),mirror=(0,0,255),shade=(0,0,255),lite=(0,0,255),roof=(0,255,0),clad=(0,128,0),under=(0,64,0),well=(0,64,0),windscreen=(255,0,0),sill=(0,160,0),amber=(255,160,0),pane=(255,0,0),lamp=(255,255,255),tail=(255,0,255))
def ren(body):
    svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 660 320" width="%d" height="%d">%s</svg>'%(660*S,320*S,body)
    b=bytes(resvg_py.svg_to_bytes(svg_string=svg));return cv2.cvtColor(cv2.imdecode(np.frombuffer(b,np.uint8),1),cv2.COLOR_BGR2RGB)
inner=g[g.index('>')+1:g.rindex('</g>')]
def sty(d): 
    def f(m):
        c=m[1]; return 'style="%s"'%d.get(c,'fill:none')
    return re.sub(r'class="(\w+)"',f,re.sub(r'</?g[^>]*>','',inner))
ids=ren('<rect width="660" height="320" fill="#808080"/>'+sty({k:'fill:rgb(%d,%d,%d)'%v for k,v in ID.items() if k not in('under','well','mirror','pane')}))
# snap every pixel to a pure material, then carry each material past the outline, so edges that wrap over the car keep it
from scipy.ndimage import distance_transform_edt as edt
cols=np.array(sorted(set(ID.values())));key=np.full(ids.shape[:2],-1)
for i,c in enumerate(cols): key[np.abs(ids.astype(int)-c).sum(2)<12]=i
ix=edt(key<0,return_indices=True,return_distances=False);key=key[ix[0],ix[1]];
yy,xx=np.mgrid[0:key.shape[0],0:key.shape[1]]/S;ci=[i for i,c in enumerate(cols) if tuple(c)==(0,128,0)][0];pi=[i for i,c in enumerate(cols) if tuple(c)==(0,0,255)][0]
key[(key==pi)&(((xx>600)&(yy>198))|((xx<36)&(yy>206))|((xx>165)&(xx<450)&(yy>233)))]=ci
ids=cv2.GaussianBlur(cols[key].astype(np.uint8),(0,0),.8)
# extra dark trim, so the edges that wrap over the car keep the right material
cv2.imwrite('ids.png',ids[:,:,::-1])
seam=ren('<rect width="660" height="320" fill="#000"/>'+sty({'seam':'fill:none;stroke:#fff;stroke-width:1.1'})+'')[:,:,0]/255.
grip=ren('<rect width="660" height="320" fill="#000"/>'+sty({'grip':'fill:#fff'}))[:,:,0]/255.
gripl=ren('<rect width="660" height="320" fill="#000"/>'+sty({'grip':'fill:none;stroke:#fff;stroke-width:.9'}))[:,:,0]/255.
lamp=ren('<rect width="660" height="320" fill="#000"/>'+sty({'lamp':'fill:#fff','tail':'fill:#fff'}))[:,:,0]/255.
b=lambda a,s:cv2.GaussianBlur(a,(0,0),s*S)
cl=(np.abs(ids.astype(int)-[0,128,0]).sum(2)<60).astype(float)
h=.5-.38*b(seam,.28)-.16*b(grip,.5)-.2*b(gripl,.18)-.12*b(lamp,.3)+.22*b(cl,.45)
cv2.imwrite('height.png',(np.clip(h,0,1)*65535).astype(np.uint16))
line=np.clip(seam+gripl,0,1);cv2.imwrite('line.png',(line*255).astype(np.uint8))
