import json, math, os

base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
data = json.load(open(os.path.join(base, 'assets', 'data', 'scenes.json'), encoding='utf-8'))
sc = data['scenes']

def world(x, y):
    return ((x - 535) * 0.28, (y - 415) * 0.28)

pts = []
for s in sc:
    X, Z = world(s['x'], s['y'])
    pts.append((s['id'], s['name'], s['garden'], s['category'], X, Z, s['x'], s['y']))

print('== 三园世界坐标范围 ==')
for g in ['圆明园', '长春园', '绮春园']:
    gx = [p[4] for p in pts if p[2] == g]
    gz = [p[5] for p in pts if p[2] == g]
    print('%s n=%d  X[%.1f, %.1f]  Z[%.1f, %.1f]' % (g, len(gx), min(gx), max(gx), min(gz), max(gz)))

print('\n== 最近邻 < 9 米（过近重叠候选） ==')
for p in pts:
    ds = [(math.hypot(p[4]-q[4], p[5]-q[5]), q[0], q[1]) for q in pts if q[0] != p[0]]
    ds.sort()
    if ds[0][0] < 9:
        print('%-16s %-10s -> %.1fm  %s(%s)' % (p[0], p[1], ds[0][0], ds[0][1], ds[0][2]))

print('\n== 落在水面内的点位（岛景除外） ==')
waters = [('后湖', -60, 0, 15, 1.3, 1.0), ('福海', -4, -30, 23, 1.25, 1.0),
          ('长春西湖', 46, -43, 13, 1.2, 1.0), ('绮春湖', 62, 36, 15, 1.35, 0.85)]
islands = {'pengdao', 'fanghu', 'haiyuekaijin', 'wanfang', 'danbohingjing'}
for p in pts:
    for wn, wx, wz, r, sx, sz in waters:
        dx = (p[4]-wx)/(r*sx); dz = (p[5]-wz)/(r*sz)
        if dx*dx + dz*dz < 1:
            tag = ' [岛景]' if p[0] in islands else ''
            print('%-16s %-10s in %s%s' % (p[0], p[1], wn, tag))

print('\n== 原始 x/y 范围 ==')
for g in ['圆明园', '长春园', '绮春园']:
    gx = [p[6] for p in pts if p[2] == g]; gy = [p[7] for p in pts if p[2] == g]
    print('%s  x[%d,%d]  y[%d,%d]' % (g, min(gx), max(gx), min(gy), max(gy)))
