"""Baja a blender/texture-src/ los escaneos CC0 que usa build_textures.py."""
import io
import json
import urllib.request
import zipfile
from pathlib import Path

OUT = Path(__file__).resolve().parent / "texture-src"
AMBIENTCG = {"canvas": "Fabric030", "leather": "Leather037", "mesh": "Fabric061", "croco": "Leather008"}
POLYHAVEN = {"suede": "velour_velvet", "satin": "crepe_satin"}


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": "texture-fetch/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


for name, asset in AMBIENTCG.items():
    with zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={asset}_1K-JPG.zip"))) as z:
        for suffix, kind in (("_Color.jpg", "diff"), ("_NormalGL.jpg", "nor"), ("_Roughness.jpg", "rough")):
            member = next(m for m in z.namelist() if m.endswith(suffix))
            (OUT / f"{name}-{kind}.jpg").write_bytes(z.read(member))
for name, asset in POLYHAVEN.items():
    files = json.loads(get(f"https://api.polyhaven.com/files/{asset}"))
    for key, kind in (("Diffuse", "diff"), ("nor_gl", "nor"), ("Rough", "rough")):
        (OUT / f"{name}-{kind}.jpg").write_bytes(get(files[key]["1k"]["jpg"]["url"]))
print("listo:", len(list(OUT.glob("*.jpg"))), "archivos")
