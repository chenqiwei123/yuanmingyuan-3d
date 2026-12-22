# -*- coding: utf-8 -*-
# #244 MVP v2：基于 HumanAnim 骨架，原生 primitive 算子按骨点定位外挂清代长袍几何 + 就近权重，导出 test GLB
# 用法: blender --background --python build_npc_mvp.py
import bpy, os, json, math

SRC = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\HumanAnim.glb"
OUT = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\assets\models\poc\npc_test.glb"
REPORT = r"C:\Users\35365\Doubao\chats\2026-12-03\new-chat-3\yuanmingyuan-3d\tools\blender\char\npc_mvp_report.json"

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=SRC)

arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
assert arm, "no armature"

# 剔除裸人体网格与孤儿 Icosphere，仅保留骨架 + 动画 action
for ob in list(bpy.data.objects):
    if ob.type == 'MESH':
        bpy.data.objects.remove(ob, do_unlink=True)

segs = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in arm.data.bones}
EXCLUDE = [n for n in segs if ('Thumb' in n or 'Index' in n or 'Toe' in n)]
CAND = [n for n in segs if n not in EXCLUDE]

def dist_seg(p, h, t):
    d = t - h; l2 = d.length_squared
    if l2 < 1e-12: return (p - h).length
    u = max(0.0, min(1.0, (p - h).dot(d) / l2))
    return (p - (h + d * u)).length

def make_mat(name, rgb, rough=0.9):
    m = bpy.data.materials.new(name); m.use_nodes = True
    m.diffuse_color = (*rgb, 1.0)
    bs = m.node_tree.nodes.get('Principled BSDF')
    if bs:
        bs.inputs['Base Color'].default_value = (*rgb, 1.0)
        bs.inputs['Roughness'].default_value = rough
    return m

MAT_ROBE = make_mat('Robe', (0.173, 0.192, 0.251), 0.92)
MAT_HAT  = make_mat('Hat',  (0.09, 0.075, 0.063), 0.7)
MAT_SKIN = make_mat('Skin', (0.878, 0.706, 0.549), 0.82)
MAT_PANT = make_mat('Pant', (0.14, 0.15, 0.19), 0.9)

vcount = {}
parts = []

def bind_weight(ob):
    vg = {g.name: g for g in ob.vertex_groups}
    for n in CAND:
        if n not in vg: vg[n] = ob.vertex_groups.new(name=n)
    ob.update_from_editmode()
    for v in ob.data.vertices:
        p = ob.matrix_local @ v.co  # armature 局部坐标，与骨段 head_local 同空间
        ds = sorted(((dist_seg(p, *segs[n]), n) for n in CAND))[:4]
        ws = [1.0 / (d + 0.03) for d, _ in ds]; s = sum(ws)
        for (_, n), w in zip(ds, ws):
            vg[n].add([v.index], w / s, 'ADD')
            vcount[n] = vcount.get(n, 0) + 1

def add_armature_mod(ob):
    mod = ob.modifiers.new(name='Armature', type='ARMATURE')
    mod.object = arm
    return mod

def add_cone(name, r1, r2, depth, loc, rot, seg, mat):
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r1, radius2=r2, depth=depth,
                                    location=(0, 0, 0))
    ob = bpy.context.active_object; ob.name = name
    ob.parent = arm
    ob.location = loc; ob.rotation_euler = rot
    ob.data.materials.append(mat)
    add_armature_mod(ob)
    parts.append(ob); bind_weight(ob)
    return ob

def add_sphere(name, loc, r, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=r, location=(0, 0, 0))
    ob = bpy.context.active_object; ob.name = name
    ob.parent = arm
    ob.location = loc
    ob.data.materials.append(mat)
    add_armature_mod(ob)
    parts.append(ob); bind_weight(ob)
    return ob

# 坐标基准（armature 局部，同 head_local）：Hips z=0.041，肩 z=0.062，膝 z=0.021，脚 z=0.003
# 长袍筒（踝→腰）：z 0.005→0.041，下宽上收
add_cone('RobeHem', 0.017, 0.0135, 0.036, (0, 0, 0.023), (0, 0, 0), 14, MAT_ROBE)
# 上身（腰→肩）：z 0.041→0.063
add_cone('RobeTorso', 0.0135, 0.014, 0.022, (0, 0, 0.052), (0, 0, 0), 14, MAT_ROBE)
# 左臂 / 右臂袖：沿 Y 平伸（T-pose），肩 y≈0.003 → 手 y≈0.034
add_cone('SleeveL', 0.0085, 0.006, 0.031, (0, 0.0185, 0.0605), (math.pi/2, 0, 0), 10, MAT_ROBE)
add_cone('SleeveR', 0.0085, 0.006, 0.031, (0, -0.0185, 0.0605), (math.pi/2, 0, 0), 10, MAT_ROBE)
# 双腿（髋→脚）
add_cone('LegL', 0.007, 0.005, 0.036, (0, 0.004, 0.021), (0, 0, 0), 8, MAT_PANT)
add_cone('LegR', 0.007, 0.005, 0.036, (0, -0.004, 0.021), (0, 0, 0), 8, MAT_PANT)
# 头（裸网格已删，补一个贴脸椭球）
add_sphere('Head', (0, 0, 0.071), 0.011, MAT_SKIN)
# 冠帽
add_cone('Hat', 0.010, 0.009, 0.008, (0, 0, 0.079), (0, 0, 0), 12, MAT_HAT)
# 手
add_sphere('HandL', (-0.0018, 0.0342, 0.0578), 0.006, MAT_SKIN)
add_sphere('HandR', (-0.0018, -0.0342, 0.0578), 0.006, MAT_SKIN)

# 导出前自检：每个外挂 mesh 的 vertex group 数与首顶点归属
for ob in parts:
    g = [x.name for x in ob.vertex_groups]
    v0 = ob.data.vertices[0]
    vg0 = [ob.vertex_groups[g.group].name for g in v0.groups]
    print("[BIND]", ob.name, "vg=", len(g), "v0=", vg0)

bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', use_selection=False,
    export_animations=True, export_skins=True)

anims = [a.name for a in bpy.data.actions]
report = {"out": OUT, "parts": len(parts), "anims": anims,
          "vcount": {n: vcount[n] for n in sorted(vcount, key=lambda x: -vcount[x])}}
os.makedirs(os.path.dirname(REPORT), exist_ok=True)
with open(REPORT, "w", encoding="utf-8") as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print("EXPORT parts=%d anims=%d" % (len(parts), len(anims)))
print("ANIMS", json.dumps(anims))
