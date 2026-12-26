# Rendre le mode zombies réaliste : quelle voie ?

Rapport v1.6.0 · 20 décembre 2026 · branche `claude/gallant-ptolemy-nn2g6i`

La question : le jeu doit marcher dans un **lieu fermé** (salon, garage) comme dans un **lieu ouvert** (rue calme, parc), avec des zombies qui ne traversent pas les meubles, qui se cachent derrière les murs, et des balles qui s'arrêtent sur les murs. Trois voies sont comparées.

> **Faits / hypothèses.** Ce qui est marqué ✅ a été construit et testé dans ce dépôt (tests automatiques et Chrome en émulation). Ce qui est marqué ⚠️ vient de connaissances générales sur les outils, non vérifiées en ligne pour ce rapport : prix et conditions sont **à vérifier** avant toute décision.

## Les trois voies

### (a) Web + carte simplifiée (ce qui est livré en v1.6) ✅

Le téléphone de l'hôte analyse le lieu une fois. Il en tire une carte légère : le contour, les meubles en boîtes et une grille de navigation. Cette carte part aux invités par le réseau du jeu (PeerJS). Les zombies sont simulés sur cette carte.

- **Android (Chrome)** : vrai scan 3D par WebXR (`immersive-ar` + `hit-test`, plans si disponibles).
- **iPhone (Safari)** : pas de WebXR AR. On passe par une visée guidée à la boussole ou par les dimensions de la pièce. C'est moins précis, mais ça marche.
- **Dehors** : tour de la zone au GPS, ou zone ronde.
- **Pendant la partie**, le jeu n'est pas dans une session AR. Les zombies sont placés grâce à la boussole et au GPS dehors, et grâce à l'alignement sur l'hôte dedans.

### (b) Application Unity : AR Foundation + Niantic Lightship ⚠️

Une application native Android et iOS :
- AR Foundation pilote ARCore (Android) et ARKit (iPhone) ;
- Lightship (Niantic) ajoute le maillage du lieu, l'occlusion par la profondeur, la navigation sur le maillage et le multijoueur partagé.

Les zombies seraient « collés au sol » pour de vrai et cachés par n'importe quel objet réel, pas seulement par les meubles connus de la carte.

### (c) Hybride

Le web reste la porte d'entrée : on joue tout de suite avec un lien, iPhone compris. Une petite application native, Android d'abord, sert de **scanner premium**. Elle produit une carte bien plus précise (maillage simplifié en boîtes, voire splats gaussiens pour l'aperçu 3D), au **même format** que la carte web (`js/arena.js`, version `v`). Le jeu web la reçoit et l'utilise sans changement.

## Comparaison

| Critère | (a) Web + carte | (b) Unity + AR Foundation + Lightship | (c) Hybride |
|---|---|---|---|
| **Zombies collés au sol** | Moyen : dérive de quelques mètres dehors (GPS), position fixe dedans après alignement | Très bon : suivi 6DoF du téléphone | Comme (a) en jeu, carte meilleure |
| **Occlusion** | Seulement les meubles et murs de la carte | Tout objet réel (profondeur, maillage) | Meubles de la carte, plus précis |
| **Lieu fermé** | Oui : scan 3D Android, guidé sur iPhone | Oui, très bon | Oui |
| **Lieu ouvert** | Oui (GPS) | Bon jusqu'à ~30–50 m, moins bon au-delà sans VPS | Oui |
| **Invités sans scan** | ✅ Oui (carte partagée + alignement) | Oui (ancres partagées / colocalisation) | Oui |
| **iPhone** | ✅ Oui (mode guidé, sans AR) | Oui (ARKit) | Oui en web ; app iOS plus tard |
| **Perf. Android milieu de gamme** | ✅ Bonne : carte légère, A* sur grille, BVH ; pas de caméra AR pendant le jeu | Correcte mais lourde : ARCore + profondeur + rendu Unity → chaleur et batterie | Comme (a) en jeu |
| **Installation** | Aucune : un lien | Store (Google Play, App Store) | Lien ; appli seulement pour qui veut mieux |
| **Coût** | 0 € (GitHub Pages, bibliothèques MIT) | ⚠️ Unity Personal gratuit sous un plafond de revenus ; Lightship : conditions et prix à vérifier ; comptes développeur ⚠️ (Google ~25 $ une fois, Apple ~99 $/an) | 0 € pour le web ; compte Google Play à prévoir pour l'appli |
| **Délai** | ✅ Fait (v1.6) | ⚠️ Estimation 2 à 4 mois pour refaire jeu, réseau, armes, histoire | ⚠️ 3 à 6 semaines pour un scanner Android minimal |
| **Risque** | Faible | Élevé : tout refaire, dépendance à un SDK tiers | Moyen, et limité au scanner |
| **Code actuel réutilisé** | 100 % | Presque rien (JS → C#) | 100 % du jeu |

## Ce que la v1.6 ne peut pas faire dans un navigateur (limites honnêtes)

1. **Pas de suivi de position dedans pendant la partie.** Le jeu ne tourne pas dans une session WebXR, car la caméra « classique » est nécessaire pour la détection des tenues et pour iPhone. Chaque joueur reste donc à son point d'alignement : il tourne sur lui-même, mais ses pas dans la pièce ne sont pas suivis.
2. **iOS n'a pas de WebXR AR.** Sur iPhone, l'analyse est guidée (boussole et inclinaison) : précision de l'ordre de 10 à 30 cm pour un coin visé à 2 m, moins bonne au-delà.
3. **Occlusion limitée aux objets de la carte.** Une personne qui passe devant un zombie ne le cache pas.
4. **Orientation de la carte = boussole de l'hôte.** Près d'objets métalliques, la boussole peut se tromper de 10 à 20°. Faire un 8 avec le téléphone aide à la recalibrer.
5. **Alignement manuel.** L'invité se place à droite de l'hôte. Un alignement par QR code affiché sur l'écran de l'hôte serait plus précis ; il n'est pas fait.

## Recommandation

**Garder la voie (a) maintenant, préparer la voie (c), ne pas lancer (b).**

- (a) est livrée, gratuite, testée et jouable tout de suite par un lien, iPhone compris. Le format de carte (`encodeArena` / `decodeArena`, versionné) est déjà la bonne « prise » pour brancher un meilleur scanner plus tard.
- (c) apporte l'essentiel du gain de réalisme, une carte précise, sans jeter le jeu. On ne la lance qu'après des tests réels sur téléphone qui montrent que la carte guidée ne suffit pas.
- (b) donnerait le meilleur rendu AR, mais coûte des mois de travail, fait dépendre le jeu d'un SDK tiers aux conditions à vérifier et passe par les stores. Ce n'est pas justifié tant que le gameplay n'est pas validé dehors.

**Prochaines améliorations web, sans dépense :** alignement par QR code ; sessions WebXR pendant la partie sur Android (suivi 6DoF et occlusion par la profondeur, quand l'API Depth est disponible) ; poids des zones de danger dans la densité des zombies.

*Aucun projet Unity n'a été créé. Aucune dépense n'a été engagée.*
