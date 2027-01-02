import re,numpy as np
from svgelements import Path
src=open(__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/car-source.js').read()
def get(cls):
    return [p for c,p in re.findall(r'<path class="(\w+)" d="([^"]+)"',src[:src.index('class="mark"')]) if c==cls]
def polys(d,step=1.0):
    out=[]
    for sub in Path(d).as_subpaths():
        pts=[]
        for s in Path(sub):
            n=type(s).__name__
            if n in('Move',):continue
            L=max(1,int(s.length(error=1e-3)/step)) if s.start is not None and s.end is not None else 1
            for i in range(L):
                p=s.point(i/L);pts.append((p.x,p.y))
        out.append(np.array(pts))
    return out
