# -*- coding: utf-8 -*-
# #231 主角 GLB 骨架/蒙皮/动画诊断（Blender headless）
# 用法: blender --background --python diag_avatar.py
import bpy, json, os

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\nazha_rigged_draco.glb"
OUT = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\diag_report.json"

# 清场默认对象
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

bpy.ops.import_scene.gltf(filepath=SRC)

report = {"objects": [], "bones": [], "meshes": [], "anims": []}

for ob in bpy.data.objects:
    report["objects"].append({"name": ob.name, "type": ob.type,
                              "parent": ob.parent.name if ob.parent else None})
    if ob.type == 'ARMATURE':
        for b in ob.pose.bones:
            report["bones"].append(b.name)
    if ob.type == 'MESH':
        me = ob.data
        w = {}
        vg = ob.vertex_groups
        for v in me.vertices:
            for g in v.groups:
                nm = vg[g.group].name if g.group < len(vg) else "?"
                w[nm] = w.get(nm, 0.0) + g.weight
        # 每骨受影响顶点数
        vcount = {k: 0 for k in w}
        for v in me.vertices:
            for g in v.groups:
                nm = vg[g.group].name if g.group < len(vg) else "?"
                vcount[nm] += 1
        report["meshes"].append({
            "name": ob.name,
            "verts": len(me.vertices),
            "polys": len(me.polygons),
            "weights": {k: round(v, 1) for k, v in sorted(w.items(), key=lambda x: -x[1])},
            "vcount": {k: vcount[k] for k in sorted(vcount, key=lambda x: -vcount[x])},
        })

for a in bpy.data.actions:
    report["anims"].append({"name": a.name,
                            "frames": [round(a.frame_range[0], 1), round(a.frame_range[1], 1)],
                            "channels": len(a.fcurves)})

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)

print("REPORT objects=%d bones=%d meshes=%d anims=%d" % (
    len(report["objects"]), len(report["bones"]), len(report["meshes"]), len(report["anims"])))
print("WEIGHT_SUMMARY")
for m in report["meshes"]:
    print(m["name"], "verts=", m["verts"], "vcount=", json.dumps(m["vcount"]))
print("ANIMS", json.dumps([a["name"] for a in report["anims"]]))
