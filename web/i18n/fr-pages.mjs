// French texts of the HTML pages (index.html files and shared/partials.mjs), used by
// cloudflare/post-build.mjs to make the pages of /tools/fr/. Keys are the English texts
// as they appear between tags or in title, aria-label, placeholder, alt and meta
// description attributes, spaces collapsed. A sentence split by a link or a <strong> is
// split here the same way. The build stops on any English text missing here.
// Written with plain spaces: the no-break spaces of French typography are added by
// shared/i18n.mjs (frenchTypography).
export const FR_PAGES = {
  // ---------------------------------------------------------------- every page
  "Site": "Site",
  "Tools": "Outils",
  "Switch between the day and night themes": "Passer du thème jour au thème nuit",
  "Night mode": "Mode nuit",
  "These tools are offered by A. Haineaux, photographer and graphic designer in Luxembourg. Contact:":
    "Ces outils vous sont proposés par A. Haineaux, photographe et graphiste au Luxembourg. Contact :",
  "Free software (GPL-3.0).": "Logiciel libre (GPL-3.0).",
  "Source code": "Code source",
  "Licenses": "Licences",
  "All tools": "Tous les outils",
  "GitHub": "GitHub",
  "About": "À propos",

  // Drop zone, file list and buttons of every tool (shared/partials.mjs).
  "Files": "Fichiers",
  "Choose the files": "Choisir les fichiers",
  "Choose files…": "Choisir des fichiers…",
  "Choose a folder…": "Choisir un dossier…",
  "Selected files": "Fichiers choisis",
  "No files": "Aucun fichier",
  "Clear list": "Vider la liste",
  "File": "Fichier",
  "Size": "Taille",
  "Result": "Résultat",
  "Order and remove": "Ordre et retrait",
  "Cancel": "Annuler",
  "Download": "Télécharger",
  "Settings": "Réglages",

  // ---------------------------------------------------------------- hub
  "Tools · haineaux.com": "Outils · haineaux.com",
  "Free, open source tools that run in your browser: convert documents, images, video and audio. Nothing you open in them is uploaded.":
    "Des outils gratuits et open source qui tournent dans votre navigateur : convertir des documents, des images, des vidéos et de l’audio. Rien de ce que vous y ouvrez n’est envoyé en ligne.",
  "Find a tool": "Trouver un outil",
  "Drop a file to see what you can do with it": "Déposez un fichier pour voir ce que vous pouvez en faire",
  "Choose a file to see what you can do with it": "Choisissez un fichier pour voir ce que vous pouvez en faire",
  "heic to jpg, compress, mp4…": "heic en jpg, compresser, mp4…",
  "Recently used": "Utilisés récemment",

  // ---------------------------------------------------------------- converters
  "Convert files without uploading them · haineaux.com": "Convertir des fichiers sans les envoyer en ligne · haineaux.com",
  "Convert images, PDF and text documents, video and audio in your browser, one file or whole folders. Nothing is uploaded.":
    "Convertissez images, PDF, documents texte, vidéos et audio dans votre navigateur, un fichier ou des dossiers entiers. Rien n’est envoyé en ligne.",
  "Converters": "Convertisseurs",
  "Windows app": "Application Windows",
  "Get the Windows app": "Télécharger l’application Windows",
  "Convert files without uploading them": "Convertir des fichiers sans les envoyer en ligne",
  "Files to convert": "Fichiers à convertir",
  "Drop files or folders here": "Déposez des fichiers ou des dossiers ici",
  "Choose the files to convert": "Choisir les fichiers à convertir",
  "Include subfolders": "Inclure les sous-dossiers",
  "Converts documents (PDF, DOCX, ODT, RTF, HTML, MD), images (JPG, PNG, WEBP, TIFF, BMP, GIF, HEIC, SVG, ICO), video (MP4, MKV, MOV, AVI, WEBM) and audio (MP3, WAV, AAC, FLAC, OGG).":
    "Convertit les documents (PDF, DOCX, ODT, RTF, HTML, MD), les images (JPG, PNG, WEBP, TIFF, BMP, GIF, HEIC, SVG, ICO), la vidéo (MP4, MKV, MOV, AVI, WEBM) et l’audio (MP3, WAV, AAC, FLAC, OGG).",
  "Format": "Format",
  "Status": "État",
  "Remove": "Retirer",
  "Conversion": "Conversion",
  "Output": "Sortie",
  "In a folder…": "Dans un dossier…",
  "High: best quality, bigger files. Medium: good balance. Small file: lower quality, smaller files.":
    "Haute : meilleure qualité, fichiers plus lourds. Moyenne : bon équilibre. Fichier léger : qualité moindre, fichiers plus petits.",
  "Quality": "Qualité",
  "Maximum size of the longest side for videos and images. Smaller files are never enlarged.":
    "Taille maximale du plus grand côté des vidéos et des images. Les fichiers plus petits ne sont jamais agrandis.",
  "Resolution": "Résolution",
  "Encoder effort: Maximum gives smaller files but takes longer. It never lowers the quality.":
    "Effort de l’encodeur : Maximum donne des fichiers plus petits mais prend plus de temps. La qualité ne baisse jamais.",
  "Compression": "Compression",
  "Resolution of the images made from PDF pages.": "Résolution des images tirées des pages PDF.",
  "PDF pages": "Pages PDF",
  "Keep only part of every video, animated GIF and audio file. Seconds (90), minutes:seconds (1:30) or hours:minutes:seconds.":
    "Ne garder qu’une partie de chaque vidéo, GIF animé et fichier audio. En secondes (90), minutes:secondes (1:30) ou heures:minutes:secondes.",
  "Trim": "Couper",
  "Trim start": "Début de la coupe",
  "Trim end": "Fin de la coupe",
  "Convert": "Convertir",

  // ---------------------------------------------------------------- licenses
  "Licenses · Tools · haineaux.com": "Licences · Outils · haineaux.com",
  "The open source licenses of the tools of haineaux.com and of every component they run in your browser.":
    "Les licences open source des outils de haineaux.com et de chacun des composants qu’ils font tourner dans votre navigateur.",

  // ---------------------------------------------------------------- images/compress
  "Compress images without uploading them · haineaux.com": "Compresser des images sans les envoyer en ligne · haineaux.com",
  "Make JPEG, PNG, WebP and AVIF images smaller with MozJPEG, WebP, AVIF and OxiPNG, in your browser. Resize them on the way. Nothing is uploaded.":
    "Allégez vos images JPEG, PNG, WebP et AVIF avec MozJPEG, WebP, AVIF et OxiPNG, dans votre navigateur. Redimensionnez-les au passage. Rien n’est envoyé en ligne.",
  "Compress an image": "Compresser une image",
  "Drop images or folders here": "Déposez des images ou des dossiers ici",
  "Same as the original": "Comme l’original",
  "WebP": "WebP",
  "AVIF (smallest)": "AVIF (le plus léger)",
  "PNG (lossless)": "PNG (sans perte)",
  "High": "Haute",
  "Balanced": "Équilibrée",
  "Smallest file": "Fichier le plus léger",
  "Keep the size": "Garder la taille",
  "3840 px max": "3840 px max.",
  "2560 px max": "2560 px max.",
  "1920 px max": "1920 px max.",
  "1280 px max": "1280 px max.",
  "1000 px max": "1000 px max.",
  "2000 px max": "2000 px max.",
  "800 px max": "800 px max.",
  "Compress": "Compresser",
  "Runs on MozJPEG, libwebp, libavif and OxiPNG through jSquash (Apache-2.0).":
    "Fonctionne avec MozJPEG, libwebp, libavif et OxiPNG via jSquash (Apache-2.0).",

  // ---------------------------------------------------------------- images/optimize-svg
  "Optimize SVG files without uploading them · haineaux.com": "Optimiser des fichiers SVG sans les envoyer en ligne · haineaux.com",
  "Make SVG files smaller with svgo: editor leftovers, comments and extra decimals are removed, the drawing stays the same. In your browser, nothing is uploaded.":
    "Allégez vos fichiers SVG avec svgo : restes de l’éditeur, commentaires et décimales en trop sont retirés, le dessin reste identique. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Optimize an SVG": "Optimiser un SVG",
  "Drop SVG files or folders here": "Déposez des fichiers SVG ou des dossiers ici",
  "Precision": "Précision",
  "Exact (4 decimals)": "Exacte (4 décimales)",
  "Normal (3 decimals)": "Normale (3 décimales)",
  "Compact (2 decimals)": "Compacte (2 décimales)",
  "Smallest (1 decimal)": "Minimale (1 décimale)",
  "Keep IDs and styles": "Garder les ID et les styles",
  "Optimize": "Optimiser",
  "Runs on svgo (MIT).": "Fonctionne avec svgo (MIT).",

  // ---------------------------------------------------------------- images/remove-background
  "Remove the background of a photo without uploading it · haineaux.com": "Détourer une photo sans l’envoyer en ligne · haineaux.com",
  "Cut out the subject of a photo and get a transparent PNG, with the ISNet model running in your browser. Free, nothing is uploaded.":
    "Détourez le sujet d’une photo et obtenez un PNG transparent, avec le modèle ISNet qui tourne dans votre navigateur. Gratuit, rien n’est envoyé en ligne.",
  "Remove the background": "Supprimer l’arrière-plan",
  "Drop photos or folders here": "Déposez des photos ou des dossiers ici",
  "Model": "Modèle",
  "Precise edges (88 MB)": "Contours précis (88 Mo)",
  "Lighter download, rougher (44 MB)": "Téléchargement plus léger, moins fin (44 Mo)",
  "Runs on background-removal by IMG.LY (AGPL-3.0,": "Fonctionne avec background-removal d’IMG.LY (AGPL-3.0,",
  "source": "source",
  ") and the ISNet model (Apache-2.0).": ") et le modèle ISNet (Apache-2.0).",

  // ---------------------------------------------------------------- images/remove-metadata
  "Remove photo metadata (EXIF, GPS) without uploading · haineaux.com": "Supprimer les métadonnées d’une photo (EXIF, GPS) sans l’envoyer en ligne · haineaux.com",
  "Remove the GPS position, camera, date and other EXIF, XMP and IPTC data from JPEG, PNG and WebP images, without re-compressing them. In your browser, nothing is uploaded.":
    "Retirez la position GPS, l’appareil, la date et les autres données EXIF, XMP et IPTC de vos images JPEG, PNG et WebP, sans les recompresser. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Remove metadata": "Supprimer les métadonnées",
  "Remove metadata from photos": "Supprimer les métadonnées des photos",
  "Keep the rotation": "Garder la rotation",
  "Keep the colour profile": "Garder le profil colorimétrique",
  "Reads the metadata with ExifReader (MPL-2.0).": "Lit les métadonnées avec ExifReader (MPL-2.0).",

  // ---------------------------------------------------------------- images/to-svg
  "Convert an image to SVG (vectorize) without uploading · haineaux.com": "Convertir une image en SVG (vectoriser) sans l’envoyer en ligne · haineaux.com",
  "Trace a JPEG, PNG or WebP image into a colour SVG: logos, drawings, icons and photos. Vectorized in your browser with vtracer, nothing is uploaded.":
    "Vectorisez une image JPEG, PNG ou WebP en SVG couleur : logos, dessins, icônes et photos. La vectorisation se fait dans votre navigateur avec vtracer, rien n’est envoyé en ligne.",
  "Image to SVG": "Image en SVG",
  "Turn an image into an SVG": "Transformer une image en SVG",
  "Drop images here": "Déposez des images ici",
  "Picture": "Image",
  "Logo or drawing": "Logo ou dessin",
  "Photo": "Photo",
  "Black and white": "Noir et blanc",
  "Detail": "Détail",
  "Low (smaller file)": "Faible (fichier plus léger)",
  "Medium": "Moyen",
  "High@images/to-svg": "Élevé",
  "Curves": "Courbes",
  "Smooth": "Lisses",
  "Straight lines": "Lignes droites",
  "Pixels": "Pixels",
  "Keep the size (slow on photos)": "Garder la taille (lent sur les photos)",
  "Make the SVG": "Créer le SVG",
  "Runs on vtracer by Vision Cortex (MIT).": "Fonctionne avec vtracer de Vision Cortex (MIT).",

  // ---------------------------------------------------------------- pdf/compress
  "Compress a PDF without uploading it · haineaux.com": "Compresser un PDF sans l’envoyer en ligne · haineaux.com",
  "Make PDF files smaller with Ghostscript, the engine behind most PDF compressors: for print, for screens or as small as possible. In your browser, nothing is uploaded.":
    "Allégez vos PDF avec Ghostscript, le moteur de la plupart des compresseurs de PDF : pour l’impression, pour l’écran ou le plus léger possible. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Compress a PDF": "Compresser un PDF",
  "Drop PDF files or folders here": "Déposez des PDF ou des dossiers ici",
  "For print (300 dpi)": "Pour l’impression (300 dpi)",
  "For screens (150 dpi)": "Pour l’écran (150 dpi)",
  "Smallest file (72 dpi)": "Fichier le plus léger (72 dpi)",
  "Runs on Ghostscript (AGPL-3.0,": "Fonctionne avec Ghostscript (AGPL-3.0,",
  "source of this build": "source de cette version",

  // ---------------------------------------------------------------- pdf/from-images
  "Images to PDF without uploading them · haineaux.com": "Des images en PDF sans les envoyer en ligne · haineaux.com",
  "Put JPEG, PNG, WebP and other images into one PDF, one page per image, on A4, Letter or the size of the picture. In your browser, nothing is uploaded.":
    "Réunissez des images JPEG, PNG, WebP et autres dans un seul PDF, une page par image, en A4, en Letter ou à la taille de l’image. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Images to PDF": "Images en PDF",
  "Put images into a PDF": "Mettre des images dans un PDF",
  "Page": "Page",
  "US Letter": "Letter (US)",
  "Size of each image": "Taille de chaque image",
  "Margin": "Marge",
  "None": "Aucune",
  "Small (10 mm)": "Petite (10 mm)",
  "Wide (20 mm)": "Large (20 mm)",
  "Landscape pictures get landscape pages.": "Les images à l’horizontale ont des pages à l’horizontale.",
  "Make the PDF": "Créer le PDF",
  "Runs on pdf-lib (MIT).": "Fonctionne avec pdf-lib (MIT).",

  // ---------------------------------------------------------------- pdf/from-markdown
  "Convert Markdown to PDF without uploading · haineaux.com": "Convertir du Markdown en PDF sans l’envoyer en ligne · haineaux.com",
  "Turn Markdown files into clean PDF documents with Pandoc and LibreOffice: headings, lists, tables and links. In your browser, nothing is uploaded.":
    "Transformez vos fichiers Markdown en documents PDF soignés avec Pandoc et LibreOffice : titres, listes, tableaux et liens. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Markdown to PDF": "Markdown en PDF",
  "Convert Markdown to PDF": "Convertir du Markdown en PDF",
  "Drop Markdown files or folders here": "Déposez des fichiers Markdown ou des dossiers ici",
  "Convert to PDF": "Convertir en PDF",
  "Runs on Pandoc (GPL-2.0) and LibreOffice (MPL-2.0).": "Fonctionne avec Pandoc (GPL-2.0) et LibreOffice (MPL-2.0).",

  // ---------------------------------------------------------------- pdf/from-office
  "Convert Word, Excel and PowerPoint to PDF without uploading · haineaux.com": "Convertir Word, Excel et PowerPoint en PDF sans rien envoyer en ligne · haineaux.com",
  "Turn Word, Excel, PowerPoint, OpenDocument, RTF and text files into PDF with LibreOffice, right in your browser. Nothing is uploaded.":
    "Transformez vos fichiers Word, Excel, PowerPoint, OpenDocument, RTF et texte en PDF avec LibreOffice, directement dans votre navigateur. Rien n’est envoyé en ligne.",
  "Office to PDF": "Office en PDF",
  "Convert Office files to PDF": "Convertir des fichiers Office en PDF",
  "Drop documents or folders here": "Déposez des documents ou des dossiers ici",
  "Password": "Mot de passe",
  "Only if the file has one": "Seulement si le fichier en a un",
  "Runs on LibreOffice (MPL-2.0,": "Fonctionne avec LibreOffice (MPL-2.0,",

  // ---------------------------------------------------------------- pdf/merge
  "Merge PDF files without uploading them · haineaux.com": "Fusionner des PDF sans les envoyer en ligne · haineaux.com",
  "Combine several PDF files into one, in the order you choose. In your browser with qpdf, nothing is uploaded.":
    "Réunissez plusieurs PDF en un seul, dans l’ordre de votre choix. Dans votre navigateur avec qpdf, rien n’est envoyé en ligne.",
  "Merge PDFs": "Fusionner des PDF",
  "Merge PDF files": "Fusionner des PDF",
  "Drop PDF files here": "Déposez des PDF ici",
  "Order": "Ordre",
  "Merge": "Fusionner",
  "Runs on qpdf (Apache-2.0).": "Fonctionne avec qpdf (Apache-2.0).",

  // ---------------------------------------------------------------- pdf/ocr
  "OCR: make a scanned PDF searchable without uploading · haineaux.com": "OCR : rendre un PDF scanné consultable sans l’envoyer en ligne · haineaux.com",
  "Read the text of scanned PDFs and photos with Tesseract: get a searchable PDF you can copy from, or the text alone. English, French, German, Spanish, Italian, Portuguese, Dutch and Luxembourgish. In your browser, nothing is uploaded.":
    "Lisez le texte de PDF scannés et de photos avec Tesseract : obtenez un PDF où chercher et copier du texte, ou le texte seul. Anglais, français, allemand, espagnol, italien, portugais, néerlandais et luxembourgeois. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Make a scan searchable (OCR)": "Rendre un scan consultable (OCR)",
  "Drop scans, photos or PDFs here": "Déposez des scans, des photos ou des PDF ici",
  "Make": "Obtenir",
  "A searchable PDF": "Un PDF consultable",
  "The text only (.txt)": "Le texte seul (.txt)",
  "Languages of the text": "Langues du texte",
  "English": "Anglais",
  "French": "Français",
  "German": "Allemand",
  "Luxembourgish": "Luxembourgeois",
  "Dutch": "Néerlandais",
  "Spanish": "Espagnol",
  "Italian": "Italien",
  "Portuguese": "Portugais",
  "Read the text": "Lire le texte",
  "Runs on Tesseract through tesseract.js (Apache-2.0), PDF.js and qpdf.": "Fonctionne avec Tesseract via tesseract.js (Apache-2.0), PDF.js et qpdf.",

  // ---------------------------------------------------------------- pdf/organize
  "Rotate, reorder and delete PDF pages without uploading · haineaux.com": "Pivoter, réordonner et supprimer des pages PDF sans rien envoyer en ligne · haineaux.com",
  "See the pages of a PDF, turn them, move them and delete the ones you don't need, then save a new PDF. In your browser with qpdf and PDF.js, nothing is uploaded.":
    "Affichez les pages d’un PDF, faites-les pivoter, déplacez-les et supprimez celles dont vous n’avez pas besoin, puis enregistrez un nouveau PDF. Dans votre navigateur avec qpdf et PDF.js, rien n’est envoyé en ligne.",
  "Organize a PDF": "Organiser un PDF",
  "Organize the pages of a PDF": "Organiser les pages d’un PDF",
  "Drop a PDF here": "Déposez un PDF ici",
  "Pages": "Pages",
  "↻ Turn every page": "↻ Pivoter toutes les pages",
  "Start over": "Tout reprendre",
  "Save the new PDF": "Enregistrer le nouveau PDF",
  "Runs on qpdf (Apache-2.0) and PDF.js (Apache-2.0).": "Fonctionne avec qpdf (Apache-2.0) et PDF.js (Apache-2.0).",

  // ---------------------------------------------------------------- pdf/protect
  "Protect a PDF with a password without uploading · haineaux.com": "Protéger un PDF par mot de passe sans l’envoyer en ligne · haineaux.com",
  "Add a password to PDF files with AES-256 encryption, and choose whether people can print or copy. In your browser with qpdf, nothing is uploaded.":
    "Ajoutez un mot de passe à vos PDF avec un chiffrement AES-256, et choisissez si l’on peut imprimer ou copier. Dans votre navigateur avec qpdf, rien n’est envoyé en ligne.",
  "Protect a PDF": "Protéger un PDF",
  "Protect a PDF with a password": "Protéger un PDF par mot de passe",
  "Again": "Encore une fois",
  "Once it is open, people can": "Une fois le fichier ouvert, on peut",
  "Print it": "L’imprimer",
  "Copy text and images": "Copier le texte et les images",
  "Change it": "Le modifier",
  "Protect": "Protéger",

  // ---------------------------------------------------------------- pdf/split
  "Split a PDF or extract pages without uploading · haineaux.com": "Diviser un PDF ou en extraire des pages sans l’envoyer en ligne · haineaux.com",
  "Split a PDF into one file per page or per range, or extract some pages into a new PDF. In your browser with qpdf, nothing is uploaded.":
    "Divisez un PDF en un fichier par page ou par groupe de pages, ou extrayez certaines pages dans un nouveau PDF. Dans votre navigateur avec qpdf, rien n’est envoyé en ligne.",
  "Split a PDF": "Diviser un PDF",
  "One file per page": "Un fichier par page",
  "One file per range below": "Un fichier par groupe ci-dessous",
  "One file with the pages below": "Un seul fichier avec les pages ci-dessous",
  "Type pages like 1-3, 5, 8-.": "Indiquez les pages ainsi : 1-3, 5, 8-.",
  "Split": "Diviser",

  // ---------------------------------------------------------------- pdf/to-word
  "Convert PDF to Word (DOCX) without uploading · haineaux.com": "Convertir un PDF en Word (DOCX) sans l’envoyer en ligne · haineaux.com",
  "Turn PDF files into Word documents you can edit, with paragraphs, tables and pictures, using pdf2docx. In your browser, nothing is uploaded.":
    "Transformez vos PDF en documents Word modifiables, avec paragraphes, tableaux et images, grâce à pdf2docx. Dans votre navigateur, rien n’est envoyé en ligne.",
  "PDF to Word": "PDF en Word",
  "Convert a PDF to Word": "Convertir un PDF en Word",
  "Only if the PDF has one": "Seulement si le PDF en a un",
  "Convert to Word": "Convertir en Word",
  "Runs on pdf2docx (GPL-3.0) and PyMuPDF (AGPL-3.0,": "Fonctionne avec pdf2docx (GPL-3.0) et PyMuPDF (AGPL-3.0,",
  ") in Pyodide.": ") dans Pyodide.",

  // ---------------------------------------------------------------- pdf/unlock
  "Remove a PDF password without uploading · haineaux.com": "Retirer le mot de passe d’un PDF sans l’envoyer en ligne · haineaux.com",
  "Remove the password and the printing or copying restrictions of a PDF you can open. In your browser with qpdf, nothing is uploaded.":
    "Retirez le mot de passe et les restrictions d’impression ou de copie d’un PDF que vous pouvez ouvrir. Dans votre navigateur avec qpdf, rien n’est envoyé en ligne.",
  "Unlock a PDF": "Déverrouiller un PDF",
  "Unlock": "Déverrouiller",

  // ---------------------------------------------------------------- music/sheet-music
  "Find free sheet music in IMSLP, Mutopia and OpenScore · haineaux.com": "Trouver des partitions gratuites sur IMSLP, Mutopia et OpenScore · haineaux.com",
  "One search across the free scores of IMSLP, Mutopia and OpenScore, each work listed once with a link per library. The search runs in your browser.":
    "Une seule recherche dans les partitions libres d’IMSLP, Mutopia et OpenScore, chaque œuvre une seule fois avec un lien par bibliothèque. La recherche se fait dans votre navigateur.",
  "Music": "Musique",
  "Sheet music": "Partitions",
  "Find sheet music": "Trouver des partitions",
  "Title, composer or catalogue number": "Titre, compositeur ou numéro de catalogue",
  "chopin nocturne op 9, bwv 1007…": "chopin nocturne op 9, bwv 1007…",
  "Loading the catalogue…": "Chargement du catalogue…",
  "Show more": "Afficher plus",
  "Musopen": "Musopen",
  "Mutopia": "Mutopia",
  "OpenScore Lieder": "OpenScore Lieder",
  "Not here? Search": "Pas trouvé ? Cherchez sur",
  "or": "ou",
  ", which cannot be listed here.": ", qui ne peuvent pas être listés ici.",
  "Each library shows whether a score is free to use in your country: check it before you print or perform. Catalogues of":
    "Chaque bibliothèque indique si une partition est libre dans votre pays : vérifiez-le avant de l’imprimer ou de la jouer en public. Catalogues :",
  "and": "et",
  "(CC0), updated every week. This site is not run by these libraries.": "(CC0), mis à jour chaque semaine. Ce site n’est pas géré par ces bibliothèques.",

  // ---------------------------------------------------------------- media/normalize
  "Normalize the volume of audio and video files without uploading · haineaux.com": "Normaliser le volume de fichiers audio et vidéo sans les envoyer en ligne · haineaux.com",
  "Make the loudness of MP3, WAV, FLAC, M4A and video files even: -14 LUFS for streaming, -16 for podcasts or EBU R128 for broadcast. Two-pass FFmpeg loudnorm, in your browser, nothing is uploaded.":
    "Égalisez le volume perçu de vos fichiers MP3, WAV, FLAC, M4A et vidéo : -14 LUFS pour le streaming, -16 pour les podcasts ou EBU R128 pour la diffusion. Loudnorm de FFmpeg en deux passes, dans votre navigateur, rien n’est envoyé en ligne.",
  "Audio and video": "Audio et vidéo",
  "Normalize the volume": "Normaliser le volume",
  "Drop audio or video files here": "Déposez des fichiers audio ou vidéo ici",
  "Loudness": "Volume",
  "Music, streaming (−14 LUFS)": "Musique, streaming (−14 LUFS)",
  "Podcast, voice (−16 LUFS)": "Podcast, voix (−16 LUFS)",
  "TV, broadcast (−23 LUFS, EBU R128)": "Télé, diffusion (−23 LUFS, EBU R128)",
  "Normalize": "Normaliser",
  "Runs on FFmpeg (GPL-2.0 or later) with its loudnorm filter.": "Fonctionne avec FFmpeg (GPL-2.0 ou ultérieure) et son filtre loudnorm.",

  // ---------------------------------------------------------------- media/to-gif
  "Turn a video into a high quality GIF without uploading · haineaux.com": "Transformer une vidéo en GIF de qualité sans l’envoyer en ligne · haineaux.com",
  "Make an animated GIF from an MP4, MOV or WebM video with gifski, which gives GIFs thousands of colours and little grain. In your browser, nothing is uploaded.":
    "Créez un GIF animé à partir d’une vidéo MP4, MOV ou WebM avec gifski, qui donne aux GIF des milliers de couleurs et peu de grain. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Video to GIF": "Vidéo en GIF",
  "Turn a video into a GIF": "Transformer une vidéo en GIF",
  "Drop videos here": "Déposez des vidéos ici",
  "From, to": "De, à",
  "Start": "Début",
  "End": "Fin",
  "Width": "Largeur",
  "320 px": "320 px",
  "480 px": "480 px",
  "640 px": "640 px",
  "800 px": "800 px",
  "Frames": "Images",
  "10 per second": "10 par seconde",
  "15 per second": "15 par seconde",
  "20 per second": "20 par seconde",
  "25 per second": "25 par seconde",
  "Smaller file": "Fichier plus léger",
  "Best": "La meilleure",
  "Make the GIF": "Créer le GIF",
  "Runs on gifski (AGPL-3.0,": "Fonctionne avec gifski (AGPL-3.0,",
  ") and Mediabunny (MPL-2.0).": ") et Mediabunny (MPL-2.0).",

  // ---------------------------------------------------------------- media/transcribe
  "Transcribe audio and video to text or subtitles without uploading · haineaux.com": "Transcrire de l’audio et de la vidéo en texte ou en sous-titres sans rien envoyer en ligne · haineaux.com",
  "Turn speech into text or SRT and VTT subtitles with Whisper, in about 100 languages, right in your browser. Free, nothing is uploaded.":
    "Transformez la parole en texte ou en sous-titres SRT et VTT avec Whisper, dans une centaine de langues, directement dans votre navigateur. Gratuit, rien n’est envoyé en ligne.",
  "Transcribe": "Transcrire",
  "Transcribe audio and video": "Transcrire de l’audio et de la vidéo",
  "Drop recordings or videos here": "Déposez des enregistrements ou des vidéos ici",
  "Language": "Langue",
  "Detect it": "La détecter",
  "Subtitles (SRT)": "Sous-titres (SRT)",
  "Subtitles for the web (VTT)": "Sous-titres pour le web (VTT)",
  "Text (TXT)": "Texte (TXT)",
  "Fast (Whisper base)": "Rapide (Whisper base)",
  "More accurate (Whisper small)": "Plus précis (Whisper small)",
  "Runs on Whisper by OpenAI (MIT) with Transformers.js (Apache-2.0).": "Fonctionne avec Whisper d’OpenAI (MIT) et Transformers.js (Apache-2.0).",

  // ---------------------------------------------------------------- media/trim
  "Trim a video or audio file without re-encoding · haineaux.com": "Couper une vidéo ou un fichier audio sans réencodage · haineaux.com",
  "Cut the start and the end of MP4, MOV, MKV, WebM, MP3, M4A, OGG, FLAC and WAV files in seconds, without re-encoding and without losing quality. In your browser, nothing is uploaded.":
    "Coupez le début et la fin de fichiers MP4, MOV, MKV, WebM, MP3, M4A, OGG, FLAC et WAV en quelques secondes, sans réencodage et sans perte de qualité. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Trim without re-encoding": "Couper sans réencoder",
  "Trim a video or audio file": "Couper une vidéo ou un fichier audio",
  "Drop videos or audio files here": "Déposez des vidéos ou des fichiers audio ici",
  "Keep": "Garder",
  "Cut on the exact frame": "Couper à l’image près",
  "Runs on Mediabunny (MPL-2.0).": "Fonctionne avec Mediabunny (MPL-2.0).",

  // Audit pass (December 2026).
  "Or paste them with Ctrl+V": "Ou collez-les avec Ctrl+V",
  "Your files never leave this device.": "Vos fichiers ne quittent jamais cet appareil.",
  "Or search": "Ou cherchez",
  "Shortcut: /": "Raccourci : /",
  "Save": "Enregistrer",
  "Camera, GPS position, date and comments. Removed by default.": "Appareil, position GPS, date et commentaires. Retirés par défaut.",
  "Keep the metadata": "Garder les métadonnées",
  "Get the Windows app": "Télécharger l’app Windows",
  "JPEG, PNG, WebP, AVIF": "JPEG, PNG, WebP, AVIF",
  "Check small icons after Compact or Smallest.": "Vérifiez les petites icônes en Compact ou Minimum.",
  "For SVGs a web page styles or animates.": "Pour les SVG stylés ou animés par une page web.",
  "JPEG, PNG, WebP, AVIF, BMP, GIF → PNG": "JPEG, PNG, WebP, AVIF, BMP, GIF → PNG",
  "Works best on a clear subject. Hair may need touching up.": "Idéal avec un sujet net. Les cheveux peuvent demander une retouche.",
  "JPEG, PNG, WebP": "JPEG, PNG, WebP",
  "JPEG, PNG, WebP, GIF, BMP, AVIF": "JPEG, PNG, WebP, GIF, BMP, AVIF",
  "Missing fonts are replaced by similar ones.": "Les polices absentes sont remplacées par des polices proches.",
  "PDF, JPEG, PNG, WebP, BMP, GIF, TIFF": "PDF, JPEG, PNG, WebP, BMP, GIF, TIFF",
  "Tick only the languages in the document.": "Cochez seulement les langues du document.",
  "PDF, one at a time": "PDF, un à la fois",
  "Without it, the file can't be opened. Keep it safe.": "Sans lui, le fichier ne s’ouvre pas. Gardez-le bien.",
  "8- means page 8 to the end.": "8- va de la page 8 à la fin.",
  "Scanned PDF? Run OCR first.": "PDF scanné ? Passez-le d’abord à l’OCR.",
  "Empty for a PDF that opens but can't be printed or copied.": "Vide pour un PDF qui s’ouvre mais ne s’imprime ou ne se copie pas.",
  "MP3, WAV, FLAC, OGG, M4A, AAC, MP4, MOV, MKV, WebM": "MP3, WAV, FLAC, OGG, M4A, AAC, MP4, MOV, MKV, WebM",
  "Same format out. WAV and FLAC stay lossless.": "Même format en sortie. WAV et FLAC restent sans perte.",
  "MP4, MOV, MKV, WebM (the formats your browser plays)": "MP4, MOV, MKV, WebM (ceux que lit votre navigateur)",
  "Up to 40 seconds at 15 frames per second.": "Jusqu’à 40 secondes à 15 images par seconde.",
  "MP3, WAV, M4A, AAC, FLAC, OGG, Opus, MP4, MOV, MKV, WebM, AVI → SRT, VTT, TXT": "MP3, WAV, M4A, AAC, FLAC, OGG, Opus, MP4, MOV, MKV, WebM, AVI → SRT, VTT, TXT",
  "Check names before sharing.": "Vérifiez les noms avant de partager.",
  "MP4, MOV, MKV, WebM, MP3, M4A, AAC, OGG, Opus, FLAC, WAV": "MP4, MOV, MKV, WebM, MP3, M4A, AAC, OGG, Opus, FLAC, WAV",
  "90, 1:30 or 1:02:30. Empty: from the start or to the end.": "90, 1:30 ou 1:02:30. Vide : depuis le début ou jusqu’à la fin.",
  "Starts exactly on time, but re-encodes the video: slower.": "Commence pile à l’heure, mais réencode la vidéo : plus lent.",
};
