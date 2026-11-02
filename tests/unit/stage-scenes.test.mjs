// 场景 A 木展台 / 场景 B 高花几：偏好、瓶花默认场景、台面尺寸与室内
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { parseScenePrefs, DEFAULT_SCENE, SCENES, VASE_TEMPLATE_SCENE, WOOD_PLINTH, CHINESE_MING_TABLE, isPinghuaTemplate, sceneForTemplate, stageFitScale, photoFrameBounds, studyFrameBounds, PLINTH_KEYS } from '../../src/app/scene-prefs.js';
import { PLINTH_IDS } from '../../src/stage/plinths.js';
import { TEMPLATES } from '../../src/templates.js';
import {
  STAGE_A, STAGE_B, humenY, woodColumnAabbs, openingProbe, aabbHasPoint,
  buildWoodColumn, buildMingTable, buildCyclorama, buildMingRoom, PHOTO_LIGHTS,
  MING_KEY_SHADOW_PAD, schemeToWorld, fullFrameFov, MING_SHOTS, MING_DELIVERY,
  MING_ROOM,
} from '../../src/stage/photo-stages.js';

const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const rectOf = (b) => ({ x0: b.ox - b.w / 2, x1: b.ox + b.w / 2, z0: b.oz - b.d / 2, z1: b.oz + b.d / 2 });

test('现有场景仍是可选项，默认首屏仍是微缩展台', () => {
  assert.equal(DEFAULT_SCENE, 'chinese_ming_table');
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
  assert.equal(parseScenePrefs('{"scene":"moon"}').scene, 'chinese_ming_table');
  assert.equal(parseScenePrefs('{"scene":"stageB"}').scene, 'chinese_ming_table');
  assert.ok(!PLINTH_IDS.includes('wood_plinth') && !PLINTH_KEYS.includes('chinese_ming_table'), '新场景不是底座 id，不改 MODEL 与四种底座');
});

test('index.html 可切换两套新场景，原按钮顺序保留', () => {
  const html = read('index.html');
  assert.match(html, /id="scene-seg"><button data-scene="studio">工作室木桌<\/button><button data-scene="wood_plinth">木展台<\/button><button data-scene="chinese_ming_table" class="active">中式几架<\/button><\/div>/);
  assert.ok(!/data-scene="miniature"/.test(html), '不再保留 miniature 场景按钮');
});

test('模板 stage 选中展台；没有该字段时瓶花用中式几架', () => {
  assert.equal(sceneForTemplate(null), null);
  assert.equal(sceneForTemplate({ name: '立真' }), null);
  assert.equal(isPinghuaTemplate({ vessel: 'suiban' }), false);
  assert.equal(sceneForTemplate({ vessel: 'basket' }), null);
  assert.equal(sceneForTemplate({ form: '盛花', vessel: 'meiping' }), null);
  assert.equal(sceneForTemplate({ stage: 'wood_plinth', form: '盛花', vessel: 'suiban' }), 'wood_plinth');
  assert.equal(sceneForTemplate({ stage: 'chinese_ming_table' }), 'chinese_ming_table');
  assert.equal(sceneForTemplate({ stage: 'miniature', vessel: 'meiping' }), 'chinese_ming_table');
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

test('中式书房取景让花超过画面三分之一，上方留一个花头', () => {
  const crown = 70;
  const b = studyFrameBounds({ bouquetTop: crown, bouquetRadius: 16, head: 12 });
  const top = b.center[1] + b.radius;
  const bottom = b.center[1] - b.radius;
  const flowerH = crown - b.flowerBottom;
  const fraction = (flowerH / (top - bottom)) * 0.88;
  assert.ok(fraction > 1 / 3, fraction);
  assert.ok(b.bloom >= 7 && b.bloom <= 12, b.bloom);
  assert.ok(top - crown >= b.bloom - 0.01 && top - crown < 20, top - crown);
  assert.ok(bottom < crown * 0.25, '几面留在画面下沿附近');
  assert.ok(bottom > -40, '不把整条几腿装进画面把花缩小');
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

test('场景 B：明式高香几，见方几面、细腿束腰、深色木', () => {
  assert.ok(STAGE_B.height >= 80 && STAGE_B.height <= 100, STAGE_B.height);
  assert.ok(STAGE_B.topW >= 35 && STAGE_B.topW <= 40, STAGE_B.topW);
  assert.equal(STAGE_B.topW, STAGE_B.topD, '几面见方');
  assert.ok(STAGE_B.height / STAGE_B.topW > 1.8, '高而窄，不是矮几');
  assert.ok(STAGE_B.leg <= 2.4, '腿要细');
  assert.ok(STAGE_B.apronH > 8 && STAGE_B.archRise < STAGE_B.apronH, '牙板带壸门，拱顶上面还留一条边');
  assert.ok(STAGE_B.waistH > 3, '台面下有束腰');
  assert.ok(STAGE_B.baseH > 2, '脚下有托泥');
  assert.equal(humenY(0, 8), 0);
  assert.equal(humenY(1, 8), 0);
  assert.ok(humenY(0.5, 8) > humenY(0.15, 8));
  const built = buildMingTable();
  built.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(built.group);
  assert.ok(Math.abs(box.max.y - STAGE_B.height) < 0.15, box.max.y);
  assert.ok(Math.abs(box.min.y) < 1e-4, box.min.y);
  const named = {};
  built.group.traverse(o => { if (o.name) named[o.name] = (named[o.name] || 0) + 1; });
  assert.equal(named['ming-leg'], 4);
  assert.equal(named['ming-apron'], 4, '四面都有牙板');
  assert.equal(named['ming-waist'], 4, '束腰是一圈');
  assert.equal(named['ming-base'], 4, '托泥是一圈，中间留空');
  const y0 = STAGE_B.height - STAGE_B.topT - STAGE_B.waistH - STAGE_B.apronH;
  const aprons = [];
  built.group.traverse(o => { if (o.name === 'ming-apron') aprons.push(o); });
  const miss = new THREE.Raycaster(new THREE.Vector3(0, y0 + 0.8, 40), new THREE.Vector3(0, 0, -1));
  const hit = new THREE.Raycaster(new THREE.Vector3(0, y0 + STAGE_B.apronH - 0.6, 40), new THREE.Vector3(0, 0, -1));
  assert.equal(miss.intersectObjects(aprons, false).length, 0, '壸门中间是空的');
  assert.ok(hit.intersectObjects(aprons, false).length >= 1, '牙板拱顶以上还在');
  const legs = [];
  built.group.traverse(o => { if (o.name === 'ming-leg') legs.push(o); });
  const legBox = new THREE.Box3().setFromObject(legs[0]);
  assert.ok(legBox.max.x - legBox.min.x < 3.2, '单条腿的厚度');
  const bases = [];
  built.group.traverse(o => { if (o.name === 'ming-base') bases.push(o); });
  const through = new THREE.Raycaster(new THREE.Vector3(0, 20, 0), new THREE.Vector3(0, -1, 0));
  assert.equal(through.intersectObjects(bases, false).length, 0, '托泥中心是空的');
  assert.equal(built.topY, STAGE_B.height);
  assert.equal(built.halfW, STAGE_B.topW / 2);
  let topMat = null;
  built.group.traverse(o => { if (o.name === 'ming-top') topMat = o.material; });
  assert.equal(topMat.type, 'MeshPhysicalMaterial');
  assert.equal(topMat.color.getHex(), 0x5c3a28, '深色红木/胡桃，比 #B58A5A 深');
  const lightWood = 0xb58a5a;
  const dark = topMat.color;
  const light = new THREE.Color(lightWood);
  assert.ok(dark.r < light.r - 0.15 && dark.g < light.g - 0.1, '明显深于黄花梨');
  assert.ok(Math.abs(topMat.roughness - 0.4) < 0.06, topMat.roughness);
  assert.ok(topMat.clearcoat > 0.08 && topMat.clearcoat < 0.45, topMat.clearcoat);
  const flags = {};
  built.group.traverse(o => {
    if (o.isMesh) flags[o.name] = { cast: o.castShadow, receive: o.receiveShadow };
  });
  assert.equal(flags['ming-top'].cast, true);
  assert.equal(flags['ming-top'].receive, true);
  assert.equal(flags['ming-leg'].cast, true);
  assert.equal(flags['ming-leg'].receive, true);
  assert.equal(flags['ming-waist'].cast, true);
  assert.equal(flags['ming-base'].cast, true);
  if (flags['photo-contact']) {
    assert.equal(flags['photo-contact'].cast, false, '台面暗斑不投影');
    assert.equal(flags['photo-contact'].receive, false);
  }
  assert.match(read('src/stage/photo-stages.js'), /mesh\.receiveShadow = false;\n  mesh\.castShadow = false;\n  mesh\.name = 'photo-contact'/);

  const room = buildMingRoom();
  room.updateMatrixWorld(true);
  const found = new Set();
  room.traverse(o => { if (o.name) found.add(o.name); });
  for (const name of ['ming-floor', 'ming-wall', 'ming-desk', 'ming-desk-top', 'ming-chair', 'ming-hanging', 'ming-casement']) {
    assert.ok(found.has(name), name);
  }
  for (const name of ['ming-shelf', 'ming-seat', 'ming-window', 'ming-window-shadow', 'ming-door-jamb', 'ming-scroll', 'ming-desk-pot']) {
    assert.equal(found.has(name), false, name);
  }
  for (const name of ['ming-desk-brushpot', 'ming-desk-rest', 'ming-desk-inkstone', 'ming-desk-book']) {
    assert.ok(found.has(name), name);
  }
  let floor = null;
  room.traverse(o => {
    if (o.name === 'ming-floor') floor = o;
    if (o.isMesh) assert.equal(o.castShadow, false, `${o.name} 不把瓶子的影子投到地上`);
  });
  assert.ok(floor.material.roughness > 0.75 && floor.material.roughness < 0.9, floor.material.roughness);
  assert.ok(floor.material.envMapIntensity < 0.2);
  let wall = null;
  let heroWall = null;
  room.traverse(o => {
    if (o.name === 'ming-wall') wall = o;
    if (o.name === 'ming-hero-wall') heroWall = o;
  });
  assert.equal(heroWall, null, '已删除 ming-hero-wall，花影应落在真后墙');
  assert.equal(floor.material.color.getHex(), 0x8e989e);
  assert.equal(wall.material.color.getHex(), 0xe8edf2);
  const wallBox = new THREE.Box3().setFromObject(room);
  assert.ok(wallBox.max.x > 300, wallBox.max.x);
  assert.ok(wallBox.max.y > 300, wallBox.max.y);
  const woodCyc = buildCyclorama('wood_plinth');
  const woodBox = new THREE.Box3().setFromObject(woodCyc);
  const mingCyc = buildCyclorama('chinese_ming_table');
  const mingBox = new THREE.Box3().setFromObject(mingCyc);
  assert.ok(Math.abs(woodBox.max.x - 270) < 1, woodBox.max.x);
  assert.ok(mingBox.max.x > 2400, mingBox.max.x);
  assert.equal(woodCyc.receiveShadow, true);
  const origin = new THREE.Vector3(300, 10 + STAGE_B.height, 175);
  const aim = new THREE.Vector3(-420, 80 + STAGE_B.height, -180);
  const dir = aim.clone().sub(origin).normalize();
  const sideHit = new THREE.Raycaster(origin, dir).intersectObject(room, true)[0];
  assert.ok(sideHit, '±60° 的画面角要落在墙上');
  assert.ok(sideHit.point.z < -40, sideHit.point.z);

  let deskTop = null;
  let chair = null;
  let hanging = null;
  let casement = null;
  room.traverse(o => {
    if (o.name === 'ming-desk-top') deskTop = o;
    if (o.name === 'ming-chair') chair = o;
    if (o.name === 'ming-hanging') hanging = o;
    if (o.name === 'ming-casement') casement = o;
  });
  const topT = deskTop.geometry.parameters.height;
  assert.ok(Math.abs(deskTop.geometry.parameters.width - 180) < 0.2, deskTop.geometry.parameters.width);
  assert.ok(Math.abs(deskTop.position.y + topT / 2 - 82) < 0.2, deskTop.position.y);
  assert.ok(deskTop.position.x < -100, '平头案在左前景');
  assert.ok(deskTop.position.z > 80, '书案在香几前方');
  assert.ok(chair.position.z + 46 / 2 < deskTop.position.z - topT / 2 + 56 / 2, '圈椅贴着书案后侧');
  assert.ok(Math.abs(chair.position.x - deskTop.position.x) < 90, '圈椅与书案横向相邻');
  assert.equal(chair.name, 'ming-chair');
  // 概念图：立轴挂在后墙左侧，书案和圈椅之上。
  assert.ok(hanging.position.x < -100 && hanging.position.x > -MING_ROOM.halfW + 40, '立轴在后墙左侧');
  assert.ok(Math.abs(hanging.rotation.y) < 0.05, '立轴朝向房间');
  assert.ok(Math.abs(hanging.position.z - MING_ROOM.backZ) < 4, hanging.position.z);
  assert.ok(casement.position.x < -MING_ROOM.halfW + 8, '格子窗在左墙');
  assert.ok(casement.position.z < 20 && casement.position.z > MING_ROOM.backZ + 80, '窗子在左墙靠后，正面收得进画');
  const silk = hanging.children.find(o => o.name === 'ming-hanging-silk');
  assert.ok(Math.abs(silk.geometry.parameters.width - MING_ROOM.scrollW) < 0.2);
  assert.ok(Math.abs(silk.geometry.parameters.height - MING_ROOM.scrollH) < 0.2);
  assert.ok(silk.material.map || silk.material.color.getHex() !== 0xffffff, '立轴有画面');
  const roller = hanging.children.find(o => o.name === 'ming-hanging-roller');
  assert.ok(roller.material.color.getHex() < 0x3a2418, '轴头是深色');
  const leak = new THREE.Raycaster(
    new THREE.Vector3(160, 120, 80),
    new THREE.Vector3(0, -0.05, -1).normalize(),
  ).intersectObject(room, true)[0];
  assert.ok(leak, '墙外那一侧也要先碰到房间');
  assert.equal(leak.object.name, 'ming-wall', leak.object.name);
  assert.ok(Math.abs(leak.point.z - MING_ROOM.backZ) < 2, leak.point.z);
  const solid = new THREE.Raycaster(
    new THREE.Vector3(110, 110, 40),
    new THREE.Vector3(0, -0.02, -1).normalize(),
  ).intersectObject(room, true)[0];
  assert.equal(solid.object.name, 'ming-wall', '后墙没有门洞');
  assert.ok(Math.abs(solid.point.z - MING_ROOM.backZ) < 2, solid.point.z);
  const floorBox = new THREE.Box3().setFromObject(floor);
  assert.ok(floorBox.max.x < MING_ROOM.halfW + 1, floorBox.max.x);
  assert.ok(floorBox.min.z > MING_ROOM.backZ - 2, '主地板不伸到后墙外面');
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

test('中式书房主光是左侧窗，约 5500K，环境光对比低', () => {
  const L = PHOTO_LIGHTS.chinese_ming_table;
  assert.ok(L.az <= -40 && L.az >= -90, L.az);
  assert.ok(L.rimI > 0 && L.rimI <= 0.25, 'rimI 弱轮廓光');
  const sr = (L.key >> 16) & 255, sg = (L.key >> 8) & 255, sb = L.key & 255;
  assert.ok(sr > sg && sg > sb, `5500K 暖白 ${sr},${sg},${sb}`);
  assert.ok(sr > 245 && sb > 180 && sb < sr, `5500K ${sr},${sg},${sb}`);
  const sky = new THREE.Color(L.hemiSky);
  const ground = new THREE.Color(L.hemiGround);
  assert.ok(Math.abs(sky.r - ground.r) < 0.12 && Math.abs(sky.g - ground.g) < 0.12, '半球光天地色接近');
  assert.ok(L.hemi > 0.7, '明亮书房：环境光托住墙地');
  const src = read('src/stage/index.js');
  assert.match(src, /RectAreaLight/);
  assert.match(src, /ming-window-light/);
  assert.match(src, /ming-lattice-spot/);
  assert.match(src, /ming-lattice-floor/);
  assert.match(src, /flowerSpot\.angle = L\.keySpotAngle/);
  assert.ok(L.keySpotAngle >= 0.2 && L.keySpotAngle <= 0.3, '窄束聚光角');
  assert.equal(MING_KEY_SHADOW_PAD, 6);
});

test('方案机位换到仓库坐标，焦距对应全画幅竖向视场', () => {
  assert.deepEqual(schemeToWorld(0, -330, 155), [0, 155, 330]);
  assert.deepEqual(schemeToWorld(-250, -245, 165), [-250, 165, 245]);
  assert.deepEqual(schemeToWorld(-310, -180, 175), [-310, 175, 180]);
  assert.equal(MING_SHOTS.length, 3);
  assert.deepEqual(MING_SHOTS[0].world, [0, 155, 330]);
  assert.equal(MING_SHOTS[0].mm, 50);
  assert.equal(MING_SHOTS[1].mm, 55);
  assert.equal(MING_SHOTS[2].mm, 70);
  for (const shot of MING_SHOTS) {
    assert.ok(Math.abs(shot.fov - fullFrameFov(shot.mm)) < 1e-9);
    assert.ok(Math.abs(shot.fov - 2 * Math.atan(12 / shot.mm) * 180 / Math.PI) < 1e-6);
  }
  assert.deepEqual(MING_DELIVERY.map(s => s.name), ['front', 'a45', 'a60']);
  assert.deepEqual(MING_DELIVERY.map(s => s.mm), [38, 40, 42]);
  const azOf = (shot) => Math.atan2(shot.eye[0], shot.eye[2]) * 180 / Math.PI;
  assert.ok(Math.abs(azOf(MING_DELIVERY[0])) < 12, azOf(MING_DELIVERY[0]));
  assert.ok(Math.abs(azOf(MING_DELIVERY[1]) - 45) < 4, azOf(MING_DELIVERY[1]));
  assert.ok(Math.abs(azOf(MING_DELIVERY[2]) - 60) < 4, azOf(MING_DELIVERY[2]));
  for (const shot of MING_DELIVERY) {
    assert.ok(shot.mm >= 35 && shot.mm <= 45, shot.mm);
    assert.ok(Math.abs(shot.fov - fullFrameFov(shot.mm)) < 1e-9);
    assert.ok(shot.eye[1] >= 0 && shot.eye[1] <= 12, '眼高约 1.0–1.1 m，和概念图一样近乎平视');
    assert.ok(Math.abs(shot.eye[0]) < MING_ROOM.halfW - 20, '相机在房间里');
    assert.ok(shot.eye[2] > MING_ROOM.backZ + 80 && shot.eye[2] < MING_ROOM.sideZ - 20, shot.eye[2]);
  }
  const front = MING_DELIVERY[0];
  const eye = front.eye;
  const look = front.look;
  const fwd = [look[0] - eye[0], look[1] - eye[1], look[2] - eye[2]];
  const fl = Math.hypot(...fwd);
  const z = [-fwd[0] / fl, -fwd[1] / fl, -fwd[2] / fl];
  const up = [0, 1, 0];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let x = cross(up, z);
  const xl = Math.hypot(...x);
  x = x.map(v => v / xl);
  const yAxis = cross(z, x);
  const project = (point) => {
    const v = [point[0] - eye[0], point[1] - eye[1], point[2] - eye[2]];
    const depth = -(v[0] * z[0] + v[1] * z[1] + v[2] * z[2]);
    const tanV = Math.tan(front.fov * Math.PI / 360);
    const tanH = tanV * (1280 / 800);
    const ndcX = (v[0] * x[0] + v[1] * x[1] + v[2] * x[2]) / depth / tanH;
    const ndcY = (v[0] * yAxis[0] + v[1] * yAxis[1] + v[2] * yAxis[2]) / depth / tanV;
    return [ndcX, ndcY];
  };
  // fit 后几架中心在世界原点；家具世界位 = 房间坐标 - (standX, standZ)
  const ox = MING_ROOM.standX, oz = MING_ROOM.standZ;
  const w = (x, y, z) => [x - ox, y, z - oz];
  const wallWorldZ = MING_ROOM.backZ - oz;
  const vase = project([0, 31, 0]);
  assert.ok(vase[0] > 0.2 && vase[0] < 0.6, `香几在画面右半 ${vase[0]}`);
  const floorLine = project([50, -98, wallWorldZ]);
  assert.ok(floorLine[1] < -0.35 && floorLine[1] > -0.85, `地平线在下四分之一 ${floorLine[1]}`);
  const tip = project([68, 114, 12]);
  assert.ok(tip[1] > 0.55, `梅枝伸到画面上半 ${tip[1]}`);
  const desk = project(w(MING_ROOM.deskX, MING_ROOM.deskH - 98, MING_ROOM.deskZ));
  assert.ok(desk[0] < -0.4 && desk[1] < -0.15, `书案在左下 ${desk}`);
  const win = project(w(-MING_ROOM.halfW, MING_ROOM.windowY - 98, MING_ROOM.windowZ - 50));
  assert.ok(win[0] < -0.55, `左窗在画面左侧 ${win[0]}`);
  const scroll = project(w(MING_ROOM.scrollX, MING_ROOM.scrollY - 98, MING_ROOM.scrollZ));
  assert.ok(scroll[0] < -0.15 && scroll[0] > -0.7 && scroll[1] > 0.3, `立轴在左上 ${scroll}`);
  const chairP = project(w(MING_ROOM.chairX, 50 - 98, MING_ROOM.chairZ));
  assert.ok(chairP[0] < -0.45, `圈椅贴着书案位于画面左侧 ${chairP}`);
  assert.ok(MING_ROOM.chairZ + 46 / 2 < MING_ROOM.deskZ - MING_ROOM.deskD / 2, '圈椅与书案包围盒不相交');
  assert.ok(Math.abs(MING_ROOM.chairX) > 58, '圈椅不挡住中央几架');
  // 几架贴真后墙：台面后沿到墙 8–20 cm
  const gap = (MING_ROOM.standZ - STAGE_B.topD / 2) - MING_ROOM.backZ;
  assert.ok(gap >= 8 && gap <= 20, `几架到真后墙缝隙 ${gap}`);
  assert.equal(MING_ROOM.standGap, 12);
});
