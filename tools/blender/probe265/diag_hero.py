import bpy, os, json, mathutils

SRC = os.path.join(os.path.dirname(__file__), "..","..","..","assets", "models", "poc", "StylizedChar.glb")
SRC = os.path.abspath(SRC)
OUT = os.path.join(os.path.dirname(__file__), "diag_hero.json")

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

report = {"armatures": [], "meshes": [], "anims": [], "bbox": None}
allv = []
for ob in bpy.data.objects:
    if ob.type == 'ARMATURE':
        bones = []
        for b in ob.data.bones:
            bones.append({"name": b.name,
                          "head": [round(x,3) for x in b.head_local],
                          "tail": [round(x,3) for x in b.tail_local],
                          "parent": b.parent.name if b.parent else None})
        report["armatures"].append({"name": ob.name, "bones": bones})
    elif ob.type == 'MESH':
        vgroups = [g.name for g in ob.vertex_groups]
        mats = [m.name for m in ob.data.materials if m]
        sk = [k.name for k in ob.data.shape_keys.key_blocks] if ob.data.shape_keys else []
        report["meshes"].append({"name": ob.name, "verts": len(ob.data.vertices),
            "polys": len(ob.data.polygons), "mats": mats, "vgroups": vgroups,
            "shapekeys": sk, "parent": ob.parent.name if ob.parent else None})
        allv += [v.co.copy() for v in ob.data.vertices]

if allv:
    lo = mathutils.Vector((min(v.x for v in allv), min(v.y for v in allv), min(v.z for v in allv)))
    hi = mathutils.Vector((max(v.x for v in allv), max(v.y for v in allv), max(v.z for v in allv)))
    report["bbox"] = {"min": [round(x,3) for x in lo], "max": [round(x,3) for x in hi],
                      "height": round(hi.z-lo.z,3), "width_x": round(hi.x-lo.x,3), "depth_y": round(hi.y-lo.y,3)}

for a in bpy.data.actions:
    report["anims"].append({"name": a.name, "frames": [round(a.frame_range[0],1), round(a.frame_range[1],1)],
                            "channels": len(a.fcurves)})

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)

print("ARM", [(a["name"], len(a["bones"])) for a in report["armatures"]])
print("BBOX", report["bbox"])
for m in report["meshes"]:
    print("MESH", m["name"], "v=", m["verts"], "p=", m["polys"], "mats=", m["mats"], "sk=", m["shapekeys"])
print("ANIMS", [(a["name"], a["frames"]) for a in report["anims"]])
