import bpy, os, json, mathutils
D=os.path.dirname(__file__)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=os.path.join(D,"hero_base.glb"))
arm=next((o for o in bpy.data.objects if o.type=='ARMATURE'),None)
if arm and arm.animation_data: arm.animation_data.action=None
bpy.context.view_layer.update()
for bn in ["Head","UpperChest","Pelvis","UpperLeg.L","UpperLeg.R"]:
    b=arm.data.bones.get(bn)
    if not b: continue
    print(bn,"head_local=", [round(x,3) for x in b.head_local], "tail_local=", [round(x,3) for x in b.tail_local])
# 头部 mesh 世界坐标范围
for ob in bpy.data.objects:
    if ob.type=='MESH' and ob.name in ('Face','Hair_01','Ears','BaseMesh'):
        ws=[ob.matrix_world @ v.co for v in ob.data.vertices]
        xs=[v.x for v in ws];ys=[v.y for v in ws];zs=[v.z for v in ws]
        print(ob.name,"world x[%.2f,%.2f] y[%.2f,%.2f] z[%.2f,%.2f]"%(min(xs),max(xs),min(ys),max(ys),min(zs),max(zs)))
