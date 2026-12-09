# Statut du projet

Suivi de l'avancement de Universal Converter (application Windows portable et version web).
Ce fichier est mis à jour à chaque étape.

**Dernière mise à jour : 9 décembre 2026**

## En bref

| | État | Où |
|---|---|---|
| Application Windows | v0.2.0 publiée (Full et Lite), mises à jour intégrées | [Releases](https://github.com/Xandrain/portable-converter/releases/latest) |
| Version web | Étapes 0 à 4 en ligne (images, SVG, PDF, vidéo, audio, Markdown, hors ligne) | <https://haineaux.com/tools/convert/> |
| Spécification partagée | Formats, conversions et réglages décrits une seule fois dans `spec/` | [spec/README.md](spec/README.md) |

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

- **VirusTotal** : un build est en cours pour vérifier la clé `VT_API_KEY` (le build v0.2.0 ne l'avait pas trouvée).
- **Signature SignPath** : demande en cours auprès de SignPath Foundation. La signature n'est active que sur les tags, une fois les secrets en place.
- La branche `probe-resvg` peut être supprimée (la session cloud ne peut pas supprimer de branches).
- Gains de taille possibles : Poppler (101 Mio), FFmpeg en build partagé.

## Version web

| Étape | Contenu | État |
|---|---|---|
| 0 | Spécification partagée `spec/` lue par Python et TypeScript, cas de référence testés des deux côtés | Fait |
| 1 | Squelette `web/` (Vite + TypeScript), Worker Cloudflare, déploiement automatique depuis `main` | Fait |
| 2 | Images (ImageMagick WASM, HEIC compris), SVG, PDF vers images et texte (pdf.js) | Fait |
| 3 | Vidéo et audio : encodeurs du navigateur (Mediabunny) pour MP4/MOV/MKV/WebM, sinon ffmpeg.wasm avec les mêmes réglages que l'exe | Fait |
| 4 | Markdown et documents (pandoc.wasm, mêmes choix que l'exe), mode hors ligne et installable (PWA), page des licences | Fait |

- **Adresses** : le hub est sur <https://haineaux.com/tools/> et le convertisseur sur <https://haineaux.com/tools/convert/>. L'ancienne adresse `/convert` est retirée, sans redirection, puisqu'elle n'avait jamais été partagée.
- **Hébergement** : Cloudflare Free.
  - Un Worker `universal-converter` sert `/tools` et ses fichiers statiques.
  - Les moteurs de plus de 25 Mio (ffmpeg-core.wasm 32 Mio, pandoc.wasm 58 Mio) sont dans le bucket R2 `universal-converter-engines`. La CI les y envoie et le Worker les sert sous `/tools/engines/` avec un cache en périphérie.
- **Déploiement** : chaque push sur `main` qui touche `web/` ou `spec/` lance les tests, le build et le déploiement (`.github/workflows/web.yml`).
- **Le site indique** qu'il est open source et que les fichiers ne quittent jamais l'ordinateur.
- **Hors ligne** : après une première visite, la page s'ouvre sans connexion. Chaque moteur est gardé en cache dès qu'il a servi une fois. Le site peut aussi s'installer comme une application depuis le navigateur.
- **Licences** : <https://haineaux.com/tools/convert/licenses/>, avec les textes complets.
- **Lien vers l'exe** : un bouton « Get the Windows app » en bas de page mène à la dernière release (Office vers PDF, PDF vers Word, Compress PDF).

### Pistes pour la suite

- Rien n'est prévu pour l'instant. Pistes possibles : un bouton « tout rendre disponible hors ligne », de nouveaux outils sur le hub.

### Décisions

- Pas de serveur : tout est converti dans le navigateur.
- Restent réservés à l'exe : Office vers PDF, documents Writer, Markdown vers PDF, Compress PDF et PDF vers Word. Le site renvoie vers l'app Windows.
- Une règle WAF de limitation de débit sur `/tools/engines/` est conseillée pour protéger le quota R2. Elle est à créer dans Cloudflare (non vérifié).

## Historique

- **9 déc. 2026**
  - v0.2.0 publiée.
  - Spécification partagée.
  - Version web en ligne : images, SVG et PDF, puis passage sous `/tools`, puis vidéo et audio, puis Markdown, mode hors ligne et licences.
- **8 déc. 2026** : phases 0 à 4 de l'application Windows.
