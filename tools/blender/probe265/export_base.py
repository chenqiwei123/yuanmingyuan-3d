import bpy, os, json
D=os.path.dirname(__file__)
SRC=os.path.abspath(os.path.join(D,"..","..","..","assets","models","poc","StylizedChar.glb"))
OUT=os.path.join(D,"hero_base.glb")
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)
# 剔除孤立无材质占位球（非绑骨、无材质）
removed=[]
for ob in list(bpy.data.objects):
    if ob.type=='MESH' and not ob.vertex_groups and len(ob.data.materials)==0:
        removed.append(ob.name); bpy.data.objects.remove(ob, do_unlink=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_skins=True)
report={"removed":removed,"anims":[a.name for a in bpy.data.actions],
        "meshes":[o.name for o in bpy.data.objects if o.type=='MESH'],
        "arms":[o.name for o in bpy.data.objects if o.type=='ARMATURE']}
json.dump(report, open(os.path.join(D,"export_base.json"),"w"), ensure_ascii=False, indent=2)
print("EXPORT removed=",removed,"meshes=",len(report["meshes"]),"anims=",len(report["anims"]))
