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
  buildWoodColumn, buildMingTable,
} from '../../src/stage/photo-stages.js';

const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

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

test('摄影棚取景盖住台脚到花顶，中心在两者之间', () => {
  const b = photoFrameBounds({ standH: STAGE_A.height, bouquetTop: 48, bouquetRadius: 14, halfTop: 20 });
  assert.ok(b.center[1] < 48 && b.center[1] > -STAGE_A.height);
  assert.ok(b.radius >= (48 - -STAGE_A.height) / 2);
});

test('场景 A：宽 40cm、高 75cm，侧面方形空格是空的', () => {
  assert.equal(STAGE_A.width, 40);
  assert.equal(STAGE_A.height, 75);
  const parts = woodColumnAabbs();
  const probe = openingProbe();
  assert.ok(parts.every(p => !aabbHasPoint(p, probe)), '空格中心不被结构块填上');
  const cap = parts.find(p => p.role === 'cap');
  assert.equal(cap.max[1], 75);
  assert.ok(probe[1] > 0 && probe[1] < 75);
  const built = buildWoodColumn(STAGE_A, 'low');
  built.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(built.group);
  assert.ok(Math.abs(box.max.y - 75) < 0.08, box.max.y);
  assert.ok(Math.abs((box.max.x - box.min.x) - 40) < 0.2);
  assert.ok(Math.abs((box.max.z - box.min.z) - 40) < 0.2);
  const point = new THREE.Vector3(...probe);
  let hit = false;
  built.group.traverse(o => {
    if (!o.isMesh || o.name === 'photo-contact') return;
    const b = new THREE.Box3().setFromObject(o);
    if (b.containsPoint(point)) hit = true;
  });
  assert.equal(hit, false);
  assert.equal(built.topY, 75);
  assert.equal(built.halfW, 20);
});

test('场景 B：几面略窄，直腿，牙板壸门中间拱起', () => {
  assert.ok(STAGE_B.topW <= 36 && STAGE_B.topW < STAGE_A.width);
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
  assert.ok(built.halfW < STAGE_A.width / 2);
});
