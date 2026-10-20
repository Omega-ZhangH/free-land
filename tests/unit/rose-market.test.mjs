// 多色玫瑰（mrose）精细 3D：ROSE_PALETTE 全部预设（含双色）、三档三角形、换色、userData 兼容
import test from 'node:test';
import assert from 'node:assert/strict';
const { PLANTS, buildPlant, setPlantColor, setPlantQuality } = await import('../../src/plants.js');
const { ROSE_PALETTE } = await import('../../src/flowers-next.js');

const triangles = g => { let n = 0; g.traverse(o => { if (o.isMesh) n += o.geometry.index.count / 3; }); return n; };
const BUDGET = { 1: 35000, 0.85: 30000, 0.6: 22000 };
const petalMesh = g => { let m = null; g.traverse(o => { if (o.isMesh && o.material === g.userData.accent[0]) m = o; }); return m; };

test('多色玫瑰：卡片数据不变（palette 8 项含双色）', () => {
  assert.equal(PLANTS.mrose.palette.length, 8);
  assert.ok(PLANTS.mrose.palette.some(p => p.id === 'bicolour' && p.color2));
});

test('多色玫瑰：每个预设（按 id 和按色值）都能构建', () => {
  for (const p of ROSE_PALETTE) {
    for (const c of [p.id, p.color]) {
      const g = buildPlant('mrose', 32, 3, c);
      assert.equal(g.userData.type, 'mrose');
      assert.equal(g.userData.headColor, p.color.toLowerCase());
      assert.equal(g.userData.preset, p.color2 ? p.id : null, `${c}`);
      assert.ok(g.userData.stats.petals >= 28 && g.userData.stats.petals <= 36);
    }
  }
});

test('多色玫瑰：单色时花瓣材质为该色', () => {
  const g = buildPlant('mrose', 32, 3, 'red');
  assert.equal(g.userData.headColor, '#9e1b2c');
  assert.equal('#' + g.userData.accent[0].color.getHexString(), '#9e1b2c');
});

test('多色玫瑰：双色花瓣同时有奶白和红色瓣缘', () => {
  const g = buildPlant('mrose', 32, 3, 'bicolour');
  assert.equal(g.userData.accent[0].color.getHex(), 0xffffff);
  const col = petalMesh(g).geometry.attributes.color.array;
  let red = 0, cream = 0;
  for (let i = 0; i < col.length; i += 3) {
    const [r, gg, b] = [col[i], col[i + 1], col[i + 2]];
    if (r > 0.3 && r > gg * 2.5) red++;
    if (r > 0.6 && gg > 0.55 && b > 0.45) cream++;
  }
  assert.ok(red > 500 && cream > 500, `red ${red} cream ${cream}`);
});

test('多色玫瑰：三档三角形在预算内', () => {
  for (const q of [1, 0.85, 0.6]) {
    setPlantQuality(q);
    for (const c of ['red', 'bicolour']) {
      const n = triangles(buildPlant('mrose', 32, 3, c));
      console.log(`mrose ${c} q=${q} triangles=${n}`);
      assert.ok(n <= BUDGET[q] && n > 8000, `${q}: ${n}`);
    }
  }
  setPlantQuality(1);
});

test('多色玫瑰：换色生效、网格在根上、花头缩放', () => {
  const g = buildPlant('mrose', 32, 3, 'pink');
  setPlantColor(g, '#00ff00');
  assert.equal(g.userData.accent[0].color.getHex(), 0x00ff00);
  g.traverse(o => { if (o.isMesh) assert.equal(o.parent, g); });
  const big = buildPlant('mrose', 32, 3, 'pink', 1.6);
  assert.ok(big.userData.headR > g.userData.headR * 1.4);
});
