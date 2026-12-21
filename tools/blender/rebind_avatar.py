# -*- coding: utf-8 -*-
# #231 主角 GLB 蒙皮重绑：自动权重按骨架把顶点分配到四肢/躯干/头颈骨
# 阶段1：重绑 + 统计每骨受影响顶点数/权重和（暂不导出）
import bpy, json, os, sys

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\nazha_rigged_draco.glb"
OUT = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\rebind_report.json"

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
mesh = next((o for o in bpy.data.objects if o.type == 'MESH' and o.name == 'node_0'), None)
print("ARM", arm.name if arm else None, "MESH", mesh.name if mesh else None)

# 清空旧顶点组（仅四躯干骨），准备重绑
if mesh:
    for vg in list(mesh.vertex_groups):
        mesh.vertex_groups.remove(vg)
    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')  # 解除与骨架父子，避免循环
    arm.select_set(True)
    bpy.context.view_layer.objects.active = mesh
    # 自动权重（bone heat）：按骨架封闭体积分配顶点
    bpy.ops.object.parent_set(type='ARMATURE_AUTO', keep_transform=True)

# 统计每骨受影响顶点数 / 权重和
report = {"bones": {}, "verts": 0, "polys": 0}
if mesh:
    me = mesh.data
    report["verts"] = len(me.vertices)
    report["polys"] = len(me.polygons)
    vg = mesh.vertex_groups
    vcount = {g.name: 0 for g in vg}
    wsum = {g.name: 0.0 for g in vg}
    for v in me.vertices:
        for g in v.groups:
            nm = vg[g.group].name
            vcount[nm] += 1
            wsum[nm] += g.weight
    for nm in vg:
        report["bones"][nm.name] = {"verts": vcount[nm.name], "weight": round(wsum[nm.name], 1)}

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)

print("REBIND verts=%d polys=%d bones=%d" % (report["verts"], report["polys"], len(report["bones"])))
for nm, d in sorted(report["bones"].items(), key=lambda x: -x[1]["verts"]):
    print("  %-18s verts=%-6d weight=%s" % (nm, d["verts"], d["weight"]))
