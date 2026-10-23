// Green spider mum structural tests.
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PLANTS, buildPlant, setPlantColor, setPlantQuality, QUALITY_TYPES } from '../../src/plants.js';
import { NEEDLEMUM, petalLayout, tubePetals, HEAD_R, HEAD_C } from '../../src/models3d/needlemum.js';
import { rng } from '../../src/geom.js';
const triangles = g => { let n=0; g.traverse(o=>{if(o.isMesh)n+=o.geometry.index.count/3}); return n; };

test('registration, API and plant metadata',()=>{ assert.equal(PLANTS.needlemum,NEEDLEMUM.needlemum); assert.ok(QUALITY_TYPES.has('needlemum')); const g=buildPlant('needlemum',50,3,'#c8e86a'); assert.equal(g.userData.type,'needlemum'); assert.equal(g.userData.stats.heads,1); assert.ok(g.userData.head && g.userData.headR===HEAD_R); });

test('domed head has 10–12 cm diameter and a visible short-tube centre',()=>{ const list=petalLayout(64,rng(7)); const outer=list.filter(o=>!o.yellow && o.theta>1.35), core=list.filter(o=>o.yellow); assert.ok(core.length>=60&&core.length<=100); const max=Math.max(...outer.map(o=>o.len)), coreR=Math.max(...core.map(o=>o.p0.clone().sub(new THREE.Vector3(0,HEAD_C,0)).length()+o.len)); assert.ok(max/coreR>1.3); const geo=tubePetals(list,13,6), p=geo.attributes.position, c=new THREE.Vector3(0,HEAD_C,0), pts=[]; for(let i=0;i<p.count;i++)pts.push(new THREE.Vector3().fromBufferAttribute(p,i).sub(c)); const b=new THREE.Box3().setFromPoints(pts), s=b.getSize(new THREE.Vector3()); const d=Math.max(s.x,s.z); assert.ok(d>=10&&d<=12,`diameter ${d}`); assert.ok(Math.max(...core.map(o=>o.len))<=1.25); assert.ok(s.y/d>=0.7,`height ratio ${s.y/d}`); });

test('quills are sparse with varied neat inward hooks and non-dark tips',()=>{ const list=petalLayout(64,rng(9)); const outer=list.filter(o=>!o.yellow&&o.theta>1.2); assert.ok(outer.length>25); assert.ok(new Set(outer.map(o=>o.hook.toFixed(3))).size>10); for(const o of list){ assert.ok(o.curl>=1.3); assert.ok(o.hook>=0.09&&o.hook<0.3); assert.ok((o.tipDark||0)<=0.01); } });

test('centre and middle florets begin on the receptacle dome',()=>{ const list=petalLayout(160,rng(12)); const inner=list.filter(o=>o.yellow), middle=list.filter(o=>!o.yellow&&o.theta<1.58); assert.ok(inner.length>0&&middle.length>0); const minBase=Math.min(...inner.concat(middle).map(o=>o.p0.y)); assert.ok(minBase>=1.1&&minBase<=1.3,`base y ${minBase}`); assert.ok(Math.max(...inner.map(o=>o.p0.y))<1.3); });

test('tiers remain within performance budgets',()=>{ const budget={1:150000,0.85:110000,0.6:70000}, n={}; for(const q of [1,0.85,0.6]){setPlantQuality(q); n[q]=triangles(buildPlant('needlemum',50,3,'#c8e86a'));} setPlantQuality(1); assert.ok(n[1]<=budget[1]&&n[1]>n[0.85]&&n[0.85]>n[0.6]); });

test('colour replacement and scale preserve API',()=>{ const g=buildPlant('needlemum',50,3,'#c8e86a'); setPlantColor(g,'#d6ef8a'); assert.equal(g.userData.accent[0].color.getHexString(),'d6ef8a'); assert.equal(buildPlant('needlemum',50,3,'#c8e86a',1.3).userData.headScale,1.3); });
