#!/usr/bin/env python3
# #265 母本 GLB 二进制换色：只改 JSON chunk 材质 baseColorFactor，几何/蒙皮/骨架/动画原样保留
# 用法: python3 recolor_glb.py <src.glb> <out.glb> <role>
import json, struct, sys, os

# 对齐前端 npc.js 官袍色系（0xRRGGBB）
ROBES = {
    'official':  dict(robe=0x2c3140, pants=0x1c2230, boots=0x1d1a17, robe_dark=None),
    'attendant': dict(robe=0x3a463e, pants=0x242e29, boots=0x1d1a17),
    'lady':      dict(robe=0x5a3540, pants=0x3a2229, boots=0x2a2018),
    'guest':     dict(robe=0x4a3d2c, pants=0x332a1e, boots=0x1d1a17),
    'vendor':    dict(robe=0x4a4034, pants=0x332d24, boots=0x221c16),
    'guard':     dict(robe=0x242e3c, pants=0x18202a, boots=0x14100d),
    'child':     dict(robe=0x8a3a2e, pants=0x5a2a24, boots=0x2a211b),
}
SKIN = (0xe0/255, 0xb4/255, 0x8c/255, 1.0)
HAIR = (0x17/255, 0x13/255, 0x10/255, 1.0)

def hx(h):
    return ((h >> 16 & 255)/255, (h >> 8 & 255)/255, (h & 255)/255, 1.0)

def read_glb(path):
    b = open(path, 'rb').read()
    magic, ver, total = struct.unpack('<III', b[:12])
    assert magic == 0x46546C67, 'not glb'
    off = 12
    jl, jt = struct.unpack('<II', b[off:off+8])
    jchunk = b[off+8:off+8+jl]
    g = json.loads(jchunk.decode('utf-8'))
    off += 8 + jl
    bl, bt = struct.unpack('<II', b[off:off+8])
    binchunk = b[off+8:off+8+bl]
    return g, binchunk

def write_glb(g, binchunk, out):
    js = json.dumps(g, separators=(',', ':')).encode('utf-8')
    padj = (4 - len(js) % 4) % 4
    js += b' ' * padj
    padb = (4 - len(binchunk) % 4) % 4
    binp = binchunk + b'\x00' * padb
    total = 12 + 8 + len(js) + 8 + len(binp)
    with open(out, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(binp), 0x004E4942)); f.write(binp)

def main():
    src, out, role = sys.argv[1], sys.argv[2], sys.argv[3]
    cfg = ROBES[role]
    g, binchunk = read_glb(src)
    rec = []
    for m in g['materials']:
        n = m['name'].lower()
        p = m.setdefault('pbrMetallicRoughness', {})
        if n == 'shirt_01':
            p['baseColorFactor'] = list(hx(cfg['robe'])); rec.append(m['name'])
        elif n == 'shorts_01':
            p['baseColorFactor'] = list(hx(cfg['pants'])); rec.append(m['name'])
        elif n == 'boots_01':
            p['baseColorFactor'] = list(hx(cfg['boots'])); rec.append(m['name'])
        elif n in ('brown_hair_01', 'darkbrown_hair_01'):
            p['baseColorFactor'] = list(HAIR); rec.append(m['name'])
        elif n == 'skin':
            p['baseColorFactor'] = list(SKIN); rec.append(m['name'])
    write_glb(g, binchunk, out)
    print('RECOLOR', role, 'mats=', rec)

if __name__ == '__main__':
    main()
