// v2 (2026-11-14, Coding): old Coding form kept; colour = Gemini 4 saturated pink-purple (default), slightly broader rays for fullness.
// 大丽花 Dinner-plate dahlia (informal decorative, e.g. 'Café au Lait'), florist cut stem.
// Refs: refs/dahlia-dinnerplate-cut-show.jpg, refs/dahlia-cut-stems-bottles.jpg, refs/dahlia-cafe-au-lait-head.jpg.
// Structure: thick hollow stem, opposite pinnate leaves (3–5 ovate serrated leaflets) at nodes, a pair of side buds at the top
// node; head faces outward ~30°. ~140 broad ray florets on a 137.5° spiral, channelled (cupped), loosely twisted and wavy with
// reflexing tips (informal decorative), outer rays longest; inner rays incurved over the closed centre. Two rows of green
// involucral bracts: outer reflexed, inner wrapping the bud. Opening proceeds from the outside in.
import { bloomPalette } from './palette.js';
import {bendLine,tube,clamp,mix,smooth,triCount,disposeAll,rng,shellBatch,radialPoint,mountHead,leafGeometry,placeLeaf} from './common2.js';
export const meta={id:'dahlia',name:'大丽花',index:'B4',subtitle:'大丽花，花瓣由外向内一圈圈放开成大圆盘。',
  colors:[{id:'pink',label:'粉紫',hex:'#c23882'},{id:'cafe',label:'咖啡欧蕾',hex:'#f1d4c2'},{id:'yellow',label:'柠檬黄',hex:'#f3dd6a'},{id:'red',label:'深红',hex:'#a5172f'}],
  phases:[[.2,'含苞'],[.5,'外圈张开'],[.82,'半盘'],[2,'满盘']],labels:['含苞','外圈张开','半盘','满盘'],defaultOpening:.85};
const PAL={cafe:{main:0xe9a882,tip:0xf3d2b4,base:0xc9644f,inner:0xdc8a6e,back:0xdca084},yellow:{main:0xf2dc6a,tip:0xf7ec9e,base:0xe9b43a,inner:0xe2c24c,back:0xe9d77f},
  red:{main:0xa8162f,tip:0xb52a40,base:0x6e0b1d,inner:0x7d0e22,back:0x951a30},pink:{main:0xc23882,tip:0xe07cb8,base:0x5e0a39,inner:0x8a1656,back:0xb0397a}};
const N=130;
export function create(T,opts={}){
  const v=(x,y,z)=>new T.Vector3(x,y,z),group=new T.Group();group.name='dahlia';const R=rng(31);
  const stemMat=new T.MeshStandardMaterial({color:0x4c6a32,roughness:.62}),leafMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.5,side:T.DoubleSide});
  const petalMat=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.5,sheen:.12,sheenRoughness:.7,sheenColor:new T.Color(0xf3c4de)});
  const bractMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.6});
  // ~48 cm hollow stem; top bends so the plate faces outward like on the show bench.
  const stem=new T.CatmullRomCurve3([v(0,0,0),v(.05,1.4,0),v(.04,2.8,.03),v(.14,3.95,.02),v(.42,4.6,0),v(.6,4.82,0)]);
  group.add(new T.Mesh(new T.TubeGeometry(stem,60,.07,10,false),stemMat));
  // Pinnate leaf: petiole + terminal + 2 pairs of ovate serrated leaflets.
  const lshape=s=>Math.pow(Math.sin(Math.PI*Math.pow(s,.8)),.7);
  function pinnate(t,az,len){const p=stem.getPoint(t),d=v(Math.cos(az),.5,Math.sin(az)).normalize(),sd=v(-Math.sin(az),0,Math.cos(az));
    const pts=[p,p.clone().addScaledVector(d,len*.45),p.clone().addScaledVector(d,len*.8).add(v(0,-.06*len,0))];group.add(tube(T,pts,.022,stemMat,10,5));const rach=new T.CatmullRomCurve3(pts);
    const add=(q,a,L,rise)=>group.add(placeLeaf(T,new T.Mesh(leafGeometry(T,{length:L,width:L*.33,shape:lshape,teeth:9,tooth:.1,fold:.2,rise,arch:.9,twist:.1*(R()-.5),wave:.03,segs:14,cols:6,color:0x2e5024,rib:0x58773f,seed:a}),leafMat),q,a));
    add(rach.getPoint(1),az,len*.55,1.1);for(const[tt,sc]of[[.45,.7],[.8,.85]])for(const sg of[1,-1])add(rach.getPoint(tt),az+sg*1.0,len*.45*sc,1.25);}
  pinnate(.38,.4,.95);pinnate(.38,.4+Math.PI,.95);pinnate(.62,2.0,.62);pinnate(.62,2.0+Math.PI,.62);
  // Two side buds on short peduncles at the upper node (florists usually leave them on).
  const node=stem.getPoint(.7),buds=[];
  for(const sg of[1,-1]){const c=new T.CatmullRomCurve3([node,node.clone().add(v(-.04,.2,sg*.12)),node.clone().add(v(-.06,.38,sg*.17))]);group.add(new T.Mesh(new T.TubeGeometry(c,12,.03,6,false),stemMat));
    const b=mountHead(T,group,c,sg>0?'sideBudA':'sideBudB',1);const ball=new T.Mesh(new T.SphereGeometry(.05,12,10),stemMat);ball.scale.set(1,.9,1);ball.position.y=.07;b.add(ball);buds.push(b);}
  const head=mountHead(T,group,stem,'head');group.userData.stemTip=stem.getPoint(1);
  head.add(new T.Mesh(new T.SphereGeometry(.13,12,8),stemMat));
  const ctr=new T.Mesh(new T.SphereGeometry(.09,12,8),new T.MeshStandardMaterial({color:0xc9a43e,roughness:.8}));ctr.position.y=.12;head.add(ctr);
  const rays=shellBatch(T,N,7,4,petalMat,.88);head.add(rays.mesh);
  const bracts=shellBatch(T,16,4,2,bractMat,.8);head.add(bracts.mesh);
  for(const b of buds){const s=shellBatch(T,8,4,2,bractMat,.8);b.add(s.mesh);b.userData.br=s;}
  const P=[];for(let k=0;k<N;k++)P.push({tw:(R()<.5?-1:1)*(.5+.7*R()),wv:R()*6.28,len:.9+.2*R(),dt:(R()-.5)*.12});
  let opening=opts.opening??meta.defaultOpening,color=opts.color ?? 'pink';
  const C={},tmp=new T.Color(),gD=new T.Color(0x4d6b30),gL=new T.Color(0x8aa45e),o3=[0,0,0];
  const bractFn=(o,k,t,u,p,c)=>{const outer=k<8,az=k*(Math.PI/4)+(outer?0:Math.PI/8),so=smooth(.05,.5,o);
    const b0=outer?mix(1.2,1.9,so):mix(.8,1.25,so),b1=outer?mix(1.6,2.5,so):mix(-1.25,1.5,so),L=outer?.14:.42,line=bendLine(4,L,s=>b0+(b1-b0)*s,.1,-.04);line.at(t,o3);
    const hw=(outer?.045:.17)*Math.pow(Math.sin(Math.PI*clamp(t*.9+.1,0,1)),.7);radialPoint(az,o3,.03*u*u,u*hw,p);p[3]=.007;tmp.copy(gD).lerp(gL,t*.6);c[0]=tmp.r;c[1]=tmp.g;c[2]=tmp.b;};
  function update(){const o=opening;const cs=smooth(.75,1,o);ctr.scale.set(cs+.001,.6*cs+.001,cs+.001);ctr.visible=cs>.01;const palette=bloomPalette(T, PAL, color, 'main', ['main', 'tip', 'base', 'inner', 'back']);for(const k in palette)C[k]=(C[k]||new T.Color()).setHex(palette[k]);
    bracts.update((k,t,u,p,c)=>bractFn(o,k,t,u,p,c));for(const b of buds)b.userData.br.update((k,t,u,p,c)=>bractFn(0,k,t,u,p,c));
    rays.update((k,t,u,p,c)=>{const f=k/(N-1),q=P[k],az=k*2.39996,oo=smooth(0,1,o*1.5-f*.62+q.dt);
      const L=mix(1.05,.16,Math.pow(f,.68))*q.len*mix(.15,1,oo),W=L*mix(.40,.40,f),r0=mix(.16,.02,f),h0=mix(.02,.13,f);
      const ob0=mix(1.3,.18,Math.pow(f,.75)),ob1=mix(1.95,-.65,Math.pow(f,.9));// outer plate reflexes, centre stays incurved
      const b0=mix(mix(.4,.2,f),ob0,oo),b1=mix(mix(-1.3,-1.6,f),ob1,Math.pow(oo,1.2));
      const line=bendLine(7,L,s=>b0+(b1-b0)*s,r0,h0);t=1-(1-t)*(1-t);line.at(t,o3);
      const hw=W*(t<.5?.4+.6*smooth(0,.5,t):Math.pow(Math.max(0,1-Math.pow((t-.5)/.5,2.2)),1/2.2)); // broad blade, soft rounded tip
      const tw=q.tw*Math.pow(t,1.4)*oo,w=u*hw*Math.cos(tw);
      const chan=mix(.45,.3,oo)*W*u*u*(1-.5*smooth(.5,1,t)),roll=-.5*W*smooth(.55,1,Math.abs(u))*smooth(.4,1,t)*oo*(1-f*.8);// channelled blade, margins roll back near the tip
      const n=chan+roll+u*hw*Math.sin(tw)+.09*W*Math.sin(t*8+q.wv+u*2.5)*oo*(1-f*.6)*smooth(.15,.6,t);
      radialPoint(az,o3,n,w,p);p[3]=mix(.008,.005,f)*(1-.5*t);
      tmp.copy(C.main).lerp(C.inner,Math.pow(f,1.3)*.75).lerp(C.base,Math.exp(-t*4.5)*.7).lerp(C.tip,smooth(.6,1,t)*(1-f)*.6);
      tmp.lerp(gL,(1-oo)*.8*(1-.3*t));tmp.multiplyScalar(1-.04*(.5+.5*Math.cos(u*12+q.wv)));c[0]=tmp.r;c[1]=tmp.g;c[2]=tmp.b;});}
  update();
  return{group,meta,setOpening(x){opening=clamp(+x||0,0,1);update();},setColor(id){color=id;update();},getState(){return{flower:'dahlia',opening,color};},stats(){return{triangles:triCount(group)};},dispose(){disposeAll(group);}};
}
