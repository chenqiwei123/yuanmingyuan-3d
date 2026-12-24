import bpy, os, mathutils
D=os.path.dirname(__file__)
SRC=os.path.abspath(os.path.join(D,"..","..","..","assets","models","poc","StylizedChar.glb"))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)
for ob in bpy.data.objects:
    if ob.type=='MESH':
        ws=[ob.matrix_world @ v.co for v in ob.data.vertices]
        xs=[v.x for v in ws]; ys=[v.y for v in ws]; zs=[v.z for v in ws]
        mats=[m.name for m in ob.data.materials if m]
        print(f"{ob.name:14s} v={len(ws):5d} x[{min(xs):.1f},{max(xs):.1f}] y[{min(ys):.1f},{max(ys):.1f}] z[{min(zs):.1f},{max(zs):.1f}] mats={mats}")
