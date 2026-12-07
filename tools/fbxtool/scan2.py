import sys; sys.path.insert(0,'.')
from fbxread import read
import numpy as np
A='/mnt/user-data/attachments/42322a79-fbd7-57a7-b2a9-5b5eb589fe34/'
top=read(A+'d9c8bb85-Falling_To_Roll.fbx'); T={n.name:n for n in top}; obj=T['Objects']
byid={k.props[0]:k for k in obj.kids if k.props and isinstance(k.props[0],int)}
conns=[(c.props[0],c.props[1],c.props[2],c.props[3] if len(c.props)>3 else None) for c in T['Connections'].kids]
name=lambda n:n.props[1].split('\x00')[0]
# clusters
cl=[k for k in obj.kids if k.name=='Deformer' and k.props[2]=='Cluster']
print(len(cl)); c=cl[0]
print(name(c),[k.name for k in c.kids])
tl=c.get('TransformLink').props[0].reshape(4,4).T; tr=c.get('Transform').props[0].reshape(4,4).T
np.set_printoptions(precision=3,suppress=True)
print(tl); print(tr)
# which bone connected
for a,b,t,p in conns:
    if b==c.props[0] or a==c.props[0]: print(a,b,t,p,byid.get(a) and byid[a].name, byid.get(b) and byid[b].name)
