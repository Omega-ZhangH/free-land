#!/usr/bin/env python3
"""v3.0-D：把 ikebana-codex/flower-data-additions.json 合并进 public/flower-data.json（可重复运行，幂等）。
规则：只采用有来源（source）的值；没有来源的一律保持「待确认」（只保留说明 note）；原有有来源的值不会被无来源的值覆盖。
app 里还没有对应花材模型的条目保留在数据里，但标 inApp:false，界面不显示（等植物做好后改为 true / 自动生效）。
用法：python3 scripts/merge_flower_additions.py [additions.json] && python3 scripts/flower_data_csv.py"""
import json, re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
ADD = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__import__('os').environ.get('IKB_CODEX_DIR', ROOT / 'data' / 'sources' / 'ikebana-codex')) / 'flower-data-additions.json'
DATA = ROOT / 'public' / 'flower-data.json'
P = '待确认'
FIELDS = ['season', 'price', 'vaseLife', 'care']
base, add = json.loads(DATA.read_text()), json.loads(ADD.read_text())
plants = set(re.findall(r"^\s+(\w+): \{ name: '", (ROOT / 'src' / 'plants.js').read_text(), re.M))
# 品名对应 / 口径注意事项（显示在信息卡顶部）
CARD_NOTES = {
  'statice': '注意：斗南花市的「勿忘我」指补血草（Limonium sinuatum），不是紫草科勿忘我（Myosotis）。',
  'daisy': '注意：价格用的是斗南报价中的「小雏菊」，即菊花属多头小菊（雏菊型），不是 Bellis 雏菊；与「小菊」条目为同一份报价。',
  'chrysanthemum': '注意：斗南报价里的「小雏菊」（多头小菊）与本条目为同一份报价。',
  'dendrobium': '品名对应：报价名为「洋兰」，按花市惯例指石斛兰，但未找到来源明确确认。',
  'orchidleaf': '品名对应：「兰叶」按「春兰叶」报价，属推测，需工作室确认。',
  'aspidistra': '品名对应：「叶兰」按「一叶兰」报价。',
  'fern': '品名对应：「蕨叶」按「高山羊齿」（革叶蕨 Rumohra）报价。',
  'curlywillow': '品名对应：「曲柳」按「龙柳」（Salix matsudana ‘Tortuosa’）报价；瓶插为贮存/耐久性描述，不是标准瓶插试验。',
  'strelitzia': '品名对应：「鹤望兰」按「天堂鸟」报价；瓶插数据来自学生资料，质量低。',
  'lily_yellow': '品名对应：黄百合按「黄天霸」报价，具体品种未经来源确认。',
  'reed': '注意：报价品名为「芦苇（灰色）」，可能是干品，需确认鲜/干。',
}
def has_val(x): v = x.get('value'); return v not in (None, '', P) and bool(x.get('source'))
def clean(x):
    """有来源保留；否则变成待确认（只留 note）"""
    if has_val(x): return x
    out = {'value': P, 'source': None, 'accessed': None}
    if x.get('note'): out['note'] = x['note']
    return out
stats = {'taken': 0, 'kept': 0, 'pending': 0, 'new': 0, 'rejectedNoSource': 0}
for k, fl in add['flowers'].items():
    cur = base['flowers'].get(k)
    if cur is None:
        cur = base['flowers'][k] = {'name': fl['name']}
        stats['new'] += 1
    for f in FIELDS:
        x = fl.get(f) or {}
        if x.get('value') not in (None, '', P) and not x.get('source'): stats['rejectedNoSource'] += 1
        old = cur.get(f) or {'value': P, 'source': None, 'accessed': None}
        if has_val(x):
            cur[f] = {kk: vv for kk, vv in x.items() if kk != 'filledThisPass'}; stats['taken'] += 1
        elif has_val(old):
            cur[f] = old; stats['kept'] += 1
        else:
            cur[f] = clean(x if x else old); stats['pending'] += 1
for k, fl in base['flowers'].items():
    fl['inApp'] = k in plants
    if k in CARD_NOTES: fl['cardNote'] = CARD_NOTES[k]
    # 纯价格口径的提醒：价格功能关闭（src/features.js）时不显示
    if k in ('daisy', 'chrysanthemum'): fl['cardNoteTopic'] = 'price'
    for f in FIELDS: fl.setdefault(f, {'value': P, 'source': None, 'accessed': None})
ids = {s['id'] for s in base['sources']}
for s in add['sources']:
    if s['id'] not in ids: base['sources'].append({kk: vv for kk, vv in s.items() if kk != 'addedThisPass'}); ids.add(s['id'])
m = base['meta']
m['version'] = 2
m['merged'] = '2026-10-10：合并 ikebana-codex/flower-data-additions.json（只取有来源的值；新增花材 inApp:false 暂不显示）'
m['sourceCaveats'] = add['meta'].get('sourceCaveats')
m['fieldExtras'] = 'sources：多来源时的全部网址（source 为主来源）；cardNote：信息卡顶部的品名/口径提醒；inApp：app 中是否已有该花材模型。'
DATA.write_text(json.dumps(base, ensure_ascii=False, indent=2) + '\n')
print(stats, 'flowers', len(base['flowers']), 'inApp', sum(f['inApp'] for f in base['flowers'].values()), 'sources', len(base['sources']))
