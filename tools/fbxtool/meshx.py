import sys; sys.path.insert(0,'.')
from conv import *
def meshes(S,idx):
    out=[]
    for mid,m in S.models.items():
        if m.props[2]!='Mesh': continue
        geo=None
        for a,b,t,p in S.conn:
            if b==mid and a in S.byid and S.byid[a].name=='Geometry': geo=S.byid[a]
        V=geo.get('Vertices').props[0].reshape(-1,3)*0.005; PI=geo.get('PolygonVertexIndex').props[0]
        end=PI<0; vi=np.where(end,~PI,PI)
        # triangulate fans
        tris=[];start=0
        for e in np.nonzero(end)[0]:
            n=e-start+1
            for k in range(1,n-1): tris.append((start,start+k,start+k+1))
            start=e+1
        tris=np.array(tris)  # indices into polyvertex array
        ln=geo.get('LayerElementNormal'); N=ln.get('Normals').props[0].reshape(-1,3)
        if ln.get('MappingInformationType').props[0]=='ByPolygonVertex':
            nrm=N if ln.get('ReferenceInformationType').props[0]=='Direct' else N[ln.get('NormalsIndex').props[0]]
        else: nrm=N[vi]
        lu=geo.get('LayerElementUV'); UV=lu.get('UV').props[0].reshape(-1,2); ui=lu.get('UVIndex').props[0] if lu.get('UVIndex') else None
        uv=UV[ui] if ui is not None else UV[vi]
        key=np.concatenate([vi[:,None],np.round(uv*4096).astype(np.int64),np.round(nrm*60).astype(np.int64)],1)
        _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1)
        pos=V[vi[first]]; nn=nrm[first]; uu=uv[first]; ind=inv[tris].reshape(-1)
        # skin weights per original vertex
        W=[[] for _ in range(len(V))]
        skin=None
        for a,b,t,p in S.conn:
            if b==geo.props[0] and a in S.byid and S.byid[a].name=='Deformer' and S.byid[a].props[2]=='Skin': skin=S.byid[a]
        if skin is not None:
            for a,b,t,p in S.conn:
                if b==skin.props[0] and a in S.byid and S.byid[a].props[2]=='Cluster':
                    cl=S.byid[a]; bone=None
                    for a2,b2,t2,p2 in S.conn:
                        if b2==a and a2 in idx: bone=idx[a2]
                    if bone is None or cl.get('Indexes') is None: continue
                    for i,w in zip(cl.get('Indexes').props[0],cl.get('Weights').props[0]): W[i].append((bone,float(w)))
        si=np.zeros((len(pos),4),np.uint8); sw=np.zeros((len(pos),4),np.float32)
        for k,v in enumerate(vi[first]):
            ws=sorted(W[v],key=lambda x:-x[1])[:4]; tot=sum(w for _,w in ws) or 1
            for q,(b,w) in enumerate(ws): si[k,q]=b; sw[k,q]=w/tot
        # material -> diffuse texture
        mat=None
        for a,b,t,p in S.conn:
            if b==mid and a in S.byid and S.byid[a].name=='Material': mat=a
        out.append(dict(name=nm(m),pos=pos.astype(np.float32),nrm=nn.astype(np.float32),uv=uu.astype(np.float32),idx=ind.astype(np.uint32),si=si,sw=sw,mat=mat))
    return out
def textures(S,mat):
    res={}
    for a,b,t,p in S.conn:
        if b==mat and a in S.byid and S.byid[a].name=='Texture': res[p]=a
    imgs={}
    for p,tid in res.items():
        vid=None
        for a,b,t,pp in S.conn:
            if b==tid and a in S.byid and S.byid[a].name=='Video': vid=S.byid[a]
        if vid is None: continue
        c=vid.get('Content'); data=c.props[0] if c and c.props else None
        if not data:
            fn=vid.get('RelativeFilename').props[0].split('/')[-1]
            for k in S.byid.values():
                if k.name=='Video' and k.get('Content') and k.get('Content').props and k.get('RelativeFilename').props[0].split('/')[-1]==fn: data=k.get('Content').props[0]
        if data: imgs[p]=data
    return imgs
if __name__=='__main__':
    S,B,idx,names,par,world,loc,pre=build(sys.argv[1]); ms=meshes(S,idx)
    for m in ms: print(m['name'],len(m['pos']),len(m['idx'])//3,m['pos'].min(0),m['pos'].max(0),list(textures(S,m['mat']).keys()))
