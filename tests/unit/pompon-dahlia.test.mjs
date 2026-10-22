// 绒球大丽花灰模：注册、形态、材质与三档细分。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { POMPON_DAHLIA, buildPomponDahliaHead, pomponLayout } from '../../src/models3d/pomponDahlia.js';
const tris = g => { let n=0; g.traverse(o=>{if(o.isMesh)n+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3}); return n; };
function ext(g){g.updateMatrixWorld(true); const b=new THREE.Box3().setFromObject(g), s=b.getSize(new THREE.Vector3()); return s;}
test('绒球大丽花注册并可构建',()=>{ assert.equal(PLANTS.pomponDahlia,POMPON_DAHLIA.pomponDahlia); assert.ok(QUALITY_TYPES.has('pomponDahlia')); const g=buildPlant('pomponDahlia',40,2); assert.equal(g.userData.stats.heads,1); assert.equal(g.userData.type,'pomponDahlia'); });
test('花头球形、尺寸与花瓣计数',()=>{ for(const seed of [1,2,7]) { const g=buildPomponDahliaHead(seed,{tier:'high'}), s=ext(g); assert.ok(Math.max(s.x,s.y,s.z)>=4.7&&Math.max(s.x,s.y,s.z)<=5.3); const avg=(s.x+s.y+s.z)/3; for(const v of [s.x,s.y,s.z]) assert.ok(v/avg>.82&&v/avg<1.18); assert.equal(g.userData.stats.florets,150); assert.equal(g.userData.stats.rows,1); g.traverse(o=>{if(o.isMesh) for(const v of o.geometry.attributes.position.array) assert.ok(Number.isFinite(v));}); }});
test('灰色不随换色改变且三档三角形递减',()=>{ const g=buildPlant('pomponDahlia',40,3,'#ff00aa'); const before=[]; g.traverse(o=>{if(o.isMesh)before.push(o.material.color.getHex())}); setPlantColor(g,'#ff00aa'); const after=[]; g.traverse(o=>{if(o.isMesh)after.push(o.material.color.getHex())}); assert.deepEqual(after,before); const a=[]; for(const q of [1,.85,.6]){setPlantQuality(q);a.push(tris(buildPlant('pomponDahlia',40,3)));} setPlantQuality(1); assert.ok(a[0]>a[1]&&a[1]>a[2]); });
test('花瓣口朝向球面外侧且花心有闭合花蕾',()=>{ const {florets,closedBuds}=pomponLayout(2); assert.ok(florets.length>0); for(const {mouthAxis,normal} of florets) assert.ok(mouthAxis.dot(normal)>.9); assert.ok(closedBuds.filter(b=>b.theta<.35).length>=10); });
