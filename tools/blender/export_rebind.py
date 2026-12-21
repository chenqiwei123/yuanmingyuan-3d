# -*- coding: utf-8 -*-
# #231 就近权重重绑 + 导出 Draco GLB（保留原 8 个动画 clip）
# 用法: blender --background --python export_rebind.py
import bpy, json

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\nazha_rigged_draco.orig.glb"
OUT = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\nazha_rigged_draco.glb"
REPORT = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\export_report.json"

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
mesh = next((o for o in bpy.data.objects if o.type == 'MESH' and o.name == 'node_0'), None)
assert arm and mesh

segs = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in arm.data.bones}
EXCLUDE = [n for n in segs if ('Thumb' in n or 'Index' in n or 'Toe' in n)]
cand = [n for n in segs if n not in EXCLUDE]

def dist_seg(p, h, t):
    d = t - h; l2 = d.length_squared
    if l2 < 1e-12: return (p - h).length
    u = max(0.0, min(1.0, (p - h).dot(d) / l2))
    return (p - (h + d * u)).length

for vg in list(mesh.vertex_groups):
    mesh.vertex_groups.remove(vg)
for n in cand:
    mesh.vertex_groups.new(name=n)
vgmap = {g.name: g for g in mesh.vertex_groups}
vcount = {n: 0 for n in cand}

for v in mesh.data.vertices:
    p = v.co
    ds = sorted(((dist_seg(p, *segs[n]), n) for n in cand))[:4]
    ws = [1.0 / (d + 0.03) for d, _ in ds]; s = sum(ws)
    for (_, n), w in zip(ds, ws):
        vgmap[n].add([v.index], w / s, 'ADD'); vcount[n] += 1

# 导出 GLB（Draco 压缩 + 动画）
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=False,
    export_animations=True, export_skins=True)

anims = [a.name for a in bpy.data.actions]
report = {"out": OUT, "verts": len(mesh.data.vertices), "polys": len(mesh.data.polygons),
          "anims": anims, "vcount": {n: vcount[n] for n in sorted(vcount, key=lambda x: -vcount[x])}}
with open(REPORT, "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print("EXPORT verts=%d polys=%d anims=%d" % (report["verts"], report["polys"], len(anims)))
print("ANIMS", json.dumps(anims))
