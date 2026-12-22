# -*- coding: utf-8 -*-
# #243 细诊断 HumanAnim.glb：armature 变换 / 关键骨局部坐标 / 裸网格父子与权重分布 / 动画 clip
import bpy, os, json, mathutils

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\HumanAnim.glb"
OUTDIR = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\char"

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
report = {"armature": None, "bones": {}, "meshes": [], "anims": []}

if arm:
    report["armature"] = {
        "name": arm.name,
        "location": [round(v, 4) for v in arm.location],
        "rotation": [round(v, 4) for v in arm.rotation_euler],
        "scale": [round(v, 4) for v in arm.scale],
        "world_matrix": [round(x, 4) for row in arm.matrix_world for x in row],
    }
    KEY = ["Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "HeadTop_End",
           "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand",
           "RightShoulder", "RightArm", "RightForeArm", "RightHand",
           "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot"]
    for b in arm.data.bones:
        if b.name in KEY:
            report["bones"][b.name] = {
                "head_local": [round(v, 4) for v in b.head_local],
                "tail_local": [round(v, 4) for v in b.tail_local],
                "parent": b.parent.name if b.parent else None,
            }

for ob in bpy.data.objects:
    if ob.type == 'MESH':
        me = ob.data
        xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
        vg = {}
        for g in ob.vertex_groups:
            vg[g.name] = 0
        for v in me.vertices:
            for g in v.groups:
                vg[ob.vertex_groups[g.group].name] = vg.get(ob.vertex_groups[g.group].name, 0) + 1
        wpts = [ob.matrix_world @ v.co for v in me.vertices]
        wx = [p.x for p in wpts]; wy = [p.y for p in wpts]; wz = [p.z for p in wpts]
        report["meshes"].append({
            "name": ob.name,
            "parent": ob.parent.name if ob.parent else None,
            "verts": len(me.vertices), "polys": len(me.polygons),
            "local_bbox": [round(min(xs), 3), round(min(ys), 3), round(min(zs), 3), round(max(xs), 3), round(max(ys), 3), round(max(zs), 3)],
            "world_bbox": [round(min(wx), 3), round(min(wy), 3), round(min(wz), 3), round(max(wx), 3), round(max(wy), 3), round(max(wz), 3)],
            "vertex_groups": vg,
        })

for a in bpy.data.actions:
    fr = a.frame_range
    report["anims"].append({"name": a.name, "range": [round(fr[0], 1), round(fr[1], 1)]})

os.makedirs(OUTDIR, exist_ok=True)
with open(os.path.join(OUTDIR, "humananim_rig.json"), "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print("RIG REPORT", json.dumps(report, ensure_ascii=False)[:2000])
