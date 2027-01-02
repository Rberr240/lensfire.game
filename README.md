<p align="center">
  <img src="assets/icon.svg" width="96" alt="">
</p>
<h1 align="center">LENSFIRE</h1>
<p align="center"><b>Le FPS dans la vraie vie : battle royale, capture du drapeau, roi de la colline.</b><br>Ton téléphone est ton arme, la caméra reconnaît les corps de tes amis.</p>

<p align="center">
  <img src="docs/hud.png" width="820" alt="Vue de jeu : la caméra détecte les joueurs, l'arme est visible à l'écran">
</p>

> **Fork de [Lensfire](https://github.com/MonsieurIpip/lensfire) par MonsieurIpip** (licence MIT, conservée).
> Ce fork ajoute un **mode zombies en coopération** : zombies virtuels en réalité augmentée, bouton de tir,
> XP et niveaux, objets à ramasser, missions, base personnelle et sons. Voir [Mode zombies](#mode-zombies-fork).

Lensfire est un jeu de tir en réalité augmentée qui se joue **dans le navigateur du téléphone**, tenu à la verticale ou à l'horizontale. Pas d'application à installer, pas de compte, pas de serveur : tu partages un lien, tes amis l'ouvrent, et la partie commence.

## ▶ [Jouer maintenant : monsieuripip.github.io/lensfire](https://monsieuripip.github.io/lensfire/)

À ouvrir sur téléphone, dans Chrome (Android) ou Safari (iPhone).

## Sommaire

- [Comment on joue](#comment-on-joue)
- [Modes de jeu](#modes-de-jeu)
- [Mode zombies (fork)](#mode-zombies-fork)
- [Fonctionnalités](#fonctionnalités)
- [Captures d'écran](#captures-décran)
- [Armes et règles](#armes-et-règles)
- [Héberger le jeu sur GitHub Pages](#héberger-le-jeu-sur-github-pages)
- [Comment ça marche techniquement](#comment-ça-marche-techniquement)
- [Lancer le projet en local](#lancer-le-projet-en-local)
- [Personnaliser le jeu](#personnaliser-le-jeu)
- [Limites connues et dépannage](#limites-connues-et-dépannage)
- [Sécurité et bon sens](#sécurité-et-bon-sens)
- [Licence](#licence)

## Comment on joue

1. **Chacun vient avec une tenue reconnaissable.** Le jeu identifie chaque joueur à sa tenue (haut et bas), aidé par le GPS et la boussole. Des hauts de couleurs bien différentes donnent le meilleur résultat.
2. Un joueur ouvre le jeu, entre son pseudo et touche **Créer une partie**. Il obtient un code à 5 caractères et un bouton **Partager le lien**.
3. Les autres ouvrent le lien (ou tapent le code) et arrivent dans le salon.
4. Dans le salon, touche **Scanner une tenue**, vise un joueur de la tête aux genoux, choisis son nom et valide. Faites-le pour chaque joueur. À défaut, chacun peut choisir la couleur de son haut dans la palette.
5. L'hôte choisit le **mode de jeu**, règle la partie (durée, zone, points de vie, temps pour se cacher) et la lance.
6. Tout le monde se disperse pendant le compte à rebours, puis c'est parti : **vise un corps, touche l'écran pour tirer**. En battle royale, le dernier en vie gagne.

Pour essayer seul, le **mode entraînement** compte n'importe quel corps visible comme une cible.

## Modes de jeu

L'hôte choisit le mode dans les réglages du salon.

| Mode | Équipes | But |
| --- | --- | --- |
| **Battle royale** | chacun pour soi | Être le dernier en vie. Zone GPS qui rétrécit, puis tempête finale. |
| **Capture du drapeau** | Rouge contre Bleue | Aller toucher le drapeau adverse et le ramener à sa base. 3 captures pour gagner. |
| **Roi de la colline** | Rouge contre Bleue | Tenir la colline sans adversaire dessus : 1 point par seconde, 120 points pour gagner. |

| Capture du drapeau | Roi de la colline |
| --- | --- |
| <img src="docs/ctf.png" alt="Capture du drapeau : score, direction du drapeau ennemi, porteur signalé par un fanion"> | <img src="docs/koth.png" alt="Roi de la colline : score, direction et état de la colline"> |

**Les équipes.** Dans les deux modes à objectif, les joueurs sont répartis automatiquement entre l'équipe Rouge et l'équipe Bleue à leur arrivée, et chacun peut changer avec **Changer d'équipe**. En jeu, les cadres et les noms prennent la couleur de l'équipe, les coéquipiers sont marqués « Allié » et on ne peut pas les blesser. Un joueur éliminé **réapparaît après 10 secondes**, chargeurs pleins. Il n'y a ni zone ni tempête : la partie s'arrête à la fin du chrono, et l'équipe qui a le plus de points gagne (égalité possible).

**Les points GPS.** Les drapeaux et la colline n'existent pas physiquement : ce sont des positions GPS, posées dans le salon avant de lancer.

- *Capture du drapeau.* Un joueur de chaque équipe va à l'endroit choisi pour sa base et touche **Poser le drapeau ici**. Si un drapeau n'est pas posé, les bases sont placées à 60 m au nord et au sud de l'hôte au lancement.
- *Roi de la colline.* N'importe quel joueur va à l'endroit voulu et touche **Poser la colline ici**. Sinon, la colline est la position de l'hôte au lancement.

**Capture du drapeau, en détail.** On ramasse le drapeau adverse en s'en approchant à moins de 12 m. On marque en revenant à moins de 12 m de sa propre base, à condition que son propre drapeau y soit. Si le porteur est éliminé, le drapeau tombe sur place : un adversaire peut le reprendre, un coéquipier du drapeau le renvoie à sa base en le touchant, et il y retourne seul au bout de 30 secondes. Le porteur est signalé par un fanion au-dessus de son cadre et son écran est bordé d'or.

**Roi de la colline, en détail.** La colline est un cercle de 15 m de rayon. Chaque seconde où une seule équipe a des joueurs en vie dessus, elle gagne 1 point. Si les deux équipes y sont, elle est contestée et personne ne marque.

**Trouver l'objectif.** Sous le chrono, un bandeau indique l'objectif du moment, sa distance et, avec la boussole, une flèche dans sa direction. Les drapeaux (D), les bases (B) et la colline (C) apparaissent aussi sur la minimap.

| Salon en capture du drapeau | Fin de partie par équipes |
| --- | --- |
| <img src="docs/lobby-ctf.png" alt="Salon : équipes, règles du mode et pose du drapeau"> | <img src="docs/end-ctf.png" alt="Fin de partie : score des équipes, captures, kills et dégâts"> |

## Fonctionnalités

- **Trois modes de jeu** : battle royale, capture du drapeau et roi de la colline, les deux derniers en équipes avec réapparition.

- **Détection des corps en temps réel** avec la caméra arrière (MediaPipe Pose), jusqu'à 5 personnes à l'écran, avec suivi d'une image à l'autre.
- **Détection à longue portée en visée** : quand tu vises, le jeu analyse le centre de l'image agrandi.
- **Tir au toucher** : touche l'écran n'importe où pour tirer, reste appuyé pour le tir automatique.
- **Armes en 3D** à la première personne, avec recul, flash de bouche, visée et animation de rechargement.
- **Reconnaissance des joueurs par la tenue** : scan du haut et du bas avec la caméra.
- **GPS et boussole** : en extérieur, le jeu sait où se trouve chaque joueur et dans quelle direction tu vises, ce qui départage deux tenues proches.
- **Zones de dégâts** : tête ×2, torse ×1, bras et jambes ×0,6.
- **Trois armes** : fusil, sniper avec lunette et zoom, pistolet aux munitions illimitées.
- **Visée** : un bouton pour zoomer et réduire la dispersion.
- **Bouclier et points de vie**, avec des **kits de soin** (4 secondes sans tirer).
- **Récompenses d'élimination** : bouclier, munitions et kit de soin.
- **Ravitaillement** pour tous les survivants toutes les 90 secondes.
- **Minimap radar** dans le HUD, orientée selon la boussole : ta position, la zone, et tes coéquipiers en mode équipes.
- **Bonus radar** : pendant 8 secondes, les ennemis apparaissent sur la minimap et au-dessus de leur position réelle dans la caméra, avec leur nom et leur distance, même cachés derrière un mur. Les joueurs repérés sont prévenus.
- **Zone GPS qui rétrécit** autour du point de départ, puis **tempête finale** qui force la fin de partie.
- **Multijoueur jusqu'à 10 joueurs**, en pair-à-pair, par lien ou code.
- **Fil des éliminations**, indicateur de cible sous le viseur, écran de fin avec classement, kills et dégâts.
- **Mode spectateur** une fois éliminé.
- **Sons et vibrations** générés par le navigateur, sans fichier audio.
- **Mode entraînement** solo.

## Captures d'écran

| Accueil | Salon |
| --- | --- |
| <img src="docs/home.png" alt="Écran d'accueil"> | <img src="docs/lobby.png" alt="Salon : code de partie, couleurs et joueurs"> |

| Radar actif | |
| --- | --- |
| <img src="docs/radar.png" alt="Radar actif : les ennemis apparaissent sur la minimap et dans la caméra"> | La minimap en haut à gauche suit la boussole. Pendant un scan, Léa et Max sont des points de couleur sur la carte, et Sofia, cachée derrière les arbres à 60 m, est signalée dans la vue caméra. |

| Lunette du sniper | Fin de partie |
| --- | --- |
| <img src="docs/scope.png" alt="Visée à la lunette"> | <img src="docs/end.png" alt="Classement de fin de partie"> |

Les captures de jeu viennent du mode démo (`?demo=hud`), qui remplace la caméra par un décor dessiné. Les armes sont les vrais modèles 3D du jeu.

## Armes et règles

| Arme | Dégâts | Chargeur | Réserve | Cadence | Particularité |
| --- | --- | --- | --- | --- | --- |
| Fusil | 10 | 30 | 90 | automatique | polyvalent, dispersion moyenne |
| Sniper | 60 | 5 | 15 | 1 tir / 1,3 s | lunette ×3,5, précis seulement en visée |
| Pistolet | 14 | 12 | illimitée | coup par coup | arme de secours |

| Règle | Valeur |
| --- | --- |
| Points de vie | 60, 100 ou 200 (au choix de l'hôte) |
| Bouclier | 50 au départ, +25 par élimination |
| Kits de soin | 2 au départ, 3 maximum, +50 PV chacun |
| Élimination | +25 bouclier, +30 balles de fusil, +3 de sniper, +1 soin, +1 radar |
| Ravitaillement | toutes les 90 s : munitions, +1 soin et +1 radar |
| Radar | 1 charge au départ, 2 maximum, +1 par élimination et par ravitaillement ; scan de 8 s, portée affichée 80 m |
| Hors zone | 5 PV par seconde |
| Tempête finale | 4 PV par seconde pour tout le monde |
| Réapparition (modes à objectif) | 10 s après l'élimination |

**La zone.** Si l'hôte l'active et que son GPS répond, le centre de la zone est sa position au lancement. Le rayon passe de la taille choisie (60, 150 ou 300 m) à 12 m sur la durée de la partie. La tempête démarre une minute après la fin du chrono. Sans zone, la tempête démarre dès la fin du chrono.

## Héberger le jeu sur GitHub Pages

Le jeu est un site 100 % statique, il n'y a rien à compiler.

1. Sur GitHub, ouvre **Settings → Pages** du dépôt.
2. Dans **Build and deployment**, choisis **Source : Deploy from a branch**.
3. Sélectionne la branche **`main`** et le dossier **`/ (root)`**, puis **Save**.
4. Après une à deux minutes, le jeu est en ligne sur `https://<ton-pseudo>.github.io/lensfire/`.

GitHub Pages est gratuit pour les dépôts publics. Le HTTPS fourni par GitHub Pages est indispensable : sans lui, le navigateur refuse l'accès à la caméra et au GPS.

Pour mettre le jeu à jour, il suffit de pousser sur `main`.

## Comment ça marche techniquement

```
index.html            Tous les écrans (accueil, salon, jeu, fin)
css/style.css         Styles et animations
js/main.js            Interface, boucle de jeu, HUD, tir
js/vision.js          Détection des corps et test de visée
js/color.js           Reconnaissance des joueurs (tenue + GPS)
js/compass.js         Boussole : direction visée par la caméra
js/radar.js           Minimap et repères radar
js/drone3d.js         Drone ennemi, construit en code
js/fx3d.js            Explosions, fumée et poussière
js/weapon3d.js        Arme en 3D à la première personne
js/host.js            Règles de la partie (tourne chez l'hôte)
js/net.js             Connexions pair-à-pair
js/audio.js           Effets sonores synthétisés
js/config.js          Tous les réglages : armes, dégâts, règles
js/demo.js            Mode démo sans caméra
assets/               Icône et modèles 3D des armes (glTF)
vendor/               Bibliothèques et modèle de détection embarqués
```

**Détection des corps.** [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) tourne dans le navigateur (WebAssembly + GPU) et renvoie 33 points par personne. `vision.js` en tire des formes simples : un cercle pour la tête, une capsule pour le torse, des segments pour les membres. Un tir touche si le point visé tombe dans l'une de ces formes. Aucune image ne quitte le téléphone.

Trois mécanismes rendent la détection plus fiable :

- *Deux modèles.* Le jeu démarre avec le modèle « full », plus précis de loin et de profil. Il mesure le temps d'analyse et bascule tout seul sur le modèle « lite », plus rapide, si le téléphone ne suit pas.
- *Suivi.* Chaque corps est suivi d'une image à l'autre. S'il est perdu un court instant (jusqu'à 0,35 s), il reste visible et touchable, et l'identité du joueur est décidée par un vote sur plusieurs images au lieu d'une seule.
- *Zoom en visée.* Quand tu vises, seul le centre de l'image est analysé, agrandi. Un joueur lointain occupe ainsi plus de place et est détecté de plus loin, surtout à la lunette du sniper.

Les seuils sont dans `DETECTION` (`js/config.js`).

**Qui ai-je touché ?** Deux indices sont combinés.

1. *La tenue.* Pendant le scan, la détection du corps repère le torse et les cuisses du joueur visé, et le jeu enregistre la couleur moyenne du haut et du bas. En partie, il relève la tenue de chaque corps détecté et la compare à celles des joueurs. La comparaison porte surtout sur la teinte, pour rester stable entre l'ombre et le soleil, et le haut compte plus que le bas.
2. *Le GPS et la boussole.* Chaque téléphone connaît sa position et la direction de sa caméra. Quand tu vises un corps, le jeu calcule dans quelle direction il se trouve et regarde quels joueurs sont réellement par là. Un joueur situé dans la bonne direction gagne un bonus, un joueur situé ailleurs prend une pénalité. Cet indice n'est utilisé qu'à plus de 6 mètres, car en dessous l'erreur du GPS est trop grande.

La tenue décide, le GPS départage. À deux joueurs, tout corps visé est considéré comme l'adversaire.

**Armes 3D.** Les armes sont des modèles glTF affichés avec [three.js](https://threejs.org/) dans un calque transparent au-dessus de la caméra.

**Multijoueur sans serveur.** Les téléphones se parlent directement en WebRTC grâce à [PeerJS](https://peerjs.com/). Le téléphone de l'hôte fait autorité : il reçoit les tirs, calcule les dégâts, gère la zone et diffuse l'état de la partie chaque seconde. Seule la mise en relation initiale passe par le serveur public gratuit de PeerJS.

**Positions.** Pendant la partie, chaque téléphone envoie sa position GPS à l'hôte toutes les 2 secondes. L'hôte s'en sert pour la zone et la redistribue aux téléphones des joueurs pour la reconnaissance et le radar. Les positions des ennemis ne sont affichées que pendant un scan radar. Elles ne sortent pas de la partie et ne sont pas enregistrées.

**Modes à objectif.** Toute la logique tourne chez l'hôte, dans `js/host.js` : chaque seconde, il compare les positions GPS des joueurs en vie aux drapeaux et à la colline, fait avancer le score et diffuse l'état. Les téléphones ne font qu'afficher. La précision dépend donc du GPS (5 à 15 m), d'où des rayons de 12 et 15 m.

**Radar.** `js/radar.js` projette les positions GPS sur la minimap (rayon de 80 m, les joueurs plus loin sont des flèches au bord) en la faisant tourner selon le cap de la boussole. Pendant un scan, chaque ennemi situé dans le champ de la caméra (environ 65°) reçoit un repère à l'horizontale qui correspond à sa direction réelle. Un ennemi déjà reconnu à l'image garde son étiquette habituelle. L'hôte décompte les charges et la durée du scan, et prévient les joueurs repérés.

## Lancer le projet en local

N'importe quel serveur de fichiers statiques convient :

```bash
git clone https://github.com/MonsieurIpip/lensfire.git
cd lensfire
python3 -m http.server 8000
```

Puis ouvre `http://localhost:8000`. La caméra fonctionne sur `localhost`, mais pour tester sur un téléphone il faut du HTTPS (GitHub Pages, ou un tunnel comme `cloudflared` ou `ngrok`).

Le mode démo permet de travailler l'interface sans caméra ni réseau : `?demo=hud`, `?demo=scope`, `?demo=radar`, `?demo=lobby`, `?demo=end`, `?demo=ctf`, `?demo=koth`, `?demo=lobby-ctf`, `?demo=end-ctf`.

## Personnaliser le jeu

Tout l'équilibrage est dans [`js/config.js`](js/config.js) : dégâts, chargeurs, cadence, dispersion et zoom de chaque arme, multiplicateurs tête/torse/membres, soins, récompenses, radar (`radarStart`, `radarMax`, `radarTime`, `radarRange`), vitesse de la zone et de la tempête, tolérance de reconnaissance des couleurs (`COLOR_MATCH_MAX`). Les modes à objectif se règlent dans `OBJ` (délai de réapparition, rayons, captures et points pour gagner) et les équipes dans `TEAMS`.

Pour ajouter une arme, ajoute une entrée dans `WEAPONS`, son nom dans `WEAPON_ORDER`, un modèle `.glb` dans `assets/models/` (déclaré dans `js/weapon3d.js`) et un son dans `js/audio.js`.

## Limites connues et dépannage

- **La caméra ne démarre pas.** Il faut ouvrir le jeu en HTTPS, dans Chrome (Android) ou Safari (iPhone), et autoriser la caméra. Les navigateurs intégrés à Instagram, Snapchat ou Messenger bloquent souvent la caméra : ouvre le lien dans le vrai navigateur.
- **Impossible de rejoindre la partie.** Les connexions directes entre téléphones passent mal sur certains réseaux mobiles (4G/5G) et Wi-Fi d'entreprise ou d'école. Le plus fiable est d'être tous sur le même Wi-Fi ou sur le partage de connexion d'un des joueurs. Pour jouer partout, ajoute un serveur TURN dans `ICE_SERVERS` (`js/config.js`).
- **« Joueur non reconnu ».** Les tenues sont trop proches ou la lumière trop faible. Scannez les tenues sur le lieu de la partie, dans la même lumière. Évitez deux joueurs en noir, gris ou blanc. Le salon signale les tenues trop proches.
- **Boussole.** Elle est sensible au métal et aux aimants (coques, voitures) et moins fiable sur iPhone tenu à l'horizontale. Quand le GPS et la boussole sont actifs, une petite icône de boussole apparaît à côté de ton pseudo en jeu. Sinon, seule la tenue est utilisée.
- **Portée.** Sans viser, la détection fonctionne bien jusqu'à une dizaine de mètres, moins dans la pénombre. En visée, et surtout à la lunette, elle porte nettement plus loin parce que le jeu analyse le centre de l'image agrandi. La portée réelle dépend de la caméra et de la lumière.
- **L'hôte doit rester dans la partie.** Si son téléphone se verrouille ou quitte la page, la partie s'arrête pour tout le monde.
- **Modes à objectif.** Ils reposent entièrement sur le GPS : à jouer dehors, avec la localisation autorisée sur tous les téléphones. Un joueur sans GPS peut tirer mais ne peut ni prendre un drapeau ni tenir la colline. Espacez les bases d'au moins 50 m.
- **GPS.** La précision est de 5 à 15 m en extérieur et mauvaise en intérieur : désactive la zone pour jouer dedans. En intérieur, la reconnaissance repose sur la tenue seule.
- **Radar.** Il dépend du GPS de chacun : un joueur sans GPS (ou en intérieur) n'apparaît pas, et la position affichée peut avoir 5 à 15 m d'erreur. Le bouton refuse le scan tant que ton propre GPS ne répond pas, sans consommer de charge.
- **Triche.** Le jeu fait confiance aux téléphones des joueurs. C'est fait pour jouer entre amis.
- **iPhone.** Pas de plein écran ni de vibrations dans Safari. « Ajouter à l'écran d'accueil » donne une vue plus immersive.
- **Batterie.** Caméra, détection et GPS consomment beaucoup. Prévoyez de la charge.

## Mode zombies (fork)

Choisis **Zombies · coopération** dans le salon (l'hôte peut lancer seul), ou touche **Jouer** sur l'accueil : solo (sans réseau), duo ou trio.

- **Zombies en AR.** Des zombies 3D (corps sculpté pour le jeu) apparaissent à 14–30 m autour des joueurs et marchent vers le plus proche. Ils sont placés grâce au GPS (position) et à la boussole (direction et inclinaison du téléphone) : ce n'est pas de l'AR « collée au sol » comme ARKit/ARCore, les zombies peuvent glisser de quelques mètres quand le GPS bouge.
- **Coopération.** L'hôte (`js/host.js`) simule les zombies 4 fois par seconde et envoie leur état aux autres téléphones 2 fois par seconde ; chaque téléphone interpole leur mouvement. Pas de tir entre joueurs.
- **Tir et XP.** Bouton **FEU** (ou toucher l'écran). Tête ×2. Zombie 10 XP, coureur 15, brute 35, +5 pour un tir à la tête mortel. L'XP et le niveau sont gardés dans le téléphone (`localStorage`).
- **Vagues.** 4 zombies à la vague 1, +2 par vague, coureurs dès la vague 3, brutes dès la vague 5. Victoire si vous tenez jusqu'à la fin du temps, défaite si tout le monde tombe en même temps (réapparition après 15 s sinon).
- **Objets.** Munitions, trousse de soin, bouclier, cristal d'XP : lâchés par les zombies (35 %) ou posés au sol toutes les 25 s. On les ramasse en marchant dessus (5 m) ou en les visant à moins de 12 m puis **Ramasser**.
- **Missions.** Tue 10 zombies → Ramasse 3 objets → 5 tirs à la tête mortels → Tue 25 zombies, avec bonus d'XP.
- **Base.** « Poser ma base ici » (salon ou bouton Base en jeu) enregistre ta position GPS dans le téléphone. En mode zombies, à moins de 12 m de ta base : +3 PV/s et munitions toutes les 30 s. Elle apparaît dans la caméra (maison + faisceau) et sur la minimap.
- **Sons et vibrations.** Grognements spatialisés (volume selon la distance, gauche/droite selon la direction), attaques, morts, ramassage, XP, niveau, mission, vague. Tous les sons sont synthétisés à la volée (Web Audio), sans fichier tiers : aucun droit d'auteur.
- **Chat écrit et vocal (tous les modes).** Discussion dans le salon, et en jeu via le bouton bulle (messages libres ou rapides : « À l'aide ! », « Zombies ici ! »…). « Activer ma voix » (salon) ou le bouton micro (en jeu) partage ton micro avec tout le salon par WebRTC (PeerJS, appels directs entre téléphones) ; un second appui coupe ton micro. On entend les autres sans activer son micro. Utilisez des écouteurs pour éviter l'écho. Pas de vocal en solo.
- **Histoire.** Un virus s'est répandu au Maroc. Au premier lancement du mode zombies, une **cinématique 3D** d'environ 37 s (« Jour zéro ») se joue comme un début de film : ville de nuit, caméra en mouvement, infectés qui avancent, sous-titres lus en voix off (synthèse vocale du téléphone), musique et sons générés, bouton « Passer ». Code dans `js/cinematic.js`, sans fichier vidéo. Une **mission secrète** est cachée dans chaque partie : survivre jusqu'à la vague 3 sans être éliminé et sans retourner à sa base après l'avoir quittée. Elle débloque le **chapitre 1** (« La fréquence 7 »), lisible en fin de partie puis à tout moment depuis **Histoire** sur l'accueil. Textes et illustrations (SVG) dans `js/story.js`, progression gardée dans le téléphone.
- **Armes réalistes (mode zombies).** Pistolet, fusil d'assaut, fusil à pompe (8 plombs, dégâts qui baissent avec la distance) et sniper à verrou, modélisés directement en code (`js/guns.js`, matériaux PBR, éclairage d'environnement). Recul à ressort, flash et fumée, douilles éjectées, culasse/pompe/verrou animés, chargeur qui tombe au rechargement, sons détaillés (chargeur sorti, inséré, culasse). Débloquées avec le niveau : pistolet (1), fusil (2), fusil à pompe (3), sniper (5) (`WEAPON_UNLOCK`).
- **Tableau de bord.** « Mon profil » sur l'accueil (ou toucher la ligne de profil) : niveau, rang, barre d'XP, zombies tués, tirs à la tête, précision, record de vague, missions, parties, temps de jeu, armes (débloquées ou niveau requis), chapitres de l'histoire et base.
- **Sans boussole.** Si le téléphone n'envoie pas d'orientation (ordinateur, capteur bloqué), on tourne la vue en faisant glisser le doigt ; un toucher court tire. Le GPS est lissé (zone morte et filtre selon la précision).
- **Analyser le lieu (v1.6, l'hôte seulement).** Avant une partie zombies, celui qui lance la partie analyse le lieu ; ceux qui rejoignent avec le code reçoivent sa carte et ne scannent rien. Écran en 3 étapes (`js/scan.js`) :
  1. **Lieu** : fermé ou ouvert, deviné par la précision GPS (bonne → dehors, mauvaise ou absente → dedans) et confirmé par le joueur.
  2. **Analyse** : *Android* (WebXR `immersive-ar` + `hit-test`) : scan 3D de 30 à 60 s, plusieurs rayons par image, sol, murs et meubles en points 3D, plans détectés si le téléphone le permet, toucher l'écran pour marquer un meuble. *iPhone et autres* (pas de WebXR AR dans Safari) : visée guidée à la boussole (on vise le pied de chaque coin, la distance vient de l'inclinaison du téléphone), ou dimensions de la pièce. *Dehors* : tour de la zone à pied au GPS, ou zone ronde de 10 à 60 m.
  3. **Carte** : plan avec le chemin d'un zombie, qualité en %, conseils, « Recommencer », « Voir le lieu en 3D ».
- **Carte simplifiée** (`js/arena.js`, testée dans `tests/`) : contour, obstacles en boîtes (hauteur → bas ou haut), grille de navigation (0,25 m dedans, 0,5–1 m dehors). Envoyée aux invités en JSON compact versionné (`v`, valeurs vérifiées et bornées), la grille est recalculée chez eux.
- **Invités et alignement.** Dans un lieu fermé, le GPS est trop imprécis : chaque invité se place juste à droite de l'hôte, regarde dans la même direction et touche **Aligné**. Dehors, le GPS place chacun.
- **Zombies sur la carte.** Apparition hors de vue des joueurs et dans la zone ; chemin A* (8 directions, sans couper les coins, lissé) qui contourne les meubles ; zombies cachés derrière un grand meuble ou un mur ; balles arrêtées par les murs (étincelles, son de ricochet) grâce à three-mesh-bvh ; nombre de zombies selon la surface ; minimap avec le contour et les obstacles.
- **Jouer sans scanner (v1.7.1).** « Jouer » → « Autour de moi » démarre directement ; « Mon lieu » ouvre l'analyse et « Mes cartes ». Dans le salon, l'analyse est facultative.
- **Joueur seul (v1.7.1).** Réglages `SOLO` dans `js/config.js` : 2 zombies à la vague 1, devant le joueur, à 18–26 m, puis un arc de plus en plus large ; dégâts divisés par deux. Des flèches avec la distance montrent les zombies hors champ.
- **Vertical et caméra (v1.7.1).** Le jeu se joue dans les deux sens (le champ de la caméra est recalculé). Un seul flux caméra est ouvert, partagé entre le salon, l'analyse et la partie, et coupé sur l'accueil.
- **La médina (v1.8, agrandie en v2.0 : 56 × 72 m).** Ruelle d'entrée, place à la fontaine, souk couvert, cour des tanneurs, ruelles bleues, grande porte, minaret comme repère. Les rues cachées par les maisons ne sont pas dessinées. Carte solo intégrée, en 3D plein écran : ni caméra, ni GPS, ni scan. Joystick pour marcher, doigt ou gyroscope pour regarder. Plan dans `js/maps.js`, décor dans `js/medina.js` (éclairage des lanternes calculé au chargement), textures CC0 dans `assets/maps/` (voir `CREDITS.md`).
- **Le port de Tanger (v2.2, 64 × 64 m).** Entrée de la douane, parc à conteneurs, hangar où l'on entre par quatre portes, quai avec portique et cargo. Les compagnies et le navire sont inventés. Plan dans `js/maps.js`, décor dans `js/port.js`, sans nouvelle image à télécharger (tout est dessiné par le code ou repris de la médina). Les outils communs aux décors (lumière calculée au chargement, masquage) sont dans `js/decor.js`. Pour ajouter une carte : un plan et une entrée dans `MAPS`, son id dans `BUILTIN.ids`, un module de décor avec `build()`, une vignette dans le menu.
- **La kasbah du désert (v2.3, 60 × 60 m).** Porte fortifiée, village de pisé, cour des caravanes, place du puits, grande kasbah, koubba et palmeraie, au coucher du soleil. Les ombres du soleil sont calculées au chargement (`SUN` et `casters`). Plan dans `js/maps.js`, décor dans `js/kasbah.js`, objets communs avec la médina dans `js/props.js`.
- **L'Atlas enneigé (v2.6, 60 × 60 m).** Village de montagne au petit matin : chalets de pierre, cédraie, place du brasero, hôtel, lac gelé et télésiège, sous la neige qui tombe. L'hôtel est inventé. Plan dans `js/maps.js`, décor dans `js/atlas.js`, sans nouvelle image sauf la vignette.
- **Menu « Jouer », duo et trio (v2.1).** On choisit les joueurs (solo, duo, trio), le lieu, puis la difficulté ; le choix est gardé. En duo et trio, le jeu crée un salon de 2 ou 3 places déjà réglé : l'ami ouvre le lien et entre. La médina se joue à plusieurs, chacun sur son téléphone, où qu'il soit. Équilibrage dans `SQUADS` (`js/config.js`).
- **Commandes et visée (v2.0, `js/controls.js`).** Chaque doigt garde son rôle (marche, regard, tir) et les boutons réagissent dès l'appui, même joystick tenu. Le joystick se pose sous le pouce gauche ; glisser depuis FEU ou Viser tourne la vue. Réglages (accueil ou bouton en jeu) : visée au doigt ou en bougeant le téléphone, aide à la visée aucune / légère / forte, vitesse du regard. L'aide ne s'applique qu'aux zombies visibles, jamais entre joueurs.
- **Nouveaux zombies (v1.9).** Corps sculpté et articulé (genoux, coudes, mains), vêtements déchirés, peau et tenues variées, marche accordée à la vitesse réelle, griffure et chute. Le tir à la tête suit la vraie position de la tête.
- **Colosse (v1.8).** Un boss toutes les 5 vagues (`ZOMBIE.bossEvery`), avec barre de vie et objet garanti.
- **Son 3D (v1.8).** Les zombies s'entendent devant, derrière, à gauche ou à droite (HRTF, à écouter au casque).
- **Score et classement (v1.8).** 10 points par XP, 100 par vague. Le classement est gardé dans chaque téléphone ; « Défier un ami » envoie un lien avec le pseudo, le score et la vague. Il n'y a pas de serveur : un score reçu par lien n'est pas vérifié.
- **Installation et hors ligne (v1.8).** `sw.js` prend toujours la version en ligne et ne sert le cache que sans connexion.
- **Réglages (v2.4).** 200 réglages en neuf pages (commandes, visée, affichage, graphismes, son, accessibilité, caméra AR, jeu, règles zombies), avec recherche, cinq profils tout prêts, retour à l'origine et code à copier vers un ami. L'écran est le même à l'accueil et en pleine partie. Tout est déclaré dans `js/settings.js` : ajouter un réglage = une ligne, sa lecture `opt.<id>` là où il agit, ses traductions dans `js/settings-lang.js`. `tests/settings.test.mjs` refuse un réglage qui ne sert à rien ou qui n'est pas traduit.
- **Drone ennemi (v2.5, `js/drone3d.js`).** Dès la vague 3, trois au plus en vol. Il contourne les murs, garde ses distances et annonce son tir par un rayon rouge : le toucher ou se cacher l'annule. Part réglable de 0 à 300 %.
- **Image à la carte (v2.5).** Niveaux Bas, Moyen, Haut et Ultra (page Graphismes), et chaque effet a son réglage : ombres réelles, relief, pierres mouillées, contour des zombies, explosions et poussière (`js/fx3d.js`).
- **Arme (v2.5).** Viseur à point rouge et munitions affichées sur l'arme, réglables.
- **Règles zombies (v2.4).** L'hôte peut changer 28 règles (vie et vitesse des zombies, munitions, vague de départ, une seule vie…). Elles sont vérifiées par l'hôte et envoyées aux invités ; ces parties ne comptent pas dans le classement.
- **Qualité (v1.8).** Réglages : automatique (baisse si le jeu reste sous 26 images par seconde), haute ou basse, et compteur FPS.
- **Langues (v1.8).** Français, darija, arabe : textes dans `js/lang.js`. Les écrans d'analyse du lieu, « Test dehors » et les messages propres au battle royale restent en français.
- **Cartes enregistrées (v1.7).** « Utiliser cette carte » garde le lieu dans le téléphone comme **base de jeu**, avec un nom (12 cartes au plus, `localStorage`, quelques Ko chacune). Au prochain « Analyser le lieu ou choisir une carte », la liste **Mes cartes** permet de rejouer sans rescanner. ⇪ envoie la carte en fichier `.lensfire.json` (feuille de partage du téléphone) ; « Importer une carte » la relit (format versionné, valeurs vérifiées). Aucun serveur.
- **Joueur à distance (v1.7).** Un invité qui n'est pas dans le lieu coche **Je joue à distance** dans le salon (possible seulement quand l'hôte a une carte). En jeu, il garde sa caméra allumée et voit la pièce de l'hôte dessinée par-dessus (sol carrelé, murs, meubles) ; il regarde autour en tournant le téléphone (boussole et gyroscope, ou glisser le doigt) et se déplace au **joystick** (ou ZQSD / flèches sur ordinateur), à 1,6 m/s, en glissant le long des murs. Sa position est envoyée 8 fois par seconde et **vérifiée par l'hôte** (vitesse maximale, jamais dans un mur ou un meuble). L'hôte publie la position de chacun sur la carte : les joueurs sur place voient les joueurs à distance en **avatar**, et le joueur à distance voit tout le monde. Zombies, tirs, murs, objets, missions : tout fonctionne pareil pour lui.
- **Foule Recast :** les zombies se déplacent avec Recast/Detour (`js/nav.js`), chargé chez l'hôte quand une carte est utilisée : ils ne se superposent plus. `?nav=astar` revient à l'ancien calcul pour comparer ; c'est aussi le repli si le chargement échoue.
- **Démo lieu scanné :** `?demo=splat` (ou « Voir le lieu en 3D » après une analyse) affiche le lieu en splats gaussiens avec [Spark](https://github.com/sparkjsdev/spark), chargé seulement à ce moment-là. « Ouvrir mon scan » lit un fichier `.ply` / `.spz` / `.splat` exporté d'une appli de scan, sans l'envoyer nulle part.
- **Design « Jour zéro ».** Palette nuit marocaine (fond #0a0b0d, chaux, rouge #e0453a, ocre #e0a458, vert toxique #9be15d), motif khatam en fond, logo SVG, titres condensés en capitales, contrastes forts pour le plein soleil.
- **Démo sans caméra :** `?demo=zombies` lance une vraie partie locale sur un décor peint (utile sur ordinateur).

Réglages dans `js/config.js`, section « ÉQUILIBRAGE DU MODE ZOMBIES » : `ZOMBIE`, `DIFFICULTY` (Facile / Normal / Difficile, choisi par l'hôte dans le salon), `ITEMS`, `MISSIONS`, `BASE`, `GPS_FILTER` (points GPS trop imprécis ignorés).

### Préparer un test dehors

Sur l'accueil, **Test dehors** ouvre un guide :

1. **Vérifier mon téléphone** : HTTPS, caméra arrière, précision GPS, boussole, 3D, micro, vibrations, avec la solution en cas de problème.
2. **Avant de sortir** : batterie, écouteurs, lieu dégagé, même réseau.
3. **Liste de tests** à cocher (jeu à la verticale, analyse d'un lieu fermé, carte enregistrée, joueur à distance, d'un lieu ouvert, invité sans scan, zombies et murs, zombies solo, coopération, XP, objets, base, histoire, chat/voix, sons, difficulté, battle royale, batterie) et une zone de remarques, gardées dans le téléphone.
4. **Copier le rapport** : résultats + appareil + remarques, à coller dans un message.

## Sécurité et bon sens

- Jouez dans un endroit sûr : pas près d'une route, d'un escalier ou d'un plan d'eau. On regarde son écran, pas ses pieds.
- Un groupe qui se « vise » avec des téléphones peut inquiéter. Évitez les lieux très fréquentés et prévenez les gens autour.
- Ne filmez pas les personnes qui ne jouent pas. Le jeu n'enregistre et n'envoie aucune image.

## Licence

[MIT](LICENSE).

Contenus tiers embarqués :

- [MediaPipe Tasks Vision](https://github.com/google-ai-edge/mediapipe) (Apache 2.0), [PeerJS](https://github.com/peers/peerjs) (MIT) et [three.js](https://github.com/mrdoob/three.js) (MIT), dans `vendor/`.
- Armes 3D : modélisées par le code de ce fork (`js/guns.js`), sans fichier tiers. Les anciens modèles [Blaster Kit](https://kenney.nl/assets/blaster-kit) de Kenney (domaine public, CC0) restent dans `assets/models/` mais ne sont plus affichés.
- Modèle 3D du zombie : original, sculpté par `tools/sculpt_zombie.py` ; matériaux et animations calculés dans `js/zombiemodel.js`. Jusqu'à la v1.8, il venait du [Graveyard Kit](https://kenney.nl/assets/graveyard-kit) de Kenney (CC0).
- Sons : générés par le code (`js/audio.js`), aucun fichier audio tiers.
- [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) 0.10.1 (MIT, Garrett Johnson), dans `vendor/three-mesh-bvh/` : lancer de rayons rapide contre les murs.
- [Spark](https://github.com/sparkjsdev/spark) 2.4.0 (MIT, World Labs), dans `vendor/spark/` : rendu des splats gaussiens de la démo lieu scanné.
- [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) 0.44.0 (MIT, Isaac Mason) et [Recast Navigation](https://github.com/recastnavigation/recastnavigation) (zlib, Mikko Mononen), dans `vendor/recast/` : foule de zombies.
- `vendor/three/addons/postprocessing/Pass.js`, tiré de three.js 0.187.0 (MIT), dont Spark a besoin.

Tests automatiques : `npm test` (Node 20+, aucune dépendance à installer).

Jeu original : [Lensfire](https://github.com/MonsieurIpip/lensfire) © 2026 MonsieurIpip, licence MIT. Le mode zombies de ce fork est distribué sous la même licence.
