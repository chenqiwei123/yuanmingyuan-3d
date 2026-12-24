import bpy, os, json
D=os.path.dirname(__file__)
SRC=os.path.abspath(os.path.join(D,"..","..","..","assets","models","poc","StylizedChar.glb"))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)
rep={"objs":[]}
for ob in bpy.data.objects:
    if ob.type=='MESH':
        mods=[(m.type, getattr(m.object,'name',None)) for m in ob.modifiers]
        rep["objs"].append({"name":ob.name,"scale":list(ob.scale),"loc":list(ob.location),"vg":len(ob.vertex_groups),"mods":mods})
    if ob.type=='ARMATURE':
        rep["arm"]={"name":ob.name,"scale":list(ob.scale),"loc":list(ob.location),"rot":list(ob.rotation_euler)}
OUT=os.path.join(D,"hero_roundtrip.glb")
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_skins=True)
json.dump(rep, open(os.path.join(D,"roundtrip.json"),"w"), ensure_ascii=False, indent=2)
print("ROUNDTRIP mesh=",len(rep["objs"]),"arm=",rep.get("arm"))
