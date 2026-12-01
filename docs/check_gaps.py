import json, os, math
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = json.load(open(os.path.join(root, 'assets/data/scenes.json'), encoding='utf-8'))
sc = d['scenes'] if isinstance(d, dict) else d
FIX = {'yuyueyuanfei': {'dz': -6}, 'xifengxiuse': {'dz': 3}, 'huifangshuyuan': {'dx': -3},
       'wenyuange': {'dx': 3}, 'ritianlinyu': {'dz': -3}, 'tongleyuan': {'dz': 3}, 'zuoshilinliu': {'dx': 5},
       'louyuekaiyun': {'dx': 7}, 'kuorandagong': {'dx': -6, 'dz': -6}, 'hanqiuguan': {'dz': 12}}

def pw(x, y):
    return (x - 535) * 0.28, (y - 415) * 0.28

pts = []
for s in sc:
    X, Z = pw(s['x'], s['y'])
    f = FIX.get(s['id'], {})
    pts.append((s['id'], s['name'], X + f.get('dx', 0), Z + f.get('dz', 0)))

print("== 避让后最近邻 < 10 米 ==")
for i, (a, na, xa, za) in enumerate(pts):
    for b, nb, xb, zb in pts[i + 1:]:
        dist = math.hypot(xa - xb, za - zb)
        if dist < 10:
            print(f"{a:16s}{na:12s} <-> {b:16s}{nb:12s} {dist:.1f}m")
