"""Makes the boards, the pieces and the backgrounds in img/.  python tools/art.py   (needs numpy and pillow)
The piece shapes are the standard 2D set by Colin M.L. Burnett (cburnett.css, from chessground)."""
import base64, math, re, sys
import xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = Path(__file__).parent
OUT = HERE.parent / 'img'

# ---------- wood ----------
def noise(h, w, cy, cx, rng):
    """smooth random field, about -1..1, with cy by cx cells"""
    g = rng.normal(0, .5, (max(2, round(cy)), max(2, round(cx)))).astype('float32')
    return np.asarray(Image.fromarray(g).resize((w, h), Image.BICUBIC))

def wood(h, w, seed, light, dark, rings=5.0, figure=.5, fibre=.35, pores=0.0, px=140):
    """grain runs from top to bottom; px = pixels per 'square' so the grain keeps its scale"""
    rng = np.random.default_rng(seed)
    u, v = w / px, h / px
    x = np.linspace(0, u, w, dtype='float32')[None, :] + rng.uniform(0, 50)
    bend = .30 * noise(h, w, 1.2 * v + 1, 1.3 * u + 1, rng) + .07 * noise(h, w, 3 * v + 1, 3 * u + 1, rng)
    r = (x + bend) * rings
    late = (r + .35 * noise(h, w, 2, 5 * u + 1, rng)) % 1.0                       # slow rise, sharp fall = growth ring
    t = figure * (late ** 2.2 - .32) + .30 * noise(h, w, .8 * v + 1, 2.2 * u + 1, rng)
    t = t + fibre * noise(h, w, 2.2 * v + 1, w / 1.6, rng) * .55 + fibre * noise(h, w, 7 * v + 1, w / 1.1, rng) * .35
    if pores:
        p = noise(h, w, 9 * v + 1, w / 1.3, rng)
        t = t + pores * np.clip(p - .55, 0, 1)
    t = np.clip(.42 + t, 0, 1)[..., None]
    a, b = np.array(light, 'float32'), np.array(dark, 'float32')
    return a + (b - a) * t

MAPLE = dict(light=(233, 205, 160), dark=(201, 160, 108), rings=4.2, figure=.42, fibre=.40)
WALNUT = dict(light=(160, 106, 67), dark=(98, 58, 34), rings=4.8, figure=.55, fibre=.55, pores=.55)
FRAME = dict(light=(98, 60, 37), dark=(48, 27, 16), rings=5.5, figure=.6, fibre=.6, pores=.6)
BOX = dict(light=(252, 238, 206), dark=(228, 197, 146), rings=6.5, figure=.5, fibre=.35, px=300)        # white pieces
ROSE = dict(light=(98, 58, 37), dark=(38, 20, 13), rings=7.0, figure=.75, fibre=.5, pores=.4, px=300)   # black pieces

# ---------- marble ----------
def marble(h, w, seed, base, cloud, vein, veins=1.0, px=140):
    """a slab with long veins and finer cracks between them"""
    rng = np.random.default_rng(seed)
    u, v = w / px, h / px
    def rough(c, octaves=5): return sum(noise(h, w, c * 2**i * v + 1, c * 2**i * u + 1, rng) * .55**i for i in range(octaves))
    y, x = np.mgrid[0:h, 0:w].astype('float32') / px
    a = rng.uniform(.5, 1.1) * rng.choice((-1, 1))                                  # the way the veins run in this piece
    run = (x * math.cos(a) + y * math.sin(a)) * .8 + .75 * rough(.7) + rng.uniform(0, 9)
    long = np.exp(-np.abs((run % 1) - .5) / (.012 + .05 * np.clip(rough(1.1, 3) + .35, 0, 1))) * np.clip(.55 + rough(.9, 2), 0, 1)
    fine = np.exp(-np.abs(rough(1.3)) / .018) * np.clip(rough(1.2, 2) + .15, 0, 1)
    halo = np.exp(-np.abs((run % 1) - .5) / .16)                                    # the stone is a little darker around a vein
    t = np.clip(.45 + .55 * rough(1.0, 4) + .35 * halo, 0, 1)[..., None]
    m = np.clip(veins * (.85 * long + .6 * fine), 0, 1)[..., None]
    b, c, l = (np.array(k, 'float32') for k in (base, cloud, vein))
    return (b + (c - b) * t) * (1 - m) + l * m + .8 * rng.normal(0, 1, (h, w, 1)).astype('float32')

WHITE = dict(base=(224, 219, 208), cloud=(203, 199, 190), vein=(146, 145, 142), veins=.6)
GREY = dict(base=(124, 131, 130), cloud=(99, 107, 107), vein=(196, 200, 196), veins=.6)
SNOW = dict(base=(253, 252, 247), cloud=(236, 235, 229), vein=(178, 180, 180), veins=.5)                # white pieces
VERDE = dict(base=(38, 72, 60), cloud=(23, 48, 40), vein=(150, 182, 164), veins=.65)

def img(a): return Image.fromarray(np.clip(a, 0, 255).astype('uint8'))

def board(name, light, dark, rim, inlay, cell=134, edge=64):
    """squares and a frame, both cut from the same kind of material; light, dark: seed -> one square; rim: (h, w, seed) -> one side of the frame"""
    n = 8 * cell
    size = n + 2 * edge
    rng = np.random.default_rng(7)
    out = np.zeros((size, size, 3), 'float32')
    # frame: four mitred planks
    planks = [rim(size, edge, 91), rim(size, edge, 92)[:, ::-1], rim(size, edge, 93).transpose(1, 0, 2), rim(size, edge, 94).transpose(1, 0, 2)[::-1]]
    yy, xx = np.mgrid[0:size, 0:size]
    left, right = xx < np.minimum(yy, size - 1 - yy), (size - 1 - xx) < np.minimum(yy, size - 1 - yy)
    canvas = [np.zeros_like(out) for _ in range(4)]
    canvas[0][:, :edge], canvas[1][:, -edge:], canvas[2][:edge], canvas[3][-edge:] = planks
    top = ~left & ~right & (yy < size / 2)
    for m, c in ((left, canvas[0]), (right, canvas[1]), (top, canvas[2]), (~left & ~right & ~top, canvas[3])): out[m] = c[m]
    d = np.minimum(np.minimum(xx, size - 1 - xx), np.minimum(yy, size - 1 - yy)).astype('float32')       # distance from the outer edge
    lit = np.where(top | left, 1.0, -1.0)
    out *= (1 + .22 * lit * np.exp(-d / 5) - .16 * lit * np.exp(-(edge - 5 - d).clip(0) / 6))[..., None]    # rounded outer edge, dip towards the board
    miter = np.abs(np.minimum(np.abs(xx - yy), np.abs(size - 1 - xx - yy)))
    out *= (1 - .35 * np.exp(-miter / 1.1) * (d < edge))[..., None]
    # squares: each one its own piece of veneer
    for r in range(8):
        for f in range(8):
            s = (light if (r + f) % 2 == 0 else dark)(100 + r * 8 + f) * rng.uniform(.955, 1.03)
            s *= 1 - .22 * np.exp(-np.minimum.outer(np.minimum(np.arange(cell), np.arange(cell)[::-1]), np.full(cell, 1e3)) / .8)[..., None]
            s *= 1 - .22 * np.exp(-np.minimum.outer(np.full(cell, 1e3), np.minimum(np.arange(cell), np.arange(cell)[::-1])) / .8)[..., None]
            out[edge + r * cell:edge + (r + 1) * cell, edge + f * cell:edge + (f + 1) * cell] = s
    im = img(out)
    dr = ImageDraw.Draw(im)
    for i, c in enumerate((inlay[0], inlay[0], inlay[1], inlay[1], inlay[1], inlay[0])):   # inlaid line around the squares
        k = edge - 1 - i
        dr.rectangle((k, k, size - 1 - k, size - 1 - k), outline=c)
    im.save(OUT / f'board-{name}.webp', quality=82, method=6)

def mat(cell=134, edge=64):
    """the roll-up board of every tournament: printed vinyl with a cream border"""
    n, rng = 8 * cell + 2 * edge, np.random.default_rng(5)
    cream, green = np.array((237, 230, 208), 'float32'), np.array((104, 146, 98), 'float32')
    i = (np.arange(n) - edge) // cell
    on = (i[:, None] >= 0) & (i[:, None] < 8) & (i >= 0) & (i < 8)
    out = np.where((on & ((i[:, None] + i) % 2 == 1))[..., None], green, cream)
    k = np.arange(n) * 2 * np.pi / 3.2
    out *= (1 + .012 * np.sin(k)[:, None] * np.sin(k) + .010 * rng.normal(0, 1, (n, n)) + .012 * noise(n, n, 5, 5, rng))[..., None]   # woven backing shows through, ink is never quite even
    im = img(out)
    ImageDraw.Draw(im).rectangle((edge - 4, edge - 4, n - edge + 3, n - edge + 3), outline=(104, 146, 98), width=4)
    im.save(OUT / 'board-mat.webp', quality=82, method=6)

def cloth(name, base, n=256):
    rng = np.random.default_rng(3)
    fine = rng.normal(0, 1, (n, n))
    q = np.fft.fftfreq(n) * 2 * np.pi
    soft = np.fft.ifft2(np.fft.fft2(rng.normal(0, 1, (n, n))) * np.exp(-1.28 * (q[:, None] ** 2 + q ** 2))).real      # blurred, and it still tiles
    t = .55 * fine + 5 * soft
    a = np.array(base, 'float32') + t[..., None] * np.array((1.5, 2.0, 1.7), 'float32')
    img(a).save(OUT / f'back-{name}.webp', quality=70, method=6)

def linen(n=256, thread=2):
    rng, m = np.random.default_rng(11), n // thread
    smooth = lambda g: (g + np.roll(g, 1, 0) + np.roll(g, -1, 0)) / 3                                    # a thread keeps its shade for a while, and it still tiles
    warp = rng.normal(0, 1, (1, m)) * .8 + smooth(smooth(rng.normal(0, 1, (m, m))))
    weft = (rng.normal(0, 1, (1, m)) * .8 + smooth(smooth(rng.normal(0, 1, (m, m))))).T
    over = (np.add.outer(np.arange(m), np.arange(m)) % 2)
    t = np.where(over, warp * 5 + 2.5, weft * 5 - 2.5).repeat(thread, 0).repeat(thread, 1)
    img(np.array((205, 197, 180), 'float32') + t[..., None] * np.array((1, 1, 1.05), 'float32')).save(OUT / 'back-linen.webp', quality=78, method=6)

# ---------- pieces ----------
NUM = re.compile(r'[a-zA-Z]|-?(?:\d+\.\d+|\.\d+|\d+)')

def flatten(d):
    """svg path -> list of polylines"""
    tok, i, out, cur, p, start, cmd, last = NUM.findall(d), 0, [], [], (0., 0.), (0., 0.), '', None
    def take(n):
        nonlocal i
        v = [float(t) for t in tok[i:i + n]]; i += n
        return v
    while i < len(tok):
        if tok[i].isalpha(): cmd = tok[i]; i += 1
        rel, c = cmd.islower(), cmd.upper()
        ox, oy = p if rel else (0., 0.)
        if c == 'Z':
            cur.append(start); p = start; last = None
            continue
        if c == 'M':
            x, y = take(2)
            if cur: out.append(cur)
            p = start = (ox + x, oy + y); cur = [p]; cmd = 'l' if rel else 'L'; last = None
            continue
        if not cur: cur = [p]
        if c in 'LHV':
            if c == 'L': x, y = take(2); q = (ox + x, oy + y)
            elif c == 'H': q = (ox + take(1)[0], p[1])
            else: q = (p[0], oy + take(1)[0])
            cur.append(q); p = q; last = None
        elif c in 'CS':
            if c == 'C': x1, y1 = take(2); a = (ox + x1, oy + y1)
            else: a = (2 * p[0] - last[0], 2 * p[1] - last[1]) if last else p
            x2, y2, x, y = take(4); b, q = (ox + x2, oy + y2), (ox + x, oy + y)
            for k in range(1, 25):
                t = k / 24; s = 1 - t
                cur.append(tuple(s**3 * p[j] + 3 * s * s * t * a[j] + 3 * s * t * t * b[j] + t**3 * q[j] for j in (0, 1)))
            p, last = q, b
        elif c == 'A':
            rx, ry, rot, large, sweep, x, y = take(7); q = (ox + x, oy + y)
            cur += arc(p, q, rx, ry, math.radians(rot), large, sweep); p = q; last = None
        else: raise ValueError(cmd)
    if cur: out.append(cur)
    return out

def arc(p, q, rx, ry, phi, large, sweep):
    c, s = math.cos(phi), math.sin(phi)
    dx, dy = (p[0] - q[0]) / 2, (p[1] - q[1]) / 2
    x1, y1 = c * dx + s * dy, -s * dx + c * dy
    k = x1 * x1 / rx**2 + y1 * y1 / ry**2
    if k > 1: rx, ry = rx * math.sqrt(k), ry * math.sqrt(k)
    m = math.sqrt(max(0, (rx * ry)**2 - (rx * y1)**2 - (ry * x1)**2) / ((rx * y1)**2 + (ry * x1)**2)) * (-1 if large == sweep else 1)
    cx1, cy1 = m * rx * y1 / ry, -m * ry * x1 / rx
    cx, cy = c * cx1 - s * cy1 + (p[0] + q[0]) / 2, s * cx1 + c * cy1 + (p[1] + q[1]) / 2
    a0 = math.atan2((y1 - cy1) / ry, (x1 - cx1) / rx); da = math.atan2((-y1 - cy1) / ry, (-x1 - cx1) / rx) - a0
    if sweep and da < 0: da += 2 * math.pi
    if not sweep and da > 0: da -= 2 * math.pi
    return [(cx + rx * math.cos(a) * c - ry * math.sin(a) * s, cy + rx * math.cos(a) * s + ry * math.sin(a) * c) for a in (a0 + da * k / 32 for k in range(1, 33))]

def shapes(svg):
    """-> [(polylines, fill, stroke, width)] in drawing order"""
    out = []
    def visit(e, st):
        st = {**st, **{k: v for k, v in e.attrib.items() if k in ('fill', 'stroke', 'stroke-width')}}
        tag = e.tag.split('}')[-1]
        if tag == 'path': out.append((flatten(e.attrib['d']), st.get('fill', '#000'), st.get('stroke', 'none'), float(st.get('stroke-width', 1))))
        if tag == 'circle':
            x, y, r = (float(e.attrib[k]) for k in ('cx', 'cy', 'r'))
            out.append(([[(x + r * math.cos(a / 20 * math.pi), y + r * math.sin(a / 20 * math.pi)) for a in range(41)]], st.get('fill', '#000'), st.get('stroke', 'none'), float(st.get('stroke-width', 1))))
        for k in e: visit(k, st)
    visit(ET.fromstring(svg), {})
    return out

flat = lambda c: lambda n, seed: np.full((n, n, 3), c, 'float32')
SETS = {  # material, outline, detail lines on dark pieces, how strongly the edge is rounded; each for white, then black
    'wood': dict(stuff=(lambda n, s: wood(n, n, s, **{**BOX, 'px': n / 1.6}), lambda n, s: wood(n, n, s, **{**ROSE, 'px': n / 1.6})), line=((66, 38, 20), (20, 11, 7)), mark=(222, 184, 130), edge=(.42, .75), shine=(10, 34)),
    'ink': dict(stuff=(flat((252, 250, 244)), flat((44, 42, 41))), line=((26, 24, 23), (14, 13, 13)), mark=(236, 232, 222), edge=(0, 0), shine=(0, 0)),
    'marble': dict(stuff=(lambda n, s: marble(n, n, s, **SNOW, px=n / 2.2), lambda n, s: marble(n, n, s, **VERDE, px=n / 2.2)), line=((34, 38, 38), (8, 20, 16)), mark=(206, 224, 212), edge=(.42, .75), shine=(12, 40)),
}

def piece(svg, white, seed, look, size=192, ss=4):
    side = 0 if white else 1
    n = size * ss; k = n / 45
    new = lambda: Image.new('L', (n, n), 0)
    cross = 0
    body, edge, mark = new(), new(), new()                       # wood, dark outline, light detail lines on dark pieces
    for i, (lines, fill, stroke, width) in enumerate(shapes(svg)):
        pts = [[(x * k, y * k) for x, y in l] for l in lines]
        if white and i == 0 and fill == 'none':                     # the cross of the white king is only lines: make it wood with an outline
            for im, w in ((edge, 3.9), (body, 1.6)):
                for p in pts:
                    ImageDraw.Draw(im).line(p, fill=255, width=round(w * k))
                    for x, y in (p[0], p[-1]): ImageDraw.Draw(im).ellipse((x - w * k / 2, y - w * k / 2, x + w * k / 2, y + w * k / 2), fill=255)
            cross = np.asarray(body, 'float32') / 255
            continue
        light = lambda c: c == '#ececec'
        if fill != 'none':
            small = fill == '#000' and white                       # the eye of the white knight
            for p in pts:
                if len(p) > 2: ImageDraw.Draw(edge if small else mark if light(fill) else body).polygon(p, fill=255)
        if stroke != 'none':
            d, w = ImageDraw.Draw(mark if light(stroke) else edge), width * k
            for p in pts:
                d.line(p, fill=255, width=round(w), joint='curve')
                for x, y in p: d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=255)
    arr = lambda im: np.asarray(im, 'float32') / 255
    solid = arr(Image.fromarray(np.maximum(np.asarray(body), np.asarray(edge))))
    tex = look['stuff'][side](n, seed)
    # a slightly rounded edge: light from the top left
    soft = np.asarray(Image.fromarray((solid * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(k * .95)), 'float32') / 255
    gy, gx = np.gradient(soft)
    shade = (gx * .75 + gy * .9) * k
    col = tex * (1 + look['edge'][side] * np.clip(shade, -.6, .6))[..., None]
    col += np.clip(shade, 0, 1)[..., None] * look['shine'][side]
    line = np.array(look['line'][side], 'float32')
    e = (arr(edge) * (1 - cross * (np.arange(n) < 11.2 * k)[:, None]))[..., None] * (.93 if white else .85)
    col = col * (1 - e) + line * e
    m = arr(mark)[..., None] * (0 if white else .88)
    col = col * (1 - m) + np.array(look['mark'], 'float32') * m
    # soft shadow on the board
    sh = Image.fromarray((solid * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(k * .8))
    sh = np.roll(np.asarray(sh, 'float32') / 255, (round(k * .9), round(k * .45)), (0, 1)) * .42
    a = solid + (1 - solid) * sh
    rgb = np.where(a[..., None] > 0, (col * solid[..., None] + np.array((22, 12, 6)) * ((1 - solid) * sh)[..., None]) / np.maximum(a, 1e-4)[..., None], 0)
    pre = np.dstack([rgb * a[..., None], a * 255]).clip(0, 255)
    small = np.asarray(Image.merge('RGBA', [Image.fromarray(pre[..., i].astype('uint8')) for i in range(4)]).resize((size, size), Image.BOX), 'float32')
    al = small[..., 3:] / 255
    return img(np.dstack([np.where(al > 0, small[..., :3] / np.maximum(al, 1e-4), 0), small[..., 3:]]))

def pieces(name):
    (OUT / name).mkdir(parents=True, exist_ok=True)
    css = (HERE / 'cburnett.css').read_text(encoding='utf-8')
    for i, (role, colour, data) in enumerate(re.findall(r'piece\.(\w+)\.(\w+)\s*\{\s*background-image:\s*url\([\'"]?data:image/svg\+xml;base64,([^\'")]+)', css)):
        piece(base64.b64decode(data).decode(), colour == 'white', 40 + i, SETS[name]).save(OUT / name / f"{colour[0]}{'n' if role == 'knight' else role[0]}.webp", quality=88, method=6)

one = lambda stuff, kind: lambda seed, c=134: stuff(c, c, seed, **kind)
JOBS = {
    'wood': lambda: pieces('wood'), 'ink': lambda: pieces('ink'), 'marble': lambda: pieces('marble'),
    'board-wood': lambda: board('wood', one(wood, MAPLE), one(wood, WALNUT), lambda h, w, s: wood(h, w, s, **FRAME), ((40, 22, 13), (214, 178, 124))),
    'board-marble': lambda: board('marble', one(marble, WHITE), one(marble, GREY), lambda h, w, s: marble(h, w, s, **VERDE), ((14, 28, 23), (196, 200, 190))),
    'board-mat': mat, 'back-green': lambda: cloth('green', (41, 66, 54)), 'back-blue': lambda: cloth('blue', (43, 53, 68)), 'back-linen': linen,
}

if __name__ == '__main__':   # all of them, or only the ones named:  python tools/art.py marble board-mat
    for job in sys.argv[1:] or JOBS: JOBS[job]()
