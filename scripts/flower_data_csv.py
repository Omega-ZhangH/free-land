# public/flower-data.json → public/flower-data.csv（Excel 可直接打开，UTF-8 BOM）
import json, csv, os
root = os.path.join(os.path.dirname(__file__), '..', 'public')
d = json.load(open(os.path.join(root, 'flower-data.json'), encoding='utf-8'))
LAB = {'season': '昆明斗南常见上市季节', 'price': '参考价格区间', 'vaseLife': '瓶插天数', 'care': '处理要点'}
with open(os.path.join(root, 'flower-data.csv'), 'w', encoding='utf-8-sig', newline='') as fp:
    w = csv.writer(fp)
    w.writerow(['id', '花材', '字段', '值', '每枝最低(元)', '每枝最高(元)', '来源网址', '访问日期', '备注', '其他来源', 'app 中已有（否=暂不显示）', '信息卡提醒'])
    for k, fl in d['flowers'].items():
        for key, lab in LAB.items():
            x = fl[key]; v = x['value']
            more = [u for u in (x.get('sources') or []) if u != x.get('source')]
            w.writerow([k, fl['name'], lab, '；'.join(v) if isinstance(v, list) else v, x.get('perStemMin', ''), x.get('perStemMax', ''), x.get('source') or '', x.get('accessed') or '', x.get('note', ''),
                        ' '.join(more), '是' if fl.get('inApp', True) else '否', fl.get('cardNote', '')])
print('ok')
