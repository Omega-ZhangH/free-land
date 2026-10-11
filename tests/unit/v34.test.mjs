// v3.4：手机后处理降级（纯函数）、拆包配置、意向卡 / ?fps 静态约束（node --test）
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stageCapsFor, stageTierFor, pixelRatioCapFor } from '../../src/app/scene-prefs.js';
import { BRAND } from '../../src/brand-config.js';
import { FEATURES } from '../../src/features.js';
const read = p => fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('桌面展台高档 = v3.3 原样（GTAO + 景深 + SMAA + 调色，阴影 2048，像素比 ≤ 2）', () => {
  assert.deepEqual(stageCapsFor('high', false), { post: true, gtao: true, dof: true, smaa: true, grade: true, shadowMap: 2048, dprCap: 2 });
  assert.equal(stageTierFor('medium', false), 'high');
});
test('手机 GPU 手动选「高」：关 GTAO / 景深，阴影封顶 1024；低档不开后处理', () => {
  const m = stageCapsFor(stageTierFor('high', true), true);
  assert.equal(m.gtao, false); assert.equal(m.dof, false); assert.equal(m.shadowMap, 1024); assert.ok(m.dprCap <= 1.5);
  assert.equal(m.smaa, true); assert.equal(m.grade, true);
  const low = stageCapsFor(stageTierFor('medium', true), true);
  assert.equal(low.post, false); assert.equal(low.shadowMap, 1024);
});
test('拆包：后处理只在 stage/post.js 里导入，stage/index.js 不再静态导入 postprocessing', () => {
  assert.ok(!/postprocessing\//.test(read('src/stage/index.js')));
  assert.match(read('src/stage/post.js'), /EffectComposer/);
  assert.match(read('src/stage/post-loader.js'), /import\('\.\/post\.js'\)/);
  assert.match(read('vite.config.js'), /manualChunks/);
});
test('?fps 角标与意向卡都是懒加载（main.js 不静态导入）', () => {
  const m = read('src/main.js');
  assert.ok(!/^import .*fps-badge/m.test(m)); assert.match(m, /import\('\.\/app\/fps-badge\.js'\)/);
  assert.ok(!/^import .*intent-card/m.test(m)); assert.match(m, /import\('\.\/app\/intent-card\.js'\)/);
});
test('意向卡：二维码来自唯一配置路径，占位图存在且标注待提供；价格关闭', () => {
  assert.equal(BRAND.wechatQr, 'wechat-qr.png');
  assert.ok(fs.existsSync(new URL('../../public/wechat-qr.png', import.meta.url)));
  assert.equal(BRAND.wechatQrLabelPending, '工作室微信二维码（待提供）');
  assert.equal(FEATURES.showPrices, false);
  const html = read('index.html');
  assert.match(html, /id="btn-intent"/); assert.match(html, /生成意向卡/);
  assert.ok(!/price|¥|元\/枝/.test(read('src/app/intent-card.js').replace(/showPrices/g, '')), '意向卡代码不画价格');
});
test('像素比上限：桌面不变（2 / 1.5 / 1），手机 GPU 高 / 中封顶 1.5', () => {
  assert.deepEqual(['high', 'medium', 'low'].map(q => pixelRatioCapFor(q, false)), [2, 1.5, 1]);
  assert.deepEqual(['high', 'medium', 'low'].map(q => pixelRatioCapFor(q, true)), [1.5, 1.5, 1]);
});
