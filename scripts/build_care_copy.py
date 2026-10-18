#!/usr/bin/env python3
"""v3.1：ikebana-codex/care-copy.json（+ care-data.json 的来源标题）→ public/care-copy.json，供花材信息卡显示养护文案。
只收 app 里有模型的花材；文案、来源、依据与 flag 原样保留，不改写。
id 对应（保守）：只用 id 完全相同的条目。尤加利（eucalyptus）按 Codex 别名定稿 D10 使用 eucalyptus_round 的文案（银元 = 待确认、小叶 = separate，不套用）；
雏菊（daisy）不套用小菊（chrysanthemum）的文案；干花（dried_*）不套用鲜花。没有对应文案的花材在信息卡显示「待确认」。
用法：python3 scripts/build_care_copy.py"""
import json, re
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
CODEX = Path(__import__('os').environ.get('IKB_CODEX_DIR', ROOT / 'data' / 'sources' / 'ikebana-codex'))
copy = json.loads((CODEX / 'care-copy.json').read_text())
care = {e['id']: e for e in json.loads((CODEX / 'care-data.json').read_text())}
app_ids = set(re.findall(r"^\s+(\w+): \{ name: '", (ROOT / 'src' / 'plants.js').read_text(), re.M))
app_ids |= set(re.findall(r"^  (\w+): \{\s*(?:\n\s*)?name: '", (ROOT / 'src' / 'flowers-next.js').read_text(), re.M))
# 跨 id 只用 Codex 别名定稿（alias-decisions.json）里的 merge：例如 D10 尤加利 eucalyptus → eucalyptus_round。
# 待确认（D08 / D12 银元尤加利、D21 银柳/猫柳）与 separate 一律不套用。
AD = json.loads((CODEX / 'alias-decisions.json').read_text())
CARE_ALIASES = {}
for e in AD['entries']:
    if e['decision'] != 'merge' or e['ids'][0] == e['ids'][1]: continue
    canon = e['canonicalId']; other = [i for i in e['ids'] if i != canon][0]
    CARE_ALIASES[other] = canon
titles = {}
for e in care.values():
    for sec in (e.get('care') or {}).values():
        for it in (sec or {}).get('items') or []:
            if it.get('source') and it.get('sourceTitle'): titles.setdefault(it['source'], it['sourceTitle'])
    for f in ('vaseLife',):
        x = e.get(f) or {}
        if x.get('source') and x.get('sourceTitle'): titles.setdefault(x['source'], x['sourceTitle'])
out = {'meta': {
  'from': 'ikebana-codex/care-copy.json（P11 养护卡文案）+ care-data.json（来源标题）',
  'built': '2026-10-11', 'rule': '文案、sources、basis、flag 原样保留；flag 非空 = 含通用规程 / 近缘种 / 名称歧义等，信息卡上显示提醒。',
  'aliases': CARE_ALIASES, 'missing': [],
}, 'entries': {}}
for k in sorted(app_ids):
    cid = CARE_ALIASES.get(k, k)
    e = copy.get(cid)
    if not e or not e.get('text'):
        out['meta']['missing'].append(k); continue
    out['entries'][k] = {'copyId': cid, 'text': e['text'], 'flag': e.get('flag'), 'basis': e.get('basis') or [],
                         'sources': [{'url': u, 'title': titles.get(u)} for u in e.get('sources') or []],
                         'nameNotes': (care.get(cid) or {}).get('nameNotes') or []}
(ROOT / 'public' / 'care-copy.json').write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n')
print('entries', sorted(out['entries']), 'missing', len(out['meta']['missing']))
