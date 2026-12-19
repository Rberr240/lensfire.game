// Histoire du mode zombies : une intro et des chapitres débloqués par les missions secrètes.
// Tout est gardé dans le téléphone (localStorage), sans serveur.

const KEY = 'lensfire.story';

// Illustrations dessinées en SVG (pas de fichier à télécharger).
const ART_CITY = `<svg viewBox="0 0 320 120" class="story-art" aria-hidden="true">
  <defs><linearGradient id="sky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a0b0b"/><stop offset="1" stop-color="#b8361e"/></linearGradient></defs>
  <rect width="320" height="120" fill="url(#sky1)"/>
  <circle cx="250" cy="34" r="16" fill="#f3d9a4" opacity=".85"/><circle cx="257" cy="30" r="14" fill="#5a1410"/>
  <path d="M0 120V86h22v-8h18v8h14V70h20v16h10V60l8-10 8 10v26h16V76h26v10h20V66h14v20h12V80h24v-6h14v12h18V72h22v14h14V84h16v36z" fill="#120606"/>
  <rect x="96" y="30" width="10" height="34" fill="#120606"/><path d="M93 30h16l-8-8z" fill="#120606"/>
  <g fill="#120606"><rect x="40" y="96" width="4" height="12"/><circle cx="42" cy="93" r="3"/><rect x="190" y="98" width="4" height="12"/><circle cx="192" cy="95" r="3"/><rect x="276" y="97" width="4" height="12"/><circle cx="278" cy="94" r="3"/></g>
</svg>`;

const ART_RADIO = `<svg viewBox="0 0 320 120" class="story-art" aria-hidden="true">
  <rect width="320" height="120" fill="#0b1416"/>
  <g fill="none" stroke="#4fd1a5" stroke-width="2" opacity=".8">
    <path d="M0 60h70l8-22 10 44 10-58 10 70 10-46 8 12h194"/>
  </g>
  <g fill="none" stroke="#4fd1a5" opacity=".35"><path d="M250 30a40 40 0 0 1 0 60"/><path d="M262 20a56 56 0 0 1 0 80"/><path d="M274 10a72 72 0 0 1 0 100"/></g>
  <text x="16" y="104" fill="#4fd1a5" font-family="monospace" font-size="12" opacity=".9">FRÉQ. 7 · 33.58 / -7.62</text>
</svg>`;

export const INTRO = {
  title: 'Jour zéro',
  art: ART_CITY,
  text: [
    'Il y a trois jours, un virus inconnu est apparu dans le port de Tanger.',
    'En quelques heures, il a gagné Rabat, Casablanca, puis Marrakech. Les personnes infectées ne dorment plus et ne parlent plus. Elles marchent, et elles cherchent les vivants.',
    'Les réseaux sont coupés. La radio ne répète plus qu\'un message : restez groupés, protégez vos bases, attendez les consignes.',
    'Tu fais partie des derniers qui résistent. Ton quartier est ta zone. Ton téléphone est ton arme.',
    'Survis. Et ouvre l\'œil : quelqu\'un, quelque part, cherche un antidote.',
  ],
};

export const CHAPTERS = [
  {
    n: 1,
    title: 'La fréquence 7',
    art: ART_RADIO,
    lock: 'Mission secrète : survis jusqu\'à la vague 3 sans retourner à ta base.',
    text: [
      'Troisième vague. Tu ne t\'es pas replié une seule fois.',
      'Cette nuit-là, ton téléphone capte un signal faible, sur une fréquence que plus personne n\'utilise. Une voix de femme, épuisée, parle en darija puis en français.',
      '« Ici le docteur Salma Idrissi, laboratoire Al Amal, Casablanca. Ce virus n\'est pas naturel : il a été modifié. J\'ai trouvé une souche qui réagit à un traitement, mais mes échantillons ont été perdus pendant l\'évacuation. »',
      'Le message se répète, puis vient une suite de chiffres. Des coordonnées.',
      'Elle n\'appelle pas au secours. Elle cherche des gens capables de tenir face aux vagues. Des gens comme toi.',
      'Tu notes les chiffres sur ta main. Il ne s\'agit plus seulement de survivre : c\'est le début d\'une piste vers l\'antidote.',
    ],
    next: 'À suivre : chapitre 2.',
  },
];

function load() {
  try { return Object.assign({ introSeen: false, unlocked: [] }, JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch { return { introSeen: false, unlocked: [] }; }
}
function save(st) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { /* stockage plein ou bloqué */ } }

export const story = {
  get introSeen() { return load().introSeen; },
  markIntroSeen() { const st = load(); st.introSeen = true; save(st); },
  isUnlocked(n) { return load().unlocked.includes(n); },
  // Renvoie true si le chapitre vient d'être débloqué (false s'il l'était déjà).
  unlock(n) {
    const st = load();
    if (st.unlocked.includes(n)) return false;
    st.unlocked.push(n); save(st); return true;
  },
};

// HTML d'un texte de l'histoire (contenu fixe, écrit ici : pas de saisie joueur).
export function storyHtml(part, label) {
  return `<span class="label">${label}</span><h2>${part.title}</h2>${part.art}${part.text.map((t) => `<p>${t}</p>`).join('')}${part.next ? `<p class="story-next">${part.next}</p>` : ''}`;
}
