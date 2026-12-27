"""
Prepara public/textures/ a partir de materiales reales escaneados.

Por cada material:
- <m>-normal.webp  relieve.
- <m>-detail.webp  luminancia del escaneo (lineal, sin su color original), que
                   multiplica al color elegido en el configurador.
- <m>-rough.webp   variación de brillo (canal G, relativa a su promedio).
- <m>-thumb.webp   miniatura para el botón, en gris; se tiñe por CSS.

También escribe src/lib/configurator/texture-info.json con los promedios, para
que el color final en el zapato sea el elegido y no uno más oscuro.

Fuentes en texture-src/ (todas CC0): ver texture-src/README.md.

    pip install numpy pillow
    python blender/fetch_texture_sources.py
    python blender/build_textures.py
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
SRC = HERE / "texture-src"
OUT = HERE.parent / "public/textures"
INFO = HERE.parent / "src/lib/configurator/texture-info.json"
S = 1024
FY = np.fft.fftfreq(S)[:, None] * S
FX = np.fft.fftfreq(S)[None, :] * S


def read(name):
    im = Image.open(SRC / name).convert("RGB")
    if im.size != (S, S):
        im = im.resize((S, S), Image.LANCZOS)
    return np.asarray(im, float) / 255


def read_normal(name, gain):
    n = read(name) * 2 - 1
    # sin inclinación general: el promedio tiene que mirar derecho hacia afuera
    n[..., :2] = (n[..., :2] - n[..., :2].mean((0, 1))) * gain
    n[..., 2] = np.clip(n[..., 2], 0.15, 1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def blur(a, sigma):
    g = np.exp(-2 * (np.pi * sigma / S) ** 2 * (FX**2 + FY**2))
    return np.fft.ifft2(np.fft.fft2(a) * g).real


def cavity(n, sigma):
    """Hendiduras oscuras y crestas claras, integrando el normal map (Poisson)."""
    gx, gy = -n[..., 0] / n[..., 2], n[..., 1] / n[..., 2]
    kx, ky = 2j * np.pi * FX / S, 2j * np.pi * FY / S
    d = kx * kx + ky * ky
    d[0, 0] = 1
    h = np.fft.ifft2((kx * np.fft.fft2(gx) + ky * np.fft.fft2(gy)) / d).real
    c = h - blur(h, sigma)
    return np.clip(c / (2.2 * c.std()), -1, 1)


def luminance(name, contrast):
    c = read(name)
    lin = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    y = lin @ [0.2126, 0.7152, 0.0722]
    y = y / blur(y, 180)                      # saca manchas grandes, que delatan la repetición
    return np.clip(y, 0.05, None) ** contrast


def save(path, a, quality):
    a = (np.clip(a, 0, 1) * 255).round().astype(np.uint8)
    Image.fromarray(a).convert("RGB").save(OUT / path, quality=quality, method=6)


def export(name, normal, detail, rough=None):
    detail = np.clip(detail / np.percentile(detail, 99.5), 0, 1)
    save(f"{name}-normal.webp", normal * 0.5 + 0.5, 90)
    save(f"{name}-detail.webp", detail, 86)
    if rough is not None:
        save(f"{name}-rough.webp", np.clip(rough / rough.mean() * 0.7, 0, 1), 84)
    light = np.array([-0.5, 0.5, 0.7])
    lit = np.clip((normal * light).sum(-1) / light[2], 0, 1.4) * detail / detail.mean() * 0.8
    crop = S * 3 // 8
    thumb = Image.fromarray((np.clip(lit[:crop, :crop], 0, 1) * 255).astype(np.uint8))
    thumb.resize((224, 224), Image.LANCZOS).convert("RGB").save(OUT / f"{name}-thumb.webp", quality=84)
    return {"meanDetail": round(float(detail.mean()), 3), "hasRoughness": rough is not None}


def scanned(name, normal_gain, contrast, cavity_amount=0.0):
    n = read_normal(f"{name}-nor.jpg", normal_gain)
    detail = luminance(f"{name}-diff.jpg", contrast)
    if cavity_amount:
        detail = detail * (1 + cavity_amount * cavity(n, 10))
    return export(name, n, detail, read(f"{name}-rough.jpg")[..., 1])


def glitter():
    n = np.asarray(Image.open(SRC / "glitter-normal.webp").convert("RGB").resize((S, S), Image.LANCZOS), float)
    n = n / 127.5 - 1
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return export("glitter", n, 0.95 - 0.55 * np.clip((1 - n[..., 2]) * 1.6, 0, 1))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    info = {
        "canvas": scanned("canvas", 1.3, 0.75),
        "leather": scanned("leather", 1.6, 1.0, 0.10),
        "suede": scanned("suede", 1.2, 0.9),
        "mesh": scanned("mesh", 1.6, 0.8, 0.15),
        # el escaneo tiene las hendiduras claras: se usa solo su relieve
        "croco": scanned("croco", 0.8, 0.0, 0.28),
        "satin": scanned("satin", 1.5, 1.0),
        "glitter": glitter(),
    }
    INFO.write_text(json.dumps(info, indent=2) + "\n")
    print(json.dumps(info))
