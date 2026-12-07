import sys,os,json,io; sys.path.insert(0,'.')
from meshx import *
from PIL import Image
OUT='/home/claude/stonefire/assets/remy'; os.makedirs(OUT+'/clips',exist_ok=True)
A='/mnt/user-data/attachments/42322a79-fbd7-57a7-b2a9-5b5eb589fe34/'
def export_char(path):
    S,B,idx,names,par,world,loc,pre=build(path); ms=meshes(S,idx); nb=len(B)
    bones=[]
    for k in range(nb):
        L=loc[k]; q=m2q(L[:3,:3]); bones.append({'n':names[k],'p':par[k],'t':[round(float(x),5) for x in L[:3,3]],'q':[round(float(x),6) for x in q]})
    inv=[np.linalg.inv(w).T.reshape(-1) for w in world]   # three Matrix4.elements = column-major
    bin_=bytearray(); mj=[]
    def put(a):
        while len(bin_)%4: bin_.append(0)
        o=len(bin_); bin_.extend(a.tobytes()); return o
    meanskin=None
    for m in ms:
        imgs=textures(S,m['mat']); nmx=m['name']
        d=dict(name=nmx,n=len(m['pos']),pos=put(m['pos']),nrm=put(m['nrm']),uv=put(m['uv']),si=put(m['si']),sw=put((m['sw']*255).round().astype(np.uint8)),ni=len(m['idx']))
        d['idx']=put(m['idx'].astype(np.uint16) if len(m['pos'])<65535 else m['idx'])
        if imgs.get('DiffuseColor'):
            im=Image.open(io.BytesIO(imgs['DiffuseColor'])).convert('RGB'); sz=1024 if nmx=='Body' else 512; im=im.resize((sz,sz),Image.LANCZOS)
            if nmx=='Body':
                a=np.asarray(im).reshape(-1,3).astype(float); meanskin=[round(float(x)/255,4) for x in a.mean(0)]
            if nmx in('Tops','Bottoms','Shoes'): im=im.convert('L').convert('RGB')   # grey so the element colour can tint it
            fn=nmx+'.jpg'
            if nmx in('Hair','Eyelashes') and imgs.get('TransparentColor'):
                op=Image.open(io.BytesIO(imgs['TransparentColor'])).convert('L').resize(im.size,Image.LANCZOS); im=im.convert('RGBA'); im.putalpha(op); fn=nmx+'.png'
            if fn.endswith('.png'): im.save(OUT+'/'+fn,optimize=True)
            else: im.save(OUT+'/'+fn,quality=82)
            d['tex']=fn
        mj.append(d)
    open(OUT+'/remy.bin','wb').write(bin_)
    json.dump({'bones':bones,'inv':[[round(float(x),5) for x in r] for r in inv],'meshes':mj,'meanSkin':meanskin},open(OUT+'/remy.json','w'),separators=(',',':'))
    return S,B,idx,names,par,loc,pre
def export_clip(path,key,idx_names,loc,pre,name):
    S,B,idx,names,par,world,loc2,pre2=build(path); an=anim(S,B,idx,names,par,loc2,pre2)
    assert names==idx_names
    rot={names[k]:[round(float(x),5) for x in q.reshape(-1)] for k,q in an['rot'].items()}
    pos={names[k]:[round(float(x),5) for x in p.reshape(-1)] for k,p in an['pos'].items()}
    json.dump({'fps':an['fps'],'n':an['n'],'rot':rot,'pos':pos},open(OUT+'/clips/'+name+'.json','w'),separators=(',',':'))
    print(name,an['n'],'frames',len(rot),'rot tracks')
if __name__=='__main__':
    files={'roll':'d9c8bb85-Falling_To_Roll.fbx','swing':'4b82fb7c-Baseball_Hit.fbx','jumpdown':'206d35d3-Jumping_Down.fbx'}
    S,B,idx,names,par,loc,pre=export_char(A+files['roll'])
    for k,f in files.items(): export_clip(A+f,k,names,loc,pre,k)
