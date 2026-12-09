import glob
import io
import json
import math
import os
import random
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 640, 880
ART_DIR = os.path.join('tools', 'art')
OUT_DIR = os.path.join('data', 'pets')
UA = 'AstraBot/0.1 (https://github.com/RGB1273/AstraBot)'
CLASSIC = 'https://image.pollinations.ai/prompt/'
KEYED = 'https://gen.pollinations.ai/image/'
API_KEY = os.environ.get('POLLINATIONS_KEY', '').strip()
GAP = 8 if API_KEY else 50
RETRY_WAIT = 70

FONT_FILES = [
    '/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
    '/system/fonts/Roboto-Bold.ttf',
    '/system/fonts/Roboto-Regular.ttf',
    '/system/fonts/DroidSans-Bold.ttf',
    '/system/fonts/DroidSans.ttf',
] + sorted(glob.glob('/system/fonts/Roboto*.ttf'))

PALETTE = {
    'comun': ((214, 226, 244), (160, 184, 220), (96, 128, 184), 'soft blue'),
    'poco': ((205, 242, 214), (126, 206, 156), (46, 160, 96), 'soft mint green'),
    'rara': ((196, 222, 255), (110, 160, 244), (46, 100, 220), 'sky blue'),
    'epica': ((232, 202, 255), (160, 112, 236), (126, 58, 206), 'lavender purple'),
    'legendaria': ((255, 240, 176), (255, 190, 84), (222, 142, 18), 'warm golden yellow'),
    'mitica': ((255, 204, 184), (240, 104, 104), (196, 36, 52), 'coral red'),
    'divina': ((255, 214, 240), (170, 206, 255), (232, 108, 190), 'pink and pastel rainbow'),
}
FLAVOR = {
    'comun': '',
    'poco': '',
    'rara': 'subtle sparkles',
    'epica': 'magical sparkles',
    'legendaria': 'golden glow, sparkles, majestic',
    'mitica': 'powerful glowing aura, sparkles, majestic',
    'divina': 'divine holy glow, halo, rainbow sparkles, majestic',
}
RAINBOW = [(255, 92, 120), (255, 168, 64), (255, 220, 72), (96, 214, 120), (82, 170, 255), (170, 110, 255)]


def load_font(size):
    for path in FONT_FILES:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default(size)


def english_name(pet):
    text = pet.get('en') or pet['name']
    return text.replace('(', ' ').replace(')', ' ').replace('  ', ' ').strip().lower()


def build_prompt(pet):
    color = PALETTE[pet['rarity']][3]
    parts = [
        'cute chibi anime style ' + english_name(pet),
        'kawaii mascot character, full body, big sparkling eyes, soft pastel colors',
        'clean lineart, glossy cel shading, simple ' + color + ' gradient background, no text',
    ]
    if FLAVOR[pet['rarity']]:
        parts.append(FLAVOR[pet['rarity']])
    return ', '.join(parts)


def request_art(pet):
    prompt = build_prompt(pet)
    seed = 1000 + pet['number']
    quoted = urllib.parse.quote(prompt, safe='')
    headers = {'User-Agent': UA}
    if API_KEY:
        url = KEYED + quoted + '?model=flux&width=768&height=768&seed=%d' % seed
        headers['Authorization'] = 'Bearer ' + API_KEY
    else:
        url = CLASSIC + quoted + '?width=768&height=768&seed=%d' % seed
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=120) as res:
        kind = res.headers.get('Content-Type', '')
        data = res.read()
    if not kind.startswith('image/'):
        raise ValueError('respuesta que no es imagen: ' + kind)
    return data


def download_art(pet):
    for attempt in range(1, 6):
        try:
            data = request_art(pet)
            Image.open(io.BytesIO(data)).verify()
            return data
        except urllib.error.HTTPError as err:
            print('   intento %d: el servicio respondio %s' % (attempt, err.code), flush=True)
            if err.code in (401, 402, 403) and attempt >= 3:
                print('   El servicio pide clave o bloqueo tu conexion. Mira las notas del mensaje.', flush=True)
                return None
        except Exception as err:
            print('   intento %d: %s' % (attempt, err), flush=True)
        time.sleep(RETRY_WAIT)
    return None


def find_art(pet):
    for ext in ('jpg', 'jpeg', 'png', 'webp'):
        path = os.path.join(ART_DIR, pet['id'] + '.' + ext)
        if os.path.exists(path):
            return Image.open(path).convert('RGB')
    return None


def prepare_art(art, size=520):
    w, h = art.size
    cut = int(min(w, h) * 0.06)
    art = art.crop((cut, cut, w - cut, h - cut))
    w, h = art.size
    side = min(w, h)
    left, top = (w - side) // 2, (h - side) // 2
    art = art.crop((left, top, left + side, top + side))
    return art.resize((size, size), Image.LANCZOS)


def darker(color, k):
    return tuple(int(c * k) for c in color)


def star5(draw, cx, cy, r, fill, outline):
    pts = []
    for i in range(10):
        ang = -math.pi / 2 + i * math.pi / 5
        rad = r if i % 2 == 0 else r * 0.45
        pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    draw.polygon(pts, fill=fill, outline=outline)


def sparkle(draw, cx, cy, r, color):
    pts = [(cx, cy - r), (cx + r * 0.25, cy - r * 0.25), (cx + r, cy), (cx + r * 0.25, cy + r * 0.25),
           (cx, cy + r), (cx - r * 0.25, cy + r * 0.25), (cx - r, cy), (cx - r * 0.25, cy - r * 0.25)]
    draw.polygon(pts, fill=color)


def fit_font(draw, text, max_w, start, minimum):
    size = start
    while size > minimum:
        font = load_font(size)
        box = draw.textbbox((0, 0), text, font=font, stroke_width=2)
        if box[2] - box[0] <= max_w:
            return font
        size -= 2
    return load_font(minimum)


def centered(draw, text, cx, y, font, fill, stroke=0, stroke_fill=None):
    box = draw.textbbox((0, 0), text, font=font, stroke_width=stroke)
    w = box[2] - box[0]
    draw.text((cx - w / 2 - box[0], y - box[1]), text, font=font, fill=fill, stroke_width=stroke, stroke_fill=stroke_fill)
    return w


def render_card(pet, art):
    top, bottom, accent, _ = PALETTE[pet['rarity']]
    order = pet['order']
    rng = random.Random(pet['id'])
    gold = (255, 208, 64)

    g = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    base = np.array(top, np.float32)[None, None, :] * (1 - g) + np.array(bottom, np.float32)[None, None, :] * g
    base = np.repeat(base, W, axis=1)
    card = Image.fromarray(base.astype(np.uint8), 'RGB').convert('RGBA')

    bok = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bok)
    for _ in range(26):
        r = rng.randint(10, 46)
        x, y = rng.randint(0, W), rng.randint(0, 640)
        bd.ellipse((x - r, y - r, x + r, y + r), fill=(255, 255, 255, rng.randint(26, 60)))
    card = Image.alpha_composite(card, bok)

    x0, y0, size = 60, 100, 520
    if order >= 4:
        halo = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(halo).rounded_rectangle((x0 - 8, y0 - 8, x0 + size + 8, y0 + size + 8), radius=52, fill=gold + (200,))
        card = Image.alpha_composite(card, halo.filter(ImageFilter.GaussianBlur(14)))

    shadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((x0, y0 + 10, x0 + size, y0 + size + 10), radius=44, fill=(0, 0, 0, 90))
    card = Image.alpha_composite(card, shadow.filter(ImageFilter.GaussianBlur(9)))

    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=40, fill=255)
    card.paste(art.convert('RGBA'), (x0, y0), mask)

    d = ImageDraw.Draw(card)
    d.rounded_rectangle((x0 - 5, y0 - 5, x0 + size + 4, y0 + size + 4), radius=46, outline=(255, 255, 255), width=8)
    d.rounded_rectangle((x0 - 9, y0 - 9, x0 + size + 8, y0 + size + 8), radius=50, outline=accent, width=4)

    over = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(over)
    for _ in range(6 + order * 4):
        if rng.random() < 0.5:
            sx = rng.choice([rng.randint(18, x0 - 14), rng.randint(x0 + size + 14, W - 18)])
            sy = rng.randint(80, 640)
        else:
            sx = rng.randint(x0, x0 + size)
            sy = rng.choice([rng.randint(70, y0 - 8), rng.randint(y0 + size - 30, y0 + size + 6)])
        sparkle(od, sx, sy, rng.randint(7, 17), (255, 255, 255, rng.randint(170, 240)))
    card = Image.alpha_composite(card, over)

    d = ImageDraw.Draw(card)
    if order == 6:
        for i, col in enumerate(RAINBOW):
            d.rounded_rectangle((6 + i * 3, 6 + i * 3, W - 7 - i * 3, H - 7 - i * 3), radius=46 - i * 2, outline=col, width=3)
    else:
        d.rounded_rectangle((8, 8, W - 9, H - 9), radius=46, outline=accent, width=12)
        d.rounded_rectangle((24, 24, W - 25, H - 25), radius=36, outline=(255, 255, 255), width=3)

    stars = order + 1
    spacing = 46
    sx0 = W / 2 - (stars - 1) * spacing / 2
    for i in range(stars):
        star5(d, sx0 + i * spacing, 62, 20, gold, (150, 96, 0))
    d.text((44, 40), '#%03d' % pet['number'], font=load_font(26), fill=darker(accent, 0.7))

    panel = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(panel).rounded_rectangle((38, 642, W - 39, 858), radius=34, fill=(255, 255, 255, 240), outline=accent, width=5)
    card = Image.alpha_composite(card, panel)
    d = ImageDraw.Draw(card)

    font = fit_font(d, pet['name'], 500, 54, 28)
    centered(d, pet['name'], W / 2, 654, font, darker(accent, 0.55), stroke=1, stroke_fill=darker(accent, 0.55))

    label = pet['rarityName'].upper()
    pill_font = load_font(24)
    box = d.textbbox((0, 0), label, font=pill_font)
    pw = box[2] - box[0] + 52
    d.rounded_rectangle((W / 2 - pw / 2, 716, W / 2 + pw / 2, 758), radius=21, fill=accent)
    centered(d, label, W / 2, 722, pill_font, (255, 255, 255))

    d.line((W / 2, 772, W / 2, 846), fill=(205, 205, 215), width=3)
    cap = load_font(20)
    centered(d, 'VALOR', W / 2 - 138, 772, cap, (130, 130, 145))
    centered(d, 'BOOST', W / 2 + 138, 772, cap, (130, 130, 145))
    vfont = fit_font(d, pet['price'], 250, 38, 22)
    centered(d, pet['price'], W / 2 - 138, 800, vfont, (60, 60, 80))
    boost = '+' + ('%g' % pet['boost']).replace('.', ',') + '%'
    bfont = fit_font(d, boost, 250, 42, 22)
    centered(d, boost, W / 2 + 138, 798, bfont, (36, 150, 84))
    return card.convert('RGB')


def main(argv):
    download = '--no-download' not in argv
    ids = [a for a in argv if not a.startswith('--')]
    path = os.path.join('tools', 'pets.json')
    if not os.path.exists(path):
        print('Falta tools/pets.json. Ejecuta primero: node tools/export-pets.mjs')
        return 1
    with open(path, encoding='utf-8') as fh:
        pets = json.load(fh)
    if ids:
        pets = [p for p in pets if p['id'] in set(ids)]
    os.makedirs(ART_DIR, exist_ok=True)
    os.makedirs(OUT_DIR, exist_ok=True)
    missing = []
    last_request = 0.0
    for i, pet in enumerate(pets, 1):
        art = find_art(pet)
        if art is None and download:
            wait = last_request + GAP - time.time()
            if wait > 0:
                time.sleep(wait)
            print('[%d/%d] %s: creando dibujo...' % (i, len(pets), pet['name']), flush=True)
            data = download_art(pet)
            last_request = time.time()
            if data:
                with open(os.path.join(ART_DIR, pet['id'] + '.jpg'), 'wb') as fh:
                    fh.write(data)
                art = find_art(pet)
        if art is None:
            missing.append(pet['name'])
            print('[%d/%d] %s: SIN DIBUJO' % (i, len(pets), pet['name']), flush=True)
            continue
        card = render_card(pet, prepare_art(art))
        card.save(os.path.join(OUT_DIR, pet['id'] + '.jpg'), quality=92)
        print('[%d/%d] %s: tarjeta lista' % (i, len(pets), pet['name']), flush=True)
    print('Terminado.')
    if missing:
        print('Sin dibujo (%d): %s' % (len(missing), ', '.join(missing)))
        print('Vuelve a ejecutar el mismo comando: continua donde quedo.')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
