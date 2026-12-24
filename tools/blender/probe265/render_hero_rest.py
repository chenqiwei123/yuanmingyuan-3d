import bpy, mathutils, os, json
D=os.path.dirname(__file__)
SRC=os.path.abspath(os.path.join(D,"..","..","..","assets","models","poc","StylizedChar.glb"))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)
arm=next((o for o in bpy.data.objects if o.type=='ARMATURE'),None)
if arm and arm.animation_data: arm.animation_data.action=None
bpy.context.view_layer.update(); bpy.context.scene.frame_set(0); bpy.context.view_layer.update()
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'; sc.render.resolution_x=512; sc.render.resolution_y=768
try: sc.display.shading.color_type='MATERIAL'; sc.display.shading.light='STUDIO'
except Exception: pass
pts=[]
for ob in bpy.data.objects:
    if ob.type=='MESH':
        for v in ob.data.vertices: pts.append(ob.matrix_world @ v.co)
xs=[p.x for p in pts]; ys=[p.y for p in pts]; zs=[p.z for p in pts]
bb=[min(xs),min(ys),min(zs),max(xs),max(ys),max(zs)]
h=bb[5]-bb[2]; cz=(bb[2]+bb[5])/2; cx=(bb[0]+bb[3])/2; cy=(bb[1]+bb[4])/2
def cam(eye,tgt):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); sc.collection.objects.link(o)
    o.location=eye; o.rotation_euler=(mathutils.Vector(tgt)-o.location).to_track_quat('-Z','Y').to_euler(); sc.camera=o
cam((cx,cy-h*1.15,cz),(cx,cy,cz)); sc.render.filepath=os.path.join(D,"hero_front.png"); bpy.ops.render.render(write_still=True)
cam((cx+h*1.15,cy,cz),(cx,cy,cz)); sc.render.filepath=os.path.join(D,"hero_side.png"); bpy.ops.render.render(write_still=True)
json.dump({"bbox":[round(x,3) for x in bb],"h":round(h,3)}, open(os.path.join(D,"hero_rest.json"),"w"))
print("BBOX", [round(x,3) for x in bb], "H", round(h,3))
