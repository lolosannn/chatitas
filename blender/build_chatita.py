"""
Chatita / ballerina paramétrica, construida desde cero en Blender (bpy).

Se arma como un zapato real: una planta (contorno de la suela), una línea de
escote, y la capellada como superficie tendida entre ambas. Cada parte
configurable es un objeto con un único material `mat_<part_id>` (la convención
que lee src/components/configurator/ShoeCanvas.tsx).

Ejes: +X punta, +Z arriba, -Y lado interno del pie (zapato izquierdo).
Unidades: las medidas de abajo están en milímetros; la malla sale en metros.
"""
import bpy
import numpy as np

L = 250.0            # largo total
SOLE = 3.6           # espesor de la suela
HEEL = 7.0           # alto del taco
TOE_SPRING = 6.0     # cuánto se levanta la punta
N = 120              # divisiones por medio contorno (talón -> punta)
SCALE = 0.001
CENTER = np.array([L / 2, 0.0, 28.0])

# Media planta: (x, y) desde el centro del talón hasta la punta.
LATERAL = [(0, 0), (3, 14), (14, 25), (34, 30.5), (65, 31.5), (100, 33.5), (135, 39),
           (165, 42), (192, 38.5), (217, 29.5), (236, 18), (247, 5), (250, -8)]
MEDIAL = [(0, 0), (3, -14), (14, -25), (34, -29.5), (65, -27), (100, -25.5), (135, -33),
          (165, -41), (192, -41.5), (217, -36.5), (236, -28.5), (247, -18), (250, -8)]
# Medio escote: (x, y, z sobre el piso).
TOP_LATERAL = [(7, 0, 68), (9.5, 10.5, 67), (18, 17.5, 64), (35, 22, 58), (65, 26.5, 50.5),
               (98, 30, 46.5), (128, 30.5, 45), (149, 24.5, 45.5), (160, 13, 47), (163, -2, 48)]
TOP_MEDIAL = [(7, 0, 68), (9.5, -10.5, 67), (18, -17.5, 64), (35, -21.5, 58.5), (65, -25, 51.5),
              (98, -28.5, 47.5), (128, -31, 46), (149, -27, 46), (160, -16, 47), (163, -2, 48)]


# ---------- curvas ----------

def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def closed_spline(points, samples=6000):
    """Spline cúbica periódica (parámetro centrípeto) por los puntos dados."""
    p = np.asarray(points, float)
    n = len(p)
    q = np.vstack([p, p[:1]])
    h = np.linalg.norm(np.diff(q, axis=0), axis=1) ** 0.5
    A = np.zeros((n, n))
    r = np.zeros_like(p)
    for i in range(n):
        hp, hn = h[i - 1], h[i]
        A[i, i - 1] += hp
        A[i, i] += 2 * (hp + hn)
        A[i, (i + 1) % n] += hn
        r[i] = 6 * ((q[i + 1] - p[i]) / hn - (p[i] - p[i - 1]) / hp)
    m = np.linalg.solve(A, r)
    m = np.vstack([m, m[:1]])
    knots = np.concatenate([[0], np.cumsum(h)])
    t = np.linspace(0, knots[-1], samples)
    i = np.clip(np.searchsorted(knots, t, side="right") - 1, 0, n - 1)
    H = h[i][:, None]
    a = (knots[i + 1] - t)[:, None]
    b = (t - knots[i])[:, None]
    c = (m[i] * a**3 + m[i + 1] * b**3) / (6 * H)
    c += (q[i] / H - m[i] * H / 6) * a + (q[i + 1] / H - m[i + 1] * H / 6) * b
    return c, knots


def halves(lat, med):
    """Devuelve las dos mitades (talón -> punta) muestreadas densamente."""
    loop = list(lat) + list(med[-2:0:-1])
    c, knots = closed_spline(loop)
    t = np.linspace(0, knots[-1], len(c))
    k = int(np.argmin(abs(t - knots[len(lat) - 1])))
    return c[: k + 1], c[k:][::-1]


def resample(curve, f):
    """Muestrea por fracción de longitud de arco."""
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(curve, axis=0), axis=1))])
    s /= s[-1]
    return np.stack([np.interp(f, s, curve[:, k]) for k in range(curve.shape[1])], 1)


def arc_at_x(curve, x):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(curve, axis=0), axis=1))])
    return s[int(np.argmax(curve[:, 0] >= x))] / s[-1]


def pchip(xk, yk, x):
    """Interpolación monótona, para emparejar planta y escote sin pliegues."""
    xk, yk = np.asarray(xk, float), np.asarray(yk, float)
    h, d = np.diff(xk), np.diff(yk) / np.diff(xk)
    m = np.empty(len(xk))
    m[0], m[-1] = d[0], d[-1]
    w1, w2 = 2 * h[1:] + h[:-1], h[1:] + 2 * h[:-1]
    m[1:-1] = (w1 + w2) / (w1 / d[:-1] + w2 / d[1:])
    i = np.clip(np.searchsorted(xk, x, side="right") - 1, 0, len(h) - 1)
    t = (x - xk[i]) / h[i]
    return ((1 + 2 * t) * (1 - t) ** 2 * yk[i] + t * (1 - t) ** 2 * h[i] * m[i]
            + t * t * (3 - 2 * t) * yk[i + 1] + t * t * (t - 1) * h[i] * m[i + 1])


def ground(x):
    """Altura de la cara inferior de la suela: taco, enfranque, planta, punta."""
    x = np.asarray(x, float)
    return (HEEL * (1 - smoothstep(0.24 * L, 0.56 * L, x))
            + TOE_SPRING * np.clip((x - 0.70 * L) / (0.30 * L), 0, 1) ** 2)


# ---------- contornos emparejados ----------
F = np.linspace(0, 1, N + 1)
plan_half, top_half = [], []
for lat, med, side in ((LATERAL, MEDIAL, 0), (LATERAL, MEDIAL, 1)):
    plan = halves(lat, med)[side]
    top = halves(TOP_LATERAL, TOP_MEDIAL)[side]
    kx = [(14, 17), (60, 57), (110, 102), (165, 139)]   # x planta -> x escote
    g = pchip([0] + [arc_at_x(plan, a) for a, _ in kx] + [1],
              [0] + [arc_at_x(top, b) for _, b in kx] + [1], F)
    plan_half.append(resample(plan, F))
    top_half.append(resample(top, g))

# Lazo completo: talón -> lateral -> punta -> medial -> (talón)
PLAN = np.vstack([plan_half[0], plan_half[1][-2:0:-1]])
TOP = np.vstack([top_half[0], top_half[1][-2:0:-1]])
M = len(PLAN)                      # == 2 * N, el índice N es la punta


def loop_smooth(a, it):
    for _ in range(it):
        a = 0.25 * np.roll(a, 1, 0) + 0.5 * a + 0.25 * np.roll(a, -1, 0)
    return a


TOP = loop_smooth(TOP, 6)
PLAN = loop_smooth(PLAN, 3)


def outward(p):
    t = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    n = np.stack([-t[:, 1], t[:, 0]], 1)
    return n / np.linalg.norm(n, axis=1, keepdims=True)


OUT = outward(PLAN)
if (OUT * (PLAN - PLAN.mean(0))).sum() < 0:
    OUT = -OUT


# ---------- superficie de la capellada ----------
def base_surface(v):
    """v: (rows, M) en [0,1] de la suela al escote -> (rows, M, 3)."""
    p0 = np.column_stack([PLAN - 1.6 * OUT, ground(PLAN[:, 0]) + SOLE - 0.6])
    dz = (TOP[:, 2] - p0[:, 2])[:, None]
    span = TOP[:, :2] - p0[:, :2]
    p1 = p0 + np.column_stack([OUT * 3.6, np.zeros(M)]) + dz * np.array([[0, 0, 0.46]])
    p2 = np.column_stack([TOP[:, :2] - 0.52 * span, TOP[:, 2] - 0.27 * dz[:, 0]])
    v = np.asarray(v)[..., None]
    return ((1 - v) ** 3 * p0 + 3 * v * (1 - v) ** 2 * p1
            + 3 * v * v * (1 - v) * p2 + v**3 * TOP)


def surface_normal(v):
    e = 1e-3
    lo, hi = np.clip(v - e, 0, 1), np.clip(v + e, 0, 1)
    dv = base_surface(hi) - base_surface(lo)
    # derivada en u con v constante, para no mezclar el borde de los recortes
    ring_p = _ring_shift(v, 1)
    ring_m = _ring_shift(v, -1)
    du = ring_p - ring_m
    n = np.cross(du, dv)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12
    return n if NORMAL_SIGN > 0 else -n


def _ring_shift(v, k):
    """S(u+k, v): evalúa la columna vecina con el v de la columna actual."""
    return np.roll(base_surface(np.roll(v, k, axis=1)), -k, axis=1)


NORMAL_SIGN = 1
_v = np.full((1, M), 0.4)
if (surface_normal(_v)[0, :, :2] * OUT).sum() < 0:
    NORMAL_SIGN = -1


def upper(v, offset):
    return base_surface(v) + surface_normal(v) * np.asarray(offset)[..., None]


# ---------- utilidades de malla ----------
def grid_faces(rows, cols, wrap):
    f = []
    for r in range(rows - 1):
        for c in range(cols if wrap else cols - 1):
            d = (c + 1) % cols
            f.append((r * cols + c, r * cols + d, (r + 1) * cols + d, (r + 1) * cols + c))
    return f


def add_object(name, material, verts, faces, uvs=None, outward_from=None):
    verts = np.asarray(verts, float).reshape(-1, 3)
    me = bpy.data.meshes.new(name)
    me.from_pydata(((verts - CENTER) * SCALE).tolist(), [], [list(map(int, f)) for f in faces])
    if uvs is not None:
        uv = np.asarray(uvs, float).reshape(-1, 2)
        layer = me.uv_layers.new(name="UVMap")
        idx = np.empty(len(me.loops), dtype=np.int32)
        me.loops.foreach_get("vertex_index", idx)
        layer.data.foreach_set("uv", uv[idx].astype(np.float32).ravel())
    me.materials.append(material)
    me.validate()
    me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def make_material(name, rgb, rough):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    m.diffuse_color = (*rgb, 1)
    return m


def surface_uv(pts):
    """UV en decímetros de superficie: u a lo largo del contorno, v hacia arriba."""
    ref = pts[0]
    u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ref, axis=0), axis=1))])
    v = np.vstack([np.zeros((1, pts.shape[1])),
                   np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=2), axis=0)])
    return np.stack([np.broadcast_to(u, v.shape), v], -1) / 100


def unwrap_as_pattern(ob, right, up, near):
    """
    Despliega la pieza en plano como un molde de costura, para que la trama no
    se estire. 1 unidad UV = 100 mm reales. `right`/`up` son direcciones 3D
    (en la zona `near(x, y, z)`, en mm) que quedan como +U/+V.
    """
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.unwrap(method="MINIMUM_STRETCH", iterations=60, margin=0)
    bpy.ops.object.mode_set(mode="OBJECT")
    me = ob.data
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3) / SCALE + CENTER
    idx = np.empty(len(me.loops), dtype=np.int32)
    me.loops.foreach_get("vertex_index", idx)
    uv = np.empty(len(me.loops) * 2)
    layer = me.uv_layers.active.data
    layer.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    # escala real: lado UV contra lado 3D
    a, b = uv, np.roll(uv, -1, 0)
    ca, cb = co[idx], np.roll(co[idx], -1, 0)
    same = np.ones(len(idx), bool)
    same[[p.loop_start + p.loop_total - 1 for p in me.polygons]] = False
    scale = np.linalg.norm((ca - cb)[same], axis=1).sum() / np.linalg.norm((a - b)[same], axis=1).sum() / 100
    # rotación (y espejo, si hiciera falta) que mejor alinea con right/up
    sel = near(*co[idx].T)
    target = np.stack([co[idx][sel] @ np.array(right, float), co[idx][sel] @ np.array(up, float)], 1)
    src = uv[sel] - uv[sel].mean(0)
    U, _, Vt = np.linalg.svd(src.T @ (target - target.mean(0)))
    uv = (uv - uv[sel].mean(0)) @ (U @ Vt) * scale
    layer.foreach_set("uv", uv.astype(np.float32).ravel())


def add_stitches(name, material, path, normals, pitch=3.0, length=2.1, radius=0.33):
    """Hilera de puntadas (cápsulas chatas) a lo largo de una costura."""
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    at = lambda arr, t: np.array([np.interp(t, s, arr[:, k]) for k in range(3)])
    ring = np.linspace(0, 2 * np.pi, 8, endpoint=False)
    prof = [(-0.5, 0.05), (-0.42, 0.7), (-0.2, 1.0), (0.2, 1.0), (0.42, 0.7), (0.5, 0.05)]
    verts, faces = [], []
    count = int((s[-1] - 1.0) // pitch)
    for i in range(count):
        mid = (s[-1] - count * pitch) / 2 + (i + 0.5) * pitch
        a, b = at(path, mid - length / 2), at(path, mid + length / 2)
        n = at(normals, mid)
        t = (b - a) / np.linalg.norm(b - a)
        n = n - t * n.dot(t)
        n /= np.linalg.norm(n)
        side = np.cross(t, n)
        base = len(verts)
        for along, r in prof:
            # las puntas se hunden en el material, como un hilo tirante
            c = (a + b) / 2 + t * along * length + n * (0.12 * r - 0.10)
            verts += [c + radius * r * (side * np.cos(q) + n * np.sin(q)) for q in ring]
        faces += [tuple(base + v for v in f) for f in grid_faces(len(prof), len(ring), True)]
    ob = add_object(name, material, verts, faces, np.zeros((len(verts), 2)))
    ob.data.flip_normals() if ob.data.polygons[8].normal.dot(
        ob.data.polygons[8].center - sum((ob.data.vertices[j].co for j in range(len(prof) * 8)),
                                         ob.data.vertices[0].co * 0) / (len(prof) * 8)) < 0 else None
    return ob


def orient(ob, reference):
    """Da vuelta las caras si en promedio no miran hacia `reference(centro)`."""
    me = ob.data
    s = sum(p.area * p.normal.dot(reference(p.center)) for p in me.polygons)
    if s < 0:
        me.flip_normals()


def build():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for me in list(bpy.data.meshes):
        bpy.data.meshes.remove(me)

    from mathutils import Vector
    fabric = make_material("mat_upper_body", (0.045, 0.018, 0.05), 0.8)
    toe_m = make_material("mat_upper_toe_cap", (0.045, 0.018, 0.05), 0.8)
    heel_m = make_material("mat_upper_heel_counter", (0.045, 0.018, 0.05), 0.8)
    trim_m = make_material("mat_trim", (0.006, 0.006, 0.03), 0.6)
    sole_m = make_material("mat_sole_outsole", (0.55, 0.5, 0.44), 0.7)
    block_m = make_material("mat_sole_heel", (0.02, 0.018, 0.018), 0.6)
    lining_m = make_material("fixed_lining", (0.80, 0.79, 0.77), 0.85)

    radial = lambda c: Vector((0, c.y, c.z + 0.0)) if abs(c.y) + abs(c.z) > 0 else Vector((0, 0, 1))
    wrap_cols = np.r_[np.arange(M), 0]   # columna repetida: costura UV en el talón

    # Límites de los paneles: columnas de la talonera y costura de la puntera
    k = int(np.argmax(PLAN[:N, 0] > 0.235 * L))
    k2 = int(np.argmax(PLAN[::-1][:N, 0] > 0.235 * L))
    dense = np.linspace(0, 1, 400)
    S = base_surface(np.repeat(dense[:, None], M, 1))
    seam_x = 0.80 * L - 7.0 * ((S[..., 1] + 4) / 38.0) ** 2
    inside = S[..., 0] - seam_x
    toe_cols = [c for c in range(M) if inside[0, c] > 0]
    vc = np.zeros(M)
    for c in toe_cols:
        i = int(np.argmax(inside[:, c] < 0))
        a, b = inside[i - 1, c], inside[i, c]
        vc[c] = dense[i - 1] + (dense[1] - dense[0]) * a / (a - b)

    # Cuerpo
    rows = 34
    v = np.repeat(np.linspace(0, 1, rows)[:, None], M, 1)
    # debajo de los paneles se hunde, para que no asome por detrás de ellos
    sink = np.zeros_like(v)
    sink[:, np.arange(-k2 + 2, k - 1) % M] = -0.9
    sink[(v < vc - 0.06) & (vc > 0.06)] = -0.9
    body = upper(v, np.zeros_like(v))[:, wrap_cols]
    sunk = upper(v, sink)[:, wrap_cols]
    ob = add_object("Cuerpo", fabric, body, grid_faces(rows, M + 1, False), surface_uv(body))
    orient(ob, radial)
    unwrap_as_pattern(ob, (0, 1, 0), (-1, 0, 0), lambda x, y, z: x > 0.7 * L)
    ob.data.vertices.foreach_set("co", ((sunk.reshape(-1, 3) - CENTER) * SCALE).ravel())
    ob.data.update()

    # Talonera: panel superpuesto, simétrico alrededor del talón
    T = 0.8                                          # espesor de los paneles
    cols = np.arange(-k2, k + 1)
    vr = np.linspace(0, 1, rows)
    vv = np.repeat(vr[:, None], M, 1)
    pts = np.stack([base_surface(vv), surface_normal(vv)])
    P, Nn = pts[0][:, cols % M], pts[1][:, cols % M]
    P = np.concatenate([P[:, :1], P, P[:, -1:]], 1)
    Nn = np.concatenate([Nn[:, :1], Nn, Nn[:, -1:]], 1)
    off = np.full(P.shape[:2], T)
    off[:, [0, -1]] = -0.2
    heel = P + Nn * off[..., None]
    ob = add_object("Talonera", heel_m, heel, grid_faces(*heel.shape[:2], False), surface_uv(heel))
    orient(ob, radial)
    unwrap_as_pattern(ob, (0, -1, 0), (0, 0, 1), lambda x, y, z: x < 12)

    # doble costura a 2 y 4,2 mm de cada borde de la talonera
    top_row = rows - 4                               # termina antes del ribete
    step = np.linalg.norm(P[rows // 2, 2] - P[rows // 2, 1])
    for e, (c0, c1) in enumerate(((1, 2), (-2, -3))):
        for j, d in enumerate((2.0, 4.2)):
            f = d / step
            q0, q1 = (c0, c1) if f <= 1 else (c1, 2 * c1 - c0)
            f = f if f <= 1 else f - 1
            lerp = lambda A: A[1:top_row, q0] * (1 - f) + A[1:top_row, q1] * f
            add_stitches(f"Puntada_t{e}{j}", heel_m, lerp(P) + lerp(Nn) * T, lerp(Nn))

    # Puntera: recorte por una costura curva sobre la capellada
    tr = np.concatenate([np.linspace(0, 1, 30), [1.0]])
    vv = tr[:, None] * vc[None, :]
    off = np.full(vv.shape, T)
    off[-1] = -0.2
    cap = upper(vv, off)[:, toe_cols]
    # remata cada extremo en el punto exacto donde la costura toca la suela
    ends = []
    for c, prev in ((toe_cols[0], toe_cols[0] - 1), (toe_cols[-1], toe_cols[-1] + 1)):
        f = inside[0, c] / (inside[0, c] - inside[0, prev])
        q = S[0, c] * (1 - f) + S[0, prev] * f
        ends.append(np.repeat(q[None, None], cap.shape[0], 0))
    cap = np.concatenate([ends[0], cap, ends[1]], 1)
    ob = add_object("Puntera", toe_m, cap, grid_faces(*cap.shape[:2], False), surface_uv(cap))
    orient(ob, radial)
    unwrap_as_pattern(ob, (0, 1, 0), (-1, 0, 0), lambda x, y, z: x > 0)

    # doble costura paralela al borde de la puntera
    column = np.linalg.norm(np.diff(cap[:, 1:-1], axis=0), axis=2).sum(0)
    for j, d in enumerate((2.0, 4.2)):
        ok = column > d + 6
        frac = np.zeros(M)
        frac[toe_cols] = vc[toe_cols] * (1 - d / column)
        use = np.array(toe_cols)[ok]
        line = frac[None, :]
        add_stitches(f"Puntada_p{j}", toe_m, upper(line, np.full((1, M), T))[0, use],
                     surface_normal(line)[0, use])

    # Forro + plantilla (interior fijo, claro)
    v = np.repeat(np.linspace(1, 0.04, rows)[:, None], M, 1)
    lin = upper(v, np.full(v.shape, -1.5))
    floor_z = ground(lin[-1, :, 0]) + SOLE + 1.5
    low = floor_z + 0.5
    lin[..., 2] = np.maximum(lin[..., 2], low[None, :])
    ob = add_object("Forro", lining_m, lin, grid_faces(rows, M, True))
    orient(ob, lambda c: -radial(c))
    across(PLAN - 1.5 * OUT, lambda x, s: ground(x) + SOLE + 1.6 + 1.6 * s**4,
           "Plantilla", lining_m, Vector((0, 0, 1)))

    # Ribete: vivo de sección ovalada que abraza el borde del escote
    v1 = np.full((1, M), 1.0)
    nrm = surface_normal(v1)[0]
    down = base_surface(np.full((1, M), 0.97))[0] - TOP
    down /= np.linalg.norm(down, axis=1, keepdims=True)
    K = 16
    a = np.linspace(0, 2 * np.pi, K, endpoint=False)
    ca, sa = np.cos(a), np.sin(a)
    sq = lambda t, p: np.sign(t) * abs(t) ** p
    c0 = TOP - 0.7 * nrm + down * 1.3
    tube = np.stack([c0 + down * 2.7 * sq(ca[i], .8) + nrm * 2.1 * sq(sa[i], .8)
                     for i in range(K)] + [c0 + down * 2.7])
    ob = add_object("Ribete", trim_m, tube[:, wrap_cols],
                    grid_faces(K + 1, M + 1, False), surface_uv(tube[:, wrap_cols]))
    centers = [Vector(((p - CENTER) * SCALE).tolist()) for p in c0]
    s = 0
    for i, p in enumerate(ob.data.polygons):
        s += p.normal.dot(p.center - centers[(i % M)])
    if s < 0:
        ob.data.flip_normals()

    # Suela: canto redondeado + cara inferior
    prof = [(-6, SOLE), (-0.3, SOLE), (0.3, SOLE - .3), (0.6, SOLE - .9), (0.6, 1.0), (0.4, .35), (0, 0)]
    ring = []
    for o, h in prof:
        q = PLAN + OUT * o
        ring.append(np.column_stack([q, ground(PLAN[:, 0]) + h]))
    ring = np.stack(ring)
    ob = add_object("Suela", sole_m, ring, grid_faces(len(prof), M, True))
    orient(ob, lambda c: Vector((c.x * .3, c.y, 0)))
    across(PLAN, lambda x, s: ground(x), "Suela_base", sole_m, Vector((0, 0, -1)))

    # Taco: tapa baja que sigue el contorno del talón, frente apenas cóncavo
    heel_block(block_m, Vector)

    names = [o.name for o in bpy.data.objects]
    join("Talonera", ["Talonera"] + [n for n in names if n.startswith("Puntada_t")])
    join("Puntera", ["Puntera"] + [n for n in names if n.startswith("Puntada_p")])
    join("Suela", ["Suela", "Suela_base"])
    join("Forro", ["Forro", "Plantilla"])
    return [o.name for o in bpy.data.objects]


def across(loop, zfun, name, mat, up):
    """Tapa el contorno uniendo cada punto lateral con su par medial."""
    lat = loop[: N + 1]
    med = np.vstack([loop[:1], loop[:N - 1:-1]])
    C = 17
    s = np.linspace(-1, 1, C)
    g = np.stack([lat * (1 + t) / 2 + med * (1 - t) / 2 for t in s], 1)
    z = zfun(g[..., 0], np.abs(s)[None, :])
    pts = np.concatenate([g, np.broadcast_to(z, g.shape[:2])[..., None]], -1)
    ob = add_object(name, mat, pts, grid_faces(N + 1, C, False))
    orient(ob, lambda c: up)


def heel_block(mat, Vector):
    n = int(np.argmax(PLAN[:N, 0] > 0.25 * L))
    idx = np.arange(-n, n + 1) % M
    edge = PLAN[idx] - 0.4 * OUT[idx]
    a, b = edge[-1], edge[0]
    t = np.linspace(0, 1, 14)[1:-1, None]
    front = a * (1 - t) + b * t
    front[:, 0] -= 5 * np.sin(np.pi * t[:, 0])
    loop = np.vstack([edge, front])
    c = loop.mean(0)
    rings = []
    for inset, z in ((0, None), (0.6, 1.0), (0.9, 0.4), (1.6, 0.0)):
        d = loop - c
        q = c + d * (1 - inset / 30)
        zz = ground(loop[:, 0]) + 0.4 if z is None else np.full(len(q), z)
        rings.append(np.column_stack([q, zz]))
    m = len(loop)
    verts = np.vstack(rings + [np.array([[*c, 0.0]])])
    faces = grid_faces(len(rings), m, True)
    last = (len(rings) - 1) * m
    faces += [(last + i, last + (i + 1) % m, len(verts) - 1) for i in range(m)]
    ob = add_object("Taco", mat, verts, faces)
    cc = Vector((*((c - CENTER[:2]) * SCALE), (3 - CENTER[2]) * SCALE))
    orient(ob, lambda p: p - cc)
    ob.data.set_sharp_from_angle(angle=0.7)


def join(target, names):
    obs = [bpy.data.objects[n] for n in names]
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = bpy.data.objects[target]
    bpy.ops.object.join()


result = {"objects": build()}
