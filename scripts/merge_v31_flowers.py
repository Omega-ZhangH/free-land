#!/usr/bin/env python3
"""v3.1：新花材（百合 / 多色玫瑰 / 康乃馨 / 雏菊 / 多头玫瑰 / 鹤望兰 / 马蹄莲）接入 public/flower-data.json（幂等）。
规则（不编数据）：
- 只采用有来源的值；没有来源的保持「待确认」。值以「待确认」开头的视为待确认。
- 马蹄莲分颜色条目（ikebana-codex/flower-data-calla.json）合并进数据，标 inApp:false。
- app 里只有一个「百合」/「马蹄莲」花材（颜色是外观）：生成通用条目 lily / calla。
  某字段只有在所有品种/颜色条目「值 + 来源」都一致时才填，否则「待确认」，并在 note 里写明原因（保守取舍）。
- 别名（meta.appAliases，运行时解析，数据只存一份）：
    mrose（多色玫瑰）→ rose（斗南玫瑰）：同为斗南单头切花玫瑰，颜色不影响季节/瓶插/处理要点；
    bird（鹤望兰模型）→ strelitzia（鹤望兰/天堂鸟）：同一花材，只是 id 不同。
- carnation / daisy / sprayrose：数据 id 与 app id 相同，直接对应。雏菊不并入小菊（见 merge-conflicts.md 的保守原则）。
用法：python3 scripts/merge_v31_flowers.py && python3 scripts/flower_data_csv.py"""
import json, re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
CODEX = Path(__import__('os').environ.get('IKB_CODEX_DIR', ROOT / 'data' / 'sources' / 'ikebana-codex'))
DATA = ROOT / 'public' / 'flower-data.json'
CALLA = CODEX / 'flower-data-calla.json'
P = '待确认'
FIELDS = ['season', 'price', 'vaseLife', 'care']
base, calla = json.loads(DATA.read_text()), json.loads(CALLA.read_text())
src = (ROOT / 'src' / 'plants.js').read_text()
base_ids = set(re.findall(r"^\s+(\w+): \{ name: '", src, re.M))
new_ids = set(re.findall(r"^\s+(\w+): \{\s*\n?\s*name: '", (ROOT / 'src' / 'flowers-next.js').read_text(), re.M))
new_ids |= set(re.findall(r"^  (\w+): \{ name: '", (ROOT / 'src' / 'flowers-next.js').read_text(), re.M))
assert {'lily', 'mrose', 'carnation', 'daisy', 'sprayrose', 'bird', 'calla'} <= new_ids, new_ids
ALIASES = {'mrose': 'rose', 'bird': 'strelitzia'}
ALIAS_NOTES = {
  'mrose': '「多色玫瑰」沿用「斗南玫瑰」条目的数据（同为斗南单头切花玫瑰）；双色等特殊品种的价格可能不同，需工作室确认。',
  'bird': '「鹤望兰」数据条目 id 为 strelitzia（鹤望兰 / 天堂鸟）。',
}
def pending(v): return v in (None, '') or (isinstance(v, str) and v.startswith(P))
def has_val(x): return bool(x) and not pending(x.get('value')) and bool(x.get('source'))
def clean(x):
    if has_val(x): return {k: v for k, v in x.items() if k != 'filledThisPass'}
    out = {'value': P, 'source': None, 'accessed': None}
    note = x.get('note') if x else None
    if x and isinstance(x.get('value'), str) and x['value'].startswith(P) and x['value'] != P:
        note = (x['value'] + ('；' + note if note else ''))
    if note: out['note'] = note
    return out
# 1) 马蹄莲分颜色条目
for k, fl in calla['flowers'].items():
    base['flowers'][k] = {'name': fl['name'], **{f: clean(fl.get(f) or {}) for f in FIELDS}}
ids = {s['id'] for s in base['sources']}
for s in calla['sources']:
    if s['id'] not in ids: base['sources'].append({kk: vv for kk, vv in s.items() if kk != 'addedThisPass'}); ids.add(s['id'])
# 2) 通用条目：所有变体一致才填
def generic(name, variants, label):
    out = {'name': name}
    for f in FIELDS:
        xs = [base['flowers'][v][f] for v in variants]
        sig = {(json.dumps(x.get('value'), ensure_ascii=False), x.get('source')) for x in xs}
        if all(has_val(x) for x in xs) and len(sig) == 1:
            out[f] = dict(xs[0]); out[f]['note'] = ((xs[0].get('note') or '') + f' （{label}各条目此项资料一致：' + ' / '.join(variants) + '）').strip()
        else:
            filled = [v for v, x in zip(variants, xs) if has_val(x)]
            why = '各条目都没有可靠来源' if not filled else f'{label}之间不一致或部分缺失（有来源：{"、".join(filled) or "无"}；共 {len(variants)} 条），未合并成一个值'
            out[f] = {'value': P, 'source': None, 'accessed': None, 'note': f'{why}；详见 ' + ' / '.join(variants) + '。'}
    return out
LILIES = ['lily_yellow', 'lily_pink', 'lily_white']
CALLAS = list(calla['flowers'].keys())
base['flowers']['lily'] = generic('百合', LILIES, '三个百合品种（黄天霸 / 索尔邦 / 西伯利亚）')
base['flowers']['lily']['cardNote'] = '百合：app 里的「百合」不分品种。三个报价品种（黄天霸 / 索尔邦 / 西伯利亚）资料一致的项才显示，不一致的显示「待确认」。'
base['flowers']['calla'] = generic('马蹄莲', CALLAS, '五个颜色的马蹄莲')
base['flowers']['calla']['cardNote'] = '马蹄莲：app 里的「马蹄莲」颜色只是外观。各颜色资料一致的项才显示；上市季节和瓶插天数各颜色不一致或缺失，显示「待确认」。'
# 3) inApp：app 中有模型（含别名指向的条目）
app_ids = base_ids | new_ids
targets = {ALIASES.get(k, k) for k in app_ids}
for k, fl in base['flowers'].items():
    fl['inApp'] = k in targets
    for f in FIELDS: fl.setdefault(f, {'value': P, 'source': None, 'accessed': None})
base['flowers']['strelitzia']['appId'] = 'bird'
m = base['meta']
m['version'] = 3
m['appAliases'] = ALIASES
m['appAliasNotes'] = ALIAS_NOTES
m['mergedV31'] = '2026-10-11：v3.1 新花材接入（马蹄莲分颜色条目、通用 lily / calla、别名 mrose→rose、bird→strelitzia；只取有来源的值）'
extra = 'appAliases：app 花材 id → 数据条目 id（运行时解析）；appId：数据条目对应的 app 花材 id。'
if extra not in (m.get('fieldExtras') or ''):
    m['fieldExtras'] = (m.get('fieldExtras') or '') + ' ' + extra
# 4) Codex 别名定稿（ikebana-codex/alias-decisions.json，P13：13 merge / 16 separate / 3 待确认）——直接采用，不重新判断。
#    只在花材数据层跨 id 合并；plants.js 的模型 key 不改（eucalyptus 保持 eucalyptus）。
AD = json.loads((CODEX / 'alias-decisions.json').read_text())
present = set(base['flowers'])
applied, pending, separate = [], [], []
data_alias = {}
alias_name = {}
for e in AD['entries']:
    a_, b_ = e['ids']
    row = {'key': e['key'], 'ids': e['ids'], 'names': e['names'], 'decision': e['decision'], 'canonicalId': e.get('canonicalId')}
    if e['decision'] == 'merge' and a_ != b_:
        canon = e['canonicalId']; other = b_ if canon == a_ else a_
        row['inThisData'] = other in present or canon in present
        if other in present and canon not in present:  # 本数据里的条目在花材数据层并到 canonical
            data_alias[other] = canon; alias_name[other] = e['names'].split(' / ')[e['ids'].index(canon)]
        applied.append(row)
    elif e['decision'] == '待确认': row['inThisData'] = a_ in present or b_ in present; pending.append(row)
    elif e['decision'] == 'separate': separate.append(row)
for k, canon in data_alias.items():
    fl = base['flowers'][k]; fl['canonicalId'] = canon
    fl['aliasNote'] = f'按 Codex 别名定稿，这条数据就是「{alias_name[k]}」（{canon}）：原「尤加利」条目实为圆叶尤加利。'if k == 'eucalyptus' else f'按 Codex 别名定稿，这条数据与「{alias_name[k]}」（{canon}）为同一条。'
for row in pending:
    for i in row['ids']:
        if i in present:
            fl = base['flowers'][i]; other = [x for x in row['ids'] if x != i][0]
            nm = row['names'].split(' / ')[row['ids'].index(other)]
            fl.setdefault('aliasPending', [])
            if not any(x['with'] == other for x in fl['aliasPending']):
                fl['aliasPending'].append({'with': other, 'name': nm, 'value': P, 'key': row['key']})
m['aliasDecisions'] = {
    'from': 'ikebana-codex/alias-decisions.json（P13 别名冲突定稿，' + AD['meta']['generated'] + '）',
    'counts': AD['meta']['counts'], 'dataAliases': data_alias,
    'mergeCrossId': [r for r in applied], 'pending': pending,
    'separateCount': len(separate),
    'rule': '只在花材数据层合并；模型 key 不改；待确认的不合并，信息卡显示「待确认」。',
}
DATA.write_text(json.dumps(base, ensure_ascii=False, indent=2) + '\n')
print('dataAliases', data_alias, 'pending', [r['key'] for r in pending]); print('flowers', len(base['flowers']), 'inApp', sum(f['inApp'] for f in base['flowers'].values()), 'sources', len(base['sources']))
for k in ['lily', 'calla']:
    print(k, {f: ('待确认' if base['flowers'][k][f]['value'] == P else 'OK') for f in FIELDS})
