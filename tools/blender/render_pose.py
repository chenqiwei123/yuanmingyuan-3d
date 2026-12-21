# -*- coding: utf-8 -*-
# #231 Blender 原生摆姿渲染：确认就近权重蒙皮是否随骨变形（排除 Three.js 叠加干扰）
import bpy, mathutils, os

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\nazha_rigged_draco.orig.glb"
OUTDIR = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\pose"

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
mesh = next((o for o in bpy.data.objects if o.type == 'MESH' and o.name == 'node_0'), None)

# ---- 就近权重重绑（与 export_rebind 一致）----
segs = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in arm.data.bones}
EXCLUDE = [n for n in segs if ('Thumb' in n or 'Index' in n or 'Toe' in n)]
cand = [n for n in segs if n not in EXCLUDE]

def dist_seg(p, h, t):
    d = t - h; l2 = d.length_squared
    if l2 < 1e-12: return (p - h).length
    u = max(0.0, min(1.0, (p - h).dot(d) / l2))
    return (p - (h + d * u)).length

for vg in list(mesh.vertex_groups):
    mesh.vertex_groups.remove(vg)
for n in cand:
    mesh.vertex_groups.new(name=n)
vgmap = {g.name: g for g in mesh.vertex_groups}
for v in mesh.data.vertices:
    p = v.co
    ds = sorted(((dist_seg(p, *segs[n]), n) for n in cand))[:4]
    ws = [1.0 / (d + 0.03) for d, _ in ds]; s = sum(ws)
    for (_, n), w in zip(ds, ws):
        vgmap[n].add([v.index], w / s, 'ADD')

# ---- 相机 ----
os.makedirs(OUTDIR, exist_ok=True)
scene = bpy.context.scene
cam = bpy.data.cameras.new('cam')
camob = bpy.data.objects.new('cam', cam)
scene.collection.objects.link(camob)
camob.location = (1.4, -1.8, 0.7)
direction = mathutils.Vector((0, 0, 0.5)) - camob.location
camob.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
scene.camera = camob
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = 640; scene.render.resolution_y = 640

def render(tag):
    scene.render.filepath = os.path.join(OUTDIR, tag + '.png')
    bpy.ops.render.render(write_still=True)

# rest 基线
render('rest')

# 摆姿：右臂侧平举、右前臂屈、躯干前倾、右腿前抬
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
def setb(name, euler):
    pb = arm.pose.bones[name]
    pb.rotation_mode = 'XYZ'
    pb.rotation_euler = euler
setb('RightShoulder', (0.0, -0.9, 0.0))
setb('RightArm', (0.0, -0.5, 0.0))
setb('RightForeArm', (-0.6, 0.0, 0.0))
setb('Spine1', (0.5, 0.0, 0.0))
setb('RightUpLeg', (-0.6, 0.0, 0.0))
render('pose')
print("RENDERED", OUTDIR)
