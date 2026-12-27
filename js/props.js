// Objets de rue communs à la médina et à la kasbah : étals, jarres, sacs, charrettes, gravats…
// add(matière, géométrie) range la pièce ; matières utilisées : wood, plain, leaf, plaster, stone.
import * as THREE from 'three';

export const CLOTHS = [[0.46, 0.09, 0.07], [0.55, 0.36, 0.09], [0.08, 0.26, 0.22], [0.11, 0.17, 0.36]];
export function propMaker({ arena, add, rnd, decor: { bake, boxAt, lightAt, tinted } }) {
  return (p, i) => {
    if (p.k === 'crate') { add('wood', bake(arena, boxAt(p.x, p.y, 0, p.w, p.h, p.d), [1.3, 1.1, 0.85])); }
    else if (p.k === 'barrel') {
      const prof = [[0, 0], [0.24, 0], [0.31, 0.3], [0.32, 0.48], [0.31, 0.66], [0.24, 0.95], [0, 0.95]].map(([a, b]) => new THREE.Vector2(a, b));
      const g = new THREE.LatheGeometry(prof, 14); g.translate(p.x, 0, -p.y); add('wood', bake(arena, g, [1.1, 0.85, 0.6]));
      for (const h of [0.22, 0.7]) { const b = new THREE.CylinderGeometry(0.325, 0.325, 0.05, 14, 1, true); b.translate(p.x, h, -p.y); add('plain', bake(arena, b, [0.1, 0.09, 0.085])); }
    } else if (p.k === 'jar') {
      const prof = [[0, 0], [0.13, 0], [0.25, 0.28], [0.22, 0.5], [0.1, 0.62], [0.14, 0.75]].map(([a, b]) => new THREE.Vector2(a, b));
      const g = new THREE.LatheGeometry(prof, 16); g.translate(p.x, 0, -p.y); add('plain', bake(arena, g, i % 2 ? [0.72, 0.36, 0.2] : [0.25, 0.42, 0.5]));
    } else if (p.k === 'sack') {
      const g = new THREE.LatheGeometry([[0, 0], [0.27, 0.02], [0.3, 0.25], [0.24, 0.48], [0.27, 0.56], [0.2, 0.54]].map(([a, b]) => new THREE.Vector2(a, b)), 12); g.translate(p.x, 0, -p.y); add('plain', bake(arena, g, [0.62, 0.5, 0.33]));
      const c = new THREE.ConeGeometry(0.22, 0.2, 12); c.translate(p.x, 0.62, -p.y); add('plain', bake(arena, c, [[0.95, 0.5, 0.08], [0.7, 0.12, 0.05], [0.5, 0.42, 0.1]][i % 3]));
    } else if (p.k === 'pot' || p.k === 'palm') {
      const big = p.k === 'palm', l = lightAt(arena, p.x, p.y, 1.4, 0, 0, 1, 0.8), leaf = (g, k) => { g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, q) => l[q % 3] * k), 3)); g.deleteAttribute('normal'); add('leaf', tinted(g, [0.6, 0.6, 0.6])); };
      if (big) {
        for (let q = 0; q < 9; q++) { const g = new THREE.CylinderGeometry(0.15 - q * 0.004, 0.19 - q * 0.004, 0.52, 9); g.rotateY(q); g.translate(p.x + q * q * 0.006, 0.25 + q * 0.5, -p.y); add('wood', bake(arena, g, [0.72, 0.62, 0.5])); }
        for (let q = 0; q < 13; q++) { const g = new THREE.PlaneGeometry(1, 2.7, 1, 5), u = g.attributes.uv, v = g.attributes.position; for (let n = 0; n < u.count; n++) { const t = u.getY(n); v.setXYZ(n, v.getX(n), Math.sin(t * 1.9) * 0.9 - t * t * 1.4, t * 2.4); u.setXY(n, 0.5 + u.getX(n) / 2, 1 - t); } g.rotateY(q * 0.4833 + 0.2); g.translate(p.x + 0.4, 4.65 + (q % 3) * 0.12, -p.y); leaf(g, 0.8 + (q % 4) * 0.12); }
      } else {
        const g = new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.28, 0.4], [0.31, 0.46], [0.24, 0.44]].map(([a, b]) => new THREE.Vector2(a, b)), 14); g.translate(p.x, 0, -p.y); add('plain', bake(arena, g, i % 2 ? [0.72, 0.34, 0.18] : [0.2, 0.36, 0.62]));
        for (let q = 0; q < 12; q++) { const c = new THREE.PlaneGeometry(0.62, 0.62), u = c.attributes.uv, f = i % 3 ? 0.5 : 0; for (let n = 0; n < 4; n++) u.setXY(n, u.getX(n) / 2, f + u.getY(n) / 2); c.rotateX((rnd() - 0.5) * 1.4); c.rotateY(rnd() * 6); c.translate(p.x + (rnd() - 0.5) * 0.35, 0.65 + rnd() * 0.45, -p.y + (rnd() - 0.5) * 0.35); leaf(c, 0.8 + rnd() * 0.5); }
      }
    } else if (p.k === 'vat') {
      const g = new THREE.CylinderGeometry(0.82, 0.85, 0.6, 20, 1, true), rim = new THREE.RingGeometry(0.66, 0.84, 20); for (let n = 0, u = g.attributes.uv; n < u.count; n++) u.setXY(n, u.getX(n) * 2, u.getY(n) * 0.25); g.translate(p.x, 0.3, -p.y); rim.rotateX(-Math.PI / 2); rim.translate(p.x, 0.6, -p.y); add('plaster', bake(arena, g, [0.8, 0.74, 0.64])); add('plaster', bake(arena, rim, [0.9, 0.84, 0.74]));
      const c = new THREE.CircleGeometry(0.68, 20); c.rotateX(-Math.PI / 2); c.translate(p.x, 0.5, -p.y); add('plain', bake(arena, c, [[0.34, 0.1, 0.03], [0.4, 0.27, 0.04], [0.2, 0.03, 0.03], [0.34, 0.3, 0.24], [0.06, 0.09, 0.18]][i % 5]));
    } else if (p.k === 'cart') {
      const long = p.w >= p.d, r = long ? 0 : Math.PI / 2, put2 = (g, k, t) => { g.rotateY(r); g.translate(p.x, 0, -p.y); add(k, bake(arena, g, t)); }, bx = (w, h, d, x, y, z, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; };
      put2(bx(1.5, 0.07, 0.86, 0, 0.62, 0, 0.12), 'wood', [1.25, 1, 0.75]); for (const z of [-0.42, 0.42]) { put2(bx(1.5, 0.26, 0.05, 0, 0.78, z, 0.12), 'wood', [1.1, 0.85, 0.6]); put2(bx(1, 0.06, 0.06, -1, 0.42, z * 0.8, 0.12), 'wood', [1, 0.8, 0.55]); const t = new THREE.TorusGeometry(0.42, 0.045, 6, 18); t.translate(0.25, 0.45, z * 1.15); put2(t, 'plain', [0.12, 0.1, 0.09]); for (let q = 0; q < 3; q++) put2(bx(0.8, 0.04, 0.04, 0, 0, 0, q * 1.05).translate(0.25, 0.45, z * 1.15), 'wood', [0.8, 0.6, 0.4]); }
      for (let q = 0; q < 9; q++) { const g = new THREE.SphereGeometry(0.095, 8, 6); g.translate((q % 5) * 0.24 - 0.45, 0.78 + (q > 4 ? 0.12 : 0), (q % 3) * 0.2 - 0.2); put2(g, 'plain', [0.95, 0.45, 0.07]); }
      for (let q = 0; q < 6; q++) { const g = new THREE.SphereGeometry(0.095, 8, 6); g.translate(p.x + (rnd() - 0.5) * 2.2, 0.09, -p.y + (rnd() - 0.5) * 1.8); add('plain', bake(arena, g, [0.95, 0.45, 0.07])); }
    } else if (p.k === 'moto') {
      const r = p.w >= p.d ? 0 : Math.PI / 2, col = [[0.7, 0.1, 0.08], [0.1, 0.25, 0.5], [0.15, 0.4, 0.3]][i % 3], dark = [0.09, 0.09, 0.1], part = (g, t) => { g.rotateX(0.16); g.rotateY(r); g.translate(p.x, 0, -p.y); add('plain', bake(arena, g, t)); }, bx = (w, h, d, x, y, z, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rz) g.rotateZ(rz); g.translate(x, y, z); return g; };
      for (const x of [-0.62, 0.62]) { const t = new THREE.TorusGeometry(0.25, 0.06, 8, 18); t.translate(x, 0.3, 0); part(t, dark); part(bx(0.12, 0.12, 0.1, x, 0.3, 0), [0.4, 0.4, 0.42]); }
      part(bx(0.62, 0.34, 0.24, -0.38, 0.6, 0), col); part(bx(0.62, 0.12, 0.26, -0.34, 0.82, 0), dark); part(bx(0.5, 0.1, 0.28, 0.12, 0.36, 0), dark); part(bx(0.1, 0.62, 0.34, 0.46, 0.68, 0, 0.3), col); part(bx(0.06, 0.05, 0.62, 0.36, 1.02, 0), dark); part(bx(0.1, 0.14, 0.16, 0.45, 0.92, 0), [0.9, 0.88, 0.75]); part(bx(0.4, 0.08, 0.16, 0.62, 0.6, 0), col);
    } else if (p.k === 'rubble') {
      for (let q = 0; q < 26; q++) { const a = 0.12 + rnd() * 0.26, g = new THREE.BoxGeometry(a * 1.4, a * 0.8, a); g.rotateX(rnd() * 3); g.rotateY(rnd() * 3); const f = Math.sqrt(rnd()), th = rnd() * 6.3; g.translate(p.x + Math.cos(th) * f * 0.8, 0.06 + (1 - f) * 0.4, -p.y + Math.sin(th) * f * 0.6); add('stone', bake(arena, g, q % 4 ? [0.75, 0.68, 0.58] : [0.7, 0.36, 0.24])); }
    } else if (p.k === 'barricade') {
      for (let q = 0; q < 5; q++) { const g = new THREE.BoxGeometry(2.1, 0.17, 0.05); g.rotateZ((rnd() - 0.5) * 0.35); g.translate(p.x + (rnd() - 0.5) * 0.1, 0.2 + q * 0.21, -p.y + (q % 2 ? 0.1 : -0.1)); add('wood', bake(arena, g, [1.2, 0.95, 0.7])); }
      for (const q of [-0.8, 0.8]) add('wood', bake(arena, boxAt(p.x + q, p.y, 0, 0.12, 1.2, 0.12), [0.9, 0.7, 0.5])); add('plain', bake(arena, boxAt(p.x + 0.3, p.y + 0.3, 0, 0.55, 0.42, 0.2), [0.35, 0.16, 0.1]));
    } else {
      const long = p.w >= p.d, tint = CLOTHS[i % 4];
      add('wood', bake(arena, boxAt(p.x, p.y, 0.78, p.w, 0.08, p.d), [1.4, 1.15, 0.9]));
      add('plain', bake(arena, boxAt(p.x, p.y, 0.1, p.w - 0.1, 0.68, p.d - 0.1), tint));
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add('wood', bake(arena, boxAt(p.x + a * (p.w / 2 - 0.05), p.y + b * (p.d / 2 - 0.05), 0, 0.07, 2.25, 0.07)));
      // Toile rayée.
      const n = 8, len = (long ? p.w : p.d) + 0.4;
      for (let k = 0; k < n; k++) {
        const o = -len / 2 + (k + 0.5) * len / n, g = new THREE.BoxGeometry(long ? len / n : p.w + 0.5, 0.03, long ? p.d + 0.5 : len / n);
        g.translate(p.x + (long ? o : 0), 2.26, -(p.y + (long ? 0 : o))); add('plain', bake(arena, g, k % 2 ? [0.85, 0.8, 0.68] : tint));
      }
      // Épices en cônes et oranges.
      for (let k = 0; k < 5; k++) {
        const o = (k - 2) * (Math.max(p.w, p.d) / 5.4), g = k % 2 ? new THREE.SphereGeometry(0.14, 10, 8) : new THREE.ConeGeometry(0.17, 0.26, 14);
        g.translate(p.x + (long ? o : 0), k % 2 ? 0.96 : 1, -(p.y + (long ? 0 : o)));
        add('plain', bake(arena, g, [[0.95, 0.55, 0.08], [0.9, 0.4, 0.05], [0.7, 0.14, 0.06], [0.95, 0.5, 0.1], [0.5, 0.55, 0.12]][k]));
      }
    }
  };
}
