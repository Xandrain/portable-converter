# Statut du projet

Suivi de l'avancement de Universal Converter (application Windows portable et version web).
Ce fichier est mis à jour à chaque étape.

**Dernière mise à jour : 25 décembre 2026**

## En bref

| | État | Où |
|---|---|---|
| Application Windows | **En pause** depuis le 9 décembre. v0.2.0 publiée (Full et Lite), mises à jour intégrées | [Releases](https://github.com/Xandrain/portable-converter/releases/latest) |
| Version web (produit principal) | Étapes 0 à 4 en ligne, puis étape 1 du plan d'outils : hub avec dépôt et recherche, 150 pages de conversion | <https://haineaux.com/tools/> |
| Plan d'import d'outils | 16 outils en 4 groupes, 5 étapes (plan et audit GitHub tenus hors du dépôt) | Étapes 1 à 5 faites |
| Site en français | Menu de langue en haut de chaque page (drapeau + EN/FR, même style que « Mode nuit »), tout le site traduit sous `/tools/fr/` | Fait le 9 déc., en attente de ta relecture |
| Recherche de partitions | Nouvel outil `/tools/music/sheet-music/` (groupe Musique) : IMSLP, Mutopia et OpenScore en une recherche, chaque œuvre une fois | En ligne |
| Outils d'accessibilité | Page `/tools/access/` (bouton « Accessibility tools » du hub) : lecture à voix haute, lecture facilitée (dys), daltonisme et contraste, texte alternatif d'image, plus l'incrustation des sous-titres dans une vidéo | En ligne |
| Outils musicaux | Page `/tools/music/` (bouton « Music tools » du hub) : visionneuse qui transpose, enregistrement vers partition, profil d'improvisation MIDI, carnet de chants, plus la recherche de partitions | En ligne depuis le 10 déc., avec les 1 300 Lieder OpenScore ouvrables dans la visionneuse |
| Spécification partagée | Formats, conversions et réglages décrits une seule fois dans `spec/` | [spec/README.md](spec/README.md) |
| Nettoyer un texte | Nouveau groupe « Text » du hub, outil `/tools/text/clean/` (EN et FR) : caractères cachés, espaces bizarres, lettres stylisées ou sosies retirés, texte caché révélé | En ligne depuis le 16 déc. (main 7ee424d) |
| Écrit par une IA ? | Page `/tools/text/ai-check/` (EN et FR) : deux boutons vers Pangram et GPTZero, chacun derrière un avertissement (le texte quitte l'appareil) et un second clic. Plus d'analyse sur l'appareil | En ligne depuis le 16 déc. |
| Images du domaine public | Page `/tools/images/public-domain/` (EN et FR) : liens vers Arkivism et 20 archives d'images libres absentes d'Arkivism, classées par thème, avec ce que chacune demande | En ligne depuis le 24 déc. |
| Mentions juridiques et stockage | Phrases sur les pages, marque dans les fichiers WAV, voix luxembourgeoise, liens de source, cache et fichiers déposés | En ligne depuis le 25 déc. |
| Audit de décembre et lot 1 des corrections | Audit complet de `/tools` (24 déc., rapport tenu hors du dépôt), puis premier lot de corrections : scans blancs, position GPS cachée, messages, transcription, recherche de l'accueil, PDF | En ligne depuis le 25 déc. |
| Lot 2, barre d'action sur téléphone | L'action, sa progression et le téléchargement restent en bas de l'écran du téléphone, dans tous les outils à fichiers ; le convertisseur attend qu'on télécharge et ne montre que les réglages utiles | En ligne depuis le 25 déc. |
| Lot 2, photos HEIC et AVIF | Un lecteur d'images commun : les huit outils d'images ouvrent les photos d'iPhone (HEIC) et les AVIF ; le convertisseur accepte aussi AVIF et PSD | En ligne depuis le 25 déc. |
| Intégration dans haineaux.com | Comment `/tools` s'imbrique dans le site principal (note de passation du site racine) | Note tenue hors du dépôt |

## Application Windows

| Phase | Contenu | État |
|---|---|---|
| 0 | Moteurs épinglés dans `engines.json` (version, URL, SHA-256), installation vérifiée sur Windows | Fait |
| 1 | Build Nuitka `--standalone`, tests d'intégration, auto-test de l'app empaquetée | Fait |
| 2 | LibreOffice allégé (442 Mio), Ghostscript optionnel (Compress PDF) | Fait |
| 3 | pdf2docx optionnel (PDF vers Word), Trim début/fin, encodage H.264 GPU avec repli CPU | Fait |
| 4 | Mise à jour de l'app et des moteurs (paquets testés par la CI, retour arrière), un seul exe à la racine | Fait |

- **v0.2.0** publiée le 9 décembre 2026 : Full 442 Mio, Lite 213 Mio (sans LibreOffice ni pdf2docx), app seule 30 Mio.
- **Mises à jour** : le canal `updates` est en ligne. Chaque lundi à 04:17 UTC, la CI cherche de nouvelles versions des moteurs, les teste et les publie (`engine-updates.yml`).
- **Publier une version** : lancer le workflow Build avec `release=true`. Il crée le tag `v<__version__>`.

### En attente

- **VirusTotal** : actif depuis le 9 décembre (secret `VT_API_KEY`). Chaque build analyse les deux programmes, le zip Lite et le pack app, et chaque release liste les rapports dans ses notes. Les notes de v0.2.0 ne les ont pas (publiée avant la clé).
- **Signature SignPath** : demande en cours auprès de SignPath Foundation. La signature n'est active que sur les tags, une fois les secrets en place.
- La branche `probe-resvg` peut être supprimée (la session cloud ne peut pas supprimer de branches).
- Gains de taille possibles : Poppler (101 Mio), FFmpeg en build partagé.

## Application Windows : en pause

Décision du 9 décembre 2026 : l'application est mise en pause (le projet open source Filee fait déjà mieux côté bureau). Le site devient le produit principal. Les releases et les mises à jour automatiques des moteurs restent en place.

## Plan d'outils du site

| Étape | Contenu | État |
|---|---|---|
| 1 | Socle : registre des outils (`web/src/tools.ts`), hub avec zone de dépôt universelle, recherche et « Recently used », section `/tools/converters/` avec une page par conversion (150, générées depuis `spec/`), redirection de `/tools/convert/`, page `/tools/licenses/` générée depuis `web/licenses/components.json` et testée, sitemap | Fait |
| 2 | Outils légers. **En ligne** : gabarit commun des pages d'outils (`web/src/toolkit/`, morceaux HTML partagés dans `web/shared/partials.mjs`), groupe Images avec compresser une image (jSquash), image vers SVG (vtracer, paquet officiel), alléger un SVG (svgo), retirer les métadonnées (sans réencoder). groupe PDF avec fusionner, découper, organiser les pages (vignettes, pivoter, déplacer, supprimer), images vers PDF, protéger par mot de passe (AES-256), déverrouiller. qpdf fait toutes les opérations sur les pages (rien n'est recalculé, texte et liens intacts), pdf-lib sert seulement pour images vers PDF. Groupe Audio et vidéo avec vidéo vers GIF (gifski, AGPL, lien vers sa source sous le bouton), couper sans réencoder (Mediabunny), normaliser le volume (FFmpeg loudnorm en deux passes, −14, −16 ou −23 LUFS). Tous testés dans Chromium. Le convertisseur encode aussi JPEG, WebP et PNG avec jSquash depuis le 9 déc. (validé par Alexandre) : JPEG 7 % plus léger et plus fidèle (PSNR 47 dB contre 44 avec ImageMagick), PNG 6 % plus léger, WebP identique ; ImageMagick lit toujours les images et écrit TIFF, ICO, BMP, GIF, et garde la main sur les images à profil de couleur autre que sRGB | Fait |
| 3 | PDF lourds. **En ligne** : compresser un PDF (Ghostscript 10 en WASM, AGPL, 15,5 Mo chargés au premier usage ; trois niveaux, −83 % à −94 % sur un PDF de photos ; le fichier d'origine est gardé si le résultat n'est pas plus léger ; un PDF protégé est refusé avec un message), OCR (tesseract.js 7, 8 langues dont le luxembourgeois ; une image donne un PDF cherchable ou du texte ; un PDF scanné reçoit une couche de texte invisible posée par qpdf sur les pages d'origine, sans les réencoder), PDF vers Word (pdf2docx et PyMuPDF sous Pyodide, 55 Mo au premier usage, champ mot de passe ; texte, gras et tableaux retrouvés dans le DOCX). Testés dans Chromium | Fait |
| 4 | Office et Markdown vers PDF. **En ligne** : LibreOffice compilé en WASM (@bentopdf/libreoffice-wasm 2.3.1, MPL-2.0 ; 78 Mo gzippés sur R2, 247 Mo une fois décompressés dans la page). Pages « Office to PDF » (DOCX, DOC, ODT, RTF, TXT, HTML, XLSX, XLS, ODS, CSV, PPTX, PPT, ODP ; champ mot de passe) et « Markdown to PDF » (Pandoc écrit un DOCX, LibreOffice l'imprime, comme dans l'exe). Le convertisseur fait aussi toutes les conversions LibreOffice de l'exe (documents Writer entre eux, tableurs et présentations vers PDF, Markdown vers PDF : 188 pages de conversion au lieu de 150). Pour un PDF, « PDF vers Word » et « compresser » renvoient aux pages d'outils, plus vers l'exe. Testé dans Chromium (3 s pour 4 fichiers une fois LibreOffice chargé) | Fait |
| 5 | IA. **En ligne** : détourer une image (background-removal d'IMG.LY, AGPL, modèle ISNet Apache-2.0 en 88 Mo ou 44 Mo, servi par le site ; aperçu avant/après sur damier) et transcrire l'audio ou la vidéo (Whisper base 81 Mo ou small 253 Mo, avec Transformers.js ; SRT, VTT ou TXT ; langue détectée ou choisie, dont le luxembourgeois ; les longs enregistrements sont coupés toutes les 10 min dans un silence). Les modèles Whisper ne sont pas sur npm : la CI les télécharge depuis Hugging Face à une révision fixée et les copie sur R2. Vérifié sur le site : discours de 11 s transcrit mot pour mot en 15 s, téléchargement du modèle compris | Fait |

- **Décidé le 9 déc.** : groupes `/tools/converters/`, `/tools/images/`, `/tools/pdf/`, `/tools/media/` ; pages en anglais d'abord, textes prêts pour une traduction française plus tard ; règle Cloudflare de limitation de débit sur `/tools/engines/` créée par Alexandre (20 requêtes par 10 s et par IP).
- **Ancienne adresse** : `/tools/convert/` redirige vers `/tools/converters/`. Son service worker est remplacé par un fichier qui vide les anciens caches et se désinstalle (`web/cloudflare/sw-retire.js`).
- **Pages d'outils** : <https://haineaux.com/tools/images/compress/>, `/tools/images/to-svg/`, `/tools/images/optimize-svg/`, `/tools/images/remove-metadata/`, `/tools/pdf/merge/`, `/tools/pdf/split/`, `/tools/pdf/organize/`, `/tools/pdf/from-images/`, `/tools/pdf/protect/`, `/tools/pdf/unlock/`, `/tools/media/to-gif/`, `/tools/media/trim/`, `/tools/media/normalize/`, `/tools/pdf/compress/`, `/tools/pdf/ocr/`, `/tools/pdf/to-word/`, `/tools/pdf/from-office/`, `/tools/pdf/from-markdown/`, `/tools/images/remove-background/`, `/tools/media/transcribe/`. Chaque page a la liste des fichiers avec la taille avant et après, un aperçu avant/après à curseur pour les images, le téléchargement en zip pour plusieurs fichiers et une ligne « Next: » qui passe le résultat à un autre outil sans nouveau dépôt.
- **Licences** : <https://haineaux.com/tools/licenses/>. Un test fait échouer le build si une dépendance de `web/package.json` n'y figure pas.

## Outils d'accessibilité (10 déc.)

Demandés le 10 déc. après l'audit des outils inclusifs, avec l'allemand en plus. Tout tourne dans le navigateur, rien n'est envoyé.

| Outil | Adresse | Moteur |
|---|---|---|
| Page du groupe | `/tools/access/` (le hub montre un seul bouton « Accessibility tools ») ; la transcription de fichiers y est aussi listée | |
| ~~Sous-titres en direct~~ | **Retiré le 16 déc.** à la demande d'Alexandre : encore 16 s de retard sur Pixel 7 Pro après correction, inutilisable. Page, code (micro, découpage des phrases, worklet), textes FR, tests et autorisation micro supprimés ; tout le site est revenu à `microphone=()`. Whisper reste pour la transcription de fichiers | |
| Lecture à voix haute | `/tools/access/read-aloud/` : texte collé, TXT, Markdown ou PDF ; phrase surlignée, clic sur une phrase pour lire à partir d'elle, vitesse, pause ; export WAV ; voix de l'appareil en option | Piper (voix FR siwis, DE thorsten, EN ljspeech, LB marylux, ~63 Mo chacune sur R2) + espeak-ng en WASM (18 Mo, servi par le site) |
| Lecture facilitée | `/tools/access/easy-read/` : police (Atkinson, OpenDyslexic…), taille, espacement des lettres, mots et lignes, largeur, couleurs de fond, guide de lecture, syllabes françaises en deux couleurs, impression ; « Listen to it » envoie le texte à la lecture à voix haute | Code maison ; OpenDyslexic (OFL) |
| Daltonisme et contraste | `/tools/access/color-vision/` : image vue en protanopie, deutéranopie, tritanopie, achromatopsie (complète ou partielle) ; contraste WCAG 2.2 de deux couleurs (prises dans l'image au clic), y compris le pire cas avec daltonisme ; export PNG ou ZIP | Matrices de libDaltonLens (domaine public) |
| Texte alternatif | `/tools/access/alt-text/` : une ou plusieurs images, description courte, moyenne ou longue, texte lu dans l'image ; à corriger avant usage ; export CSV. Descriptions **en anglais seulement** | Florence-2 base (Microsoft, MIT, ~290 Mo sur R2) |
| Sous-titres incrustés | Dans `/tools/media/transcribe/`, nouveau format « Video with the subtitles in the picture (MP4) » (plus le SRT) | FFmpeg.wasm (libass) avec Atkinson Hyperlegible Next |

- **Changement par rapport à l'audit** : les sous-titres en direct utilisent Whisper (déjà hébergé, couvre FR, DE, EN et LB) au lieu de sherpa-onnx (pas de modèle LB, et un moteur de plus à héberger).
- **Micro** : `Permissions-Policy` est `microphone=()` partout depuis le retrait des sous-titres en direct (16 déc.).
- **Voix luxembourgeoise** : les enregistrements marylux sont sous licence CC BY-NC-SA 4.0 (pas d'usage commercial). C'est indiqué sur la page et dans les licences. Nouvelle version du modèle en ligne depuis le 25 décembre, voir « Mentions juridiques ».
- **Modèles** : Piper et Florence-2 ne sont envoyés sur R2 qu'au déploiement de `main` ; ils n'ont donc pas pu être essayés ici (Hugging Face est bloqué dans cet environnement). Le phonétiseur, l'incrustation, le daltonisme et la lecture facilitée ont été vérifiés dans Chromium.
- **Tests** : 119 tests unitaires (dont découpage de la parole, daltonisme, syllabes), 7 nouveaux cas e2e (pages EN et FR, aucune requête externe, aucune violation CSP).

## Outils musicaux (en ligne le 10 déc.)

Demandés le 10 déc. après l'audit des logiciels libres pour la musicothérapie. Tout tourne dans le navigateur, rien n'est envoyé.

| Outil | Adresse | Moteur |
|---|---|---|
| Page du groupe | `/tools/music/` (le hub montre un seul bouton « Music tools ») | |
| Visionneuse de partitions | `/tools/music/score-viewer/` : MusicXML, MXL, MEI, ABC ; transposition par intervalle (aides pour instruments en si♭, mi♭, fa), tonalité affichée, écoute avec notes surlignées, impression A4, export MIDI et MEI | Verovio 6.4 (LGPL-3.0, WASM dans un worker) |
| Enregistrement vers partition | `/tools/music/audio-to-score/` : MP3, WAV, FLAC, OGG, AAC jusqu'à 10 min ; tout ou mélodie seule, niveau de détail, mesure, tempo deviné ; MusicXML et MIDI ; « Transposer » ouvre la visionneuse | Basic Pitch de Spotify (Apache-2.0, modèle servi par le site) |
| Profil d'improvisation | `/tools/music/improvisation/` : fichier MIDI ou enregistrement en direct d'un clavier (Web MIDI) ; un ou deux joueurs (point de partage du clavier, canal ou piste) ; densité, registre, intensité, pulsation, tonalité, dissonance seconde par seconde ; CSV et MIDI | Code maison, @tonejs/midi (MIT) |
| Carnet de chants | `/tools/music/songbook/` : notation ABC, transposition, écoute, impression d'un chant ou du carnet, import et export `.abc` ; gardé dans ce navigateur (`haineaux-tools-songbook`) | abcjs (MIT) |

- **Branchement avec la recherche de partitions (choix d'Alexandre, 10 déc.)** : liens dans les deux sens, et les ~1 350 Lieder d'OpenScore (CC0) convertis en MusicXML et servis par le site. Un bouton « Open in the score viewer » apparaît sur ces résultats.
- **Lieder** : la CI hebdomadaire (`sheet-music-index.yml`) convertit les fichiers MuseScore avec l'AppImage officielle de MuseScore 3.6.2 (empreinte SHA-256 vérifiée, écran virtuel Xvfb ; environ 30 min), les met bout à bout dans un seul fichier sur R2 (`/tools/engines/openscore-lieder/<empreinte>.bin`), et chaque chant est lu par une requête Range (une seule requête, sous la limite de débit). Rien n'est refait si le dépôt Lieder n'a pas changé. Si moins de 90 % des chants passent, l'étape échoue sans toucher au site.
- **Filtre (demandé le 10 déc.)** : dans la recherche de partitions, une case « Only the songs that open in the score viewer » limite la recherche aux 1 300 Lieder ouvrables ; sans mot, elle les liste tous. Adresse partageable avec `?viewer=1`.
- **CSP** : Verovio et abcjs écrivent des `<style>` et des attributs `style` ; ils sont retirés ou repassés par le CSSOM, sans assouplir la CSP.
- **Son** : petit synthé piano maison (WebAudio), aucun fichier de son.
- **Tests** : 107 tests unitaires, 33 cas e2e, pages anglaises et françaises vérifiées dans Chromium sans erreur de console.

## Version web

| Étape | Contenu | État |
|---|---|---|
| 0 | Spécification partagée `spec/` lue par Python et TypeScript, cas de référence testés des deux côtés | Fait |
| 1 | Squelette `web/` (Vite + TypeScript), Worker Cloudflare, déploiement automatique depuis `main` | Fait |
| 2 | Images (ImageMagick WASM, HEIC compris), SVG, PDF vers images et texte (pdf.js) | Fait |
| 3 | Vidéo et audio : encodeurs du navigateur (Mediabunny) pour MP4/MOV/MKV/WebM, sinon ffmpeg.wasm avec les mêmes réglages que l'exe | Fait |
| 4 | Markdown et documents (pandoc.wasm, mêmes choix que l'exe), mode hors ligne et installable (PWA), page des licences | Fait |
| Design | Refonte visuelle du hub, du convertisseur et des licences selon `docs/design-recipe.md` | Fait, en attente de ton avis |

- **Adresses** : le hub est sur <https://haineaux.com/tools/>, le convertisseur sur <https://haineaux.com/tools/converters/> et chaque conversion sur sa page (<https://haineaux.com/tools/converters/heic-to-jpg/>…). `/tools/convert/` redirige vers `/tools/converters/`.
- **Hébergement** : Cloudflare Free.
  - Un Worker `universal-converter` sert `/tools` et ses fichiers statiques.
  - Les moteurs de plus de 25 Mio (ffmpeg-core.wasm 32 Mio, pandoc.wasm 58 Mio) sont dans le bucket R2 `universal-converter-engines`. La CI les y envoie et le Worker les sert sous `/tools/engines/` avec un cache en périphérie.
- **Déploiement** : chaque push sur `main` qui touche `web/` ou `spec/` lance les tests, le build et le déploiement (`.github/workflows/web.yml`).
- **Le site indique** qu'il est open source et que les fichiers ne quittent jamais l'ordinateur.
- **Hors ligne** : après la première utilisation d'un outil, les pages s'ouvrent sans connexion (une simple visite n'enregistre rien, voir « Mentions juridiques »). Chaque moteur est gardé en cache dès qu'il a servi une fois. Le site peut aussi s'installer comme une application depuis le navigateur.
- **Licences** : <https://haineaux.com/tools/licenses/>, avec les textes complets.
- **Design** : guide permanent dans [docs/design-recipe.md](docs/design-recipe.md).
  - Accent vert profond (choisi le 9 déc.), défini en OKLCH, avec la liste des endroits où il a le droit d'apparaître en tête de `web/public/site.css` (styles communs aux trois pages).
  - Polices libres servies par le site (hors ligne) : Archivo pour les titres, Atkinson Hyperlegible Next pour l'interface.
  - Convertisseur : l'entrée à gauche, la sortie et les réglages à droite ; formats acceptés listés avant le dépôt ; coller des fichiers avec Ctrl+V ; zone de dépôt élargie ; résultat annoncé aux lecteurs d'écran.
  - Thème jour par défaut, aux couleurs de haineaux.com (#1a1917 sur #fafaf8). Un bouton « Night mode » dans la barre du haut passe au thème nuit. Le choix est gardé sur l'appareil et vaut pour les trois pages (`web/public/theme.js`).
  - Hub : une vraie capture du convertisseur au lieu d'une carte à icône.
  - Page du convertisseur : l'exemple mesuré avec une photo d'Alexandre a été retiré le 9 décembre (à sa demande).
  - Pied de page : « These tools are offered free of charge by A. Haineaux, in Luxembourg. Contact: contact@haineaux.com », puis Legal, Privacy et Terms (depuis le 25 déc.)
- **Lien vers l'exe** : un bouton « Get the Windows app », premier élément sous la barre du haut des pages de conversion (choix du 9 décembre), mène à la dernière release ; depuis l'étape 4 il est présenté pour les gros lots hors navigateur, puisque le site fait tout ce que fait l'exe.

### Français (9 déc.)

- **Adresses** : chaque page existe en anglais (`/tools/…`) et en français (`/tools/fr/…`), avec les mêmes chemins : <https://haineaux.com/tools/fr/>, <https://haineaux.com/tools/fr/converters/heic-to-jpg/>… Balises `hreflang` sur chaque page et dans le sitemap, pour que Google propose la bonne langue.
- **Menu de langue** : dans la barre du haut, à gauche de « Mode nuit » et dans le même style. Le bouton montre le drapeau et le code de la langue actuelle (EN ou FR) avec une flèche ; il ouvre une petite liste des deux langues (drapeau, code, nom). Drapeaux dessinés en SVG (les drapeaux emoji ne s'affichent pas sous Windows). Fonctionne sans script ; se ferme avec Échap ou un clic à côté. La langue choisie est gardée sur l'appareil (comme le thème) : une page ouverte plus tard dans l'autre langue bascule toute seule. Sans clic, c'est l'adresse qui décide (pas de détection automatique de la langue du navigateur).
- **Comment c'est fait** : les pages restent écrites en anglais. Au build, `web/cloudflare/post-build.mjs` fabrique les copies françaises avec `web/i18n/fr-pages.mjs` (textes des pages) et `web/i18n/fr.mjs` (textes affichés par le code, noms de formats et de réglages, page des licences). Le build s'arrête si une phrase anglaise n'a pas sa traduction, et un test vérifie la même chose pour le code. Typographie française (espaces insécables avant « : ; ? ! ») ajoutée automatiquement.
- **Aussi traduit** : messages d'erreur des outils, noms des zips téléchargés, tailles (« 2,4 Mo »), capture du convertisseur sur le hub. Sur les pages françaises, l'OCR coche le français par défaut. La recherche du hub comprend aussi les mots français (« fusionner », « détourer »…), avec ou sans accents.
- **Pour ajouter un texte** : l'écrire en anglais dans la page ou avec `t("…")` dans le code, puis ajouter sa traduction dans `web/i18n/`.

### Audit et optimisation (9 déc., en ligne depuis le commit e2da10f)

Audit complet du site et de chaque outil, puis corrections directes. Règles suivies : le guide visuel `docs/design-recipe.md` fait loi, tout reste sur l'appareil, aucun appel à un autre site, parité anglais/français, mobile autant que l'ordinateur, le moins de mots possible.

**Résultat avant → après**

| | Avant | Après |
|---|---|---|
| Lighthouse mobile / ordinateur | 100 / 100 | 99–100 / 100 |
| Poids moyen d'une page | 190 Ko | 139 Ko |
| Polices | 122 Ko | 62 Ko |
| Hub, affichage principal sur mobile (LCP) | 1,8 s | 1,5 s |
| Mots EN / FR, toutes pages | 7110 / 7576 | 3381 / 3591 |
| Requêtes vers d'autres sites | 0 | 0 |
| Cas de test de bout en bout | aucun | 33, tous OK |

**Tes décisions (9 déc.)**

| Choix | Raison |
|---|---|
| Les images converties perdent leurs métadonnées (EXIF, GPS…) par défaut ; une case « Garder les métadonnées » les conserve. L'orientation et le profil couleur sont gardés. | Une photo partagée ne doit pas révéler le lieu ni l'appareil sans qu'on le sache. Garder l'orientation et le profil évite une image couchée ou aux couleurs fausses. |
| Les trois paragraphes « à propos » deviennent une ligne : « Vos fichiers ne quittent jamais cet appareil. » (open source et licences restent dans le pied de page) | La clarté passe avant l'information ; c'est la seule phrase qui compte au moment de déposer un fichier. |
| « Obtenir l'app Windows » quitte le haut des pages de conversion pour un lien d'une ligne sous le bouton Convertir. | L'outil doit être le premier élément de la page ; l'app reste trouvable sans passer devant. |

**Choix faits pendant l'audit, et pourquoi**

- **Vitesse**
  - Polices réduites aux graisses et largeurs utilisées (Archivo 600–800, Atkinson 400–700) : c'était la moitié du poids de chaque page.
  - Hub : les listes d'outils sont dessinées par script, donc la place est réservée avant pour que le pied de page ne saute pas (sinon Lighthouse tombait à 76 sur ordinateur).
- **Sécurité et confidentialité**
  - Politique de sécurité stricte (CSP) : seuls les fichiers du site peuvent se charger, aucun style ni script en ligne. Elle bloque un éventuel script injecté et prouve qu'aucun fichier ne part ailleurs.
  - `unsafe-eval` est autorisé seulement pour les 5 moteurs qui en ont besoin (Python, LibreOffice, PDF vers Word, détourage, transcription), pas pour les pages. Liste dans `web/cloudflare/security-headers.mjs`.
  - Autres en-têtes : pas de référent envoyé, caméra, micro et position refusés, page impossible à encadrer par un autre site.
  - Le style de la page des licences est passé dans un fichier, parce que la CSP bloquait le style en ligne.
- **Qualité des fichiers produits**
  - JPEG produit depuis une image transparente : fond blanc, pas noir. C'est ce qu'on attend d'une photo ou d'un logo.
  - Un fichier mal nommé est reconnu par son contenu : « IMG_0001 » sans extension, ou « photo.png » qui est en fait un JPEG. Sinon la conversion échouait sans raison visible.
  - Un fichier vide est refusé tout de suite avec un message clair, au lieu d'une erreur du moteur.
- **Confort**
  - Dépôt de fichiers n'importe où sur la page, pas seulement dans la zone : c'est ce que les gens font.
  - Recherche du hub tolérante à une faute de frappe, ou deux à partir de 8 lettres. Elle ne sert que si la recherche exacte ne trouve rien, pour ne pas polluer les résultats.
  - Réglages gardés sur l'appareil d'une visite à l'autre (qualité, résolution…) : on refait souvent la même conversion.
  - Temps restant affiché seulement après 3 s, et seulement s'il reste plus de 5 s : en dessous, ce serait du bruit.
  - Messages d'erreur humains (fichier vide, endommagé, mémoire insuffisante), avec le détail technique au survol.
  - Alerte pour les très gros fichiers : plus de 300 Mo sur iPhone et iPad, plus de 2 Go ailleurs, la limite de mémoire des navigateurs.
  - Message clair si le navigateur est trop ancien.
  - L'annonce du téléchargement d'un moteur n'apparaît qu'à partir de 5 Mo : en dessous, c'est instantané.
- **Textes**
  - Phrases d'introduction retirées des pages d'outils.
  - Listes de formats raccourcies.
  - Liens « code source » retirés des crédits : la page des licences les garde.
  - Indices réduits.
  - Champs de temps « Début » / « Fin ».
  - Sur PDF vers Word, un seul indice utile : « PDF scanné ? Passez d'abord par l'OCR. »
  - Encadrés de réglages vides retirés.
- **Accessibilité**
  - Nom accessible du menu de langue corrigé : c'était le seul défaut Lighthouse.
  - Fichiers ignorés annoncés aux lecteurs d'écran.
  - Liste de formats vide marquée « — ».
  - Fil d'Ariane raccourci sur téléphone pour tenir sur une ligne.
- **Partage (SEO léger)** : aperçus Open Graph en anglais et en français (`og-en.jpg`, `og-fr.jpg`), pour qu'un lien partagé montre une image et un titre propres. Captures du hub refaites.
- **Code et tests**
  - 33 cas de bout en bout (`npm run e2e` dans `web/`, fichiers de test dans `web/e2e/fixtures/`). Chaque outil est vérifié, ainsi que les cas limites : fichier vide, endommagé, sans extension, nom accentué ou japonais. Le test échoue aussi si une page appelle un autre site ou viole la CSP.
  - Un test refuse les traductions françaises inutilisées : 103 retirées.
  - Dépendances mises à jour : mediabunny, workers-types.
  - Code partagé avec l'app Windows : aucun changement ; voir [WINDOWS_APP_IMPACT.md](WINDOWS_APP_IMPACT.md) pour ce que l'app pourrait reprendre.

**Laissé de côté, pour plus tard**

- GPS dans les vidéos : ffmpeg copie encore les métadonnées. Impact moyen, effort faible.
- Safari et Firefox non testés : seul Chromium tourne dans l'environnement d'audit.
- Transcription non testée localement : les modèles viennent de Hugging Face, bloqué dans cet environnement. Elle marchait en ligne au lancement.
- Mise à jour de magick-wasm (0.0.47).
- Alerte de sécurité zod dans la librairie de détourage : sans risque réel, elle ne valide que notre propre configuration.
- HSTS sur tout le domaine et ligne sitemap dans le robots.txt du site principal : à régler côté haineaux.com, hors de ce dépôt.

### Recherche de partitions (en ligne depuis le 10 déc., commit 35a787b)

| Point | Détail |
|---|---|
| Page | `/tools/music/sheet-music/` et `/tools/fr/music/sheet-music/`, nouveau groupe « Music » sur le hub. Une barre de recherche (titre, compositeur ou numéro de catalogue), une ligne par œuvre avec un bouton par bibliothèque, « Show more », et des liens « chercher aussi sur Musopen / CPDL » qui reprennent la recherche |
| Sources indexées | **IMSLP** (API publique `API.ISCR.php`, ~270 000 œuvres, métadonnées CC BY-SA 4.0, lien vers la page de l'œuvre), **Mutopia** (~2 100 pièces, lien direct vers le PDF A4), **OpenScore Lieder** (~1 460 mélodies, CC0, lien vers MuseScore) |
| Sources écartées | **Musopen** : conditions d'utilisation qui interdisent de copier le catalogue, recherche protégée contre les robots. **CPDL** : bloque les accès automatiques. Les deux restent accessibles par un lien de recherche |
| Dédoublonnage | Une œuvre = une ligne. Même compositeur et même numéro de catalogue (Op., BWV, K., D., Hob., RV, HWV…), ou pièce numérotée rattachée à l'œuvre entière (« Op. 9, No. 2 » de Mutopia va sur « Nocturnes, Op.9 » d'IMSLP, noté « No. 2 »), ou même titre. Compositeurs Mutopia (« F. F. Chopin ») rapprochés d'IMSLP par nom de famille + initiale. Code : `web/shared/sheetmusic.mjs`, testé dans `web/test/sheetmusic.test.ts` |
| Index | Construit au build depuis `web/data/sheet-music/*.tsv` en un fichier versionné `assets/sheet-music-<hash>.json`, mis en cache par le service worker. La recherche tourne dans un worker du navigateur : aucune requête vers les bibliothèques avant un clic |
| Résultat | 272 313 œuvres de 30 566 compositeurs ; 1 646 œuvres ont des liens de plusieurs bibliothèques (633 pièces Mutopia et 297 mélodies OpenScore fusionnées avec IMSLP). Index de 12 Mo, 2,4 Mo compressé (brotli), chargé en ~1,3 s, recherche instantanée |
| Classement | Les mots doivent commencer un mot du titre ou du nom. Bonus : mot dans le titre ou le compositeur, nombre exact (« symphony 5 » avant Op.55), titre identique, compositeur publié aussi par Mutopia/OpenScore (les classiques avant les compositeurs vivants très prolifiques), œuvre présente dans plusieurs bibliothèques |
| Longues listes | Plus de 3 liens d'une même bibliothèque (Goldberg : 32 PDF Mutopia) sont repliés derrière un bouton « Mutopia PDF · 32 pieces » ; chaque pièce a son nom (« Aria », « 12 ») |
| Mise à jour | Workflow `sheet-music-index.yml` chaque lundi (choix d'Alexandre le 10 déc.) : télécharge les 3 catalogues (une requête par seconde), commite s'ils ont changé et relance le déploiement. Une source en échec garde son fichier précédent |

### Pistes pour la suite

- Design : rien en attente.
- Pistes issues de la recette : afficher le gain (taille avant/après) quand la conversion est finie, une image de partage (OG) par outil.
- Autres pistes : un bouton « tout rendre disponible hors ligne », de nouveaux outils sur le hub.

### Décisions

- Pas de serveur : tout est converti dans le navigateur.
- Restent réservés à l'exe : Office vers PDF, documents Writer, Markdown vers PDF, Compress PDF et PDF vers Word. Le site renvoie vers l'app Windows.
- Règle WAF de limitation de débit sur `/tools/engines/` : créée par Alexandre le 9 décembre.
- HTTP vers HTTPS (10 déc.) : pas de redirection dans le Worker. Elle obligeait le Worker à passer sur chaque requête `/tools` (quota gratuit de 100 000 par jour), Alexandre a choisi de garder `/tools` tel quel. Le réglage « Always Use HTTPS » de la zone reste au choix du propriétaire du domaine.

## Mobile (fil « Make all tools fully mobile-friendly », 10-16 déc.)

> 16 déc. : l'outil sous-titres en direct a été **retiré** (retard de 16 s sur téléphone jugé inutilisable). Ce qui suit à son sujet est l'historique ; les autres corrections mobiles restent en ligne.

Demande d'Alexandre : les sous-titres en direct affichaient « The microphone is blocked… » sur téléphone, sans réglage visible ; rendre toute la partie /tools compatible mobile.

- **Micro, diagnostic** : les en-têtes en ligne laissent bien le micro aux sous-titres (`microphone=(self)`, vérifié sur haineaux.com : un navigateur sans micro obtient « No microphone found », pas un refus). Le refus vient donc du téléphone : site bloqué dans le navigateur, navigateur sans accès au micro dans les réglages du téléphone, ou page ouverte dans le navigateur intégré d'une autre application (Instagram, Gmail…), qui ne demande jamais.
- **Micro, correction** (`web/src/access/mic.ts`) : le message dit maintenant où toucher selon l'appareil : Safari iPhone (aA › Réglages du site web › Microphone), Chrome/Firefox sur iPhone (Réglages › Apps › navigateur › Microphone), Android (icône à gauche de l'adresse › Autorisations, sinon Paramètres › Applications), navigateur intégré d'une app (ouvrir dans Safari/Chrome), micro occupé par un appel. Le contexte audio est créé au toucher de Démarrer (Safari), micro repris sans réglages s'il refuse les options.
- **Essais réels** : iPhone 14 + Brave OK le 11 déc. Brave se présente comme Safari : il a sa propre consigne (Réglages › Apps › Brave). Le message finit par l'erreur exacte du navigateur, ex. « (NotAllowedError, denied) ». 16 déc. : Pixel 7 Pro + Brave ne pose aucune question tant que le micro de l'app Brave est sur « Demander à chaque fois » (comportement de Brave Android) ; le message Android le dit maintenant.
- **Retard de 50 à 60 s sur téléphone** : Whisper coûte autant pour 1 s que pour 30 s de son ; sur téléphone chaque phrase prenait plus de temps qu'elle n'en durait, et la file grossissait. Désormais les phrases en attente partent ensemble en un seul passage, et les brouillons s'arrêtent quand un passage prend plus de 1,5 s.
- **Plein écran sur iPhone** : Safari iPhone n'a pas de plein écran pour un élément ; les sous-titres remplissent alors la fenêtre, avec « Exit full screen » en bas.

**Audit mobile de toutes les pages** (hub, convertisseurs, images, PDF, médias, musique, accessibilité, recherche de partitions ; EN et FR ; iPhone SE, iPhone 15, Pixel 7 en émulation Chromium) :

| Constat | Correction |
|---|---|
| Aucune page ne déborde en largeur, textes « Drop… » déjà remplacés par « Choose… » au doigt | Rien à faire |
| Cases à cocher de 18 px, parfois écrasées par un long libellé | 22 px au doigt, jamais écrasées, libellé entier cliquable (44 px) ; menu de langue et « Mode nuit » à 40 px |
| Carnet de chants : champ ABC en 15 px, Safari iPhone zoome dessus | 16 px au doigt |
| Bouton « Choose a folder… » : Android n'ouvre que des fichiers, iPhone seulement depuis iOS 18.4 | Bouton (et « Include subfolders ») masqué là où il ne marche pas |
| Lecture à voix haute : le son était créé après le chargement de la voix, Safari iPhone le laisse muet ; le bouton silence de l'iPhone coupe le son web | Son créé au toucher, page déclarée « lecture » (joue même en silencieux) ; idem pour le synthé des outils musicaux |
| Photos et vidéos téléchargées vont dans Fichiers, pas dans Photos | Bouton « Share… » à côté de Download sur téléphone : feuille de partage (Enregistrer l'image / la vidéo, ou une autre app). Rien ne passe par le site |
| Outils lourds (LibreOffice, Python/pdf2docx, Whisper small, Florence-2, incrustation vidéo) | Phrase sur téléphone : peut manquer de mémoire, un ordinateur est plus sûr ; seuil « fichier très gros » à 300 Mo sur Android aussi ; 2 images traitées à la fois au lieu de 4 |
| Profil d'improvisation : « Try Chrome, Edge or Firefox » sur iPhone, alors qu'aucun navigateur iPhone n'a le MIDI | Message propre à l'iPhone : enregistrer sur le clavier ou une app, puis ouvrir le fichier MIDI |
| « Click the image… », « Click again to delete » | « Tap… » au doigt, « Press again to delete » |
| Bouton principal resté vert à côté de « Download » sur les outils | Repasse en blanc comme sur le convertisseur |

- **Vérifié** : COOP/COEP et SharedArrayBuffer existent sur Safari iPhone depuis iOS 15.2 ; WebCodecs déjà testé avant usage (repli FFmpeg) ; aucun survol ni glisser obligatoire (organiser un PDF a ses flèches).
- **Tests** : 121 tests unitaires (dont 2 nouveaux pour le micro), e2e 40 cas OK sur bureau, Pixel 7, iPhone 15 et iPhone SE (`DEVICE="Pixel 7" npm run e2e`). WebKit n'est pas installé dans cet environnement : Safari réel non testé, seule son identité est simulée dans Chromium.

## Nettoyer un texte (en ligne depuis le 16 déc., commit 7ee424d)

Demande d'Alexandre : refaire un outil comme cleanpaste.site, sans rien envoyer à un serveur. L'audit a montré que cleanpaste.site envoie chaque texte collé à son serveur (Supabase), le fait réécrire par ChatGPT pour l'option « statistical watermarks », et garde le texte des comptes connectés. Ici, tout se passe dans la page.

- **Page** `/tools/text/clean/` (et `/tools/fr/text/clean/`), premier outil d'un nouveau groupe « Text » du hub. On colle (bouton « Paste » ou appui long), le résultat se met à jour à chaque frappe : nombre de caractères trouvés, liste par sorte (code Unicode, combien retirés, remplacés, gardés et pourquoi), texte d'origine avec chaque caractère montré dans une petite case, texte propre avec « Copy », « Download (.txt) » et « Share… » sur téléphone.
- **Ce qui est nettoyé** : caractères invisibles (espaces sans chasse, BOM, trait d'union conditionnel, contrôles de direction, caractères d'étiquette, sélecteurs de variante en trop, codes de contrôle), espaces spéciales et retours à la ligne spéciaux, lettres stylisées (𝐠𝐫𝐚𝐬, ｌａｒｇｅ, ﬁ, Ⓐ, petites capitales), lettres sosies d'un autre alphabet dans un mot latin, accents empilés. En option : guillemets et tirets typographiques, marques Markdown, espaces en trop, lignes coupées d'un PDF, garder les espaces insécables du français.
- **Ce qui est gardé** : ce dont une langue ou un emoji a besoin (liant dans un mot hindi ou persan, emoji famille, drapeau de l'Écosse, marques de direction dans un texte arabe ou hébreu, sélecteur d'un emoji ou d'un caractère chinois). Un texte russe ou grec n'est jamais « corrigé ».
- **Texte caché révélé** : un texte écrit en caractères d'étiquette ou en sélecteurs de variante (technique pour cacher des consignes à une IA) est décodé et affiché avant d'être retiré.
- **Pas de réécriture « anti-détection d'IA »** : choix de l'audit, validé par Alexandre.
- **Listes écrites à la main, puis croisées** (`web/scripts/check-clean-text.mjs`, rapport dans [docs/clean-text-coverage.md](docs/clean-text-coverage.md)) avec Unicode 17 (13 propriétés : tous les caractères ignorables, de format, de contrôle, d'espace, de direction, sélecteurs, non-caractères) et 7 listes open source (char-out, anti-trojan-source, ESLint, zero-width, VS Code, invisible-characters.com, confusables Unicode via unhomoglyph). Tout ce qu'elles listent est traité, sauf 16 caractères laissés exprès, chacun avec sa raison (caractères visibles, codes non attribués, erreurs d'une source). 283 lettres sosies sur 283. Aucune bibliothèque n'est embarquée : les listes servent seulement au contrôle.
- **Licences** : page des licences complétée (données Unicode, licence Unicode v3).
- **Tests** : 17 tests unitaires de l’outil, e2e complet 41 cas OK dont EN et FR (bureau, iPhone 15, Pixel 7), captures iPhone SE et mode nuit. Safari réel non testé (WebKit absent ici).

## Écrit par une IA ? (en ligne depuis le 16 déc.)

Demande d'Alexandre : après l'audit des détecteurs, une page avec deux boutons vers des détecteurs en ligne, un avertissement et un second clic avant de partir.

- **Page** `/tools/text/ai-check/` (et `/tools/fr/text/ai-check/`), groupe « Text » : Pangram (le moins de fausses accusations dans l'étude de l'université de Chicago, 2025) et GPTZero. Le premier clic affiche l'avertissement (le texte part sur leurs serveurs, lien vers leur politique de confidentialité, pas de texte personnel ou d'autrui sans accord, leur score n'est pas une preuve), le second ouvre leur site. Puis les limites de tout détecteur.
- **Analyse locale retirée le jour même** : une première version faisait tourner un petit modèle (Qwen2.5-0.5B, 520 Mo) dans le navigateur. Calibrée sur 252 textes, elle ne repérait que 13 textes IA sur 45, et un essai d'Alexandre sur un texte noté 71 % IA par un détecteur commercial n'a rien donné. Code, modèle (supprimé de R2 au déploiement), licence et calibrage retirés ; l'historique Git les garde (commit 3a5e683).
- **Tests** : e2e EN et FR OK sur bureau, Pixel 7 et iPhone 15.

## Images du domaine public (en ligne depuis le 24 déc., commit 19f1c53)

Demande d'Alexandre : après l'audit d'une galerie fédérée (rapport et CSV de 68 sources dans les fichiers du projet, `public-domain-gallery/`), plutôt qu'un moteur à nous (85 à 150 h, Arkivism couvre déjà presque tout), une page de liens incluant Arkivism. Tout en anglais, traduit en français.

- **Page** `/tools/images/public-domain/` (et `/tools/fr/images/public-domain/`), groupe « Images » : Arkivism en tête, puis Europeana, Wikimedia Commons, Openverse ; peintures et objets ; illustrations, livres et sciences ; Japon et Asie ; photographie. Chaque lien a une ligne de description et une ligne sur la réutilisation (libre, citer la source, vérifier chaque image). Aucune image chargée depuis ces sites : la page reste 100 % locale.
- **Tests** : build, vitest, e2e complet (45 cas) OK ; nouveaux cas EN et FR OK sur bureau, Pixel 7 et iPhone SE.

## Historique

- **25 déc. 2026** : lot 2 de l'audit, deuxième chantier : les photos HEIC et AVIF dans tous les outils d'images, mises en ligne avec l'accord d'Alexandre, voir « Lot 2, photos HEIC et AVIF ».
- **25 déc. 2026** : lot 2 de l'audit, premier chantier : la barre d'action sur téléphone, mise en ligne avec l'accord d'Alexandre, voir « Lot 2, barre d'action sur téléphone ».
- **25 déc. 2026** : réparation pour Safari, mise en ligne avec l'accord d'Alexandre. Un fichier ajouté n'apparaissait pas dans la liste, ni son état, ni ses erreurs : Safari ne remarque pas qu'une liste vide se remplit quand une règle de style s'écrit `:has(:empty)` ([défaut connu](https://bugs.webkit.org/show_bug.cgi?id=239868)). Vu et corrigé dans WebKitGTK 2.52, le moteur de Safari sous Linux. Un test empêche ce défaut de revenir.
- **25 déc. 2026** : premier usage d'un outil accéléré (cache hors ligne après le moteur), mis en ligne avec l'accord d'Alexandre et mesuré sur haineaux.com, voir « Mentions juridiques et stockage ».
- **25 déc. 2026** : lot 1 des corrections de l'audit mis en ligne avec l'accord d'Alexandre, vérifié sur haineaux.com, voir « Audit de décembre 2026 et lot 1 des corrections ».
- **25 déc. 2026** : recommandations juridiques (points 1 à 11) mises en ligne avec l'accord d'Alexandre, voir « Mentions juridiques et stockage ».
- **24 déc. 2026** : page « Images du domaine public » (groupe Images) mise en ligne avec l'accord d'Alexandre, vérifiée sur haineaux.com.
- **16 déc. 2026** : outil « Écrit par une IA ? » (groupe Text) mis en ligne avec l'accord d'Alexandre, puis réduit à une page de redirection vers Pangram et GPTZero (analyse locale trop faible).
- **16 déc. 2026** : outil « Nettoyer un texte » (nouveau groupe Text) mis en ligne avec l'accord d'Alexandre, vérifié sur haineaux.com.
- **16 déc. 2026** : sous-titres en direct retirés du site à la demande d'Alexandre (retard de 16 s sur Pixel 7 Pro, inutilisable) : page EN/FR, code, textes, tests et autorisation micro supprimés ; la page Accessibilité commence par la transcription de fichiers.
- **11 déc. 2026** : sous-titres en direct : message du micro adapté au téléphone (iPhone, Android, navigateur intégré), plein écran de secours sur iPhone. Audit mobile de toutes les pages /tools et corrections, mis en ligne avec l’accord d’Alexandre (main f899e38).
- **10 déc. 2026** : outils d'accessibilité (sous-titres en direct, lecture à voix haute, lecture facilitée, daltonisme, texte alternatif, sous-titres incrustés) préparés sur une branche, en attente de mise en ligne. outils musicaux (visionneuse, enregistrement vers partition, profil d'improvisation, carnet de chants) mis en ligne avec l'accord d'Alexandre. Lieder : le MuseScore 3.2 d'Ubuntu ne lisait que la moitié des chants, la CI utilise donc l'AppImage officielle de MuseScore 3.6.2 (choix d'Alexandre) ; 1 300 chants sur 1 300 convertis (27 Mo sur R2) et bouton « Open in the score viewer » mis en ligne. redirection HTTP vers HTTPS dans le Worker préparée puis écartée (quota). Lien vers la note de passation du site racine ajouté. Outil de recherche de partitions (IMSLP, Mutopia, OpenScore) mis en ligne avec l'accord d'Alexandre, index mis à jour chaque lundi.
- **9 déc. 2026**
  - Site en français : sélecteur EN · FR, toutes les pages sous `/tools/fr/`.
  - Bouton de langue habillé comme « Mode nuit », puis transformé en menu déroulant (drapeau + EN/FR).
  - Audit GitHub des projets open source, application Windows mise en pause, plan d'import de 16 outils sur le site, puis étape 1 (hub, 150 pages de conversion, licences).
  - Étape 2 commencée : quatre outils d'images en ligne (compresser, image vers SVG, alléger un SVG, retirer les métadonnées), puis six outils PDF (fusionner, découper, organiser, images vers PDF, protéger, déverrouiller), puis trois outils audio et vidéo (GIF, couper, normaliser) : étape 2 terminée, 13 outils en plus du convertisseur.
  - Étape 3 : compresser un PDF, OCR et PDF vers Word en ligne.
  - Étape 5 : détourage et transcription (Whisper).
  - Étape 4 : LibreOffice dans le navigateur (Office vers PDF, Markdown vers PDF, conversions de documents du convertisseur).
  - v0.2.0 publiée.
  - Spécification partagée.
  - Version web en ligne : images, SVG et PDF, puis passage sous `/tools`, puis vidéo et audio, puis Markdown, mode hors ligne et licences.
  - Recette de design enregistrée, puis refonte visuelle du site (accent vert, nouvelles polices, mise en page outil à gauche et réglages à droite).
- **8 déc. 2026** : phases 0 à 4 de l'application Windows.

## Mentions juridiques et stockage (en ligne depuis le 25 déc.)

Recommandations juridiques validées par Alexandre pour /tools, gratuit et sans but commercial.

- **Voix luxembourgeoise** : modèle marylux à la révision a71e68e de `rhasspy/piper-voices` (affiné depuis hifi_tts_92, CC BY 4.0, et non plus depuis Lessac, limitée à la recherche). Révision propre à cette voix : les trois autres gardent la leur et ne sont pas retéléchargées. L'ancienne voix est supprimée de R2 depuis le 25 décembre, avec l'accord d'Alexandre.
- **Phrases ajoutées** (EN et FR) : usage non commercial sous la voix luxembourgeoise, voix de synthèse près de « Save as a WAV file », droit de déverrouiller un PDF, accord des personnes enregistrées.
- **Fichiers WAV** : après le son, un commentaire (LIST/INFO) et une fiche XMP (`_PMX`, IPTC `trainedAlgorithmicMedia`) disent que la voix est de synthèse. Lu jusqu'au bout dans Chromium, Firefox et WebKitGTK. Ces métadonnées se perdent si le fichier est converti : elles ne suffisent pas à elles seules à une obligation légale de marquage.
- **Stockage** : une visite n'enregistre plus rien. Le cache hors ligne (environ 5 Mo) s'installe à la première utilisation d'un outil ; ceux qui l'ont déjà gardent les mises à jour. Les fichiers déposés sur l'accueil et jamais repris sont effacés par la première page de /tools ouverte plus de 5 minutes après. La liste « Recently used » a un bouton « Clear » et ne retient un outil qu'une fois utilisé.
- **Premier usage d'un outil** : le cache hors ligne partait en même temps que le moteur, et chaque fichier deux fois (490 demandes). Sur haineaux.com, le premier résultat arrivait après 7 à 9 s ; il arrive maintenant en 0,5 à 1,7 s (petits fichiers d'essai, ordinateur, iPhone 15 et Pixel 7 simulés, 25 déc.). Le cache s'installe par six fichiers, une seule fois, et laisse passer le moteur d'abord. Tests ajoutés : `web/test/sw.test.ts` et un contrôle dans le navigateur.
- **Sources des moteurs** : chaque composant GPL, AGPL ou LGPL pointe vers le commit ou la version servie. Un test échoue si un paquet est mis à jour sans son lien. Deux limites : Ghostscript (le paquet ne dit pas de quel commit il est compilé, seulement la version 10.06.0) et FFmpeg (quelques bibliothèques, dont x264 et LAME, sont prises sur une branche et non à une version fixe). Pour piper-phonemize et espeak-ng, les commits sont déduits des dates et des instructions de compilation.
- **Page des licences** : sur téléphone, chaque composant s'affiche en bloc ; elle débordait en largeur.
- **Pied de page** (25 déc.) : « These tools are offered free of charge by A. Haineaux, in Luxembourg. », puis les liens Legal, Privacy (`#privacy`) et Terms (`#liability`) ; lien Terms aussi sur Read aloud et Unlock. Les pages françaises mènent à la page anglaise `/legal/` : `/legal/fr/` n'existe pas encore. Quand elle sera en ligne, changer les adresses des pages françaises (`web/shared/partials.mjs` et les deux pages).

## Audit de décembre 2026 et lot 1 des corrections

Audit de tout `/tools` le 24 décembre : fonctions, parcours, téléphones simulés, sécurité, référencement. Il propose trois lots. Le lot 1 (corrections rapides) est en ligne depuis le 25 décembre, avec l'accord d'Alexandre. Il ne change pas la mise en page.

| Sujet | Avant | Maintenant |
|---|---|---|
| Scans en JPEG 2000, JBIG2 ou CCITT (PDF vers image, OCR, Organiser, Lecture) | Page blanche, « Terminé » | Lisibles : les décodeurs de pdf.js sont livrés et chargés seulement si un PDF en a besoin |
| Supprimer les métadonnées, Compresser | Photo animée : GPS gardé dans la seconde image ; un JPEG déjà léger ressortait tel quel | Le fichier produit est relu avant d'annoncer « Retiré » ; la page dit quand une vidéo, une seconde image ou la carte HDR part |
| JPEG incomplet, images animées | Moitié grise ou vue fixe, sans rien dire | Signalé sur la ligne avant de lancer. GIF vers WebP et WebP vers GIF gardent l'animation (jusqu'à 60 millions de pixels, 24 sur téléphone) |
| TIFF de plusieurs pages | Première page seulement | Toutes les pages, dans le convertisseur, Images vers PDF et l'OCR |
| Grands PNG (24 mégapixels et plus) | Blocage sans fin | 17 s pour 24 mégapixels |
| Moteur qui s'arrête, Annuler | Page bloquée | Erreur affichée, Annuler immédiat, moteur neuf pour le fichier suivant |
| Diviser, Organiser | Signets, titre et pièces jointes perdus | Gardés, et rien des pages retirées ne reste caché dans le fichier (texte, images, champs, signets) |
| Fusionner, Protéger, Déverrouiller | Un PDF verrouillé marquait toute la liste ; « Wrong password. » sur un PDF déjà protégé | Seule la ligne fautive est marquée ; la page dit ce qui n'est pas repris, et si le PDF était déjà protégé ou ne l'était pas |
| Images vers PDF | Photo verticale : PDF dix fois trop lourd | Poids des photos, TIFF accepté |
| Messages d'erreur | 14 échecs sur 16 vagues en français | La raison précise, dans les deux langues, près du bouton ou sur la ligne |
| Hors ligne ou téléchargement coupé | « mémoire insuffisante ? » | Un message commun à tous les moteurs, et réessayer marche sans recharger |
| Transcrire | « La détecter » supposait l'anglais ; luxembourgeois illisible | Langue lue dans le son et affichée ; silences sautés ; modèle LuxASR (Université du Luxembourg, OpenMDW 1.0) pour le luxembourgeois |
| Recherche de l'accueil | 98 recherches justes sur 167 | 166 sur 167, une faute de frappe pardonnée ; test automatique |
| Zone de dépôt | AVIF, MusicXML, ABC, MIDI refusés | Acceptés, avec TIFF et sous-titres ; un test compare la liste à chaque outil |
| Lecture à voix haute en allemand | « ei » et « au » dits en deux sons | Sons fusionnés comme le demande la voix : 18 % de mots mal compris avant, 11 % après (12 phrases) |
| LibreOffice (Office et Markdown vers PDF) | Restait parfois bloqué sans fin, surtout sur un appareil occupé ou après quelques fichiers (6 essais sur 25). CSV vers PDF se bloquait à chaque fois | 0 blocage sur 25 dans les mêmes conditions. S'il ne répond plus, il est relancé une fois, puis la page le dit. Un fichier Office abîmé est annoncé tout de suite |
| Noms des outils | Deux noms pour certains | Un seul partout ; titres d'onglet de 60 caractères et descriptions de 160 au plus |

- **Contrôles du 25 décembre** : 349 tests unitaires et 90 contrôles dans le navigateur (contre 45 avant), tous réussis, sur ordinateur, iPhone 15 et Pixel 7 simulés. Après la mise en ligne, les fichiers publiés sont les mêmes, octet par octet, que ceux de la version testée. Les contrôles ont été refaits sur haineaux.com : 90 sur ordinateur, 42 en iPhone 15 et 42 en Pixel 7 simulés, tous réussis. Pas encore essayé sur un vrai téléphone ni dans Safari.
- **Mise en ligne protégée** : le jeton Cloudflare n'est donné qu'aux trois étapes qui publient, les paquets s'installent sans lancer leurs scripts, les actions GitHub sont figées par leur empreinte. À faire suivre à la main quand une action sort une nouvelle version. `sheet-music-index.yml` ne se lance plus sur une branche.
- **CI** : le contrôle de style de l'application Windows ne lit plus `web/`, il échouait depuis le 9 décembre à cause d'un fichier d'essai du site. Une seconde panne était cachée derrière : `THIRD_PARTY_NOTICES.md` n'était plus à jour après la mise à jour des moteurs du lundi. Le fichier est refait, et cette mise à jour le refera chaque fois.
- **Licences** : ajout des décodeurs, polices et tables livrés avec pdf.js, du catalogue IMSLP (CC BY-SA 4.0) et du modèle LuxASR.
- **R2** : 8 fichiers de plus (le modèle luxembourgeois, et un moteur de transcription de 14 Mo au lieu de 27).
- **LibreOffice** : le paquet n'est pas modifié. Un script à nous (`web/src/engines/office.start.js`) l'empêche de demander plus de fils d'exécution qu'il n'en a, ce qu'il attendait sans fin.
- **Reste à décider** : le champ « Password » d'Office vers PDF n'ouvre aucun fichier protégé, même avec le bon mot de passe. C'était déjà le cas avant. Le réparer ou le retirer.
- **Limites connues** : sur 5 vraies voix luxembourgeoises, 1 texte presque juste, 2 compréhensibles et 2 mauvais. La détection prend le luxembourgeois pour de l'allemand : la page dit de le choisir. Un PNG animé perd toujours son mouvement, avec un avertissement. Une page abîmée empêche de vérifier toutes les images d'un PDF : la page le dit.

## Lot 2, barre d'action sur téléphone

Premier chantier du lot 2 (point 9 du plan de l'audit), en ligne depuis le 25 décembre avec l'accord d'Alexandre.

| Sujet | Avant | Maintenant |
|---|---|---|
| Téléphone : l'action | Sous les réglages, hors de l'écran ; la progression aussi | Une barre reste en bas de l'écran, avec le seul bouton utile : l'action, puis Annuler, puis Télécharger. Une ligne dit où en est le travail et le temps qui reste |
| Téléphone : les réglages | Une colonne à traverser avant le bouton | Repliés en une ligne qui montre les valeurs choisies. Un champ obligatoire (mot de passe, pages, début et fin) reste ouvert |
| Téléphone : les fichiers | Un titre, deux boutons, un tableau qui coupe les noms | Un gros bouton pour choisir ; chaque fichier sur deux lignes, son nom coupé au milieu, puis sa taille et son résultat |
| Téléphone : l'en-tête | Deux lignes | Une ligne : retour, langue en lettres, mode nuit |
| Touche Entrée | Ne faisait rien | Passe au champ suivant, puis lance l'action |
| Convertisseur : le résultat | Téléchargé tout seul | « Télécharger », « Partager… » sur téléphone, « Ensuite : … », comme les autres outils. La ligne du fichier dit « JPG, 1,2 Mo » |
| Convertisseur : les réglages | Trois menus, dont certains sans effet | Seulement ceux qui changent le résultat. Un test compare la liste à ce que fait chaque moteur |
| Convertisseur : une liste mélangée | Un seul format pour tout | Un format par type de fichier |
| Un réglage changé après un résultat | Rien ne disait que le résultat n'y répondait plus | L'action redevient le bouton principal, le résultat reste à télécharger |
| Un bouton sans fichier | Grisé, sans explication | Répond « Ajoutez d'abord un fichier. » |
| Compresser une image | Avant et après de la première photo seulement | Un clic sur une ligne montre l'avant et l'après de cette photo ; la qualité est dite en chiffre |
| Nettoyer un texte, sur ordinateur | Le résultat sous le texte | Le résultat et « Copier » à côté du texte |
| Supprimer l'arrière-plan | AVIF, GIF, BMP et fichiers sans type refusés, alors que la page les annonce | Acceptés. Les essais donnaient à tous les fichiers un type passe-partout, ils leur donnent maintenant celui que donne un navigateur |

- **Où** : 20 outils passent par `mountTool()` et partagent la barre, avec le convertisseur et trois pages qui ont leur propre code (décrire une image, lire à voix haute, enregistrement vers partition). Code commun dans `web/src/toolkit/` (`bar.ts`, `fold.ts`, `rows.ts`, `pick.ts`) et `web/shared/partials.mjs`, réglages utiles dans `web/src/usefulSettings.ts`.
- **iPhone** : la barre tient compte de la marge du bas de l'écran, laisse la place au clavier et ne cache jamais l'élément actif.
- **Mesure** : sur un iPhone SE simulé avec trois photos, le bouton du convertisseur était 949 pixels sous l'écran, celui de Compresser une image 633. Ils sont maintenant toujours visibles.
- **Contrôles du 25 décembre** : 370 tests unitaires, et 108 contrôles dans le navigateur sur chacun des quatre écrans simulés (ordinateur, iPhone SE, iPhone 15, Pixel 7), tous réussis. Chaque outil essayé doit montrer l'action, la progression, Annuler et Télécharger sans défiler. Les 20 outils et le convertisseur sont aussi passés dans Firefox 162 et dans WebKitGTK 2.52, le moteur de Safari sous Linux, où LibreOffice et la lecture de la vidéo d'essai manquent. Pas encore essayé sur un vrai téléphone.
- **Après la mise en ligne** : les 907 fichiers publiés sont ceux de la version testée. Contrôles refaits sur haineaux.com, tous réussis : Compresser une image et la barre de chaque outil en iPhone SE simulé, Fusionner et le convertisseur en Pixel 7 simulé, Supprimer l'arrière-plan sur ordinateur, deux pages dans WebKitGTK. Une personne qui avait l'ancienne version reçoit la nouvelle, et elle marche hors ligne (essayé avec les deux versions sur une même adresse locale).
- **Limites connues** : en TIFF, « Garder les métadonnées » garde l'XMP et l'IPTC mais pas l'EXIF (appareil, date, position), comme avant. Un ICO n'a aucun réglage, ses tailles sont fixes.

## Lot 2, photos HEIC et AVIF

Deuxième chantier du lot 2 (point 10 du plan de l'audit), en ligne depuis le 25 décembre avec l'accord d'Alexandre.

| Sujet | Avant | Maintenant |
|---|---|---|
| Ouvrir une photo d'iPhone (HEIC) | Seul le convertisseur l'ouvrait ; les autres outils l'ignoraient | Compresser, Supprimer l'arrière-plan, Image en SVG, Supprimer les métadonnées, Images vers PDF, OCR, Vérifier les couleurs et Décrire une image l'ouvrent |
| Lecteur d'images | Chaque outil avait le sien | Un seul, `web/src/picture.ts` : le navigateur d'abord, puis ImageMagick (5 Mo, au premier fichier qui en a besoin), un fichier à la fois pour ménager la mémoire |
| Supprimer les métadonnées | JPEG, PNG, WebP | Aussi HEIC, rendu en JPEG et dit dans le résultat, et AVIF, nettoyé sans être recompressé |
| Compresser, « Format d'origine » | HEIC refusé | Un HEIC devient un JPEG, et la page le dit |
| Décrire une image | Le modèle (282 Mo) se chargeait avant de savoir si l'image s'ouvre | L'image est ouverte d'abord |
| Convertisseur | Ni AVIF ni PSD en entrée | Les deux, sans nouvelle page par paire (`"pages": false` dans `spec/routes.json`) |
| Images vers PDF | Un AVIF entrait en PNG | Un AVIF sans transparence entre en JPEG : 0,44 Mo au lieu de 4,14 pour la photo d'essai |

- **Rien ne change pour les autres fichiers** : JPEG, PNG, WebP et AVIF d'essai compressés avec l'ancienne et la nouvelle version donnent les mêmes octets.
- **Couleurs et sens** : une photo en Display P3 est convertie correctement, et droite une seule fois. Supprimer les métadonnées garde le profil P3 quand la case est cochée.
- **Mesures en simulation** : une photo HEIC de 12 mégapixels se compresse en 3,9 s (1,5 s pour un JPEG de même taille), de 2,34 Mo à 988 Ko. Mémoire du navigateur en Pixel 7 : 568 Mo, contre 461 pour un JPEG.
- **Contrôles du 25 décembre** : 371 tests unitaires, et 120 contrôles dans le navigateur sur chacun des quatre écrans simulés (ordinateur, iPhone SE, iPhone 15, Pixel 7), tous réussis. Les outils d'images et le convertisseur sont aussi passés dans Firefox et dans WebKitGTK, le moteur de Safari sous Linux.
- **Après la mise en ligne** : les 897 fichiers publiés comparés sont ceux de la version testée, et les 52 gros fichiers sont là. Les huit outils d'images et le convertisseur ont ouvert une photo HEIC sur haineaux.com, chacun sur un des quatre écrans simulés. Hors ligne aussi, essayé sur une copie locale.
- **Contrôle de style GitHub (Ruff)** : une ligne trop longue dans `tools/spec_cases.py` le faisait échouer, sans effet sur le site. Corrigée sur la branche, elle partira avec la prochaine mise en ligne.
- **À reprendre avec le chantier des moteurs (point 12)** : dans les secondes qui suivent une mise à jour du site, l'ancienne copie hors ligne est encore active et ne garde pas les nouveaux fichiers. Une personne qui passe hors ligne juste après peut lire que l'outil n'est pas encore sur l'appareil. Ce défaut existait déjà.
- **Limites connues** : pas encore essayé sur un vrai téléphone, ni avec la lecture HEIC propre à Safari (ImageMagick prend le relais si elle échoue). Les photos d'essai sont construites comme celles d'un iPhone, pas prises avec. Une photo de 48 mégapixels demande 1,35 Go de mémoire : elle peut échouer sur un petit téléphone Android.
