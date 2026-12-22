# -*- coding: utf-8 -*-
# #237 评估现成 HumanAnim.glb 素模底子：bbox/网格/材质/动画 + 全身正视/侧视渲染
import bpy, mathutils, os, json

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\HumanAnim.glb"
OUTDIR = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\char"

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

os.makedirs(OUTDIR, exist_ok=True)
report = {"meshes": [], "anims": [a.name for a in bpy.data.actions]}

for ob in bpy.data.objects:
    if ob.type == 'MESH':
        me = ob.data
        xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
        mats = [m.name for m in me.materials]
        report["meshes"].append({"name": ob.name, "verts": len(me.vertices), "polys": len(me.polygons),
            "bbox": [round(min(xs),3), round(min(ys),3), round(min(zs),3), round(max(xs),3), round(max(ys),3), round(max(zs),3)], "mats": mats})

# 全局世界坐标 bbox（mesh 局部经 armature 缩放后尺度会放大，必须取世界坐标）
world_pts = []
for ob in bpy.data.objects:
    if ob.type == 'MESH' and ob.name != 'Icosphere':
        for v in ob.data.vertices:
            world_pts.append(ob.matrix_world @ v.co)
xs=[p.x for p in world_pts]; ys=[p.y for p in world_pts]; zs=[p.z for p in world_pts]
cx=(min(xs)+max(xs))/2; cy=(min(ys)+max(ys))/2; cz=(min(zs)+max(zs))/2
h = max(zs)-min(zs)
report["height"] = round(h,3); report["center"] = [round(cx,3),round(cy,3),round(cz,3)]
report["world_bbox"] = [round(min(xs),3),round(min(ys),3),round(min(zs),3),round(max(xs),3),round(max(ys),3),round(max(zs),3)]

with open(os.path.join(OUTDIR, "humananim_report.json"), "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print("REPORT", json.dumps(report, ensure_ascii=False))

# 相机：全身正视 / 侧视
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = 512; scene.render.resolution_y = 768
def setup_cam(eye, target):
    cam = bpy.data.cameras.new('cam'); camob = bpy.data.objects.new('cam', cam)
    scene.collection.objects.link(camob)
    camob.location = eye
    direction = mathutils.Vector(target) - camob.location
    camob.rotation_euler = direction.to_track_quat('-Z','Y').to_euler()
    scene.camera = camob
h = report.get("height", 1.7); cz = report.get("center", [0,0,0])[2]
# 正视（沿 -Y）
setup_cam((0, -h*1.6, cz), (0, 0, cz))
scene.render.filepath = os.path.join(OUTDIR, "ha_front.png"); bpy.ops.render.render(write_still=True)
# 侧视（沿 +X）
setup_cam((h*1.6, 0, cz), (0, 0, cz))
scene.render.filepath = os.path.join(OUTDIR, "ha_side.png"); bpy.ops.render.render(write_still=True)
print("RENDERED")
