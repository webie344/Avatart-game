import * as THREE from 'three';
const $=i=>document.getElementById(i),clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),lerp=(a,b,t)=>a+(b-a)*t,damp=(a,b,k,d)=>lerp(a,b,1-Math.exp(-k*d)),rnd=(a,b)=>a+Math.random()*(b-a);
const sm=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const lerpAng=(a,b,k)=>{const d=((b-a+Math.PI*3)%(Math.PI*2))-Math.PI;return a+d*clamp(k,0,1)};
const EK=['fire','water','earth','air'];
const EL={fire:{c:0xff6a1a,robe:0x9a1b12,trim:0xe8b04a},water:{c:0x46c3ff,robe:0x1d5ea6,trim:0xe3f6ff},earth:{c:0xb08a4a,robe:0x4b7a30,trim:0xcdb67e},air:{c:0xf2fbff,robe:0xe58f22,trim:0xf7d56a}};

/* ---------- renderer / scene ---------- */
const R=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
R.outputColorSpace=THREE.SRGBColorSpace;R.toneMapping=THREE.ACESFilmicToneMapping;document.body.prepend(R.domElement);
const S=new THREE.Scene();S.background=new THREE.Color(0x9ad0ee);S.fog=new THREE.Fog(0xb9dcef,90,330);
const cam=new THREE.PerspectiveCamera(65,1,.1,700);
S.add(new THREE.HemisphereLight(0xdff1ff,0x5b7a3a,1.1));
const sun=new THREE.DirectionalLight(0xfff0d0,2.6);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
const sc=sun.shadow.camera;sc.left=sc.bottom=-45;sc.right=sc.top=45;sc.far=220;sun.shadow.bias=-.0006;S.add(sun,sun.target);
const resize=()=>{R.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()};addEventListener('resize',resize);resize();

/* ---------- valley terrain ---------- */
const n2=(x,z)=>Math.sin(x*.045)*Math.cos(z*.04)+.5*Math.sin(x*.11+z*.07)+.25*Math.sin(x*.23-z*.19);
const LAKE={x:30,z:-25},WL=-2.4,SPA={x:-38,z:32},SPB={x:42,z:-48};
const H=(x,z)=>{const r=Math.hypot(x,z),d=Math.hypot(x-LAKE.x,z-LAKE.z);return 1.2+n2(x,z)*1.2+sm(70,170,r)*(28+14*n2(x*1.7,z*1.3))-5*Math.exp(-d*d/500)};
{const g=new THREE.PlaneGeometry(400,400,170,170);g.rotateX(-Math.PI/2);const p=g.attributes.position,col=new Float32Array(p.count*3);
 const mix=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),y=H(x,z);p.setY(i,y);const sl=Math.abs(H(x+1.5,z)-y)+Math.abs(H(x,z+1.5)-y),nn=n2(x*3,z*3);
  let c=[.27+.05*nn,.5+.07*nn,.19];c=mix(c,[.76,.68,.44],sm(-1.1,-2.3,y));c=mix(c,[.5,.47,.43],Math.max(sm(1.2,2.4,sl),sm(14,24,y)));c=mix(c,[.95,.97,1],sm(31,38,y));col.set(c,i*3)}
 g.setAttribute('color',new THREE.BufferAttribute(col,3));g.computeVertexNormals();
 const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));m.receiveShadow=true;S.add(m)}
const water=new THREE.Mesh(new THREE.PlaneGeometry(400,400),new THREE.MeshStandardMaterial({color:0x3aa0d8,transparent:true,opacity:.82,roughness:.12,metalness:.15}));
water.rotation.x=-Math.PI/2;water.position.y=WL;S.add(water);
{const dm=new THREE.Object3D(),IM=(geo,n)=>{const m=new THREE.InstancedMesh(geo,new THREE.MeshStandardMaterial({roughness:.9,flatShading:true}),n);m.castShadow=m.receiveShadow=true;S.add(m);return m};
 const T=[];for(let i=0;i<3000&&T.length<420;i++){const x=rnd(-170,170),z=rnd(-170,170),h=H(x,z);
  if(h<-.9||h>13||Math.hypot(x-LAKE.x,z-LAKE.z)<26||Math.abs(H(x+2,z)-h)>1.2||Math.hypot(x-SPA.x,z-SPA.z)<10||Math.hypot(x-SPB.x,z-SPB.z)<10)continue;T.push([x,h,z,rnd(.8,1.7)])}
 const tg=new THREE.CylinderGeometry(.22,.34,2,7);tg.translate(0,1,0);const c1=new THREE.ConeGeometry(2.1,4.4,9);c1.translate(0,3,0);const c2=new THREE.ConeGeometry(1.5,3.4,9);c2.translate(0,5.4,0);
 const tm=IM(tg,T.length),m1=IM(c1,T.length),m2=IM(c2,T.length),cl=new THREE.Color();
 T.forEach((t,i)=>{dm.position.set(t[0],t[1]-.1,t[2]);dm.scale.setScalar(t[3]);dm.rotation.y=rnd(0,6);dm.updateMatrix();[tm,m1,m2].forEach(m=>m.setMatrixAt(i,dm.matrix));
  tm.setColorAt(i,cl.set(0x5a3b22));cl.setHSL(.29+rnd(-.03,.03),.5,.22+rnd(0,.1));m1.setColorAt(i,cl);m2.setColorAt(i,cl)});
 const rg=new THREE.IcosahedronGeometry(1,0),rm=IM(rg,70);for(let i=0;i<70;i++){let x,z;do{x=rnd(-150,150);z=rnd(-150,150)}while(H(x,z)<-1);const s=rnd(.8,3);dm.position.set(x,H(x,z)+s*.2,z);dm.scale.set(s,s*rnd(.5,.9),s);dm.rotation.set(rnd(0,3),rnd(0,3),0);dm.updateMatrix();rm.setMatrixAt(i,dm.matrix);rm.setColorAt(i,cl.setHSL(.1,.05,rnd(.35,.5)))}}
for(let i=0;i<14;i++){const c=new THREE.Mesh(new THREE.SphereGeometry(1,10,8),new THREE.MeshBasicMaterial({color:0xffffff,fog:false}));c.scale.set(rnd(14,30),rnd(3,5),rnd(8,14));c.position.set(rnd(-200,200),rnd(70,100),rnd(-200,200));S.add(c)}

/* ---------- smooth avatar character ---------- */
function cap(r,l,mat,par,x,y,z){const g=new THREE.CapsuleGeometry(r,l,6,14);g.translate(0,-(l/2+r),0);const m=new THREE.Mesh(g,mat);m.castShadow=true;m.position.set(x,y,z);par.add(m);return m}
function sph(r,mat,par,x,y,z,sx=1,sy=1,sz=1){const m=new THREE.Mesh(new THREE.SphereGeometry(r,20,14),mat);m.scale.set(sx,sy,sz);m.position.set(x,y,z);m.castShadow=true;par.add(m);return m}
function ring(r,t,mat,par,y){const m=new THREE.Mesh(new THREE.TorusGeometry(r,t,8,24),mat);m.rotation.x=Math.PI/2;m.position.y=y;par.add(m);return m}
function lathe(pts,mat,par){const m=new THREE.Mesh(new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),22),mat);m.castShadow=true;par.add(m);return m}
function build(el,bot){
 const E=EL[el],g=new THREE.Group(),b=new THREE.Group();b.position.y=1.24;g.scale.setScalar(.82);g.add(b);
 const skin=new THREE.MeshStandardMaterial({color:bot?0xb97c52:0xe2ad7d,roughness:.6}),robe=new THREE.MeshStandardMaterial({color:E.robe,roughness:.85,side:THREE.DoubleSide}),
  trim=new THREE.MeshStandardMaterial({color:E.trim,roughness:.65,side:THREE.DoubleSide}),dark=new THREE.MeshStandardMaterial({color:0x2b1d16,roughness:.8}),
  hair=new THREE.MeshStandardMaterial({color:0x2a1a12,roughness:.7}),mark=new THREE.MeshStandardMaterial({color:0x3aa0ff,roughness:.5});
 const pt={},to=new THREE.Group();b.add(to);pt.to=to;
 lathe([[.001,-.05],[.26,-.05],[.32,.1],[.25,.42],[.29,.62],[.19,.72],[.001,.74]],robe,to);          // tunic
 pt.sk=lathe([[.31,0],[.39,-.35],[.43,-.72]],robe,to);ring(.43,.03,trim,to,-.72);                       // flowing robe skirt + hem
 ring(.3,.055,trim,to,.07);ring(.27,.04,trim,to,.62);                                                  // sash + collar
 const tail=cap(.05,.5,trim,to,0,.05,-.3);tail.rotation.x=-.2;                                         // hanging sash tail
 const hd=new THREE.Group();hd.position.y=.78;to.add(hd);pt.hd=hd;
 cap(.07,.1,skin,hd,0,.05,0);sph(.2,skin,hd,0,.26,0,1,1.1,1.02);sph(.04,skin,hd,.2,.25,0,.6,1,1);sph(.04,skin,hd,-.2,.25,0,.6,1,1);
 for(const s of[-1,1]){sph(.028,dark,hd,s*.075,.28,.19);sph(.011,new THREE.MeshBasicMaterial({color:0xffffff}),hd,s*.075+s*.006,.287,.214)}
 const brow=new THREE.Mesh(new THREE.CapsuleGeometry(.012,.07,4,6),dark);brow.rotation.z=Math.PI/2;brow.position.set(0,.345,.195);hd.add(brow);
 const cp=new THREE.Mesh(new THREE.SphereGeometry(.215,20,12,0,Math.PI*2,0,Math.PI*.56),hair);cp.position.set(0,.27,-.005);cp.scale.y=1.12;hd.add(cp);
 if(el==='air'){cp.visible=false;sph(.205,skin,hd,0,.27,0,1,1.1,1.02);const ar=new THREE.Mesh(new THREE.ConeGeometry(.045,.14,3),mark);ar.position.set(0,.4,.1);ar.rotation.x=.4;hd.add(ar);const ln=new THREE.Mesh(new THREE.CapsuleGeometry(.012,.28,4,6),mark);ln.rotation.x=Math.PI/2-.3;ln.position.set(0,.44,-.02);hd.add(ln)}
 else{sph(.07,hair,hd,0,.51,-.04);if(el==='water'){pt.pony=cap(.05,.34,hair,hd,0,.33,-.2);ring(.2,.018,trim,hd,.37)}else if(el==='earth')ring(.2,.02,trim,hd,.36);else{const f=new THREE.Mesh(new THREE.ConeGeometry(.05,.14,5),trim);f.position.set(0,.55,-.04);hd.add(f)}}
 const arm=s=>{const sh=new THREE.Group();sh.position.set(s*.34,.64,0);to.add(sh);sph(.105,robe,sh,0,0,0);cap(.082,.3,skin,sh,0,0,0);ring(.09,.02,trim,sh,-.22);
  const fo=new THREE.Group();fo.position.y=-.42;sh.add(fo);cap(.07,.26,skin,fo,0,0,0);ring(.075,.025,trim,fo,-.34);sph(.07,skin,fo,0,-.45,0);return[sh,fo]};
 [pt.la,pt.lf]=arm(-1);[pt.ra,pt.rf]=arm(1);
 const leg=s=>{const hp=new THREE.Group();hp.position.set(s*.14,-.05,0);b.add(hp);cap(.115,.38,robe,hp,0,0,0);const kn=new THREE.Group();kn.position.y=-.52;hp.add(kn);
  cap(.09,.36,trim,kn,0,0,0);const ft=sph(.1,dark,kn,0,-.6,.05,1,.7,1.7);ft.castShadow=true;return[hp,kn]};
 [pt.ll,pt.lk]=leg(-1);[pt.rl,pt.rk]=leg(1);
 return{g,b,pt}}

/* ---------- characters ---------- */
const chars=[],projs=[],fxm=[];let T0=0;
function mk(el,bot,sp,name){const c={...build(el,bot),bot,el,sp,name,hp:100,en:100,pos:new THREE.Vector3(sp.x,H(sp.x,sp.z),sp.z),vel:new THREE.Vector3(),yaw:bot?Math.PI:0,py:0,turnr:0,fly:false,gnd:true,cd:{a:0,s:0},cast:0,dead:0,slow:0,kos:0,want:null,in:{x:0,z:0,y:0,sp:0},ai:{t:rnd(0,9),sw:0},an:{ph:0,w:0,fl:0,ca:0,ar:0,turn:0}};S.add(c.g);chars.push(c);return c}
function setEl(c,el){S.remove(c.g);Object.assign(c,build(el,c.bot),{el});S.add(c.g)}
const me=mk('fire',false,SPA,'You'),foe=mk('earth',true,SPB,'Bot');
function respawn(c){c.hp=100;c.en=100;c.dead=0;c.fly=false;c.pos.set(c.sp.x,H(c.sp.x,c.sp.z),c.sp.z);c.vel.set(0,0,0);c.cd.a=c.cd.s=0}

/* ---------- particles ---------- */
const NP=900,pp=new Float32Array(NP*3).fill(-999),pc=new Float32Array(NP*3),pv=new Float32Array(NP*3),pl=new Float32Array(NP);let pi=0;
const pg=new THREE.BufferGeometry();pg.setAttribute('position',new THREE.BufferAttribute(pp,3));pg.setAttribute('color',new THREE.BufferAttribute(pc,3));
const tex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(1,'#fff0');x.fillStyle=g;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const pts=new THREE.Points(pg,new THREE.PointsMaterial({size:.8,map:tex,vertexColors:true,transparent:true,depthWrite:false}));pts.frustumCulled=false;S.add(pts);
const _c=new THREE.Color();
function emit(p,v,col,life,n=1,spr=0){_c.set(col);for(let k=0;k<n;k++){const i=(pi=(pi+1)%NP)*3;pp[i]=p.x;pp[i+1]=p.y;pp[i+2]=p.z;pv[i]=v.x+rnd(-spr,spr);pv[i+1]=v.y+rnd(-spr,spr);pv[i+2]=v.z+rnd(-spr,spr);pc[i]=_c.r;pc[i+1]=_c.g;pc[i+2]=_c.b;pl[i/3]=life*rnd(.6,1)}}
function burst(p,col,n=30,sp=6){emit(p,new THREE.Vector3(),col,.7,n,sp)}

/* ---------- combat ---------- */
const COST={a:[6,5,8,4],s:[30,35,35,25]},CDN={a:[.45,.35,.7,.3],s:[3,5,4,4]};
const PJ={fire:{sp:36,dm:12,r:.7,g:0,life:1.6},water:{sp:42,dm:9,r:.6,g:0,life:1.4},earth:{sp:24,dm:17,r:1.1,g:9,life:2.2},air:{sp:50,dm:6,r:1,g:0,life:1}};
function hurt(t,dmg,dir,kn,up){if(t.dead>0)return;t.hp-=dmg;t.vel.x+=dir.x*kn;t.vel.z+=dir.z*kn;t.vel.y+=up;t.gnd=false;burst(t.pos.clone().setY(t.pos.y+1.3),0xffffff,10,4);return t.hp<=0}
function ko(t,by){t.dead=2.6;t.fly=false;by.kos++;$('sc').textContent=`${me.kos} – ${foe.kos}`;
 if(by.kos>=5){playing=false;$('msg').textContent=by===me?'VICTORY! You mastered the valley.':'DEFEAT. The bot bent you down.';$('menu').style.display='flex';document.exitPointerLock?.()}}
function face(c,d){c.yaw=Math.atan2(d.x,d.z)}
function attack(c,aim){if(c.dead>0)return;const i=EK.indexOf(c.el);if(c.cd.a>0||c.en<COST.a[i])return;c.cd.a=CDN.a[i];c.en-=COST.a[i];c.cast=.35;
 const o=c.pos.clone();o.y+=1.6;const d=aim.clone().sub(o).normalize();face(c,d);o.addScaledVector(d,1);
 const k=PJ[c.el],E=EL[c.el];let m;
 if(c.el==='earth')m=new THREE.Mesh(new THREE.DodecahedronGeometry(.8,0),new THREE.MeshStandardMaterial({color:0x8a7550,flatShading:true}));
 else if(c.el==='air')m=new THREE.Mesh(new THREE.TorusGeometry(.7,.14,8,20),new THREE.MeshBasicMaterial({color:E.c,transparent:true,opacity:.8}));
 else m=new THREE.Mesh(new THREE.SphereGeometry(c.el==='fire'?.45:.35,14,10),new THREE.MeshBasicMaterial({color:E.c}));
 m.position.copy(o);S.add(m);if(c.el==='air')m.lookAt(o.clone().add(d));projs.push({m,c,k,el:c.el,v:d.multiplyScalar(k.sp),life:k.life})}
function special(c){if(c.dead>0)return;const i=EK.indexOf(c.el);if(c.cd.s>0||c.en<COST.s[i])return;c.cd.s=CDN.s[i];c.en-=COST.s[i];c.cast=.55;
 const f=new THREE.Vector3(Math.sin(c.yaw),0,Math.cos(c.yaw)),E=EL[c.el],o=c.pos.clone().setY(c.pos.y+1.2);
 for(const t of chars){if(t===c||t.dead>0)continue;const d=t.pos.clone().sub(c.pos);d.y=0;const L=d.length();d.normalize();let h=false;
  if(c.el==='fire'&&L<12&&f.dot(d)>.45)h=hurt(t,24,d,10,3);if(c.el==='earth'&&L<11)h=hurt(t,20,d,14,9);if(c.el==='air'&&L<15)h=hurt(t,5,d,32,6);if(h)ko(t,c)}
 if(c.el==='fire')for(let n=0;n<70;n++)emit(o.clone().addScaledVector(f,1),f.clone().multiplyScalar(rnd(10,18)).add(new THREE.Vector3(0,rnd(-1,2),0)),n%3?0xff6a1a:0xffd24a,.6,1,3);
 if(c.el==='water'){c.hp=Math.min(100,c.hp+30);for(let n=0;n<50;n++){const a=rnd(0,6.3);emit(c.pos.clone().setY(c.pos.y+.2),new THREE.Vector3(Math.cos(a)*5,rnd(3,7),Math.sin(a)*5),E.c,1,1)}}
 if(c.el==='earth'){for(let n=0;n<7;n++){const a=n/7*6.28,sp=new THREE.Mesh(new THREE.ConeGeometry(.7,3,6),new THREE.MeshStandardMaterial({color:0x8a7550,flatShading:true}));sp.position.set(c.pos.x+Math.cos(a)*6,0,c.pos.z+Math.sin(a)*6);sp.position.y=H(sp.position.x,sp.position.z);sp.scale.y=.01;sp.rotation.set(rnd(-.3,.3),0,rnd(-.3,.3));S.add(sp);fxm.push({m:sp,t:0,d:.9,o:c})}burst(o,0xb08a4a,40,8)}
 if(c.el==='air'){c.vel.addScaledVector(f,18);c.vel.y+=6;c.gnd=false;for(let n=0;n<60;n++){const a=rnd(0,6.3);emit(o,new THREE.Vector3(Math.cos(a)*12,rnd(-1,2),Math.sin(a)*12),0xffffff,.7,1)}}}
function toggleFly(c){if(c.fly)c.fly=false;else if(c.en>12){c.fly=true;c.gnd=false;c.vel.y=Math.max(c.vel.y,5)}}
function updateFx(dt){
 for(let i=projs.length-1;i>=0;i--){const p=projs[i];p.life-=dt;p.v.y-=p.k.g*dt;p.m.position.addScaledVector(p.v,dt);const pos=p.m.position;
  emit(pos,new THREE.Vector3(),EL[p.el].c,.35,2,.6);if(p.el==='earth')p.m.rotation.x+=dt*6;else if(p.el==='air'){p.m.scale.multiplyScalar(1+dt*1.2)}
  let hit=pos.y<H(pos.x,pos.z)||p.life<=0;
  for(const t of chars){if(t===p.c||t.dead>0)continue;const c2=t.pos.clone();c2.y+=1.1;if(c2.distanceTo(pos)<p.k.r+.8){hit=true;const d=p.v.clone().setY(0).normalize();
    if(p.el==='water'){t.slow=1.4;p.c.hp=Math.min(100,p.c.hp+4)}if(hurt(t,p.k.dm,d,p.el==='air'?26:p.el==='earth'?12:6,p.el==='earth'?8:p.el==='air'?5:2))ko(t,p.c)}}
  if(hit){burst(pos,EL[p.el].c,22,6);S.remove(p.m);projs.splice(i,1)}}
 for(let i=fxm.length-1;i>=0;i--){const f=fxm[i];f.t+=dt;const u=f.t/f.d;f.m.scale.y=u<.3?u/.3:Math.max(.01,1-(u-.3)/.7);f.m.position.y=H(f.m.position.x,f.m.position.z)+f.m.scale.y*1.4;
  if(u>=1){S.remove(f.m);fxm.splice(i,1)}else if(u<.3)for(const t of chars){const d=t.pos.clone().sub(f.m.position);d.y=0;if(d.length()<2.2&&t.dead<=0&&t!==f.o){t.vel.y=Math.max(t.vel.y,9);t.gnd=false}}}
 for(let i=0;i<NP;i++)if(pl[i]>0){pl[i]-=dt;const j=i*3;if(pl[i]<=0){pp[j+1]=-999;continue}pp[j]+=pv[j]*dt;pp[j+1]+=pv[j+1]*dt;pp[j+2]+=pv[j+2]*dt;pv[j]*=1-dt*2;pv[j+2]*=1-dt*2;pc[j]*=1-dt*1.3;pc[j+1]*=1-dt*1.3;pc[j+2]*=1-dt*1.3}
 pg.attributes.position.needsUpdate=pg.attributes.color.needsUpdate=true}

/* ---------- movement, pose ---------- */
function step(c,dt){
 c.cd.a=Math.max(0,c.cd.a-dt);c.cd.s=Math.max(0,c.cd.s-dt);c.cast=Math.max(0,c.cast-dt);c.slow=Math.max(0,c.slow-dt);
 if(c.dead>0){c.dead-=dt;if(c.dead<=0&&playing)respawn(c)}
 const I=c.dead>0?{x:0,z:0,y:0,sp:0}:c.in,sl=c.slow>0?.5:1;
 if(c.fly){const sp=(I.sp?32:23)*sl,k=2.2;c.vel.x=damp(c.vel.x,I.x*sp,k,dt);c.vel.y=damp(c.vel.y,I.y*sp,k,dt);c.vel.z=damp(c.vel.z,I.z*sp,k,dt);c.en-=dt*(c.el==='air'?5:11);
  if(c.en<=0)c.fly=false;if(c.pos.y>H(c.pos.x,c.pos.z)+70)c.vel.y=Math.min(c.vel.y,-4)}
 else{const sp=(I.sp?14:8.5)*sl,k=c.gnd?11:2.8;c.vel.x=damp(c.vel.x,I.x*sp,k,dt);c.vel.z=damp(c.vel.z,I.z*sp,k,dt);c.vel.y-=30*dt;c.en=Math.min(100,c.en+dt*(c.gnd?16:7))}
 c.pos.addScaledVector(c.vel,dt);const r=Math.hypot(c.pos.x,c.pos.z);if(r>165){c.pos.x*=165/r;c.pos.z*=165/r}
 const gh=H(c.pos.x,c.pos.z);
 if(c.pos.y<=gh+.02&&c.vel.y<=0||(!c.fly&&c.vel.y<=0&&c.pos.y-gh<.3)){c.pos.y=gh;c.vel.y=0;c.gnd=true;if(c.fly&&c.vel.length()<26)c.fly=false}else c.gnd=false;
 const spd=Math.hypot(c.vel.x,c.vel.z);let w=c.dead>0?null:c.want;if(w===null&&spd>1.2&&!c.bot)w=Math.atan2(c.vel.x,c.vel.z);if(c.fly&&spd>2)w=Math.atan2(c.vel.x,c.vel.z);
 c.py=c.yaw;if(w!==null)c.yaw=lerpAng(c.yaw,w,dt*(c.fly?6:12));c.turnr=clamp(((c.yaw-c.py+Math.PI*3)%(Math.PI*2)-Math.PI)/dt*.1,-.8,.8);
 /* pose blending */
 const a=c.an,P=c.pt,dead=c.dead>0;a.ph+=dt*(2.5+spd*.55);
 a.w=damp(a.w,c.fly||dead?0:(c.gnd?clamp(spd/9,0,1.3):0),10,dt);a.fl=damp(a.fl,c.fly&&!dead?1:0,5,dt);a.ca=damp(a.ca,c.cast>0?1:0,16,dt);a.ar=damp(a.ar,c.gnd||c.fly?0:1,8,dt);a.turn=damp(a.turn,c.turnr,6,dt);
 const s=Math.sin(a.ph),w2=a.w,f=a.fl,k=a.ca,ar=a.ar;
 P.ll.rotation.x=s*.95*w2+.4*f+.5*ar;P.rl.rotation.x=-s*.95*w2+.4*f-.3*ar;P.lk.rotation.x=Math.max(0,s)*1.2*w2+.5*f+.9*ar;P.rk.rotation.x=Math.max(0,-s)*1.2*w2+.4*f+.4*ar;
 P.la.rotation.x=lerp(-s*.8*w2+.7*f-.5*ar,-1,k*.7);P.ra.rotation.x=lerp(s*.8*w2+.7*f-.5*ar,-1.55,k);P.la.rotation.z=-(.12+.5*ar+.25*f);P.ra.rotation.z=.12+.5*ar+.25*f;
 P.lf.rotation.x=-.25-.7*Math.max(0,s)*w2-.3*k;P.rf.rotation.x=-.25-.7*Math.max(0,-s)*w2-.1*k;
 P.to.rotation.x=.1*w2+.15*ar;P.to.rotation.y=s*.14*w2*(1-k);P.to.scale.y=1+Math.sin(T0*2+c.ai.t)*.012;P.hd.rotation.x=-.12*f;if(P.pony)P.pony.rotation.x=.25+spd*.02+f*.5;
 P.sk.rotation.x=clamp(-spd*.01,-.3,0)-.3*f;
 const pitch=dead?-1.45:clamp(1.25-c.vel.y*.03,.7,1.5)*f;c.b.rotation.x=damp(c.b.rotation.x,pitch,8,dt);c.b.rotation.z=damp(c.b.rotation.z,-a.turn*f*1.6,6,dt);c.b.position.y=damp(c.b.position.y,dead?.35:1.24+Math.abs(s)*.04*w2,12,dt);
 c.g.position.copy(c.pos);c.g.rotation.y=c.yaw}

/* ---------- input ---------- */
const K={},st={x:0,y:0,sp:0},held={A:0,S:0};let cy=0,cp=.28,playing=false,sel=0;
const look=(dx,dy,f)=>{cy-=dx*f;cp=clamp(cp+dy*f,-.5,1.2)};
const doJump=()=>{if(!playing||me.dead>0)return;if(me.gnd){me.vel.y=11;me.gnd=false}else toggleFly(me)};
addEventListener('keydown',e=>{K[e.code]=1;if(e.code==='Space'&&!e.repeat)doJump();if(e.code==='KeyF')toggleFly(me);if(e.code==='KeyE')held.S=1;const n=+e.code.replace('Digit','');if(n>=1&&n<=4)pick(EK[n-1])});
addEventListener('keyup',e=>{K[e.code]=0;if(e.code==='KeyE')held.S=0});
addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('mousedown',e=>{if(document.pointerLockElement){if(e.button===0)held.A=1;if(e.button===2)held.S=1}});
addEventListener('mouseup',e=>{if(e.button===0)held.A=0;if(e.button===2)held.S=0});
let lid=null,lx=0,ly=0;const cv=R.domElement;
cv.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'){if(playing&&!document.pointerLockElement)cv.requestPointerLock?.();return}lid=e.pointerId;lx=e.clientX;ly=e.clientY});
cv.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){if(document.pointerLockElement)look(e.movementX,e.movementY,.0025);return}if(e.pointerId===lid){look(e.clientX-lx,e.clientY-ly,.006);lx=e.clientX;ly=e.clientY}});
const endL=e=>{if(e.pointerId===lid)lid=null};cv.addEventListener('pointerup',endL);cv.addEventListener('pointercancel',endL);
const stick=$('stick'),knob=$('knob');let sid=null;
function mvS(e){const r=stick.getBoundingClientRect();let dx=(e.clientX-r.left-r.width/2)/(r.width/2),dy=(e.clientY-r.top-r.height/2)/(r.height/2);const L=Math.hypot(dx,dy);if(L>1){dx/=L;dy/=L}st.x=dx;st.y=-dy;st.sp=L>.95?1:0;knob.style.transform=`translate(${dx*40}px,${dy*40}px)`}
stick.addEventListener('pointerdown',e=>{sid=e.pointerId;stick.setPointerCapture(sid);mvS(e)});stick.addEventListener('pointermove',e=>{if(e.pointerId===sid)mvS(e)});
const endS=e=>{if(e.pointerId===sid){sid=null;st.x=st.y=st.sp=0;knob.style.transform='none'}};stick.addEventListener('pointerup',endS);stick.addEventListener('pointercancel',endS);
const hold=(id,fn)=>{const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();b.setPointerCapture(e.pointerId);fn(1)});['pointerup','pointercancel'].forEach(t=>b.addEventListener(t,()=>fn(0)))};
hold('bA',v=>held.A=v);hold('bS',v=>held.S=v);hold('bJ',v=>v&&doJump());hold('bF',v=>v&&playing&&toggleFly(me));
function pick(e){sel=EK.indexOf(e);setEl(me,e);document.querySelectorAll('#els button,#pick .chip').forEach(b=>b.classList.toggle('on',b.dataset.e===e))}
document.querySelectorAll('#els button,#pick .chip').forEach(b=>b.addEventListener('click',()=>pick(b.dataset.e)));pick('fire');
$('fight').onclick=()=>{[me,foe].forEach(c=>{c.kos=0;respawn(c)});setEl(foe,EK[Math.floor(rnd(0,4))]);$('sc').textContent='0 – 0';$('menu').style.display='none';playing=true;cv.requestPointerLock?.()};
$('friend').onclick=()=>{$('toast').textContent='Online duels arrive in the next build. Bot fights are ready now.'};

/* ---------- controllers ---------- */
const _d=new THREE.Vector3(),_a=new THREE.Vector3();
function ctrlMe(dt){
 let mx=(K.KeyD?1:0)-(K.KeyA?1:0)+st.x,my=(K.KeyW?1:0)-(K.KeyS?1:0)+st.y;const L=Math.hypot(mx,my);if(L>1){mx/=L;my/=L}
 const fx=-Math.sin(cy),fz=-Math.cos(cy),rx=Math.cos(cy),rz=-Math.sin(cy),I=me.in;I.sp=(K.ShiftLeft||st.sp)?1:0;
 if(me.fly){const cc=Math.cos(cp);I.x=fx*cc*my+rx*mx;I.y=-Math.sin(cp)*my+(K.KeyQ?1:0);I.z=fz*cc*my+rz*mx;if(L===0)I.y=.15}else{I.x=fx*my+rx*mx;I.z=fz*my+rz*mx;I.y=0}
 me.want=me.cast>0||held.A?Math.atan2(fx,fz):null;
 cam.getWorldDirection(_d);_a.copy(cam.position).addScaledVector(_d,60);
 if(held.A)attack(me,_a);if(held.S){me.yaw=Math.atan2(fx,fz);special(me)}
}
function ctrlBot(c,t,dt){
 const a=c.ai;a.t+=dt;a.sw+=dt;const I=c.in;if(t.dead>0||c.dead>0){I.x=I.z=I.y=0;return}
 const d=t.pos.clone().sub(c.pos);d.y=0;const L=d.length();d.normalize();const want=L>20?1:L<9?-1:0,side=Math.sin(a.t*.8)>0?1:-1;
 I.x=d.x*want+(-d.z)*side*.8;I.z=d.z*want+d.x*side*.8;I.y=0;I.sp=L>35?1:0;c.want=Math.atan2(d.x,d.z);
 if(c.gnd&&Math.random()<dt*.35){c.vel.y=11;c.gnd=false}
 if(L<55&&Math.random()<dt*2.4){const e=new THREE.Vector3(rnd(-1,1),rnd(0,1.2),rnd(-1,1)).multiplyScalar(1+L*.05);attack(c,t.pos.clone().add(new THREE.Vector3(0,1.2,0)).add(t.vel.clone().multiplyScalar(L*.012)).add(e))}
 if(Math.random()<dt*.5&&((c.el==='water'&&c.hp<55)||L<10))special(c);
 if(a.sw>9){a.sw=0;setEl(c,EK[Math.floor(rnd(0,4))])}
}

/* ---------- camera + HUD + loop ---------- */
const camT=new THREE.Vector3();let cd=6.5,fov=65;
function updCam(dt){
 const T=me.pos;camT.x=damp(camT.x,T.x,16,dt);camT.y=damp(camT.y,T.y+1.7,10,dt);camT.z=damp(camT.z,T.z,16,dt);
 cd=damp(cd,me.fly?9.5:6.5,3,dt);const cc=Math.cos(cp);cam.position.set(camT.x+Math.sin(cy)*cc*cd,camT.y+Math.sin(cp)*cd,camT.z+Math.cos(cy)*cc*cd);
 cam.position.y=Math.max(cam.position.y,H(cam.position.x,cam.position.z)+1);cam.lookAt(camT);
 fov=damp(fov,65+(me.fly?clamp(me.vel.length()-10,0,20):0),4,dt);cam.fov=fov;cam.updateProjectionMatrix();
 sun.position.set(T.x+60,T.y+90,T.z+40);sun.target.position.copy(T)}
function loop(now){const dt=clamp((now-(loop.l||now))/1000,.001,.05);loop.l=now;T0+=dt;
 if(playing){ctrlMe(dt);ctrlBot(foe,me,dt)}else{cy+=dt*.12;me.in.x=me.in.z=me.in.y=0;me.want=null;foe.in.x=foe.in.z=foe.in.y=0}
 for(const c of chars)step(c,dt);updateFx(dt);updCam(dt);water.position.y=WL+Math.sin(T0*1.3)*.05;
 $('hp').style.width=clamp(me.hp,0,100)+'%';$('en').style.width=clamp(me.en,0,100)+'%';$('fhp').style.width=clamp(foe.hp,0,100)+'%';$('fn').textContent='Bot · '+['Fire','Water','Earth','Air'][EK.indexOf(foe.el)];
 $('bF').classList.toggle('on',me.fly);$('bS').style.opacity=me.cd.s>0?.45:1;
 R.render(S,cam);requestAnimationFrame(loop)}
requestAnimationFrame(loop);
