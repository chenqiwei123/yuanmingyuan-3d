import bpy, os, json
D=os.path.dirname(__file__)
SRC=os.path.join(D,"npc_official_v1.glb")
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)
arm=next((o for o in bpy.data.objects if o.type=='ARMATURE'),None)
nbones=len(arm.data.bones) if arm else 0
meshes=[]; morph=0
for ob in bpy.data.objects:
    if ob.type=='MESH':
        sk=[k.name for k in ob.data.shape_keys.key_blocks] if ob.data.shape_keys else []
        morph+=max(0,len(sk)-1)
        meshes.append({"name":ob.name,"vg":len(ob.vertex_groups),"sk":len(sk)-1})
rep={"nbones":nbones,"meshes":meshes,"morph_total":morph,"anims":[a.name for a in bpy.data.actions]}
json.dump(rep, open(os.path.join(D,"verify_base.json"),"w"), ensure_ascii=False, indent=2)
print("BONES",nbones,"MORPH",morph,"ANIMS",len(rep["anims"]))
for m in meshes: print(" ",m["name"],"vg=",m["vg"],"sk=",m["sk"])
