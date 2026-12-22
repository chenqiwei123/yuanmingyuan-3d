# -*- coding: utf-8 -*-
# 批量渲染 Gobkit NPC 候选全身正视，目检服饰身份贴合度
import bpy, mathutils, os, glob, json

INDIR = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\tools_gltf\npc_glb"
OUTDIR = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\tools_gltf\npc_glb\shots"
os.makedirs(OUTDIR, exist_ok=True)

scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = 512; scene.render.resolution_y = 768
scene.render.image_settings.file_format = 'PNG'
try:
    scene.display.shading.color_type = 'TEXTURE'
    scene.display.shading.light = 'STUDIO'
except Exception:
    pass

def clear():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for c in (bpy.data.meshes, bpy.data.cameras):
        for x in list(c):
            if x.users == 0: c.remove(x)

def setup_cam(eye, target):
    cam = bpy.data.cameras.new('cam'); camob = bpy.data.objects.new('cam', cam)
    scene.collection.objects.link(camob)
    camob.location = eye
    direction = mathutils.Vector(target) - camob.location
    camob.rotation_euler = direction.to_track_quat('-Z','Y').to_euler()
    scene.camera = camob

for glb in sorted(glob.glob(os.path.join(INDIR, "*.glb"))):
    name = os.path.splitext(os.path.basename(glb))[0]
    clear()
    bpy.ops.import_scene.gltf(filepath=glb)
    world_pts = []
    for ob in bpy.data.objects:
        if ob.type == 'MESH':
            for v in ob.data.vertices:
                world_pts.append(ob.matrix_world @ v.co)
    if not world_pts:
        print("NO MESH", name); continue
    xs=[p.x for p in world_pts]; ys=[p.y for p in world_pts]; zs=[p.z for p in world_pts]
    h = max(zs)-min(zs); cz=(min(zs)+max(zs))/2
    cx=(min(xs)+max(xs))/2; cy=(min(ys)+max(ys))/2
    setup_cam((cx, cy-h*1.15, cz), (cx, cy, cz))
    out = os.path.join(OUTDIR, name + ".png")
    scene.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print("OK", name, "height=", round(h,3))
print("DONE")
