import glob
import math
import os
import random
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

FONT_FILES = [
    '/data/data/com.termux/files/usr/share/fonts/TTF/DejaVuSans-Bold.ttf',
    '/system/fonts/Roboto-Bold.ttf',
    '/system/fonts/Roboto-Regular.ttf',
    '/system/fonts/DroidSans-Bold.ttf',
    '/system/fonts/DroidSans.ttf',
] + sorted(glob.glob('/system/fonts/Roboto*.ttf'))


def load_font(size):
    for path in FONT_FILES:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default(size)

W = 720
OUT = 480
FPS = 20
N = 64

TIERS = {
 'madera':  dict(name='COFRE DE MADERA',  body=(150,95,45),  dark=(95,58,26),   metal=(130,130,138), glow=(255,210,120)),
 'bronce':  dict(name='COFRE DE BRONCE',  body=(176,100,48), dark=(120,66,28),  metal=(215,140,60),  glow=(255,170,100)),
 'plata':   dict(name='COFRE DE PLATA',   body=(170,178,190),dark=(105,113,128),metal=(235,240,250), glow=(220,235,255)),
 'oro':     dict(name='COFRE DE ORO',     body=(230,175,20), dark=(150,105,10), metal=(255,232,130), glow=(255,240,150)),
 'diamante':dict(name='COFRE DE DIAMANTE',body=(60,185,230), dark=(28,105,155), metal=(205,247,255), glow=(170,240,255)),
 'cosmico': dict(name='COFRE CÓSMICO',    body=(110,60,200), dark=(58,28,118),  metal=(235,195,255), glow=(210,150,255)),
}

yy, xx = np.mgrid[0:W, 0:W].astype(np.float32)

def radial(cx, cy, R, power=2.0):
    d = np.sqrt((xx-cx)**2 + (yy-cy)**2)
    return np.clip(1 - d/R, 0, 1) ** power

def ease(x):
    x = min(1, max(0, x))
    return x*x*(3-2*x)

def mix(a, b, t):
    return tuple(int(a[i]*(1-t) + b[i]*t) for i in range(3))

def make_bg(cfg):
    g = np.linspace(0, 1, W, dtype=np.float32)[:, None]
    top = np.array([12, 14, 38], np.float32)
    bot = np.array([34, 24, 64], np.float32)
    base = top[None, None, :]*(1-g[..., None]) + bot[None, None, :]*g[..., None]
    base = np.repeat(base, W, axis=1)
    vig = 1 - 0.55*np.clip(np.sqrt((xx-W/2)**2 + (yy-W/2)**2)/(W*0.75), 0, 1)**2
    base *= vig[..., None]
    tint = np.array(cfg['glow'], np.float32)
    base += (radial(W/2, 470, 330, 2.0)[..., None] * tint[None, None, :] * 0.10)
    return base

def draw_chest(layer, cfg, t):
    d = ImageDraw.Draw(layer)
    body, dark, metal = cfg['body'], cfg['dark'], cfg['metal']
    x0, x1 = 190, 530
    d.ellipse((150, 560, 570, 610), fill=(0, 0, 0, 90))
    top = 330 - 95*t
    bottom = 400 - 8*t
    inset = 24*t
    lid_col = mix(body, dark, t*0.85)
    if t <= 0.001:
        d.rounded_rectangle((x0, 330, x1, 400), radius=38, fill=body, outline=dark, width=5, corners=(True, True, False, False))
        for bx in (235, 455):
            d.rectangle((bx, 332, bx+28, 400), fill=metal)
    else:
        poly = [(x0, bottom), (x1, bottom), (x1-inset, top), (x0+inset, top)]
        d.polygon(poly, fill=lid_col, outline=dark)
        inner = [(x0+22, bottom-12), (x1-22, bottom-12), (x1-inset-18, top+14), (x0+inset+18, top+14)]
        d.polygon(inner, fill=mix(dark, (0, 0, 0), 0.35))
        for bx in (235, 455):
            d.polygon([(bx, bottom), (bx+28, bottom), (bx+28-inset*0.1, top+4), (bx-inset*0.1+2, top+4)], fill=mix(metal, dark, 0.4))
    d.rounded_rectangle((x0, 398, x1, 572), radius=16, fill=body, outline=dark, width=5)
    d.rectangle((x0+6, 404, x1-6, 418), fill=mix(body, (255, 255, 255), 0.25))
    for bx in (235, 455):
        d.rectangle((bx, 398, bx+28, 572), fill=metal, outline=dark, width=2)
    d.rounded_rectangle((330, 420, 390, 480), radius=10, fill=metal, outline=dark, width=3)
    d.ellipse((351, 439, 369, 457), fill=(30, 20, 20))
    d.rectangle((357, 452, 363, 470), fill=(30, 20, 20))
    if t > 0.001:
        d.ellipse((205, 384, 515, 428), fill=mix(dark, (0, 0, 0), 0.6), outline=dark, width=3)

def star(draw, cx, cy, r, color):
    pts = [(cx, cy-r), (cx+r*0.28, cy-r*0.28), (cx+r, cy), (cx+r*0.28, cy+r*0.28),
           (cx, cy+r), (cx-r*0.28, cy+r*0.28), (cx-r, cy), (cx-r*0.28, cy-r*0.28)]
    draw.polygon(pts, fill=color)

def render(tier, path):
    cfg = TIERS[tier]
    rng = random.Random(sum(ord(c) for c in tier))
    bg = make_bg(cfg)
    stars_bg = [(rng.randint(0, W), rng.randint(0, 330), rng.uniform(1, 2.6)) for _ in range(70)] if tier == 'cosmico' else []
    glow_c = np.array(cfg['glow'], np.float32)
    font_t = load_font(46)
    font_s = load_font(34)
    font_q = load_font(190)
    parts = []
    for _ in range(80):
        ang = math.radians(rng.uniform(-165, -15))
        sp = rng.uniform(7, 17)
        parts.append(dict(f0=rng.randint(30, 52), vx=math.cos(ang)*sp, vy=math.sin(ang)*sp,
                          x=360+rng.uniform(-60, 60), y=395, r=rng.uniform(5, 12),
                          life=rng.randint(18, 28), col=rng.choice([cfg['glow'], (255, 255, 255), cfg['metal']])))
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{OUT}x{OUT}', '-r', str(FPS),
           '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-profile:v', 'baseline', '-level', '3.0', '-crf', '27', '-preset', 'veryfast', '-movflags', '+faststart', '-an', path]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(N):
        t = ease((f-20)/11) if f >= 20 else 0.0
        inten = 0.0 if f < 20 else min(1.0, (f-20)/18)
        arr = bg.copy()
        if inten > 0:
            arr += radial(360, 400, 120 + 330*inten, 1.8)[..., None] * glow_c[None, None, :] * (0.55*inten)
        img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert('RGBA')
        ov = Image.new('RGBA', (W, W), (0, 0, 0, 0))
        od = ImageDraw.Draw(ov)
        for sx, sy, sr in stars_bg:
            a = int(120 + 120*math.sin(f*0.4 + sx))
            od.ellipse((sx-sr, sy-sr, sx+sr, sy+sr), fill=(255, 255, 255, max(30, a)))
        if f >= 22:
            k = ease((f-22)/14)
            for i in range(14):
                a0 = math.radians(i*360/14 + f*3.2)
                a1 = a0 + math.radians(9)
                p = [(360, 395), (360+900*math.cos(a0), 395+900*math.sin(a0)), (360+900*math.cos(a1), 395+900*math.sin(a1))]
                od.polygon(p, fill=tuple(cfg['glow']) + (int(46*k),))
        img = Image.alpha_composite(img, ov)
        layer = Image.new('RGBA', (W, W), (0, 0, 0, 0))
        draw_chest(layer, cfg, t)
        if f < 20:
            ang = math.sin(f*1.25) * (1.0 + f*0.28)
            layer = layer.rotate(ang, resample=Image.BICUBIC, center=(360, 572))
        img = Image.alpha_composite(img, layer)
        ov = Image.new('RGBA', (W, W), (0, 0, 0, 0))
        od = ImageDraw.Draw(ov)
        if t > 0:
            gl = radial(360, 405, 190, 1.5)
            a = (gl*255*min(1, inten*1.2)).astype(np.uint8)
            glow_img = np.zeros((W, W, 4), np.uint8)
            glow_img[..., 0], glow_img[..., 1], glow_img[..., 2], glow_img[..., 3] = int(glow_c[0]), int(glow_c[1]), int(glow_c[2]), a
            img = Image.alpha_composite(img, Image.fromarray(glow_img, 'RGBA'))
        for p in parts:
            age = f - p['f0']
            if age < 0 or age > p['life']:
                continue
            px = p['x'] + p['vx']*age
            py = p['y'] + p['vy']*age + 0.38*age*age
            al = int(255*(1 - age/p['life']))
            star(od, px, py, p['r']*(1 - 0.4*age/p['life']), tuple(p['col']) + (al,))
        if f >= 36:
            q = ease((f-36)/22)
            qa = int(255*min(1, q*1.4))
            qy = 330 - 150*q
            tw = od.textlength('?', font=font_q)
            od.text((360 - tw/2, qy - 100), '?', font=font_q, fill=(255, 255, 255, qa), stroke_width=7, stroke_fill=tuple(cfg['dark']) + (qa,))
        img = Image.alpha_composite(img, ov)
        if 52 <= f <= 56:
            fl = [150, 110, 70, 40, 20][f-52]
            img = Image.alpha_composite(img, Image.new('RGBA', (W, W), (255, 255, 255, fl)))
        d = ImageDraw.Draw(img)
        tw = d.textlength(cfg['name'], font=font_t)
        d.text((360 - tw/2, 40), cfg['name'], font=font_t, fill=(255, 255, 255), stroke_width=5, stroke_fill=(20, 12, 40))
        sub = 'Abriendo...' if f < 32 else '¡Se abrió!'
        tw = d.textlength(sub, font=font_s)
        d.text((360 - tw/2, 640), sub, font=font_s, fill=cfg['glow'], stroke_width=4, stroke_fill=(20, 12, 40))
        small = img.convert('RGB').resize((OUT, OUT), Image.LANCZOS)
        proc.stdin.write(small.tobytes())
    proc.stdin.close()
    proc.wait()


if __name__ == '__main__':
    out_dir = os.path.join('assets', 'chests')
    os.makedirs(out_dir, exist_ok=True)
    for tier in TIERS:
        target = os.path.join(out_dir, 'cofre-' + tier + '.mp4')
        print('Creando', target, flush=True)
        render(tier, target)
    print('Listo: videos en', out_dir)
