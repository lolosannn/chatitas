"""Genera public/models/chatita.glb (y opcionalmente un .blend) sin abrir Blender.

    pip install bpy numpy
    python blender/export_glb.py [salida.blend]
"""
import runpy
import sys
from pathlib import Path

import bpy

here = Path(__file__).resolve().parent
print(runpy.run_path(str(here / "build_chatita.py"))["result"])
if len(sys.argv) > 1:
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[1]).resolve()))
bpy.ops.export_scene.gltf(
    filepath=str(here.parent / "public/models/chatita.glb"),
    export_format="GLB", export_yup=True, export_apply=True,
)
