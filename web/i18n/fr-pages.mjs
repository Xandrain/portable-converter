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
  "Your files stay with you.": "Vos fichiers restent chez vous.",
  "Everything happens right here in your browser tab. Your files are never sent anywhere, because there's simply no server on the other end to receive them.":
    "Tout se passe ici, dans l’onglet de votre navigateur. Vos fichiers ne sont envoyés nulle part, pour la bonne raison qu’il n’y a aucun serveur en face pour les recevoir.",
  "It's open source.": "C’est open source.",
  "All the code is on": "Tout le code est sur",
  ", so you don't have to take my word for it: anyone can read it and see exactly what it does.":
    ", vous n’avez donc pas à me croire sur parole : chacun peut le lire et voir exactement ce qu’il fait.",
  "It works offline.": "Ça marche hors ligne.",
  "After your first visit, the page opens without a connection, and each tool you have used once keeps working offline too. You can also install the tools as an app from your browser's menu.":
    "Après votre première visite, la page s’ouvre sans connexion, et chaque outil utilisé une fois continue de fonctionner hors ligne. Vous pouvez aussi installer les outils comme une application depuis le menu de votre navigateur.",

  // Drop zone, file list and buttons of every tool (shared/partials.mjs).
  "Files": "Fichiers",
  "Choose the files": "Choisir les fichiers",
  "Choose files…": "Choisir des fichiers…",
  "Choose a folder…": "Choisir un dossier…",
  "You can also paste files with Ctrl+V.": "Vous pouvez aussi coller des fichiers avec Ctrl+V.",
  "Nothing leaves this device.": "Rien ne quitte cet appareil.",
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
  "Free tools that run in your browser. Nothing you open in them is uploaded, and the code is public.":
    "Des outils gratuits qui tournent dans votre navigateur. Rien de ce que vous y ouvrez n’est envoyé en ligne, et le code est public.",
  "Find a tool": "Trouver un outil",
  "Drop a file to see what you can do with it": "Déposez un fichier pour voir ce que vous pouvez en faire",
  "Choose a file to see what you can do with it": "Choisissez un fichier pour voir ce que vous pouvez en faire",
  "The file stays on this device. You pick the tool next.": "Le fichier reste sur cet appareil. Vous choisissez l’outil ensuite.",
  "Or search the tools": "Ou cherchez parmi les outils",
  "heic to jpg, compress, mp4…": "heic en jpg, compresser, mp4…",
  "Press": "Appuyez sur",
  "to search from anywhere on this page.": "pour chercher depuis n’importe où sur cette page.",
  "Recently used": "Utilisés récemment",

  // ---------------------------------------------------------------- converters
  "Convert files without uploading them · haineaux.com": "Convertir des fichiers sans les envoyer en ligne · haineaux.com",
  "Convert images, PDF and text documents, video and audio in your browser, one file or whole folders. Nothing is uploaded.":
    "Convertissez images, PDF, documents texte, vidéos et audio dans votre navigateur, un fichier ou des dossiers entiers. Rien n’est envoyé en ligne.",
  "Converters": "Convertisseurs",
  "Windows app": "Application Windows",
  "Get the Windows app": "Télécharger l’application Windows",
  "For big batches outside the browser. Free and portable, no install.":
    "Pour les gros lots, hors du navigateur. Gratuite et portable, sans installation.",
  "Convert files without uploading them": "Convertir des fichiers sans les envoyer en ligne",
  "Images, PDF, Office and text documents, video and audio, one file or whole folders at a time. The conversion runs in this browser tab.":
    "Images, PDF, documents Office et texte, vidéo et audio, un fichier ou des dossiers entiers à la fois. La conversion se fait dans cet onglet du navigateur.",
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
  "Save converted files": "Enregistrer les fichiers convertis",
  "Download (several files come as one zip)": "Télécharger (plusieurs fichiers arrivent dans un zip)",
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
  "Start, e.g. 0:30": "Début, par ex. 0:30",
  "Trim start": "Début de la coupe",
  "End, e.g. 1:45": "Fin, par ex. 1:45",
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
  "Make photos and graphics lighter for the web or for email, one image or a whole folder. Pick a smaller size on the way if you like.":
    "Allégez photos et visuels pour le web ou pour un e-mail, une image ou un dossier entier. Choisissez une taille plus petite au passage si vous le souhaitez.",
  "Drop images or folders here": "Déposez des images ou des dossiers ici",
  "Opens JPEG, PNG, WebP and AVIF.": "Ouvre les fichiers JPEG, PNG, WebP et AVIF.",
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
  "The camera details and GPS position are left out. When the original is already smaller in the same format and size, you get it back unchanged.":
    "Les informations de l’appareil et la position GPS sont retirées. Quand l’original est déjà plus léger dans le même format et la même taille, vous le récupérez tel quel.",
  "Compress": "Compresser",
  "Runs on MozJPEG, libwebp, libavif and OxiPNG through jSquash (Apache-2.0).":
    "Fonctionne avec MozJPEG, libwebp, libavif et OxiPNG via jSquash (Apache-2.0).",

  // ---------------------------------------------------------------- images/optimize-svg
  "Optimize SVG files without uploading them · haineaux.com": "Optimiser des fichiers SVG sans les envoyer en ligne · haineaux.com",
  "Make SVG files smaller with svgo: editor leftovers, comments and extra decimals are removed, the drawing stays the same. In your browser, nothing is uploaded.":
    "Allégez vos fichiers SVG avec svgo : restes de l’éditeur, commentaires et décimales en trop sont retirés, le dessin reste identique. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Optimize an SVG": "Optimiser un SVG",
  "SVG files saved by Illustrator, Inkscape or Figma carry editor data, comments and long decimals. Take them out: the drawing looks the same, the file is often half the size.":
    "Les SVG enregistrés par Illustrator, Inkscape ou Figma transportent des données d’éditeur, des commentaires et de longues décimales. Retirez-les : le dessin ne change pas, et le fichier pèse souvent deux fois moins.",
  "Drop SVG files or folders here": "Déposez des fichiers SVG ou des dossiers ici",
  "Opens SVG.": "Ouvre les fichiers SVG.",
  "Precision": "Précision",
  "Exact (4 decimals)": "Exacte (4 décimales)",
  "Normal (3 decimals)": "Normale (3 décimales)",
  "Compact (2 decimals)": "Compacte (2 décimales)",
  "Smallest (1 decimal)": "Minimale (1 décimale)",
  "Fewer decimals give a smaller file. Check small icons after Compact or Smallest.":
    "Moins de décimales, c’est un fichier plus léger. Vérifiez les petites icônes après Compacte ou Minimale.",
  "Keep IDs and styles": "Garder les ID et les styles",
  "Tick it if a web page styles or animates the SVG through its IDs or classes.":
    "Cochez-la si une page web met en forme ou anime le SVG par ses ID ou ses classes.",
  "Optimize": "Optimiser",
  "Runs on svgo (MIT).": "Fonctionne avec svgo (MIT).",

  // ---------------------------------------------------------------- images/remove-background
  "Remove the background of a photo without uploading it · haineaux.com": "Détourer une photo sans l’envoyer en ligne · haineaux.com",
  "Cut out the subject of a photo and get a transparent PNG, with the ISNet model running in your browser. Free, nothing is uploaded.":
    "Détourez le sujet d’une photo et obtenez un PNG transparent, avec le modèle ISNet qui tourne dans votre navigateur. Gratuit, rien n’est envoyé en ligne.",
  "Remove the background": "Supprimer l’arrière-plan",
  "Cut out the person or object in a photo and get a PNG with a transparent background. A small AI model finds the subject, here on this device.":
    "Détourez la personne ou l’objet d’une photo et obtenez un PNG à fond transparent. Un petit modèle d’IA trouve le sujet, ici, sur cet appareil.",
  "Drop photos or folders here": "Déposez des photos ou des dossiers ici",
  "Opens JPEG, PNG, WebP, AVIF, BMP and GIF. Makes PNG.": "Ouvre les fichiers JPEG, PNG, WebP, AVIF, BMP et GIF. Produit du PNG.",
  "Model": "Modèle",
  "Precise edges (88 MB)": "Contours précis (88 Mo)",
  "Lighter download, rougher (44 MB)": "Téléchargement plus léger, moins fin (44 Mo)",
  "Works best on a clear subject: a person, a product, an animal. Hair and fine details may need touching up.":
    "Marche le mieux sur un sujet bien net : une personne, un produit, un animal. Les cheveux et les détails fins demandent parfois une retouche.",
  "Runs on background-removal by IMG.LY (AGPL-3.0,": "Fonctionne avec background-removal d’IMG.LY (AGPL-3.0,",
  "source": "source",
  ") and the ISNet model (Apache-2.0).": ") et le modèle ISNet (Apache-2.0).",

  // ---------------------------------------------------------------- images/remove-metadata
  "Remove photo metadata (EXIF, GPS) without uploading · haineaux.com": "Supprimer les métadonnées d’une photo (EXIF, GPS) sans l’envoyer en ligne · haineaux.com",
  "Remove the GPS position, camera, date and other EXIF, XMP and IPTC data from JPEG, PNG and WebP images, without re-compressing them. In your browser, nothing is uploaded.":
    "Retirez la position GPS, l’appareil, la date et les autres données EXIF, XMP et IPTC de vos images JPEG, PNG et WebP, sans les recompresser. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Remove metadata": "Supprimer les métadonnées",
  "Remove metadata from photos": "Supprimer les métadonnées des photos",
  "Photos carry where and when they were taken, the camera and its serial number. Take all that out before you share them. The picture itself is copied as it is: no new compression, no quality lost.":
    "Une photo garde en mémoire où et quand elle a été prise, l’appareil et son numéro de série. Retirez tout cela avant de la partager. L’image elle-même est copiée telle quelle : pas de nouvelle compression, aucune perte de qualité.",
  "Opens JPEG, PNG and WebP.": "Ouvre les fichiers JPEG, PNG et WebP.",
  "Keep the rotation": "Garder la rotation",
  "Photos taken sideways stay the right way up. Only this one setting is kept.":
    "Les photos prises de côté restent dans le bon sens. Seul ce réglage est conservé.",
  "Keep the colour profile": "Garder le profil colorimétrique",
  "Without it, colours can look different on some screens. It says nothing about you.":
    "Sans lui, les couleurs peuvent changer sur certains écrans. Il ne dit rien sur vous.",
  "Reads the metadata with ExifReader (MPL-2.0).": "Lit les métadonnées avec ExifReader (MPL-2.0).",

  // ---------------------------------------------------------------- images/to-svg
  "Convert an image to SVG (vectorize) without uploading · haineaux.com": "Convertir une image en SVG (vectoriser) sans l’envoyer en ligne · haineaux.com",
  "Trace a JPEG, PNG or WebP image into a colour SVG: logos, drawings, icons and photos. Vectorized in your browser with vtracer, nothing is uploaded.":
    "Vectorisez une image JPEG, PNG ou WebP en SVG couleur : logos, dessins, icônes et photos. La vectorisation se fait dans votre navigateur avec vtracer, rien n’est envoyé en ligne.",
  "Image to SVG": "Image en SVG",
  "Turn an image into an SVG": "Transformer une image en SVG",
  "Trace a logo, a drawing or an icon into a vector file that stays sharp at any size. Works in colour, and on photos for a poster look.":
    "Vectorisez un logo, un dessin ou une icône en un fichier qui reste net à toutes les tailles. Fonctionne en couleur, et sur des photos pour un rendu façon affiche.",
  "Drop images here": "Déposez des images ici",
  "Opens JPEG, PNG, WebP, GIF, BMP and AVIF.": "Ouvre les fichiers JPEG, PNG, WebP, GIF, BMP et AVIF.",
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
  "Make a PDF small enough for an email or a web form. The pictures inside are resampled and recompressed; text and drawings stay sharp.":
    "Rendez un PDF assez léger pour un e-mail ou un formulaire en ligne. Les images qu’il contient sont rééchantillonnées et recompressées ; le texte et les dessins restent nets.",
  "Drop PDF files or folders here": "Déposez des PDF ou des dossiers ici",
  "Opens PDF.": "Ouvre les fichiers PDF.",
  "For print (300 dpi)": "Pour l’impression (300 dpi)",
  "For screens (150 dpi)": "Pour l’écran (150 dpi)",
  "Smallest file (72 dpi)": "Fichier le plus léger (72 dpi)",
  "When a PDF is already as small as it gets, you get it back unchanged.": "Quand un PDF est déjà aussi léger que possible, vous le récupérez tel quel.",
  "Runs on Ghostscript (AGPL-3.0,": "Fonctionne avec Ghostscript (AGPL-3.0,",
  "source of this build": "source de cette version",

  // ---------------------------------------------------------------- pdf/from-images
  "Images to PDF without uploading them · haineaux.com": "Des images en PDF sans les envoyer en ligne · haineaux.com",
  "Put JPEG, PNG, WebP and other images into one PDF, one page per image, on A4, Letter or the size of the picture. In your browser, nothing is uploaded.":
    "Réunissez des images JPEG, PNG, WebP et autres dans un seul PDF, une page par image, en A4, en Letter ou à la taille de l’image. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Images to PDF": "Images en PDF",
  "Put images into a PDF": "Mettre des images dans un PDF",
  "One page per image, in the order of the list. Scans, receipts, photos: JPEGs go in as they are, with no new compression.":
    "Une page par image, dans l’ordre de la liste. Scans, tickets, photos : les JPEG entrent tels quels, sans nouvelle compression.",
  "Opens JPEG, PNG, WebP, GIF, BMP and AVIF. Use the arrows to change the order.":
    "Ouvre les fichiers JPEG, PNG, WebP, GIF, BMP et AVIF. Changez l’ordre avec les flèches.",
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
  "Turn notes and READMEs written in Markdown into tidy PDF documents, with headings, lists, tables and links. Pandoc writes the document and LibreOffice lays it out.":
    "Transformez des notes et des README écrits en Markdown en documents PDF bien présentés, avec titres, listes, tableaux et liens. Pandoc rédige le document, LibreOffice le met en page.",
  "Drop Markdown files or folders here": "Déposez des fichiers Markdown ou des dossiers ici",
  "Opens MD. Makes PDF.": "Ouvre les fichiers MD. Produit du PDF.",
  "Nothing to set. The first conversion loads Pandoc and LibreOffice in this tab, which takes a little while. The next ones take a second or two.":
    "Rien à régler. La première conversion charge Pandoc et LibreOffice dans cet onglet, ce qui prend un moment. Les suivantes prennent une seconde ou deux.",
  "Convert to PDF": "Convertir en PDF",
  "Runs on Pandoc (GPL-2.0) and LibreOffice (MPL-2.0).": "Fonctionne avec Pandoc (GPL-2.0) et LibreOffice (MPL-2.0).",

  // ---------------------------------------------------------------- pdf/from-office
  "Convert Word, Excel and PowerPoint to PDF without uploading · haineaux.com": "Convertir Word, Excel et PowerPoint en PDF sans rien envoyer en ligne · haineaux.com",
  "Turn Word, Excel, PowerPoint, OpenDocument, RTF and text files into PDF with LibreOffice, right in your browser. Nothing is uploaded.":
    "Transformez vos fichiers Word, Excel, PowerPoint, OpenDocument, RTF et texte en PDF avec LibreOffice, directement dans votre navigateur. Rien n’est envoyé en ligne.",
  "Office to PDF": "Office en PDF",
  "Convert Office files to PDF": "Convertir des fichiers Office en PDF",
  "Turn Word documents, spreadsheets and slides into PDF files that look the same everywhere. LibreOffice does the layout, here in your browser tab.":
    "Transformez documents Word, tableurs et présentations en PDF qui s’affichent partout de la même façon. LibreOffice s’occupe de la mise en page, ici, dans l’onglet de votre navigateur.",
  "Drop documents or folders here": "Déposez des documents ou des dossiers ici",
  "Opens DOCX, DOC, ODT, RTF, TXT, HTML, XLSX, XLS, ODS, CSV, PPTX, PPT and ODP. Makes PDF.":
    "Ouvre les fichiers DOCX, DOC, ODT, RTF, TXT, HTML, XLSX, XLS, ODS, CSV, PPTX, PPT et ODP. Produit du PDF.",
  "Password": "Mot de passe",
  "Only if the file has one": "Seulement si le fichier en a un",
  "The first conversion loads LibreOffice in this tab, which takes a little while. The next ones take a second or two. Fonts that are not in LibreOffice are replaced by similar ones.":
    "La première conversion charge LibreOffice dans cet onglet, ce qui prend un moment. Les suivantes prennent une seconde ou deux. Les polices absentes de LibreOffice sont remplacées par des polices proches.",
  "Runs on LibreOffice (MPL-2.0,": "Fonctionne avec LibreOffice (MPL-2.0,",

  // ---------------------------------------------------------------- pdf/merge
  "Merge PDF files without uploading them · haineaux.com": "Fusionner des PDF sans les envoyer en ligne · haineaux.com",
  "Combine several PDF files into one, in the order you choose. In your browser with qpdf, nothing is uploaded.":
    "Réunissez plusieurs PDF en un seul, dans l’ordre de votre choix. Dans votre navigateur avec qpdf, rien n’est envoyé en ligne.",
  "Merge PDFs": "Fusionner des PDF",
  "Merge PDF files": "Fusionner des PDF",
  "Put several PDFs together into one file, in the order of the list. Links, bookmarks and form fields are kept.":
    "Réunissez plusieurs PDF en un seul fichier, dans l’ordre de la liste. Les liens, les signets et les champs de formulaire sont conservés.",
  "Drop PDF files here": "Déposez des PDF ici",
  "Opens PDF. Use the arrows to change the order.": "Ouvre les fichiers PDF. Changez l’ordre avec les flèches.",
  "Order": "Ordre",
  "The PDFs are joined from the top of the list to the bottom. Move them with the ↑ and ↓ arrows.":
    "Les PDF sont assemblés du haut de la liste vers le bas. Déplacez-les avec les flèches ↑ et ↓.",
  "Merge": "Fusionner",
  "Runs on qpdf (Apache-2.0).": "Fonctionne avec qpdf (Apache-2.0).",

  // ---------------------------------------------------------------- pdf/ocr
  "OCR: make a scanned PDF searchable without uploading · haineaux.com": "OCR : rendre un PDF scanné consultable sans l’envoyer en ligne · haineaux.com",
  "Read the text of scanned PDFs and photos with Tesseract: get a searchable PDF you can copy from, or the text alone. English, French, German, Spanish, Italian, Portuguese, Dutch and Luxembourgish. In your browser, nothing is uploaded.":
    "Lisez le texte de PDF scannés et de photos avec Tesseract : obtenez un PDF où chercher et copier du texte, ou le texte seul. Anglais, français, allemand, espagnol, italien, portugais, néerlandais et luxembourgeois. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Make a scan searchable (OCR)": "Rendre un scan consultable (OCR)",
  "Read the text of a scanned PDF or a photo of a page. You get a PDF you can search and copy from, with the pages exactly as they were, or just the text.":
    "Lisez le texte d’un PDF scanné ou d’une page photographiée. Vous obtenez un PDF où chercher et copier du texte, avec les pages exactement comme avant, ou seulement le texte.",
  "Drop scans, photos or PDFs here": "Déposez des scans, des photos ou des PDF ici",
  "Opens PDF, JPEG, PNG, WebP, BMP, GIF and TIFF.": "Ouvre les fichiers PDF, JPEG, PNG, WebP, BMP, GIF et TIFF.",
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
  "Tick only the languages in the document: each one is a download and slows the reading a little.":
    "Ne cochez que les langues présentes dans le document : chacune est un téléchargement et ralentit un peu la lecture.",
  "Read the text": "Lire le texte",
  "Runs on Tesseract through tesseract.js (Apache-2.0), PDF.js and qpdf.": "Fonctionne avec Tesseract via tesseract.js (Apache-2.0), PDF.js et qpdf.",

  // ---------------------------------------------------------------- pdf/organize
  "Rotate, reorder and delete PDF pages without uploading · haineaux.com": "Pivoter, réordonner et supprimer des pages PDF sans rien envoyer en ligne · haineaux.com",
  "See the pages of a PDF, turn them, move them and delete the ones you don't need, then save a new PDF. In your browser with qpdf and PDF.js, nothing is uploaded.":
    "Affichez les pages d’un PDF, faites-les pivoter, déplacez-les et supprimez celles dont vous n’avez pas besoin, puis enregistrez un nouveau PDF. Dans votre navigateur avec qpdf et PDF.js, rien n’est envoyé en ligne.",
  "Organize a PDF": "Organiser un PDF",
  "Organize the pages of a PDF": "Organiser les pages d’un PDF",
  "Turn scanned pages the right way up, put them in order and delete the blank ones. The pages are not re-rendered: text, links and quality stay as they were.":
    "Remettez les pages scannées à l’endroit, dans le bon ordre, et supprimez les pages blanches. Les pages ne sont pas recalculées : texte, liens et qualité restent intacts.",
  "Drop a PDF here": "Déposez un PDF ici",
  "Opens one PDF at a time.": "Ouvre un PDF à la fois.",
  "Pages": "Pages",
  "Turn, move or delete pages on the thumbnails, then save the new PDF.":
    "Faites pivoter, déplacez ou supprimez les pages sur les vignettes, puis enregistrez le nouveau PDF.",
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
  "Nobody can open the file without the password. The encryption is AES-256, the strongest PDF readers support.":
    "Personne ne peut ouvrir le fichier sans le mot de passe. Le chiffrement est en AES-256, le plus solide que gèrent les lecteurs PDF.",
  "Again": "Encore une fois",
  "Keep it somewhere safe: there is no way to open the file without it.":
    "Gardez-le en lieu sûr : sans lui, impossible d’ouvrir le fichier.",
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
  "Cut a PDF into one file per page or per range of pages, or take out only the pages you need.":
    "Découpez un PDF en un fichier par page ou par groupe de pages, ou ne gardez que les pages dont vous avez besoin.",
  "One file per page": "Un fichier par page",
  "One file per range below": "Un fichier par groupe ci-dessous",
  "One file with the pages below": "Un seul fichier avec les pages ci-dessous",
  "Page numbers and ranges, separated by commas. 8- goes to the last page.":
    "Numéros et plages de pages, séparés par des virgules. 8- va jusqu’à la dernière page.",
  "Type pages like 1-3, 5, 8-.": "Indiquez les pages ainsi : 1-3, 5, 8-.",
  "Split": "Diviser",

  // ---------------------------------------------------------------- pdf/to-word
  "Convert PDF to Word (DOCX) without uploading · haineaux.com": "Convertir un PDF en Word (DOCX) sans l’envoyer en ligne · haineaux.com",
  "Turn PDF files into Word documents you can edit, with paragraphs, tables and pictures, using pdf2docx. In your browser, nothing is uploaded.":
    "Transformez vos PDF en documents Word modifiables, avec paragraphes, tableaux et images, grâce à pdf2docx. Dans votre navigateur, rien n’est envoyé en ligne.",
  "PDF to Word": "PDF en Word",
  "Convert a PDF to Word": "Convertir un PDF en Word",
  "Get a Word document you can edit back from a PDF: paragraphs, tables, pictures and page layout are rebuilt. It works best on PDFs made from a text document; a scan needs OCR first.":
    "Retrouvez un document Word modifiable à partir d’un PDF : paragraphes, tableaux, images et mise en page sont reconstruits. Cela marche le mieux sur les PDF issus d’un traitement de texte ; un scan doit d’abord passer par l’OCR.",
  "Opens PDF. Makes DOCX, which Word, LibreOffice and Google Docs open.":
    "Ouvre les fichiers PDF. Produit du DOCX, que Word, LibreOffice et Google Docs savent ouvrir.",
  "Only if the PDF has one": "Seulement si le PDF en a un",
  "The first conversion loads Python in this tab, which takes a little while. The next ones are quicker.":
    "La première conversion charge Python dans cet onglet, ce qui prend un moment. Les suivantes vont plus vite.",
  "Convert to Word": "Convertir en Word",
  "Runs on pdf2docx (GPL-3.0) and PyMuPDF (AGPL-3.0,": "Fonctionne avec pdf2docx (GPL-3.0) et PyMuPDF (AGPL-3.0,",
  ") in Pyodide.": ") dans Pyodide.",

  // ---------------------------------------------------------------- pdf/unlock
  "Remove a PDF password without uploading · haineaux.com": "Retirer le mot de passe d’un PDF sans l’envoyer en ligne · haineaux.com",
  "Remove the password and the printing or copying restrictions of a PDF you can open. In your browser with qpdf, nothing is uploaded.":
    "Retirez le mot de passe et les restrictions d’impression ou de copie d’un PDF que vous pouvez ouvrir. Dans votre navigateur avec qpdf, rien n’est envoyé en ligne.",
  "Unlock a PDF": "Déverrouiller un PDF",
  "Remove the password of a PDF you know the password of, and the restrictions on printing or copying. You get the same PDF without the lock.":
    "Retirez le mot de passe d’un PDF dont vous connaissez le mot de passe, ainsi que les restrictions d’impression ou de copie. Vous obtenez le même PDF, sans le verrou.",
  "Leave it empty for a PDF that opens without a password but cannot be printed or copied.":
    "Laissez vide pour un PDF qui s’ouvre sans mot de passe mais ne peut pas être imprimé ni copié.",
  "Unlock": "Déverrouiller",

  // ---------------------------------------------------------------- media/normalize
  "Normalize the volume of audio and video files without uploading · haineaux.com": "Normaliser le volume de fichiers audio et vidéo sans les envoyer en ligne · haineaux.com",
  "Make the loudness of MP3, WAV, FLAC, M4A and video files even: -14 LUFS for streaming, -16 for podcasts or EBU R128 for broadcast. Two-pass FFmpeg loudnorm, in your browser, nothing is uploaded.":
    "Égalisez le volume perçu de vos fichiers MP3, WAV, FLAC, M4A et vidéo : -14 LUFS pour le streaming, -16 pour les podcasts ou EBU R128 pour la diffusion. Loudnorm de FFmpeg en deux passes, dans votre navigateur, rien n’est envoyé en ligne.",
  "Audio and video": "Audio et vidéo",
  "Normalize the volume": "Normaliser le volume",
  "Make every file sound as loud as the next: a podcast episode, a playlist, the sound of a video. The loudness is measured, then corrected without squashing the sound.":
    "Faites que chaque fichier sonne aussi fort que le suivant : un épisode de podcast, une playlist, le son d’une vidéo. Le volume est mesuré, puis corrigé sans écraser le son.",
  "Drop audio or video files here": "Déposez des fichiers audio ou vidéo ici",
  "Opens MP3, WAV, FLAC, OGG, M4A, AAC, MP4, MOV, MKV and WebM. The picture of a video is kept as it is.":
    "Ouvre les fichiers MP3, WAV, FLAC, OGG, M4A, AAC, MP4, MOV, MKV et WebM. L’image d’une vidéo est gardée telle quelle.",
  "Loudness": "Volume",
  "Music, streaming (−14 LUFS)": "Musique, streaming (−14 LUFS)",
  "Podcast, voice (−16 LUFS)": "Podcast, voix (−16 LUFS)",
  "TV, broadcast (−23 LUFS, EBU R128)": "Télé, diffusion (−23 LUFS, EBU R128)",
  "The same file type comes out. MP3, OGG, M4A and the sound of videos are re-encoded at high quality; WAV and FLAC stay lossless.":
    "Le fichier garde son type. Les MP3, OGG, M4A et le son des vidéos sont réencodés en haute qualité ; WAV et FLAC restent sans perte.",
  "Normalize": "Normaliser",
  "Runs on FFmpeg (GPL-2.0 or later) with its loudnorm filter.": "Fonctionne avec FFmpeg (GPL-2.0 ou ultérieure) et son filtre loudnorm.",

  // ---------------------------------------------------------------- media/to-gif
  "Turn a video into a high quality GIF without uploading · haineaux.com": "Transformer une vidéo en GIF de qualité sans l’envoyer en ligne · haineaux.com",
  "Make an animated GIF from an MP4, MOV or WebM video with gifski, which gives GIFs thousands of colours and little grain. In your browser, nothing is uploaded.":
    "Créez un GIF animé à partir d’une vidéo MP4, MOV ou WebM avec gifski, qui donne aux GIF des milliers de couleurs et peu de grain. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Video to GIF": "Vidéo en GIF",
  "Turn a video into a GIF": "Transformer une vidéo en GIF",
  "Make an animated GIF from a short clip. gifski picks the colours across frames, so the GIF stays smooth, without the usual grain and banding.":
    "Créez un GIF animé à partir d’un court extrait. gifski choisit les couleurs sur l’ensemble des images, le GIF reste donc fluide, sans le grain ni les aplats habituels.",
  "Drop videos here": "Déposez des vidéos ici",
  "Opens MP4, MOV, MKV and WebM (the formats your browser plays).": "Ouvre les fichiers MP4, MOV, MKV et WebM (les formats que votre navigateur sait lire).",
  "From, to": "De, à",
  "Start, e.g. 0:05": "Début, par ex. 0:05",
  "Start": "Début",
  "End, e.g. 0:12": "Fin, par ex. 0:12",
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
  "GIFs get big fast: keep clips short. Up to 40 seconds at 15 frames per second.":
    "Un GIF grossit vite : gardez des extraits courts. Jusqu’à 40 secondes à 15 images par seconde.",
  "Make the GIF": "Créer le GIF",
  "Runs on gifski (AGPL-3.0,": "Fonctionne avec gifski (AGPL-3.0,",
  ") and Mediabunny (MPL-2.0).": ") et Mediabunny (MPL-2.0).",

  // ---------------------------------------------------------------- media/transcribe
  "Transcribe audio and video to text or subtitles without uploading · haineaux.com": "Transcrire de l’audio et de la vidéo en texte ou en sous-titres sans rien envoyer en ligne · haineaux.com",
  "Turn speech into text or SRT and VTT subtitles with Whisper, in about 100 languages, right in your browser. Free, nothing is uploaded.":
    "Transformez la parole en texte ou en sous-titres SRT et VTT avec Whisper, dans une centaine de langues, directement dans votre navigateur. Gratuit, rien n’est envoyé en ligne.",
  "Transcribe": "Transcrire",
  "Transcribe audio and video": "Transcrire de l’audio et de la vidéo",
  "Turn interviews, meetings, voice notes and videos into text or subtitles. Whisper listens on this device, so the recording never leaves it.":
    "Transformez interviews, réunions, mémos vocaux et vidéos en texte ou en sous-titres. Whisper écoute sur cet appareil : l’enregistrement ne le quitte jamais.",
  "Drop recordings or videos here": "Déposez des enregistrements ou des vidéos ici",
  "Opens MP3, WAV, M4A, AAC, FLAC, OGG, Opus, MP4, MOV, MKV, WebM and AVI. Makes SRT, VTT or TXT.":
    "Ouvre les fichiers MP3, WAV, M4A, AAC, FLAC, OGG, Opus, MP4, MOV, MKV, WebM et AVI. Produit du SRT, du VTT ou du TXT.",
  "Language": "Langue",
  "Detect it": "La détecter",
  "Subtitles (SRT)": "Sous-titres (SRT)",
  "Subtitles for the web (VTT)": "Sous-titres pour le web (VTT)",
  "Text (TXT)": "Texte (TXT)",
  "Fast (Whisper base)": "Rapide (Whisper base)",
  "More accurate (Whisper small)": "Plus précis (Whisper small)",
  "Transcribing takes a while, and about three times longer with the accurate model. Read the text over before you share it, names especially.":
    "La transcription prend du temps, et environ trois fois plus avec le modèle précis. Relisez le texte avant de le partager, surtout les noms propres.",
  "Runs on Whisper by OpenAI (MIT) with Transformers.js (Apache-2.0).": "Fonctionne avec Whisper d’OpenAI (MIT) et Transformers.js (Apache-2.0).",

  // ---------------------------------------------------------------- media/trim
  "Trim a video or audio file without re-encoding · haineaux.com": "Couper une vidéo ou un fichier audio sans réencodage · haineaux.com",
  "Cut the start and the end of MP4, MOV, MKV, WebM, MP3, M4A, OGG, FLAC and WAV files in seconds, without re-encoding and without losing quality. In your browser, nothing is uploaded.":
    "Coupez le début et la fin de fichiers MP4, MOV, MKV, WebM, MP3, M4A, OGG, FLAC et WAV en quelques secondes, sans réencodage et sans perte de qualité. Dans votre navigateur, rien n’est envoyé en ligne.",
  "Trim without re-encoding": "Couper sans réencoder",
  "Trim a video or audio file": "Couper une vidéo ou un fichier audio",
  "Keep only the part you need. The file is cut, not re-encoded: it takes seconds even for long videos, and the quality stays exactly the same.":
    "Ne gardez que le passage utile. Le fichier est coupé, pas réencodé : cela prend quelques secondes même pour une longue vidéo, et la qualité reste exactement la même.",
  "Drop videos or audio files here": "Déposez des vidéos ou des fichiers audio ici",
  "Opens MP4, MOV, MKV, WebM, MP3, M4A, AAC, OGG, Opus, FLAC and WAV.": "Ouvre les fichiers MP4, MOV, MKV, WebM, MP3, M4A, AAC, OGG, Opus, FLAC et WAV.",
  "Keep": "Garder",
  "Seconds (90), minutes:seconds (1:30) or hours:minutes:seconds. Leave one empty to keep the beginning or the end.":
    "En secondes (90), minutes:secondes (1:30) ou heures:minutes:secondes. Laissez un champ vide pour garder le début ou la fin.",
  "Cut on the exact frame": "Couper à l’image près",
  "Without it, a video starts on the key frame just before your start time, often a second or two earlier. With it, the video is re-encoded: slower, very slightly lower quality.":
    "Sans cette option, une vidéo commence sur l’image clé juste avant votre point de départ, souvent une ou deux secondes plus tôt. Avec, la vidéo est réencodée : plus lent, et une qualité très légèrement moindre.",
  "Runs on Mediabunny (MPL-2.0).": "Fonctionne avec Mediabunny (MPL-2.0).",
};
