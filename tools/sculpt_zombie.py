"""Sculpte le zombie de Lensfire (champ de distance -> maillage -> squelette -> GLB).
Œuvre originale du projet, sous la licence du dépôt (MIT). Régénérer :
  pip install numpy scipy scikit-image fast-simplification
  python3 tools/sculpt_zombie.py assets/models/zombie/zombie.glb
Repère : mètres, y vers le haut, le zombie regarde +z, x+ = son côté gauche.
"""
import json, struct, sys
import numpy as np
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
import fast_simplification

V = np.array
# ---------- Squelette ----------
BONES = [('hips', None, (0, .95, 0)), ('spine', 'hips', (0, 1.10, -.005)), ('chest', 'spine', (0, 1.27, -.01)), ('neck', 'chest', (0, 1.47, -.005)), ('head', 'neck', (0, 1.56, .02))]
for s, k in (('L', 1), ('R', -1)):
    BONES += [(f'arm{s}', 'chest', (k*.185, 1.415, -.01)), (f'fore{s}', f'arm{s}', (k*.315, 1.165, -.015)), (f'hand{s}', f'fore{s}', (k*.42, .945, .015)),
              (f'leg{s}', 'hips', (k*.095, .90, 0)), (f'shin{s}', f'leg{s}', (k*.115, .50, .012)), (f'foot{s}', f'shin{s}', (k*.125, .095, -.012))]
POS = {n: V(p, float) for n, _, p in BONES}
IDX = {n: i for i, (n, _, _) in enumerate(BONES)}

# ---------- Briques SDF ----------
def ln(p, axis=-1): return np.sqrt((p*p).sum(axis))
def cone(p, a, b, ra, rb, flat=(1, 1, 1)):
    a, b, f = V(a, float), V(b, float), V(flat, float)
    ab = b-a; t = np.clip(((p-a)@ab)/(ab@ab), 0, 1)
    return ln((p-a-t[..., None]*ab)/f) - (ra+(rb-ra)*t)
def ell(p, c, r):
    r = V(r, float); q = (p-V(c, float))/r; k = ln(q); return (k-1)*r.min()
def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b+(a-b)*h-k*h*(1-h)
def smax(a, b, k): return -smin(-a, -b, k)
def noise(p, f, seed=0):
    rng = np.random.default_rng(seed); g = rng.random((24, 24, 24)); q = p*f+100
    return map_coordinates(g, np.moveaxis(q, -1, 0), order=1, mode='grid-wrap')*2-1
def fbm(p, f, seed=0): return noise(p, f, seed)*.6+noise(p, f*2.1, seed+1)*.3+noise(p, f*4.3, seed+2)*.15

SKIN, SHIRT, PANTS, SHOE, EYE, MOUTH, TOOTH, HAIR, WOUND = range(9)

def head_sdf(p):
    parts = {}
    m = V([1, 1, 1]); q = p.copy(); q[..., 0] = np.abs(q[..., 0])   # symétrie
    d = ell(p, (0, 1.695, -.005), (.078, .092, .096))                # crâne
    d = smin(d, ell(p, (0, 1.635, .045), (.057, .068, .052)), .035)  # face
    d = smin(d, cone(q, (.046, 1.645, .062), (.063, 1.64, .015), .014, .012), .022)  # pommettes saillantes
    d = smin(d, cone(q, (.0, 1.677, .09), (.047, 1.68, .067), .0125, .012), .014)    # arcade
    # mâchoire ouverte, de travers
    jaw = cone(q, (.052, 1.612, .005), (.02, 1.548, .072), .017, .017); jaw = smin(jaw, ell(p, (.004, 1.547, .075), (.027, .017, .019)), .02)
    d = smin(d, jaw, .018)
    d = smax(d, -ell(p, (.003, 1.588, .092), (.026, .024, .045)), .010)              # bouche
    d = smax(d, -ell(q, (.031, 1.657, .092), (.0185, .0145, .024)), .011)            # orbites
    d = smax(d, -ell(q, (.05, 1.605, .06), (.017, .028, .022)), .022)                # joues creuses
    nose = cone(p, (0, 1.672, .093), (0, 1.632, .112), .007, .0115); nose = smax(nose, -ell(q, (.007, 1.62, .115), (.005, .006, .008)), .003)
    d = smin(d, nose, .010)
    ear = ell(q, (.08, 1.655, -.008), (.010, .030, .019)); ear = smax(ear, -ell(q, (.09, 1.657, -.002), (.008, .019, .011)), .005)
    d = smin(d, ear, .007)
    neck = cone(p, (0, 1.44, -.02), (0, 1.62, -.012), .053, .049)
    for k in (1, -1): neck = smin(neck, cone(p, (k*.018, 1.45, .032), (k*.05, 1.60, -.005), .010, .012), .012)  # tendons
    d = smin(d, neck, .022)
    d = d + fbm(p, 34, 3)*.0016 + np.clip(noise(p, 60, 9)-.45, 0, 1)*.004
    parts[SKIN] = d
    parts[EYE] = ell(q, (.031, 1.657, .0745), (.0118, .0118, .0118))
    th = np.full(p.shape[:-1], 9.)
    for i, x in enumerate((-.017, -.009, -.001, .007, .015)):
        th = np.minimum(th, cone(p, (x, 1.612, .088-abs(x)*.5), (x, 1.6005-.002*(i % 2), .090-abs(x)*.5), .0044, .003))
        if i != 3: th = np.minimum(th, cone(p, (x, 1.560, .083-abs(x)*.5), (x, 1.573, .085-abs(x)*.5), .0042, .003))
    parts[TOOTH] = th
    hair = ell(p, (0, 1.703, -.013), (.082, .093, .097)) - .001 + fbm(p*V([1, .35, 1]), 45, 5)*.0055
    hair = smax(hair, -(p[..., 1]-1.665+(p[..., 2])*-.75+fbm(p, 20, 6)*.02), .004)     # ligne d'implantation
    hair = smax(hair, -(fbm(p, 12, 7)+.33)*.05, .004)                                  # plaques chauves
    parts[HAIR] = hair
    return parts

def body_sdf(p):
    parts = {}; q = p.copy(); q[..., 0] = np.abs(q[..., 0])
    f = (1, 1, .68)
    trunk = cone(p, (0, 1.06, -.005), (0, 1.33, -.008), .125, .160, f)
    trunk = smin(trunk, cone(q, (.05, 1.405, -.02), (.165, 1.405, -.012), .066, .058), .05)
    trunk = smin(trunk, ell(p, (0, 1.40, -.055), (.13, .11, .06)), .05)                # dos voûté
    trunk = smin(trunk, cone(p, (0, 1.40, -.01), (0, 1.49, -.012), .075, .056), .03)
    # membres, côté gauche (symétrique)
    A, F, H = POS['armL'], POS['foreL'], POS['handL']
    upper = cone(q, A, F, .054, .040); fore = smin(cone(q, F, F+(H-F)*.35, .037, .041), cone(q, F+(H-F)*.35, H, .041, .024), .015)
    ax = (H-F)/np.linalg.norm(H-F); side = V([0., 0, 1.]); side -= ax*(side@ax); side /= np.linalg.norm(side); up = np.cross(side, ax)
    palm = cone(q, H+ax*.012, H+ax*.062, .024, .030, (1, 1, 1)); palm = smin(palm, cone(q, H+ax*.05-side*.022, H+ax*.066+side*.024, .0155, .0155), .012)
    hand = palm
    for i, o in enumerate((-.030, -.010, .010, .029)):                                 # doigts crochus
        b = H+ax*.075+side*o; L = (.030, .036, .035, .027)[i]; m1 = b+ax*L-up*.008; m2 = m1+ax*L*.55-up*.024; m3 = m2-ax*L*.10-up*.022
        fg = smin(smin(cone(q, b, m1, .0095, .0085), cone(q, m1, m2, .0088, .0075), .003), cone(q, m2, m3, .0072, .0042), .003); hand = smin(hand, fg, .007)
    t0 = H+ax*.03+side*.026; t1 = t0+ax*.028+side*.026-up*.010; hand = smin(hand, smin(cone(q, t0, t1, .012, .0095), cone(q, t1, t1+ax*.026-up*.016, .009, .005), .004), .01)
    arms = smin(smin(upper, fore, .018), hand, .012)
    side_s = np.sign(p[..., 0])
    n1 = fbm(p, 9, 11)
    # chemise : coque plissée, ourlet et manches déchirés, trou sur le flanc
    fold = (np.sin((p[..., 1]*46+p[..., 0]*14+n1*5))*.0045+fbm(p, 18, 12)*.0060)
    shirt = np.minimum(smin(trunk-.010, upper-.011, .035), 9) + fold
    alen = ((q-A)@(F-A))/((F-A)@(F-A)); cut = np.where(side_s > 0, 1.02, .62)+n1*.20
    onarm = q[..., 0] > .20
    shirt = np.where(onarm, smax(shirt, (alen-cut)*.25, .004), shirt)
    shirt = smax(shirt, (.915+n1*.060+np.abs(np.sin(p[..., 0]*31))*.03)-p[..., 1], .004)
    shirt = smax(shirt, p[..., 1]-(1.485-np.clip(p[..., 2], 0, 1)*.75), .006)          # col
    hole = ell(p, (-.105, 1.19, .085), (.055, .060, .07))+n1*.018; shirt = smax(shirt, -hole, .004)
    skirt = cone(p, (0, .93, -.002), (0, 1.12, -.005), .166, .132, (1, 1, .72)) + fold*1.3
    skirt = smax(skirt, (.905+n1*.06+np.abs(np.sin(p[..., 0]*31+p[..., 2]*20))*.035)-p[..., 1], .004); skirt = smax(skirt, p[..., 1]-1.13, .01); skirt = smax(skirt, -hole, .004)
    shirt = smin(shirt, skirt, .02)
    body = smin(trunk, arms, .030)
    wound = ell(p, (-.105, 1.19, .080), (.040, .045, .035)); body = smax(body, -wound, .012)
    for k in range(3): body = np.minimum(body, smax(cone(p, (-.14, 1.165+k*.026, .055), (-.075, 1.155+k*.026, .088), .0055, .0055), wound, .003))  # côtes
    body = body+fbm(p, 26, 15)*.0016
    # pantalon et chaussures
    Lg, Sh, Ft = POS['legL'], POS['shinL'], POS['footL']
    pel = ell(p, (0, .955, -.008), (.148, .10, .105)); thigh = cone(q, Lg+V([.004, .02, 0]), Sh, .082, .055); calf = smin(cone(q, Sh, Sh+V([.005, -.12, -.022]), .052, .055), cone(q, Sh+V([.005, -.12, -.022]), Ft+V([0, .02, 0]), .055, .047), .02)
    fold2 = np.sin(p[..., 1]*70+n1*7+p[..., 2]*20)*.0030*np.clip(1.2-np.abs(p[..., 1]-.48)*5, .25, 1)+fbm(p, 16, 21)*.004
    legs = smin(smin(pel, thigh, .035), calf, .02)+fold2
    hem = np.where(side_s > 0, .135, .26)+n1*.05; pants = smax(legs, hem-p[..., 1], .004)
    knee = ell(p, (-.115, .505, .075), (.036, .038, .05))+n1*.012; pants = smax(pants, -knee, .003)
    shin = smin(cone(q, Sh, Ft, .042, .030), cone(q, Sh, Sh+V([0, -.14, -.018]), .040, .045), .02)
    shoe = smin(cone(q, Ft+V([0, -.030, -.028]), Ft+V([.012, -.052, .125]), .043, .036, (1, .9, 1)), cone(q, Ft+V([0, .03, 0]), Ft+V([0, -.03, 0]), .042, .044), .02)
    shoe = smax(shoe, .004-p[..., 1], .004)
    parts[SKIN] = np.minimum(body, shin); parts[SHIRT] = shirt; parts[PANTS] = pants; parts[SHOE] = shoe
    return parts

# ---------- Maillage ----------
def mesh(fn, lo, hi, h, tris):
    ax = [np.arange(a, b, h) for a, b in zip(lo, hi)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).astype(np.float32)
    parts = fn(G); d = np.min(np.stack(list(parts.values())), 0)
    v, f, _, _ = marching_cubes(d, 0, spacing=(h,)*3); v = v+V(lo)
    # garde la plus grande coque et les morceaux visibles
    v2, f2 = fast_simplification.simplify(v.astype(np.float32), f[:, ::-1].astype(np.int32), target_count=tris, agg=4)
    e = h*.5; g = np.zeros_like(v2)
    def dist(x): return np.min(np.stack(list(fn(x[None].astype(np.float32)).values())), 0)[0]
    for i in range(3): o = np.zeros(3); o[i] = e*1.6; g[:, i] = dist(v2+o)-dist(v2-o)
    n = g/np.maximum(np.linalg.norm(g, axis=1), 1e-9)[:, None]
    a, b, c = v2[f2[:, 0]], v2[f2[:, 1]], v2[f2[:, 2]]; fn_ = np.cross(b-a, c-a)
    if (fn_*n[f2[:, 0]]).sum() < 0: f2 = f2[:, ::-1]
    # occlusion ambiante par échantillonnage du champ
    ao = np.zeros(len(v2))
    for s, w in ((.012, .9), (.03, .8), (.07, .6), (.13, .35)): ao += w*np.clip((s-dist(v2+n*s))/s, 0, 1)
    ao = np.clip(1-ao*.55, .12, 1)
    P = fn(v2[None].astype(np.float32)); keys = list(P); reg = V(keys)[np.argmin(np.stack([P[k][0] for k in keys]), 0)]
    # une matière par triangle : les sommets des frontières sont dédoublés (bords nets)
    C = fn(v2[f2].mean(1)[None].astype(np.float32)); fr = V(keys)[np.argmin(np.stack([C[k][0] for k in keys]), 0)]
    key = f2.astype(np.int64)*16+fr[:, None]; u, inv = np.unique(key.reshape(-1), return_inverse=True); vi = u//16
    return v2[vi], n[vi], inv.reshape(-1, 3), ao[vi], u % 16

def paint(v, n, ao, reg):
    c = np.ones((len(v), 3)); m = fbm(v, 14, 31); fine = fbm(v, 48, 32)
    def put(k, col, var): s = reg == k; c[s] = V(col)*(1+var*(m[s]*.7+fine[s]*.5))[:, None]
    put(SKIN, (.33, .36, .27), .34); put(SHIRT, (.62, .62, .62), .35); put(PANTS, (.60, .60, .60), .32); put(SHOE, (.075, .06, .05), .4)
    put(EYE, (.86, .83, .62), .05); put(TOOTH, (.62, .55, .36), .2); put(HAIR, (.055, .045, .038), .5)
    y, z, x = v[:, 1], v[:, 2], v[:, 0]; sk = reg == SKIN
    def blend(mask, col): 
        k = np.clip(mask, 0, 1)[:, None]; c[:] = c*(1-k)+V(col)*k
    veins = np.clip(1-np.abs(noise(v, 22, 41))*7, 0, 1)*np.clip(noise(v, 7, 42)+.2, 0, 1); blend(veins*sk*.45, (.20, .17, .24))
    blend(np.clip(m-.35, 0, 1)*2*sk, (.27, .22, .17))                                   # taches de pourriture
    h = (y > 1.5)*sk
    q = np.abs(x); blend(h*np.clip(1.25-np.sqrt(((q-.031)/.026)**2+((y-1.655)/.021)**2+((z-.075)/.05)**2), 0, 1)*1.5, (.075, .035, .04))   # cernes
    mouth = np.sqrt((x/.032)**2+((y-1.586)/.034)**2+((z-.085)/.045)**2); blend(h*np.clip(1.5-mouth, 0, 1)*1.5, (.13, .012, .012))
    blend(h*(z > .03)*(y < 1.57)*np.clip(noise(v*V([1, .22, 1]), 60, 51)+.25, 0, 1)*1.2, (.16, .010, .010))                              # sang au menton
    blood = np.clip(fbm(v*V([1, .5, 1]), 11, 61)*1.6-.35+np.clip(1-np.sqrt((x/.12)**2+((y-1.36)/.17)**2), 0, 1)*(z > 0)*1.1, 0, 1)
    blend(blood*(reg == SHIRT)*.92, (.13, .008, .008))
    wd = np.sqrt(((x+.105)/.06)**2+((y-1.19)/.066)**2+((z-.075)/.07)**2); blend(np.clip(1.35-wd, 0, 1)*2, (.19, .012, .012))
    rib = sk*(wd < .85)*np.clip((dist_ribs(v) < .003)*1., 0, 1); blend(rib, (.60, .52, .38))
    for k in (1, -1):
        H = POS['handL']*V([k, 1, 1]); d = np.linalg.norm(v-H, axis=1); blend(sk*np.clip(.9-np.abs(d-.10)/.10+m*.7, 0, 1)*(d < .22)*.85, (.15, .015, .015))
    f = (z > 0)*(reg == SHIRT); blend(f*(np.abs(x-.012) < .006)*.55, (.12, .12, .12))                                                      # patte de boutonnage
    blend((reg == PANTS)*(np.abs(y-.995) < .02)*.85, (.05, .035, .025))                                                                    # ceinture
    blend(np.clip((.32-y)/.32+m*.35, 0, 1)*np.isin(reg, (PANTS, SHOE))*.55, (.14, .11, .08))                                               # boue
    return np.clip(c*(ao[:, None]**1.1), 0, 1)
def dist_ribs(v): return np.min([cone(v, (-.14, 1.165+k*.026, .055), (-.075, 1.155+k*.026, .088), .0055, .0055) for k in range(3)], 0)

# ---------- Peau : poids par distance aux os ----------
def skin(v, reg):
    seg = {n: None for n in IDX}
    ends = {'hips': 'spine', 'spine': 'chest', 'chest': 'neck', 'neck': 'head'}
    for s in 'LR': ends |= {f'arm{s}': f'fore{s}', f'fore{s}': f'hand{s}', f'leg{s}': f'shin{s}', f'shin{s}': f'foot{s}'}
    tail = {'head': POS['head']+V([0, .18, 0])}
    for s, k in (('L', 1), ('R', -1)): tail |= {f'hand{s}': POS[f'hand{s}']+V([k*.06, -.13, .02]), f'foot{s}': POS[f'foot{s}']+V([k*.01, -.05, .13])}
    rad = {'hips': .15, 'spine': .15, 'chest': .17, 'neck': .06, 'head': .1}
    W = np.zeros((len(v), len(BONES)))
    for n, i in IDX.items():
        a, b = POS[n], POS[ends[n]] if n in ends else tail[n]
        r = rad.get(n, .055 if n[:-1] in ('arm', 'fore', 'hand') else .08)
        d = np.maximum(cone(v, a, b, 0, 0), 1e-4)/r; W[:, i] = d**-5.
    side = v[:, 0]
    for n, i in IDX.items():
        if n[-1] in 'LR' and n[:-1] in ('arm', 'fore', 'hand', 'leg', 'shin', 'foot'):
            k = 1 if n[-1] == 'L' else -1; W[:, i] *= np.clip(.5+side*k/(.035 if n[:-1] == 'leg' else .02), 0, 1)
            if n[:-1] in ('arm', 'fore', 'hand'): W[:, i] *= np.clip((side*k-.10)/.07, 0, 1)
    hd = (v[:, 1] > 1.545)*1.; W[hd > 0] *= .02; W[hd > 0, IDX['head']] += 1e6
    j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1); w /= w.sum(1, keepdims=True)
    q = np.round(w*255).astype(int); q[:, 0] += 255-q.sum(1); return j.astype(np.uint8), q.astype(np.uint8)

def write(path, meshes):
    buf = bytearray(); views, acc = [], []
    def add(a, ct, typ, norm=False, target=34962, mm=False):
        while len(buf) % 4: buf.append(0)
        views.append({'buffer': 0, 'byteOffset': len(buf), 'byteLength': a.nbytes, **({'target': target} if target else {})}); buf.extend(a.tobytes())
        o = {'bufferView': len(views)-1, 'componentType': ct, 'count': len(a), 'type': typ}
        if norm: o['normalized'] = True
        if mm: o |= {'min': a.min(0).tolist(), 'max': a.max(0).tolist()}
        acc.append(o); return len(acc)-1
    v, n, f, c, r, j, w = meshes
    pad = lambda a: np.concatenate([a, np.zeros((len(a), 1), a.dtype)], 1)
    at = {'POSITION': add(v.astype('<f4'), 5126, 'VEC3', mm=True), 'NORMAL': None, 'COLOR_0': None}
    at['NORMAL'] = add(n.astype('<f4'), 5126, 'VEC3')
    at['COLOR_0'] = add(np.concatenate([np.round(np.sqrt(c)*255), r[:, None]], 1).astype(np.uint8), 5121, 'VEC4', True)  # rgb : racine carrée ; a : matière
    at['JOINTS_0'] = add(j, 5121, 'VEC4'); at['WEIGHTS_0'] = add(w, 5121, 'VEC4', True)
    ix = add(f.astype('<u2').reshape(-1), 5123, 'SCALAR', target=34963)
    ibm = np.tile(np.eye(4, dtype='<f4'), (len(BONES), 1, 1))
    for i, (b, _, p) in enumerate(BONES): ibm[i, 3, :3] = -V(p)
    ib = add(ibm.reshape(len(BONES), 16), 5126, 'MAT4', target=None)
    nodes = []
    for b, par, p in BONES:
        o = {'name': b, 'translation': (V(p, float)-(POS[par] if par else 0)).tolist()}; ch = [IDX[x] for x, q, _ in BONES if q == b]
        if ch: o['children'] = ch
        nodes.append(o)
    k = len(nodes); nodes += [{'name': 'body', 'mesh': 0, 'skin': 0}, {'name': 'zombie', 'children': [0, k]}]
    g = {'asset': {'version': '2.0', 'generator': 'Lensfire tools/sculpt_zombie.py'}, 'scene': 0, 'scenes': [{'nodes': [k+1]}], 'nodes': nodes,
         'meshes': [{'name': 'zombie', 'primitives': [{'attributes': at, 'indices': ix, 'material': 0}]}], 'materials': [{'name': 'zombie', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .85}}],
         'skins': [{'joints': list(range(len(BONES))), 'inverseBindMatrices': ib, 'skeleton': 0}], 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}]}
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' '*(-len(js) % 4); buf += b'\0'*(-len(buf) % 4)
    with open(path, 'wb') as o: o.write(struct.pack('<4sII', b'glTF', 2, 28+len(js)+len(buf))+struct.pack('<I4s', len(js), b'JSON')+js+struct.pack('<I4s', len(buf), b'BIN\0')+buf)
    print(path, len(v), 'sommets', len(f), 'triangles', 28+len(js)+len(buf), 'octets')

if __name__ == '__main__':
    A = mesh(head_sdf, (-.115, 1.455, -.13), (.115, 1.82, .145), .0032, 3600)
    B = mesh(body_sdf, (-.62, -.01, -.22), (.62, 1.56, .26), .0075, 6400)
    out = []
    for M in (A, B):
        v, n, f, ao, reg = M; out.append((v, n, f, paint(v, n, ao, reg), reg, *skin(v, reg)))
    off = len(out[0][0]); cat = lambda i: np.concatenate([out[0][i], out[1][i]])
    write(sys.argv[1], (cat(0), cat(1), np.concatenate([out[0][2], out[1][2]+off]), cat(3), cat(4), cat(5), cat(6)))
