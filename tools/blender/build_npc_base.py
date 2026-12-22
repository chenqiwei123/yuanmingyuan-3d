# -*- coding: utf-8 -*-
# #247 v3：自建 T-pose 骨架 + 程序化低模清代人形，硬分区绑骨（每块主骨权重1.0），导出 GLB 验证蒙皮链路
# 用法: blender --background --python build_npc_base.py
import bpy, os, json, math
from mathutils import Vector

OUTDIR = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\tools_gltf\npc_cli"
OUT = os.path.join(OUTDIR, "npc_base.glb")
REPORT = os.path.join(OUTDIR, "npc_base_report.json")

bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)

# ---------- 1. 自建骨架（Z-up，单位米，T-pose，身高约1.5） ----------
arm_data = bpy.data.armatures.new("Armature")
arm = bpy.data.objects.new("Armature", arm_data)
bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')

# name: (head, tail, parent)
BONES = [
    ("Hips",       (0,0,0.95),  (0,0,1.02), None),
    ("Spine",      (0,0,1.02),  (0,0,1.15), "Hips"),
    ("Chest",      (0,0,1.15),  (0,0,1.30), "Spine"),
    ("Neck",       (0,0,1.30),  (0,0,1.36), "Chest"),
    ("Head",       (0,0,1.36),  (0,0,1.50), "Neck"),
    ("LeftShoulder",  (0,0.0,1.28), (0,0.12,1.27), "Chest"),
    ("LeftArm",        (0,0.12,1.27), (0,0.28,1.25), "LeftShoulder"),
    ("LeftForeArm",    (0,0.28,1.25), (0,0.44,1.23), "LeftArm"),
    ("LeftHand",       (0,0.44,1.23), (0,0.50,1.23), "LeftForeArm"),
    ("RightShoulder", (0,0.0,1.28), (0,-0.12,1.27), "Chest"),
    ("RightArm",       (0,-0.12,1.27), (0,-0.28,1.25), "RightShoulder"),
    ("RightForeArm",   (0,-0.28,1.25), (0,-0.44,1.23), "RightArm"),
    ("RightHand",      (0,-0.44,1.23), (0,-0.50,1.23), "RightForeArm"),
    ("LeftUpLeg",    (0,0.06,0.95), (0,0.07,0.52), "Hips"),
    ("LeftLeg",      (0,0.07,0.52), (0,0.08,0.12), "LeftUpLeg"),
    ("LeftFoot",     (0,0.08,0.12), (0,0.0,0.03), "LeftLeg"),
    ("RightUpLeg",   (0,-0.06,0.95), (0,-0.07,0.52), "Hips"),
    ("RightLeg",     (0,-0.07,0.52), (0,-0.08,0.12), "RightUpLeg"),
    ("RightFoot",    (0,-0.08,0.12), (0,0.0,0.03), "RightLeg"),
]
eb = {}
for name, h, t, p in BONES:
    b = arm_data.edit_bones.new(name)
    b.head = Vector(h); b.tail = Vector(t)
    if p: b.parent = eb[p]
    eb[name] = b

bpy.ops.object.mode_set(mode='POSE')
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- 2. 材质 ----------
def make_mat(name, rgb, rough=0.9):
    m = bpy.data.materials.new(name); m.use_nodes = True
    m.diffuse_color = (*rgb, 1.0)
    bs = m.node_tree.nodes.get('Principled BSDF')
    if bs:
        bs.inputs['Base Color'].default_value = (*rgb, 1.0)
        bs.inputs['Roughness'].default_value = rough
    return m

MAT_ROBE = make_mat('Robe',  (0.173,0.192,0.251), 0.92)
MAT_HAT  = make_mat('Hat',   (0.09,0.075,0.063), 0.7)
MAT_SKIN = make_mat('Skin',  (0.878,0.706,0.549), 0.82)
MAT_TRIM = make_mat('Trim',  (0.92,0.90,0.86), 0.8)
MAT_BELT = make_mat('Belt',  (0.08,0.07,0.06), 0.85)
MAT_DARK = make_mat('FaceDark', (0.12,0.09,0.08), 0.9)

# ---------- 3. 网格生成器（顶点直接在 armature 局部坐标，object 单位阵） ----------
def cone_z(name, zc, h, r1, r2, seg, mat, bone):
    # 竖直锥台：r1 底(下) r2 顶(上)
    verts=[]
    for z, r in ((zc-h/2, r1), (zc+h/2, r2)):
        for i in range(seg):
            a=2*math.pi*i/seg
            verts.append((r*math.cos(a), r*math.sin(a), z))
    faces=[]
    for i in range(seg):
        j=(i+1)%seg
        faces.append((i,j,seg+j,seg+i))
    faces.append(tuple(range(seg-1,-1,-1)))
    faces.append(tuple(range(seg,2*seg)))
    return _mesh(name, verts, faces, mat, bone)

def cone_y(name, yc, h, r1, r2, zc, mat, bone, sign=1):
    # 水平锥台沿 Y（袖）：r1 根 r2 梢
    verts=[]
    for y, r in ((yc-h/2, r1), (yc+h/2, r2)):
        for i in range(10):
            a=2*math.pi*i/10
            verts.append((r*math.cos(a), y, zc+r*math.sin(a)))
    faces=[]
    for i in range(10):
        j=(i+1)%10
        faces.append((i,j,10+j,10+i))
    faces.append(tuple(range(9,-1,-1)))
    faces.append(tuple(range(10,20)))
    return _mesh(name, verts, faces, mat, bone)

def ellipsoid(name, loc, sx, sy, sz, mat, bone, seg=12, rings=8):
    verts=[(loc[0],loc[1],loc[2]+sz)]
    for ri in range(1,rings):
        phi=math.pi*ri/rings
        for i in range(seg):
            a=2*math.pi*i/seg
            verts.append((loc[0]+sx*math.sin(phi)*math.cos(a),
                          loc[1]+sy*math.sin(phi)*math.sin(a),
                          loc[2]+sz*math.cos(phi)))
    bot=len(verts); verts.append((loc[0],loc[1],loc[2]-sz))
    faces=[]
    for i in range(seg):
        j=(i+1)%seg
        faces.append((0,1+i,1+j))
    for ri in range(rings-2):
        r0=1+ri*seg; r1=r0+seg
        for i in range(seg):
            j=(i+1)%seg
            faces.append((r0+i,r1+i,r1+j,r0+j))
    for i in range(seg):
        j=(i+1)%seg
        faces.append((bot,r1+j,r1+i))
    return _mesh(name, verts, faces, mat, bone)

def box(name, loc, sx, sy, sz, mat, bone):
    v=[(loc[0]+dx*sx/2, loc[1]+dy*sy/2, loc[2]+dz*sz/2)
       for dx in(-1,1) for dy in(-1,1) for dz in(-1,1)]
    f=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
    return _mesh(name, v, f, mat, bone)

def _mesh(name, verts, faces, mat, bone):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces); me.update()
    ob=bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.parent=arm
    ob.location=(0,0,0); ob.rotation_euler=(0,0,0); ob.scale=(1,1,1)
    me.materials.append(mat)
    vg=ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(verts))), 1.0, 'REPLACE')
    mod=ob.modifiers.new(name='Armature', type='ARMATURE'); mod.object=arm
    return ob

parts=[]
# 长袍下摆（踝→腰）绑 Hips
parts.append(cone_z('RobeHem', 0.52, 0.85, 0.19, 0.135, 14, MAT_ROBE, 'Hips'))
# 腰胸（腰→肩）绑 Chest，肩胸放宽
parts.append(cone_z('RobeTorso', 1.12, 0.36, 0.135, 0.16, 14, MAT_ROBE, 'Chest'))
# 腰带
parts.append(cone_z('Belt', 1.00, 0.06, 0.14, 0.138, 14, MAT_BELT, 'Chest'))
# 袖 L/R 绑 ForeArm
parts.append(cone_y('SleeveL', 0.29, 0.30, 0.085, 0.055, 1.26, MAT_ROBE, 'LeftForeArm'))
parts.append(cone_y('SleeveR',-0.29, 0.30, 0.085, 0.055, 1.26, MAT_ROBE, 'RightForeArm'))
# 手 L/R 绑 Hand
parts.append(ellipsoid('HandL',(0,0.48,1.24),0.045,0.05,0.055,MAT_SKIN,'LeftHand'))
parts.append(ellipsoid('HandR',(0,-0.48,1.24),0.045,0.05,0.055,MAT_SKIN,'RightHand'))
# 头绑 Head（放大头脸）
parts.append(ellipsoid('Head',(0,0,1.43),0.095,0.095,0.115,MAT_SKIN,'Head'))
# 官帽绑 Head
parts.append(cone_z('Hat', 1.52, 0.07, 0.105, 0.10, 12, MAT_HAT, 'Head'))
# 五官（贴 +x 面）：眉/眼/鼻/嘴，绑 Head
parts.append(box('BrowL',(0.092,0.038,1.46),0.016,0.04,0.014,MAT_DARK,'Head'))
parts.append(box('BrowR',(0.092,-0.038,1.46),0.016,0.04,0.014,MAT_DARK,'Head'))
parts.append(ellipsoid('EyeL',(0.095,0.038,1.438),0.01,0.014,0.014,MAT_DARK,'Head',8,6))
parts.append(ellipsoid('EyeR',(0.095,-0.038,1.438),0.01,0.014,0.014,MAT_DARK,'Head',8,6))
parts.append(box('Nose',(0.105,0,1.415),0.022,0.02,0.028,MAT_SKIN,'Head'))
parts.append(box('Mouth',(0.096,0,1.392),0.014,0.045,0.014,MAT_DARK,'Head'))

# ---------- 4. 自检 + 导出 ----------
report={"parts":[],"bones":[b.name for b in arm.data.bones],"anims":[a.name for a in bpy.data.actions]}
for ob in parts:
    g=[x.name for x in ob.vertex_groups]
    v0=ob.data.vertices[0]
    g0=[ob.vertex_groups[g.group].name for g in v0.groups]
    report["parts"].append({"name":ob.name,"vg":g,"v0":g0,"verts":len(ob.data.vertices)})
    print("[BIND]", ob.name, "vg=", g, "v0=", g0)

os.makedirs(OUTDIR, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=False,
                           export_animations=True, export_skins=True)
with open(REPORT,"w",encoding="utf-8") as f:
    json.dump(report,f,ensure_ascii=False,indent=2)
print("EXPORT parts=%d bones=%d anims=%d" % (len(parts), len(report["bones"]), len(report["anims"])))
