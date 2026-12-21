# -*- coding: utf-8 -*-
# #231 批量诊断候选人形 GLB：骨数 / 皮肤关节 / 每骨顶点权重 / 动画通道
import bpy, json, os

BASE = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc"
OUT = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\chars_report.json"
FILES = ["human.glb", "HumanAnim.glb", "StylizedChar.glb", "nazha_rigged.glb", "nazha_rigged_draco.glb"]

report = {}
for fn in FILES:
    path = os.path.join(BASE, fn)
    if not os.path.exists(path):
        report[fn] = {"missing": True}; continue
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=path)

    arms = [o for o in bpy.data.objects if o.type == 'ARMATURE']
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    bones = []
    skin_joints = 0
    vcount = {}
    if arms:
        arm = arms[0]
        bones = [b.name for b in arm.data.bones]
        for m in meshes:
            vg = m.vertex_groups
            vc = {g.name: 0 for g in vg}
            for v in m.data.vertices:
                for g in v.groups:
                    nm = vg[g.group].name
                    vc[nm] = vc.get(nm, 0) + 1
            for nm, c in vc.items():
                vcount[nm] = vcount.get(nm, 0) + c
        # 皮肤关节数
        for m in meshes:
            if m.find_armature():
                pass
    anims = {a.name: len(a.fcurves) for a in bpy.data.actions}
    report[fn] = {
        "size_kb": round(os.path.getsize(path) / 1024, 1),
        "armatures": len(arms), "meshes": len(meshes),
        "bones": len(bones), "bone_names": bones,
        "anims": anims,
        "vcount": {k: vcount[k] for k in sorted(vcount, key=lambda x: -vcount[x])},
    }

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)

for fn, r in report.items():
    if r.get("missing"): print(fn, "MISSING"); continue
    print("==", fn, "size=", r["size_kb"], "bones=", r["bones"], "meshes=", r["meshes"], "anims=", list(r["anims"].keys()))
    print("   vcount=", json.dumps(r["vcount"]))
