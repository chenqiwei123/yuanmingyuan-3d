# -*- coding: utf-8 -*-
# #245 渲染 MVP test GLB：T-pose 正视/侧视 + Walk 迈步帧，目检袍服穿模与肢体扭曲
import bpy, mathutils, os, json

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\npc_test.glb"
OUTDIR = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\char"

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = 512; scene.render.resolution_y = 768
scene.render.image_settings.file_format = 'PNG'
try:
    scene.display.shading.color_type = 'TEXTURE'
    scene.display.shading.light = 'STUDIO'
except Exception:
    pass

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)

def world_bbox():
    pts = []
    for ob in bpy.data.objects:
        if ob.type == 'MESH':
            for v in ob.data.vertices:
                pts.append(ob.matrix_world @ v.co)
    xs=[p.x for p in pts]; ys=[p.y for p in pts]; zs=[p.z for p in pts]
    return min(xs), min(ys), min(zs), max(xs), max(ys), max(zs)

def setup_cam(eye, target):
    cam = bpy.data.cameras.new('cam'); camob = bpy.data.objects.new('cam', cam)
    scene.collection.objects.link(camob)
    camob.location = eye
    d = mathutils.Vector(target) - camob.location
    camob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = camob

bb = world_bbox()
h = bb[5]-bb[2]; cz=(bb[2]+bb[5])/2; cx=(bb[0]+bb[3])/2; cy=(bb[1]+bb[4])/2
os.makedirs(OUTDIR, exist_ok=True)
report = {"bbox": [round(x,3) for x in bb], "height": round(h,3), "anims": [a.name for a in bpy.data.actions]}

# T-pose 正视（沿 -Y）
setup_cam((cx, cy-h*1.15, cz), (cx, cy, cz))
scene.render.filepath = os.path.join(OUTDIR, "npc_mvp_front.png"); bpy.ops.render.render(write_still=True)
# T-pose 侧视（沿 +X）
setup_cam((cx+h*1.15, cy, cz), (cx, cy, cz))
scene.render.filepath = os.path.join(OUTDIR, "npc_mvp_side.png"); bpy.ops.render.render(write_still=True)

# Walk 迈步帧（action 名含 |Walk）
walk = next((a for a in bpy.data.actions if a.name.endswith('|Walk')), None)
if walk and arm:
    arm.animation_data.action = walk
    bpy.context.view_layer.update()
    scene.frame_set(12)
    bpy.context.view_layer.update()
    setup_cam((cx, cy-h*1.15, cz), (cx, cy, cz))
    scene.render.filepath = os.path.join(OUTDIR, "npc_mvp_walk.png"); bpy.ops.render.render(write_still=True)
    report["walk_frame"] = 12

with open(os.path.join(OUTDIR, "npc_mvp_render.json"), "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print("RENDER", json.dumps(report, ensure_ascii=False))
