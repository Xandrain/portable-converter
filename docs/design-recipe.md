# Un site d'outils qui ne fait pas « généré par IA » : la recette

Le « look IA » ne vient pas d'un élément isolé. Il apparaît quand plusieurs réglages par défaut s'empilent sans que personne ne les ait choisis : Inter partout, dégradé violet, hero centré avec badge, trois cartes à icône, verre dépoli, chiffres inventés. La réponse n'est donc pas de tout rendre bizarre. Il faut rester conventionnel sur la structure et l'interaction, et devenir spécifique sur la surface (typo, couleur, images, ton) et sur la preuve (vrais états, vraies données, vraies photos).

## TL;DR

- **Les signes sont mesurables et cumulatifs.** Adrian Krebs a passé 1 590 pages Show HN au crible de 16 motifs CSS/DOM (avril 2026) : 22 % en déclenchent 4 ou plus, 32 % en déclenchent 2 ou 3, 46 % 0 ou 1. Pavithra Lamahewa (« The Same Page », septembre 2026) observe la même dérive dans le temps : 2 pages Show HN sur 310 portaient un des six signes de l'ère IA en 2016, contre 199 sur 425 (47 %) en 2026. Un seul motif ne prouve rien, c'est la combinaison qui trahit. En tête : thème shadcn/Tailwind non modifié, « VibeCode Purple », Inter en hero, badge au-dessus du H1, cartes identiques à icône, bordure colorée à gauche, glassmorphism.
- **La preuve empirique porte sur la première impression et sur les images, pas encore sur le « design IA » en tant que tel.** Le jugement esthétique se forme en 50 ms (Lindgaard et al., Behaviour & Information Technology, 2006 : « visual appeal can be assessed within 50 ms »). Les sites simples et prototypiques font une meilleure première impression (Tuch et al., 2012). Les images IA ne font pas baisser la confiance tant qu'elles ne sont pas perçues ou annoncées comme IA (NN/g 2026, CHI 2026). Aucune étude rigoureuse ne mesure encore l'effet d'une interface « qui fait IA » sur la confiance : c'est une inférence raisonnable, pas un fait établi.
- **Pour un site d'outils, la qualité perçue se joue surtout dans l'outil lui-même :** entrée et sortie côte à côte, retour en moins de 0,1 s, aucune inscription, glisser-déposer avec alternative au clic, copier et télécharger en un geste, traitement local annoncé, vrais états vide, chargement et erreur, conformité WCAG 2.2 AA. Votre avantage décisif de photographe : vos propres images et une direction typographique assumée.

## Key Findings

**Ce qui relève de la preuve (études, tests)**

- La première impression esthétique est quasi instantanée et stable. NN/g, reprenant Lindgaard et al., écrit : « a decision on aesthetics is made as early as 50 milliseconds into visiting a site, and rarely changes if you give people more time ».
- Tuch, Presslaber, Stoecklin, Opwis et Bargas-Avila (Google/Université de Bâle, International Journal of Human-Computer Studies, 2012) montrent que la complexité visuelle et la prototypicalité influencent le jugement esthétique dès 17 à 50 ms. Les sites de faible complexité et de forte prototypicalité sont jugés plus beaux. Conséquence directe : fuir le look IA en devenant atypique dans la structure est contre-productif.
- Images IA et confiance. Dans l'étude NN/g de Rachel Banawa (août 2026, 77 adultes américains, page d'un cabinet de conseil fictif avec trois visuels IA et trois photos de stock), les auteurs n'ont trouvé « no evidence that the AI-generated images we tested reduced trust ». En revanche, quand les participants pensaient voir des images IA, ils notaient le site moins favorablement.
- L'étude CHI 2026 de Thorshaug, Schjelderup et Papachristos (N = 43, six sites) va dans le même sens. Avant divulgation, les versions à images IA gagnent 153 choix de préférence sur 255 (60 %). Après divulgation, la confiance bascule nettement vers les versions photographiques, surtout pour les sites gouvernementaux, de santé et de services.
- Le rôle du visuel dans la crédibilité est ancien et solide : dans l'étude de Fogg et al. (Stanford, 2 684 personnes), l'apparence du design était le facteur le plus cité dans les commentaires sur la crédibilité (46,1 %).
- Temps de réponse (Nielsen, NN/g) : 0,1 s donne la sensation de manipulation directe, 1 s préserve le fil de la pensée, 10 s marque la limite de l'attention. Au-delà de 10 s, il faut un indicateur de progression en pourcentage et un moyen d'interrompre.

**Ce qui relève du consensus de praticiens (fort, mais non expérimental)**

- La liste des « tells » de 2025-2026 converge fortement entre des sources indépendantes : Krebs, le linter « sameness-lint », Slopstrap, la parodie CSS de Mike Lacher qui se présente comme « a load-bearing accelerant to make anything look like it was made by an LLM » (738 points sur Hacker News selon hn.today, le 20 novembre 2026), regards.design, illos.dev, theepa.studio et le skill `frontend-design` d'Anthropic.
- La cause est expliquée de la même façon partout : les modèles convergent vers la moyenne de leurs données d'entraînement. Anthropic parle de « distributional convergence » et nomme le résultat : « Inter fonts, purple gradients on white backgrounds, and minimal animations ».

**Ce qui relève de l'opinion ou de la tendance**

- Le mouvement « anti-AI craft » ou « Imperfect by Design » (textures, traces de la main, typographie expressive) est surtout porté par des articles de tendances et des agences (Landor, Canva, Creative Bloq cités en seconde main). C'est une direction utile, pas une preuve.
- Les nouveaux clichés de 2026 sont documentés en seconde main : fond crème, serif display, accent terracotta, chiffres en monospace, accents en serif italique. Ils montrent qu'un « anti-look IA » appliqué mécaniquement devient lui-même un look IA.

## 1. Checklist des signes IA (et quoi faire à la place)

Légende du verdict : **Confirmé** (corroboré par mesure ou par plusieurs sources indépendantes), **Nuancé** (vrai seulement en combinaison ou selon le contexte), **Faible** (peu de données, opinion).

### Layout et structure

- **Hero centré en Inter, petit badge en pilule au-dessus du H1, deux boutons.** Confirmé : Krebs mesure les deux motifs (« Centered hero set in a generic sans », « Badge right above the hero H1 »), et le test de 12 pages générées publié sur DEV Community trouve un « small label above the headline » sur 11 pages sur 12. *Pourquoi :* c'est la structure par défaut des starters et des générateurs. *À faire à la place :* pour un site d'outils, le hero, c'est l'outil. La page d'accueil ouvre directement une zone de dépôt ou une recherche d'outils, avec un titre factuel aligné à gauche.
- **Rangée de trois cartes identiques avec icône en haut.** Confirmé : cité par Krebs et présent sur 12 pages générées sur 12 dans le test DEV Community (« Rows of three or more equal blocks »). *Pourquoi :* c'est la densité moyenne et la symétrie par défaut, sans hiérarchie de contenu. *À faire à la place :* une liste d'outils réelle, avec des tailles de cartes inégales si l'importance est inégale, et des aperçus concrets (miniature d'un résultat, exemple de sortie) au lieu d'icônes génériques.
- **Bordure colorée à gauche ou en haut des cartes.** Confirmé : un designer cité par Krebs la juge « almost as reliable a sign of AI-generated design as em-dashes for text ». *À faire à la place :* séparer par l'espace, un filet neutre ou un changement de fond, et réserver la couleur à l'état (sélection, erreur).
- **Séquence « 1, 2, 3 » numérotée et rangée de statistiques.** Confirmé chez Krebs. *Pourquoi :* les chiffres sont souvent inventés (« 12 500+ », « 98 % » sur 11 pages sur 12 dans le test DEV Community). *À faire à la place :* aucune statistique sans source. Pour un outil, montrez plutôt une démonstration réelle (« ce JPEG de 2,8 Mo passe à 410 Ko en AVIF »).
- **Bento grid.** Nuancé, voire rejeté comme signe fort : l'analyse de 3,2 millions de posts Reddit (dépôt « vibecoded-design-tells ») classe bento grids, glassmorphism et aurora gradients « near the bottom or get rejected ». Le bento n'est pas un tell en soi, c'est un tell quand ses cases sont décoratives. *À faire à la place :* ne l'utiliser que si chaque case contient un outil ou un contenu réel.
- **Rythme de sections uniforme** (même espacement, même largeur, même alternance du haut en bas). Confirmé par plusieurs checklists (« same rhythm », « the same spacing from top to bottom »). *À faire à la place :* faire varier densité et largeur selon le contenu. Une page d'outil est dense, une page « à propos » respire.
- **Tout enfermé dans des cartes arrondies, voire des cartes dans des cartes.** Confirmé (regards.design : « every section in a rounded card »). *À faire à la place :* une grille et des alignements forts. Les conteneurs servent à regrouper des contrôles, pas à décorer.

### Couleur et effets

- **Dégradé violet ou indigo vers bleu, surtout sur fond blanc.** Confirmé, c'est le signe numéro un dans presque toutes les sources. Nuance importante : shadcn/ui est livré en gris, et le violet vient du modèle qui comble un vide, parce que `bg-indigo-500` et ses voisins saturent les tutoriels. Un violet de marque choisi n'est pas un tell : un article de l'agence Maxiality cite un papier d'IOV Labs selon lequel Stripe l'utilise largement tout en obtenant un score de 0 (source secondaire). *À faire à la place :* un fond, une encre et un seul accent, plus la liste des endroits où l'accent a le droit d'apparaître.
- **Texte en dégradé dans le titre.** Confirmé (theepa.studio, Slopstrap : « No gradients on text »). *À faire à la place :* une couleur unie, et laisser la graisse et la taille porter l'emphase.
- **Glows colorés et box-shadows teintées sur fond sombre.** Confirmé (Krebs : « Large colored glows and colored box-shadows »). *À faire à la place :* des ombres neutres et courtes, ou aucune ombre et des bordures.
- **Dark mode permanent, texte gris moyen, contraste à peine suffisant.** Confirmé (Krebs : « Perma dark mode with medium-grey body text », « Barely passing body-text contrast in dark themes »). *À faire à la place :* un mode clair par défaut ou respectueux de `prefers-color-scheme`, avec un contraste de texte confortable, pas seulement « qui passe ».
- **Glassmorphism (`backdrop-filter`).** Nuancé : Krebs le compte comme motif, mais l'analyse Reddit le classe bas. Une agence ayant scanné 137 sites (webyansh) trouve `backdrop-filter` sur 55 % des pages d'accueil SaaS contre 35 % des pages primées (donnée secondaire). *À faire à la place :* le réserver à un cas fonctionnel, par exemple une barre d'outils au-dessus d'une image à prévisualiser.
- **Blobs flous, grille de points, grain décoratif en arrière-plan du hero.** Confirmé comme « fond vide » (illos.dev : « A hero with a blurred blob, a grid of dots or a stock 3D shape instead of the product »). *À faire à la place :* montrer l'outil ou une vraie image.

### Typographie

- **Inter (ou Geist, ou la police système) pour tout, titres compris.** Confirmé : c'est le premier critère des linters et du skill d'Anthropic. Nuance : regards.design rappelle que « Inter, a gradient or a card is fine when someone chose it ». Inter reste un excellent choix pour l'UI dense d'un outil. *À faire à la place :* une police de titre avec du caractère, et Inter ou une grotesque sobre pour les contrôles si vous voulez, mais pas une seule police à toutes les tailles.
- **Combos récurrents des LLM : Space Grotesk, Instrument Serif, Geist.** Confirmé chez Krebs. *À faire à la place :* choisir dans une fonderie indépendante ou dans un catalogue moins exploité, et vérifier les chiffres tabulaires (`font-variant-numeric: tabular-nums`), indispensables pour des calculatrices.
- **Un mot en serif italique dans un hero en sans-serif.** Confirmé (Krebs, commentateurs HN). *À faire à la place :* si vous mélangez serif et sans, faites-le au niveau du système (titres et texte), pas comme effet décoratif sur un seul mot.
- **Échelle typographique comprimée, graisses uniformes.** Confirmé (uiscanner : « headings and body text sit only a few pixels apart and nothing reads as more important »). *À faire à la place :* une échelle avec de vrais sauts et deux ou trois graisses utilisées avec intention.
- **Petits labels en capitales au-dessus de chaque section (eyebrows).** Confirmé (Krebs : « All-caps headings and section labels »). L'agence Maxiality est passée de 150 à 73 labels sur ses pages après audit. *À faire à la place :* un titre clair suffit, réservez l'eyebrow aux rares cas utiles.
- **Chiffres en monospace partout.** Faible, à surveiller : c'est une observation de commentateurs HN. Le monospace reste légitime pour des valeurs techniques (hex, tailles de fichiers, code).

### Composants et UI kits

- **shadcn/ui avec son thème d'origine, `rounded-2xl` partout, ombres identiques.** Confirmé (Krebs compte shadcn/ui, et le dépôt Reddit le place en tête avec le violet). *À faire à la place :* garder shadcn ou Radix pour l'accessibilité, mais redéfinir les tokens (radius, ombres, couleurs, police). Slopstrap propose par exemple un radius unique de 6 px, sans boutons en pilule.
- **Icônes Lucide dans des carrés teintés.** Confirmé (illos.dev : « Small icons in tinted squares where a picture of the product should be »). Le problème n'est pas Lucide, c'est l'icône qui remplace le contenu. *À faire à la place :* des icônes seulement là où elles aident à scanner (navigation, actions), et pour présenter un outil, un aperçu réel.
- **Icône étincelle ✨ « AI magic ».** Confirmé (motif numéro 19 de slop-detect). Sur HN, l'étincelle est décrite comme devenue un indicateur « this is an AI feature ». *À faire à la place :* aucune étincelle, sauf si une fonction utilise réellement de l'IA, et dans ce cas, le dire en mots.
- **Emojis en guise d'icônes (titres, boutons, navigation).** Confirmé (Krebs : « Sidebar or nav with emoji icons », skill Anthropic : « emojis as icons »). *À faire à la place :* un jeu d'icônes cohérent, ou du texte.

### Imagerie

- **Signes des images IA : peau cireuse sans pores, lumière trop lisse et uniforme, mains fusionnées dans les cas difficiles, texte illisible, textures qui se répètent, ombres incohérentes.** Confirmé par les guides de détection, mais en déclin rapide : les guides de 2026 notent que les mains isolées et les textes courts sont désormais souvent corrects, et que le texte dense reste le signe le plus fiable. *Pourquoi ça compte quand même :* la perception suffit. Selon NN/g, les participants qui pensaient voir des images IA notaient le site moins favorablement.
- **Style uniforme « 3D clay », isométrique, perfection de banque d'images.** Nuancé : pas de mesure directe, mais c'est cohérent avec la logique « défauts non choisis ». *À faire à la place :* vos propres photos (vous êtes photographe : c'est l'avantage concurrentiel le plus net de toute cette recette), des captures réelles des outils, des exemples avant/après faits avec vos images.
- **Visuel abstrait générique dans le hero.** Confirmé (voir blobs ci-dessus). *À faire à la place :* une image qui montre ce que fait l'outil.

### Textes visibles dans l'UI

- **Vocabulaire « Supercharge / Unlock / Elevate / Seamless / Leverage / Robust ».** Confirmé (theepa.studio vérifie « unlock and seamless », slop-detect mesure la « AI buzzword density »). *À faire à la place :* des verbes concrets (« Convertir », « Compresser », « Copier le code hex »).
- **Titres de bénéfice vagues** (« Build faster », « Your all-in-one platform »). Confirmé (illos.dev : « Headlines that could sell anything »). *À faire à la place :* un titre qui ne pourrait appartenir qu'à vous : « Convertir HEIC en JPEG sans envoyer vos photos ».
- **Règle de trois** (« rapide, simple, sécurisé »). Confirmé avec nuance : la page Wikipedia « Signs of AI writing » note que les LLM « overuse the rule of three », mais c'est aussi un procédé rhétorique humain classique. *À faire à la place :* donner le nombre d'arguments que vous avez réellement.
- **Surabondance de tirets cadratins.** Nuancé, en recul : Wikipedia range désormais l'abus du tiret cadratin parmi les « historical indicators » (2022 à septembre 2026), car les modèles récents l'évitent. Les parallélismes négatifs (« ce n'est pas X, c'est Y ») et le ton promotionnel durent plus longtemps. *À faire à la place :* relire pour le rythme, pas pour la ponctuation.
- **Faux témoignages, faux logos clients, statistiques rondes sans source.** Confirmé (Slopstrap : « No invented stats, testimonials, logos or status indicators », 77labs : « placeholder testimonials »). *À faire à la place :* aucun témoignage tant que vous n'en avez pas de vrai, avec nom et lien. Pour un site d'outils, un compteur réel ou un changelog daté vaut plus qu'un avis inventé.

### Motion et interaction

- **Fade-up au scroll sur chaque élément, hover lift générique.** Faible en preuve, fort en consensus d'usage : Anthropic décrit au contraire le défaut des modèles comme « minimal motion », et je n'ai trouvé aucune mesure. Mon avis : sur un site d'outils, l'animation d'entrée retarde l'accès au contenu et va à l'encontre de la limite de 0,1 s. *À faire à la place :* animer les changements d'état (fichier accepté, conversion terminée, valeur copiée), respecter `prefers-reduced-motion`, ne rien animer au scroll sans raison.

### Détails

- **Contenu placeholder, liens qui ne mènent nulle part, badge ou sous-domaine du builder, titre de page laissé par l'outil.** Confirmé (77labs, theepa.studio). *À faire à la place :* un domaine propre, un `<title>` et une meta description par outil, une passe de vérification de tous les liens.
- **Favicon et image OG négligés.** Faible en preuve directe, mais c'est le premier contact sur les réseaux et dans les onglets. *À faire à la place :* un favicon dessiné (SVG et PNG), une image OG par outil générée avec un exemple réel.
- **États manquants : seul l'état « rempli » existe.** Consensus fort (NN/g : « Do not default to totally empty states »). *À faire à la place :* voir la checklist UX ci-dessous.
- **Pied de page « Built with… ».** Faible : signe d'outillage, pas forcément d'IA. *À faire à la place :* un pied de page qui dit qui vous êtes, où vous êtes (Arlon, Belgique/Luxembourg) et comment vous contacter.

**Le piège de second ordre.** Le skill `frontend-design` d'Anthropic a été réécrit en juin 2026 : la liste noire nominative (Inter, violet) a été remplacée par des descriptions de familles de looks, élargies à cinq traits en septembre 2026. Stan Vojtko (Monstric, novembre 2026) note que la révision de septembre 2026 du skill place en premier « a cream background, a serif display face and a terracotta accent, which happens to be Anthropic's own brand color », en s'appuyant sur la taxonomie Slop Patterns de Pavithra Lamahewa. Si vous remplacez mécaniquement violet et Inter par beige et serif italique, vous changez simplement de cliché.

## 2. Ce qui fonctionne maintenant

### Principes esthétiques

1. **Conventionnel dans la structure, spécifique dans la surface.** C'est la leçon de Tuch et al. : la prototypicalité améliore la première impression. Les utilisateurs doivent reconnaître instantanément « un outil : je dépose ici, je récupère là ». La personnalité passe par la typographie, la couleur, l'image et le ton, pas par une navigation inventée.
2. **Typography-led.** Les sources de tendances 2026 (Behance, Canva, Creative Bloq, cités en seconde main) placent la typographie expressive au centre. Pour un site d'outils, cela veut dire un titre de page qui a du caractère, une UI de contrôle très lisible et des chiffres tabulaires.
3. **Palette restreinte et décidée.** Un fond, une encre, un accent, et un usage réglementé de l'accent. Pensez en OKLCH pour obtenir des teintes perceptuellement cohérentes entre clair et sombre. Les outils d'Evil Martians (oklch.com, Harmony, Harmonizer) sont justement construits sur OKLCH et APCA.
4. **Matière humaine, mais avec parcimonie.** L'« anti-AI craft » (textures, traits, scans) est une tendance réelle des agences en 2026, mais appliquée partout elle nuit à la lisibilité d'un outil. Réservez-la aux zones éditoriales (page d'accueil, à propos, illustrations d'outils) et gardez la zone de travail propre.
5. **De vraies preuves de travail.** Un changelog daté, des exemples produits avec vos images, une page « comment c'est fait » (traitement local, formats supportés, limites). C'est l'inverse exact de la « superficial competence » qui définit la slop.

### Exemples réels et ce qu'ils font bien

- **Squoosh (Google Chrome Labs), compresseur d'images.** Vue partagée original et compressé avec un curseur glissant, taille de fichier et pourcentage de gain mis à jour en direct, codecs (MozJPEG, WebP, AVIF, OxiPNG) exécutés en WebAssembly dans le navigateur, aucun compte, fonctionnement hors ligne en PWA. C'est le modèle de la proximité entrée/sortie et du retour instantané. Limite assumée : une image à la fois, pas de traitement par lot.
- **oklch.com (Evil Martians, Andrey Sitnik et Roman Shamin), sélecteur et convertisseur de couleurs.** L'interface est pensée « with education in mind » : des graphes placés au-dessus des curseurs montrent l'espace colorimétrique. L'outil signale aussi les couleurs hors gamut sRGB et affiche le repli le plus proche. Leçon : un outil de couleur gagne en crédibilité quand il explique ce qu'il fait au lieu de seulement le faire.
- **Ableton Learning Music et Ableton Learn (outils musicaux).** Des widgets de type DAW réduits au strict minimum (déclencher des samples, placer des notes), un export vers Live, et pour Learn une conception mobile-first selon CDM. Leçon : pour les musiciens, l'interactivité immédiate et la sobriété priment sur la décoration.
- **IT-Tools (Corentin Thomasset), collection de plus de 80 utilitaires pour développeurs.** Recherche d'outils avec raccourci clavier, favoris stockés en local, catégories, calcul côté client, code ouvert (GPL-3.0). C'est le modèle de la découvrabilité quand on a beaucoup d'outils.

### Ce que NN/g dit du contexte

Le rapport « State of UX 2026 » de NN/g estime que l'UI n'est plus un différenciateur, puisque « anyone will be able to make a decent-looking UI (at least from a distance) ». Autrement dit, la joliesse moyenne est devenue gratuite. Ce qui distingue désormais un site, c'est la profondeur : la justesse des états, la vitesse, le contenu propre et la cohérence. L'article « The Custodial Era of UX » (Kaley et Budiu, 2026) ajoute que l'IA permet de produire plus vite qu'on ne peut évaluer l'UX. Testez vos outils avec de vrais utilisateurs (graphistes, développeurs, musiciens), même cinq.

## 3. Checklist UX pour une page d'outil

### Entrée, sortie, action

- [ ] L'outil est visible et utilisable dès l'arrivée sur la page (above the fold sur desktop, premier écran sur mobile), sans texte marketing devant.
- [ ] L'entrée et la sortie sont côte à côte (desktop) ou empilées avec la sortie juste en dessous (mobile). Pour les images, prévoir une comparaison avant/après à la manière de Squoosh.
- [ ] Le résultat se recalcule en direct quand c'est possible (couleurs, calculatrices, unités), visé sous 0,1 s.
- [ ] Les paramètres ont des valeurs par défaut intelligentes. L'utilisateur peut obtenir un résultat sans rien régler.
- [ ] Les actions « Copier » et « Télécharger » sont adjacentes au résultat, avec un retour visible (« Copié », changement d'icône pendant 1 à 2 s, et annonce `aria-live`). Note : je n'ai trouvé aucune recommandation NN/g ou Baymard spécifique au copier-coller. Ce point découle de l'heuristique de visibilité de l'état du système.
- [ ] Plusieurs formats de copie quand c'est pertinent (HEX, RGB, OKLCH, variable CSS, Tailwind).
- [ ] L'annulation est possible : réinitialiser, revenir au fichier original, historique simple. Le dernier réglage est mémorisé en `localStorage` (WCAG 3.3.7 Redundant Entry, logique de ne pas faire ressaisir).
- [ ] L'état est partageable par URL (paramètres de requête) pour les outils de couleur et de calcul.

### Glisser-déposer et fichiers

- [ ] Une zone de dépôt avec un libellé qui propose les deux voies, glisser-déposer ou cliquer pour choisir (formulation du design system Carbon d'IBM, qui s'appuie sur NN/g).
- [ ] La zone est active un peu au-delà de ses bords et réagit visuellement au survol d'un fichier. NN/g (Laubheimer, 2020) recommande un retour « that the object was "grabbed" » et un aperçu de « what will happen before the user "drops" ».
- [ ] Une alternative sans glisser est disponible : bouton de sélection, coller depuis le presse-papiers (Ctrl/Cmd+V). C'est obligatoire en WCAG 2.2 AA (2.5.7 Dragging Movements). Les curseurs avant/après doivent aussi être pilotables au clic et au clavier.
- [ ] Les formats acceptés et la taille maximale sont annoncés avant le dépôt, pas après l'erreur.
- [ ] Sur mobile, le bouton de sélection est la voie principale. NN/g note que sur mobile, les menus sont souvent moins sujets aux erreurs que le glisser-déposer.
- [ ] Le traitement par lot est proposé si votre public en a besoin (photographes) : c'est la limite connue de Squoosh, donc une opportunité.

### Confidentialité et confiance

- [ ] Un indicateur de traitement local clair et vrai, placé près de la zone de dépôt (« Vos fichiers ne quittent pas votre appareil »). Ne l'affichez que si c'est techniquement exact. Squoosh et IT-Tools tirent leur réputation de ce point.
- [ ] Aucune inscription pour utiliser un outil. Si un compte existe un jour, la connexion ne doit pas reposer sur un test cognitif (WCAG 3.3.8 Accessible Authentication).
- [ ] Une analytics sobre et déclarée, sans bandeau cookies envahissant si vous pouvez vous en passer (le bandeau ne doit de toute façon jamais masquer le focus, WCAG 2.4.11).

### États réels

- [ ] **Vide :** l'état vide explique quoi faire et propose l'action principale. NN/g (Kaplan, 2021) recommande d'utiliser les états vides pour communiquer l'état du système, fournir des indices d'apprentissage et offrir des chemins directs vers les tâches clés. Un exemple de fichier de démonstration cliquable est idéal.
- [ ] **Chargement :** rien sous 1 s. Entre 1 et 10 s, un spinner local ou un skeleton (pour une page). Au-delà de 10 s, une barre en pourcentage, une estimation honnête et un bouton Annuler (Nielsen).
- [ ] **Erreur :** en langage clair, sans code, avec la cause précise et une solution (« Ce fichier est un PSD. Formats acceptés : JPEG, PNG, HEIC, WebP. »). C'est la ligne de NN/g reprise par Carbon.
- [ ] **Succès :** le résultat lui-même, avec le gain chiffré (taille avant/après, dimensions) et l'action suivante évidente (télécharger, convertir un autre fichier).
- [ ] **Partiel :** dans un lot, indiquer quels fichiers ont échoué sans perdre les autres.

### Clavier et raccourcis

- [ ] Tous les contrôles sont atteignables au clavier, avec un focus visible (contour d'au moins 2 px conseillé, WCAG 2.4.13 en AAA).
- [ ] Les raccourcis aident sans être indispensables. NN/g (Krause et Harley, 2024) : « accelerators should be readily available, yet easy to ignore ». Affichez-les dans les tooltips et les menus, alignés à droite, et introduisez-les après que l'utilisateur a fait l'action « normalement ».
- [ ] Une palette de commandes ou une recherche globale (Cmd/Ctrl+K ou `/`), comme la recherche d'IT-Tools.

### Mobile, performance, vitesse perçue

- [ ] Conception mobile-first pour les outils simples (couleurs, calculatrices, tap tempo), comme Ableton Learn.
- [ ] Cibles tactiles d'au moins 24 × 24 px CSS (WCAG 2.5.8 AA). Visez 44 px pour les actions principales sur mobile.
- [ ] Traitement lourd dans un Web Worker ou en WebAssembly pour ne jamais geler l'UI, et chargement des codecs à la demande.
- [ ] Pas de layout shift quand le résultat apparaît : réserver la place de la sortie.
- [ ] PWA et fonctionnement hors ligne pour les outils locaux (argument fort pour des créatifs en déplacement).

### Accessibilité, essentiels WCAG 2.2 AA

- [ ] Contrastes de texte confortables, y compris en mode sombre (le « barely passing contrast » est justement un tell).
- [ ] 2.4.11 Focus Not Obscured : le focus n'est jamais entièrement caché par un header sticky ou un bandeau.
- [ ] 2.5.7 Dragging Movements : une alternative au glisser pour tout (dépôt, curseurs, réordonnancement).
- [ ] 2.5.8 Target Size : 24 × 24 px minimum, ou un espacement équivalent.
- [ ] 3.2.6 Consistent Help : l'aide ou le contact est au même endroit sur chaque page.
- [ ] 3.3.7 Redundant Entry et 3.3.8 Accessible Authentication (voir plus haut).
- [ ] Les résultats dynamiques sont annoncés aux lecteurs d'écran (`aria-live="polite"`), les champs ont des labels réels et les couleurs ne sont jamais le seul porteur d'information. C'est critique pour un outil de couleur : affichez toujours la valeur en texte.

### Navigation et découvrabilité quand il y a beaucoup d'outils

- [ ] Une recherche d'outils en haut de chaque page, avec raccourci clavier et synonymes (« webp », « compresser », « réduire poids »).
- [ ] Des catégories par tâche et par public (Images, Couleur, Calcul, Audio/Musique), pas par technologie.
- [ ] Des favoris ou des outils récents en local (modèle IT-Tools), sans compte.
- [ ] Des outils liés en bas de chaque outil (« Après la conversion : redimensionner, extraire la palette »).
- [ ] Une URL propre et un titre unique par outil, au bénéfice du référencement et du partage.

## 4. Les 10 règles à garder sous les yeux

1. **L'outil est le hero.** Pas de landing page devant l'outil.
2. **Choisissez chaque défaut, ou supprimez-le.** Police, radius, ombre, accent, espacement : si vous ne savez pas pourquoi il est là, c'est un tell.
3. **Structure conventionnelle, surface personnelle.** Prototypique dans l'ergonomie (Tuch et al.), singulier dans la typo, la couleur, l'image et le ton.
4. **Une police de titre avec du caractère, une UI très lisible, des chiffres tabulaires.** Jamais une seule police à toutes les tailles, jamais un mot en serif italique « pour faire joli ».
5. **Un fond, une encre, un accent, défini en OKLCH.** Aucun dégradé violet, aucun texte en dégradé, aucun glow, et pas de beige-terracotta de remplacement.
6. **Vos photos, pas des images générées.** Les images IA ne nuisent pas tant qu'on ne les remarque pas, mais elles nuisent dès qu'on les perçoit comme telles. Votre métier est votre preuve.
7. **Zéro chiffre, avis ou logo inventé.** Des démonstrations réelles et un changelog daté à la place.
8. **Retour en moins de 0,1 s, progression au-delà de 1 s, pourcentage et annulation au-delà de 10 s.**
9. **Tout ce qui se glisse se clique, tout ce qui se clique se fait au clavier, et tout ce qui est local est annoncé comme local.**
10. **Concevez les états vide, chargement, erreur et succès avant l'état « joli ».** C'est là que se voit le soin, et c'est là que les sites générés échouent.

## 5. Niveau de confiance des sources

| Affirmation | Source | Niveau |
|---|---|---|
| Jugement esthétique en 50 ms, stable ensuite | Lindgaard, Fernandes, Dudek et Brown, Behaviour & Information Technology 25(2), 2006, synthèse NN/g (Fessenden) | Preuve forte |
| Faible complexité et forte prototypicalité améliorent la première impression | Tuch et al., IJHCS 2012 (Google/Bâle) | Preuve forte |
| L'apparence du design est le premier facteur cité de crédibilité (46,1 %) | Fogg et al., Stanford | Preuve forte (ancienne) |
| Les images IA ne réduisent pas la confiance tant qu'elles ne sont pas perçues comme IA | NN/g, Banawa, août 2026 (N = 77) | Preuve modérée (un secteur, six images) |
| La divulgation d'images IA déplace la confiance vers les photos | Thorshaug, Schjelderup, Papachristos, CHI EA 2026 (N = 43) | Preuve modérée (petit échantillon) |
| Effet d'une UI « qui fait IA » sur la confiance ou la conversion | Aucune étude rigoureuse identifiée | Non démontré (inférence) |
| 22 % / 32 % / 46 % des pages Show HN selon le nombre de motifs | Krebs, avril 2026, détection DOM/CSS, 5 à 10 % de faux positifs | Mesure descriptive, solide mais non académique |
| Classement des tells (shadcn et violet en tête, bento et glass en bas) | Dépôt « vibecoded-design-tells », 3,2 M posts Reddit | Mesure de discours, modérée |
| Liste des tells (Inter, violet, cartes, badge, emojis, buzzwords) | Anthropic `frontend-design`, Slopstrap, regards.design, illos.dev, theepa.studio, 77labs | Consensus de praticiens |
| Nouveaux clichés crème, serif, terracotta | monstric.com citant Lamahewa (Slop Patterns, 2026) et HN | Opinion corroborée |
| Règle de trois, tiret cadratin devenu indicateur historique | Wikipedia « Signs of AI writing » (WikiProject AI Cleanup) | Consensus éditorial |
| Seuils 0,1 / 1 / 10 s, indicateurs de progression | Nielsen, NN/g | Preuve forte (recherche en facteurs humains) |
| États vides et messages d'erreur | NN/g (Kaplan 2021, Nielsen), Carbon (IBM) | Consensus fort |
| Glisser-déposer : signifiants, retours, zone élargie | NN/g, Laubheimer 2020 | Consensus fort |
| Raccourcis disponibles mais ignorables | NN/g, Krause et Harley 2024 | Consensus fort |
| Critères WCAG 2.2 AA (2.4.11, 2.5.7, 2.5.8, 3.2.6, 3.3.7, 3.3.8) | W3C WCAG 2.2 | Norme |
| « Anti-AI craft » et « Imperfect by Design » comme tendance 2026 | Articles de tendances (Landor, Canva, Creative Bloq en seconde main) | Opinion et tendance |
| L'UI n'est plus un différenciateur | NN/g State of UX 2026 | Opinion d'experts |

## Caveats

- **Les tells se périment vite.** Le tiret cadratin est déjà « historique », Anthropic a réécrit son skill deux fois en 2026, et les modèles corrigent ce qu'on leur reproche. Visez la spécificité et le soin, pas une liste noire figée.
- **Les mesures de Krebs et des linters sont descriptives.** Elles disent ce qui est fréquent sur des pages de lancement de développeurs, pas ce que ressentent vos visiteurs. À sa propre question sur ces pages, Krebs répond « Is this bad? Not really, just uninspired. »
- **Le lien entre « look IA » et perte de confiance reste une inférence.** Il est plausible (première impression rapide, effet négatif des images perçues comme IA), mais non testé sur l'interface elle-même.
- **Plusieurs chiffres viennent de sources secondaires** (agences, blogs) et sont signalés comme tels : 55 % contre 35 % pour `backdrop-filter`, papier IOV Labs, test des 12 pages générées.
- **Je n'ai trouvé aucune recommandation Baymard pertinente** pour les sites d'outils : leurs travaux portent surtout sur l'e-commerce. Ni Baymard ni NN/g ne traitent spécifiquement le retour du copier-coller.
- **Les exemples (Squoosh, oklch.com, Ableton, IT-Tools) sont cités pour leurs qualités ergonomiques documentées,** pas comme modèles esthétiques à copier. Les copier serait reproduire un autre défaut.
