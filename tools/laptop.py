"""The laptop in the deep (assets/img/laptop-*.webp), modelled and rendered with Blender's Cycles.

It is seen from straight in front of its screen, exactly where the camera rests in assets/js/gl/device.js, which lays the
picture back on the laptop's planes. If a size or the camera changes here, change LAP there too.

    pip install bpy pillow
    python tools/laptop.py <SpecialGothic[wdth,wght].ttf> [width of the picture, 2400] [samples, 192] [folder to save in]
"""
import math
import sys
import tempfile
from pathlib import Path

import bpy  # first: it brings bmesh and mathutils
import bmesh
from mathutils import Matrix, Vector
from PIL import Image

FONT_FILE = sys.argv[1]
WIDTH = int(sys.argv[2]) if len(sys.argv) > 2 else 2400
SAMPLES = int(sys.argv[3]) if len(sys.argv) > 3 else 192
OUT = Path(sys.argv[4]) if len(sys.argv) > 4 else Path(__file__).resolve().parent.parent / 'assets/img'

# sizes: 1 = 10 cm
BODY_W, BODY_D, BODY_T = 3.126, 2.212, 0.113
SCREEN_W, SCREEN_H, CHIN = 3.02, 1.93, 0.185
SCREEN_Y = CHIN + SCREEN_H / 2
LEAN = math.radians(23)  # how far the lid leans back
AWAY = 10  # from the camera to the screen
FRAME_W, FRAME_H, SCREEN_AT = 4.4, 4.0, 0.315  # the picture at the screen's distance; its middle is this far down
SILVER = (0.80, 0.825, 0.85, 1)


# ---------- building blocks
def rounded(w, d, r, n):
    """the outline of a rounded rectangle, counter-clockwise, round 0, 0"""
    points = []
    for cx, cy, start in ((w / 2 - r, d / 2 - r, 0), (r - w / 2, d / 2 - r, 90), (r - w / 2, r - d / 2, 180), (w / 2 - r, r - d / 2, 270)):
        for i in range(n + 1):
            a = math.radians(start + 90 * i / n)
            points.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return points


def slab(name, w, d, r, z0, z1, top=0.0, bottom=0.0, n=12, steps=6, mat=None, at=(0, 0)):
    """a rounded slab from z0 to z1, its top and bottom edges rounded off by `top` and `bottom`"""
    loops = []

    def loop(inset, z):
        loops.append([(x + at[0], y + at[1], z) for x, y in rounded(w - 2 * inset, d - 2 * inset, max(r - inset, 1e-4), n)])

    if bottom:
        for i in range(steps + 1):
            a = math.pi / 2 * i / steps
            loop(bottom * (1 - math.sin(a)), z0 + bottom * (1 - math.cos(a)))
    else:
        loop(0, z0)
    if top:
        for i in range(steps + 1):
            a = math.pi / 2 * i / steps
            loop(top * (1 - math.cos(a)), z1 - top * (1 - math.sin(a)))
    else:
        loop(0, z1)
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in points] for points in loops]
    for low, high in zip(rings, rings[1:]):
        for i in range(len(low)):
            j = (i + 1) % len(low)
            bm.faces.new((low[i], low[j], high[j], high[i]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(ob)
    for face in mesh.polygons:
        face.use_smooth = True
    if mat:
        mesh.materials.append(mat)
    ob.modifiers.new('flat', 'WEIGHTED_NORMAL').keep_sharp = True
    mesh.set_sharp_from_angle(angle=math.radians(40))
    return ob


def cut(ob, shape):
    m = ob.modifiers.new('cut', 'BOOLEAN')
    m.object, m.operation, m.solver = shape, 'DIFFERENCE', 'EXACT'
    ob.modifiers.move(len(ob.modifiers) - 1, 0)
    shape.hide_render = True
    shape.hide_set(True)


def material(name, colour, rough, metal=0.0, **more):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    inputs = m.node_tree.nodes['Principled BSDF'].inputs
    for key, value in {'Base Color': colour, 'Roughness': rough, 'Metallic': metal, **more}.items():
        inputs[key].default_value = value
    return m


def light(at, target, size, power, colour, size_y, spread=180):
    lamp = bpy.data.lights.new('light', 'AREA')
    lamp.energy, lamp.color, lamp.shape, lamp.size, lamp.size_y, lamp.spread = power, colour, 'RECTANGLE', size, size_y, math.radians(spread)
    ob = bpy.data.objects.new('light', lamp)
    bpy.context.collection.objects.link(ob)
    ob.location = at
    ob.rotation_euler = (Vector(target) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()


# ---------- materials
bpy.ops.wm.read_factory_settings(use_empty=True)
font = bpy.data.fonts.load(FONT_FILE)

aluminium = material('aluminium', SILVER, 0.36, 1.0)
tree = aluminium.node_tree
grain, bump, where = (tree.nodes.new('ShaderNode' + n) for n in ('TexNoise', 'Bump', 'TexCoord'))
grain.inputs['Scale'].default_value, grain.inputs['Detail'].default_value = 260, 2
bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.035, 0.01
tree.links.new(where.outputs['Object'], grain.inputs['Vector'])
tree.links.new(grain.outputs[0], bump.inputs['Height'])
tree.links.new(bump.outputs[0], tree.nodes['Principled BSDF'].inputs['Normal'])

touch = aluminium.copy()
touch.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.27
touch.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.76, 0.785, 0.81, 1)

# the deck has speaker holes: a fine grid of dots in a strip on either side of the keyboard
deck = aluminium.copy()
tree = deck.node_tree
where, split = tree.nodes.new('ShaderNodeTexCoord'), tree.nodes.new('ShaderNodeSeparateXYZ')
tree.links.new(where.outputs['Object'], split.inputs[0])


def calc(op, *values):
    node = tree.nodes.new('ShaderNodeMath')
    node.operation = op
    for socket, value in zip(node.inputs, values):
        if hasattr(value, 'links'):
            tree.links.new(value, socket)
        else:
            socket.default_value = value
    return node.outputs[0]


along, across = split.outputs[0], split.outputs[1]
gx, gy = (calc('SUBTRACT', calc('FRACT', calc('DIVIDE', v, 0.0125)), 0.5) for v in (along, across))
dot = calc('LESS_THAN', calc('SQRT', calc('ADD', calc('MULTIPLY', gx, gx), calc('MULTIPLY', gy, gy))), 0.34)
side = calc('ABSOLUTE', along)
strip = calc('MULTIPLY', calc('GREATER_THAN', side, 1.437), calc('LESS_THAN', side, 1.512))
strip = calc('MULTIPLY', strip, calc('MULTIPLY', calc('GREATER_THAN', across, -1.31), calc('LESS_THAN', across, -0.225)))
mix = tree.nodes.new('ShaderNodeMix')
mix.data_type = 'RGBA'
mix.inputs[6].default_value, mix.inputs[7].default_value = SILVER, (0.02, 0.025, 0.03, 1)
tree.links.new(calc('MULTIPLY', dot, strip), mix.inputs[0])
tree.links.new(mix.outputs[2], tree.nodes['Principled BSDF'].inputs['Base Color'])

well = material('well', (0.012, 0.014, 0.017, 1), 0.55)
keycap = material('keycap', (0.010, 0.012, 0.015, 1), 0.42)
glass = material('glass', (0.0015, 0.002, 0.003, 1), 0.06, IOR=1.5)
screen = material('screen', (0.003, 0.005, 0.008, 1), 0.09, IOR=1.5)
lens = material('lens', (0.004, 0.006, 0.01, 1), 0.02)
rubber = material('rubber', (0.008, 0.009, 0.010, 1), 0.7)
glow = bpy.data.materials.new('key light')
glow.use_nodes = True
glow.node_tree.nodes.clear()
lit, end = glow.node_tree.nodes.new('ShaderNodeEmission'), glow.node_tree.nodes.new('ShaderNodeOutputMaterial')
lit.inputs[0].default_value, lit.inputs[1].default_value = (0.80, 0.93, 1.0, 1), 1.25
glow.node_tree.links.new(lit.outputs[0], end.inputs[0])

# ---------- the base: the deck with a well for the keys, the trackpad and the notch to open the lid
base = slab('base', BODY_W, BODY_D, 0.105, -BODY_T, 0, top=0.007, bottom=0.048, n=16, steps=5, mat=deck, at=(0, -BODY_D / 2))
KEYS_W, KEYS_D, KEYS_Y = 2.80, 1.085, -0.7675
PAD_W, PAD_D, PAD_Y = 1.30, 0.80, -1.757
cut(base, slab('well hole', KEYS_W, KEYS_D, 0.036, -0.014, 0.05, at=(0, KEYS_Y), mat=well))
cut(base, slab('pad hole', PAD_W + 0.012, PAD_D + 0.012, 0.034, -0.006, 0.05, at=(0, PAD_Y), mat=well))
cut(base, slab('notch', 0.60, 0.055, 0.0265, -0.034, 0.05, at=(0, -BODY_D - 0.004), mat=aluminium))
slab('pad', PAD_W, PAD_D, 0.028, -0.02, -0.0008, top=0.002, at=(0, PAD_Y), mat=touch)
slab('well floor', KEYS_W - 0.002, KEYS_D - 0.002, 0.036, -0.03, -0.0135, at=(0, KEYS_Y), mat=well)

# ---------- the keys: (letters on it, how many keys wide)
UNIT, ROW, GAP = 2.752 / 14.5, 1.058 / 6, 0.027
ROWS = [
    [('esc', 1.5)] + [(f'F{i}', 1) for i in range(1, 13)] + [('', 1)],
    [(c, 1) for c in '`1234567890-='] + [('delete', 1.5)],
    [('tab', 1.5)] + [(c, 1) for c in 'QWERTYUIOP[]\\'],
    [('caps lock', 1.75)] + [(c, 1) for c in "ASDFGHJKL;'"] + [('return', 1.75)],
    [('shift', 2.25)] + [(c, 1) for c in 'ZXCVBNM,./'] + [('shift', 2.25)],
    [('fn', 1), ('control', 1), ('option', 1), ('command', 1.25), ('', 5), ('command', 1.25), ('option', 1), ('<', 1), ('up and down', 1), ('>', 1)],
]


def key(x, y, w, d):
    slab('key', w, d, 0.020, -0.013, 0.0015, top=0.0045, n=5, steps=3, mat=keycap, at=(x, y))


def legend(text, x, y, size, align='CENTER'):
    curve = bpy.data.curves.new('legend', 'FONT')
    curve.body, curve.font, curve.size, curve.align_x, curve.align_y = text, font, size, align, 'CENTER'
    ob = bpy.data.objects.new('legend', curve)
    bpy.context.collection.objects.link(ob)
    ob.location = (x, y, 0.0021)
    curve.materials.append(glow)


y = KEYS_Y + 1.058 / 2 - ROW / 2
for row in ROWS:
    left = -2.752 / 2
    for text, units in row:
        x, w, d = left + units * UNIT / 2, units * UNIT - GAP, ROW - GAP
        half = (y - d / 4 - 0.004, d / 2 - 0.008)  # the arrow keys are half as deep
        if text == 'up and down':
            key(x, y + d / 4 + 0.004, w, half[1])
            key(x, half[0], w, half[1])
            legend('^', x, y + d / 4 - 0.012, 0.05)
        elif text in ('<', '>'):
            key(x, half[0], w, half[1])
        else:
            key(x, y, w, d)
            if len(text) == 1:
                legend(text, x, y, 0.066)
            elif text[1:].isdigit():
                legend(text, x, y - 0.036, 0.034)
            elif text and x < 0:
                legend(text, x - w / 2 + 0.018, y - 0.042, 0.040, 'LEFT')
            elif text:
                legend(text, x + w / 2 - 0.018, y - 0.042, 0.040, 'RIGHT')
        left += units * UNIT
    y -= ROW

# ---------- the lid, built lying flat (x right, y up the lid, z towards the viewer) and then stood up
lid = bpy.data.objects.new('lid', None)
bpy.context.collection.objects.link(lid)
for part in (
    slab('shell', BODY_W, BODY_D, 0.105, -0.044, -0.001, top=0.006, bottom=0.022, n=16, steps=5, mat=aluminium, at=(0, BODY_D / 2)),
    slab('gasket', BODY_W - 0.012, BODY_D - 0.012, 0.099, -0.002, 0.0012, top=0.001, n=16, mat=rubber, at=(0, BODY_D / 2)),
    slab('bezel', BODY_W - 0.024, BODY_D - 0.024, 0.093, -0.001, 0.0030, top=0.0015, n=16, mat=glass, at=(0, BODY_D / 2)),
    slab('screen', SCREEN_W, SCREEN_H, 0.028, 0.0, 0.00305, n=6, mat=screen, at=(0, SCREEN_Y)),
    slab('camera', 0.028, 0.028, 0.0139, 0, 0.0032, n=6, mat=lens, at=(0, BODY_D - 0.048)),
):
    part.parent = lid
up, out = Vector((0, math.sin(LEAN), math.cos(LEAN))), Vector((0, -math.cos(LEAN), math.sin(LEAN)))
stand = Matrix((Vector((1, 0, 0)), up, out)).transposed().to_4x4()
placed = Matrix.Translation((0, -0.004, 0.012)) @ stand
lid.matrix_world = placed
bpy.ops.mesh.primitive_cylinder_add(radius=0.034, depth=2.62, location=(0, 0.004, -0.012), rotation=(0, math.pi / 2, 0), vertices=48)
hinge = bpy.context.object
hinge.data.materials.append(rubber)
for face in hinge.data.polygons:
    face.use_smooth = True

# ---------- light: the surface far above and a little behind, dark water all round
world = bpy.data.worlds.new('water')
bpy.context.scene.world = world
world.use_nodes = True
tree = world.node_tree
tree.nodes.clear()
where, split, scale, ramp, back, end = (tree.nodes.new('ShaderNode' + n) for n in ('TexCoord', 'SeparateXYZ', 'MapRange', 'ValToRGB', 'Background', 'OutputWorld'))
scale.inputs['From Min'].default_value, scale.inputs['From Max'].default_value = -1, 1
stops = ramp.color_ramp.elements
stops[0].position, stops[0].color = 0.30, (0.002, 0.006, 0.010, 1)
stops[1].position, stops[1].color = 0.55, (0.012, 0.040, 0.058, 1)
stops.new(0.97).color = (0.20, 0.50, 0.60, 1)
for a, b in ((where.outputs['Generated'], split.inputs[0]), (split.outputs['Z'], scale.inputs['Value']), (scale.outputs[0], ramp.inputs[0]),
             (ramp.outputs[0], back.inputs[0]), (back.outputs[0], end.inputs[0])):
    tree.links.new(a, b)
light((-1.2, 0.2, 8.5), (0, -1.0, 0), 5.0, 520, (0.70, 0.93, 1.0), 3.0)
light((-3.4, 6.0, 4.6), (-0.4, 0.2, 1.2), 3.0, 170, (0.66, 0.92, 1.0), 1.2)
light((6.5, 3.4, 2.6), (1.4, -0.6, 0.6), 0.6, 70, (0.55, 0.85, 1.0), 4.0)
light((-2.5, -7.0, 8.0), (0, -1.6, 0), 4.0, 70, (0.75, 0.93, 1.0), 2.0)

# ---------- the camera, straight in front of the middle of the screen
camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
bpy.context.collection.objects.link(camera)
camera.matrix_world = Matrix.Translation(placed @ Vector((0, SCREEN_Y, 0.003)) + out * AWAY) @ stand
camera.data.sensor_fit, camera.data.sensor_width = 'HORIZONTAL', 36
camera.data.lens = 36 * AWAY / FRAME_W
camera.data.shift_y = -(0.5 - SCREEN_AT) * FRAME_H / FRAME_W

scene = bpy.context.scene
scene.camera = camera
scene.render.engine = 'CYCLES'
scene.cycles.samples, scene.cycles.use_adaptive_sampling, scene.cycles.adaptive_threshold = SAMPLES, True, 0.02
scene.cycles.use_denoising, scene.cycles.denoiser, scene.cycles.max_bounces = True, 'OPENIMAGEDENOISE', 6
scene.cycles.caustics_reflective = scene.cycles.caustics_refractive = False
scene.render.resolution_x, scene.render.resolution_y = WIDTH, round(WIDTH * FRAME_H / FRAME_W)
scene.render.film_transparent = True
scene.view_settings.view_transform, scene.view_settings.look = 'AgX', 'AgX - Medium High Contrast'
scene.render.image_settings.file_format, scene.render.image_settings.color_mode = 'PNG', 'RGBA'
scene.render.filepath = str(Path(tempfile.mkdtemp()) / 'laptop.png')
bpy.ops.render.render(write_still=True)

picture = Image.open(scene.render.filepath).convert('RGBA')
for size in [s for s in (2400, 1600) if s <= WIDTH] or [WIDTH]:
    name = OUT / f'laptop-{size}.webp'
    picture.resize((size, round(size * picture.height / picture.width)), Image.LANCZOS).save(name, quality=84, alpha_quality=90, method=6)
    print(name, name.stat().st_size)
