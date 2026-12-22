# -*- coding: utf-8 -*-
# #247 诊断 StylizedChar（主角绑定底子）：rest 姿态全身渲染 + 部件/骨名/姿态量测
import bpy, mathutils, os, json

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\StylizedChar.glb"
OUTDIR = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\char"

bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
if arm and arm.animation_data:
    arm.animation_data.action = None
bpy.context.view_layer.update(); bpy.context.scene.frame_set(0); bpy.context.view_layer.update()

scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = 512; scene.render.resolution_y = 768
try:
    scene.display.shading.color_type = 'MATERIAL'; scene.display.shading.light = 'STUDIO'
except Exception:
    pass

pts=[]; meshes=[]
for ob in bpy.data.objects:
    if ob.type=='MESH':
        meshes.append({"name":ob.name,"verts":len(ob.data.vertices),"vg":len(ob.vertex_groups)})
        for v in ob.data.vertices: pts.append(ob.matrix_world @ v.co)
xs=[p.x for p in pts]; ys=[p.y for p in pts]; zs=[p.z for p in pts]
bb=[min(xs),min(ys),min(zs),max(xs),max(ys),max(zs)]
h=bb[5]-bb[2]; cz=(bb[2]+bb[5])/2; cx=(bb[0]+bb[3])/2; cy=(bb[1]+bb[4])/2

def cam(eye,tgt):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); scene.collection.objects.link(o)
    o.location=eye; o.rotation_euler=(mathutils.Vector(tgt)-o.location).to_track_quat('-Z','Y').to_euler()
    scene.camera=o

os.makedirs(OUTDIR, exist_ok=True)
cam((cx, cy-h*1.15, cz),(cx,cy,cz)); scene.render.filepath=os.path.join(OUTDIR,"st_rest_front.png"); bpy.ops.render.render(write_still=True)
cam((cx+h*1.15, cy, cz),(cx,cy,cz)); scene.render.filepath=os.path.join(OUTDIR,"st_rest_side.png"); bpy.ops.render.render(write_still=True)

bones=[b.name for b in arm.data.bones] if arm else []
rep={"bbox":[round(x,3) for x in bb],"h":round(h,3),"meshes":meshes,"bones":bones,"anims":[a.name for a in bpy.data.actions]}
with open(os.path.join(OUTDIR,"stylized_rest.json"),"w",encoding="utf-8") as f:
    json.dump(rep,f,ensure_ascii=False,indent=2)
print("REPORT", json.dumps({"bbox":rep["bbox"],"meshes":meshes,"nbones":len(bones),"anims":len(rep["anims"])}))
