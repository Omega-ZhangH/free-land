import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const GREY=0xbdbdbd,C=new THREE.Vector3(0,2.5,0),N=150,R=2.08;
const HEAD_SCALE=.9;
const mat=new THREE.MeshStandardMaterial({color:GREY,roughness:.68,side:THREE.DoubleSide,vertexColors:true}),coreMat=new THREE.MeshStandardMaterial({color:0x9a9a9a,roughness:.78,side:THREE.DoubleSide});
const tierOf=d=>d?.tier||'high',segments={high:[14,8],medium:[10,6],low:[7,5]};
const smooth=(a,b,x)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
function makeScoop(w,L,o,seg){
  const thetaLen=Math.PI*(o<.05?.78:.62), phiLength=2*Math.PI, phiStart=0;
  const g=new THREE.SphereGeometry(.5,seg,Math.max(4,seg>>1)+2,phiStart,phiLength,0,thetaLen);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    let x=p.getX(i), y=p.getY(i), z=p.getZ(i), ph=Math.atan2(x,z);
    const backness=(1+Math.cos(ph))/2, frontness=1-backness;
    // Spoon walls taper linearly: the pole-side lip is 30% as high,
    // while the equator-side wall reaches full depth.
    const wall=.30+.70*backness;
    let yy=y*wall;
    // A three-bump rim wave and a slight point at the back centre.
    yy += .015*Math.sin(3*ph);
    if(backness>.92) yy += .06*w/.85;
    // Elongate the mouth along its meridian and taper its back into a point.
    const point=1+.45*backness;
    x *= 1.0;
    z *= point;
    // Closed buds keep their hood; open petals only curl over the top 15%.
    if(backness>.55 && y>.35){
      const hood=Math.min(1,(y-.35)/.15)*((backness-.55)/.45);
      z -= (o<.3?.65:.06)*hood;
    }
    
    if(frontness>.7) yy *= .82;
    // Slightly flare the mouth rim in the local x/z plane.
    const rimFlare=yy<-.1?1.10:1;
    p.setXYZ(i,x*rimFlare,yy,z*rimFlare);
  }
  const depth=1.40*w/.70;
  g.scale(w,depth,w); g.computeVertexNormals();
  const inner=g.clone(); inner.scale((w-.05)/w,.8,(w-.05)/w); inner.computeVertexNormals();
  g.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));
  const ip=inner.attributes.position, colors=new Float32Array(ip.count*3); let minY=Infinity,maxY=-Infinity;
  for(let i=0;i<ip.count;i++){const y=ip.getY(i);minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
  for(let i=0;i<ip.count;i++){const t=(ip.getY(i)-minY)/(maxY-minY||1),v=1-.65*t;colors[i*3]=colors[i*3+1]=colors[i*3+2]=v;}
  inner.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  // The cap is authored with its closed pole on the positive local Y side
  // and its open rim on the negative side. Keep that profile so the pole
  // tucks toward the head while the rim faces outward after Y is aligned
  // with the petal mouth axis.
  return mergeGeometries([g,inner],false);
}
function makePetal(n,f,s,w,L,o,beta){
  const a=n.clone().multiplyScalar(Math.cos(beta)).addScaledVector(f,Math.sin(beta)).normalize(),p0=C.clone().addScaledVector(n,R-.15*L);
  let c=new THREE.Vector3().crossVectors(a,s).normalize();if(c.dot(n)<0)c.negate();
  return {normal:n,position:p0,mouthAxis:n.clone().multiplyScalar(.9).addScaledVector(c,.1).normalize(),tangent:f,binormal:s,theta:w,scale:o,p0,a,c,s,w,L,o};
}
export function pomponLayout(seed=1){
  const rnd=i=>{const x=Math.sin((i+1)*12.9898+seed*78.233)*43758.5453;return x-Math.floor(x)};
  const pole=new THREE.Vector3(Math.sin(THREE.MathUtils.degToRad(17)),Math.cos(THREE.MathUtils.degToRad(17)),0).normalize(), ref=new THREE.Vector3(0,0,1), side=new THREE.Vector3().crossVectors(ref,pole).normalize(), around=new THREE.Vector3().crossVectors(pole,side).normalize(), florets=[];
  for(let i=0;i<N;i++){const t=(i+.5)/N,theta=2.75*Math.pow(t,.80),phi=i*2.39996+seed*.17, n=pole.clone().multiplyScalar(Math.cos(theta)).addScaledVector(side,Math.sin(theta)*Math.cos(phi)).addScaledVector(around,Math.sin(theta)*Math.sin(phi)).normalize(), radial=n.clone().addScaledVector(pole,-n.dot(pole)).normalize(), f=pole.clone().multiplyScalar(-Math.sin(theta)).addScaledVector(radial,Math.cos(theta)).normalize(), s=new THREE.Vector3().crossVectors(n,f).normalize(), k=smooth(0,1.4,theta),spacing=Math.max(.35,Math.sin(theta)*2*Math.PI/N),w=(.45+.75*k)*Math.max(1,1.35*spacing/.70),L=w*(.95+.25*k),o=.15+.85*smooth(.2,1.2,theta);florets.push(makePetal(n,f,s,w,L,o,.55-.25*o));}
  const closedBuds=[];for(let j=0;j<28;j++){const t=(j+.5)/28,theta=.08+.42*Math.pow(t,.7),phi=j*2.39996+seed*.17,n=pole.clone().multiplyScalar(Math.cos(theta)).addScaledVector(side,Math.sin(theta)*Math.cos(phi)).addScaledVector(around,Math.sin(theta)*Math.sin(phi)).normalize(),radial=n.clone().addScaledVector(pole,-n.dot(pole)).normalize(),f=pole.clone().multiplyScalar(-Math.sin(theta)).addScaledVector(radial,Math.cos(theta)).normalize(),s=new THREE.Vector3().crossVectors(n,f).normalize();closedBuds.push(makePetal(n,f,s,(.25+.08*t)*1.22,(.30+.10*t)*1.15,0,.25));}return {florets,closedBuds};
}
export function buildPomponDahliaHead(seed=1,detail){const [arcSeg,lenSeg]=segments[tierOf(detail)]||segments.high,group=new THREE.Group(),core=new THREE.Mesh(new THREE.SphereGeometry((R-.6)*HEAD_SCALE,Math.max(14,arcSeg*2),Math.max(9,arcSeg)),coreMat);core.position.copy(C);group.add(core);const {florets,closedBuds}=pomponLayout(seed),axes=[],hash=(i)=>{const x=Math.sin((seed+1)*12.9898+(i+1)*78.233)*43758.5453;return x-Math.floor(x)};for(const [i,f] of [...florets,...closedBuds].entries()){let d=f.normal.clone().addScaledVector(f.tangent,-.45).normalize();const slit=f.tangent.clone().multiplyScalar(-1).projectOnPlane(d).normalize(), y=d.clone().negate(), x=new THREE.Vector3().crossVectors(y,slit).normalize(),q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,slit));const m=new THREE.Mesh(makeScoop(f.w,f.L,f.scale,f===closedBuds[0]?Math.max(6,arcSeg-2):arcSeg),mat);const open=f.scale>=.05,k=.9+.2*hash(i);m.scale.setScalar(.70*k*HEAD_SCALE);m.quaternion.copy(q);m.position.copy(C).addScaledVector(f.position.clone().sub(C),HEAD_SCALE).addScaledVector(y,-.5*.85*f.w*HEAD_SCALE);if(f.scale<.1)m.position.addScaledVector(d,.30*HEAD_SCALE);m.userData.mouthAxis=d;m.userData.closedBud=f.scale<.1;m.userData.cupWidth=f.w*.70*k*HEAD_SCALE;m.userData.cupDepth=f.w*1.20*k*HEAD_SCALE;const pos=m.geometry.attributes.position, bottomIdx=[],rimIdx=[], n=pos.count;for(let i=0;i<n;i++){const yy=pos.getY(i);if(yy>0.1)bottomIdx.push(i);if(yy<-.1)rimIdx.push(i);}m.userData.bottomIdx=bottomIdx;m.userData.rimIdx=rimIdx;group.add(m);axes.push(d.clone());}group.userData.stats={heads:1,florets:N,rows:1};group.userData.floretMouthAxes=axes;return group;}
export const POMPON_DAHLIA={pomponDahlia:{name:'绒球大丽花',tag:'灰模',en:'Pompon dahlia · grey model',cat:'main',defLen:40,colors:['#bdbdbd'],colorNames:['灰模'],note:'灰模绒球型大丽花：开放的卷曲舌瓣以瓦片状覆盖花头。'}};
export function buildPomponDahliaPlant(type,length,seed,color,detail){const head=buildPomponDahliaHead(seed,detail),def=POMPON_DAHLIA.pomponDahlia;head.position.y=length||def.defLen;head.userData={...head.userData,head:new THREE.Vector3(0,length||def.defLen,0),headR:2.5,stemR:.28,type:'pomponDahlia',stats:head.userData.stats,flattened:true,heads:[],accent:[]};return head;}
