"""Makes the boards, the pieces and the backgrounds in img/.  python tools/art.py   (needs numpy and pillow)
The piece shapes are the standard 2D set by Colin M.L. Burnett (cburnett.css, from chessground), except for the ebony set: that one is drawn here."""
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
CREAM = dict(light=(243, 231, 212), dark=(226, 208, 182), rings=5, figure=.35, fibre=.5)                # the ebony set, white
EBONY = dict(light=(88, 78, 72), dark=(58, 50, 46), rings=6, figure=.45, fibre=.6)                      # and black
TAN = dict(light=(197, 172, 134), dark=(172, 143, 104), rings=3.2, figure=.16, fibre=.62)
NUT = dict(light=(130, 95, 68), dark=(94, 66, 45), rings=3.6, figure=.20, fibre=.66, pores=.25)
TABLE = dict(light=(65, 53, 44), dark=(44, 35, 29), rings=5, figure=.13, fibre=.75, pores=.3)
PALE = dict(light=(214, 180, 128), dark=(170, 126, 78), rings=5, figure=.4, fibre=.4)                   # the pieces that lie on the table
DEEP = dict(light=(92, 58, 40), dark=(48, 28, 20), rings=6, figure=.6, fibre=.5)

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

def plain(name, light, dark, cell=134, edge=64):
    """only squares, no frame: the letters stand on the table around it"""
    n = 8 * cell + 2 * edge; out = np.zeros((n, n, 3), 'float32'); rng = np.random.default_rng(9)
    for r in range(8):
        for f in range(8):
            i = r * 8 + f; fleck = np.random.default_rng(i)                          # short fibres, the way veneer looks close up
            s = wood(cell, cell, 300 + i, **(light if (r + f) % 2 == 0 else dark)) * (1 + .05 * noise(cell, cell, 19, 84, fleck) + .035 * noise(cell, cell, 7, 61, fleck))[..., None]
            out[edge + r * cell:edge + (r + 1) * cell, edge + f * cell:edge + (f + 1) * cell] = s * rng.uniform(.97, 1.025)
    a = Image.new('L', (n, n), 0); ImageDraw.Draw(a).rectangle((edge + 2, edge + 10, n - edge - 3, n - edge + 9), fill=150)
    a = a.filter(ImageFilter.GaussianBlur(13)); ImageDraw.Draw(a).rectangle((edge, edge, n - edge - 1, n - edge - 1), fill=255)
    im = img(out); im.putalpha(a); im.save(OUT / f'board-{name}.webp', quality=82, method=6)

# pieces lying on the table, as rounded slabs (middle, half length, radius, squareness) and a stem (from, to, thin, extra at the foot, how fast it narrows); shares of the length
LATHE = {
    'pawn': ([(.06, .06, .27, 5), (.145, .04, .225, 4), (.575, .036, .138, 3.4), (.632, .024, .10, 2.4), (.815, .185, .172, 2)], (.14, .72, .072, .15, .10)),
    'bishop': ([(.045, .045, .205, 5), (.112, .032, .172, 4), (.566, .028, .104, 3.4), (.612, .020, .082, 2.4), (.775, .165, .122, 2), (.955, .034, .032, 2)], (.11, .94, .034, .15, .17)),
    'rook': ([(.075, .075, .33, 5), (.185, .045, .28, 4), (.665, .034, .215, 3.4), (.86, .14, .245, 9)], (.18, .78, .155, .14, .10)),
}
def lying(pic, kind, x0, y0, angle, length, stuff, seed):
    """seen from above; every point of a turned piece has an exact slope, so the light on it is right"""
    h, w = pic.shape[:2]; n = 1600; u = np.linspace(0, 1, n, dtype='float32'); slabs, (a, b, thin, more, fall) = LATHE[kind]
    r = np.where((u >= a) & (u <= b), thin + more * np.exp(-(u - a) / fall), 0)
    for c, half, wide, p in slabs: r = np.maximum(r, wide * np.clip(1 - np.abs((u - c) / half) ** p, 0, 1) ** (1 / p))
    r = np.convolve(np.pad(r, 6), np.hanning(13) / 6, 'valid'); slope = np.gradient(r, 1 / (n - 1))
    c, s = math.cos(angle), math.sin(angle); y, x = np.mgrid[0:h, 0:w].astype('float32')
    u, v = ((x - x0) * c + (y - y0) * s) / length, (-(x - x0) * s + (y - y0) * c) / length                    # along the piece, across it
    i = np.clip(u * (n - 1), 0, n - 1).astype(int); on = ((u >= 0) & (u <= 1) & (np.abs(v) < r[i])).astype('float32')
    drop = np.asarray(Image.fromarray((np.roll(on, (round(length * .07), round(length * .055)), (0, 1)) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(length * .045)), 'float32') / 255
    q = np.where(on > 0, v / np.maximum(r[i], 1e-4), 0).clip(-1, 1); d = slope[i]; k = 1 / np.sqrt(1 + d * d)
    face = np.stack([-d * k * c - q * k * s, -d * k * s + q * k * c, np.sqrt(1 - q * q) * k])                                    # which way the surface looks
    sun = np.array((-.46, -.62, .64)); sun /= np.linalg.norm(sun); gleam = sun + (0, 0, 1); gleam /= np.linalg.norm(gleam)
    lit, hi = np.clip(np.tensordot(sun, face, 1), 0, 1), np.clip(np.tensordot(gleam, face, 1), 0, 1) ** 26
    tex = wood(900, 500, seed, px=420, **stuff)[np.clip(u * 899, 0, 899).astype(int), ((np.arcsin(q) / math.pi + .5) * 499).astype(int)]
    pic *= (1 - .62 * drop * (1 - on))[..., None]
    pic[:] = pic * (1 - on[..., None]) + (tex * (.20 + .92 * lit)[..., None] + 70 * hi[..., None]) * on[..., None]

def table(w=1920, h=1080):
    """a dark table; the pieces lie where the board and the sheet leave room"""
    pic = wood(w, h, 21, px=420, **TABLE).transpose(1, 0, 2).copy()
    for kind, x, y, angle, length, stuff, seed in LYING: lying(pic, kind, x, y, angle, length, stuff, seed)
    y, x = np.mgrid[0:h, 0:w].astype('float32')
    far = np.clip(np.hypot((x - w * .5) / w, (y - h * .5) / h) * 1.5, 0, 1)
    img(pic * (1 - .30 * far ** 2)[..., None]).filter(ImageFilter.GaussianBlur(1.6)).save(OUT / 'back-table.webp', quality=74, method=6)
LYING = (('rook', -300, 800, -.42, 560, PALE, 6), ('bishop', 330, -330, 1.72, 800, PALE, 4), ('pawn', -40, -150, 1.38, 700, PALE, 3),
         ('pawn', 2260, 640, 2.86, 560, DEEP, 9), ('bishop', 1900, 1290, -1.74, 760, DEEP, 8))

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
    return finish(col, solid, n, k, size)

def finish(col, solid, n, k, size):
    """a soft shadow on the board, then down to the size it is used at"""
    sh = Image.fromarray((solid * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(k * .8))
    sh = np.roll(np.asarray(sh, 'float32') / 255, (round(k * .9), round(k * .45)), (0, 1)) * .42
    a = solid + (1 - solid) * sh
    rgb = np.where(a[..., None] > 0, (col * solid[..., None] + np.array((22, 12, 6)) * ((1 - solid) * sh)[..., None]) / np.maximum(a, 1e-4)[..., None], 0)
    pre = np.dstack([rgb * a[..., None], a * 255]).clip(0, 255)
    small = np.asarray(Image.merge('RGBA', [Image.fromarray(pre[..., i].astype('uint8')) for i in range(4)]).resize((size, size), Image.BOX), 'float32')
    al = small[..., 3:] / 255
    return img(np.dstack([np.where(al > 0, small[..., :3] / np.maximum(al, 1e-4), 0), small[..., 3:]]))

# ---------- the ebony set: right halves of turned pieces, mirrored, drawn from the bottom up ----------
RING = lambda y, r, h=1.75: f'M22.5 {y - h}H{22.5 + r - h}A{h} {h} 0 0 1 {22.5 + r - h} {y + h}H22.5'
FOOT = ('M22.5 31.6H29.7C31.5 31.8 32.8 33.2 33.1 35.4H22.5', 'M22.5 35.4H33.4C34.7 35.4 35.6 36.3 35.6 37.5V38.6C35.6 39.6 35 40.2 34 40.2H22.5')
STEM = ('half', 'M22.5 26H29C29.2 28.8 30.2 30.8 31.8 32.4V35H22.5')
OWN = {
    'pawn': [('half', 'M22.5 20.6H26.4C26.7 25.4 27.6 28.8 29.6 32.4V35H22.5'), ('foot', .86), ('half', RING(20.4, 6.6)), ('half', 'M22.5 8.4A5.9 5.9 0 0 1 26.6 18.6H22.5')],
    'rook': [('half', 'M22.5 14H29.2C29.3 21 30 27 31.6 32H22.5'), ('foot', 1), ('half', RING(17.6, 8.4, 1.5)), ('half', 'M22.5 6.4H25.2V10.4H28.7V6.4H33.1C33.6 6.4 33.9 6.7 33.9 7.2V12.4C33.9 14.6 32.4 16.2 30.2 16.2H22.5')],
    'bishop': [('half', 'M22.5 26H27C27.2 28.6 28.6 30.6 31 32.4V35H22.5'), ('foot', .96), ('half', 'M22.5 7.4C27.6 11 31.4 15.6 31.2 20.6C31.1 23.4 29.6 25.6 27.6 26.8H22.5'), ('half', RING(27.2, 7.6, 1.6)), ('half', 'M22.5 3.6A2.5 2.5 0 0 1 22.5 8.6'),
               ('line', 'M27.9 12.6C26.4 13.2 24.2 15.6 23.6 19.4')],
    'queen': [STEM, ('foot', 1.04), ('half', 'M22.5 9.4L25.9 19.2C26.1 19.8 26.8 19.8 27.1 19.3L31.6 10.6L31.9 19.6C31.9 20.3 32.6 20.6 33.1 20.1L39.2 13.8C37.6 19.6 35 24.4 32.2 27.6H22.5'), ('half', RING(27.8, 10.2, 1.6)),
              *(('ball', b) for b in ((22.5, 7.6, 2.3), (31.9, 9, 2.2), (13.1, 9, 2.2), (39.6, 12.6, 2.1), (5.4, 12.6, 2.1)))],
    'king': [STEM, ('foot', 1.04), ('half', 'M22.5 2.8H24.7L24 5.9L27.1 5.2V9.6L24 8.9L24.8 13.4H22.5'), ('half', 'M22.5 14.6C24.6 11.9 28.4 10.6 32.2 11.4C36.8 12.4 39 16.2 37.8 20C36.8 23.2 34.2 25.6 32.4 27.6H22.5'), ('half', RING(27.8, 10.2, 1.6)),
             ('line', 'M22.5 14.8V26'), ('line', 'M31.2 15.2C33.6 15.6 34.5 17.4 33.8 19.2C33.2 20.8 31.8 22.2 30.6 23.4'), ('line', 'M13.8 15.2C11.4 15.6 10.5 17.4 11.2 19.2C11.8 20.8 13.2 22.2 14.4 23.4')],
    'knight': [('part', 'M20.6 4.4C21.6 5.3 22.4 6.2 23 7.2C31 8.6 36 15.4 35.6 24.4C35.4 28.4 34.2 31.4 33.4 35H12.6C12.4 29.6 15 26.6 18.4 24.2C19.4 23.5 20.2 22.8 20.6 21.9C18.6 23 16.6 23.2 14.8 23.8C13.4 24.3 12.8 26.6 10.9 27.1C8.6 27.6 6.2 25.8 6 23.4'
                        'C5.8 21.2 7.6 19.6 8.8 17.4C10 15.2 10.4 12.4 13.2 10.2C14.2 9.4 15.6 8.8 16.6 8.4C16.4 7 16.6 5.8 17 4.8C18 5.4 18.9 6.1 19.6 6.9C19.8 6 20.1 5.2 20.6 4.4Z'), ('foot', 1),
               ('line', 'M23.4 10.6C28.6 12.6 31.4 17.4 31 24.4C30.9 26.6 30.4 28.6 29.8 30.6'), ('line', 'M9 25.4C10 25.3 10.9 24.8 11.5 24'),
               ('dot', 'M13.6 14.9C14.6 13.7 16 13.4 17.2 13.9C16.6 15.3 15 15.9 13.6 14.9Z'), ('dot', 'M8.2 22.6C8.6 21.9 9.4 21.8 9.8 22.2C9.6 23 8.8 23.3 8.2 22.6Z')],
}

def turned(kind, white, seed, size=192, ss=4):
    n = size * ss; k = n / 45
    arr = lambda im: np.asarray(im, 'float32') / 255
    soft = lambda a, r: arr(Image.fromarray((a * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r * k)))
    edge, solid, light = np.zeros((n, n), 'float32'), np.zeros((n, n), 'float32'), np.ones((n, n), 'float32')
    def fill(pts):
        im = Image.new('L', (n, n), 0); ImageDraw.Draw(im).polygon([(x * k, y * k) for x, y in pts], fill=255)
        return arr(im)
    def pen(pts, width):
        im = Image.new('L', (n, n), 0); d = ImageDraw.Draw(im); w = round(width * k); pts = [(x * k, y * k) for x, y in pts]
        d.line(pts, fill=255, width=w, joint='curve')
        for x, y in pts: d.ellipse((x - w / 2 + .5, y - w / 2 + .5, x + w / 2 - .5, y + w / 2 - .5), fill=255)
        return arr(im)
    def part(pts):                                                                  # lies in front of the parts before it
        nonlocal edge, solid, light
        m, rim = fill(pts), pen(pts + pts[:1], 1.25)
        push = lambda dx, dy: np.roll(m, (round(dy * k), round(dx * k)), (0, 1))
        dark, lit = soft(m * (1 - push(-2.5, -.9)), .28), soft(m * (1 - push(1.5, 1.3)), .3)
        light = light * (1 - m) + m * (1 - (.27 if white else .30) * dark + (.05 if white else .32) * lit)
        edge, solid = np.maximum(edge * (1 - m), rim), np.maximum(solid, np.maximum(m, rim))
    def both(d, wide=1):
        half = [(22.5 + (x - 22.5) * wide, y) for x, y in flatten(d)[0]]
        return half + [(45 - x, y) for x, y in half[::-1]]
    for what, d in OWN[kind]:
        if what == 'foot':
            for f in FOOT: part(both(f, d))
        elif what == 'half': part(both(d))
        elif what == 'part': part(flatten(d)[0])
        elif what == 'ball': part([(d[0] + d[2] * math.cos(a / 20 * math.pi), d[1] + d[2] * math.sin(a / 20 * math.pi)) for a in range(40)])
        elif what == 'dot': edge = np.maximum(edge, fill(flatten(d)[0]))
        else: edge = np.maximum(edge, pen(flatten(d)[0], 1.5 if kind == 'bishop' else 1.05))
    tex = wood(n, n, seed, px=n / 1.6, **(CREAM if white else EBONY)) * light[..., None]
    e = edge[..., None] * .96
    return finish(tex * (1 - e) + np.array((26, 17, 10) if white else (13, 9, 7), 'float32') * e, solid, n, k, size)

def ebony():
    (OUT / 'ebony').mkdir(parents=True, exist_ok=True)
    for i, role in enumerate(OWN):
        for white in (True, False): turned(role, white, 40 + i).save(OUT / 'ebony' / f"{'w' if white else 'b'}{'n' if role == 'knight' else role[0]}.webp", quality=88, method=6)

def pieces(name):
    (OUT / name).mkdir(parents=True, exist_ok=True)
    css = (HERE / 'cburnett.css').read_text(encoding='utf-8')
    for i, (role, colour, data) in enumerate(re.findall(r'piece\.(\w+)\.(\w+)\s*\{\s*background-image:\s*url\([\'"]?data:image/svg\+xml;base64,([^\'")]+)', css)):
        piece(base64.b64decode(data).decode(), colour == 'white', 40 + i, SETS[name]).save(OUT / name / f"{colour[0]}{'n' if role == 'knight' else role[0]}.webp", quality=88, method=6)

one = lambda stuff, kind: lambda seed, c=134: stuff(c, c, seed, **kind)
JOBS = {
    'wood': lambda: pieces('wood'), 'ink': lambda: pieces('ink'), 'marble': lambda: pieces('marble'), 'ebony': ebony,
    'board-wood': lambda: board('wood', one(wood, MAPLE), one(wood, WALNUT), lambda h, w, s: wood(h, w, s, **FRAME), ((40, 22, 13), (214, 178, 124))),
    'board-marble': lambda: board('marble', one(marble, WHITE), one(marble, GREY), lambda h, w, s: marble(h, w, s, **VERDE), ((14, 28, 23), (196, 200, 190))),
    'board-walnut': lambda: plain('walnut', TAN, NUT), 'back-table': table,
    'board-mat': mat, 'back-green': lambda: cloth('green', (41, 66, 54)), 'back-blue': lambda: cloth('blue', (43, 53, 68)), 'back-linen': linen,
}

if __name__ == '__main__':   # all of them, or only the ones named:  python tools/art.py marble board-mat
    for job in sys.argv[1:] or JOBS: JOBS[job]()
