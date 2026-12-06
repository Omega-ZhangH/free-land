// Batch-2 shared helpers (帝王花 / 洋牡丹 / 绣球 / 大丽花). Read-only reuse of common.js; nothing there is modified.
export {bendLine,placeArc,tube,clamp,mix,smooth,triCount,disposeAll} from './common.js';
import {clamp,mix,smooth,placeArc} from './common.js';
// Deterministic pseudo-random so every load / screenshot is identical.
export function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
// Thick petal batch: N petals in ONE geometry. Each petal is a (nu x nv) mid-surface that is offset ±h along its own normal into a
// front skin, a back skin and a stitched rim, so petals read as soft slabs with edges instead of zero-thickness cards.
// fn(k,t,u,p,c): t∈[0,1] base→tip, u∈[-1,1] margin→margin; write mid-surface p[0..2], half-thickness p[3], colour c[0..2].
// Vertices are rewritten in place (no geometry churn); bounding box/sphere are recomputed after every update.
export function shellBatch(T,N,nu,nv,mat,backShade=.9){
  const G=(nu+1)*(nv+1),loop=[];for(let i=0;i<=nu;i++)loop.push(i*(nv+1));for(let j=1;j<=nv;j++)loop.push(nu*(nv+1)+j);
  for(let i=nu-1;i>=0;i--)loop.push(i*(nv+1)+nv);for(let j=nv-1;j>=1;j--)loop.push(j);const Lp=loop.length,per=2*G+2*Lp;
  const g=new T.BufferGeometry(),pos=new Float32Array(N*per*3),col=new Float32Array(N*per*3),ix=[];
  for(let k=0;k<N;k++){const o=k*per;
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=i*(nv+1)+j,b=a+nv+1;ix.push(o+a,o+b,o+a+1,o+a+1,o+b,o+b+1);ix.push(o+G+a,o+G+a+1,o+G+b,o+G+a+1,o+G+b+1,o+G+b);}
    const r=o+2*G;for(let m=0;m<Lp;m++){const n=(m+1)%Lp,f0=r+m,f1=r+n,b0=r+Lp+m,b1=r+Lp+n;ix.push(f0,b0,f1,f1,b0,b1);}}
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('color',new T.BufferAttribute(col,3));g.setIndex(ix);
  const mesh=new T.Mesh(g,mat),mid=new Float32Array(G*3),mc=new Float32Array(G*3),hh=new Float32Array(G),nr=new Float32Array(G*3),p=[0,0,0,0],c=[0,0,0];
  const at=(i,j)=>(i*(nv+1)+j)*3;
  return{mesh,count:N,update(fn){
    for(let k=0;k<N;k++){const o=k*per;
      for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){p[3]=.004;fn(k,i/nu,j/nv*2-1,p,c);const q=at(i,j);mid[q]=p[0];mid[q+1]=p[1];mid[q+2]=p[2];mc[q]=c[0];mc[q+1]=c[1];mc[q+2]=c[2];hh[q/3]=p[3];}
      for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const i0=Math.max(0,i-1),i1=Math.min(nu,i+1),j0=Math.max(0,j-1),j1=Math.min(nv,j+1),A=at(i1,j),B=at(i0,j),C=at(i,j1),D=at(i,j0);
        const tx=mid[A]-mid[B],ty=mid[A+1]-mid[B+1],tz=mid[A+2]-mid[B+2],ux=mid[C]-mid[D],uy=mid[C+1]-mid[D+1],uz=mid[C+2]-mid[D+2];
        let nx=ty*uz-tz*uy,ny=tz*ux-tx*uz,nz=tx*uy-ty*ux;/* N = dT×dU matches the front-skin winding */const l=Math.hypot(nx,ny,nz),q=at(i,j);
        if(l<1e-12){const r=i>0?at(i-1,j):at(i,j>0?j-1:j+1);nr[q]=nr[r];nr[q+1]=nr[r+1];nr[q+2]=nr[r+2];}else{nr[q]=nx/l;nr[q+1]=ny/l;nr[q+2]=nz/l;}}
      // tip row can be degenerate (width→0): reuse the row below
      for(let j=0;j<=nv;j++){const q=at(nu,j),r=at(nu-1,j);if(!Number.isFinite(nr[q])||Math.abs(nr[q])+Math.abs(nr[q+1])+Math.abs(nr[q+2])<1e-6){nr[q]=nr[r];nr[q+1]=nr[r+1];nr[q+2]=nr[r+2];}}
      for(let v=0;v<G;v++){const q=v*3,h=hh[v],F=(o+v)*3,B=(o+G+v)*3;for(let d=0;d<3;d++){pos[F+d]=mid[q+d]+nr[q+d]*h;pos[B+d]=mid[q+d]-nr[q+d]*h;col[F+d]=mc[q+d];col[B+d]=mc[q+d]*backShade;}}
      const r=(o+2*G)*3;for(let m=0;m<Lp;m++){const v=loop[m]*3;for(let d=0;d<3;d++){pos[r+m*3+d]=pos[(o+loop[m])*3+d];pos[r+(Lp+m)*3+d]=pos[(o+G+loop[m])*3+d];col[r+m*3+d]=col[r+(Lp+m)*3+d]=mc[v+d]*.94;}}}
    g.attributes.position.needsUpdate=true;g.attributes.color.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();}};
}
// Mid-surface point of a radial petal: centreline (R,H,θ) from bendLine; n = offset along the in-plane normal (+ = toward the
// flower axis / adaxial side), w = tangential arc offset wrapped around the axis.
export function radialPoint(az,o3,n,w,out,wrap=1){const th=o3[2],R=o3[0]-n*Math.cos(th),H=o3[1]+n*Math.sin(th);
  if(wrap>=1)return placeArc(az,R,H,w,out);const d=clamp(w*wrap/Math.max(Math.abs(R),.03),-2.9,2.9),a=az+d,ws=w*(1-wrap);
  out[0]=Math.cos(a)*R-Math.sin(a)*ws;out[1]=H;out[2]=Math.sin(a)*R+Math.cos(a)*ws;return out;} // wrap<1: part of the width runs straight (open, spoon-like petals)
// Static leaf in a local frame: base at origin, blade rising in the +X/+Y plane (azimuth applied by caller), width along Z.
// shape(s)->half-width factor; serration teeth; V fold; arch (droop); twist; returns BufferGeometry with vertex colours (midrib/veins).
export function leafGeometry(T,{length=1,width=.3,shape=s=>Math.pow(Math.sin(Math.PI*Math.pow(s,.75)),.8),teeth=0,tooth=.08,fold=.25,rise=.5,arch=.9,twist=0,wave=0,segs=24,cols=8,color=0x5a7a3e,rib=0x8fa86a,edge=null,seed=1}={}){
  const g=new T.BufferGeometry(),a=[],cl=[],ix=[],c0=new T.Color(color),cr=new T.Color(rib),ce=edge!=null?new T.Color(edge):null,tmp=new T.Color();
  let r=0,h=0;const pts=[];for(let i=0;i<=segs;i++){const s=i/segs,th=rise+arch*s*s;pts.push([r,h,th]);r+=Math.sin(th)*length/segs;h+=Math.cos(th)*length/segs;}
  for(let i=0;i<=segs;i++){const s=i/segs,[R,H,th]=pts[i];let hw=width*shape(s);if(teeth){const ph=(s*teeth)%1;hw*=1-tooth*(ph<.7?ph/.7:(1-ph)/.3)*smooth(.05,.25,s);}
    for(let j=0;j<=cols;j++){const u=j/cols*2-1,tw=twist*s,w=u*hw*Math.cos(tw),n=fold*Math.abs(u)*hw+u*hw*Math.sin(tw)+wave*hw*Math.sin(s*17+seed)*u*u;
      a.push(R-n*Math.cos(th),H+n*Math.sin(th),w);const vein=Math.max(Math.exp(-u*u*120)*.9,.35*Math.pow(Math.abs(Math.sin((s*7-Math.abs(u)*1.4)*Math.PI)),18)*(1-Math.abs(u)));
      tmp.copy(c0).multiplyScalar(.9+.14*s).lerp(cr,vein);if(ce)tmp.lerp(ce,smooth(.78,1,Math.abs(u))*.8);cl.push(tmp.r,tmp.g,tmp.b);
      if(i<segs&&j<cols){const k=i*(cols+1)+j;ix.push(k,k+cols+1,k+1,k+1,k+cols+1,k+cols+2);}}}
  g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setAttribute('color',new T.Float32BufferAttribute(cl,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingBox();return g;
}
// Place a leaf mesh at stem point p with outward azimuth az (radians, around world Y) and an optional extra tilt.
export function placeLeaf(T,mesh,p,az,roll=0){mesh.position.copy(p);mesh.rotation.set(0,0,0);mesh.rotateY(-az);mesh.rotateX(roll);return mesh;}
// Head frame on stem tip: origin = tip, +Y = stem tangent. Never chain transforms onto head.add(...) (it returns head).
export function mountHead(T,group,curve,name='head',scale=1){const head=new T.Group();head.name=name;const tip=curve.getPoint(1);head.position.copy(tip);
  head.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),curve.getTangent(1).normalize());head.scale.setScalar(scale);group.add(head);return head;}
export const lerpHex=(T,a,b,t)=>new T.Color(a).lerp(new T.Color(b),t);
