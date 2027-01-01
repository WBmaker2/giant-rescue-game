"""게임에 쓰는 3D 모델을 모두 만들어 public/assets/kit.glb 로 내보냅니다.
실행: npm run assets
좌표: Blender Z-up. +Y 가 거인이 바라보는 도시 쪽(three.js 의 -Z)입니다."""
import bpy, math, os, random
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(7)
MATS = {}
R90 = math.radians(90)

def mat(name, hexcol, rough=0.5, emit=0.0):
    if name in MATS: return MATS[name]
    c = [int(hexcol[i:i+2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = c; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = emit
    MATS[name] = m
    return m

def finish(o, m, bevel=0.0, seg=2, smooth=True):
    o.data.materials.append(m)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bevel; md.segments = seg
        md.limit_method = 'ANGLE'; md.angle_limit = math.radians(40)
        bpy.ops.object.modifier_apply(modifier=md.name)
    if smooth: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    return o

def box(size, loc, m, bevel=0.03, rot=(0, 0, 0), seg=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = size
    return finish(o, m, bevel, seg)

def cyl(r, h, loc, m, rot=(0, 0, 0), bevel=0.02, v=24, r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, rotation=rot, vertices=v)
    else: bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=h, location=loc, rotation=rot, vertices=v)
    return finish(bpy.context.object, m, bevel)

def ball(r, loc, m, scale=(1, 1, 1), seg=24, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=seg // 2, rotation=rot)
    o = bpy.context.object; o.scale = scale
    return finish(o, m)

def dome(r, loc, m, scale=(1, 1, 1), cut=0.0):
    """아래쪽을 평평하게 자른 공 (헬멧, 둥근 지붕)"""
    o = ball(r, (0, 0, 0), m, seg=32)
    for v in o.data.vertices:
        if v.co.z < cut * r: v.co.z = cut * r
    o.scale = scale; o.location = loc
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return o

def slab(w, d, h, r, loc, m, bevel=.01):
    """모서리가 둥근 판 (옷 줄무늬, 신발 밑창)"""
    pts = [(sx * (w / 2 - r) + r * math.cos(a), sy * (d / 2 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)) for a in [math.radians(a0 + i * 15) for i in range(7)]]
    n = len(pts); v = [(x, y, -h / 2) for x, y in pts] + [(x, y, h / 2) for x, y in pts]
    f = [tuple(reversed(range(n))), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    me = bpy.data.meshes.new('s'); me.from_pydata(v, [], f)
    o = bpy.data.objects.new('s', me); bpy.context.collection.objects.link(o); o.location = loc
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    return finish(o, m, bevel)

def gable(w, d, h, loc, m, bevel=.04):
    """앞뒤로 긴 삼각 지붕"""
    v = [(-w/2, -d/2, 0), (w/2, -d/2, 0), (0, -d/2, h), (-w/2, d/2, 0), (w/2, d/2, 0), (0, d/2, h)]
    f = [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
    me = bpy.data.meshes.new('g'); me.from_pydata(v, [], f)
    o = bpy.data.objects.new('g', me); bpy.context.collection.objects.link(o); o.location = loc
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    return finish(o, m, bevel)

def join(name, parts):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1: bpy.ops.object.join()
    o = bpy.context.object
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    o.name = name; o.data.name = name
    return o

white, cream, navy = mat('white', 'FFFFFF'), mat('cream', 'FFF0D2'), mat('navy', '2B3A67')
red, orange, yellow = mat('red', 'FF5147', .35), mat('orange', 'FF8A3D', .4), mat('yellow', 'FFCB3D', .4)
blue, teal, mint = mat('blue', '3F8CFF', .4), mat('teal', '1FB5A8', .45), mat('mint', '9BE8C8')
pink, lilac, sky = mat('pink', 'FF9EBB'), mat('lilac', 'B79CFF'), mat('skyblue', '9FD8FF')
brick, wood, stone, dark = mat('brick', 'E8795B'), mat('wood', 'A8693F', .8), mat('stone', 'D9D3C7', .9), mat('dark', '343B52', .6)
glass, lit = mat('glass', '4C86B8', .15), mat('lit', 'FFE9A0', .4, .35)
leaf, leaf2, grass = mat('leaf', '4FBF5B', .8), mat('leaf2', '7AD363', .8), mat('grass', '9BDB72', .95)
road, line, pave = mat('road', '7B84A0', .95), mat('line', 'FFF7DF', .9), mat('pave', 'F2E3C6', .95)

# ---------- 거인 (관절별 조각, 원점 = 관절) ----------
skin, hair = mat('skin', 'FFC79B', .6), mat('hair', '7A4630', .8)
denim, denim2 = mat('denim', '3B6FD4', .8), mat('denim_dark', '2A53A8', .8)
shirt, shirt2 = mat('shirt', 'FFF4DC', .8), mat('shirt_stripe', 'FF6B57', .8)
helmet, helmet2 = mat('helmet', 'FFC62E', .3), mat('helmet_band', 'FF6B3D', .4)
cheek, eye, gold = mat('cheek', 'FF9A8A', .7), mat('eye', '2A2238', .2), mat('gold', 'FFD86B', .3)

def torso():
    p = [box((.60, .42, .60), (0, 0, .30), shirt, .17, seg=5)]
    for z in (.37, .47): p.append(slab(.612, .432, .045, .175, (0, 0, z), shirt2))
    p += [box((.63, .45, .34), (0, 0, .10), denim, .14, seg=5), slab(.645, .465, .05, .15, (0, 0, .22), denim2)]
    for s in (-1, 1): # 등에서 X 로 엇갈리는 멜빵과 앞 멜빵
        p.append(box((.075, .03, .50), (0, -.213, .41), denim, .012, (0, s * math.radians(38), 0)))
        p.append(box((.075, .03, .30), (s * .15, .213, .46), denim, .012))
        p.append(cyl(.034, .02, (s * .15, .235, .36), gold, (R90, 0, 0), .006, 16))
        p.append(box((.15, .03, .14), (s * .16, -.222, .07), denim2, .025))
    p.append(cyl(.045, .03, (0, -.232, .41), gold, (R90, 0, 0), .008, 18))
    p.append(box((.34, .04, .22), (0, .21, .30), denim, .035))
    p.append(cyl(.10, .10, (0, 0, .60), skin, bevel=.02))
    return p
join('giant_torso', torso())
join('giant_head', [
    ball(.29, (0, 0, .26), skin, (1, .94, .96), 32),
    ball(.292, (0, -.035, .29), hair, (1.03, .95, .93), 32),
    *[ball(.085, (x, -.20 - .03 * math.cos(x * 9), .10), hair, (1, .8, 1.1), 14) for x in (-.19, -.065, .065, .19)],
    *[ball(.062, (s * .285, .02, .24), skin, (.7, 1, 1.15), 14) for s in (-1, 1)],
    dome(.325, (0, -.01, .33), helmet, (1.02, 1.04, .86), .05),
    cyl(.375, .035, (0, .015, .35), helmet, bevel=.014, v=40),
    cyl(.337, .05, (0, -.01, .395), helmet2, bevel=.012, v=40),
    box((.085, .60, .05), (0, -.01, .60), helmet2, .022, seg=3),
    *[ball(.034, (s * .10, .265, .235), eye, (1, .5, 1.35), 14) for s in (-1, 1)],
    *[ball(.010, (s * .10 - .01, .285, .255), white, seg=8) for s in (-1, 1)],
    *[ball(.045, (s * .175, .225, .165), cheek, (1, .45, .7), 14) for s in (-1, 1)],
    ball(.036, (0, .285, .185), skin, seg=14),
    *[ball(.016, (.075 * math.sin(a), .272 - .02 * abs(math.sin(a)), .15 - .05 * math.cos(a)), eye, (1, .6, 1), 10) for a in [math.radians(-75 + i * 12.5) for i in range(13)]],
])
join('giant_upperarm', [cyl(.098, .40, (0, 0, -.18), shirt, bevel=.05), ball(.115, (0, 0, 0), shirt), cyl(.106, .05, (0, 0, -.16), shirt2, bevel=.015), cyl(.106, .05, (0, 0, -.28), shirt2, bevel=.015), ball(.088, (0, 0, -.38), skin)])
fore = lambda: [cyl(.088, .34, (0, 0, -.18), skin, bevel=.03, r2=.084), cyl(.098, .07, (0, 0, -.31), orange, bevel=.02)]
def hand(point):
    p = [ball(.115, (0, 0, -.43), skin, (1.02, .66, 1.0), 20)]
    for i, x in enumerate((-.066, -.022, .022, .066)):
        if point and i != 1:
            p.append(ball(.036, (x, .055, -.49), skin, (1, 1.1, 1), 12)); continue
        l = (.15 if point else .085)
        p += [cyl(.028, l, (x, 0, -.50 - l / 2), skin, bevel=.008, v=14), ball(.029, (x, 0, -.50 - l), skin, seg=12)]
    p.append(ball(.04, (.115, 0, -.43), skin, (.9, 1, 1.5), 12, (0, math.radians(-35), 0)))
    return p
join('giant_forearm', fore() + hand(False))
join('giant_forearm_point', fore() + hand(True))
join('giant_thigh', [cyl(.135, .30, (0, 0, -.10), denim, bevel=.05)])
join('giant_shin', [cyl(.125, .26, (0, 0, -.10), denim, bevel=.04), cyl(.14, .06, (0, 0, -.19), denim2, bevel=.02), box((.25, .40, .16), (0, .06, -.29), red, .075, seg=4), slab(.27, .42, .05, .10, (0, .06, -.35), cream)])

# ---------- 건물 ----------
def windows(w, d, z0, rows, cols, gap=.52, size=(.24, .30), m=None):
    p = []
    for r in range(rows):
        for c in range(cols):
            x = (c - (cols - 1) / 2) * (w * .82 / cols); z = z0 + r * gap; g = lit if random.random() < .25 else (m or glass)
            for s in (-1, 1):
                p.append(box((size[0] + .07, .05, size[1] + .07), (x, s * d / 2, z), white, .015, seg=1)); p.append(box((size[0], .07, size[1]), (x, s * d / 2, z), g, 0))
        nd = max(1, round(d / .8))
        for c in range(nd):
            y = (c - (nd - 1) / 2) * (d * .8 / nd); z = z0 + r * gap; g = lit if random.random() < .25 else (m or glass)
            for s in (-1, 1):
                p.append(box((.05, size[0] + .07, size[1] + .07), (s * w / 2, y, z), white, .015, seg=1)); p.append(box((.07, size[0], size[1]), (s * w / 2, y, z), g, 0))
    return p
def door(d, x=0, m=None): return [box((.36, .06, .46), (x, -d / 2, .23), white, .03), box((.27, .09, .39), (x, -d / 2, .20), m or wood, .03), ball(.02, (x + .08, -d / 2 - .05, .2), gold, seg=8)]
def awning(w, d, z, a, b):
    n = 7; return [box((w / n, .34, .05), ((i - (n - 1) / 2) * w / n, -d / 2 - .15, z), a if i % 2 else b, .012, (math.radians(22), 0, 0)) for i in range(n)]
def flat(w, d, h, m): return [box((w + .12, d + .12, .12), (0, 0, h), m, .035), box((w - .16, d - .16, .05), (0, 0, h + .06), stone, .01)]

join('bld_house', [box((1.7, 1.5, 1.15), (0, 0, .57), cream, .06), gable(2.05, 1.8, .85, (0, 0, 1.12), red), box((.26, .26, .6), (.5, .3, 1.75), brick, .02), box((.32, .32, .08), (.5, .3, 2.05), white, .02), *windows(1.7, 1.5, .68, 1, 3), *door(1.5)])
join('bld_cottage', [box((1.5, 1.5, 1.0), (0, 0, .5), sky, .06), gable(1.85, 1.8, .8, (0, 0, .97), navy), *windows(1.5, 1.5, .62, 1, 3), *door(1.5, 0, orange)])
join('bld_apart', [box((1.9, 1.6, 2.5), (0, 0, 1.25), pink, .07), *flat(1.9, 1.6, 2.5, white), *windows(1.9, 1.6, .95, 3, 3), *door(1.6, 0, teal), cyl(.24, .34, (.5, .3, 2.78), wood, v=16), cyl(.28, .2, (.5, .3, 3.05), red, r2=.02, bevel=0, v=16)])
join('bld_shop', [box((2.0, 1.6, 1.5), (0, 0, .75), mint, .07), *flat(2.0, 1.6, 1.5, teal), box((1.5, .06, .55), (0, -.8, .42), white, .03), box((1.38, .09, .45), (0, -.8, .42), lit, .02), *awning(1.9, 1.6, .86, red, white), *windows(2.0, 1.6, 1.16, 1, 3), cyl(.3, .12, (0, -.35, 1.95), yellow, (R90, 0, 0), .03), box((.06, .06, .3), (0, -.35, 1.68), dark, .01)])
join('bld_tower', [box((1.6, 1.6, 3.5), (0, 0, 1.75), lilac, .09), *flat(1.6, 1.6, 3.5, white), *windows(1.6, 1.6, .9, 5, 3), *door(1.6, 0, navy), box((.9, .9, .35), (0, 0, 3.72), white, .05), cyl(.03, .7, (.25, .1, 4.2), dark, bevel=0, v=8), ball(.07, (.25, .1, 4.56), red, seg=12)])
join('bld_brick', [box((1.8, 1.6, 2.1), (0, 0, 1.05), brick, .06), *flat(1.8, 1.6, 2.1, cream), *windows(1.8, 1.6, .98, 2, 3), *awning(1.2, 1.6, .66, teal, white), *door(1.6, 0, navy), box((.5, .4, .28), (-.35, .2, 2.28), stone, .03)])
join('bld_school', [box((3.0, 1.6, 1.6), (0, 0, .8), yellow, .06), *flat(3.0, 1.6, 1.6, white), *windows(3.0, 1.6, .55, 2, 6), box((.95, 1.8, 2.35), (0, 0, 1.17), cream, .05), gable(1.2, 2.0, .6, (0, 0, 2.33), red), cyl(.27, .07, (0, -.9, 1.95), white, (R90, 0, 0), .015), box((.03, .05, .18), (0, -.95, 2.02), navy, 0), box((.14, .05, .03), (.06, -.95, 1.95), navy, 0), *door(1.8, 0, red)])
join('bld_round', [cyl(.95, 2.6, (0, 0, 1.3), sky, bevel=.06, v=36), *[box((.24, .08, .32), (math.sin(a) * .94, -math.cos(a) * .94, z), lit if (k + j) % 4 == 0 else glass, .02, (0, 0, a)) for j, z in enumerate((.9, 1.45, 2.0)) for k, a in enumerate([i / 9 * math.tau for i in range(9)])], cyl(1.05, .12, (0, 0, 2.6), white, v=36), dome(.95, (0, 0, 2.62), teal, (1, 1, .7)), cyl(.03, .5, (0, 0, 3.45), gold, bevel=0, v=8), *door(1.9, 0, orange)])

# ---------- 다리 (원점 = 길 윗면 가운데) ----------
SEG = 1.4
def rail(y, m, l=SEG): return [box((l - .02, .07, .07), (0, y, .27), m, .02)] + [box((.06, .06, .27), (x, y, .13), white, .015) for x in (-.52, -.17, .17, .52)]
join('bridge_seg', [box((SEG - .01, 1.34, .20), (0, 0, -.10), stone, .03), box((SEG, 1.10, .03), (0, 0, .0), road, .004), *[box((.34, .05, .02), (x, 0, .015), line, 0) for x in (-.35, .35)], box((SEG - .02, 1.42, .09), (0, 0, -.16), red, .02), *rail(.62, red), *rail(-.62, red)])
join('bridge_pier', [box((.5, 1.1, 4.1), (0, 0, -2.30), stone, .07), box((.72, 1.55, .26), (0, 0, -.33), white, .06), box((.8, 1.5, .5), (0, 0, -4.2), stone, .08), *[box((.53, 1.13, .07), (0, 0, z), pave, .02) for z in (-1.3, -2.3, -3.3)]])
tw = []
for y in (-.82, .82): tw += [box((.24, .2, 1.9), (0, y, .5), red, .05), ball(.14, (0, y, 1.52), yellow, seg=16)]
join('bridge_tower', tw + [box((.2, 1.7, .18), (0, 0, 1.22), red, .05)])
join('rubble', [box((.22, .17, .14), (0, 0, 0), stone, .03, (.4, .3, .2))])

# ---------- 자동차 (앞 = +X, 원점 = 바닥) ----------
def wheels(x, y, r=.105): return [q for sx in (-1, 1) for sy in (-1, 1) for q in (cyl(r, .09, (sx * x, sy * y, r), dark, (R90, 0, 0), .02, 18), cyl(r * .5, .1, (sx * x, sy * y, r), white, (R90, 0, 0), .01, 12))]
def lamps(x, y, z): return [ball(.045, (x, s * y, z), lit, seg=10) for s in (-1, 1)] + [ball(.04, (-x, s * y, z), red, seg=10) for s in (-1, 1)]
def sedan(m, extra=()): return [box((.92, .46, .21), (0, 0, .20), m, .08, seg=4), box((.52, .42, .24), (-.04, 0, .38), m, .09, seg=4), box((.535, .34, .14), (-.04, 0, .385), glass, .03), box((.38, .435, .14), (-.04, 0, .385), glass, .03), *wheels(.28, .215), *lamps(.45, .14, .21), *extra]
join('car_red', sedan(red)); join('car_blue', sedan(blue))
join('car_taxi', sedan(yellow, [box((.14, .2, .08), (-.04, 0, .535), white, .02)]))
join('car_bus', [box((1.3, .50, .56), (0, 0, .40), teal, .09, seg=4), box((1.32, .52, .08), (0, 0, .28), white, .02), *[box((.19, .515, .2), (x, 0, .48), glass, .03) for x in (-.46, -.22, .02, .26)], box((.05, .42, .25), (.64, 0, .47), glass, .02), *wheels(.40, .225, .115), *lamps(.64, .16, .24)])
join('car_ice', [box((.72, .50, .54), (-.14, 0, .40), cream, .06, seg=3), box((.38, .46, .34), (.38, 0, .29), pink, .08, seg=3), box((.05, .36, .16), (.56, 0, .37), glass, .02), box((.42, .52, .2), (-.14, 0, .46), glass, .02), cyl(.1, .2, (-.14, 0, .76), wood, (math.pi, 0, 0), 0, 14, .03), ball(.12, (-.14, 0, .9), pink, seg=14), *wheels(.33, .225), *lamps(.56, .15, .22)])
join('car_fire', [box((1.2, .48, .42), (0, 0, .34), red, .07, seg=3), box((1.22, .5, .06), (0, 0, .28), white, .015), box((.05, .4, .18), (.59, 0, .42), glass, .02), box((.3, .5, .16), (.38, 0, .43), glass, .03), *[box((.95, .03, .03), (-.12, y, .62), white, .005) for y in (-.1, .1)], *[box((.03, .2, .03), (x, 0, .62), white, .005) for x in (-.5, -.3, -.1, .1, .3)], ball(.06, (.4, 0, .57), blue, seg=12), *wheels(.38, .22, .115), *lamps(.59, .15, .22)])

# ---------- 시민 (원점 = 발) ----------
def citizen(body, hr, hat=None):
    p = [cyl(.085, .18, (0, 0, .15), body, bevel=.03, v=16, r2=.065), ball(.085, (0, 0, .315), skin, seg=18), ball(.088, (0, -.014, .335), hr, (1.02, .95, .9), 16)]
    for s in (-1, 1):
        p += [cyl(.028, .07, (s * .04, 0, .035), navy, bevel=.01, v=10), cyl(.022, .15, (s * .115, 0, .27), body, (0, s * math.radians(28), 0), .008, 10), ball(.028, (s * .15, 0, .345), skin, seg=10), ball(.011, (s * .03, .078, .318), eye, seg=8)]
    if hat: p += [dome(.092, (0, 0, .35), hat, (1, 1, .8)), cyl(.11, .014, (0, .02, .353), hat, bevel=.004, v=18)]
    return p
join('cit_a', citizen(orange, hair)); join('cit_b', citizen(teal, eye, yellow)); join('cit_c', citizen(pink, mat('blond', 'F2B84B', .8))); join('cit_d', citizen(blue, hair, red))

# ---------- 소품 ----------
join('tree_round', [cyl(.07, .5, (0, 0, .25), wood, v=12), ball(.38, (0, 0, .75), leaf, (1, 1, .95), 18), ball(.24, (.2, -.12, .95), leaf2, seg=14), ball(.2, (-.22, .1, .9), leaf2, seg=14)])
join('tree_cone', [cyl(.06, .3, (0, 0, .15), wood, v=12), *[cyl(.36 - i * .09, .42, (0, 0, .45 + i * .25), leaf if i % 2 else leaf2, v=18, r2=.03, bevel=.01) for i in range(3)]])
join('lamp', [cyl(.025, .8, (0, 0, .4), dark, bevel=0, v=8), ball(.075, (0, 0, .84), lit, seg=12)])
join('cloud', [ball(.6, (0, 0, 0), white, seg=18), ball(.45, (.6, 0, -.08), white, seg=16), ball(.42, (-.6, 0, -.1), white, seg=16), ball(.4, (.15, 0, .32), white, seg=16)])
join('boat', [box((.9, .36, .2), (0, 0, .08), white, .09, seg=4), box((.92, .38, .05), (0, 0, .16), red, .02), box((.34, .26, .2), (-.1, 0, .28), sky, .04), cyl(.02, .3, (.1, 0, .45), dark, bevel=0, v=8)])

bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=.72)
o = bpy.context.object
for v_ in o.data.vertices: v_.co *= 1 + .16 * math.sin(v_.co.x * 5.1 + 1) * math.sin(v_.co.y * 4.3) + .09 * math.sin(v_.co.z * 7 + v_.co.x * 3)
boulder = [finish(o, mat('boulder', 'A9927C', .9), 0)]
for a, b in ((.3, 1.0), (2.2, .5), (4.1, 1.2), (5.3, .3)): boulder.append(ball(.17, (.60 * math.cos(a) * math.cos(b), .60 * math.sin(a) * math.cos(b), .62 * math.sin(b)), mat('boulder_dark', '8A7461', .9), (1, 1, .7), 14))
join('boulder', boulder)
join('islet', [cyl(.78, .5, (0, 0, -.1), stone, bevel=.1, v=9, r2=.62), box((.34, .26, .2), (-.5, .3, .2), stone, .05, (.3, .2, .5)), box((.24, .2, .16), (.52, -.34, .12), stone, .04, (.2, .4, 1)), cyl(.03, .6, (.38, .35, .42), wood, bevel=0, v=8), box((.3, .03, .2), (.53, .35, .62), red, .01)])
join('safe_pad', [cyl(.66, .1, (0, 0, .05), white, v=32), cyl(.56, .12, (0, 0, .06), teal, v=32), box((.5, .15, .03), (0, 0, .125), white, .01), box((.15, .5, .031), (0, 0, .125), white, .01), cyl(.03, 1.1, (.5, .35, .55), white, bevel=0, v=10), box((.44, .03, .28), (.73, .35, .95), leaf, .01)])
join('stand', [cyl(1.0, 1.1, (0, 0, -.55), stone, bevel=.1, v=14, r2=.92), cyl(.96, .06, (0, 0, -.02), pave, bevel=.02, v=14)])

# ---------- 땅 (오른쪽 강둑. 왼쪽은 게임에서 뒤집어 씁니다) ----------
g = [box((26, 50, .9), (2.7 + 13, 17, -.47), grass, .03), box((.5, 50, 1.0), (2.75, 17, -.44), stone, .08), *[box((.16, .16, .22), (2.75, -6 + i * 1.6, .15), white, .04) for i in range(28)], box((.07, 46, .05), (2.75, 17, .25), red, .02)]
ys, xs = (3.1, 9.3, 15.5, 21.7), (4.0, 10.4, 17)
for x in xs: g.append(box((1.3, 50, .03), (x, 17, -.01), road, 0))
for y in ys: g.append(box((26, 1.2, .034), (16.3, y, -.01), road, 0))
for x in xs: g += [box((.06, .5, .01), (x, -6 + i * 1.1, .012), line, 0) for i in range(36) if all(abs(-6 + i * 1.1 - y) > .9 for y in ys)]
for y in ys: g += [box((.5, .06, .01), (3.9 + i * 1.1, y, .014), line, 0) for i in range(18) if all(abs(3.9 + i * 1.1 - x) > .95 for x in xs)]
for y0, y1 in ((3.7, 8.7), (9.9, 14.9), (16.1, 21.1)):
    for x0, x1 in ((4.65, 9.75), (11.05, 16.35)): g.append(box((x1 - x0 - .1, y1 - y0 - .1, .06), ((x0 + x1) / 2, (y0 + y1) / 2, .0), pave, .02))
join('bank', g)

out = os.path.join(ROOT, 'public', 'assets', 'kit.glb'); os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_apply=True, export_animations=False)
os.makedirs(os.path.join(ROOT, 'blender', 'out'), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'out', 'kit.blend'))
for o in bpy.data.objects:
    print('ASSET', o.name, 'tris', sum(len(p.vertices) - 2 for p in o.data.polygons), 'dim', [round(x, 2) for x in o.dimensions])
