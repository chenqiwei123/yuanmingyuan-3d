import bpy, os, mathutils
D=os.path.dirname(__file__)
SRC=os.path.abspath(os.path.join(D,"..","..","..","assets","models","poc","StylizedChar.glb"))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)
for ob in bpy.data.objects:
    loc,rot,sca=ob.matrix_world.decompose()
    print(f"{ob.type:9s} {ob.name:14s} par={ob.parent.name if ob.parent else '-':10s} loc=({loc.x:.2f},{loc.y:.2f},{loc.z:.2f}) scale=({sca.x:.3f},{sca.y:.3f},{sca.z:.3f})")
