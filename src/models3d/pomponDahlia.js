// 3D pompon dahlia grey model. 1 unit = 1 cm; flower base is the origin.
import * as THREE from 'three';
const GREY=0xbdbdbd, C=new THREE.Vector3(0,2.5,0), R=2.4, N=150;
const mat=new THREE.MeshStandardMaterial({color:GREY,roughness:.68,side:THREE.DoubleSide});
const coreMat=new THREE.MeshStandardMaterial({color:0x9a9a9a,roughness:.78,side:THREE.DoubleSide});
const innerMat=new THREE.MeshStandardMaterial({color:0x8a8a8a,roughness:.82,side:THREE.DoubleSide});
const tierOf=d=>d?.tier||'high';
const segments={high:12,medium:9,low:7};
const smooth=(a,b,x)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function floretGeometry(p0,d,u,b,s,seg,bud){
  const rings=5, rc=(.43+.10*s)*s, L=(.62+.10*s)*s, wall=.105;
  // A 320 degree cup, with its opening/slit toward the flower base (-u).
  const gap=THREE.MathUtils.degToRad(40), sweep=2*Math.PI-gap, start=Math.PI+gap/2;
  const pos=[], idx=[];
  const cols=seg+1;
  for(let r=0;r<=rings;r++){const t=r/rings,y=L*t,flare=t>.68?1+.18*(t-.68)/.32:1;for(let j=0;j<cols;j++){const a=start+sweep*j/seg,rr=(rc+wall)*flare,q=p0.clone().addScaledVector(d,y).addScaledVector(u,Math.cos(a)*rr).addScaledVector(b,Math.sin(a)*rr);pos.push(q.x,q.y,q.z);}}
  const innerBase=pos.length/3;
  for(let r=0;r<=rings;r++){const t=r/rings,y=L*t,flare=t>.68?1+.18*(t-.68)/.32:1;for(let j=0;j<cols;j++){const a=start+sweep*j/seg,rr=rc*flare,q=p0.clone().addScaledVector(d,y).addScaledVector(u,Math.cos(a)*rr).addScaledVector(b,Math.sin(a)*rr);pos.push(q.x,q.y,q.z);}}
  for(let r=0;r<rings;r++) for(let j=0;j<seg;j++){const a=r*cols+j,c=a+cols;idx.push(a,c,a+1,a+1,c,c+1);const ia=innerBase+a,ic=innerBase+c;idx.push(ia,ia+1,ic,ia+1,ic+1,ic);}
  // Join the two surfaces around the mouth and the two ends of the slit.
  for(let j=0;j<seg;j++){const a=j,c=j+1,ia=innerBase+a,ic=innerBase+c;idx.push(a,ia,c,c,ia,ic);const oa=rings*cols+j,oc=oa+1,ioa=innerBase+oa,ioc=ioa+1;idx.push(oa,oc,ioa,oc,ioc,ioa);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
export function buildPomponDahliaHead(seed=1,detail){
  const tier=tierOf(detail),seg=segments[tier]||segments.high,group=new THREE.Group();
  const core=new THREE.Mesh(new THREE.SphereGeometry(R-.25,Math.max(16,seg*2),Math.max(10,seg)),coreMat); core.position.copy(C); group.add(core);
  for(let i=0;i<N;i++){const t=(i+.5)/N,th=Math.acos(1-2*.93*t),ph=i*2.39996,st=Math.sin(th),ct=Math.cos(th),n=new THREE.Vector3(st*Math.cos(ph),ct,st*Math.sin(ph)),u=new THREE.Vector3(-ct*Math.cos(ph),st,-ct*Math.sin(ph)).normalize(),b=new THREE.Vector3().crossVectors(n,u).normalize(),s=.30+.40*smooth(0,.6,th)-.12*smooth(1.9,2.6,th),bud=(th<.52),d=n.clone().addScaledVector(u,.35).normalize(),p0=C.clone().addScaledVector(n,R-.45*s);
    const apex=i<12;
    if(apex){const budMesh=new THREE.Mesh(new THREE.SphereGeometry(.17,Math.max(10,seg),8),mat);budMesh.position.copy(C).addScaledVector(n,2.08);budMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),n);group.add(budMesh);}
    else group.add(new THREE.Mesh(floretGeometry(p0,d,u,b,s,seg,false),mat));}
  group.userData.stats={heads:1,florets:N,rows:1};return group;
}
export const POMPON_DAHLIA={pomponDahlia:{name:'绒球大丽花',tag:'灰模',en:'Pompon dahlia · grey model',cat:'main',defLen:40,colors:['#bdbdbd'],colorNames:['灰模'],note:'灰模绒球型大丽花：较大的空心杯状舌瓣以瓦片状覆盖花头。'}};
export function buildPomponDahliaPlant(type,length,seed,color,detail){const head=buildPomponDahliaHead(seed,detail),def=POMPON_DAHLIA.pomponDahlia;head.position.y=length||def.defLen;head.userData={...head.userData,head:new THREE.Vector3(0,length||def.defLen,0),headR:2.5,stemR:.28,type:'pomponDahlia',stats:head.userData.stats,flattened:true,heads:[],accent:[]};return head;}
