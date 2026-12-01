import json, os
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = json.load(open(os.path.join(root, 'assets/data/scenes.json'), encoding='utf-8'))
sc = d['scenes'] if isinstance(d, dict) else d
FIX = {'yuyueyuanfei': {'dz': -6}, 'xifengxiuse': {'dz': 3}, 'huifangshuyuan': {'dx': -3},
       'wenyuange': {'dx': 3}, 'ritianlinyu': {'dz': -3}, 'tongleyuan': {'dz': 3}, 'zuoshilinliu': {'dx': 5},
       'louyuekaiyun': {'dx': 7}, 'kuorandagong': {'dx': -6, 'dz': -6}, 'hanqiuguan': {'dz': 12},
       'tiandiyijiachun': {'dx': -3}}
W = [('后湖', -60, 0, 13 * 1.3, 13), ('福海', -4, -30, 20 * 1.25, 20),
     ('长春西湖', 46, -43, 11.5 * 1.2, 11.5), ('绮春湖', 62, 36, 13.5 * 1.35, 13.5 * 0.85)]

def pw(x, y):
    return (x - 535) * 0.28, (y - 415) * 0.28

for s in sc:
    X, Z = pw(s['x'], s['y'])
    f = FIX.get(s['id'], {})
    X += f.get('dx', 0); Z += f.get('dz', 0)
    for n, cx, cz, rx, rz in W:
        e = ((X - cx) / rx) ** 2 + ((Z - cz) / rz) ** 2
        if e < 1:
            print(f"{s['id']:16s}{s['name']:10s}{n} 椭圆系数{e:.2f}  X{X:.1f} Z{Z:.1f}")
