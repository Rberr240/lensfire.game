// Radar : minimap du HUD et repères des ennemis dans la vue caméra.
// Tout part des positions GPS que l'hôte redistribue et de la boussole.
// Les ennemis n'apparaissent que pendant un scan radar (bonus à usage limité).

import { RULES } from './config.js';
import { css } from './color.js';
import { distanceM, bearingDeg, zoneRadius } from './host.js';

const RAD = Math.PI / 180;
const wrap180 = (d) => ((d % 360) + 540) % 360 - 180;

// Ennemis visibles par le radar : vivants, avec une position GPS connue.
// En mode équipes (p.team défini), les coéquipiers sont marqués ally et restent
// visibles en permanence sur la minimap.
export function radarTargets(state, myId, myPos) {
  if (!myPos || !state?.pos) return [];
  const myTeam = state.players[myId]?.team;
  const out = [];
  for (const [id, p] of Object.entries(state.players)) {
    const pos = state.pos[id];
    if (id === myId || !p.alive || p.gone || !pos) continue;
    const ally = myTeam != null && p.team === myTeam;
    out.push({ id, ally, name: p.name, color: p.color, dist: distanceM(myPos, pos), bearing: bearingDeg(myPos, pos) });
  }
  return out;
}

// Dessine la minimap ronde.
//   opts.heading : cap de la caméra (null = carte orientée nord)
//   opts.scan    : fraction du scan restante (0 = pas de scan en cours)
//   opts.marks   : repères supplémentaires [{ lat, lon, color, label }]
//   opts.rel     : repères en mètres autour de moi, sans GPS nécessaire
//                  [{ e, n, color, shape: 'dot' | 'square' | 'house' }] (mode zombies)
//   opts.area    : carte du lieu en mètres autour de moi { poly: [[e, n]], obs: [{ e, n, w, d, r, tall }], indoor }
//   opts.facing  : vers où pointe ma flèche (carte orientée nord)
//   opts.range   : portée affichée (m), sinon celle du radar
export function drawMinimap(canvas, { state, myId, myPos, heading, scan = 0, now, marks = [], rel = [], area = null, range: rangeOpt = 0, facing = 0 }) {
  const size = canvas.clientWidth || 120;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(size * dpr)) { canvas.width = canvas.height = Math.round(size * dpr); }
  const c = canvas.getContext('2d');
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, size, size);
  const R = size / 2, cx = R, cy = R, range = rangeOpt || RULES.radarRange;
  const rot = heading == null ? 0 : -heading; // carte tournée pour que le haut = direction visée
  const proj = (bearing, dist, clamp = true) => {
    const a = (bearing + rot) * RAD, r = (clamp ? Math.min(dist / range, 1) : dist / range) * (R - 6);
    return [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
  };
  const toXY = (bearing, dist) => proj(bearing, dist);

  c.save();
  c.beginPath(); c.arc(cx, cy, R - 1, 0, Math.PI * 2); c.clip();
  c.fillStyle = scan > 0 ? 'rgba(8, 26, 20, .72)' : 'rgba(10, 12, 17, .6)';
  c.fillRect(0, 0, size, size);

  // Anneaux de distance
  c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1;
  for (const k of [1 / 3, 2 / 3]) { c.beginPath(); c.arc(cx, cy, (R - 6) * k, 0, Math.PI * 2); c.stroke(); }

  // Carte du lieu analysé : zone jouable, murs et obstacles (coordonnées non bornées : on voit le bord).
  if (area?.poly?.length) {
    const P = (e, n) => proj((Math.atan2(e, n) / RAD + 360) % 360, Math.hypot(e, n), false);
    c.beginPath();
    area.poly.forEach(([e, n], i) => { const [x, y] = P(e, n); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
    c.closePath();
    c.fillStyle = 'rgba(155, 225, 93, .1)'; c.fill();
    c.strokeStyle = area.indoor ? 'rgba(241, 236, 226, .85)' : 'rgba(155, 225, 93, .7)'; c.lineWidth = area.indoor ? 2 : 1.5;
    c.setLineDash(area.indoor ? [] : [4, 3]); c.stroke(); c.setLineDash([]);
    for (const o of area.obs || []) {
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
        const lx = (a * o.w) / 2, ly = (b * o.d) / 2;
        return P(o.e + lx * Math.cos(o.r) - ly * Math.sin(o.r), o.n + lx * Math.sin(o.r) + ly * Math.cos(o.r));
      });
      c.beginPath(); corners.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
      c.fillStyle = o.tall ? 'rgba(224, 69, 58, .75)' : 'rgba(224, 164, 88, .7)'; c.fill();
    }
  }

  // Zone GPS
  if (myPos && state?.zone) {
    const zr = zoneRadius(state, now);
    const [zx2, zy2] = proj(bearingDeg(myPos, state.zone), distanceM(myPos, state.zone), false);
    const pr = (zr / range) * (R - 6);
    c.fillStyle = 'rgba(255, 59, 78, .22)';
    c.beginPath(); c.rect(0, 0, size, size); c.arc(zx2, zy2, pr, 0, Math.PI * 2, true); c.fill('evenodd');
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(zx2, zy2, pr, 0, Math.PI * 2); c.stroke();
  }

  // Balayage pendant le scan
  if (scan > 0) {
    const a = (now / 1000) * Math.PI * 2 * 0.8;
    const g = c.createConicGradient ? c.createConicGradient(a - Math.PI / 2, cx, cy) : null;
    if (g) {
      g.addColorStop(0, 'rgba(61, 220, 132, 0)'); g.addColorStop(0.85, 'rgba(61, 220, 132, 0)'); g.addColorStop(1, 'rgba(61, 220, 132, .45)');
      c.fillStyle = g; c.fillRect(0, 0, size, size);
    }
  }

  // Repères extérieurs (drapeaux, collines…)
  for (const m of marks) {
    if (!myPos || !Number.isFinite(m.lat)) continue;
    const [x, y] = toXY(bearingDeg(myPos, m), distanceM(myPos, m));
    c.fillStyle = m.color || '#ffc247'; c.strokeStyle = '#000'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x + 5, y); c.lineTo(x, y + 6); c.lineTo(x - 5, y); c.closePath(); c.fill(); c.stroke();
  }

  // Repères relatifs (zombies, objets, bases)
  for (const m of rel) {
    const dist = Math.hypot(m.e, m.n);
    const [x, y] = toXY((Math.atan2(m.e, m.n) / RAD + 360) % 360, dist);
    c.fillStyle = m.color; c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 1;
    c.beginPath();
    if (m.shape === 'square') c.rect(x - 3.5, y - 3.5, 7, 7);
    else if (m.shape === 'house') { c.moveTo(x, y - 7); c.lineTo(x + 6, y - 1); c.lineTo(x + 4, y - 1); c.lineTo(x + 4, y + 5); c.lineTo(x - 4, y + 5); c.lineTo(x - 4, y - 1); c.lineTo(x - 6, y - 1); c.closePath(); }
    else c.arc(x, y, m.big ? 4.5 : 3.5, 0, Math.PI * 2);
    c.fill(); c.stroke();
  }

  // Ennemis
  for (const t of radarTargets(state, myId, myPos)) {
    if (t.ally) {
      const [x, y] = toXY(t.bearing, t.dist);
      c.strokeStyle = '#4aa8ff'; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.stroke();
    }
  }
  if (scan > 0) {
    for (const t of radarTargets(state, myId, myPos)) {
      if (t.ally) continue;
      const [x, y] = toXY(t.bearing, t.dist);
      const far = t.dist > range;
      c.fillStyle = css(t.color); c.strokeStyle = '#fff'; c.lineWidth = 1.5;
      c.beginPath();
      if (far) {
        const a = (t.bearing + rot) * RAD;
        c.moveTo(x + Math.sin(a) * 5, y - Math.cos(a) * 5);
        c.lineTo(x + Math.sin(a + 2.4) * 5, y - Math.cos(a + 2.4) * 5);
        c.lineTo(x + Math.sin(a - 2.4) * 5, y - Math.cos(a - 2.4) * 5);
        c.closePath();
      } else c.arc(x, y, 4.5, 0, Math.PI * 2);
      c.fill(); c.stroke();
    }
  }
  c.restore();

  // Bordure, progression du scan et repère nord
  c.lineWidth = 2;
  c.strokeStyle = 'rgba(255,255,255,.22)';
  c.beginPath(); c.arc(cx, cy, R - 1, 0, Math.PI * 2); c.stroke();
  if (scan > 0) {
    c.strokeStyle = '#3ddc84'; c.lineWidth = 3;
    c.beginPath(); c.arc(cx, cy, R - 1.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * scan); c.stroke();
  }
  const na = rot * RAD;
  c.font = '800 10px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = '#ff4d2e';
  c.fillText('N', cx + Math.sin(na) * (R - 9), cy - Math.cos(na) * (R - 9));

  // Moi : flèche au centre (pointe vers le haut quand la carte suit la boussole)
  c.fillStyle = '#fff'; c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 1;
  c.save(); c.translate(cx, cy); c.rotate(facing * RAD);
  c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 5); c.lineTo(0, 2.5); c.lineTo(-5, 5); c.closePath(); c.fill(); c.stroke(); c.restore();

  if (!myPos && !rel.length) {
    c.fillStyle = 'rgba(255,255,255,.7)'; c.font = '700 9px system-ui, sans-serif';
    c.fillText('SANS GPS', cx, cy + 20);
  }
}

// Pendant un scan : un repère au-dessus de chaque ennemi situé dans le champ
// de la caméra, avec son nom et sa distance. Coordonnées dans le repère de la vue.
// skip : joueurs déjà reconnus à l'image (ils ont déjà leur étiquette).
export function drawRadarMarkers(ctx, { state, myId, myPos, heading, viewW, viewH, fov, zoom = 1, skip = new Set() }) {
  if (!myPos || heading == null) return;
  const y = viewH * 0.24;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  for (const t of radarTargets(state, myId, myPos)) {
    if (t.ally || skip.has(t.id)) continue;
    const rel = wrap180(t.bearing - heading);
    if (Math.abs(rel) > fov / 2) continue;
    const x = viewW / 2 + (rel / fov) * viewW;
    const col = css(t.color), s = 1 / zoom;
    ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
    ctx.fillStyle = col; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(x, y + 9 * s); ctx.lineTo(x + 8 * s, y - 3 * s); ctx.lineTo(x - 8 * s, y - 3 * s); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 3 * s;
    ctx.font = `800 ${13 * s}px system-ui, sans-serif`;
    ctx.strokeText(t.name, x, y - 10 * s); ctx.fillText(t.name, x, y - 10 * s);
    ctx.font = `700 ${11 * s}px system-ui, sans-serif`; ctx.fillStyle = '#fff';
    ctx.strokeText(`${Math.round(t.dist)} m`, x, y - 24 * s); ctx.fillText(`${Math.round(t.dist)} m`, x, y - 24 * s);
  }
  ctx.restore();
}
