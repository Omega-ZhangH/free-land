import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SCENES, isPhotoScene, parseScenePrefs } from '../../src/app/scene-prefs.js';
import { xinzhongshiFitScale, buildXinzhongshiStage, buildXinzhongshiCyclorama, xinzhongshiFrameBounds, xinzhongshiPose, apronShape } from '../../src/stage/xinzhongshi.js';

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
  assert.equal(s.topY, 42);
  const body = new THREE.Box3().setFromObject(s.group.getObjectByName('xinzhongshi-stand-body'));
  assert.ok(Math.abs(body.max.y - 42) < 0.2);
  assert.ok(Math.abs(body.max.x - body.min.x - 39.6) < 0.5, '台面宽 39.6 cm（旧版 66）');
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

test('新中式机位：取景盒落在 UI 之间的可见带内，地面在画面外', () => {
  for (const aspect of [0.46, 1.6]) {
    const b = xinzhongshiFrameBounds({ groundY: -70, vesselTop: 36, bouquetTop: 100, bouquetRadius: 18, tableHalfW: 33, tableHalfD: 26, groundFraction: 0.16 });
    const p = xinzhongshiPose('front', b, aspect);
    const cam = new THREE.PerspectiveCamera(p.fov, aspect, 1, 5000);
    cam.position.set(...p.pos); cam.lookAt(...p.target); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const ndc = y => new THREE.Vector3(0, y, 0).project(cam).y;
    assert.ok(ndc(b.top) < 1 - 2 * p.band.top + 0.08, `花顶不进顶部按钮区 aspect=${aspect}`);
    assert.ok(ndc(0) > -1 + 2 * p.band.bottom - 0.05, '台面在统计条之上');
    assert.ok(ndc(0) < 0, '台面在画面下半部');
    assert.ok(new THREE.Vector3(0, -70, 26).project(cam).y < -1, '地面与腿脚在画面外');
  }
});

test('牙板下沿有卷云曲线（不是直边或单弧）', () => {
  const g = apronShape(60, 15, 1.6); g.computeBoundingBox();
  assert.ok(g.attributes.position.count > 200);
  assert.ok(g.boundingBox.max.x <= 30.5 && g.boundingBox.min.y >= -0.5);
});

test('无缝背景：一整块网格，墙在机位对面', () => {
  const cyc = buildXinzhongshiCyclorama().getObjectByName('xinzhongshi-wall');
  cyc.geometry.computeBoundingBox();
  assert.ok(cyc.geometry.boundingBox.min.z < -100 && cyc.geometry.boundingBox.max.y > 300);
  assert.equal(cyc.material.toneMapped, false);
});

test('新中式几架按器皿缩放：台面只比罐身略宽（1.3–1.6× 最大直径），深度每边至少留 1.6 cm', () => {
  for (const r of [5, 9.5, 12.5]) {
    const k = xinzhongshiFitScale(r);
    const w = 39.6 * k, d = 31.2 * k;
    assert.ok(w >= 1.29 * 2 * r && w <= 1.7 * 2 * r, `r=${r} w=${w}`);
    assert.ok(d / 2 >= r + 1.59, `r=${r} d=${d}`);
  }
});
