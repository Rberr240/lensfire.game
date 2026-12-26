// Tutoriel du premier lancement : 5 gestes, 6 s chacun (30 s), que l'on peut passer.
const STEP = 6000;
const I = (id) => `<svg viewBox="0 0 24 24"><use href="#i-${id}"/></svg>`;
export const STEPS = [
  { icon: 'compass', title: 'Regarde autour de toi', text: 'Tourne le téléphone, ou glisse le doigt sur l\'écran. Dans une carte, le joystick te fait marcher.', cls: 'look' },
  { icon: 'fire', title: 'Vise et tire', text: 'Place le zombie au centre et touche FEU. La tête fait deux fois plus de dégâts.', cls: 'shoot' },
  { icon: 'arrow', title: 'Suis les flèches', text: 'Une flèche au bord de l\'écran montre un zombie que tu ne vois pas, avec sa distance. Avec des écouteurs, tu l\'entends arriver.', cls: 'arrows' },
  { icon: 'reload', title: 'Recharge et change d\'arme', text: 'Recharge avant l\'arrivée des zombies. De nouvelles armes se débloquent avec ton niveau.', cls: 'spin' },
  { icon: 'heal', title: 'Reste en vie', text: 'Soigne-toi avec SOIN et ramasse les objets au sol. Toutes les 5 vagues, un Colosse arrive.', cls: 'pulse' },
];

export function playTutorial() {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'tuto'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Tutoriel');
    el.innerHTML = `<div class="tuto-bars">${STEPS.map(() => '<i><b></b></i>').join('')}</div>
      <button class="tuto-skip" type="button">Passer</button>
      <div class="tuto-body"></div>
      <button class="btn primary big tuto-next" type="button">Suivant</button>`;
    document.body.append(el);
    const bars = [...el.querySelectorAll('.tuto-bars b')], body = el.querySelector('.tuto-body'), next = el.querySelector('.tuto-next');
    let i = -1, timer = 0;
    const done = () => { clearTimeout(timer); el.remove(); resolve(); };
    const go = () => {
      clearTimeout(timer);
      if (++i >= STEPS.length) return done();
      const s = STEPS[i];
      body.innerHTML = `<div class="tuto-icon ${s.cls}">${I(s.icon)}</div><h2>${s.title}</h2><p>${s.text}</p>`;
      bars.forEach((b, k) => { b.style.animation = 'none'; b.style.width = k < i ? '100%' : '0'; });
      void bars[i].offsetWidth; bars[i].style.animation = `tuto-fill ${STEP}ms linear forwards`;
      next.textContent = i === STEPS.length - 1 ? 'Jouer' : 'Suivant';
      timer = setTimeout(go, STEP);
    };
    next.onclick = go; el.querySelector('.tuto-skip').onclick = done;
    go();
  });
}
