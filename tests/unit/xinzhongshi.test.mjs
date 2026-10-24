import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SCENES, isPhotoScene, parseScenePrefs } from '../../src/app/scene-prefs.js';
import { buildXinzhongshiStage, buildXinzhongshiCyclorama, xinzhongshiFrameBounds } from '../../src/stage/xinzhongshi.js';

test('新中式场景已注册并可解析偏好', () => {
  assert.equal(SCENES.xinzhongshi, '新中式');
  assert.equal(isPhotoScene('xinzhongshi'), true);
  assert.equal(parseScenePrefs('{"scene":"xinzhongshi"}').scene, 'xinzhongshi');
});

test('新中式小几包含台面、壸门牙板和四条腿', () => {
  const s = buildXinzhongshiStage();
  const names = [];
  s.group.traverse(o => { if (o.name) names.push(o.name); });
  assert.equal(names.filter(n => n === 'xinzhongshi-leg').length, 4);
  assert.equal(names.filter(n => n === 'xinzhongshi-apron').length, 4);
  assert.equal(s.topY, 62);
  assert.ok(new THREE.Box3().setFromObject(s.group).max.y >= 62);
  const cyc = buildXinzhongshiCyclorama();
  assert.ok(cyc.getObjectByName('xinzhongshi-wall'));
});

test('新中式取景包围盒覆盖台面与花束并把腿脚留在画面外', () => {
  const b = xinzhongshiFrameBounds({ groundY: -62, vesselTop: 36, bouquetTop: 108, bouquetRadius: 18, tableHalfW: 29, tableHalfD: 23 });
  assert.equal(b.top, 108);
  assert.equal(b.bottom, -21.7);
  assert.ok(b.top >= 108 && b.bottom <= 0);
  assert.ok(b.center[1] > b.bottom && b.center[1] < b.top);
  assert.ok(b.halfW >= 29 && b.halfD >= 23);
  assert.ok(-62 < b.bottom, '地面及腿脚应落在取景盒下方');
});
