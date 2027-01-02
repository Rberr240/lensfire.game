// Outils communs aux décors des cartes intégrées (js/medina.js, js/port.js) :
// lumière des lampes calculée une fois au chargement (ombres comprises) et rangée dans les couleurs
// des sommets, lampe torche dans le shader, découpage par morceaux et masquage de ce qui est caché.
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/three/utils/BufferGeometryUtils.js';
import { wallBetween } from './arena.js';

export function seeded(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
// Bruit doux (0..1) : salissures et patine qui cassent la répétition des textures.
const hash = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
export const patina = (x, y) => 0.68 + 0.42 * noise(x * 0.45, y * 0.45) + 0.2 * noise(x * 1.7 + 9, y * 1.7);

export const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};

// Relief et brillance des pierres, communs à toutes les cartes (réglages du joueur).
export const LOOK = { relief: { value: 1 }, shine: { value: 0.6 } };

// SUN (facultatif) : { dir: [x, y, hauteur], color }, avec les ombres portées de M.casters [x0, y0, x1, y1, bas, haut].
// M : plan de la carte (js/maps.js). LAMP_H, LAMP, REACH : hauteur, couleur et portée des lampes ; AMBIENT : clair de lune.
export function createDecor(M, { LAMP_H, LAMP, AMBIENT, REACH = 11.4, SUN = null }) {
  // Lampe torche dans le shader : cône devant la caméra, avec un léger relief tiré de la texture.
  const torch = { value: 1 };
  function litMaterial(opts) {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, ...opts });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTorch = torch; sh.uniforms.uRelief = LOOK.relief; sh.uniforms.uShine = LOOK.shine;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTint; varying vec3 vP; varying vec3 vTint;').replace('#include <project_vertex>', '#include <project_vertex>\nvP = mvPosition.xyz; vTint = aTint;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vTint; uniform float uTorch, uRelief, uShine;')
        .replace('#include <color_fragment>', `
          vec3 albedo = diffuseColor.rgb;
          #include <color_fragment>
          vec3 dir = normalize(vP); float dist = length(vP);
          vec3 n0 = normalize(cross(dFdx(vP), dFdy(vP))), nn = n0;
          float lum = dot(albedo, vec3(.33));
          nn = normalize(nn - (dFdx(lum) * normalize(dFdx(vP)) + dFdy(lum) * normalize(dFdy(vP))) * 1.05 * uRelief);
          float cone = smoothstep(.86, .985, -dir.z);
          diffuseColor.rgb += albedo * vTint * vec3(1., .95, .84) * uTorch * cone * max(dot(nn, -dir), 0.) * 2.4 / (1. + dist * dist * .035);
          // Lumière du lieu : creux plus sombres, bosses plus claires, et reflets rasants sur la pierre lisse.
          float rel = dot(nn - n0, vec3(.35, .8, .5)); diffuseColor.rgb *= 1. + clamp(rel, -.45, .6) * .55 * uRelief;
          float graze = 1. - max(dot(nn, -dir), 0.); graze *= graze; graze *= graze;
          diffuseColor.rgb += vColor.rgb * uShine * smoothstep(.05, .32, lum) * graze * .30 / (1. + dist * .06);`);
    };
    m.customProgramCacheKey = () => 'medina-lit';
    return m;
  }

  // Obstacles hauts autour de chaque lanterne (le calcul des ombres ne regarde que ceux-là).
  function lampScenes(arena) {
    return M.lamps.map(([x, y]) => ({ ...arena, obs: arena.obs.filter((o) => o.h >= 1.2 && Math.max(Math.abs(o.x - x) - o.w / 2, Math.abs(o.y - y) - o.d / 2) < REACH) }));
  }
  // Le soleil touche-t-il ce point ? Rayon vers le soleil, comparé à la hauteur de chaque obstacle.
  const SL = SUN && Math.hypot(SUN.dir[0], SUN.dir[1]), SX = SUN && SUN.dir[0] / SL, SY = SUN && SUN.dir[1] / SL, ST = SUN && SUN.dir[2] / SL;
  function sunny(x, y, h) {
    for (const [x0, y0, x1, y1, z0, z1] of M.casters) {
      if (h >= z1) continue;
      const a = (x0 - x) / SX, b = (x1 - x) / SX, c = (y0 - y) / SY, d = (y1 - y) / SY, t0 = Math.max(0, Math.min(a, b), Math.min(c, d)), t1 = Math.min(Math.max(a, b), Math.max(c, d));
      if (t1 > t0 + 0.02 && h + t0 * ST < z1 && h + t1 * ST > z0) return false;
    }
    return true;
  }
  // Éclairage en un point : lune + lanternes visibles.
  function lightAt(arena, x, y, h, nx, ny, nh, soft = 1) {
    const c = [...AMBIENT];
    if (SUN) {
      const k = nx * SX * SL + ny * SY * SL + nh * SUN.dir[2]; // dir est unitaire
      const up = 0.8 + 0.2 * nh; for (let i = 0; i < 3; i++) c[i] *= up;
      if (k > 0.02 && sunny(x + nx * 0.05, y + ny * 0.05, h + 0.02)) for (let i = 0; i < 3; i++) c[i] += SUN.color[i] * k * soft;
    }
    const moon = SUN ? 0 : Math.max(0, nx * -0.4 + ny * -0.3 + nh * 0.86) * 0.16;
    c[0] += moon * 0.6; c[1] += moon * 0.8; c[2] += moon * 1.2;
    const p = { x: x + nx * 0.06, y: y + ny * 0.06 };
    for (let n = 0; n < M.lamps.length; n++) {
      const [lx, ly] = M.lamps[n], dx = lx - p.x, dy = ly - p.y, dh = LAMP_H - h, d2 = dx * dx + dy * dy + dh * dh;
      if (d2 > REACH * REACH) continue;
      const d = Math.sqrt(d2), nl = Math.max(0.12, (nx * dx + ny * dy + nh * dh) / d);
      if (wallBetween(arena.near[n], { x: lx, y: ly }, p) !== null) continue;
      const e = nl * soft / (0.55 + d2 * 0.42);
      for (let i = 0; i < 3; i++) c[i] += LAMP[i] * e;
    }
    return c;
  }

  // Panneau vertical subdivisé de (x0,y0) à (x1,y1), hauteurs h0..h1, normale (nx, ny).
  function wallGeo(arena, x0, y0, x1, y1, h0, h1, nx, ny, tint, scale) {
    const L = Math.hypot(x1 - x0, y1 - y0), nu = Math.max(1, Math.ceil(L / 0.5)), nv = Math.max(1, Math.ceil((h1 - h0) / 0.5));
    const pos = [], uv = [], col = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, h = h0 + (h1 - h0) * (j / nv), x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
      pos.push(x, h, -y); uv.push((u * L + x0 + y0) / scale, h / scale);
      // Coins et bas de mur un peu plus sombres ; on échantillonne légèrement à l'intérieur du panneau.
      const k = Math.max(0.01, Math.min(0.99, u)), l = lightAt(arena, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, h, nx, ny, 0);
      const ao = (0.5 + 0.5 * Math.min(1, h / 0.8)) * patina(x + y, h + (x - y) * 0.3);
      col.push(l[0] * tint[0] * ao, l[1] * tint[1] * ao, l[2] * tint[2] * ao);
    }
    // Sens des triangles : la face visible regarde vers la normale.
    const flip = (y1 - y0) * nx - (x1 - x0) * ny < 0;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    return tinted(g, tint);
  }

  function floorGeo(arena, x0, y0, x1, y1, tint = [1, 1, 1], torchTint = [0.8, 0.78, 0.76], scale = 2.6) {
    const s = 0.5, nx = Math.round((x1 - x0) / s), ny = Math.round((y1 - y0) / s), pos = [], uv = [], col = [], idx = [];
    const inside = (x, y, m) => M.blocks.some(([a, b, c, d]) => x > a - m && x < c + m && y > b - m && y < d + m);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * s, y = y0 + j * s;
      pos.push(x, 0, -y); uv.push(x / scale, y / scale);
      const deep = inside(x, y, -0.6), l = deep ? [0, 0, 0] : lightAt(arena, x, y, 0, 0, 0, 1);
      const near = inside(x, y, 0.45) || Math.abs(x) > M.w / 2 - 0.45 || Math.abs(y) > M.d / 2 - 0.45;
      const under = M.props.some((p) => Math.abs(x - p.x) < p.w / 2 + 0.28 && Math.abs(y - p.y) < p.d / 2 + 0.28);
      const ao = (near || under ? 0.45 : 1) * patina(x + 40, y);
      col.push(l[0] * ao * tint[0], l[1] * ao * tint[1], l[2] * ao * tint[2]);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (inside(x0 + (i + 0.5) * s, y0 + (j + 0.5) * s, -0.6)) continue; // sous les maisons
      const a = j * (nx + 1) + i; idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    return tinted(g, torchTint);
  }

  // Colore une géométrie quelconque (déjà placée) avec l'éclairage du lieu.
  function bake(arena, g, tint = [1, 1, 1]) {
    const p = g.attributes.position, n = g.attributes.normal, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const l = lightAt(arena, p.getX(i), -p.getZ(i), p.getY(i), n.getX(i), -n.getZ(i), n.getY(i));
      for (let k = 0; k < 3; k++) col[i * 3 + k] = l[k] * tint[k];
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('normal'); tinted(g, tint);
    return g.index ? g.toNonIndexed() : g;
  }
  // Texture à l'échelle réelle sur une boîte (sinon elle s'étire).
  function planar(g, k = 2.4) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); u.setXY(i, (x > z && x > y ? p.getZ(i) : p.getX(i)) / k, (y > x && y > z ? p.getZ(i) : p.getY(i)) / k); }
    return g;
  }
  function boxAt(x, y, h0, w, h, d, r = 0) {
    const g = new THREE.BoxGeometry(w, h, d); g.rotateY(r); g.translate(x, h0 + h / 2, -y); return g;
  }

  // Couleur propre de la matière sous la lampe torche (la couleur des sommets contient déjà l'éclairage).
  function tinted(g, t) { const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i++) a[i] = t[i % 3]; g.setAttribute('aTint', new THREE.BufferAttribute(a, 3)); return g; }

  // Carte de ce qui est visible depuis un point : rayons dans le plan, arrêtés par les maisons.
  function viewer() {
    const w = M.w * 2, d = M.d * 2, solid = new Uint8Array(w * d), seen = new Uint8Array(M.w * M.d); // cases de 0,5 m et de 1 m
    for (const [x0, y0, x1, y1] of M.blocks) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const x = (i + 0.5) / 2 - M.w / 2, y = (j + 0.5) / 2 - M.d / 2; if (x > x0 && x < x1 && y > y0 && y < y1) solid[j * w + i] = 1; }
    const N = 240;
    return {
      look(px, py, far) {
        seen.fill(0);
        // Un peu autour du joueur aussi : rien n'apparaît d'un coup à l'angle d'une rue.
        for (const [ox, oy] of [[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) {
          const sx = px + ox + M.w / 2, sy = py + oy + M.d / 2; if (sx < 0 || sy < 0 || sx >= M.w || sy >= M.d || solid[Math.floor(sy * 2) * w + Math.floor(sx * 2)]) continue;
          for (let n = 0; n < N; n++) {
            const a = n / N * Math.PI * 2, cx = Math.cos(a) * 0.4, cy = Math.sin(a) * 0.4;
            for (let t = 0, x = sx, y = sy; t < far; t += 0.4, x += cx, y += cy) {
              if (x < 0 || y < 0 || x >= M.w || y >= M.d) break;
              seen[Math.floor(y) * M.w + Math.floor(x)] = 1;
              if (solid[Math.floor(y * 2) * w + Math.floor(x * 2)]) break;
            }
          }
        }
      },
      any(x0, y0, x1, y1) {
        const m = 0.7, a = Math.max(0, Math.floor(x0 + M.w / 2 - m)), b = Math.min(M.w - 1, Math.floor(x1 + M.w / 2 + m)), c = Math.max(0, Math.floor(y0 + M.d / 2 - m)), e = Math.min(M.d - 1, Math.floor(y1 + M.d / 2 + m));
        for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) if (seen[j * M.w + i]) return true;
        return false;
      },
    };
  }

  // Rassemble les géométries par matière et par morceau de carte (ce qui est derrière le joueur n'est pas dessiné).
  function binner(NX, NY) {
    const CX = M.w / NX, CY = M.d / NY, bins = {};
    const add = (k, g) => {
      g.computeBoundingBox(); const c = g.boundingBox, i = Math.max(0, Math.min(NX - 1, Math.floor(((c.min.x + c.max.x) / 2 + M.w / 2) / CX))), j = Math.max(0, Math.min(NY - 1, Math.floor((M.d / 2 - (c.min.z + c.max.z) / 2) / CY)));
      ((bins[k] ||= [])[j * NX + i] ||= []).push(g.index ? g.toNonIndexed() : g);
    };
    const flush = (group, mats, each) => {
      for (const [k, chunks] of Object.entries(bins)) for (const list of chunks) {
        if (!list) continue;
        for (const g of list) { g.deleteAttribute('normal'); g.boundingBox = null; }
        const mesh = new THREE.Mesh(mergeGeometries(list), mats[k]); each?.(k, mesh); group.add(mesh); list.forEach((g) => g.dispose());
      }
    };
    return { add, flush };
  }
  // Ce que le joueur ne peut pas voir (rues cachées par les murs, brume) n'est pas dessiné.
  // userData.tall : dépasse des murs, donc toujours dessiné.
  function culler(group) {
    for (const o of group.children) if (o.isMesh && !o.isInstancedMesh && o.position.lengthSq() === 0) { o.geometry.computeBoundingBox(); const c = o.geometry.boundingBox.getCenter(new THREE.Vector3()); o.geometry.translate(-c.x, -c.y, -c.z); o.position.copy(c); }
    const parts = [], see = viewer();
    for (const o of group.children) if (o.isMesh && !o.isInstancedMesh && o.material.fog !== false && !o.userData.tall) { const p = o.position; o.geometry.computeBoundingBox(); const q = o.geometry.boundingBox; parts.push([o, q.min.x + p.x, -(q.max.z + p.z), q.max.x + p.x, -(q.min.z + p.z)]); }
    const at = { x: Infinity, y: 0, far: 0 };
    const cull = (x, y, far = 46) => {
      if (far === at.far && Math.hypot(x - at.x, y - at.y) < 0.35) return;
      Object.assign(at, { x, y, far }); see.look(x, y, far);
      for (const [o, x0, y0, x1, y1] of parts) o.visible = see.any(x0, y0, x1, y1);
    };

    return cull;
  }
  return { torch, litMaterial, lampScenes, lightAt, wallGeo, floorGeo, bake, planar, boxAt, tinted, viewer, binner, culler };
}
