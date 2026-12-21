# -*- coding: utf-8 -*-
# #231 导出骨架骨世界坐标与网格包围盒，核对骨架与 mesh 是否对齐
import bpy, json

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\nazha_rigged_draco.glb"
OUT = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\skeleton_report.json"

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
report = {"bones": {}, "mesh_bbox": None}

if arm:
    for b in arm.data.bones:
        hw = arm.matrix_world @ b.head_local
        tw = arm.matrix_world @ b.tail_local
        report["bones"][b.name] = {
            "head": [round(hw.x, 3), round(hw.y, 3), round(hw.z, 3)],
            "tail": [round(tw.x, 3), round(tw.y, 3), round(tw.z, 3)],
            "parent": b.parent.name if b.parent else None,
        }

for ob in bpy.data.objects:
    if ob.type == 'MESH':
        me = ob.data
        xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
        report["mesh_bbox"] = {
            "name": ob.name, "parent": ob.parent.name if ob.parent else None,
            "min": [round(min(xs), 3), round(min(ys), 3), round(min(zs), 3)],
            "max": [round(max(xs), 3), round(max(ys), 3), round(max(zs), 3)],
            "verts": len(me.vertices)}

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)

print("BONES", len(report["bones"]), "MESH", report["mesh_bbox"])
