#!/usr/bin/env python3
"""v3.0-D：把 ikebana-codex/templates-from-photos.json 转成 src/photo-templates.js（可重复运行）。
用法：python3 scripts/import_photo_templates.py [json路径]
- 主/副/客、轮廓直接取自 JSON（单位 S，与 templates.js 同构）；有 tiltActual 时用真实角度（垂枝 >85°）。
- 每枝的材料用「拟用 key」（可能是尚未实现的花材），运行时经 src/substitutes.js 映射到现有花材。
- extras 只作为半透明辅助目标与示范插入，不计分（沿用现有三枝评分）。"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__import__('os').environ.get('IKB_CODEX_DIR', ROOT / 'data' / 'sources' / 'ikebana-codex')) / 'templates-from-photos.json'
d = json.loads(SRC.read_text())
# 拟用材料 key（顺序 = stemsDetail 主/副/客；extras 按 JSON 顺序，None = 无方向的填充，跳过）
SPEC = {
  'photo_crescent_goblet': dict(key='goblet_crescent', name='照片 · 高脚杯不对称新月形', vessel='goblet',
      mats=['eucalyptus', 'dendrobium', 'rose'], extras=['eucalyptus', 'dendrobium', 'rose', 'rose']),
  'photo_round_dome': dict(key='round_dome', name='照片 · 圆头花束形', vessel='ceramic',
      mats=['rose', 'rose', 'rose'], extras=['rose', 'rose', None, None], fill=['waxflower', 'eucalyptus']),
  'photo_modern_fan': dict(key='modern_free', name='照片 · 现代自由式', vessel='mushroom_bottle',
      mats=['curly_willow', 'fern', 'fern'], extras=['palmfan', 'palmfan', 'orchid', 'lotus_pod_fresh', 'gypsophila', 'fern']),
  'photo_lotus_suiban': dict(key='lotus_suiban', name='照片 · 水盘剑山莲花式', vessel='suiban',
      mats=['lotus_leaf', 'lotus_leaf', 'lotus_flower'], extras=['lotus_bud', 'lotus_leaf', 'lotus_leaf', 'lotus_leaf', 'lotus_pod_fresh']),
}
r2 = lambda x: round(float(x), 3)
out = {}
for jk, sp in SPEC.items():
    t = d['templates'][jk]
    stems = []
    for i, sd in enumerate(t['stemsDetail']):
        stems.append(dict(tilt=int(sd.get('tiltActual', sd['tilt'])), rot=int(sd['rot']), len=r2(sd['len']), mat=sp['mats'][i], label=sd['material']))
    extras = []
    for e, m in zip(t['extras'], sp['extras']):
        if m is None or 'tilt' not in e: continue
        extras.append(dict(tilt=int(e.get('tiltActual', e['tilt'])), rot=int(e['rot']), len=r2(e['len']), mat=m, label=e['material'], role=e['role']))
    out[sp['key']] = dict(name=sp['name'], short=t['short'], desc=t['desc'], photo=True, vessel=sp['vessel'],
        stems=stems, extras=extras, fill=sp.get('fill', []), silhouette=[[r2(x), r2(y)] for x, y in t['silhouette']],
        source=Path(t['source']['photo'].split(' ')[0]).name, uncertainties=t.get('uncertainties', []))
js = ('// 由 scripts/import_photo_templates.py 从 ikebana-codex/templates-from-photos.json 生成，勿手改。\n'
      '// 数值均为单张照片估计（estimate）；mat 为拟用花材 key，经 substitutes.js 映射到现有花材。\n'
      'export const PHOTO_TEMPLATES = ' + json.dumps(out, ensure_ascii=False, indent=1) + ';\n')
(ROOT / 'src' / 'photo-templates.js').write_text(js)
print('wrote', len(out), 'templates')
