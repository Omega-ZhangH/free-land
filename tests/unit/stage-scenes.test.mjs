// 场景 A 木展台 / 场景 B 中式几架：偏好、瓶花默认场景、台面尺寸与空格 / 壸门
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { parseScenePrefs, DEFAULT_SCENE, SCENES, VASE_TEMPLATE_SCENE, WOOD_PLINTH, CHINESE_MING_TABLE, isPinghuaTemplate, sceneForTemplate, stageFitScale, photoFrameBounds, PLINTH_KEYS } from '../../src/app/scene-prefs.js';
import { PLINTH_IDS } from '../../src/stage/plinths.js';
import { TEMPLATES } from '../../src/templates.js';
import {
  STAGE_A, STAGE_B, humenY, woodColumnAabbs, openingProbe, aabbHasPoint,
  buildWoodColumn, buildMingTable, buildCyclorama, PHOTO_LIGHTS,
  directionalViewDepth, MING_KEY_SHADOW_PAD,
} from '../../src/stage/photo-stages.js';

const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const rectOf = (b) => ({ x0: b.ox - b.w / 2, x1: b.ox + b.w / 2, z0: b.oz - b.d / 2, z1: b.oz + b.d / 2 });

test('现有场景仍是可选项，默认首屏仍是微缩展台', () => {
  assert.equal(DEFAULT_SCENE, 'miniature');
  assert.equal(SCENES.miniature, '微缩展台');
  assert.equal(SCENES.studio, '工作室木桌');
  assert.equal(WOOD_PLINTH, 'wood_plinth');
  assert.equal(CHINESE_MING_TABLE, 'chinese_ming_table');
  assert.equal(SCENES.wood_plinth, '木展台');
  assert.equal(SCENES.chinese_ming_table, '中式几架');
  assert.equal(STAGE_A.id, WOOD_PLINTH);
  assert.equal(STAGE_B.id, CHINESE_MING_TABLE);
  assert.equal(VASE_TEMPLATE_SCENE, CHINESE_MING_TABLE);
  assert.deepEqual(parseScenePrefs('{"scene":"wood_plinth","plinth":"slate","time":"morning"}'), { scene: 'wood_plinth', plinth: 'slate', time: 'morning' });
  assert.deepEqual(parseScenePrefs('{"scene":"chinese_ming_table"}'), { scene: 'chinese_ming_table', plinth: 'wood', time: 'afternoon' });
  assert.equal(parseScenePrefs('{"scene":"moon"}').scene, 'miniature');
  assert.equal(parseScenePrefs('{"scene":"stageB"}').scene, 'miniature');
  assert.ok(!PLINTH_IDS.includes('wood_plinth') && !PLINTH_KEYS.includes('chinese_ming_table'), '新场景不是底座 id，不改 MODEL 与四种底座');
});

test('index.html 可切换两套新场景，原按钮顺序保留', () => {
  const html = read('index.html');
  assert.match(html, /id="scene-seg"><button data-scene="miniature" class="active">微缩展台<\/button><button data-scene="studio">/);
  assert.match(html, /data-scene="wood_plinth">木展台<\/button><button data-scene="chinese_ming_table">中式几架<\/button>/);
});

test('模板 stage 选中展台；没有该字段时瓶花用中式几架', () => {
  assert.equal(sceneForTemplate(null), null);
  assert.equal(sceneForTemplate({ name: '立真' }), null);
  assert.equal(isPinghuaTemplate({ vessel: 'suiban' }), false);
  assert.equal(sceneForTemplate({ vessel: 'basket' }), null);
  assert.equal(sceneForTemplate({ form: '盛花', vessel: 'meiping' }), null);
  assert.equal(sceneForTemplate({ stage: 'wood_plinth', form: '盛花', vessel: 'suiban' }), 'wood_plinth');
  assert.equal(sceneForTemplate({ stage: 'chinese_ming_table' }), 'chinese_ming_table');
  assert.equal(sceneForTemplate({ stage: 'miniature', vessel: 'meiping' }), 'miniature');
  assert.equal(sceneForTemplate({ stage: 'not_a_stage', vessel: 'meiping' }), 'chinese_ming_table');
  assert.equal(sceneForTemplate({ form: '瓶花' }), 'chinese_ming_table');
  assert.equal(sceneForTemplate({ vessel: 'meiping' }), 'chinese_ming_table');
  assert.equal(sceneForTemplate({ vessel: 'goblet' }), 'chinese_ming_table');
  for (const k of ['ikkarin', 'goblet_crescent', 'round_dome', 'modern_free']) {
    assert.equal(sceneForTemplate(TEMPLATES[k]), 'chinese_ming_table', k);
    assert.equal(TEMPLATES[k].stage, undefined, `${k} 模板文件不写 stage，由场景侧给默认`);
  }
  for (const k of ['rishin', 'keisha', 'triangle', 'lshape', 'crescent', 'lotus_suiban']) {
    assert.equal(sceneForTemplate(TEMPLATES[k]), null, k);
  }
});

test('台面按器皿放大，但普通瓶保持实物尺寸', () => {
  assert.equal(stageFitScale(5.7, STAGE_A.width / 2, STAGE_A.depth / 2), 1);
  assert.equal(stageFitScale(6, STAGE_B.topW / 2, STAGE_B.topD / 2), 1);
  const wide = stageFitScale(30, 17, 17);
  assert.ok(wide > 1 && Math.abs(wide - (31.6 / 17)) < 1e-9);
});

test('摄影棚取景盖住台脚到花顶，台子加作品约占画面七成', () => {
  const b = photoFrameBounds({ standH: STAGE_A.height, bouquetTop: 48, bouquetRadius: 14, halfTop: 20 });
  const half = (48 - -STAGE_A.height) / 2;
  assert.ok(b.center[1] < 48 && b.center[1] > -STAGE_A.height);
  assert.ok(b.radius >= half * 1.35 && b.radius <= half * 1.5, b.radius / half);
  assert.ok(b.center[1] - b.radius <= -STAGE_A.height + 1, '取景盖住台脚');
});

test('场景 A：两个竖盒错开立在地上，左前底部是横槽，顶面约两倍花器宽', () => {
  const { front, back } = STAGE_A;
  assert.ok(front.h < back.h, '左前较矮，右后较高');
  assert.ok(front.h > front.w && back.h > back.w, '都是竖长方盒');
  assert.ok(front.ox < back.ox && front.oz > back.oz, '左前 / 右后错开');
  const slotW = front.w - front.t * 2;
  const slotH = front.slotY1 - front.slotY0;
  assert.ok(slotW > slotH * 1.6, '开口是横槽，不是方孔');
  assert.ok(front.slotY1 < front.h * 0.5, '横槽在盒的下半部');
  const parts = woodColumnAabbs();
  const probe = openingProbe();
  assert.ok(parts.every(p => !aabbHasPoint(p, probe)), '横槽中心不被结构块填上');
  assert.ok(parts.every(p => Math.abs(p.min[1]) < 1e-6 || p.min[1] > 0), '没有叠在另一只盒子上面的块');
  assert.ok(parts.some(p => p.role.startsWith('front') && p.min[1] === 0));
  assert.ok(parts.some(p => p.role.startsWith('back') && p.min[1] === 0));
  const seat = rectOf(back);
  assert.ok(seat.x0 < 0 && seat.x1 > 0 && seat.z0 < 0 && seat.z1 > 0, '花器落点在较高盒顶面上');
  const frontBox = rectOf(front);
  const overlap = !(frontBox.x1 <= seat.x0 || seat.x1 <= frontBox.x0 || frontBox.z1 <= seat.z0 || seat.z1 <= frontBox.z0);
  assert.equal(overlap, false, '两只盒子并排，不互相穿插');
  const vaseW = 19.3;
  assert.ok(back.w / vaseW > 1.7 && back.w / vaseW < 2.3, back.w / vaseW);
  const built = buildWoodColumn(STAGE_A, 'low');
  built.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(built.group);
  assert.ok(Math.abs(box.max.y - back.h) < 0.08, box.max.y);
  assert.ok(Math.abs(box.min.y) < 1e-4, box.min.y);
  const point = new THREE.Vector3(...probe);
  let hit = false;
  let capMat = null;
  built.group.traverse(o => {
    if (!o.isMesh || o.name === 'photo-contact') return;
    if (o.name === 'wood-back-cap') capMat = o.material;
    const b = new THREE.Box3().setFromObject(o);
    if (b.containsPoint(point)) hit = true;
  });
  assert.equal(hit, false);
  assert.equal(built.topY, back.h);
  assert.equal(built.halfW, back.w / 2);
  assert.equal(capMat.type, 'MeshStandardMaterial');
  assert.ok(capMat.roughness >= 0.7);
  assert.equal(capMat.color.getHex(), 0xc4a06a, '中暖橡木，不是胡桃');
});

test('场景 B：矮宽小几，直腿，牙板壸门中间拱起', () => {
  const ratio = STAGE_B.height / STAGE_B.topW;
  assert.ok(ratio >= 0.8 && ratio <= 1, ratio);
  assert.ok(STAGE_B.topW > 40);
  assert.ok(STAGE_B.archRise / STAGE_B.apronH > 0.7, '壸门拱起占牙板大部分');
  assert.ok(STAGE_B.inset > 4, '腿内收，不像方凳');
  assert.ok(STAGE_B.hoof > 1.3, '脚端外撇成马蹄');
  assert.equal(humenY(0, STAGE_B.archRise), 0);
  assert.equal(humenY(1, STAGE_B.archRise), 0);
  assert.ok(humenY(0.5, STAGE_B.archRise) > humenY(0.15, STAGE_B.archRise));
  assert.ok(humenY(0.5, STAGE_B.archRise) < STAGE_B.apronH, '拱起后牙板正中仍留一条边');
  const built = buildMingTable();
  built.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(built.group);
  assert.ok(Math.abs(box.max.y - STAGE_B.height) < 0.15, box.max.y);
  assert.ok(Math.abs(box.min.y) < 1e-4, box.min.y);
  const legs = [];
  built.group.traverse(o => { if (o.name === 'ming-leg') legs.push(o); });
  assert.equal(legs.length, 4);
  const y0 = STAGE_B.height - STAGE_B.topT - STAGE_B.apronH;
  const y1 = STAGE_B.height - STAGE_B.topT;
  const voidY = y0 + 0.8;
  const solidY = y1 - 0.55;
  const miss = new THREE.Raycaster(new THREE.Vector3(0, voidY, 40), new THREE.Vector3(0, 0, -1));
  const hit = new THREE.Raycaster(new THREE.Vector3(0, solidY, 40), new THREE.Vector3(0, 0, -1));
  const aprons = [];
  built.group.traverse(o => { if (o.name === 'ming-apron') aprons.push(o); });
  assert.equal(aprons.length, 4);
  assert.equal(miss.intersectObjects(aprons, false).length, 0, '壸门拱内是空的');
  assert.ok(hit.intersectObjects(aprons, false).length >= 1, '拱顶以上的牙板还在');
  assert.equal(built.topY, STAGE_B.height);
  assert.equal(built.halfW, STAGE_B.topW / 2);
  let topMat = null;
  built.group.traverse(o => { if (o.name === 'ming-top') topMat = o.material; });
  assert.equal(topMat.type, 'MeshStandardMaterial');
  assert.equal(topMat.color.getHex(), 0x4a382c, '深色木，不是全黑漆');
  assert.ok(topMat.roughness >= 0.5);
  const flags = {};
  built.group.traverse(o => {
    if (o.isMesh) flags[o.name] = { cast: o.castShadow, receive: o.receiveShadow };
  });
  assert.equal(flags['ming-top'].cast, true);
  assert.equal(flags['ming-top'].receive, true);
  assert.equal(flags['ming-leg'].cast, true);
  assert.equal(flags['ming-leg'].receive, true);
  assert.equal(flags['ming-apron'].cast, true);
  if (flags['photo-contact']) {
    assert.equal(flags['photo-contact'].cast, false, '台面暗斑不投影');
    assert.equal(flags['photo-contact'].receive, false);
  }
  assert.match(read('src/stage/photo-stages.js'), /mesh\.receiveShadow = false;\n  mesh\.castShadow = false;\n  mesh\.name = 'photo-contact'/);
  const cyc = buildCyclorama('chinese_ming_table');
  assert.equal(cyc.castShadow, false);
  assert.equal(cyc.receiveShadow, true, '地面网格能接收实影，不是另贴的假影子');
  assert.equal(cyc.material.type, 'MeshStandardMaterial');
  const woodCyc = buildCyclorama('wood_plinth');
  const woodBox = new THREE.Box3().setFromObject(woodCyc);
  const mingBox = new THREE.Box3().setFromObject(cyc);
  assert.ok(Math.abs(woodBox.max.x - 270) < 1, woodBox.max.x);
  assert.ok(mingBox.max.x > 2400, mingBox.max.x);
  // 60° 机位的左上角光线要打在中式墙上，不能从旧的侧边漏出去。
  const origin = new THREE.Vector3(416, 217, 240);
  const aim = new THREE.Vector3(-920, 56, -66);
  const dir = aim.clone().sub(origin).normalize();
  const sideHit = new THREE.Raycaster(origin, dir).intersectObject(cyc, false)[0];
  assert.ok(sideHit, '±60° 的画面角要落在无缝背景上');
  assert.ok(sideHit.point.x < -800, sideHit.point.x);
  assert.equal(new THREE.Raycaster(origin, dir).intersectObject(woodCyc, false).length, 0);
});

test('木展台光线保持已通过的参数', () => {
  const L = PHOTO_LIGHTS.wood_plinth;
  assert.equal(L.elev, 62);
  assert.equal(L.az, -28);
  assert.equal(L.keyI, 1.35);
  assert.equal(L.fillI, 0.72);
  assert.equal(L.shadow, 0.09);
  assert.equal(L.shadowRadius, 7);
  assert.equal(L.exp, 1.02);
  assert.equal(L.bg, 0xe6e8ea);
});

test('中式几架主光阴影停在桌面外，瓶影落点还在地面更远处', () => {
  const L = PHOTO_LIGHTS.chinese_ming_table;
  assert.equal(L.elev, 82);
  assert.equal(L.az, -30);
  // 瓶口以上约 70 cm 的花，影子要落在台面里，而不是越过后沿落到地上。
  const elev = L.elev * Math.PI / 180;
  const az = L.az * Math.PI / 180;
  const dist = 190;
  const h = Math.cos(elev) * dist;
  const light = { x: Math.sin(az) * h, y: Math.sin(elev) * dist, z: Math.cos(az) * h };
  const target = { x: 0, y: STAGE_B.height + 18, z: 0 };
  const dx = target.x - light.x;
  const dy = target.y - light.y;
  const dz = target.z - light.z;
  const len = Math.hypot(dx, dy, dz);
  const flowerH = 70;
  const t = (STAGE_B.height - (STAGE_B.height + flowerH)) / (dy / len);
  const hitX = (dx / len) * t;
  const hitZ = (dz / len) * t;
  assert.ok(Math.abs(hitX) < STAGE_B.topW / 2 - 2, hitX);
  assert.ok(Math.abs(hitZ) < STAGE_B.topD / 2 - 2, hitZ);
  const depth = (p) => directionalViewDepth(light, target, p);
  const hw = STAGE_B.topW / 2;
  const hd = STAGE_B.topD / 2;
  const y = STAGE_B.height;
  let table = 0;
  let farCorner = null;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = { x: sx * hw, y, z: sz * hd };
      const d = depth(p);
      if (d > table) { table = d; farCorner = p; }
    }
  }
  const far = table + MING_KEY_SHADOW_PAD;
  const ray = {
    x: (farCorner.x - light.x) / Math.hypot(farCorner.x - light.x, farCorner.y - light.y, farCorner.z - light.z),
    y: (farCorner.y - light.y) / Math.hypot(farCorner.x - light.x, farCorner.y - light.y, farCorner.z - light.z),
    z: (farCorner.z - light.z) / Math.hypot(farCorner.x - light.x, farCorner.y - light.y, farCorner.z - light.z),
  };
  const drop = (farCorner.y - 0) / Math.max(0.2, -ray.y);
  const floorPoint = { x: farCorner.x + ray.x * drop, y: 0, z: farCorner.z + ray.z * drop };
  const floorD = depth(floorPoint);
  assert.ok(far > table);
  assert.ok(far < floorD - 20, `far ${far.toFixed(1)} 应停在地面瓶影 ${floorD.toFixed(1)} 之前`);
  assert.ok(Math.hypot(dx, dy, dz) > 0 && len > 0);
});
