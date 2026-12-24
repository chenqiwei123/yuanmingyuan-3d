import bpy, os, json
D=os.path.dirname(__file__)
SRC=os.path.join(D,"hero_base.glb")
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)
arm=next((o for o in bpy.data.objects if o.type=='ARMATURE'),None)
if arm and arm.animation_data: arm.animation_data.action=None
bpy.context.view_layer.update()
rows=[]
for b in arm.data.bones:
    wh=arm.matrix_world @ b.head_local
    wt=arm.matrix_world @ b.tail_local
    rows.append({"name":b.name,"parent":b.parent.name if b.parent else None,
        "head":[round(wh.x,3),round(wh.y,3),round(wh.z,3)],
        "tail":[round(wt.x,3),round(wt.y,3),round(wt.z,3)]})
key=["Pelvis","LowerBelly","UpperBelly","LowerChest","UpperChest","Neck","Head",
 "Shoulder.L","UpperArm.L","Elbow.L","LowerArm.L","Paw.L",
 "Shoulder.R","UpperArm.R","Elbow.R","LowerArm.R","Paw.R",
 "UpperLeg.L","LowerLeg.L","Foot.L","UpperLeg.R","LowerLeg.R","Foot.R"]
rm={r["name"]:r for r in rows}
for k in key:
    if k in rm: print(k, "head=",rm[k]["head"], "tail=",rm[k]["tail"])
json.dump(rows, open(os.path.join(D,"bone_world.json"),"w"), ensure_ascii=False, indent=2)
print("TOTAL",len(rows))
