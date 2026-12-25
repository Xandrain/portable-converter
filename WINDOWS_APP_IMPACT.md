# Impact sur l'application Windows

Journal des changements du site qui touchent, ou pourraient toucher, l'application Windows (en pause).

## Audit du site, décembre 2026 (branche `claude/project-thread-pojivu`)

**Code partagé modifié : aucun.** `spec/` et `src/` (Python) sont inchangés ; tout le travail est dans `web/`.

À reprendre dans l'app plus tard, si on veut le même comportement :

| Changement côté web | Fichier web | Ce que l'app devrait adapter |
|---|---|---|
| Les images converties perdent leurs métadonnées par défaut (EXIF, GPS, XMP, IPTC, commentaires, dates), en gardant l'orientation et le profil couleur. Une case « Garder les métadonnées » les conserve. | `web/src/settings.ts` (`keepMetadata`), `web/src/engines/magick.worker.ts` | Ajouter le même réglage (désactivé par défaut) et passer `-strip` à ImageMagick en gardant le profil ICC. Si le réglage doit être partagé, l'ajouter à `spec/settings.json`. |
| JPEG produit depuis une image transparente : fond aplati en blanc. | `web/src/tools/compress.worker.ts` | Vérifier que l'app aplatit aussi sur blanc (`-background white -flatten`). |
| Un fichier dont l'extension ne correspond pas au contenu est reconnu par ses premiers octets (« photo.png » qui est un JPEG). | `web/src/sniff.ts` | Même détection possible côté Python avant de choisir le moteur. |

## Nettoyer un texte, décembre 2026 (branche `claude/project-thread-0nltui`)

**Code partagé modifié : aucun.** Outil web seulement (`web/src/text/`). L'app n'a pas d'équivalent ; la logique de `web/src/text/clean.ts` pourrait être portée telle quelle si on voulait un jour la même fonction.

## Écrit par une IA ?, décembre 2026 (branche `claude/project-thread-g2di7y`)

**Code partagé modifié : aucun.** Page web de liens seulement (`web/src/text/aiCheck.ts`). L'app n'a pas d'équivalent.

## Photos HEIC et AVIF partout, décembre 2026

**Code partagé modifié : `spec/`.** `src/` (Python) est inchangé.

| Changement | Fichier | Effet sur l'app |
|---|---|---|
| Formats `avif` et `psd` ajoutés, en entrée seulement | `spec/formats.json` | Aucun pour l'instant : leur conversion a `"desktop": null`. Pour les accepter dans l'app, donner un moteur à cette règle (ImageMagick lit les deux) |
| Clé `"pages": false` sur une conversion : pas de page par paire sur le site | `spec/routes.json`, `spec/README.md` | Propre au site, à ignorer côté Python |
| Cas d'essai de la matrice régénérés | `spec/cases/matrix.json`, `tools/spec_cases.py` | Les tests Python `test_matrix` et `test_spec` passent |
