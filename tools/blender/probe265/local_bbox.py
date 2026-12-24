import bpy, os
D=os.path.dirname(__file__)
SRC=os.path.abspath(os.path.join(D,"..","..","..","assets","models","poc","StylizedChar.glb"))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)
for ob in bpy.data.objects:
    if ob.type=='MESH':
        vs=[v.co for v in ob.data.vertices]
        xs=[v.x for v in vs]; ys=[v.y for v in vs]; zs=[v.z for v in vs]
        print(f"{ob.name:14s} local x[{min(xs):.2f},{max(xs):.2f}] y[{min(ys):.2f},{max(ys):.2f}] z[{min(zs):.2f},{max(zs):.2f}]")
