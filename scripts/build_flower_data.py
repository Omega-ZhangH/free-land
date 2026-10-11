# 生成 public/flower-data.json（主数据）与 public/flower-data.csv（同内容表格副本）。
# 只填写有公开来源的字段；没有可靠来源的一律为「待确认」。改数据可直接改 JSON，再运行：
#   python3 scripts/flower_data_csv.py   （JSON → CSV）
import json, os
P = '待确认'
ACC = '2026-10-10'
DUOOD_HOME = 'http://www.duood.com/Default.aspx'
DUOOD_ALL = 'http://www.duood.com/GoodsList.aspx'
UCD = 'https://postharvest.ucdavis.edu/produce-facts-sheets/'
NCSU = 'https://gardening.ces.ncsu.edu/gardening-plants/flowers-2/selecting-caring-for-cut-flowers/'
CBG = 'https://www.chicagobotanic.org/blog/how-to/secret-long-lasting-cut-hydrangeas'
MSU = 'https://www.accessibility.extension.msstate.edu/sites/default/files/publications/P3853_web.pdf'
DUOOD_NOTE = '多德花卉批发网「2026年10月10日今日鲜花报价」（昆明斗南批发参考价，C–A 级；不含包装代办费、运费、机场提货费）'

def pend(): return {'value': P, 'source': None, 'accessed': None}
def f(value, source, note=None, **kw):
    d = {'value': value, 'source': source, 'accessed': ACC}
    if note: d['note'] = note
    d.update(kw); return d

GENERAL_CARE = f(['45° 斜剪，至少剪去约 1.3 cm（½ 英寸）', '去掉水线以下的叶片', '每 2–3 天换水、洗瓶并回剪'], NCSU,
                 '通用切花处理要点（NC State Extension），非该花材专属')
NAMES = {
 'rose': '斗南玫瑰', 'camellia': '山茶', 'orchid': '蝴蝶兰', 'hydrangea': '绣球', 'chrysanthemum': '小菊', 'gypsophila': '满天星',
 'azalea': '杜鹃枝', 'eucalyptus': '尤加利', 'aspidistra': '叶兰', 'orchidleaf': '兰叶', 'reed': '芦苇', 'rattan': '藤条',
 'bamboo': '竹枝', 'branch': '干枝', 'lotus': '干莲蓬', 'driedreed': '干芦苇', 'bunnytail': '兔尾草',
}
D = {k: {'name': v, 'season': pend(), 'price': pend(), 'vaseLife': pend(), 'care': pend()} for k, v in NAMES.items()}

D['rose']['price'] = f('¥15–60 / 扎（20 枝，单头玫瑰各品种 C–A 级）≈ ¥0.75–3.00 / 枝', DUOOD_ALL,
    DUOOD_NOTE + '；取当日有报价的单头玫瑰品种最低 C 级（戴安娜 15 元）与最高 A 级（粉荔枝 60 元）', perStemMin=0.75, perStemMax=3.0)
D['rose']['vaseLife'] = f('约 10 天（商品切花，处理得当时）', UCD + 'roses-spray-rose-sweetheart-rose',
    'UC Davis：most commercial-cut roses will easily last in the vase for 10 days')
D['rose']['care'] = f(['去掉水线以下的叶片和刺（放入保鲜液时不影响瓶插寿命）', '部分商品品种对乙烯敏感', '花瓣出现褐斑/灰霉（Botrytis）的不要选'],
    UCD + 'roses-spray-rose-sweetheart-rose')
D['hydrangea']['price'] = f('¥9–16 / 枝（1 枝/扎，各色 C–A 级）', DUOOD_HOME, DUOOD_NOTE, perStemMin=9, perStemMax=16)
D['hydrangea']['care'] = f(['极易失水：买回/剪下后立刻入水', '花头发蔫时整朵浸入温水约半小时复水', '摘掉叶片减少蒸腾；不要敲碎茎底', '花艺师常把剪口蘸明矾粉帮助吸水'],
    CBG, '前三条：Chicago Botanic Garden；明矾一条：Mississippi State Univ. Extension P3853（' + MSU + '）')
D['chrysanthemum']['price'] = f('¥8–12 / 扎（10 枝，「小雏菊」各色 C–A 级）≈ ¥0.8–1.2 / 枝', DUOOD_HOME,
    DUOOD_NOTE + '；报价表中的品名为「小雏菊」，按小菊参考', perStemMin=0.8, perStemMax=1.2)
D['chrysanthemum']['care'] = f(['去掉茎下部约 1/3 的叶片', '长途运输后回剪约 2.5 cm 再充分吸水', '剪在木质化部分之上，利于吸水', '对乙烯不敏感'],
    UCD + 'chrysanthemum')
D['eucalyptus']['price'] = f('¥7–9 / 枝（「圆叶尤加利」1 枝/扎，C–A 级）', DUOOD_HOME,
    DUOOD_NOTE + '；同表另有大叶多枝尤加利 ¥9–12/扎（10 枝）、银水滴尤加利 ¥6–8/扎（10 枝）', perStemMin=7, perStemMax=9)
D['eucalyptus']['care'] = f(['保持充足吸水：缺水时部分品种会释放乙烯', '茎尖不要选已萎蔫的', '枝叶发黏，可戴手套处理'], UCD + 'eucalyptus')
D['gypsophila']['care'] = f(['怕缺水和强光，易发褐萎缩', '对乙烯敏感（开放小花萎蔫）', '潮湿易生灰霉，选花苞多、无褐点的'], UCD + 'babys-breath-gypsophilia')
D['orchid']['care'] = f(['蝴蝶兰对乙烯非常敏感', '整枝至少有两朵开放时再买'], UCD + 'orchids',
    'UC Davis Orchids（含 Phalaenopsis 等属）')
for k in ['camellia', 'azalea', 'aspidistra', 'orchidleaf', 'reed', 'bamboo']:
    D[k]['care'] = GENERAL_CARE

SOURCES = [
 {'id': 'duood-20261010', 'title': '多德花卉批发网 · 今日花价（2026年10月10日报价，昆明斗南）', 'url': DUOOD_HOME, 'url2': DUOOD_ALL, 'accessed': ACC,
  'fields': '玫瑰/绣球/小菊/尤加利 参考价格', 'note': '批发商每日报价，按 C/B/A 等级；价格每天变动，仅作预算参考'},
 {'id': 'ucd-rose', 'title': 'UC Davis Postharvest Center · Roses fact sheet (Reid, 2004)', 'url': UCD + 'roses-spray-rose-sweetheart-rose', 'accessed': ACC, 'fields': '玫瑰 瓶插天数、处理要点'},
 {'id': 'ucd-mum', 'title': 'UC Davis Postharvest Center · Chrysanthemum fact sheet', 'url': UCD + 'chrysanthemum', 'accessed': ACC, 'fields': '小菊 处理要点'},
 {'id': 'ucd-gyp', 'title': "UC Davis Postharvest Center · Baby's Breath fact sheet", 'url': UCD + 'babys-breath-gypsophilia', 'accessed': ACC, 'fields': '满天星 处理要点'},
 {'id': 'ucd-euca', 'title': 'UC Davis Postharvest Center · Eucalyptus fact sheet', 'url': UCD + 'eucalyptus', 'accessed': ACC, 'fields': '尤加利 处理要点'},
 {'id': 'ucd-orchid', 'title': 'UC Davis Postharvest Center · Orchids fact sheet', 'url': UCD + 'orchids', 'accessed': ACC, 'fields': '蝴蝶兰 处理要点'},
 {'id': 'cbg-hydrangea', 'title': 'Chicago Botanic Garden · The secret to long-lasting cut hydrangeas (2023)', 'url': CBG, 'accessed': ACC, 'fields': '绣球 处理要点'},
 {'id': 'msu-p3853', 'title': "Mississippi State Univ. Extension P3853 · Professional Florist's Manual", 'url': MSU, 'accessed': ACC, 'fields': '绣球 明矾处理'},
 {'id': 'ncsu-cut', 'title': 'NC State Extension · Selecting & Caring for Cut Flowers', 'url': NCSU, 'accessed': ACC, 'fields': '山茶/杜鹃枝/叶兰/兰叶/芦苇/竹枝 通用处理要点'},
]
out = {
 'meta': {'version': 1, 'updated': ACC, 'currency': 'CNY', 'pending': P,
          'note': '只填写有公开来源的字段，并记录来源网址与访问日期；其余为「待确认」。价格是斗南批发参考价，每日变动，不含包装/运费。上市季节暂无可靠公开来源，全部待确认，请工作室按实际补充。',
          'howToEdit': '直接编辑本文件（build 后为 dist/flower-data.json，可不重新构建直接替换）。perStemMin/perStemMax 为每枝价格（元），采购清单用它计算；没有就写 null。'},
 'sources': SOURCES, 'flowers': D,
}
root = os.path.join(os.path.dirname(__file__), '..', 'public')
with open(os.path.join(root, 'flower-data.json'), 'w', encoding='utf-8') as fp: json.dump(out, fp, ensure_ascii=False, indent=2)
print('ok')
