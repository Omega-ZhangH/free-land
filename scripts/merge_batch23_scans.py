#!/usr/bin/env python3
"""花材库第二、三批（batch23）扫描花材接入 public/flower-data.json（幂等）。
来源：ikebana-codex/flower-expansion/flower-data.expanded.json（Codex 资料，带来源 URL / 访问日期）。
规则（不编数据）：
- 只采用「有值 + 有来源」的字段；否则「待确认」。
- 季节：app 字段含义是「昆明斗南常见上市季节」；资料里只有「自然花期」（scope=自然花期），不等于上市期，
  所以季节一律写「待确认」，自然花期写在 note 里。
- 价格一律「待确认」（UI 不显示价格，FEATURES.showPrices=false）。
- lotuspod_scan / statice_scan 通过 meta.appAliases 共用已有条目 lotuspod / statice。
用法：python3 scripts/merge_batch23_scans.py && python3 scripts/flower_data_csv.py"""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'public' / 'flower-data.json'
EXP = Path(__import__('os').environ.get('IKB_CODEX_DIR', ROOT / 'data' / 'sources' / 'ikebana-codex')) / 'flower-expansion' / 'flower-data.expanded.json'
P = '待确认'
MAP = {'plum': 'plum', 'pine': 'pine', 'snowwillow': 'snowwillow', 'wheat': 'wheat', 'pompon': 'pompon_chrysanthemum', 'foxtail': 'setaria_viridis'}
ALIASES = {'lotuspod_scan': 'lotuspod', 'statice_scan': 'statice'}
ALIAS_NOTES = {'lotuspod_scan': '「莲蓬（3D 扫描）」共用「莲蓬（鲜）」条目的数据（同一商品，只是模型不同）。',
               'statice_scan': '「星辰花（3D 扫描）」共用「勿忘我（补血草）」条目（Limonium sinuatum，见 compare.md）。'}
SCAN_NOTE = {'pine': '扫描是赤松 Pinus densiflora（代用）；花市松枝具体种待确认。',
             'snowwillow': '扫描是珍珠绣线菊 Spiraea thunbergii（日本花市「雪柳」）；国内「雪柳」是否同种待确认。',
             'foxtail': '扫描是大狗尾草 Setaria faberi（同属代用）；数据条目按狗尾草 Setaria viridis。'}
data, exp = json.loads(DATA.read_text()), json.loads(EXP.read_text())['flowers']
def ok(f): return isinstance(f, dict) and f.get('source') and f.get('value') not in (None, '') and not (isinstance(f['value'], str) and f['value'].startswith(P))
def clean(f, keys=('value', 'source', 'accessed', 'note')):
    return {k: f[k] for k in keys if k in f}
for app_id, src_id in MAP.items():
    e = exp[src_id]
    out = {'name': e['name'] + '（3D 扫描）', 'inApp': True, 'batch23': True}
    s = e.get('season') or {}
    nat = f"自然花期（非上市期）：{s['value']}（来源 {s['source']}）。" if ok(s) else ''
    out['season'] = {'value': P, 'source': None, 'accessed': None, 'note': '斗南上市季节：待确认。' + nat}
    out['price'] = {'value': P, 'source': None, 'accessed': None, 'note': '价格：待确认。', 'perStemMin': None, 'perStemMax': None}
    for k in ('vaseLife', 'care'):
        f = e.get(k)
        out[k] = clean(f) if ok(f) else {'value': P, 'source': None, 'accessed': None, 'note': (f or {}).get('note') or f'{k}：待确认。'}
    for k in ('aliases', 'colors', 'scientificName', 'origin'):
        f = e.get(k)
        if ok(f): out[k] = clean(f)
    out['category'] = {'plum': '枝材', 'pine': '枝材', 'snowwillow': '枝材', 'wheat': '干花', 'pompon': '主花', 'foxtail': '叶材'}[app_id]
    out['note'] = '花材库第二、三批扫描花材（数据来自 ikebana-codex/flower-expansion/flower-data.expanded.json#' + src_id + '）。' + SCAN_NOTE.get(app_id, '')
    data['flowers'][app_id] = out
for k in ALIASES.values(): data['flowers'][k]['inApp'] = True  # 扫描版上线后，被共用的条目也在界面上
meta = data.setdefault('meta', {})
meta.setdefault('appAliases', {'mrose': 'rose', 'bird': 'strelitzia'}).update(ALIASES)
meta.setdefault('appAliasNotes', {}).update(ALIAS_NOTES)
DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
print('ok', len(data['flowers']))
