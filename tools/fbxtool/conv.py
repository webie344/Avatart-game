import sys,os,json,io,struct,math
sys.path.insert(0,'.')
import numpy as np
from fbxread import read
from PIL import Image
def nm(n): return n.props[1].split('\x00')[0]
def euler_xyz(r):  # degrees, R = Rz*Ry*Rx
    x,y,z=np.radians(r)
    cx,sx,cy,sy,cz,sz=math.cos(x),math.sin(x),math.cos(y),math.sin(y),math.cos(z),math.sin(z)
    Rx=np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]]);Ry=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]);Rz=np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
    return Rz@Ry@Rx
def m2q(R):
    t=R[0,0]+R[1,1]+R[2,2]
    if t>0: s=math.sqrt(t+1)*2; q=[(R[2,1]-R[1,2])/s,(R[0,2]-R[2,0])/s,(R[1,0]-R[0,1])/s,s/4]
    elif R[0,0]>R[1,1] and R[0,0]>R[2,2]: s=math.sqrt(1+R[0,0]-R[1,1]-R[2,2])*2; q=[s/4,(R[0,1]+R[1,0])/s,(R[0,2]+R[2,0])/s,(R[2,1]-R[1,2])/s]
    elif R[1,1]>R[2,2]: s=math.sqrt(1+R[1,1]-R[0,0]-R[2,2])*2; q=[(R[0,1]+R[1,0])/s,s/4,(R[1,2]+R[2,1])/s,(R[0,2]-R[2,0])/s]
    else: s=math.sqrt(1+R[2,2]-R[0,0]-R[1,1])*2; q=[(R[0,2]+R[2,0])/s,(R[1,2]+R[2,1])/s,s/4,(R[1,0]-R[0,1])/s]
    q=np.array(q); return q/np.linalg.norm(q)
def qmul(a,b):
    x1,y1,z1,w1=a;x2,y2,z2,w2=b
    return np.array([w1*x2+x1*w2+y1*z2-z1*y2,w1*y2-x1*z2+y1*w2+z1*x2,w1*z2+x1*y2-y1*x2+z1*w2,w1*w2-x1*x2-y1*y2-z1*z2])
def props(n):
    d={}
    p=n.get('Properties70')
    if p:
        for k in p.kids: d[k.props[0]]=k.props[4:]
    return d
class Scene:
    def __init__(s,path):
        s.top={n.name:n for n in read(path)}; obj=s.top['Objects']
        s.byid={k.props[0]:k for k in obj.kids if k.props and isinstance(k.props[0],int)}
        s.conn=[(c.props[1],c.props[2],c.props[0],c.props[3] if len(c.props)>3 else None) for c in s.top['Connections'].kids]
        s.models={i:k for i,k in s.byid.items() if k.name=='Model'}
        s.parent={}; s.children={}
        for a,b,t,p in s.conn:
            if t=='OO' and False: pass
        for a,b,t,p in s.conn:
            if a in s.models and b in s.models: s.parent[a]=b
    def bones(s):
        ids=[i for i,m in s.models.items() if m.props[2]=='LimbNode']
        order=[]; seen=set()
        def add(i):
            if i in seen: return
            p=s.parent.get(i)
            if p in ids: add(p)
            seen.add(i); order.append(i)
        for i in ids: add(i)
        return order
def build(path):
    S=Scene(path); B=S.bones(); idx={i:k for k,i in enumerate(B)}; nb=len(B)
    names=[nm(S.models[i]).replace('mixamorig:','') for i in B]; par=[idx.get(S.parent.get(i),-1) for i in B]
    # bind world from clusters
    link={}
    for k in S.byid.values():
        if k.name=='Deformer' and k.props[2]=='Cluster':
            for a,b,t,p in S.conn:
                if b==k.props[0] and a in idx: link[a]=k.get('TransformLink').props[0].reshape(4,4).T.copy()
    world=[None]*nb; loc=[None]*nb; sc=0.005
    for k,i in enumerate(B):
        if i in link: W=link[i].copy(); W[:3,3]*=sc
        else:
            pr=props(S.models[i]); T=np.array(pr.get('Lcl Translation',[0,0,0])[:3])*sc; Rp=euler_xyz(pr.get('PreRotation',[0,0,0])[:3]); R=euler_xyz(pr.get('Lcl Rotation',[0,0,0])[:3])
            L=np.eye(4); L[:3,:3]=Rp@R; L[:3,3]=T; W=world[par[k]]@L
        world[k]=W
    for k in range(nb):
        L=np.linalg.inv(world[par[k]])@world[k] if par[k]>=0 else world[k].copy()
        loc[k]=L
    # prerotation per bone (needed to compose animated rotations)
    pre=[]
    for i in B:
        pr=props(S.models[i]); pre.append(m2q(euler_xyz(pr.get('PreRotation',[0,0,0])[:3])))
    return S,B,idx,names,par,world,loc,pre
def anim(S,B,idx,names,par,loc,pre):
    # curve nodes -> model prop
    cn={}
    for a,b,t,p in S.conn:
        n=S.byid.get(a)
        if n is not None and n.name=='AnimationCurveNode' and b in idx and p in('Lcl Rotation','Lcl Translation'): cn[(b,p)]=a
    curves={}
    for a,b,t,p in S.conn:
        n=S.byid.get(a)
        if n is not None and n.name=='AnimationCurve' and b in S.byid and S.byid[b].name=='AnimationCurveNode' and p in('d|X','d|Y','d|Z'):
            curves[(b,p)]=(n.get('KeyTime').props[0].astype(np.float64)/46186158000.0,n.get('KeyValueFloat').props[0].astype(np.float64))
    t0=1e9;t1=-1e9
    for tt,v in curves.values(): t0=min(t0,tt[0]);t1=max(t1,tt[-1])
    fps=30; N=int(round((t1-t0)*fps))+1; ts=t0+np.arange(N)/fps
    out={'fps':fps,'n':N,'rot':{},'pos':{}}
    for (mid,prop),nid in cn.items():
        node=S.byid[nid]; dflt=props(node)
        ax=[]
        for a in ('X','Y','Z'):
            c=curves.get((nid,'d|'+a))
            if c is None: ax.append(np.full(N,dflt.get('d|'+a,[0])[0]))
            else: ax.append(np.interp(ts,c[0],c[1]))
        arr=np.stack(ax,1); k=idx[mid]
        if prop=='Lcl Rotation':
            qs=np.zeros((N,4))
            for f in range(N):
                q=qmul(pre[k],m2q(euler_xyz(arr[f]))); qs[f]=q
            for f in range(1,N):
                if np.dot(qs[f],qs[f-1])<0: qs[f]=-qs[f]
            out['rot'][k]=qs
        else: out['pos'][k]=arr*0.005
    return out
if __name__=='__main__':
    S,B,idx,names,par,world,loc,pre=build(sys.argv[1]); print(len(B),names[:12])
    a=anim(S,B,idx,names,par,loc,pre); print(a['n'],len(a['rot']),len(a['pos']))
