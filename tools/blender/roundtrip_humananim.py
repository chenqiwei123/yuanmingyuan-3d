# -*- coding: utf-8 -*-
# #245 对照：原始 HumanAnim 裸模直接导出往返，诊断 skin 权重 + Walk 帧骨位/网格变形
import bpy, os, json, sys

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\HumanAnim.glb"
RT  = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\char\humananim_roundtrip.glb"
OUTJ = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\char\roundtrip_diag.json"

bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)
bpy.ops.export_scene.gltf(filepath=RT, export_format='GLB', use_selection=False,
                          export_animations=True, export_skins=True)

bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=RT)

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
out = {"rt": RT, "bones": len(arm.data.bones) if arm else 0, "meshes": [], "bone_move": {}, "anims": [a.name for a in bpy.data.actions]}
for ob in bpy.data.objects:
    if ob.type == 'MESH':
        out["meshes"].append({"name": ob.name, "vg": len(ob.vertex_groups), "verts": len(ob.data.vertices)})

if arm:
    KEY = ["LeftArm", "LeftForeArm", "LeftHand", "LeftUpLeg", "LeftLeg"]
    def pose():
        d = {}
        for pb in arm.pose.bones:
            if pb.name in KEY:
                d[pb.name] = [round(pb.head.x,4), round(pb.head.y,4), round(pb.head.z,4)]
        return d
    rest = pose()
    walk = next((a for a in bpy.data.actions if a.name.endswith('|Walk')), None)
    if walk:
        arm.animation_data.action = walk
        bpy.context.view_layer.update(); bpy.context.scene.frame_set(12); bpy.context.view_layer.update()
        moved = pose()
        for k in KEY:
            if k in rest and k in moved:
                out["bone_move"][k] = [round(moved[k][i]-rest[k][i],4) for i in range(3)]

os.makedirs(os.path.dirname(OUTJ), exist_ok=True)
with open(OUTJ, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
print("RT", json.dumps(out, ensure_ascii=False))
