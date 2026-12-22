# -*- coding: utf-8 -*-
# #249/#251 自建 19 骨下垂骨架 + 程序化复刻 #236 基线七类身份，硬分区绑骨，批量导出 GLB。
# 坐标系：Blender Z-up 建模；身高 +Z，左右 ±X，脸朝 +Y（导出 glTF 后正面落在 -Z）。
# 几何/尺寸/配色对齐 js/npc.js makePerson（three Y-up: x→x, y→z, z→y）。
# 用法: blender --background --python build_npc_base.py [-- role]
import bpy, os, json, math, sys
from mathutils import Vector

OUTDIR = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\tools_gltf\npc_cli"
HZ = 1.57  # 头中心高（脚本 Blender 系）

# ---------- 配色（hex → RGB 0-1，对齐 npc.js / buildings.js） ----------
C = {
    'robeOfficial': (0.227, 0.255, 0.314), 'robeAttendant': (0.290, 0.353, 0.322),
    'robeLady':     (0.478, 0.275, 0.322), 'robeGuest':     (0.420, 0.337, 0.243),
    'robeVendor':   (0.361, 0.318, 0.259), 'robeGuard':     (0.180, 0.227, 0.282),
    'robeChild':    (0.710, 0.282, 0.227),
    'pantsOfficial': (0.173, 0.192, 0.251), 'pantsAttendant': (0.227, 0.275, 0.243),
    'pantsLady':     (0.353, 0.208, 0.251), 'pantsGuest':     (0.290, 0.239, 0.173),
    'pantsVendor':   (0.290, 0.251, 0.204), 'pantsGuard':     (0.141, 0.180, 0.235),
    'pantsChild':    (0.541, 0.227, 0.180),
    'skin':   (0.878, 0.706, 0.549), 'hair':   (0.090, 0.075, 0.063),
    'brow':   (0.290, 0.220, 0.165), 'lip':   (0.588, 0.337, 0.290),
    'eyeW':   (0.953, 0.929, 0.886), 'iris':   (0.290, 0.184, 0.110),
    'eyeB':   (0.071, 0.043, 0.024), 'lid':    (0.173, 0.114, 0.071),
    'shoe':   (0.114, 0.102, 0.090), 'collar': (0.914, 0.882, 0.804),
    'belt':   (0.165, 0.129, 0.106), 'hat':    (0.169, 0.149, 0.133),
    'gold':   (0.788, 0.639, 0.361), 'blossom':(0.851, 0.655, 0.702),
    'clothWhite': (0.902, 0.867, 0.784), 'apron': (0.910, 0.878, 0.800),
    'sashRed': (0.620, 0.184, 0.141), 'blade': (0.725, 0.753, 0.769),
    'woodDk':  (0.353, 0.227, 0.173),
}

# 角色配置：robe 袍身色 / pants 裤腿色 / long 长袍 / hat 冠帽型 / belt 腰带色 /
# scale 整体缩放 / apron 围裙 / blade 腰刀 / braid 脑后辫
ROLES = {
    'official':  dict(robe='robeOfficial', pants='pantsOfficial', long=True,  hat='official', belt='belt', scale=0.95, apron=False, blade=False, braid=True,  haircap=True),
    'attendant': dict(robe='robeAttendant', pants='pantsAttendant', long=True,  hat='cap',     belt='belt', scale=0.95, apron=False, blade=False, braid=True,  haircap=True),
    'lady':      dict(robe='robeLady',     pants='pantsLady',     long=True,  hat='lady',     belt='belt', scale=0.95, apron=False, blade=False, braid=False, haircap=False),
    'guest':     dict(robe='robeGuest',    pants='pantsGuest',    long=True,  hat='cap',     belt='belt', scale=0.95, apron=False, blade=False, braid=True,  haircap=True),
    'vendor':    dict(robe='robeVendor',   pants='pantsVendor',   long=False, hat='wrap',     belt='sashRed', scale=0.95, apron=True,  blade=False, braid=False, haircap=False),
    'guard':     dict(robe='robeGuard',     pants='pantsGuard',    long=False, hat='guard',    belt='belt', scale=0.95, apron=False, blade=True,  braid=True,  haircap=True),
    'child':     dict(robe='robeChild',    pants='pantsChild',    long=False, hat='child',    belt='belt', scale=0.72, apron=False, blade=False, braid=False, haircap=False),
}

BONES = [
    ("Hips",       (0,0,0.95),  (0,0,1.02), None),
    ("Spine",      (0,0,1.02),  (0,0,1.15), "Hips"),
    ("Chest",      (0,0,1.15),  (0,0,1.30), "Spine"),
    ("Neck",       (0,0,1.30),  (0,0,1.36), "Chest"),
    ("Head",       (0,0,1.36),  (0,0,1.57), "Neck"),
    ("LeftShoulder",  (0,0,1.42),  (0.06,0,1.38), "Chest"),
    ("LeftArm",       (0.06,0,1.38), (0.10,0,1.12), "LeftShoulder"),
    ("LeftForeArm",   (0.10,0,1.12), (0.12,0,0.84), "LeftArm"),
    ("LeftHand",      (0.12,0,0.84), (0.13,0,0.78), "LeftForeArm"),
    ("RightShoulder", (0,0,1.42),  (-0.06,0,1.38), "Chest"),
    ("RightArm",      (-0.06,0,1.38), (-0.10,0,1.12), "RightShoulder"),
    ("RightForeArm",  (-0.10,0,1.12), (-0.12,0,0.84), "RightArm"),
    ("RightHand",     (-0.12,0,0.84), (-0.13,0,0.78), "RightForeArm"),
    ("LeftUpLeg",    (0.105,0,0.95), (0.105,0,0.52), "Hips"),
    ("LeftLeg",      (0.105,0,0.52), (0.105,0,0.12), "LeftUpLeg"),
    ("LeftFoot",     (0.105,0,0.12), (0.105,0,0.03), "LeftLeg"),
    ("RightUpLeg",   (-0.105,0,0.95), (-0.105,0,0.52), "Hips"),
    ("RightLeg",     (-0.105,0,0.52), (-0.105,0,0.12), "RightUpLeg"),
    ("RightFoot",    (-0.105,0,0.12), (-0.105,0,0.03), "RightLeg"),
]


def build(role):
    cfg = ROLES[role]
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)

    # ---------- 骨架 ----------
    arm_data = bpy.data.armatures.new("Armature")
    arm = bpy.data.objects.new("Armature", arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for name, h, t, p in BONES:
        b = arm_data.edit_bones.new(name)
        b.head = Vector(h); b.tail = Vector(t)
        if p: b.parent = eb[p]
        eb[name] = b
    bpy.ops.object.mode_set(mode='POSE')
    bpy.ops.object.mode_set(mode='OBJECT')

    # ---------- 材质 ----------
    def make_mat(name, rgb, rough=0.9):
        m = bpy.data.materials.new(name); m.use_nodes = True
        m.diffuse_color = (*rgb, 1.0)
        bs = m.node_tree.nodes.get('Principled BSDF')
        if bs:
            bs.inputs['Base Color'].default_value = (*rgb, 1.0)
            bs.inputs['Roughness'].default_value = rough
        return m

    M = {k: make_mat(k, v) for k, v in C.items()}
    robe = M[cfg['robe']]; pants = M[cfg['pants']]

    parts = []

    # ---------- 网格生成器（顶点在 armature 局部，object 单位阵） ----------
    def _mesh(name, verts, faces, mat, bone):
        me = bpy.data.meshes.new(name)
        me.from_pydata(verts, [], faces); me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent = arm
        ob.location = (0, 0, 0); ob.rotation_euler = (0, 0, 0); ob.scale = (1, 1, 1)
        me.materials.append(mat)
        vg = ob.vertex_groups.new(name=bone)
        vg.add(list(range(len(verts))), 1.0, 'REPLACE')
        mod = ob.modifiers.new(name='Armature', type='ARMATURE'); mod.object = arm
        return ob

    def cone_z(name, zc, h, rTop, rBottom, seg, mat, bone, rot_z=0.0, cx=0.0, cy=0.0):
        verts = []
        ca, sa = math.cos(rot_z), math.sin(rot_z)
        for z, r in ((zc-h/2, rBottom), (zc+h/2, rTop)):
            for i in range(seg):
                a = 2*math.pi*i/seg
                x, y = r*math.cos(a), r*math.sin(a)
                verts.append((cx + x*ca - y*sa, cy + x*sa + y*ca, z))
        faces = []
        for i in range(seg):
            j = (i+1) % seg
            faces.append((i, j, seg+j, seg+i))
        faces.append(tuple(range(seg-1, -1, -1)))
        faces.append(tuple(range(seg, 2*seg)))
        return _mesh(name, verts, faces, mat, bone)

    def ellipsoid(name, loc, sx, sy, sz, mat, bone, seg=16, rings=10):
        verts = [(loc[0], loc[1], loc[2]+sz)]
        for ri in range(1, rings):
            phi = math.pi*ri/rings
            for i in range(seg):
                a = 2*math.pi*i/seg
                verts.append((loc[0]+sx*math.sin(phi)*math.cos(a),
                              loc[1]+sy*math.sin(phi)*math.sin(a),
                              loc[2]+sz*math.cos(phi)))
        bot = len(verts); verts.append((loc[0], loc[1], loc[2]-sz))
        faces = []
        for i in range(seg):
            j = (i+1) % seg; faces.append((0, 1+i, 1+j))
        for ri in range(rings-2):
            r0 = 1+ri*seg; r1 = r0+seg
            for i in range(seg):
                j = (i+1) % seg; faces.append((r0+i, r1+i, r1+j, r0+j))
        for i in range(seg):
            j = (i+1) % seg; faces.append((bot, r1+j, r1+i))
        return _mesh(name, verts, faces, mat, bone)

    def dome_z(name, loc, r, mat, bone, theta_max=0.32*math.pi, seg=14, rings=6):
        # 上半球头顶盖（phi 0→theta_max），只覆头顶、不压眉，对应基线裁剪球面
        verts = [(loc[0], loc[1], loc[2]+r)]
        for ri in range(1, rings):
            phi = theta_max*ri/rings
            for i in range(seg):
                a = 2*math.pi*i/seg
                verts.append((loc[0]+r*math.sin(phi)*math.cos(a),
                              loc[1]+r*math.sin(phi)*math.sin(a),
                              loc[2]+r*math.cos(phi)))
        faces = []
        for i in range(seg):
            j = (i+1) % seg; faces.append((0, 1+i, 1+j))
        for ri in range(rings-2):
            r0 = 1+ri*seg; r1 = r0+seg
            for i in range(seg):
                j = (i+1) % seg; faces.append((r0+i, r1+i, r1+j, r0+j))
        return _mesh(name, verts, faces, mat, bone)

    def haircap_z(name, loc, r, mat, bone, phi_start=math.pi/2+0.78, phi_len=2*math.pi-1.56, theta_max=0.54*math.pi, seg=18, rings=10):
        # 后/顶裁剪球头发盖：正面留额缺口，对齐基线 hairCap，避免后脑露头皮
        verts = []
        for ri in range(rings+1):
            th = theta_max*ri/rings
            for i in range(seg):
                ph = phi_start+phi_len*i/seg
                verts.append((loc[0]+r*math.sin(th)*math.cos(ph),
                              loc[1]+r*math.sin(th)*math.sin(ph),
                              loc[2]+r*math.cos(th)))
        faces = []
        for ri in range(rings):
            for i in range(seg):
                j = (i+1) % seg
                a = ri*seg+i; b = ri*seg+j; c = (ri+1)*seg+j; d = (ri+1)*seg+i
                faces.append((a, b, c, d))
        return _mesh(name, verts, faces, mat, bone)

    def box(name, loc, sx, sy, sz, mat, bone, rot_z=0.0):
        ca, sa = math.cos(rot_z), math.sin(rot_z)
        v = []
        for dx in (-1, 1):
            for dy in (-1, 1):
                for dz in (-1, 1):
                    x = dx*sx/2; y = dy*sy/2; z = dz*sz/2
                    v.append((loc[0]+x*ca-y*sa, loc[1]+x*sa+y*ca, loc[2]+z))
        f = [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]
        return _mesh(name, v, f, mat, bone)

    def torus_z(name, loc, R, r, mat, bone, seg=12, tube=6):
        verts = []
        for i in range(seg):
            a = 2*math.pi*i/seg
            for j in range(tube):
                b = 2*math.pi*j/tube
                rad = R + r*math.cos(b)
                verts.append((loc[0]+rad*math.cos(a), loc[1]+rad*math.sin(a), loc[2]+r*math.sin(b)))
        faces = []
        for i in range(seg):
            ni = (i+1) % seg
            for j in range(tube):
                nj = (j+1) % tube
                faces.append((i*tube+j, ni*tube+j, ni*tube+nj, i*tube+nj))
        return _mesh(name, verts, faces, mat, bone)

    # —— 双腿 + 鞋（→UpLeg） ——
    for s, bone in ((-1, 'LeftUpLeg'), (1, 'RightUpLeg')):
        parts.append(cone_z('Pant'+bone, 0.49, 0.74, 0.07, 0.088, 8, pants, bone, cx=s*0.105))
        parts.append(box('Shoe'+bone, (s*0.105, 0.05, 0.045), 0.135, 0.25, 0.09, M['shoe'], bone))

    # —— 袍摆：长袍 / 短打（→Hips） ——
    if cfg['long']:
        parts.append(cone_z('RobeHem', 0.54, 0.92, 0.235, 0.355, 14, robe, 'Hips'))
        parts.append(cone_z('HemEdge', 0.10, 0.07, 0.355, 0.355, 14, robe, 'Hips'))
    else:
        parts.append(cone_z('ShortHem', 0.73, 0.30, 0.21, 0.255, 10, robe, 'Hips'))

    # —— 上身 / 腰带 / 交领 / 中襟（→Chest） ——
    parts.append(cone_z('Torso', 1.23, 0.46, 0.215, 0.24, 12, robe, 'Chest'))
    parts.append(cone_z('Belt', 1.00, 0.09, 0.246, 0.246, 12, M[cfg['belt']], 'Chest'))
    parts.append(box('CollarL', (-0.058, 0.195, 1.345), 0.05, 0.028, 0.24, M['collar'], 'Chest', rot_z=0.52))
    parts.append(box('CollarR', (0.058, 0.195, 1.345), 0.05, 0.028, 0.24, M['collar'], 'Chest', rot_z=-0.52))
    parts.append(box('Placket', (0, 0.232, 1.20), 0.045, 0.03, 0.40, robe, 'Chest'))

    # —— 袖 / 袖缘 / 手（→ForeArm / Hand） ——
    for s, abone, hbone in ((-1, 'LeftForeArm', 'LeftHand'), (1, 'RightForeArm', 'RightHand')):
        parts.append(cone_z('Sleeve'+abone, 1.12, 0.60, 0.072, 0.10, 10, robe, abone, cx=s*0.235))
        parts.append(cone_z('Cuff'+abone, 0.835, 0.075, 0.104, 0.104, 10, M['collar'], abone, cx=s*0.235))
        parts.append(ellipsoid('Hand'+hbone, (s*0.235, 0.012, 0.78), 0.05, 0.05, 0.055, M['skin'], hbone))

    # —— 颈 / 头（→Head） ——
    parts.append(cone_z('Neck', 1.47, 0.10, 0.055, 0.066, 8, M['skin'], 'Head'))
    parts.append(ellipsoid('Head', (0, 0, HZ), 0.139, 0.142, 0.157, M['skin'], 'Head', 20, 16))

    # —— 冠帽 / 发型（→Head）；头局部：three.y→z=HZ+dy, three.z→y ——
    hat = cfg['hat']
    if hat == 'official':
        parts.append(cone_z('HatBody', 1.725, 0.10, 0.152, 0.168, 16, M['hat'], 'Head'))
        parts.append(cone_z('HatBrim', 1.688, 0.034, 0.182, 0.182, 16, M['hat'], 'Head'))
        parts.append(ellipsoid('HatTop', (0, 0, 1.775), 0.02, 0.02, 0.02, M['hat'], 'Head', 8, 6))
        parts.append(ellipsoid('Bead', (0, 0, 1.802), 0.034, 0.034, 0.034, M['gold'], 'Head', 10, 8))
    elif hat == 'cap':
        parts.append(ellipsoid('Cap', (0, 0, 1.678), 0.158, 0.158, 0.114, M['hat'], 'Head', 16, 10))
        parts.append(cone_z('CapEdge', 1.678, 0.026, 0.16, 0.16, 16, M['hat'], 'Head'))
        parts.append(ellipsoid('CapKnob', (0, 0, 1.792), 0.018, 0.018, 0.018, M['hat'], 'Head', 8, 6))
    elif hat == 'lady':
        parts.append(box('FlagBoard', (0, 0, 1.76), 0.34, 0.13, 0.06, M['hat'], 'Head'))
        parts.append(box('FlagBase', (0, 0, 1.70), 0.16, 0.12, 0.08, M['hat'], 'Head'))
        for s in (-1, 1):
            parts.append(ellipsoid('Flower'+str(s), (s*0.155, 0, 1.795), 0.055, 0.055, 0.055, M['blossom'], 'Head', 8, 6))
            parts.append(ellipsoid('Earring'+str(s), (s*0.135, 0.02, HZ-0.075), 0.011, 0.011, 0.011, M['gold'], 'Head', 6, 5))
    elif hat == 'child':
        parts.append(dome_z('Crown', (0, 0, HZ+0.02), 0.15, M['hair'], 'Head'))
        for s in (-1, 1):
            parts.append(ellipsoid('Bun'+str(s), (s*0.118, 0, HZ+0.152), 0.046, 0.042, 0.046, M['hair'], 'Head', 10, 8))
            parts.append(torus_z('Tie'+str(s), (s*0.118, 0, HZ+0.152), 0.034, 0.009, M['sashRed'], 'Head'))
    elif hat == 'guard':
        parts.append(cone_z('HatBody', 1.725, 0.10, 0.15, 0.172, 14, M['hat'], 'Head'))
        parts.append(cone_z('HatBrim', 1.688, 0.03, 0.18, 0.18, 14, M['hat'], 'Head'))
        parts.append(cone_z('Tassel', 1.845, 0.15, 0.0, 0.04, 8, M['sashRed'], 'Head'))
    elif hat == 'wrap':
        parts.append(ellipsoid('Wrap', (0, 0, 1.67), 0.155, 0.155, 0.126, M['clothWhite'], 'Head', 14, 10))
        parts.append(box('WrapBand', (0, 0.126, 1.662), 0.205, 0.022, 0.03, M['clothWhite'], 'Head'))
        parts.append(box('WrapKnot', (0, -0.15, 1.64), 0.085, 0.05, 0.11, M['clothWhite'], 'Head'))

    # —— 成人后/顶头发盖（→Head） ——
    if cfg['haircap']:
        parts.append(haircap_z('HairCap', (0, 0, HZ), 0.156, M['hair'], 'Head'))

    # —— 脑后辫（→Head） ——
    if cfg['braid']:
        parts.append(cone_z('Braid', 1.42, 0.32, 0.019, 0.011, 6, M['hair'], 'Head', cy=-0.145))

    # —— 五官（→Head） ——
    for s in (-1, 1):
        ex = s*0.052
        parts.append(ellipsoid('EyeW'+str(s), (ex, 0.134, HZ+0.03), 0.0214, 0.0074, 0.0101, M['eyeW'], 'Head', 16, 12))
        parts.append(ellipsoid('Iris'+str(s), (ex, 0.1415, HZ+0.029), 0.0162, 0.009, 0.0162, M['iris'], 'Head', 14, 10))
        parts.append(ellipsoid('Pupil'+str(s), (ex, 0.1485, HZ+0.029), 0.0072, 0.004, 0.0072, M['eyeB'], 'Head', 10, 8))
        parts.append(ellipsoid('Hi'+str(s), (ex-s*0.004, 0.154, HZ+0.034), 0.0036, 0.002, 0.0036, M['eyeW'], 'Head', 6, 4))
        parts.append(box('Lid'+str(s), (ex, 0.146, HZ+0.044), 0.054, 0.009, 0.007, M['lid'], 'Head', rot_z=-s*0.05))
        parts.append(box('Brow'+str(s), (ex, 0.126, HZ+0.075), 0.052, 0.01, 0.0085, M['brow'], 'Head', rot_z=-s*0.1))
        parts.append(ellipsoid('Ear'+str(s), (s*0.14, -0.002, HZ), 0.0132, 0.0187, 0.024, M['skin'], 'Head', 8, 6))
    parts.append(ellipsoid('Nose', (0, 0.141, HZ-0.016), 0.0063, 0.0063, 0.0105, M['skin'], 'Head', 8, 6))
    parts.append(box('MouthL', (-0.016, 0.140, HZ-0.062), 0.028, 0.009, 0.006, M['lip'], 'Head', rot_z=0.26))
    parts.append(box('MouthR', (0.016, 0.140, HZ-0.062), 0.028, 0.009, 0.006, M['lip'], 'Head', rot_z=-0.26))

    # —— 随身物件（→Chest） ——
    if cfg['apron']:
        parts.append(box('Apron', (0, 0.245, 1.14), 0.30, 0.03, 0.54, M['apron'], 'Chest'))
    if cfg['blade']:
        parts.append(box('Sheath', (-0.24, 0.05, 0.62), 0.05, 0.05, 0.60, M['woodDk'], 'Chest', rot_z=0.18))
        parts.append(box('Hilt', (-0.30, 0.05, 0.95), 0.04, 0.04, 0.15, M['blade'], 'Chest', rot_z=0.18))
        parts.append(box('GuardBar', (-0.29, 0.05, 0.88), 0.13, 0.05, 0.03, M['gold'], 'Chest', rot_z=0.18))

    # —— 整体缩放 ——
    sc = cfg['scale']
    arm.scale = (sc, sc, sc)

    # ---------- 动画 clip：Idle（呼吸/微动）+ Walk（摆臂摆腿起伏） ----------
    def idle_pose(role):
        # 身份侍立仪态基位。骨轴探针实测（LeftArm）：绕 local X 前抬、绕 local Z 身前横收、
        # 绕 local Y 侧外展。左臂在 -X 肩：横收 z>0、外展 y>0；右臂在 +X 肩对称取反。
        # arm 分量 = [前抬 x, 外展 y, 横收 z]；fore = 肘屈 x。
        arm = {'L': [0.0, 0.0, 0.0], 'R': [0.0, 0.0, 0.0]}
        fore = {'L': 0.0, 'R': 0.0}
        if role in ('official', 'attendant', 'guest', 'guard'):
            # 长袍男性/侍卫：双臂交叠腹前，肘微屈，仪态端正
            arm['L'] = [0.38, 0.0, 0.30]; arm['R'] = [0.38, 0.0, -0.30]
            fore['L'] = 0.28; fore['R'] = 0.28
        elif role == 'lady':
            # 女眷：拢袖身前，头微低含蓄
            arm['L'] = [0.38, 0.0, 0.26]; arm['R'] = [0.38, 0.0, -0.26]
            fore['L'] = 0.30; fore['R'] = 0.30
        elif role == 'vendor':
            # 商贩：一手叉腰屈肘、一手前摊招揽
            arm['L'] = [0.20, 0.0, 0.30]; arm['R'] = [0.45, 0.0, 0.0]
            fore['L'] = 0.30; fore['R'] = 0.20
        elif role == 'child':
            # 孩童：双臂微张外展、轻快站立
            arm['L'] = [0.12, 0.42, 0.0]; arm['R'] = [0.12, -0.42, 0.0]
            fore['L'] = 0.12; fore['R'] = 0.12
        return arm, fore

    def add_actions():
        bpy.context.view_layer.objects.active = arm
        bpy.ops.object.mode_set(mode='POSE')
        pb = {b.name: b for b in arm.pose.bones}
        for bn in pb:
            pb[bn].rotation_mode = 'XYZ'
        arm.animation_data_create()
        n = 24

        # Walk：对角摆臂摆腿 + 髋起伏/侧摆 + 躯干扭转 + 肘膝自然屈曲（循环 24 帧）
        walk = bpy.data.actions.new('Walk')
        arm.animation_data.action = walk
        for f in range(n + 1):
            t = 2 * math.pi * f / n
            sx = math.sin(t)
            pb['LeftArm'].rotation_euler = (0.55 * sx, 0, 0)
            pb['RightArm'].rotation_euler = (-0.55 * sx, 0, 0)
            pb['LeftForeArm'].rotation_euler = (0.16 + 0.10 * abs(sx), 0, 0)
            pb['RightForeArm'].rotation_euler = (0.16 + 0.10 * abs(sx), 0, 0)
            pb['LeftUpLeg'].rotation_euler = (-0.45 * sx, 0, 0)
            pb['RightUpLeg'].rotation_euler = (0.45 * sx, 0, 0)
            pb['LeftLeg'].rotation_euler = (0.18 * max(0, sx), 0, 0)
            pb['RightLeg'].rotation_euler = (0.18 * max(0, -sx), 0, 0)
            pb['Hips'].location = (0.02 * math.sin(2 * t), 0, 0.035 * abs(math.sin(2 * t)))
            pb['Spine'].rotation_euler = (0, 0, 0.04 * sx)
            pb['Chest'].rotation_euler = (0.06, 0, 0.05 * sx)
            pb['Head'].rotation_euler = (-0.03 * abs(sx), 0, 0)
            for name in pb:
                pb[name].keyframe_insert('rotation_euler', frame=f)
            pb['Hips'].keyframe_insert('location', frame=f)

        # Idle：呼吸起伏 + 重心左右转移 + 头部张望 + 身份仪态臂位（循环 24 帧）
        idle = bpy.data.actions.new('Idle')
        arm.animation_data.action = idle
        ia, ifa = idle_pose(role)
        for f in range(n + 1):
            t = 2 * math.pi * f / n
            br = math.sin(t)
            pb['Chest'].location = (0, 0, 0.018 * br)
            pb['Hips'].location = (0.012 * math.sin(t * 0.5), 0, 0)
            pb['Head'].rotation_euler = (0.05 * math.sin(t * 1.1), 0.16 * math.sin(t * 0.5), 0)
            pb['LeftArm'].rotation_euler = (ia['L'][0] + 0.05 * br, ia['L'][1], ia['L'][2])
            pb['RightArm'].rotation_euler = (ia['R'][0] - 0.05 * br, ia['R'][1], ia['R'][2])
            pb['LeftForeArm'].rotation_euler = (ifa['L'], 0, 0)
            pb['RightForeArm'].rotation_euler = (ifa['R'], 0, 0)
            pb['LeftUpLeg'].rotation_euler = (0, 0.03, 0)
            pb['RightUpLeg'].rotation_euler = (0, -0.03, 0)
            pb['LeftLeg'].rotation_euler = (0.04, 0, 0)
            pb['RightLeg'].rotation_euler = (0.04, 0, 0)
            for name in pb:
                pb[name].keyframe_insert('rotation_euler', frame=f)
            pb['Chest'].keyframe_insert('location', frame=f)
            pb['Hips'].keyframe_insert('location', frame=f)

        # Guard：挺胸直立、双臂贴体、头部缓慢左右扫视（循环 24 帧）
        guard = bpy.data.actions.new('Guard')
        arm.animation_data.action = guard
        for f in range(n + 1):
            t = 2 * math.pi * f / n
            pb['Spine'].rotation_euler = (-0.03, 0, 0)
            pb['Chest'].rotation_euler = (-0.03, 0, 0)
            pb['LeftArm'].rotation_euler = (0.06, 0, 0)
            pb['RightArm'].rotation_euler = (0.06, 0, 0)
            pb['LeftForeArm'].rotation_euler = (0, 0, 0)
            pb['RightForeArm'].rotation_euler = (0, 0, 0)
            pb['Head'].rotation_euler = (math.sin(t * 0.8) * 0.04, math.sin(t * 0.5) * 0.4, 0)
            for name in pb:
                pb[name].keyframe_insert('rotation_euler', frame=f)

        # Work：前倾劳作、双臂交替前伸下压、双腿分立、头微低（循环 24 帧）
        work = bpy.data.actions.new('Work')
        arm.animation_data.action = work
        for f in range(n + 1):
            t = 2 * math.pi * f / n
            sw = math.sin(t * 1.1)
            pb['Spine'].rotation_euler = (0.16, 0, 0)
            pb['Chest'].rotation_euler = (0.10, 0, 0)
            pb['RightArm'].rotation_euler = (0.55 + sw * 0.25, 0, 0)
            pb['LeftArm'].rotation_euler = (0.30 - sw * 0.15, 0, 0)
            pb['RightForeArm'].rotation_euler = (0.30, 0, 0)
            pb['LeftForeArm'].rotation_euler = (0.30, 0, 0)
            pb['LeftUpLeg'].rotation_euler = (0, 0, 0.06)
            pb['RightUpLeg'].rotation_euler = (0, 0, -0.06)
            pb['Head'].rotation_euler = (0.14, 0, 0)
            for name in pb:
                pb[name].keyframe_insert('rotation_euler', frame=f)

        # Shelter：缩身前倾、双臂前抬胸前合拢、低头瑟缩（循环 24 帧）
        shel = bpy.data.actions.new('Shelter')
        arm.animation_data.action = shel
        for f in range(n + 1):
            t = 2 * math.pi * f / n
            pb['Spine'].rotation_euler = (0.10, 0, 0)
            pb['Chest'].rotation_euler = (0.08, 0, 0)
            pb['LeftArm'].rotation_euler = (0.50, 0, 0.50)
            pb['RightArm'].rotation_euler = (0.50, 0, -0.50)
            pb['LeftForeArm'].rotation_euler = (0.60, 0, 0)
            pb['RightForeArm'].rotation_euler = (0.60, 0, 0)
            pb['LeftUpLeg'].rotation_euler = (0.06, 0, 0)
            pb['RightUpLeg'].rotation_euler = (0.06, 0, 0)
            pb['Head'].rotation_euler = (0.16, math.sin(t * 0.6) * 0.12, 0)
            for name in pb:
                pb[name].keyframe_insert('rotation_euler', frame=f)
        bpy.ops.object.mode_set(mode='OBJECT')

    add_actions()

    # ---------- 自检 + 导出 ----------
    report = {"role": role, "parts": [], "bones": [b.name for b in arm.data.bones],
              "anims": [a.name for a in bpy.data.actions], "scale": sc}
    for ob in parts:
        g = [x.name for x in ob.vertex_groups]
        v0 = ob.data.vertices[0]
        g0 = [ob.vertex_groups[g.group].name for g in v0.groups]
        report["parts"].append({"name": ob.name, "vg": g, "v0": g0, "verts": len(ob.data.vertices)})
        print("[BIND]", role, ob.name, "vg=", g, "v0=", g0)

    os.makedirs(OUTDIR, exist_ok=True)
    out = os.path.join(OUTDIR, "npc_%s.glb" % role)
    rep = os.path.join(OUTDIR, "npc_%s_report.json" % role)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False,
                              export_animations=True, export_skins=True)
    with open(rep, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print("EXPORT", role, "parts=%d bones=%d anims=%d" % (len(parts), len(report["bones"]), len(report["anims"])))


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    roles = argv if argv else list(ROLES.keys())
    for r in roles:
        build(r)
    print("DONE", roles)
