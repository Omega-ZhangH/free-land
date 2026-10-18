// P1-5：每张卡片都有静态缩略图，启动时不必再离屏渲染。
const __ctx = { fillStyle: '', fillRect() {}, putImageData() {}, drawImage() {} };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => __ctx }) };
globalThis.navigator ??= { hardwareConcurrency: 2 };
globalThis.Worker ??= class { postMessage() {} };
import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import { PLANTS } from '../../src/plants.js';

test('每种花材都有可提交的静态缩略图', () => {
  for (const [k, p] of Object.entries(PLANTS)) {
    assert.ok(p.thumb, k);
    const st = statSync(new URL(`../../public/${p.thumb}`, import.meta.url));
    assert.ok(st.size > 500, `${k} ${p.thumb} ${st.size}`);
    if (!p.scan) assert.equal(p.thumb, `thumbs/${k}.png`, k);
  }
});
