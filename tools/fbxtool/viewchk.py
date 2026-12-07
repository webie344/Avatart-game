import sys; sys.path.insert(0,'.')
from meshx import *
import json
path=sys.argv[1]; frames=[int(x) for x in sys.argv[2:]]
S,B,idx,names,par,world,loc,pre=build(path); ms=meshes(S,idx); an=anim(S,B,idx,names,par,loc,pre); nb=len(B)
inv=[np.linalg.inv(w) for w in world]
def pose(f):
    Wc=[None]*nb
    for k in range(nb):
        L=loc[k].copy()
        if k in an['rot']:
            q=an['rot'][k][f]; x,y,z,w=q
            R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); L[:3,:3]=R
        if k in an['pos']: L[:3,3]=an['pos'][k][f]
        Wc[k]=Wc[par[k]]@L if par[k]>=0 else L
    return [Wc[k]@inv[k] for k in range(nb)]
cols={'Shoes':(.8,.15,.15),'Tops':(.75,.1,.1),'Bottoms':(.12,.12,.14),'Hair':(.08,.06,.05),'Body':(.72,.5,.38),'Eyelashes':(0,0,0),'Eyes':(.9,.9,.9)}
out=[]
for f in frames:
    M=pose(f) if f>=0 else [np.eye(4)]*nb; tris=[]
    for m in ms:
        P=np.zeros((len(m['pos']),3))
        for q in range(4):
            w=m['sw'][:,q]; Mq=np.array([M[b] for b in m['si'][:,q]]); h=np.concatenate([m['pos'],np.ones((len(P),1))],1)
            P+=w[:,None]*np.einsum('nij,nj->ni',Mq,h)[:,:3]
        ix=m['idx'].reshape(-1,3); c=cols[m['name']]
        for t in ix: tris.append([*P[t[0]],*P[t[1]],*P[t[2]],*c])
    out.append({'name':f'f{f}','tris':tris})
json.dump(out,open('/tmp/claude-0/t/dump.json','w'))
print(an['n'],'frames')
