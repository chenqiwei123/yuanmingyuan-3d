import bpy, os, json
D=os.path.dirname(__file__)
SRC=os.path.abspath(os.path.join(D,"..","..","..","assets","models","poc","StylizedChar.glb"))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)
arm=None
for ob in bpy.data.objects:
    if ob.type=='ARMATURE': arm=ob
# 应用 armature 缩放，把 100x 烘进骨骼 rest，对象归一
bpy.context.view_layer.objects.active=arm
arm.select_set(True)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
rep={"arm_scale_after":list(arm.scale),"arm_loc":list(arm.location)}
OUT=os.path.join(D,"hero_rtfix.glb")
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_skins=True)
json.dump(rep, open(os.path.join(D,"rtfix.json"),"w"), ensure_ascii=False, indent=2)
print("RTFIX arm=",rep)
