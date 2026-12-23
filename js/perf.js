// Qualité d'image et compteur FPS. 'auto' passe en basse qualité si le jeu rame.
export const QUALITIES = ['auto', 'high', 'low'];
const LOW_FPS = 26, WINDOW = 4000, WARMUP = 5000;

export function createPerf({ quality, onLow }) {
  let mode = QUALITIES.includes(quality) ? quality : 'auto';
  let low = mode === 'low', frames = 0, t0 = 0, start = 0, last = 0, fps = 0, bad = 0;
  return {
    get low() { return low; },
    get mode() { return mode; },
    get fps() { return fps; },
    setMode(m) { mode = QUALITIES.includes(m) ? m : 'auto'; low = mode === 'low'; bad = 0; start = 0; },
    // À appeler à chaque image. Renvoie true quand la mesure change (une fois par seconde).
    frame(now) {
      if (!start || now - last > 1000) { start = now; t0 = now; frames = 0; bad = 0; } // début ou retour d'arrière-plan
      last = now; frames++;
      if (now - t0 < 1000) return false;
      fps = Math.round(frames * 1000 / (now - t0)); frames = 0; t0 = now;
      if (mode === 'auto' && !low && now - start > WARMUP) {
        bad = fps < LOW_FPS ? bad + 1000 : 0;
        if (bad >= WINDOW) { low = true; onLow?.(); }
      }
      return true;
    },
  };
}
