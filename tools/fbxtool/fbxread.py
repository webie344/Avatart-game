import struct,zlib,numpy as np
class N:
    __slots__=('name','props','kids')
    def __init__(s,n,p,k): s.name=n;s.props=p;s.kids=k
    def get(s,name):
        for k in s.kids:
            if k.name==name: return k
    def all(s,name): return [k for k in s.kids if k.name==name]
def read(path):
    d=open(path,'rb').read(); ver=struct.unpack_from('<I',d,23)[0]; big=ver>=7500
    DT={'Y':('<h',2),'C':('<b',1),'F':('<f',4),'D':('<d',8),'I':('<i',4),'L':('<q',8)}
    AT={'f':np.float32,'d':np.float64,'l':np.int64,'i':np.int32,'b':np.int8}
    def node(o):
        if big: end,npr,pl,nl=struct.unpack_from('<QQQB',d,o); o+=25
        else: end,npr,pl,nl=struct.unpack_from('<IIIB',d,o); o+=13
        if end==0: return None,o
        name=d[o:o+nl].decode('latin1'); o+=nl; props=[]; po=o
        for _ in range(npr):
            t=chr(d[po]); po+=1
            if t in DT:
                f,sz=DT[t]; props.append(struct.unpack_from(f,d,po)[0]); po+=sz
            elif t in AT:
                n,enc,cl=struct.unpack_from('<III',d,po); po+=12
                raw=d[po:po+cl]; po+=cl
                if enc==1: raw=zlib.decompress(raw)
                props.append(np.frombuffer(raw,dtype=AT[t],count=n).copy())
            elif t=='S':
                n=struct.unpack_from('<I',d,po)[0]; po+=4; props.append(d[po:po+n].decode('latin1')); po+=n
            elif t=='R':
                n=struct.unpack_from('<I',d,po)[0]; po+=4; props.append(bytes(d[po:po+n])); po+=n
        kids=[]; o=o+pl
        while o<end:
            k,o=node(o)
            if k is None: break
            kids.append(k)
        return N(name,props,kids),end
    o=27; top=[]
    while o<len(d)-40:
        n,o2=node(o)
        if n is None: break
        top.append(n); o=o2
    return top
