# -*- coding: utf-8 -*-
# #231 主角 GLB 就近权重重绑：主干骨按空间线段距离反比分配顶点，排除 rest 飞脱的指/趾骨
# 阶段1：重绑 + 统计每骨顶点数/权重和（暂不导出）
import bpy, json, mathutils

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\nazha_rigged_draco.glb"
OUT = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\proximity_report.json"

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
mesh = next((o for o in bpy.data.objects if o.type == 'MESH' and o.name == 'node_0'), None)
assert arm and mesh, "armature/mesh not found"

# 骨局部线段（mesh 与 arm 同层级，局部空间一致）
segs = {}
for b in arm.data.bones:
    segs[b.name] = (b.head_local.copy(), b.tail_local.copy())

# 排除 rest 飞脱的指骨/趾骨
EXCLUDE = [n for n in segs if ('Thumb' in n or 'Index' in n or 'Toe' in n)]
cand = [n for n in segs if n not in EXCLUDE]
print("CAND", len(cand), "EXCLUDED", EXCLUDE)

def dist_seg(p, h, t):
    d = t - h
    l2 = d.length_squared
    if l2 < 1e-12:
        return (p - h).length
    u = (p - h).dot(d) / l2
    u = max(0.0, min(1.0, u))
    return (p - (h + d * u)).length

# 清旧组
for vg in list(mesh.vertex_groups):
    mesh.vertex_groups.remove(vg)
for n in cand:
    mesh.vertex_groups.new(name=n)

vgmap = {g.name: g for g in mesh.vertex_groups}
vcount = {n: 0 for n in cand}
wsum = {n: 0.0 for n in cand}

me = mesh.data
for v in me.vertices:
    p = v.co
    ds = sorted(((dist_seg(p, *segs[n]), n) for n in cand))[:4]
    ws = [1.0 / (d + 0.03) for d, _ in ds]
    s = sum(ws)
    for (_, n), w in zip(ds, ws):
        wn = w / s
        vgmap[n].add([v.index], wn, 'ADD')
        vcount[n] += 1
        wsum[n] += wn

report = {"verts": len(me.vertices), "polys": len(me.polygons), "excluded": EXCLUDE,
          "bones": {n: {"verts": vcount[n], "weight": round(wsum[n], 1)}
                    for n in sorted(cand, key=lambda x: -vcount[x])}}
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)

print("PROX verts=%d polys=%d" % (report["verts"], report["polys"]))
for n, d in report["bones"].items():
    print("  %-14s verts=%-6d weight=%s" % (n, d["verts"], d["weight"]))
