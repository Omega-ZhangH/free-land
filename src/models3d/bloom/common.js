// Shared procedural helpers. Pure functions of an injected THREE namespace (T) so modules run in browser or Node.
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const mix=(a,b,t)=>a+(b-a)*t;
export const smooth=(e0,e1,x)=>{const t=clamp((x-e0)/(e1-e0),0,1);return t*t*(3-2*t);};
// Fixed-topology deformable sheet: vertices are rewritten in place on every update (no new geometry).
export function sheet(T,nu,nv,mat){
  const n=(nu+1)*(nv+1),g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(new Float32Array(n*3),3));
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3),3));
  const ix=[];for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=i*(nv+1)+j,b=a+nv+1;ix.push(a,b,a+1,a+1,b,b+1);}
  g.setIndex(ix);const mesh=new T.Mesh(g,mat);const p=[0,0,0],c=[0,0,0];
  return{mesh,update(fn){const P=g.attributes.position.array,C=g.attributes.color.array;let k=0;
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){fn(i/nu,j/nv*2-1,p,c);P[k]=p[0];P[k+1]=p[1];P[k+2]=p[2];C[k]=c[0];C[k+1]=c[1];C[k+2]=c[2];k+=3;}
    g.attributes.position.needsUpdate=true;g.attributes.color.needsUpdate=true;g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();}};
}
// Planar centerline in (radius, height) integrated from an inclination theta(s) measured from the flower axis.
export function bendLine(n,L,thetaFn,r0=0,h0=0){
  const r=new Float32Array(n+1),h=new Float32Array(n+1),th=new Float32Array(n+1);r[0]=r0;h[0]=h0;th[0]=thetaFn(0);
  for(let i=1;i<=n;i++){const t=thetaFn((i-.5)/n);r[i]=r[i-1]+Math.sin(t)*L/n;h[i]=h[i-1]+Math.cos(t)*L/n;th[i]=thetaFn(i/n);}
  return{at(s,out){const f=clamp(s,0,1)*n,i=Math.min(n-1,Math.floor(f)),w=f-i;out[0]=mix(r[i],r[i+1],w);out[1]=mix(h[i],h[i+1],w);out[2]=mix(th[i],th[i+1],w);return out;}};
}
// Wrap a tangential arc-length w around the flower axis at radius R (makes buds close and petals overlap like real whorls).
export function placeArc(az,R,h,w,out){const d=clamp(w/Math.max(Math.abs(R),.03),-2.9,2.9);out[0]=Math.cos(az+d)*R;out[1]=h;out[2]=Math.sin(az+d)*R;return out;}
export function tube(T,pts,r,mat,seg=32,rad=8){const m=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),seg,r,rad,false),mat);return m;}
// Static strap/lanceolate leaf with V fold, rising then arching (tulip, lily).
export function strapLeaf(T,mat,{base,az,length,width,arch=.6,fold=.3,rise=.12,segs=26,cols=8,tipPow=.7}){
  const line=bendLine(segs,length,s=>mix(rise,rise+arch*1.7,s*s));const g=new T.BufferGeometry(),a=[],ix=[],o=[0,0,0];
  for(let i=0;i<=segs;i++){const s=i/segs;line.at(s,o);const hw=width*Math.pow(Math.sin(Math.PI*Math.pow(s,tipPow)),.75)*(.55+.45*smooth(0,.2,s));
    for(let j=0;j<=cols;j++){const u=j/cols*2-1,w=u*hw,f=fold*Math.abs(u)*hw;const R=o[0]-f*Math.cos(o[2]),h=o[1]+f*Math.sin(o[2]);
      a.push(base.x+Math.cos(az)*R-Math.sin(az)*w,base.y+h,base.z+Math.sin(az)*R+Math.cos(az)*w);if(i<segs&&j<cols){const n=i*(cols+1)+j;ix.push(n,n+cols+1,n+1,n+1,n+cols+1,n+cols+2);}}}
  g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setIndex(ix);g.computeVertexNormals();return new T.Mesh(g,mat);
}
export function colorOf(T,hex){return new T.Color(hex);}
export function triCount(root){let n=0;root.traverse(o=>{if(!o.geometry)return;const g=o.geometry,c=g.index?g.index.count/3:g.attributes.position.count/3;n+=c*(o.isInstancedMesh?o.count:1);});return Math.round(n);}
export function disposeAll(root){const mats=new Set();root.traverse(o=>{o.geometry?.dispose();if(o.material)[].concat(o.material).forEach(m=>mats.add(m));});mats.forEach(m=>m.dispose());}
// ---- Added 2026-11-10 for peony / tree peony ----
// Deterministic pseudo-random in [0,1).
export const rnd=i=>{const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x);};
// Petal with real thickness: front + back surface offset from a mid-surface along its normal, rim stitched (rounded edge shading).
// fn(t,u,p,c) writes the mid-surface point p and front colour c[0..2]; optional c[3..5] = back colour (else front*backMul).
export function thickSheet(T,nu,nv,mat,{thick=.014,edgeThin=.55,tipThin=.4,backMul=.93,midNormals=false}={}){
  const R=nv+1,n=(nu+1)*R,g=new T.BufferGeometry(),P=new Float32Array(n*6),C=new Float32Array(n*6),M=new Float32Array(n*3),N=new Float32Array(n*3);
  g.setAttribute('position',new T.BufferAttribute(P,3));g.setAttribute('color',new T.BufferAttribute(C,3));
  const ix=[];for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=i*R+j,b=a+R;ix.push(a,b,a+1,a+1,b,b+1);ix.push(n+a,n+a+1,n+b,n+a+1,n+b+1,n+b);}
  const per=[];for(let j=0;j<=nv;j++)per.push(j);for(let i=1;i<=nu;i++)per.push(i*R+nv);for(let j=nv-1;j>=0;j--)per.push(nu*R+j);for(let i=nu-1;i>=1;i--)per.push(i*R);
  for(let k=0;k<per.length;k++){const a=per[k],b=per[(k+1)%per.length];ix.push(a,n+a,b,b,n+a,n+b);}
  g.setIndex(ix);const mesh=new T.Mesh(g,mat);const p=[0,0,0],c=[0,0,0,-1,0,0];
  return{mesh,update(fn){let k=0;
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){c[3]=-1;fn(i/nu,j/nv*2-1,p,c);M[k]=p[0];M[k+1]=p[1];M[k+2]=p[2];
      C[k]=c[0];C[k+1]=c[1];C[k+2]=c[2];const b=n*3+k;if(c[3]>=0){C[b]=c[3];C[b+1]=c[4];C[b+2]=c[5];}else{C[b]=c[0]*backMul;C[b+1]=c[1]*backMul;C[b+2]=c[2]*backMul;}k+=3;}
    // mid-surface normals by central differences; fall back to the previous row where the tip collapses to a point
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const id=(i*R+j)*3,i0=Math.max(0,i-1)*R+j,i1=Math.min(nu,i+1)*R+j,j0=i*R+Math.max(0,j-1),j1=i*R+Math.min(nv,j+1);
      const ax=M[i1*3]-M[i0*3],ay=M[i1*3+1]-M[i0*3+1],az=M[i1*3+2]-M[i0*3+2],bx=M[j1*3]-M[j0*3],by=M[j1*3+1]-M[j0*3+1],bz=M[j1*3+2]-M[j0*3+2];
      let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;const l=Math.hypot(nx,ny,nz);
      if(l>1e-12){N[id]=nx/l;N[id+1]=ny/l;N[id+2]=nz/l;}else if(i>0){const q=id-R*3;N[id]=N[q];N[id+1]=N[q+1];N[id+2]=N[q+2];}else{N[id]=0;N[id+1]=1;N[id+2]=0;}}
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const id=(i*R+j)*3,t=i/nu,u=Math.abs(j/nv*2-1),h=thick*.5*(1-edgeThin*u*u)*(1-tipThin*t*t);
      for(let a=0;a<3;a++){P[id+a]=M[id+a]+N[id+a]*h;P[n*3+id+a]=M[id+a]-N[id+a]*h;}}
    g.attributes.position.needsUpdate=true;g.attributes.color.needsUpdate=true;
    // midNormals: front = +N, back = -N (rim takes the face normals and colours, so no bright 'glass' edge line)
    if(midNormals){if(!g.attributes.normal)g.setAttribute('normal',new T.BufferAttribute(new Float32Array(n*6),3));const NA=g.attributes.normal.array;for(let k=0;k<n*3;k++){NA[k]=N[k];NA[n*3+k]=-N[k];}g.attributes.normal.needsUpdate=true;}
    else g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();}};
}
// Taper an existing TubeGeometry in place: radius scale f(t) along the curve (t = ring / tubularSegments). Returns the mesh.
export function taperTube(T,curve,seg,radius,rad,mat,f){const g=new T.TubeGeometry(curve,seg,radius,rad,false),P=g.attributes.position,c=new T.Vector3(),q=new T.Vector3();
  for(let i=0;i<=seg;i++){curve.getPointAt(i/seg,c);const k=f(i/seg);for(let j=0;j<=rad;j++){const id=i*(rad+1)+j;q.fromBufferAttribute(P,id).sub(c).multiplyScalar(k).add(c);P.setXYZ(id,q.x,q.y,q.z);}}
  g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return new T.Mesh(g,mat);}
// Shader tweaks (opt-in, per material): back-face tint for leaves (lighter grey-green underside instead of black) and cheap
// translucency (light coming through from behind a petal/leaf lights the visible side). No extra render pass.
export function softLeaf(T,mat,{back=0x9fb38a,backMix=.55,translucency=.35,flip=false}={}){mat.userData.back=new T.Color(back);
  mat.onBeforeCompile=sh=>{sh.uniforms.uBack={value:mat.userData.back};sh.uniforms.uBackMix={value:backMix};sh.uniforms.uTrans={value:translucency};
    sh.fragmentShader='uniform vec3 uBack;uniform float uBackMix;uniform float uTrans;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      if(${flip?'':'!'}gl_FrontFacing) diffuseColor.rgb=mix(diffuseColor.rgb,uBack,uBackMix);`).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) { reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[ i ].color * uTrans * max( 0.0, -dot( normal, directionalLights[ i ].direction ) ); }
      #pragma unroll_loop_end
      #endif
      reflectedLight.indirectDiffuse += diffuseColor.rgb * uTrans * 0.25;`);};
  mat.customProgramCacheKey=()=>'softLeaf'+flip+backMix+translucency;mat.needsUpdate=true;return mat;}
export function translucent(T,mat,amount=.35){mat.onBeforeCompile=sh=>{sh.uniforms.uTrans={value:amount};sh.fragmentShader='uniform float uTrans;\n'+sh.fragmentShader.replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      #pragma unroll_loop_start
      for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) { reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[ i ].color * uTrans * max( 0.0, -dot( normal, directionalLights[ i ].direction ) ); }
      #pragma unroll_loop_end
      #endif`);};mat.customProgramCacheKey=()=>'translucent'+amount;mat.needsUpdate=true;return mat;}
// Static mesh builder: many leaflets / bracts merged into one geometry (one draw call per material).
export function builder(){const a=[],ix=[],col=[];return{a,ix,col,
  grid(S,C,fn,color){const base=a.length/3,p=[0,0,0];for(let i=0;i<=S;i++)for(let j=0;j<=C;j++){fn(i/S,j/C*2-1,p);a.push(p[0],p[1],p[2]);if(color){const cc=color(i/S,j/C*2-1);col.push(cc[0],cc[1],cc[2]);}
    if(i<S&&j<C){const n=base+i*(C+1)+j;ix.push(n,n+C+1,n+1,n+1,n+C+1,n+C+2);}}},
  mesh(T,mat){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));if(col.length)g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(ix);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();return new T.Mesh(g,mat);}};}
// One leaflet / leaf segment into a builder. o=base point, dir=length direction, side=width direction (T.Vector3).
// width(s) profile: lanceolate by default; arch bends the blade down along its length; fold = V along midrib.
export function leafletInto(T,b,o,dir,side,len,wid,{S=12,C=4,arch=.18,fold=.12,twist=0,peak=.42,sharp=.8,wave=0,seed=0,colorFn}={}){
  const f=dir.clone().normalize(),sd=side.clone().sub(f.clone().multiplyScalar(side.dot(f))).normalize(),up=new T.Vector3().crossVectors(sd,f).normalize();const q=new T.Vector3(),a=Math.log(.5)/Math.log(peak);
  b.grid(S,C,(s,u,p)=>{const hw=wid*Math.pow(Math.sin(Math.PI*Math.pow(s,a)),sharp)+wid*.03*(1-s);
    const tw=twist*s,cu=Math.cos(tw),su=Math.sin(tw),w=u*hw;q.copy(o).addScaledVector(f,len*s).addScaledVector(sd,w*cu).addScaledVector(up,w*su+fold*Math.abs(u)*hw-arch*len*s*s+wave*hw*Math.sin(s*9+seed)*u*u);p[0]=q.x;p[1]=q.y;p[2]=q.z;},colorFn);
}
// Lathe-like static revolve (receptacles, bud sheaths) as a plain mesh.
export function revolve(T,pts,seg,mat){return new T.Mesh(new T.LatheGeometry(pts.map(([r,h])=>new T.Vector2(r,h)),seg),mat);}
