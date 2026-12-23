// Score et classement entre amis. Module pur, sans serveur : chaque téléphone garde les scores
// des parties jouées ensemble, plus ceux reçus par un lien « défi ».
export const MAX_SCORES = 50;

// Points d'une partie : 10 par XP gagnée, 100 par vague atteinte.
export const gameScore = (p, wave) => Math.round((p?.xp || 0) * 10 + (wave || 0) * 100);

const clean = (e) => {
  const n = String(e?.n ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 14);
  const s = Math.round(+e?.s), w = Math.round(+e?.w);
  if (!n || !(s > 0) || s > 1e7 || !(w >= 0) || w > 999) return null;
  return { n, s, w, d: Number.isFinite(+e.d) ? +e.d : 0 };
};

// Garde le meilleur score de chaque pseudo, du plus haut au plus bas.
export function mergeScores(list, add) {
  const best = new Map();
  for (const raw of [...(Array.isArray(list) ? list : []), ...add]) {
    const e = clean(raw); if (!e) continue;
    const k = e.n.toLowerCase(), old = best.get(k);
    if (!old || e.s > old.s) best.set(k, e);
  }
  return [...best.values()].sort((a, b) => b.s - a.s).slice(0, MAX_SCORES);
}

// Lien « défi » : pseudo, score et vague, rien d'autre.
export function encodeScore(e) {
  const c = clean(e); if (!c) return null;
  const bytes = new TextEncoder().encode(JSON.stringify([c.n, c.s, c.w]));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function decodeScore(txt) {
  try {
    if (typeof txt !== 'string' || txt.length > 200) return null;
    const bin = atob(txt.replace(/-/g, '+').replace(/_/g, '/'));
    const [n, s, w] = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    return clean({ n, s, w, d: Date.now() });
  } catch { return null; }
}
