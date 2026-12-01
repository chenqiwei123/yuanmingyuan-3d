import json, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = json.load(open(os.path.join(root, 'assets/data/scenes.json'), encoding='utf-8'))
sc = d['scenes'] if isinstance(d, dict) else d
want = ['xifengxiuse', 'sheweicheng', 'zuoshilinliu', 'yuyueyuanfei', 'tianrantuhua', 'louyuekaiyun', 'shangxiatiantian', 'kuorandagong']
for s in sc:
    if s['id'] in want:
        X, Z = (s['x'] - 535) * 0.28, (s['y'] - 415) * 0.28
        print(f"{s['id']:16s}{s['name']:12s} 原始 X{X:6.1f} Z{Z:6.1f}  x{s['x']} y{s['y']}")
