// 3D pompon dahlia grey model. 1 unit = 1 cm; flower base is the origin.
import * as THREE from 'three';
const GREY=0xbdbdbd,C=new THREE.Vector3(0,2.5,0),R=2.4,N=150;
const mat=new THREE.MeshStandardMaterial({color:GREY,roughness:.68,side:THREE.DoubleSide});
const coreMat=new THREE.MeshStandardMaterial({color:0x9a9a9a,roughness:.78,side:THREE.DoubleSide});
const tierOf=d=>d?.tier||'high',segments={high:12,medium:9,low:7};
const smooth=(a,b,x)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function floretGeometry(p0,d,u,b,s,seg){
  const rings=6, cols=seg+1, L=.40+.10*s, wall=.055;
  // A short, fat cup.  Its walls stay nearly straight and flare very slightly
  // toward the mouth; the inner surface is inset separately so the opening is
  // broad instead of pinched into a knob.
  const mw=.35+.055*s, mh=.285+.045*s, pos=[],idx=[];
  const prof=t=>{
    const swell=Math.sin(Math.PI*t)*.10;
    const radius=mw*(.52+.38*t+swell);
    const height=mh*(.48+.52*t);
    return {x:radius,z:height,y:L*t-.025*Math.sin(Math.PI*t)};
  };
  for(const inner of [false,true]) for(let r=0;r<=rings;r++){
    const t=r/rings,q0=prof(t), outer=q0.x+wall;
    // At the mouth the inner diameter is ~80% of the outer diameter.  It
    // closes toward the base, leaving a visibly deep, shaded cavity.
    const radius=inner ? outer*(.54+.26*t) : outer;
    for(let j=0;j<cols;j++){const a=2*Math.PI*j/seg, q=p0.clone().addScaledVector(d,q0.y).addScaledVector(u,Math.cos(a)*radius).addScaledVector(b,Math.sin(a)*radius);pos.push(q.x,q.y,q.z);}
  }
  const ib=(rings+1)*cols;
  for(let r=0;r<rings;r++)for(let j=0;j<seg;j++){const a=r*cols+j,c=a+cols,ia=ib+a,ic=ib+c;idx.push(a,c,a+1,a+1,c,c+1,ia,ia+1,ic,ia+1,ic+1,ic);}
  for(let j=0;j<seg;j++){const a=j,c=j+1,ia=ib+a,ic=ib+c,oa=rings*cols+j,oc=oa+1,ioa=ib+oa,ioc=ib+oc;idx.push(a,ia,c,c,ia,ic,oa,oc,ioa,oc,ioc,ioa);}
  const cb=pos.length/3;pos.push(p0.x,p0.y,p0.z);for(let j=0;j<seg;j++)idx.push(cb,j,j+1);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
export function pomponLayout(seed=1){
  const florets=[];
  for(let i=0;i<N;i++){
    const t=(i+.5)/N,th=Math.acos(1-2*.97*t),ph=(i+seed*.17)*2.39996,st=Math.sin(th),ct=Math.cos(th);
    const n=new THREE.Vector3(st*Math.cos(ph),ct,st*Math.sin(ph)),u=new THREE.Vector3(-ct*Math.cos(ph),st,-ct*Math.sin(ph)).normalize(),b=new THREE.Vector3().crossVectors(n,u).normalize();
    const s=.40+.28*smooth(0,.8,th)-.10*smooth(2.0,2.7,th),d=n.clone().addScaledVector(u,.25).normalize(),p0=C.clone().addScaledVector(n,R-(.42*s));
    florets.push({position:p0,normal:n,mouthAxis:d,tangent:u,binormal:b,theta:th,scale:s});
  }
  const closedBuds=[],knot=14;
  for(let j=0;j<knot;j++){
    const theta=.10+.12*(j%2),a=2*Math.PI*j/knot+seed*.17,st=Math.sin(theta),ct=Math.cos(theta);
    const n=new THREE.Vector3(st*Math.cos(a),ct,st*Math.sin(a));
    closedBuds.push({position:C.clone().addScaledVector(n,R-.12),normal:n,theta,mouthAxis:n.clone()});
  }
  return {florets,closedBuds};
}
export function buildPomponDahliaHead(seed=1,detail){
  const tier=tierOf(detail),seg=segments[tier]||segments.high,group=new THREE.Group(),axes=[];
  const coreR=R-.45;
  const core=new THREE.Mesh(new THREE.SphereGeometry(coreR,Math.max(16,seg*2),Math.max(10,seg)),coreMat);core.position.copy(C);group.add(core);
  const {florets,closedBuds}=pomponLayout(seed);
  for(const floret of florets){
    const {position:p0,mouthAxis:d,tangent:u,binormal:b,scale:s}=floret;
    axes.push(d.clone());const mesh=new THREE.Mesh(floretGeometry(p0,d,u,b,s,seg),mat);mesh.userData.mouthAxis=d.clone();group.add(mesh);
  }
  // Compact closed incurved buds at the apex; their touching spheres form the knot.
  for(const closedBud of closedBuds){const bud=new THREE.Mesh(new THREE.SphereGeometry(.18,Math.max(8,seg-2),6),mat);bud.position.copy(closedBud.position);bud.userData.mouthAxis=closedBud.mouthAxis.clone();group.add(bud);axes.push(bud.userData.mouthAxis.clone());}
  group.userData.stats={heads:1,florets:N,rows:1};group.userData.floretMouthAxes=axes;return group;
}
export const POMPON_DAHLIA={pomponDahlia:{name:'绒球大丽花',tag:'灰模',en:'Pompon dahlia · grey model',cat:'main',defLen:40,colors:['#bdbdbd'],colorNames:['灰模'],note:'灰模绒球型大丽花：较大的空心杯状舌瓣以瓦片状覆盖花头。'}};
export function buildPomponDahliaPlant(type,length,seed,color,detail){const head=buildPomponDahliaHead(seed,detail),def=POMPON_DAHLIA.pomponDahlia;head.position.y=length||def.defLen;head.userData={...head.userData,head:new THREE.Vector3(0,length||def.defLen,0),headR:2.5,stemR:.28,type:'pomponDahlia',stats:head.userData.stats,flattened:true,heads:[],accent:[]};return head;}
