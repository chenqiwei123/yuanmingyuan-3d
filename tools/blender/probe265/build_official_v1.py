import bpy, os, json
D=os.path.dirname(__file__)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=os.path.join(D,"hero_base.glb"))

# 清代官员常服配色（对齐 npc.js robeOfficial/pantsOfficial）
PALETTE = {
  'shirt_01':  (0.227,0.255,0.314),  # 官袍藏青
  'shorts_01': (0.173,0.192,0.251),  # 下裳深色
  'boots_01':  (0.114,0.102,0.090),  # 黑靴
  'brown_hair_01':  (0.090,0.075,0.063),
  'darkbrown_hair_01':(0.071,0.059,0.053),
  'skin':  (0.878,0.706,0.549),
}
def setcol(mat, rgb):
    mat.use_nodes=True
    bs=mat.node_tree.nodes.get('Principled BSDF')
    if bs: bs.inputs['Base Color'].default_value=(*rgb,1.0)
    mat.diffuse_color=(*rgb,1.0)

rec=[]
for ob in bpy.data.objects:
    if ob.type=='MESH':
        for m in ob.data.materials:
            if not m: continue
            key=m.name.lower()
            if key in PALETTE:
                setcol(m, PALETTE[key]); rec.append(m.name)

OUT=os.path.join(D,"npc_official_v1.glb")
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_skins=True)
json.dump({"recolored":rec}, open(os.path.join(D,"build_official_v1.json"),"w"), ensure_ascii=False, indent=2)
print("EXPORT v1 mats=",len(rec), rec)
