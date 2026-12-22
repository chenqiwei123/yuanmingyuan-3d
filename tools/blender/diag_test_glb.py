# -*- coding: utf-8 -*-
# #245 诊断 npc_test.glb：mesh/vertex group/skin/骨架动画通道，对比 rest 与 Walk 帧骨位
import bpy, json, os, sys
SRC = sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\npc_test.glb"
OUTJ = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\char\test_glb_diag.json"
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
out = {"armature": arm.name if arm else None, "bones": len(arm.data.bones) if arm else 0,
       "meshes": [], "actions": [a.name for a in bpy.data.actions], "bone_move": {}, "action_detail": {}}
for a in bpy.data.actions:
    bones = set(); kf = 0
    for fc in a.fcurves:
        bones.add(fc.data_path.split('"')[1] if '"' in fc.data_path else fc.data_path)
        kf += len(fc.keyframe_points)
    out["action_detail"][a.name] = {"fcurves": len(a.fcurves), "bones": sorted(bones), "keyframes": kf}

KEY = ["Hips", "Spine2", "Head", "LeftArm", "LeftForeArm", "LeftHand", "LeftUpLeg", "LeftLeg"]
for ob in bpy.data.objects:
    if ob.type == 'MESH':
        vg = [g.name for g in ob.vertex_groups]
        out["meshes"].append({"name": ob.name, "verts": len(ob.data.vertices),
                              "vg_count": len(vg), "vg_sample": vg[:8],
                              "parent": ob.parent.name if ob.parent else None})

if arm:
    def bone_world():
        d = {}
        for pb in arm.pose.bones:
            if pb.name in KEY:
                h = pb.head
                d[pb.name] = [round(h.x, 4), round(h.y, 4), round(h.z, 4)]
        return d
    rest = bone_world()
    walk = next((a for a in bpy.data.actions if a.name.endswith('|Walk')), None)
    if walk:
        arm.animation_data.action = walk
        bpy.context.view_layer.update()
        bpy.context.scene.frame_set(12)
        bpy.context.view_layer.update()
        moved = bone_world()
        for k in KEY:
            if k in rest and k in moved:
                delta = [round(moved[k][i]-rest[k][i], 4) for i in range(3)]
                out["bone_move"][k] = {"rest": rest[k], "walk": moved[k], "delta": delta}

os.makedirs(os.path.dirname(OUTJ), exist_ok=True)
with open(OUTJ, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
print("DIAG", json.dumps(out, ensure_ascii=False)[:1500])
