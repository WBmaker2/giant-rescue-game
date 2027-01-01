"""웹캠 없이 동작 인식을 시험하기 위한 가상 사람 영상을 렌더링합니다. (실제 인물이 아닙니다)
실행: Blender -b --factory-startup --python blender/build_test_person.py -- <프레임 폴더>"""
import bpy, math, sys, os
from mathutils import Vector as V
out = sys.argv[sys.argv.index('--') + 1]
SET2 = os.environ.get('SET') == '2'  # 바위 막기, 시민 옮기기
# 체형: 키 배율, 팔 길이 배율, 머리 크기 배율 (준비 단계의 몸 재기를 시험할 때)
BODY = {'child': (.66, .84, 1.35), 'tall': (1.14, 1.14, .95)}.get(os.environ.get('BODY', '')); K, ARM, HEAD = BODY or (1, 1, 1)
FPS, DUR = 15, 34 if BODY else 28 if SET2 else 52
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
def mat(n, c, r=.7):
    m = bpy.data.materials.new(n); m.use_nodes = True
    b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; return m
skin, shirt, pants, hair, dark, shoe, lip = mat('s', (.72, .42, .28)), mat('t', (.75, .08, .07)), mat('p', (.05, .08, .22)), mat('h', (.03, .015, .01)), mat('d', (.01, .01, .01), .3), mat('w', (.8, .8, .8)), mat('l', (.5, .12, .1))
def add(o, m):
    o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True
    return o
def ball(m, sc):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1); o = bpy.context.object; o.scale = sc; return add(o, m)
def limb(r1, r2, m):
    bpy.ops.mesh.primitive_cone_add(radius1=r1, radius2=r2, depth=1, vertices=24); return add(bpy.context.object, m)
L = {}
for s in 'RL':
    L['ua' + s] = limb(.055, .045, shirt); L['fa' + s] = limb(.042, .032, skin); L['hand' + s] = ball(skin, (.045, .03, .075))
    L['sh' + s] = ball(shirt, (.068,) * 3); L['el' + s] = ball(skin, (.044,) * 3)
    L['th' + s] = limb(.085, .058, pants); L['sn' + s] = limb(.056, .042, pants); L['kn' + s] = ball(pants, (.06,) * 3); L['ft' + s] = ball(shoe, (.05, .13, .045))
torso = ball(shirt, (.19, .115, .31)); chest = ball(shirt, (.195, .12, .17)); hipb = ball(pants, (.165, .115, .13)); neck = limb(.055, .05, skin)
head = [(ball(skin, (.085, .10, .125)), V((0, 0, 0))), (ball(hair, (.092, .10, .10)), V((0, .025, .045))), (ball(skin, (.014, .02, .024)), V((0, -.10, -.01))), (ball(lip, (.03, .01, .008)), V((0, -.088, -.055)))]
for x in (-.034, .034): head += [(ball(shoe, (.016, .008, .010)), V((x, -.09, .022))), (ball(dark, (.008, .006, .009)), V((x, -.097, .022))), (ball(hair, (.02, .006, .004)), V((x, -.093, .048)))]
for x in (-.086, .086): head.append((ball(skin, (.012, .02, .03)), V((x, 0, 0))))
for o, _ in head: o.scale = o.scale * HEAD
def place(o, a, b):
    d = b - a; o.location = (a + b) / 2; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); o.scale = (1, 1, d.length)
def ik(a, b, l1, l2, pole):
    d = b - a; n = min(d.length, l1 + l2 - .001); u = d.normalized(); x = (l1 * l1 - l2 * l2 + n * n) / (2 * n)
    p = pole - u * pole.dot(u); return a + u * x + p.normalized() * math.sqrt(max(0, l1 * l1 - x * x))
def bump(t, a, b, e=.3):  # a~b 사이에서 1, 앞뒤 e초 부드럽게
    f = lambda x: max(0, min(1, x)) ** 2 * (3 - 2 * max(0, min(1, x)))
    return f((t - a) / e) * (1 - f((t - b + e) / e))
# 자세: (오른손 위치, 왼손 위치). 어깨 기준 (바깥쪽, 앞쪽, 위쪽) m. 앞쪽 = 카메라 쪽
DOWN = (.09, .05, -.50)
KEYS = [ # 시작, 끝, 오른손, 왼손
    (4, 9, (.12, 0, .52), (.12, 0, .52)),        # 만세(다리 받치기)
    (11, 14, (.55, 0, .02), DOWN),               # 오른팔 옆으로
    (16, 19, DOWN, (.55, 0, .02)),               # 왼팔 옆으로
    (21, 24, (.38, 0, .38), DOWN),               # 오른팔 비스듬히 위로
    (26, 29, DOWN, (.33, .40, .12)),             # 왼팔을 화면(카메라) 쪽으로 비스듬히
    (31, 34, (.12, 0, .52), DOWN),               # 한 팔만 위로: 받치기가 아님
    (36, 39, (.55, 0, 0), (.55, 0, 0)),          # 양팔 옆: 받치기도 물 쏘기도 아님
    (41, 44, (.02, .10, -.42), (-.12, .16, -.28)), # 배에 손: 아무 동작도 아님
    (46, 51, (.30, -.02, .36), (.30, -.02, .36)),  # 팔을 넓게 든 만세
]
if SET2: KEYS = [
    (2, 5, (.0, .50, .05), (.0, .50, .05)),             # 두 손을 화면 쪽으로 (바위 막기)
    (7, 10, (.25, .38, .18), (-.28, .38, .16)),         # 두 손을 본인 오른쪽 위로 뻗기 (바위 막기)
    (12, 15.4, (-.12, .28, -.24), (-.12, .28, -.24)),   # 두 손 모으기, 가운데
    (15, 18.6, (.13, .27, -.20), (-.38, .25, -.20)),    # 모은 채 본인 오른쪽으로
    (18, 21.5, (-.38, .25, -.20), (.13, .27, -.20)),    # 모은 채 본인 왼쪽으로
    (23, 26, (.12, 0, .52), (.12, 0, .52)),             # 만세: 막기도 모으기도 아님
]
if BODY: KEYS = [(a, b, tuple(v * ARM for v in r), tuple(v * ARM for v in l)) for a, b, r, l in [
    (3, 7, (.16, 0, .46), (.16, 0, .46)),               # 만세 (팔을 조금 굽힘)
    (8.5, 11, (.53, 0, .06), DOWN),                     # 오른팔 가리키기
    (12.5, 15, DOWN, (.33, .40, .12)),                  # 왼팔을 화면 쪽으로 비스듬히
    (16.5, 19, (.0, .50, .05), (.0, .50, .05)),         # 바위 막기
    (20.5, 23.5, (-.12, .28, -.24), (-.12, .28, -.24)), # 두 손 모으기: 가운데, 오른쪽, 왼쪽
    (23, 26, (.13, .27, -.20), (-.38, .25, -.20)), (25.5, 29, (-.38, .25, -.20), (.13, .27, -.20)),
    (30.5, 33, (.02, .10, -.42), (-.12, .16, -.28)),    # 배에 손: 아무 동작도 아님
]]; DOWN = tuple(v * ARM for v in DOWN)
def pose(t):
    c = V((0, 0, .93)); J = {'hip': c, 'ch': c + V((0, 0, .46))}
    for s, k, n in (('R', -1, 2), ('L', 1, 3)):
        J['sh' + s] = J['ch'] + V((k * .185, 0, 0)); J['hp' + s] = c + V((k * .095, 0, -.02))
        J['an' + s] = V((k * .11, 0, .08)); J['kn' + s] = ik(J['hp' + s], J['an' + s], .43, .43, V((k * .15, -1, 0)))
        w = V(DOWN)
        for key in KEYS: w = w.lerp(V(key[n]), bump(t, key[0], key[1], .45))
        w = J['sh' + s] + V((k * w.x, -w.y, w.z + .012 * math.sin(t * 5 + k)))
        J['wr' + s] = w; J['el' + s] = ik(J['sh' + s], w, .28 * ARM, .27 * ARM, V((k * .5, .5, -.4)))
    return J
def put(t):
    J = pose(t)
    torso.location = J['hip'].lerp(J['ch'], .5); chest.location = J['ch'] + V((0, 0, -.07)); hipb.location = J['hip']
    place(neck, J['ch'] + V((0, 0, .02)), J['ch'] + V((0, 0, .17)))
    for o, d in head: o.location = J['ch'] + V((0, -.02, .27 + .125 * (HEAD - 1))) + d * HEAD
    for s in 'RL':
        place(L['ua' + s], J['sh' + s], J['el' + s]); place(L['fa' + s], J['el' + s], J['wr' + s]); L['sh' + s].location = J['sh' + s]; L['el' + s].location = J['el' + s]
        L['hand' + s].location = J['wr' + s] + (J['wr' + s] - J['el' + s]).normalized() * .06
        place(L['th' + s], J['hp' + s], J['kn' + s]); place(L['sn' + s], J['kn' + s], J['an' + s]); L['kn' + s].location = J['kn' + s]; L['ft' + s].location = J['an' + s] + V((0, -.07, -.035))
bpy.ops.mesh.primitive_plane_add(size=12); add(bpy.context.object, mat('fl', (.35, .24, .15)))
bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 1.8 / K, 3), rotation=(math.pi / 2, 0, 0)); add(bpy.context.object, mat('wl', (.55, .56, .52)))
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); S.collection.objects.link(cam); cam.location = V((0, -3.6, 1.15)) / K; cam.rotation_euler = (math.radians(89), 0, 0); cam.data.lens = 34; S.camera = cam
for loc, e in (((-2, -3, 3.5), 160), ((2.5, -2, 2.5), 80)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = 2; o = bpy.data.objects.new('l', l); o.location = loc; S.collection.objects.link(o)
    o.rotation_euler = (V((0, 0, 1)) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True
next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND').inputs[1].default_value = .5
S.render.resolution_x, S.render.resolution_y = 480, 360; S.render.image_settings.file_format = 'JPEG'
try: S.eevee.taa_render_samples = 8
except Exception as e: print(e)
part, parts = (int(x) for x in (sys.argv[-1].split('/') if '/' in sys.argv[-1] and sys.argv[-1][0].isdigit() else ('0', '1')))
for f in range(part, FPS * DUR, parts):
    put(f / FPS); S.render.filepath = os.path.join(out, f'{f:04d}' + '.jpg'); bpy.ops.render.render(write_still=True)
