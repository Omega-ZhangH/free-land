// 移植自 agent bc-9b0f5279 的 test/head-style-logic.test.js（原为 vitest；这里用 node:test + 最小 expect 垫片，断言原样）
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
const expect = v => ({ toBe: x => assert.ok(Object.is(v, x), `${JSON.stringify(v)} !== ${JSON.stringify(x)}`), toEqual: x => assert.deepEqual(v, x), toBeNull: () => assert.equal(v, null) });
import {
  clampHeadScale,
  scaleToPercent,
  percentToScale,
  patchesEqual,
  normalizePresets,
  normalizeHex,
  defaultPreset,
  findPreset,
  canonicalHeadColor,
  colorValue,
  isCustomColor,
  stylePatchFromStem,
  createGesture,
} from '../../src/app/head-style-logic.js';
import { ROSE_PRESETS, CALLA_PRESETS, getDemoPresets } from './fixtures/head-presets.js';

describe('花头大小钳制', () => {
  it('把范围收在 50%–200%，步进 5%', () => {
    expect(clampHeadScale(0.01)).toBe(0.5);
    expect(clampHeadScale(0)).toBe(0.5);
    expect(clampHeadScale(-3)).toBe(0.5);
    expect(clampHeadScale(9)).toBe(2);
    expect(clampHeadScale(2)).toBe(2);
    expect(clampHeadScale(0.5)).toBe(0.5);
    expect(clampHeadScale(1)).toBe(1);
    expect(clampHeadScale(0.6)).toBe(0.6);
    expect(clampHeadScale(1.8)).toBe(1.8);
  });

  it('按 5% 吸附，非法值回到 100%', () => {
    expect(clampHeadScale(0.57)).toBe(0.55);
    expect(clampHeadScale(1.82)).toBe(1.8);
    expect(clampHeadScale(1.83)).toBe(1.85);
    expect(clampHeadScale(1.234)).toBe(1.25);
    expect(clampHeadScale(NaN)).toBe(1);
    expect(clampHeadScale(undefined)).toBe(1);
    expect(clampHeadScale(null)).toBe(1);
    expect(clampHeadScale('')).toBe(1);
    expect(clampHeadScale('nope')).toBe(1);
    expect(clampHeadScale('1.8')).toBe(1.8);
  });

  it('百分比和小数互相转换', () => {
    expect(scaleToPercent(0.6)).toBe(60);
    expect(scaleToPercent(1)).toBe(100);
    expect(scaleToPercent(1.8)).toBe(180);
    expect(scaleToPercent(3)).toBe(200);
    expect(percentToScale(50)).toBe(0.5);
    expect(percentToScale(100)).toBe(1);
    expect(percentToScale(200)).toBe(2);
    expect(percentToScale(47)).toBe(0.5);
    expect(percentToScale(203)).toBe(2);
    expect(percentToScale('180')).toBe(1.8);
    expect(percentToScale('abc')).toBe(1);
  });
});

describe('一次拖动只提交一次', () => {
  it('多次 preview 之后 commit 只成功一次，第二次以及之后的 preview 都作废', () => {
    const g = createGesture({ headScale: 1, headColor: 'red' });
    for (const s of [0.6, 0.8, 1.2, 1.8, 1.5]) {
      const next = g.preview({ headScale: s });
      expect(next.headColor).toBe('red');
    }
    expect(g.previewCount).toBe(5);
    const first = g.commit();
    expect(first.before).toEqual({ headScale: 1, headColor: 'red' });
    expect(first.after).toEqual({ headScale: 1.5, headColor: 'red' });
    expect(first.changed).toBe(true);
    expect(g.commit()).toBeNull();
    expect(g.preview({ headScale: 2 })).toBeNull();
    expect(g.previewCount).toBe(5);
  });

  it('松手时数值没变，仍然只结束一次，changed 为 false', () => {
    const g = createGesture({ headScale: 0.6, headColor: 'pink' });
    g.preview({ headScale: 1.8 });
    g.preview({ headScale: 0.6 });
    const result = g.commit();
    expect(result.changed).toBe(false);
    expect(patchesEqual(result.before, result.after)).toBe(true);
    expect(g.commit()).toBeNull();
  });

  it('两个手势互不影响', () => {
    const a = createGesture({ headScale: 1, headColor: 'red' });
    const b = createGesture({ headScale: 0.5, headColor: 'white' });
    a.preview({ headScale: 2 });
    b.preview({ headColor: 'wine' });
    expect(a.commit().after).toEqual({ headScale: 2, headColor: 'red' });
    expect(b.commit().after).toEqual({ headScale: 0.5, headColor: 'wine' });
  });

  it('preview 会把越界的大小钳住', () => {
    const g = createGesture({ headScale: 1, headColor: 'red' });
    expect(g.preview({ headScale: 8 }).headScale).toBe(2);
    expect(g.preview({ headScale: 0.1 }).headScale).toBe(0.5);
  });
});

describe('花色预设与恢复默认', () => {
  const rose = normalizePresets(ROSE_PRESETS);
  const calla = normalizePresets(CALLA_PRESETS);

  it('玫瑰和马蹄莲的预设名单', () => {
    expect(rose.map((p) => p.label)).toEqual(['红', '粉', '白', '香槟', '黄', '橙', '紫', '双色']);
    expect(calla.map((p) => p.label)).toEqual(['白', '黄', '粉', '紫', '酒红']);
    expect(getDemoPresets('rose')).toBe(ROSE_PRESETS);
    expect(getDemoPresets('tulip')).toEqual([]);
  });

  it('缺省 default 时用第一项；显式 default 优先', () => {
    expect(defaultPreset(rose).id).toBe('red');
    expect(defaultPreset(calla).id).toBe('white');
    const flipped = normalizePresets([
      { id: 'a', label: '甲', color: '#111111' },
      { id: 'b', label: '乙', color: '#222222', default: true },
    ]);
    expect(defaultPreset(flipped).id).toBe('b');
    expect(flipped[0].default).toBe(false);
  });

  it('丢掉不完整项和重复 id，双色保留两个色值', () => {
    const list = normalizePresets([
      { id: 'red', label: '红', color: '#c23b3b' },
      { id: 'red', label: '又一个红', color: '#000000' },
      { label: '', color: '#123456' },
      { id: 'x', label: '坏', color: 'nope' },
      null,
      'red',
      { id: 'bicolor', label: '双色', color: ['#c23b3b', '#f6f3ec'] },
    ]);
    expect(list.map((p) => p.id)).toEqual(['red', 'bicolor']);
    expect(list[1].color).toEqual(['#c23b3b', '#f6f3ec']);
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
  });

  it('id、单色 hex 能对上预设；对不上的 hex 是自定义', () => {
    expect(findPreset(rose, 'champagne').label).toBe('香槟');
    expect(findPreset(rose, '#E7A0B4').id).toBe('pink');
    expect(findPreset(rose, '#112233')).toBeNull();
    expect(isCustomColor(rose, '#112233')).toBe(true);
    expect(isCustomColor(rose, 'bicolor')).toBe(false);
    expect(isCustomColor(rose, null)).toBe(false);
    expect(canonicalHeadColor(rose, null)).toBe('red');
    expect(canonicalHeadColor(rose, '#e7a0b4')).toBe('pink');
    expect(canonicalHeadColor(rose, '#112233')).toBe('#112233');
    expect(canonicalHeadColor(rose, 'nope')).toBe('red');
    expect(canonicalHeadColor(calla, 'wine')).toBe('wine');
    expect(colorValue(rose, 'bicolor')).toEqual(['#c23b3b', '#f6f3ec']);
    expect(colorValue(calla, 'wine')).toBe('#7a2740');
  });

  it('补丁总是带上钳制后的大小和收好的花色', () => {
    expect(stylePatchFromStem({ headScale: 3, headColor: null }, rose)).toEqual({
      headScale: 2,
      headColor: 'red',
    });
    expect(stylePatchFromStem({ headScale: 0.1, headColor: '#112233' }, rose)).toEqual({
      headScale: 0.5,
      headColor: '#112233',
    });
    expect(stylePatchFromStem({ headScale: 1.8, headColor: 'wine' }, calla)).toEqual({
      headScale: 1.8,
      headColor: 'wine',
    });
    expect(stylePatchFromStem({}, [])).toEqual({ headScale: 1, headColor: null });
  });
});