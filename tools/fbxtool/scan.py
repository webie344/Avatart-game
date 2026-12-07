import sys; sys.path.insert(0,'.')
from fbxread import read
import numpy as np
A='/mnt/user-data/attachments/42322a79-fbd7-57a7-b2a9-5b5eb589fe34/'
top=read(A+'d9c8bb85-Falling_To_Roll.fbx')
T={n.name:n for n in top}; print(list(T))
gs=T['GlobalSettings']; 
for p in gs.get('Properties70').kids:
    if p.props[0] in('UpAxis','FrontAxis','CoordAxis','UnitScaleFactor','TimeMode','CustomFrameRate','TimeSpanStop'): print(p.props[0],p.props[4:])
obj=T['Objects']
models=[k for k in obj.kids if k.name=='Model']
for m in models[:4]+models[-8:]:
    print(m.props[1].split('\x00')[0],m.props[2],[ (p.props[0],p.props[4:]) for p in m.get('Properties70').kids if p.props[0] in('Lcl Translation','Lcl Rotation','Lcl Scaling','PreRotation','RotationOrder','PostRotation')])
