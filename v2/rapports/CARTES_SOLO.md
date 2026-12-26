# Proposition : cartes prêtes à jouer en solo, sans scan

Statut : **proposition, rien n'est codé**. Les poids et durées sont des estimations.

## Le besoin
Le joueur solo choisit une carte réaliste et joue tout de suite. S'il ne veut pas scanner, il ne scanne pas.
Le « sans scan » est déjà fait en 1.7.1 : « Zombies solo » lance la partie directement.

## Pourquoi les zombies « ne viennent pas bien » aujourd'hui
- Sans carte, le jeu ne connaît pas le lieu : les zombies avancent en ligne droite, à travers les murs réels.
- En intérieur, le GPS bouge de plusieurs mètres sans que le joueur bouge.
- Avant la 1.7.1, ils apparaissaient tout autour, hors champ.

Une carte intégrée règle les deux premiers points : murs connus, position connue, aucun GPS.

## Ce qui existe déjà et serait réutilisé
La carte (`js/arena.js`), les chemins des zombies, les balles arrêtées par les murs, et la vue virtuelle
avec joystick du joueur à distance. Il manque : de vrais décors 3D, l'écran de choix, et le droit pour
un joueur seul de se déplacer au joystick.

## Trois façons de faire le décor

| Option | Rendu | Poids par carte | Avis |
|---|---|---|---|
| A. Modèles 3D libres (CC0) assemblés, textures photo, brouillard et lumière travaillés | Bon, cohérent avec les zombies | 3 à 8 Mo | **Recommandée** |
| B. Vrai lieu scanné (gaussian splatting, moteur Spark déjà intégré) | Le plus réaliste | 15 à 40 Mo | Plus tard, une carte bonus |
| C. Décor généré par code, sans modèle | Simple, peu réaliste | moins de 0,5 Mo | Seulement en secours |

Sources à étudier pour A : Kenney, Quaternius, Poly Haven, ambientCG. Elles publient en CC0
(usage libre, sans obligation de crédit) ; la licence serait relevée fichier par fichier avant ajout.

## Cartes proposées
1. **Ruelle de médina** (nuit, brouillard) : couloirs étroits, tension.
2. **Parking souterrain** : piliers, néons, visibilité coupée.
3. **Port de Tanger** : conteneurs, grand espace, idéal pour le sniper.

Lieux inventés, dans l'ambiance de l'histoire, et non des copies de lieux réels ou d'autres jeux.

## Contraintes
- Une carte n'est téléchargée que lorsqu'on la choisit : le démarrage ne ralentit pas.
- Objectif : 30 images par seconde sur un téléphone moyen, à mesurer sur le tien.
- Coût : 0 €.

## Ordre conseillé
1. Une seule carte (la ruelle), jouable de bout en bout, testée sur ton téléphone.
2. Si c'est bon, les deux autres.
3. Ensuite, éventuellement, les mêmes cartes à plusieurs.

## À décider
- Décor : option A ?
- Première carte : ruelle, parking ou port ?
- Caméra : décor plein écran (caméra éteinte, plus réaliste, moins de batterie) ou par-dessus la caméra ?
  Recommandation : plein écran.
