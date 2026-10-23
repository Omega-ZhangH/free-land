// v3.2：微缩展台默认首屏 + 扫描花（台湾百合 / 小菊 c-indicum）—— 不需要浏览器的部分
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { parseScenePrefs, DEFAULT_SCENE, SCENES, stageTierFor, PLINTH_KEYS, heroPose } from '../../src/app/scene-prefs.js';
import { scanLenRangeFor, scanCutAndStrip, linEstimate } from '../../src/scan/scanMath.js';
import { SCAN_SPECS, isScanType, scanTintOf, buildScanPlant } from '../../src/scan/scanStems.js';
import { PLANTS, FLOWERS, BASE_PLANTS, buildPlant } from '../../src/plants.js';
import { PHYS } from '../../src/physics.js';
import { PLINTH_IDS } from '../../src/stage/plinths.js';
import { setFlowerData, fieldOf, infoHTML, shoppingList } from '../../src/shop.js';
const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');

test('默认场景 = 微缩展台；坏偏好回退默认；底座 id 与展台模块一致', () => {
  assert.equal(DEFAULT_SCENE, 'chinese_ming_table');
    assert.ok(SCENES.studio, '原工作室木桌场景仍可切换');
  for (const raw of [null, '', '{bad', '[]', '"x"', '{"scene":"moon","plinth":"lava"}', '{"scene":"__proto__"}']) assert.deepEqual(parseScenePrefs(raw), { scene: 'chinese_ming_table', plinth: 'wood', time: 'afternoon' }, String(raw));
  assert.deepEqual(parseScenePrefs('{"scene":"studio","plinth":"moss","time":"night"}'), { scene: 'studio', plinth: 'moss', time: 'night' });
  assert.equal(parseScenePrefs('{"time":"noon"}').time, 'afternoon');
  assert.deepEqual([...PLINTH_KEYS].sort(), [...PLINTH_IDS].sort());
  assert.equal(stageTierFor('high'), 'high'); assert.equal(stageTierFor('low'), 'low');
  assert.equal(stageTierFor('medium'), 'high', '桌面「中」= 展台 high（INTEGRATION：low 以外都是 high）');
  assert.equal(stageTierFor('medium', true), 'low', '手机默认 low'); assert.equal(stageTierFor('high', true), 'high');
});

test('index.html：版本 v3.2，场景面板默认选中微缩展台，四种底座按钮', () => {
  const html = read('index.html');
  assert.ok(!/v3\.1/.test(html), '不再出现 v3.1');
  assert.match(html, /<title>[^<]*v3\.4<\/title>/); assert.match(html, /<small(?: id=\"app-version\")?>v3\.4<\/small>/); // v3.4 草案：版本号随迭代更新
  assert.match(html, /id="scene-seg"><button data-scene="studio">工作室木桌<\/button><button data-scene="wood_plinth">木展台<\/button><button data-scene="chinese_ming_table" class="active">中式几架<\/button><\/div>/);
  assert.ok(!/data-scene="miniature"/.test(html), '不再保留 miniature 场景按钮');
  for (const p of ['wood', 'bamboo', 'slate', 'moss']) assert.match(html, new RegExp(`data-plinth="${p}"`));
});

test('扫描花材：台湾百合 + 小菊（c-indicum）可选；程序建模的百合 / 小菊保留并有标签', () => {
  assert.ok(isScanType('twlily') && isScanType('cindicum'));
  assert.equal(PLANTS.twlily.name, '台湾百合'); assert.equal(PLANTS.twlily.tag, '实物扫描'); assert.equal(PLANTS.twlily.cat, 'main');
  assert.equal(PLANTS.cindicum.name, '小菊'); assert.equal(PLANTS.cindicum.tag, '实物扫描'); assert.equal(PLANTS.cindicum.cat, 'filler');
  assert.ok(FLOWERS.lily && PLANTS.lily.tag === '程序建模', '程序建模的百合还在');
  assert.ok(BASE_PLANTS.chrysanthemum && PLANTS.chrysanthemum.tag === '程序建模');
  assert.ok(!FLOWERS.twlily && !BASE_PLANTS.twlily, '扫描花不混进 FLOWERS / BASE_PLANTS');
  for (const t of ['twlily', 'cindicum']) {
    assert.equal(PHYS[t], undefined, `${t}：物理参数待确认，不编数值（用通用默认）`);
    statSync(new URL(`../../public/${SCAN_SPECS[t].url}`, import.meta.url));
    statSync(new URL(`../../public/${PLANTS[t].thumb}`, import.meta.url));
  }
  statSync(new URL('../../public/basis/basis_transcoder.wasm', import.meta.url));
  // GLB 的 head_0 花颈与 SCAN_SPECS.neckY 一致（GLB extras）
  for (const t of ['twlily', 'cindicum']) {
    const b = readFileSync(new URL(`../../public/${SCAN_SPECS[t].url}`, import.meta.url));
    const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
    const h0 = j.nodes.find(n => n.name === 'head_0').extras.ikebanaScanStem;
    assert.ok(Math.abs(h0.neck[1] - SCAN_SPECS[t].neckY) < 1e-3, t);
    assert.ok(j.nodes.some(n => /^leaf_/.test(n.name)), `${t} 是 v2 GLB（有叶节点，可剥叶）`);
  }
});

test('扫描花未知数据字段一律「待确认」，信息卡写明扫描来源与待确认项', () => {
  setFlowerData(JSON.parse(read('public/flower-data.json')));
  for (const t of ['twlily', 'cindicum']) for (const k of ['season', 'price', 'vaseLife', 'care']) assert.equal(fieldOf(t, k).value, '待确认', `${t}.${k}`);
  const h = infoHTML('twlily', PLANTS);
  assert.match(h, /3D 扫描/); assert.match(h, /待确认/); assert.match(h, /Lilium formosanum/);
  assert.match(infoHTML('cindicum', PLANTS), /是否与花市「小菊」（多头小菊）同一商品：待确认/);
  const L = shoppingList([{ type: 'twlily' }, { type: 'cindicum' }, { type: 'rose' }], PLANTS);
  assert.equal(L.rows.find(r => r.type === 'twlily').pending, true);
});

test('着色：扫描原色（colors[0]）不着色，其余 #hex 走 natural 着色', () => {
  assert.equal(scanTintOf('twlily', PLANTS.twlily.colors[0], PLANTS.twlily.colors), null);
  assert.equal(scanTintOf('twlily', '#E87FA8', PLANTS.twlily.colors), '#e87fa8');
  assert.equal(scanTintOf('twlily', 'bicolour', PLANTS.twlily.colors), null);
});

test('懒加载：GLB 没下载时 buildPlant 返回占位（不抛错，不在 Node 里发请求）', () => {
  const g = buildPlant('twlily', 3, 1, PLANTS.twlily.colors[0], 1, { cutY: -14, stripCm: 2 });
  assert.equal(g.userData.scan.pending, true);
  assert.ok(g.userData.head && g.userData.stemR > 0 && g.userData.stemMat);
  const g2 = buildScanPlant('cindicum', 5, {});
  assert.equal(g2.userData.scan.pending, true);
});

// 器皿参数取自 vessels.js（60 % 水位）
const glass = { height: 26, bottomY: 1.1, waterY: 1.05 + 0.6 * (22 - 1.05), insertLen: 23 };
const bamboo = { height: 25, bottomY: 1.2, waterY: 1.2 + 0.6 * (22.5 - 1.2), insertLen: 17.5 };
const tall = { height: 40, bottomY: 1.2, waterY: 1.2 + 0.6 * (36 - 1.2), insertLen: 22 };
const suiban = { height: 3.02, bottomY: 1.9, waterY: 1.05 + 0.6 * 3.7, insertLen: 1.2, kenzan: { pitch: 0.5 }, pinned: true };
test('扫描枝长范围：剪口不低于瓶底 / 剑山，能做到时剪口在水面以下', () => {
  const N = SCAN_SPECS.twlily.neckY;
  for (const v of [glass, bamboo, suiban]) {
    const r = scanLenRangeFor(N, v, v.height, 0);
    assert.ok(r.min <= r.max, JSON.stringify(r));
    const lin = linEstimate(v);
    for (const L of [r.min, r.max]) {
      const { cutY, stripCm } = scanCutAndStrip(N, L, v, v.height, 0);
      assert.ok(cutY >= -lin - 1e-6, `剪口不低于瓶底 ${cutY} vs ${-lin}`);
      assert.ok(cutY < 0, '剪口在入口以下');
      if (!r.waterShort) assert.ok(v.height + cutY < v.waterY, `剪口在水里 ${v.height + cutY} < ${v.waterY}`);
      if (!r.waterShort) assert.ok(stripCm > 0, '剪口在水里时有剥叶线');
    }
  }
  // 40 cm 高竹筒 60 % 水位：扫描百合够不到水 → 提示，最长 = 最短
  const t = scanLenRangeFor(N, tall, tall.height, 0);
  assert.equal(t.waterShort, true); assert.equal(t.min, t.max);
  // 加水后范围变大
  assert.ok(scanLenRangeFor(N, { ...glass, waterY: 20 }, 26, 0).max > scanLenRangeFor(N, glass, 26, 0).max);
});
test('剥叶线 = 实际水位（沿插入轴，倾斜时更长）', () => {
  const N = SCAN_SPECS.twlily.neckY;
  const a = scanCutAndStrip(N, 2, glass, 26, 0), b = scanCutAndStrip(N, 2, glass, 26, 40);
  // 竖直：水面在入口下 26 − waterY；剪口在 cutY → 水线离剪口 = cutY 到水面的距离
  assert.equal(a.stripCm, Math.round(((glass.waterY - 26) - a.cutY) * 2) / 2);
  assert.ok(b.stripCm < a.stripCm, '倾斜时沿轴的水面更远，剪口以上泡水的一段更短');
  assert.equal(scanCutAndStrip(N, 16, { ...glass, waterY: 2 }, 26, 0).stripCm, null, '剪口不在水里：不剥');
});

test('展台 hero 机位：略俯视 23°（竖屏 24°）、方位 26°、长焦 17.5°（竖屏 22°），装下底座 + 花束', () => {
  const D = 180 / Math.PI;
  for (const aspect of [1.31, 0.85]) {
    const p = heroPose('front', { base: 6.2, crown: 45, halfW: 10.5, aspect });
    const d = p.pos.map((v, i) => v - p.target[i]), L = Math.hypot(...d);
    assert.equal(p.fov, aspect < 0.9 ? 22 : 17.5);
    assert.ok(Math.abs(Math.asin(d[1] / L) * D - (aspect < 0.9 ? 24 : 23)) < 1e-6);
    assert.ok(Math.abs(Math.atan2(d[0], d[2]) * D - 26) < 1e-6);
    // 竖直方向：机位能装下 (底座 + 花冠) / fill
    const t = Math.tan(p.fov / 2 / D);
    assert.ok(2 * L * t >= (6.2 + 45) / 0.86 - 1e-6);
    assert.ok(p.target[1] < 45 / 2, '画面中心偏低（花冠留在上方）');
  }
  const side = heroPose('side', { base: 6.2, crown: 45, halfW: 10.5, aspect: 1.3 });
  assert.ok(Math.abs(Math.atan2(side.pos[0] - side.target[0], side.pos[2] - side.target[2]) * D - 90) < 1e-6);
  const top = heroPose('top', { base: 6.2, crown: 45, halfW: 10.5, aspect: 1.3, topY: 25 });
  assert.ok(top.pos[1] > 25 && Math.abs(top.pos[0]) < 0.1);
  // 宽花束 / 竖屏：横向也装得下
  const w = heroPose('front', { base: 6.2, crown: 30, halfW: 40, aspect: 0.6 });
  assert.ok(2 * w.dist * Math.tan(w.fov / 2 / D) * 0.6 >= 80 / 0.8 - 1e-6);
});

test('展台 hero 机位：略俯视四分之三侧、长焦；正面 / 侧面 / 俯视', () => {
  const D = 180 / Math.PI, P = { base: 6.2, crown: 36, halfW: 10.5, aspect: 1.3 };
  const ang = p => { const d = p.pos.map((v, i) => v - p.target[i]), L = Math.hypot(...d); return { elev: Math.asin(d[1] / L) * D, az: Math.atan2(d[0], d[2]) * D, L }; };
  const f = heroPose('front', P), a = ang(f);
  assert.equal(f.fov, 17.5); assert.ok(Math.abs(a.elev - 23) < 1e-6 && Math.abs(a.az - 26) < 1e-6, JSON.stringify(a));
  assert.ok(Math.abs(f.target[1] - (-6.2 + (6.2 + 36) * 0.4)) < 1e-9, '取景中心在总高 40 %（器皿偏下）');
  // 竖直方向：总高 / fill（桌面 0.86，比 demo 的 0.94 多留边给画布上的按钮 / 统计条）正好装进视角
  assert.ok(Math.abs((6.2 + 36) / 0.86 - 2 * a.L * Math.tan(17.5 / 2 / D)) < 1e-6);
  const s = ang(heroPose('side', P)); assert.ok(Math.abs(s.az - 90) < 1e-6 && Math.abs(s.elev - 23) < 1e-6);
  const t = heroPose('top', P); assert.ok(t.pos[1] - t.target[1] > 50 && Math.hypot(t.pos[0], t.pos[2]) < 0.1);
  const m = heroPose('front', { ...P, aspect: 0.5 }); assert.equal(m.fov, 22); assert.ok(Math.abs(ang(m).elev - 24) < 1e-6);
  // 宽的花束 / 窄画布：按宽度拉远
  assert.ok(heroPose('front', { ...P, halfW: 40 }).dist > f.dist);
});

test('扫描 GLB：meshopt 压缩和顶点量化，贴图全是 KTX2，无引用的 taiwan-lily-b 不发布', () => {
  const dir = new URL('../../public/scans/', import.meta.url);
  assert.throws(() => statSync(new URL('taiwan-lily-b.glb', dir)), /ENOENT/);
  const names = ['c-indicum.glb', 'foxtail.glb', 'lotuspod_scan.glb', 'pine.glb', 'plum.glb', 'pompon.glb', 'snowwillow.glb', 'statice_scan.glb', 'taiwan-lily.glb', 'wheat.glb'];
  let total = 0;
  for (const name of names) {
    const b = readFileSync(new URL(name, dir));
    total += b.length;
    assert.equal(b.toString('latin1', 0, 4), 'glTF', name);
    const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
    assert.ok(json.extensionsUsed.includes('EXT_meshopt_compression'), name);
    assert.ok(json.extensionsUsed.includes('KHR_mesh_quantization'), name);
    assert.ok(!json.extensionsUsed.includes('EXT_texture_webp'), name);
    assert.ok(json.images?.length, name);
    for (const im of json.images) assert.equal(im.mimeType, 'image/ktx2', name);
    assert.ok(json.nodes?.length, name);
    assert.match(b.subarray(20, 20 + b.readUInt32LE(12)).toString(), /ikebanaScanStem/, name);
  }
  assert.equal(total, 6673224, '10 个 GLB 压缩后的总字节');
});
