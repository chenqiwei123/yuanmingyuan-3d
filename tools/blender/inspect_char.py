# -*- coding: utf-8 -*-
# #231 候选角色外观/构成核对：渲染 rest 正面 + 导出 mesh/材质/动画帧范围
import bpy, mathutils, os, json

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\StylizedChar.glb"
OUTDIR = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\char"
OUT = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\char_report.json"

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

os.makedirs(OUTDIR, exist_ok=True)
scene = bpy.context.scene

meshes = []
for ob in bpy.data.objects:
    if ob.type == 'MESH':
        mats = []
        for m in ob.data.materials:
            if m: mats.append({"name": m.name,
                               "color": list(m.diffuse_color) if hasattr(m, 'diffuse_color') else None})
        meshes.append({"name": ob.name, "verts": len(ob.data.vertices),
                       "polys": len(ob.data.polygons), "mats": mats,
                       "parent": ob.parent.name if ob.parent else None})

anims = [{"name": a.name, "frames": [round(a.frame_range[0], 1), round(a.frame_range[1], 1)],
          "channels": len(a.fcurves)} for a in bpy.data.actions]

# 相机：正面 + 侧面
def setup_cam(loc, target):
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam)
    scene.collection.objects.link(co)
    co.location = loc
    d = mathutils.Vector(target) - co.location
    co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = co
    return co

scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = 512; scene.render.resolution_y = 512

# 合并 bbox 自动取景
import mathutils
bb = None
for ob in bpy.data.objects:
    if ob.type == 'MESH':
        for v in ob.data.vertices:
            if bb is None: bb = mathutils.Vector(v.co)
            else:
                for i in range(3): bb[i] = min(bb[i], v.co[i])
                bb2 = None
# 简化：直接用顶点 min/max 求中心
allv = [v.co.copy() for ob in bpy.data.objects if ob.type == 'MESH' for v in ob.data.vertices]
lo = mathutils.Vector((min(v.x for v in allv), min(v.y for v in allv), min(v.z for v in allv)))
hi = mathutils.Vector((max(v.x for v in allv), max(v.y for v in allv), max(v.z for v in allv)))
ctr = (lo + hi) * 0.5
height = max(hi.z - lo.z, 0.1)
dist = height * 1.8

def setup_cam(loc, target):
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam)
    scene.collection.objects.link(co)
    co.location = loc
    d = mathutils.Vector(target) - co.location
    co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = co
    return co

setup_cam((ctr.x, lo.y - dist, ctr.z), ctr)
scene.render.filepath = os.path.join(OUTDIR, 'stylized_front.png')
bpy.ops.render.render(write_still=True)
setup_cam((lo.x - dist, ctr.y, ctr.z), ctr)
scene.render.filepath = os.path.join(OUTDIR, 'stylized_side.png')
bpy.ops.render.render(write_still=True)

report = {"meshes": meshes, "anims": anims}
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print("MESHES", len(meshes), "ANIMS", len(anims))
for m in meshes: print("  ", m["name"], "v=", m["verts"], "p=", m["polys"], "mats=", [x["name"] for x in m["mats"]])
for a in anims: print("  anim", a["name"], a["frames"], "ch=", a["channels"])
