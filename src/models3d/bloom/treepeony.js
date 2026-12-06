// v2 (2026-11-14, Coding): based on Gemini 4 (agy) tree peony; Coding fixes: stamens/cushion hidden in bud, irregular ruffled petals, smaller matte leaves.
// 牡丹 Paeonia suffruticosa — 花市切枝（半重瓣宽瓣型：老木质茎 + 绿带红当年生枝 + 二回三出深裂复叶 + 尖卵绿侧苞 + 紫黑瓣基斑金蕊大碗花头）
import { bloomPalette } from './palette.js';
import {clamp,mix,smooth,bendLine,placeArc,taperTube,revolve,builder,softLeaf,translucent,rnd,triCount,disposeAll} from './common.js';
import {shellBatch,radialPoint,mountHead} from './common2.js';

export const meta={
  id:'treepeony',
  name:'牡丹',
  index:'05',
  subtitle:'牡丹，从尖卵绿苞露粉到紫黑斑金蕊大碗盛开。',
  colors:[
    {id:'pink',label:'粉（洛阳红/赵粉）',hex:'#d64d7b'},
    {id:'yellow',label:'黄（海黄）',hex:'#e2c852'},
    {id:'whitepurple',label:'白（紫斑牡丹）',hex:'#eee7dc'}
  ],
  phases:[[.2,'花苞'],[.45,'初绽'],[.75,'浅碗'],[2,'盛开']],
  labels:['花苞','初绽','浅碗','盛开'],
  defaultOpening:.5
};

// 针对高亮场景调校：花瓣中部提高饱和度防泛白，瓣基斑采用深邃黑紫 (0x16071f~0x280b30) 直接过渡到主色，杜绝品红晕染
const PAL={
  pink:{
    base:0xb3225a,mid:0xc93470,upper:0xd95388,tip:0xe98fb4,back:0xbf3a6c, // v2: deeper 洛阳红-like pink
    flareCore:0x16071f,flareEdge:0x280b30,flareReach:.35,
    fil:0xd99a16,anther:0xf5bc16,carpel:0x5e8436,stigma:0x7e1634
  },
  yellow:{
    base:0xc6a224,mid:0xdcb938,upper:0xead060,tip:0xf4e496,back:0xcfb034,
    flareCore:0x180822,flareEdge:0x2a0d30,flareReach:.33,
    fil:0xd69414,anther:0xf2b414,carpel:0x62883a,stigma:0x821c32
  },
  whitepurple:{
    base:0xd5ccc0,mid:0xe4ddd2,upper:0xeee9e0,tip:0xf6f3ec,back:0xdad2c5,
    flareCore:0x15061e,flareEdge:0x260b2e,flareReach:.38,
    fil:0xd89818,anther:0xf4ba18,carpel:0x5e8436,stigma:0x781632
  }
};
PAL.white=PAL.whitepurple;

export function create(T,opts={}){
  const v=(x,y,z)=>new T.Vector3(x,y,z),Y=v(0,1,0);
  const group=new T.Group();
  group.name='treepeony';
  // 花头正面朝向方位角（+X/+Z对角方向）
  const frontAz=Math.PI*.25;
  group.userData.frontAz=frontAz;

  // ---- 材质定义（全程复用，不动态新建或销毁） ----
  const woodMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.88,side:T.DoubleSide});
  const shootMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,side:T.DoubleSide});
  // 叶片提高 roughness 至 0.82 消除强高光发白，叶背浅灰绿
  const leafMat=softLeaf(T,new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide}),{
    back:0x7d9270,backMix:.52,translucency:.1,flip:false
  });
  const sepalMat=softLeaf(T,new T.MeshStandardMaterial({vertexColors:true,roughness:.68,side:T.DoubleSide}),{
    back:0x68824c,backMix:.35,translucency:.18,flip:false
  });
  // 花瓣去除泛白 sheen，适度透光以完整保留深紫黑瓣基斑与中段饱和度
  const petalMat=translucent(T,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.50,side:T.DoubleSide
  }),.20);
  const carpelMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.65,side:T.DoubleSide});
  const filMat=new T.MeshStandardMaterial({color:0xd99a16,roughness:.48});
  const antherMat=new T.MeshStandardMaterial({color:0xf5bc16,roughness:.45,emissive:0x281800});

  function colorTube(mesh,seg,rad,fn){
    const g=mesh.geometry,P=g.attributes.position,C=new Float32Array(P.count*3),c=[0,0,0];
    for(let i=0;i<=seg;i++){
      const s=i/seg;
      for(let j=0;j<=rad;j++){
        const id=(i*(rad+1)+j)*3;
        fn(s,j/rad,c);
        C[id]=c[0];C[id+1]=c[1];C[id+2]=c[2];
      }
    }
    g.setAttribute('color',new T.BufferAttribute(C,3));
    g.computeBoundingBox();g.computeBoundingSphere();
    return mesh;
  }

  // ---- 1. 枝干：下部木质灰褐老枝 (y: 0 -> 2.08) + 上部绿带红当年生枝 (y: 2.08 -> 5.26) ----
  const woodCurve=new T.CatmullRomCurve3([
    v(0,0,0),
    v(-.04,.68,-.03),
    v(.01,1.38,-.01),
    v(.03,2.08,.03)
  ]);
  // 上部当年生茎向 frontAz (π/4) 自然前倾，末端切线倾角约 36°
  const shootCurve=new T.CatmullRomCurve3([
    v(.03,2.08,.03),
    v(-.03,2.96,.01),
    v(-.01,3.86,.04),
    v(.10,4.72,.10),
    v(.39,5.26,.39)
  ]);

  const woodMesh=taperTube(T,woodCurve,16,.078,8,woodMat,t=>
    1.1-.15*t+.11*Math.exp(-Math.pow((t-.28)/.04,2))+.12*Math.exp(-Math.pow((t-.68)/.04,2))+.14*smooth(.88,1,t)
  );
  const cW1=new T.Color(0x4d3f30),cW2=new T.Color(0x635241),cW3=new T.Color(0x3b2f24),tmpC=new T.Color();
  colorTube(woodMesh,16,8,(s,u,c)=>{
    const bark=Math.sin(s*38+u*12.56)*.5+.5;
    const node=Math.exp(-Math.pow((s-.28)/.045,2))+Math.exp(-Math.pow((s-.68)/.045,2));
    tmpC.copy(cW1).lerp(cW2,bark*.7+.2*s).lerp(cW3,clamp(node*.65,0,1));
    c[0]=tmpC.r;c[1]=tmpC.g;c[2]=tmpC.b;
  });
  group.add(woodMesh);

  const shootMesh=taperTube(T,shootCurve,28,.058,8,shootMat,t=>
    1.04-.24*t+.06*Math.exp(-Math.pow((t-.18)/.035,2))+.05*Math.exp(-Math.pow((t-.48)/.035,2))+.20*smooth(.90,1,t)
  );
  const cSg=new T.Color(0x49682e),cSr=new T.Color(0x7e322d),cSl=new T.Color(0x5c7c3a);
  colorTube(shootMesh,28,8,(s,u,c)=>{
    const sun=.5+.5*Math.cos((u*Math.PI*2)-frontAz);
    const nodeRed=Math.exp(-Math.pow((s-.12)/.06,2))+Math.exp(-Math.pow((s-.32)/.06,2))+Math.exp(-Math.pow((s-.52)/.06,2));
    const redAmt=clamp(smooth(.22,0,s)*.65+smooth(.70,1,s)*.58+nodeRed*.42+sun*.22,0,.85);
    tmpC.copy(cSg).lerp(cSl,s*.4).lerp(cSr,redAmt);
    c[0]=tmpC.r;c[1]=tmpC.g;c[2]=tmpC.b;
  });
  group.add(shootMesh);

  // 老茎节部休眠芽与当年生枝基部宿存芽鳞
  const scaleBuilder=builder();
  for(const [nt,az] of [[.28,1.1],[.68,4.2]]){
    const np=woodCurve.getPoint(nt);
    const dir=v(Math.cos(az)*.65,.76,Math.sin(az)*.65).normalize();
    const sd=v(-Math.sin(az),0,Math.cos(az));
    const up=new T.Vector3().crossVectors(dir,sd).normalize();
    scaleBuilder.grid(4,3,(s,u,p)=>{
      const hw=.032*Math.sin(Math.PI*Math.pow(s,.65));
      const q=np.clone().addScaledVector(dir,.09*s).addScaledVector(sd,u*hw).addScaledVector(up,-.055*(1-.4*s)+.018*(1-u*u));
      q.x+=Math.cos(az)*.052;q.z+=Math.sin(az)*.052;
      p[0]=q.x;p[1]=q.y;p[2]=q.z;
    },(s,u)=>{
      tmpC.copy(cW3).lerp(cSr,smooth(.4,1,s)*.5*(1-.3*u*u));
      return [tmpC.r,tmpC.g,tmpC.b];
    });
  }
  const jPt=woodCurve.getPoint(1);
  for(let k=0;k<6;k++){
    const a=k*1.047+.3,d=v(Math.cos(a)*.42,.9,Math.sin(a)*.42).normalize();
    const sd=v(-Math.sin(a),0,Math.cos(a)),up=new T.Vector3().crossVectors(d,sd).normalize();
    const b0=jPt.clone().add(v(Math.cos(a)*.052,-.03,Math.sin(a)*.052));
    scaleBuilder.grid(5,3,(s,u,p)=>{
      const hw=.044*Math.sin(Math.PI*Math.pow(s,.6));
      const q=b0.clone().addScaledVector(d,.21*s).addScaledVector(sd,u*hw).addScaledVector(up,-.03*s*s+.015*Math.abs(u));
      p[0]=q.x;p[1]=q.y;p[2]=q.z;
    },(s,u)=>{
      tmpC.copy(cW2).lerp(cSr,.55*smooth(.2,.9,s)).multiplyScalar(.85+.15*(1-u*u));
      return [tmpC.r,tmpC.g,tmpC.b];
    });
  }
  group.add(scaleBuilder.mesh(T,woodMat));

  // ---- 2. 二回三出复叶（加密平滑宽卵状披针形裂片，顶小叶 3 深裂，叶团总宽约 3.0 单位） ----
  const leafBuilder=builder();
  const cLeafDark=new T.Color(0x1b3616),cLeafMid=new T.Color(0x264622),cLeafTip=new T.Color(0x2d5028);
  const cVein=new T.Color(0x56763d),cLeafBronze=new T.Color(0x582f22);

  // 单枚平滑宽卵状披针形裂片：12×6 网格（144 面），基部平顺过渡无棱角
  function addLobeBlade(origin,dir,azRoll,len,wid,{arch=.38,fold=.15,twist=0,wave=.03,seed=1,isSide=0}={}){
    const f=dir.clone().normalize();
    const rawSide=Y.clone().cross(f);
    if(rawSide.lengthSq()<1e-6)rawSide.set(1,0,0);
    rawSide.normalize().applyAxisAngle(f,azRoll);
    const up=new T.Vector3().crossVectors(f,rawSide).normalize();
    const q=new T.Vector3();
    leafBuilder.grid(12,6,(s,u,p)=>{
      // 宽卵状披针形：中部饱满宽展，边缘平滑，先端柔和渐尖，基部略保留宽度以自然汇合
      const body=Math.sin(Math.PI*Math.pow(s,.60));
      const tipSmooth=1-.12*smooth(.74,1,s);
      const baseJoin=.16*(1-smooth(0,.26,s));
      const asym=isSide?(1+.10*isSide*u*(1-s)):1;
      const hw=wid*(Math.pow(body,.72)*tipSmooth+baseJoin)*asym;
      const tw=twist*s*smooth(0,.3,s);
      const cu=Math.cos(tw),su=Math.sin(tw),w=u*hw;
      // 基部 V 形折角平滑归零，使三深裂在基部共面无缝衔接
      const vFold=fold*Math.pow(Math.abs(u),.88)*hw*smooth(0,.22,s)*(1-.3*s);
      const droop=arch*len*s*s;
      const ripple=wave*hw*Math.sin(s*9+seed)*u*u;
      q.copy(origin)
        .addScaledVector(f,len*s)
        .addScaledVector(rawSide,w*cu)
        .addScaledVector(up,w*su+vFold-droop+ripple);
      p[0]=q.x;p[1]=q.y;p[2]=q.z;
    },(s,u)=>{
      const au=Math.abs(u);
      // 清晰淡黄绿主脉与侧脉
      const midrib=Math.exp(-u*u*110)*smooth(1,.04,s)*.92;
      const latPhase=(s*5.8-au*1.35)*Math.PI;
      const latVein=Math.pow(Math.max(0,Math.cos(latPhase)),18)*smooth(.08,.85,s)*smooth(.92,.12,au)*.42;
      const vein=clamp(Math.max(midrib,latVein),0,1);
      tmpC.copy(cLeafDark).lerp(cLeafMid,smooth(.15,.75,s)).lerp(cLeafTip,smooth(.72,1,s)*.45);
      tmpC.multiplyScalar(.90+.14*(1-au*au));
      tmpC.lerp(cVein,vein);
      const bronze=smooth(.10,0,s)*.38+smooth(.90,1,s)*smooth(.65,1,au)*.25;
      tmpC.lerp(cLeafBronze,bronze);
      return [tmpC.r,tmpC.g,tmpC.b];
    });
  }

  // 组装三深裂顶小叶 (nLobes=3) 或全缘宽卵披针形侧小叶 (nLobes=1)
  function addLobedLeaflet(basePt,dir,L,W,nLobes,seed,rollBase=0){
    const r0=rnd(seed)-.5,r1=rnd(seed+3.7)-.5;
    if(nLobes===3){
      // 中裂片（宽卵状披针形）
      const dMid=dir.clone().add(v(0,.05,0)).normalize();
      addLobeBlade(basePt,dMid,rollBase+.14*r0,L,W*.76,{
        arch:.38+.10*rnd(seed+1),fold:.15,twist:.22*r1,wave:.028,seed:seed+1.1
      });
      // 左右深裂片（基部与中裂片下 1/3 自然交叠成三深裂掌状整体，分叉角约 33°）
      for(const sgn of [-1,1]){
        const ang=sgn*(.56+.05*rnd(seed+sgn*2));
        const dLat=dir.clone().applyAxisAngle(Y,ang).add(v(0,-.03,0)).normalize();
        const oLat=basePt.clone().addScaledVector(dir,L*.04);
        addLobeBlade(oLat,dLat,rollBase+sgn*.12+.14*r1,L*(.82+.05*rnd(seed+sgn*5)),W*.66,{
          arch:.42+.12*rnd(seed+sgn*3),fold:.14,twist:.24*(rnd(seed+sgn*7)-.5),wave:.028,seed:seed+sgn*4.3,isSide:sgn
        });
      }
    }else{
      addLobeBlade(basePt,dir,rollBase+.18*r0,L,W*.78,{
        arch:.38+.12*rnd(seed+6),fold:.15,twist:.24*r1,wave:.028,seed:seed+6.2
      });
    }
  }

  // 生成二回三出复叶（控制叶柄与羽轴伸展度，使整枝叶团宽度稳定在 ~3.0 单位）
  function addBiternateLeaf(stemT,az,scaleLen,isUpper=false){
    const origin=shootCurve.getPoint(stemT);
    const outDir=v(Math.cos(az),0,Math.sin(az));
    const p1=origin.clone().addScaledVector(outDir,scaleLen*.20).add(v(0,scaleLen*.20,0));
    const p2=origin.clone().addScaledVector(outDir,scaleLen*.44).add(v(0,scaleLen*.26,0));
    const petioleCurve=new T.CatmullRomCurve3([origin,p1,p2]);
    const petMesh=taperTube(T,petioleCurve,8,.024*Math.sqrt(scaleLen/1.6),5,shootMat,t=>1-.28*t);
    colorTube(petMesh,8,5,(s,u,c)=>{
      const top=.5+.5*Math.sin(u*Math.PI*2);
      tmpC.copy(cSg).lerp(cSr,clamp(.55*(1-s)+.4*top,0,.85));
      c[0]=tmpC.r;c[1]=tmpC.g;c[2]=tmpC.b;
    });
    group.add(petMesh);

    const fwd=p2.clone().sub(p1).normalize();
    const branches=isUpper?[[0,0,.25]]:[[0,0,.28],[1,.92,.20],[-1,-.92,.20]];
    for(const [bIdx,bAng,rRatio] of branches){
      const bDir=fwd.clone().applyAxisAngle(Y,bAng).add(v(0,-.12*Math.abs(bIdx)-.04,0)).normalize();
      const rLen=scaleLen*rRatio;
      const rMid=p2.clone().addScaledVector(bDir,rLen*.52).add(v(0,.015,0));
      const rEnd=p2.clone().addScaledVector(bDir,rLen);
      const rachisCurve=new T.CatmullRomCurve3([p2,rMid,rEnd]);
      const rachisMesh=taperTube(T,rachisCurve,5,.014,4,shootMat,t=>1-.32*t);
      colorTube(rachisMesh,5,4,(s,u,c)=>{
        tmpC.copy(cSg).lerp(cSr,.35+.25*(1-s));
        c[0]=tmpC.r;c[1]=tmpC.g;c[2]=tmpC.b;
      });
      group.add(rachisMesh);

      const leafL=scaleLen*(bIdx===0?.37:.31); // v2: smaller lobes
      const leafW=leafL*.42;
      const seedBase=stemT*43+bIdx*13;
      // 羽片顶端：3深裂顶小叶 (3 lobes)
      addLobedLeaflet(rEnd,bDir,leafL,leafW,3,seedBase,.14*bIdx);
      // 羽片侧小叶：中羽片对生 2 枚侧小叶，侧羽片外侧生 1 枚宽侧小叶（保证叶量饱满且不杂乱）
      const sides=(bIdx===0||isUpper)?[-1,1]:[bIdx];
      for(const side of sides){
        const lOrigin=p2.clone().lerp(rEnd,.52);
        const lDir=bDir.clone().applyAxisAngle(Y,side*(.82+.08*rnd(seedBase+side))).add(v(0,-.10,0)).normalize();
        addLobedLeaflet(lOrigin,lDir,leafL*.80,leafW*.88,1,seedBase+side*19,side*.20);
      }
    }
  }

  // 5 枚互生复叶（4 枚二回三出复叶 + 1 枚上部三出叶，叶团宽度约 3.04 单位）
  addBiternateLeaf(.11,-.42,1.58,false);
  addBiternateLeaf(.27,2.18,1.64,false);
  addBiternateLeaf(.44,4.28,1.54,false);
  addBiternateLeaf(.61,1.42,1.38,false);
  addBiternateLeaf(.77,3.48,1.16,true);

  // ---- 3. 侧花梗与尖卵形绿萼包苞侧苞 ('sideBud' Group) ----
  const sideOrigin=shootCurve.getPoint(.56);
  const sideCurve=new T.CatmullRomCurve3([
    sideOrigin,
    sideOrigin.clone().add(v(-.15,.26,-.07)),
    sideOrigin.clone().add(v(-.30,.58,-.12)),
    sideOrigin.clone().add(v(-.38,.86,-.14))
  ]);
  const sideStemMesh=taperTube(T,sideCurve,12,.028,6,shootMat,t=>1-.18*t+.22*smooth(.82,1,t));
  colorTube(sideStemMesh,12,6,(s,u,c)=>{
    tmpC.copy(cSg).lerp(cSr,.38+.35*s);
    c[0]=tmpC.r;c[1]=tmpC.g;c[2]=tmpC.b;
  });
  group.add(sideStemMesh);

  // 侧花梗中部三深裂叶状苞片 (3 lobes)
  const sideLeafPt=sideCurve.getPoint(.42);
  addLobedLeaflet(sideLeafPt,v(-.78,.38,-.45).normalize(),.56,.26,3,91.3,-.18);

  // 一次性生成全部复叶网格（60 枚裂片 × 144 面 = 8640 面）
  group.add(leafBuilder.mesh(T,leafMat));

  // 挂载侧苞 Group（原点在侧花梗末端 sideBudTip）
  const sideBud=mountHead(T,group,sideCurve,'sideBud',1);
  group.userData.sideBudTip=sideCurve.getPoint(1).clone();

  const sbReceptacle=revolve(T,[[0,-.08],[.032,-.06],[.072,-.02],[.086,.02],[.06,.04],[0,.04]],10,sepalMat);
  {
    const g=sbReceptacle.geometry,P=g.attributes.position,C=new Float32Array(P.count*3);
    for(let i=0;i<P.count;i++){
      tmpC.copy(cSg).lerp(cSr,.25);
      C[i*3]=tmpC.r;C[i*3+1]=tmpC.g;C[i*3+2]=tmpC.b;
    }
    g.setAttribute('color',new T.BufferAttribute(C,3));
    g.computeBoundingBox();g.computeBoundingSphere();
  }
  sideBud.add(sbReceptacle);

  // 侧苞：5枚外包尖卵形绿萼 + 6枚内藏露缝花瓣
  const sideBudSepalBatch=shellBatch(T,5,8,5,sepalMat,.9);
  const sideBudPetalBatch=shellBatch(T,6,8,5,petalMat,.92);
  sideBud.add(sideBudSepalBatch.mesh);
  sideBud.add(sideBudPetalBatch.mesh);

  // ---- 4. 主花头 ('head' Group，原点在茎尖 stemTip，朝 frontAz 前倾约 36°) ----
  const head=mountHead(T,group,shootCurve,'head',1);
  // 精确对齐茎尖切线（向 frontAz 方向倾斜约 36°，正面迎向相机，侧面自然前俯不朝天）
  const headTilt=.45; // v2: 26° (was 36°) so the drooping outer guards stay within the head-on-tip check
  const headAxis=v(Math.sin(headTilt)*Math.cos(frontAz),Math.cos(headTilt),Math.sin(headTilt)*Math.sin(frontAz)).normalize();
  head.quaternion.setFromUnitVectors(Y,headAxis);
  group.userData.stemTip=shootCurve.getPoint(1).clone();

  // 花托 + 金黄雄蕊底座环垫 + 中央 6 枚霜绿心皮（带紫红卷曲鸡冠柱头）
  const centerBuilder=builder();
  const recProf=[[0,-.14],[.05,-.12],[.09,-.07],[.104,-.02],[.09,.02],[0,.02]];
  centerBuilder.grid(5,12,(s,u,p)=>{
    const idx=s*(recProf.length-1),i=Math.min(recProf.length-2,Math.floor(idx)),f=idx-i;
    const r=mix(recProf[i][0],recProf[i+1][0],f),h=mix(recProf[i][1],recProf[i+1][1],f);
    const a=(u*.5+.5)*Math.PI*2;
    p[0]=Math.cos(a)*r;p[1]=h;p[2]=Math.sin(a)*r;
  },(s)=>{
    tmpC.copy(cSg).lerp(cSr,.25+.35*(1-s));
    return [tmpC.r,tmpC.g,tmpC.b];
  });

  // 雄蕊基部金黄花盘垫（v2：单独成网格，随开放度缩放，花苞时完全藏在萼片内）
  const cCushIn=new T.Color(0x9e6418),cCushOut=new T.Color(0xd89c16);
  const cushionBuilder=builder();
  cushionBuilder.grid(4,12,(s,u,p)=>{
    const a=(u*.5+.5)*Math.PI*2;
    const r=mix(.055,.175,s);
    const h=.030+.024*Math.sin(Math.PI*s);
    p[0]=Math.cos(a)*r;p[1]=h;p[2]=Math.sin(a)*r;
  },(s)=>{
    tmpC.copy(cCushIn).lerp(cCushOut,s);
    return [tmpC.r,tmpC.g,tmpC.b];
  });

  // 中央 6 枚饱满绿心皮与鲜明紫红柱头
  const cCarpelBase=new T.Color(0x527530),cCarpelLight=new T.Color(0x749948),cStigma=new T.Color(0x821636);
  for(let k=0;k<6;k++){
    const az=k*1.0472+.18;
    const cx=Math.cos(az)*.040,cz=Math.sin(az)*.040;
    centerBuilder.grid(8,6,(s,u,p)=>{
      const a=(u*.5+.5)*Math.PI*2;
      const r=s<.76
        ? .036*Math.sin(Math.PI*Math.pow(s/.76,.56))*(1-.12*Math.cos(a-az))
        : .015*(1+.65*Math.sin((s-.76)/.24*Math.PI));
      const bend=s<.68?s*.016:.011+.034*Math.pow((s-.68)/.32,1.5);
      const h=.024+.148*s;
      p[0]=cx+Math.cos(az)*bend+Math.cos(a)*r;
      p[1]=h;
      p[2]=cz+Math.sin(az)*bend+Math.sin(a)*r;
    },(s)=>{
      if(s>.72){
        tmpC.copy(cCarpelLight).lerp(cStigma,smooth(.72,.84,s));
      }else{
        tmpC.copy(cCarpelBase).lerp(cCarpelLight,smooth(0,.68,s));
      }
      return [tmpC.r,tmpC.g,tmpC.b];
    });
  }
  head.add(centerBuilder.mesh(T,carpelMat));
  const cushion=cushionBuilder.mesh(T,carpelMat);cushion.name='stamenCushion';head.add(cushion);

  // ---- 5. 萼片与外苞片（7 枚：5 枚宽大舟形绿萼片紧包尖卵花苞 + 2 枚叶状长尖外苞片） ----
  const sepalBatch=shellBatch(T,7,9,6,sepalMat,.9);
  head.add(sepalBatch.mesh);
  const sepalMeta=[...Array(7)].map((_,k)=>({
    az:k<5?(k*1.2566+.25):((k-5)*3.1416+.95),
    isBract:k>=5,
    L:k<5?.46:.54,
    W:k<5?.162:.125,
    r0:k<5?.104:.118,
    seed:k*3.7+1.2
  }));

  // ---- 6. 浓密蓬松金黄雄蕊大团（380 枚，盛开直径约 0.48 = 花径 1.78 的 0.27） ----
  const NS=380;
  const filGeo=new T.CylinderGeometry(.0058,.0088,1,3,1,true);
  filGeo.translate(0,.5,0);
  const antGeo=new T.CylinderGeometry(.0145,.0165,.086,4,1,true);
  antGeo.rotateZ(.24);
  const filMesh=new T.InstancedMesh(filGeo,filMat,NS);
  const antMesh=new T.InstancedMesh(antGeo,antherMat,NS);
  head.add(filMesh);
  head.add(antMesh);

  const stamens=[...Array(NS)].map((_,k)=>{
    const tRing=(k+.5)/NS;
    // 黄金角螺旋排布于 r ∈ [0.058, 0.182] 的浓密环带内
    const a=k*2.399963;
    const rb=mix(.058,.182,Math.pow(tRing,.58));
    // 中圈饱满隆起成蓬松金黄圆垫，内外略低
    const dome=Math.sin(Math.PI*clamp((tRing-.02)/.96,0,1));
    const len=(.115+.068*dome)*(.84+.32*rnd(k*3.1+.7));
    const leanRnd=.82+.36*rnd(k*7.3+2.1);
    const curveDir=a+(rnd(k*5.9)-.5)*.45;
    const spin=(rnd(k*11.3)-.5)*1.6;
    return {a,rb,len,tRing,leanRnd,curveDir,spin};
  });

  // ---- 7. 3 轮共 22 枚超宽半重瓣花瓣（14×12 网格：基部加密保紫黑斑，边缘深波浪皱褶缺刻） ----
  const NP=22;
  const petalBatch=shellBatch(T,NP,14,12,petalMat,.93);
  head.add(petalBatch.mesh);

  // 3 轮宽大花瓣：[枚数, 轮序号wIdx, 基础长度L, 基础半宽W (总宽2W > L), 盛开基部半径r0, 盛开基部高度h0]
  // 内中轮基部 r0 ∈ [0.128, 0.165]，使 t∈[0.16, 0.38] 的深紫黑斑完整伸出雄蕊团 (R≈0.23) 之外
  const WHORLS=[
    [7, 0, .82, .45, .196, -.016],
    [8, 1, .75, .41, .162,  .010],
    [7, 2, .66, .35, .128,  .036]
  ];
  const petals=[];
  let pIdx=0;
  for(const [cnt,wIdx,baseL,baseW,r0Open,h0Open] of WHORLS){
    const wNorm=wIdx/2; // 0 = 外轮, 0.5 = 中轮, 1.0 = 内轮
    for(let k=0;k<cnt;k++,pIdx++){
      const r1=rnd(pIdx*11.3+1),r2=rnd(pIdx*19.7+3),r3=rnd(pIdx*29.1+7);
      const r4=rnd(pIdx*37.9+5),r5=rnd(pIdx*43.1+9);
      // 同轮内按序微错位防穿插，同时大幅随机化方位角、长宽、倾角与边缘波浪相位
      const subOff=(k/cnt)*.018;
      const azOffset=wIdx*.48+(wIdx%2)*.27;
      const az=(k/cnt)*Math.PI*2+azOffset+(r1-.5)*.55; // v2: stronger jitter breaks concentric rings
      petals.push({
        k:pIdx,wIdx,wNorm,subOff,
        az,
        L:baseL*(.80+.38*r1),
        W:baseW*(.82+.36*r2),
        r0Open:r0Open-subOff+(r3-.5)*.03,
        h0Open:h0Open+subOff*.45+(r4-.5)*.03,
        // 花苞态(o=0)所有花瓣紧缩于 r0 ∈ [0.044, 0.084]，完全收納在绿萼 (r0=0.104) 内部
        r0Bud:mix(.084,.044,wNorm)-subOff*.35,
        h0Bud:mix(-.010,.028,wNorm)+subOff*.25,
        tiltJit:(r4-.5)*.34,
        twistJit:(r5-.5)*.45,
        waveFreq:1.5+1.6*r2,waveAmp:.24+.12*r5,tipShift:(r5-.5)*.2,oShift:(r2-.5)*.1,
        notchU1:-.46+.22*r1,
        notchU2:.04+.18*r3,
        notchU3:.48+.20*r4,
        seed:pIdx*2.71+r3*6.28,
        r1,r2,r3,r4,r5
      });
    }
  }

  // ---- 状态与就地更新函数（零新对象分配） ----
  let opening=clamp(opts.opening??meta.defaultOpening,0,1);
  let color=opts.color ?? 'pink';

  const cBase=new T.Color(),cMid=new T.Color(),cUpper=new T.Color(),cTip=new T.Color(),cBack=new T.Color();
  const cFlareCore=new T.Color(),cFlareEdge=new T.Color();
  const cSepG=new T.Color(0x466829),cSepTip=new T.Color(0x5f8238),cSepRed=new T.Color(0x6e2b30);
  const cWork=new T.Color(),o3=[0,0,0];
  const m4=new T.Matrix4(),qRot=new T.Quaternion(),qSpin=new T.Quaternion(),vPos=new T.Vector3(),vScale=new T.Vector3(),vDir=new T.Vector3();

  function update(){
    const o=opening;
    const P=bloomPalette(T, PAL, color, 'mid', ['base', 'mid', 'upper', 'tip', 'back']);
    cBase.setHex(P.base);
    cMid.setHex(P.mid);
    cUpper.setHex(P.upper);
    cTip.setHex(P.tip);
    cBack.setHex(P.back);
    cFlareCore.setHex(P.flareCore);
    cFlareEdge.setHex(P.flareEdge);
    filMat.color.setHex(P.fil);
    antherMat.color.setHex(P.anther);

    // 1) 更新主花头萼片：
    // o=0 时 5 枚宽舟形绿萼紧包花苞并在顶端汇合成尖卵顶，仅在萼片缝隙露粉；随盛开向外翻展
    const sepOpen=smooth(0,.46,o);
    sepalBatch.update((k,t,u,p,c)=>{
      const sp=sepalMeta[k];
      const th0=sp.isBract?mix(.68,1.52,sepOpen):mix(.54,1.42,sepOpen);
      const th1=sp.isBract?mix(-.25,2.05,sepOpen):mix(-.72,1.88,sepOpen);
      const line=bendLine(8,sp.L,s=>mix(th0,th1,Math.pow(s,.84)),sp.r0,-.028);
      line.at(t,o3);
      // 尖卵形宽萼片：基部与中部宽阔包拢，先端急收成尖顶
      const widthEnv=sp.isBract
        ? Math.sin(Math.PI*Math.pow(t,.62))*(1-.22*t)
        : Math.sin(Math.PI*Math.pow(t,.54))*(1-.18*smooth(.72,1,t));
      const hw=sp.W*widthEnv;
      const cup=.032*(1-u*u)*Math.sin(Math.PI*t);
      const wrap=mix(1.05,.62,sepOpen);
      radialPoint(sp.az,o3,cup,u*hw,p,wrap);
      if(p[1]<-.32)p[1]=-.32;
      p[3]=.0055*(1-.6*u*u)*(1-.5*t);
      const edgeRed=smooth(.62,1,Math.abs(u))*.45+smooth(.82,1,t)*.35;
      cWork.copy(cSepG).lerp(cSepTip,t*.48).lerp(cSepRed,edgeRed);
      c[0]=cWork.r;c[1]=cWork.g;c[2]=cWork.b;
    });

    // 2) 更新主花头 22 枚超宽半重瓣花瓣：
    petalBatch.update((k,t,u,p,c)=>{
      const pt=petals[k];
      const wNorm=pt.wNorm; // 0(外轮) -> 0.5(中轮) -> 1(内轮)
      const localO=smooth(0,1,clamp((o-wNorm*.12-pt.oShift*smooth(0,.3,o))/.88,0,1));
      const cupStage=smooth(0,.46,o);
      const fullStage=smooth(.32,1,o);

      // 纵向网格坐标加密基部：使 t∈[0, 0.36] 映射至 sBase∈[0, 0.27]（保证瓣基紫黑斑有 6 行高密度网格）
      const tMap=t<.36?t*.75:.27+(t-.36)*(.73/.64);
      const uu=u*u,au=Math.abs(u);

      // 花瓣上缘不规则浅缺刻 (2~3 处缺口) 与扇圆轮廓（仅在盛开与上缘生效，花苞态收尖）
      const notch1=.062*Math.exp(-Math.pow((u-pt.notchU1)/.10,2));
      const notch2=.054*Math.exp(-Math.pow((u-pt.notchU2)/.09,2));
      const notch3=.058*Math.exp(-Math.pow((u-pt.notchU3)/.10,2));
      const crenate=.046*(.5-.5*Math.cos(u*Math.PI*(2.6+.4*pt.r4)+pt.seed))*(1-.25*uu);
      const marginCut=(notch1+notch2+notch3+crenate)*smooth(.56,1,tMap)*smooth(.15,.7,localO);
      const roundCorner=(.16+.06*pt.r3)*uu*uu;
      const s=clamp(tMap*(1-roundCorner)-marginCut,0,1);

      // 基部半径与高度按轮次严格有序插值
      const r0=mix(pt.r0Bud,pt.r0Open,cupStage);
      const h0=mix(pt.h0Bud,pt.h0Open,cupStage);
      // 花苞态(o=0)花瓣较短 (.50*L)，完全藏在绿萼内，仅在萼片缝隙与尖端微露粉
      const L=pt.L*mix(.50,1,smooth(0,.48,o));

      // 中心线倾角曲线 theta(x)：
      // o=0: 尖卵形紧包锥体
      const thBud0=mix(.44,.26,wNorm);
      const thBud1=mix(-.62,-.40,wNorm);
      // o=0.5: 宽口大浅碗（内轮也充分张开，正面一眼看见金蕊与紫黑斑）
      const thCup0=mix(1.28,.88,wNorm)+pt.tiltJit*.6;
      const thCup1=mix(.74,.38,wNorm)+pt.tiltJit*.5;
      // o=1.0: 平展大碗形（直径 ~1.84，外轮近水平托底，中内轮层叠舒展）
      const thOpen0=mix(1.52,1.06,wNorm)+pt.tiltJit;
      const thOpen1=mix(1.18,.62,wNorm)+pt.tiltJit*.85;

      const line=bendLine(12,L,x=>{
        const tb=mix(thBud0,thBud1,Math.pow(x,.80));
        const tc=mix(thCup0,thCup1,Math.pow(x,.70));
        const to=mix(thOpen0,thOpen1,Math.pow(x,.66));
        const tMid=mix(tb,tc,cupStage);
        return mix(tMid,to,fullStage);
      },r0,h0);
      line.at(s,o3);

      // 超宽倒卵大扇形半宽分布（盛开时宽长比 > 1.06，花苞时收窄成尖卵瓣尖）
      const budPinch=mix(1-.55*smooth(.65,1,tMap),1,cupStage);
      const fanWidth=(.16+.84*Math.pow(Math.sin(Math.PI*.5*Math.min(1,s/.72)),.72))*(1-.05*smooth(.80,1,s))*budPinch;
      const W=pt.W*mix(.42,1,localO);
      const hw=W*fanWidth;

      // 法向起伏：浅碗内凹 + 边缘 2~3 个大波峰深波浪 + 细碎皱褶 + 扭转起伏
      const cupDepth=W*mix(.24,.10,fullStage)*(.55+.9*pt.r3)*(1-uu)*Math.sin(Math.PI*Math.pow(s,.68));
      const bigWaveAmp=W*(pt.waveAmp+.06*wNorm)*smooth(.12,.88,localO)*Math.pow(tMap,1.3)*(.20+.80*uu);
      const bigWave=bigWaveAmp*Math.sin(u*Math.PI*pt.waveFreq+pt.seed+tMap*1.4);
      const fineCrinkle=W*(.06+.05*pt.r1)*localO*smooth(.42,1,tMap)*(.25+.75*au)*Math.sin(u*Math.PI*5.6-pt.seed*1.7+tMap*3.5);
      const notchCurl=-W*.08*marginCut;
      const twistOff=W*pt.twistJit*localO*u*tMap+W*.22*(pt.r4-.5)*localO*smooth(.3,1,tMap)*(u+.6*uu); // v2: one-sided lift/fold per petal
      const nOffset=cupDepth+bigWave+fineCrinkle+notchCurl+twistOff;

      // wrap 从花苞态的 1.25（紧裹成卵形）过渡到盛开态的 0.36（平展宽大扇瓣）
      const wrap=mix(1.25,.36,localO);
      const azSpin=pt.az+.10*(pt.r3-.5)*localO*s;
      radialPoint(azSpin,o3,nOffset,u*hw,p,wrap);
      if(p[1]<-.32)p[1]=-.32;

      p[3]=.0042*(1-.62*uu)*(1-.55*s*s);

      // ---- 顶点着色：饱和柔粉中部 + 鲜明深紫黑火焰状瓣基斑 ----
      const ts=pt.tipShift;cWork.copy(cBase).lerp(cMid,smooth(.18,.52,tMap)).lerp(cUpper,smooth(.48+ts,.78+ts,tMap)).lerp(cTip,smooth(.74+ts,1+ts*.5,tMap)*(.75+.5*pt.r3>1?1:.75+.5*pt.r3));
      // 放射丝绸细脉纹
      const veinRipple=.048*(.5+.5*Math.cos(u*32+tMap*2.5))*smooth(.10,.92,tMap);
      cWork.multiplyScalar(1-veinRipple);

      // 瓣基深紫黑斑 (0x16071f~0x280b30)：
      // 内中轮斑块覆盖 tMap ∈ [0, 0.34] 且放射出火焰/羽状细纹直达 tMap ≈ 0.44（伸出雄蕊团外），外轮护瓣斑较小
      const envU=clamp((.78-au)/.26,0,1);
      const baseSpan=(pt.wIdx===0?.21:(pt.wIdx===1?.32:.35))*(1-.36*uu)*envU;
      const flame1=.068*Math.pow(.5+.5*Math.cos(u*24+pt.seed*2),1.6);
      const flame2=.048*Math.pow(.5+.5*Math.sin(u*42-pt.seed*1.5),2.0);
      const centerTongue=.045*Math.exp(-uu*16);
      const totalReach=baseSpan+(flame1+flame2+centerTongue)*envU;

      // 锐利边界直接从深紫黑过渡到花瓣色，不产生品红晕圈
      const inFeather=smooth(totalReach+.018,totalReach-.024,tMap)*envU;
      const inCore=smooth(baseSpan+.014,baseSpan-.032,tMap)*envU;
      const flareVis=mix(.25,1,smooth(.06,.35,o));
      cWork.lerp(cFlareEdge,inFeather*.96*flareVis);
      cWork.lerp(cFlareCore,inCore*.99*flareVis);

      // 花苞态(o->0)最外轮花瓣中下部背腹微带青绿萼色，仅在窄缝与顶端露出粉意
      if(pt.wIdx===0){
        const budGreen=(1-smooth(0,.32,o))*smooth(.78,.15,tMap)*(1-.30*smooth(.65,1,au));
        cWork.lerp(cSepTip,budGreen*.72);
      }

      c[0]=cWork.r;c[1]=cWork.g;c[2]=cWork.b;
    });

    // 3) 更新 380 枚浓密金黄雄蕊矩阵（盛开时形成直径约 0.48 的蓬松金黄圆垫）
    const stOpen=smooth(.12,.68,o);
    // v2: cushion grows from a tiny disc (r≤.035) inside the closed bud
    const cs=mix(.2,1,stOpen);cushion.scale.set(cs,mix(.5,1,stOpen),cs);
    for(let k=0;k<NS;k++){
      const st=stamens[k];
      const rScale=mix(.22,1,stOpen);
      const rb=st.rb*rScale;
      const lean=mix(.05,(.14+.58*st.tRing)*st.leanRnd,stOpen);
      const len=st.len*mix(.3,1,stOpen);
      vDir.set(Math.cos(st.curveDir)*Math.sin(lean),Math.cos(lean),Math.sin(st.curveDir)*Math.sin(lean)).normalize();
      vPos.set(Math.cos(st.a)*rb,.028+.018*(1-st.tRing),Math.sin(st.a)*rb);
      qRot.setFromUnitVectors(Y,vDir);
      vScale.set(1,len,1);
      m4.compose(vPos,qRot,vScale);
      filMesh.setMatrixAt(k,m4);

      vPos.addScaledVector(vDir,len);
      qSpin.setFromAxisAngle(vDir,st.spin);
      qRot.premultiply(qSpin);
      const as=mix(.35,1,stOpen);vScale.set(as,as,as);
      m4.compose(vPos,qRot,vScale);
      antMesh.setMatrixAt(k,m4);
    }
    filMesh.instanceMatrix.needsUpdate=true;
    antMesh.instanceMatrix.needsUpdate=true;
    filMesh.computeBoundingBox();filMesh.computeBoundingSphere();
    antMesh.computeBoundingBox();antMesh.computeBoundingSphere();

    // 4) 更新侧苞 (sideBud)：尖卵形绿萼紧包，仅在缝隙与尖端露一丝花色
    const sbSwell=mix(0,.16,o);
    sideBudSepalBatch.update((k,t,u,p,c)=>{
      const az=k*1.2566+.35;
      const line=bendLine(6,.34,s=>mix(.52+.10*sbSwell,-.68+.18*sbSwell,Math.pow(s,.82)),.076,-.016);
      line.at(t,o3);
      const hw=.118*Math.sin(Math.PI*Math.pow(t,.54))*(1-.16*smooth(.72,1,t));
      radialPoint(az,o3,.020*(1-u*u),u*hw,p,1.04);
      p[3]=.004*(1-.5*u*u);
      const edgeR=smooth(.60,1,Math.abs(u))*.45+smooth(.78,1,t)*.30;
      cWork.copy(cSepG).lerp(cSepTip,t*.45).lerp(cSepRed,edgeR);
      c[0]=cWork.r;c[1]=cWork.g;c[2]=cWork.b;
    });
    sideBudPetalBatch.update((k,t,u,p,c)=>{
      const az=k*1.0472+.18;
      const r0=.052-.004*(k%2);
      const line=bendLine(6,.31,s=>mix(.42+.08*sbSwell,-.58+.16*sbSwell,Math.pow(s,.80)),r0,0);
      line.at(t,o3);
      const hw=.092*Math.sin(Math.PI*Math.pow(t,.58))*(1-.45*smooth(.68,1,t));
      radialPoint(az,o3,.014*(1-u*u),u*hw,p,1.15);
      p[3]=.0035*(1-.5*u*u);
      cWork.copy(cMid).lerp(cTip,smooth(.55,1,t)).lerp(cSepTip,smooth(.62,.12,t)*.55);
      c[0]=cWork.r;c[1]=cWork.g;c[2]=cWork.b;
    });
  }

  update();

  return{
    group,
    setOpening(x){
      opening=clamp(+x||0,0,1);
      update();
    },
    setColor(id){
      color=id;
      update();
    },
    getState(){
      return{opening,color};
    },
    stats(){
      return{triangles:triCount(group)};
    },
    dispose(){
      disposeAll(group);
    }
  };
}
