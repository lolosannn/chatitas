"""
Genera public/textures/<material>-{normal,detail}.webp (tileables).

- normal: relieve de la superficie.
- detail: gris que multiplica al color elegido (sombra entre hilos, poros,
  vetas del pelo), así la textura se ve con cualquier color de la paleta.

Cuero y glitter parten de normales CC0 de @pmndrs/assets (texture-src/);
tela, gamuza y malla son procedurales.

    pip install numpy pillow
    python blender/build_textures.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "public/textures"
S = 1024
rng = np.random.default_rng(7)
Y, X = np.mgrid[0:S, 0:S] / S
FY = np.fft.fftfreq(S)[:, None] * S
FX = np.fft.fftfreq(S)[None, :] * S


def noise(lo, hi, stretch=(1, 1)):
    """Ruido tileable con frecuencias entre lo y hi ciclos por tile (std = 1)."""
    f = np.hypot(FX * stretch[0], FY * stretch[1])
    band = np.exp(-((f / hi) ** 2)) * (1 - np.exp(-((f / lo) ** 2)))
    n = np.fft.ifft2(np.fft.fft2(rng.standard_normal((S, S))) * band).real
    return (n - n.mean()) / n.std()


def blur(a, sigma):
    g = np.exp(-2 * (np.pi * sigma / S) ** 2 * (FX**2 + FY**2))
    return np.fft.ifft2(np.fft.fft2(a) * g).real


def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1)          # verde hacia arriba (OpenGL)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def height_from_normal(n):
    """Integra un normal map (Poisson en Fourier) para recuperar su relieve."""
    z = np.clip(n[..., 2], 0.2, 1)
    gx, gy = -n[..., 0] / z, n[..., 1] / z
    kx, ky = 2j * np.pi * FX / S, 2j * np.pi * FY / S
    d = kx * kx + ky * ky
    d[0, 0] = 1
    h = (kx * np.fft.fft2(gx) + ky * np.fft.fft2(gy)) / d
    h[0, 0] = 0
    return np.fft.ifft2(h).real


def cavity(h, sigma):
    c = h - blur(h, sigma)
    return np.clip(c / (2.2 * c.std()), -1, 1)


def save(name, normal, detail):
    detail = np.clip(detail, 0, 1)
    Image.fromarray(((normal * 0.5 + 0.5) * 255).round().astype(np.uint8)).save(
        OUT / f"{name}-normal.webp", quality=90, method=6)
    Image.fromarray((detail * 255).round().astype(np.uint8)).convert("RGB").save(
        OUT / f"{name}-detail.webp", quality=86, method=6)
    # miniatura para el botón: un recorte iluminado, en gris, que se tiñe por CSS
    light = np.array([-0.45, 0.55, 0.7])
    lit = np.clip((normal * light).sum(-1) / light[2], 0, 1.35) * detail
    crop = S * 5 // 16
    thumb = np.clip(lit[:crop, :crop] * 0.9, 0, 1)
    Image.fromarray((thumb * 255).astype(np.uint8)).resize((192, 192), Image.LANCZOS).convert("RGB").save(
        OUT / f"{name}-thumb.webp", quality=82)
    print(name, "detalle medio", round(float(detail.mean()), 3))


def load_normal(name):
    im = Image.open(HERE / "texture-src" / name).convert("RGB").resize((S, S), Image.LANCZOS)
    n = np.asarray(im, float) / 127.5 - 1
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def canvas():
    """Lona: tejido tafetán, hilos con grosor irregular y fibras torcidas."""
    n = 26
    wobble = 0.10
    u = X * n + wobble * noise(2, 14)
    v = Y * n + wobble * noise(2, 14)
    iu, iv = np.floor(u).astype(int), np.floor(v).astype(int)
    fu, fv = u - iu - 0.5, v - iv - 0.5
    wu, wv = rng.uniform(0.86, 1.08, n), rng.uniform(0.86, 1.08, n)
    warp_r = np.sqrt(np.clip(1 - (fu / (0.5 * wu[iu % n])) ** 2, 0, 1))
    weft_r = np.sqrt(np.clip(1 - (fv / (0.5 * wv[iv % n])) ** 2, 0, 1))
    phase = np.where((iu + iv) % 2 == 0, 1.0, -1.0)
    warp = warp_r * (0.62 + 0.38 * phase * np.cos(np.pi * fv))
    weft = weft_r * (0.62 - 0.38 * phase * np.cos(np.pi * fu))
    top = warp > weft
    twist = np.where(top, np.sin(2 * np.pi * (v * 3.0 + fu * 2.2)), np.sin(2 * np.pi * (u * 3.0 + fv * 2.2)))
    h = np.maximum(warp, weft) + 0.045 * twist + 0.035 * noise(90, 260)
    h = blur(h, 1.0)
    tone = np.where(top, rng.uniform(-1, 1, n)[iu % n], rng.uniform(-1, 1, n)[iv % n])
    detail = 0.86 + 0.20 * (h - 0.82) / 0.35 + 0.035 * tone + 0.02 * noise(60, 200)
    save("canvas", normal_from_height(h, 9), np.clip(detail, 0.35, 1))


def suede():
    """Gamuza: pelo corto y zonas peinadas en distinto sentido."""
    fibre = 0.6 * noise(110, 300, (1, 0.45)) + 0.4 * noise(60, 160)
    nap = np.tanh(0.6 * noise(2, 6) + 0.45 * noise(8, 30))
    h = blur(fibre, 0.8)
    detail = 0.85 + 0.05 * nap + 0.075 * h
    save("suede", normal_from_height(h, 0.75), np.clip(detail, 0.5, 1))


def mesh():
    """Malla: agujeros en tresbolillo con borde redondeado sobre tejido fino."""
    nx, ny = 14, 16
    d = np.full((S, S), 9.0)
    for r in range(-1, ny + 1):
        cy = (r + 0.5) / ny
        gx = (X * nx - 0.5 * (r % 2)) % 1 - 0.5
        d = np.minimum(d, np.hypot(gx / nx, Y - cy) * nx)
    hole = 1 / (1 + np.exp((d - 0.27) / 0.022))
    rim = np.exp(-(((d - 0.37) / 0.07) ** 2))
    knit = np.sin(2 * np.pi * (X * nx * 7)) * np.sin(2 * np.pi * (Y * ny * 6))
    h = 0.75 + 0.22 * rim + 0.035 * knit * (1 - hole) + 0.015 * noise(60, 200) - 0.8 * hole
    h = blur(h, 1.2)
    detail = 0.93 + 0.05 * knit - 0.72 * hole + 0.03 * noise(60, 200)
    save("mesh", normal_from_height(h, 9), np.clip(blur(detail, 0.8), 0.08, 1))


def leather():
    n = load_normal("leather-normal.webp")
    h = height_from_normal(n)
    save("leather", n, 0.86 + 0.13 * cavity(h, 14) + 0.02 * noise(2, 8))


def glitter():
    n = load_normal("glitter-normal.webp")
    tilt = 1 - n[..., 2]
    save("glitter", n, 0.95 - 0.55 * np.clip(tilt * 1.6, 0, 1))


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for make in (canvas, suede, mesh, leather, glitter):
        make()
