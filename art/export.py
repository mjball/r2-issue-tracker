# Turn the finished engravings into the site's pictures, and write the callout positions into plates.js.
import cv2,json,os,re,sys
OUT='../site/art/';os.makedirs(OUT,exist_ok=True);P='../site/plates.js'
CROP=dict(car=(240,90,2080,1090))
def put(n,ph=False):
    p=f'out/engrave_{n}.png'
    if not os.path.exists(p):
        if not ph:print('missing',n);return
        p='out/engrave_win.png'
    i=cv2.imread(p)
    if n in CROP:a,b,c,d=CROP[n];i=i[b:d,a:c]
    for s,w in(('',1600 if n in CROP else 1280),('-s',640)):
        j=cv2.resize(i,(w,round(i.shape[0]*w/i.shape[1])),interpolation=cv2.INTER_AREA);cv2.imwrite(OUT+n+s+'.webp',j,[cv2.IMWRITE_WEBP_QUALITY,72 if s else 70])
t=open(P).read();L=re.findall(r"art: '(\w+)'",t)
for n in L+['car','side']:put(n,'ph' in sys.argv)
for n in L:
    f=f'calls_{n}.json'
    if os.path.exists(f):
        c='['+', '.join("[%g, %g, '%s', '%s']"%tuple(x) for x in json.load(open(f)))+']';t=re.sub(r"(art: '%s', call: )\[.*?\](?=, spot)"%n,lambda m:m[1]+c,t)
    elif 'ph' in sys.argv:print('no calls',n)
open(P,'w').write(t)
