# Guide de correspondance des fonctions locales

Les 552 besoins examinés sont associés à un point d’entrée de la version 0.9.4. Les mots-clés techniques servent de repères. Dans **Ctrl + K**, utilisez le nom français de la deuxième colonne. Plusieurs actions partagent un écran. Ce relevé indique où chercher et signale les limites repérées. Il ne garantit pas une équivalence complète ni un test exhaustif de chaque option.

Les conversions multimédias natives peuvent nécessiter FFmpeg. Les captures dépendent de WebView2 et des permissions du système. Consultez le [catalogue](ATELIER.md) ou la [feuille de route](ROADMAP.md).

## Accès principaux

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| photo editor | Édition photo et recadrage | Recadrage et réglages. Pour les calques, ouvrir « Éditeur de calques ». |
| screenshot studio | Mise en scène de capture |  |
| image compress | Compression JPEG avec aperçu |  |
| pdf editor | Modifier une ligne de texte PDF | Correction visuelle de lignes sélectionnées. Le texte initial reste accessible. Voir aussi le lecteur pour les annotations. |
| pdf studio | Réorganiser, Pivoter & Rogner | Plusieurs outils dans la famille PDF. |
| pdf merge | Fusionner PDF |  |
| csv studio | Tableur CSV, TSV et JSON |  |
| json formatter | Formater le JSON |  |
| mock data generator | Générer des données fictives JSON | Version CSV également disponible. |
| color tools | Couleurs HEX, RVB, HSL et HSV |  |
| regex tester | Tester avec une expression régulière |  |
| diff checker | Comparer deux textes |  |
| markdown editor | Éditeur Markdown, HTML et CSS |  |
| text cleaner | Nettoyer le texte |  |
| word counter | Compter les mots, caractères, phrases et lignes |  |
| gradient generator | Dégradé CSS et PNG |  |
| contrast checker | Contraste WCAG |  |
| file inspector | Inspecter le type et la signature | Voir aussi « Empreintes de fichiers » et « Vue hexadécimale ». |
| zip tool | Parcourir une archive ZIP | Création et extraction dans deux outils distincts. |
| qr generator | Générateur de QR code |  |
| unit converter | Convertir · Longueur | Choisir la grandeur dans la famille Utilitaires. |
| compound interest | Intérêts composés |  |
| invoice generator | Facture en PDF |  |
| receipt generator | Reçu de paiement en PDF |  |
| social image maker | Créer un visuel de publication |  |
| url cleaner | Retirer les traceurs d’URL |  |
| password generator | Générer des mots de passe |  |
| pdf unlock | Protéger & Déverrouiller |  |
| audio trimmer | Découper un extrait audio |  |
| video trim | Découper Vidéo |  |

## Images et formats

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| image convert | Convertir & Compresser Image |  |
| image resize | Redimensionner & Pivoter Image |  |
| image crop | Édition photo et recadrage |  |
| image rotate | Redimensionner & Pivoter Image |  |
| image metadata | Lire les métadonnées EXIF et GPS |  |
| remove metadata | Nettoyer les métadonnées EXIF |  |
| image optimizer | Optimisation WebP avec aperçu |  |
| batch resize | Convertir et redimensionner en lot |  |
| batch convert | Convertir et redimensionner en lot |  |
| batch compress | Compresser des photos en lot |  |
| image redact | Masquer une zone |  |
| image pixelate | Pixelliser |  |
| image split | Découper en grille ZIP |  |
| image combine | Fusion & Collage d'Images |  |
| contact sheet | Planche-contact |  |
| color extractor | Couleurs dominantes |  |
| image palette | Couleurs dominantes |  |
| image dimensions | Dimensions et aperçu |  |
| image compare | Comparer deux images |  |
| image watermark | Filigrane en diagonale |  |
| image watermark remover | Effacer une zone par restauration | Pinceau manuel, reconstruction par motifs voisins ou lissage. |
| image filters | Filtres & Retouches Photo |  |
| image effects | Filtres & Retouches Photo |  |
| grayscale image | Niveaux de gris |  |
| sepia filter | Sépia |  |
| invert image | Négatif |  |
| duotone generator | Bichromie |  |
| posterize image | Postérisation |  |
| threshold image | Seuillage noir et blanc |  |
| emboss image | Relief |  |
| edge detection | Détection des contours |  |
| photo to sketch | Croquis au crayon |  |
| halftone generator | Trame de points |  |
| pixel art maker | Dessin pixel par pixel |  |
| colorize image | Coloriser |  |
| vignette effect | Vignettage |  |
| film grain | Grain argentique |  |
| blur image | Flou gaussien |  |
| sharpen image | Accentuer la netteté |  |
| gamma correction | Correction gamma |  |
| hue shift | Teinte |  |
| solarize image | Solarisation |  |
| image color blindness | Simulation du daltonisme |  |
| image viewer | Dimensions et aperçu |  |
| image transform | Édition photo et recadrage |  |
| image flip | Redimensionner & Pivoter Image | Cocher le miroir horizontal ou vertical. |
| batch rotate | Rotation de photos en lot |  |
| batch crop | Recadrer des photos en lot |  |
| image border | Bordure |  |
| rounded corners | Coins arrondis |  |
| circle crop | Découpe circulaire |  |
| screenshot stitch vertical | Assembler verticalement |  |
| screenshot stitch horizontal | Assembler horizontalement |  |
| browser mockup | Cadre de navigateur |  |
| macos window frame | Fenêtre macOS |  |
| windows window frame | Fenêtre Windows |  |
| phone mockup | Maquette de téléphone |  |
| laptop mockup | Maquette d’ordinateur |  |
| jpg to png | Convertir & Compresser Image |  |
| heic to jpg | HEIC et HEIF vers JPG ou PNG |  |
| png to jpg | Convertir & Compresser Image |  |
| jpg to webp | Convertir & Compresser Image |  |
| png to webp | Convertir & Compresser Image |  |
| webp to jpg | Convertir & Compresser Image |  |
| webp to png | Convertir & Compresser Image |  |
| avif to jpg | AVIF vers PNG ou JPG |  |
| avif to png | AVIF vers PNG ou JPG |  |
| bmp to png | Convertir & Compresser Image |  |
| gif to png | Image d’un GIF vers PNG |  |
| gif maker | Créer un GIF animé |  |
| favicon generator | Favicon PNG |  |
| text favicon | Favicon typographique |  |
| image to ico | Image vers ICO |  |
| app icon generator | Icônes d’application |  |
| remove background | Détourer le fond (PNG) | Détourage par couleur et bords, sans segmentation des sujets. |
| remove white background | Retirer le fond blanc |  |
| signature extractor | Extraire une signature sur fond clair |  |
| green screen remover | Incrustation sur fond vert |  |
| meme generator | Mème |  |
| add caption | Légende et texte | Même écran pour la légende et le texte. |
| add text to image | Légende et texte |  |
| image to ascii | Image vers ASCII |  |
| sprite sheet generator | Feuille de sprites |  |
| placeholder image | Image de substitution |  |
| image to base64 | Image vers Base64 |  |
| batch images | Traitement par lots (Batch) |  |
| images to pdf | JPEG / PNG / WebP / TIFF → PDF |  |
| pdf to images | PDF vers Images & SVG |  |
| pdf images | Extraire Images d'un PDF |  |
| svg to png | SVG vers PNG |  |
| color blindness simulator | Simulation du daltonisme |  |
| background generator | Dégradé CSS et PNG | Autres fonds disponibles dans Design. |
| mesh gradient generator | Fond dégradé maillé |  |
| pattern generator | Motifs CSS |  |
| noise texture generator | Texture de bruit |  |
| css pattern generator | Motifs CSS |  |
| gif frames | Extraire les images d’un GIF |  |
| webcam photo | Capturer écran, caméra ou micro | Mode photo. |

## PDF et documents

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| pdf viewer | Lire et présenter un PDF |  |
| pdf compress | Compresser PDF |  |
| pdf split | Diviser & Extraire |  |
| pdf extract | Diviser & Extraire |  |
| pdf delete pages | Réorganiser, Pivoter & Rogner |  |
| pdf reorder | Réorganiser, Pivoter & Rogner |  |
| pdf rotate | Réorganiser, Pivoter & Rogner |  |
| pdf duplicate | Dupliquer une page |  |
| pdf reverse | Inverser les pages |  |
| pdf organizer | Réorganiser, Pivoter & Rogner |  |
| pdf annotate | Lire et présenter un PDF |  |
| pdf sign | Signer un PDF (Manuscrite) | Signature manuscrite. |
| pdf to text | PDF vers Texte / MD / HTML / JSON / RTF |  |
| pdf inspector | Structure et version PDF |  |
| pdf remove metadata | Retirer les métadonnées du document |  |
| pdf size analyzer | Analyser le poids des flux PDF |  |
| pdf watermark | Filigrane, Numéros & Tampons |  |
| pdf watermark remover | Restaurer une zone sur plusieurs pages PDF | Correction visuelle par zone ou couleur. Pour supprimer une balise ou une annotation, utiliser les deux outils spécialisés. |
| pdf page numbers | Filigrane, Numéros & Tampons |  |
| pdf screenshot | Lire et présenter un PDF |  |
| pdf delete blank | Repérer les pages visuellement blanches | Contrôler le rapport avant suppression. |
| pdf compare | Comparer deux PDF |  |
| pdf redact | Censure, Audit & Assainissement |  |
| pdf header footer | En-tête et pied de page |  |
| pdf add date | Dater les pages |  |
| pdf bates | Numérotation Bates |  |
| pdf flatten | Aplatir les champs de formulaire | Aplatissement des champs de formulaire. |
| pdf structure | Structure et version PDF |  |
| pdf page counter | Dimensions, rotation et nombre de pages |  |
| pdf page dimensions | Dimensions, rotation et nombre de pages |  |
| pdf version | Structure et version PDF |  |
| pdf fonts | Polices du PDF |  |
| pdf attachments | Inventaire des pièces jointes | Voir aussi les outils pour joindre ou extraire des fichiers. |
| pdf color space | Espaces colorimétriques PDF |  |
| text to pdf | Convertisseur Universel PDF (Tout ↔ PDF) |  |
| markdown to pdf | Markdown / HTML / EPUB / RTF / JSON → PDF |  |
| docx to pdf | Word, Excel, PPTX, EPUB & HTML ↔ PDF |  |
| pptx to pdf | Word, Excel, PPTX, EPUB & HTML ↔ PDF |  |
| xlsx to pdf | Word, Excel, PPTX, EPUB & HTML ↔ PDF |  |
| html to pdf | Markdown / HTML / EPUB / RTF / JSON → PDF |  |
| pdf word counter | Compter les mots du PDF |  |
| pdf to html | PDF vers Texte / MD / HTML / JSON / RTF |  |
| pdf presentation | Lire et présenter un PDF |  |
| pdf to webp | PDF vers Images & SVG |  |
| pdf to jpg | PDF vers Images & SVG |  |
| pdf to png | PDF vers Images & SVG |  |
| pdf extract odd even | Extraire les pages paires ou impaires |  |
| pdf protect | Protéger & Déverrouiller |  |
| pdf change password | Protéger & Déverrouiller | Choisir Changer le mot de passe. |
| pdf restrict | Protéger & Déverrouiller | Autorisations de copie et impression. |
| pdf n up | Planche de pages |  |
| pdf booklet | Livret à plier |  |
| pdf crop | Réorganiser, Pivoter & Rogner |  |
| pdf resize | Redimensionner les pages |  |
| pdf margins | Ajouter des marges |  |
| pdf interleave | Entrelacer plusieurs PDF |  |
| latex editor | LaTeX Studio | Compilation avec un moteur local installé. |

## Données

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| json studio | Éditeur et explorateur JSON |  |
| csv analyzer | Analyser les colonnes CSV |  |
| csv cleaner | Nettoyer le CSV |  |
| csv chart | Graphique CSV en SVG |  |
| csv duplicates | Détecter les doublons CSV |  |
| csv missing | Repérer les cellules vides |  |
| csv split column | Diviser une colonne CSV |  |
| csv merge columns | Fusionner deux colonnes CSV |  |
| csv sort filter | Trier et filtrer le CSV |  |
| csv to json | CSV vers JSON |  |
| json to csv | JSON vers CSV |  |
| json validator | Valider le JSON |  |
| json viewer | Éditeur et explorateur JSON |  |
| json schema | Déduire un schéma JSON | Inférence à partir d’un exemple. |
| json diff | Comparer deux objets JSON |  |
| tsv to csv | TSV vers CSV |  |
| csv to tsv | CSV vers TSV |  |
| csv delimiter converter | Changer le séparateur CSV |  |
| csv validator | Valider un CSV |  |
| csv formatter | Aligner les colonnes CSV |  |
| statistics calculator | Statistiques et écart-type |  |
| standard deviation | Statistiques et écart-type |  |
| percentile calculator | Percentile par interpolation |  |
| yaml json | YAML vers JSON | Conversion inverse dans JSON vers YAML. |
| json minifier | Compacter le JSON |  |
| json sort keys | Trier les clés JSON |  |
| json flatten | Aplatir le JSON |  |
| json unflatten | Reconstruire le JSON aplati |  |
| json escape | Échapper une chaîne JSON |  |
| json unescape | Décoder une chaîne JSON |  |
| json path | Interroger un JSON avec JSONPath | Clés, indices, jokers et descente récursive, sans filtres ni tranches. |
| json to typescript | JSON vers type TypeScript |  |
| csv to sql | CSV vers SQL INSERT |  |
| json to sql | JSON vers SQL INSERT |  |
| mock csv | Générer des données fictives CSV |  |

## Développement et conversions

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| regex library | Bibliothèque de motifs RegExp |  |
| jwt decoder | Décoder et inspecter un JWT |  |
| base64 | Encoder en Base64 |  |
| base64 decode | Décoder le Base64 |  |
| url encoder | Encoder un composant d’URL |  |
| url decoder | Décoder un composant d’URL |  |
| html entities | Encoder les entités HTML |  |
| html decode | Décoder les entités HTML |  |
| hash generator | Empreinte SHA du texte |  |
| uuid generator | Générer un UUID |  |
| nanoid generator | Générer un identifiant court (Nano ID) |  |
| timestamp converter | Horodatage Unix et date ISO |  |
| sql formatter | Formater le SQL |  |
| sql minifier | Minifier le SQL |  |
| yaml formatter | Formater le YAML |  |
| xml formatter | Indenter le XML |  |
| xml validator | Valider le XML |  |
| cron helper | Lire une expression cron | Voir aussi le constructeur cron. |
| http status | Signification des codes HTTP |  |
| mime lookup | Identifier un type MIME |  |
| user agent | Interpréter un User-Agent |  |
| browser info | Informations du navigateur local |  |
| keyboard tester | Tester le clavier |  |
| hex encoder | UTF-8 vers hexadécimal |  |
| hex decoder | Décoder des octets en hexadécimal |  |
| binary converter | UTF-8 vers binaire | Outil inverse séparé. |
| ascii converter | UTF-8 vers décimal | Valeurs décimales UTF-8 et table ASCII. |
| octal converter | UTF-8 vers octal | Outil inverse séparé. |
| unicode converter | Inspecter les points de code Unicode |  |
| code point converter | Points de code vers Unicode |  |
| base32 encoder | Encoder en Base32 |  |
| rot13 | Rotation ROT13 |  |
| morse code | Alphabet Morse |  |
| unicode inspector | Inspecter les points de code Unicode |  |
| url parser | Inspecter une URL |  |
| utm cleaner | Supprimer les paramètres UTM |  |
| query string builder | Construire les paramètres d’URL |  |
| query string parser | Extraire les paramètres d’URL |  |
| utm builder | Construire une URL de campagne UTM |  |
| http client | Client HTTP local | Sur cet ordinateur uniquement, GET, HEAD et POST JSON. |
| curl converter | Convertir une commande cURL | Sous-ensemble des options, sans exécution. |
| curl generator | Générer une requête cURL |  |
| fetch generator | Générer une requête Fetch |  |
| axios generator | Générer une requête Axios |  |
| httpie generator | Générer une requête HTTPie |  |
| http headers reference | Référence des en-têtes HTTP |  |
| git commands | Aide-mémoire des commandes Git |  |
| ascii table | Table ASCII |  |
| gitignore generator | Générer un .gitignore |  |
| conventional commit | Message de commit conventionnel |  |
| git branch name | Nom de branche Git |  |
| semver calculator | Calculer la prochaine version SemVer |  |
| semver parser | Analyser une version SemVer |  |
| github url parser | Analyser une URL GitHub |  |
| sql insert generator | JSON vers SQL INSERT | Source JSON ou outil analogue pour le CSV. |
| sql in clause | Générer une clause SQL IN |  |
| mock json | Générer des données fictives JSON |  |
| html formatter | Formater le HTML |  |
| html minifier | Minifier le HTML |  |
| css formatter | Formater le CSS |  |
| css minifier | Minifier le CSS |  |
| html playground | Éditeur Markdown, HTML et CSS |  |
| css playground | Éditeur Markdown, HTML et CSS |  |
| javascript playground | Console JavaScript locale | Interpréteur synchrone isolé sans DOM. |
| regex escape | Échapper une expression régulière |  |
| regex splitter | Séparer avec une expression régulière |  |
| regex match extractor | Extraire avec une expression régulière |  |
| jwt generator | Créer un exemple JWT signé | Jeton de démonstration temporaire uniquement. |
| subnet calculator | Calculer un sous-réseau IPv4 |  |
| cidr splitter | Diviser un préfixe CIDR IPv4 |  |
| ip range to cidr | Plage IPv4 en blocs CIDR |  |
| ipv6 calculator | Développer une adresse et un préfixe IPv6 |  |
| ip converter | Convertir une adresse IPv4 |  |
| chmod calculator | Calculer les droits chmod |  |
| code to image | Exporter du code en image PNG |  |
| unix timestamp | Horodatage Unix et ISO 8601 |  |
| camel case | Nom de variable camelCase |  |
| pascal case | Nom de classe PascalCase |  |
| snake case | Convertir en snake_case |  |
| kebab case | Convertir en kebab-case |  |
| slug generator | Identifiant d’URL (slug) |  |
| whitespace visualizer | Afficher les espaces et tabulations |  |
| constant case | Convertir en CONSTANT_CASE |  |
| dot case | Convertir en dot.case |  |
| path case | Convertir en path/case |  |
| lowercase | Minuscules |  |
| uppercase | Majuscules |  |
| title case | Initiales en majuscules |  |
| sentence case | Casse de phrase |  |
| clamp generator | Taille fluide avec clamp |  |
| hex viewer | Vue hexadécimale |  |
| px to rem | Pixels et rem |  |
| viewport calculator | Unités de fenêtre CSS |  |
| grid calculator | Grille de colonnes |  |
| golden ratio | Nombre d’or |  |
| number base converter | Bases numériques |  |
| random string | Générer une chaîne aléatoire |  |
| secret generator | Générer des octets aléatoires |  |
| file hash | Empreintes de fichiers |  |
| totp generator | Créer une configuration TOTP de test | Nouvelle configuration de démonstration, sans import de secrets existants. |
| key pair generator | Paire de clés OpenPGP |  |
| ssh key generator | Générer des clés RSA et SSH | Clé publique OpenSSH RSA et clé privée PKCS#8 sous OpenPGP. |
| rsa key generator | Générer des clés RSA et SSH |  |
| og image maker | Carte Open Graph |  |

## Texte et Markdown

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| markdown preview | Éditeur Markdown, HTML et CSS |  |
| text analyzer | Compter les mots, caractères, phrases et lignes |  |
| character counter | Compter les mots, caractères, phrases et lignes |  |
| reading time | Temps de lecture et de parole |  |
| remove duplicate lines | Supprimer les lignes en double |  |
| sort lines | Trier les lignes |  |
| reverse lines | Inverser les lignes |  |
| remove empty lines | Supprimer les lignes vides |  |
| extract urls | Extraire les URL |  |
| extract emails | Extraire les adresses e-mail |  |
| extract hashtags | Extraire les hashtags |  |
| extract mentions | Extraire les mentions |  |
| case converter | Majuscules | Choisir le format de casse dans Texte. |
| lorem ipsum | Générer du faux texte (Lorem ipsum) |  |
| text diff | Comparer deux textes |  |
| find replace | Rechercher et remplacer |  |
| line numbers | Numéroter les lignes |  |
| markdown to html | Markdown vers HTML |  |
| html to markdown | HTML vers Markdown |  |
| markdown toc | Sommaire Markdown |  |
| markdown link extractor | Extraire les liens Markdown |  |
| markdown formatter | Formater le Markdown |  |
| duplicate word finder | Mots en double |  |
| repeated phrase finder | Expressions répétées |  |
| shuffle lines | Mélanger les lignes |  |
| trim whitespace | Rogner les espaces en début et fin de ligne |  |
| remove extra spaces | Réduire les espaces multiples |  |
| strip html tags | Retirer les balises HTML |  |
| smart quotes | Normaliser les guillemets |  |
| extract numbers | Extraire les nombres |  |
| extract phone numbers | Extraire les numéros de téléphone (estimation) |  |
| sentence counter | Compter les mots, caractères, phrases et lignes |  |
| paragraph counter | Compter les mots, caractères, phrases et lignes |  |
| line counter | Compter les mots, caractères, phrases et lignes |  |
| markdown diff | Comparer deux documents Markdown |  |
| fancy text generator | Gras Unicode | Plusieurs styles dans Texte. |
| bold text generator | Gras Unicode |  |
| italic text generator | Italique Unicode |  |
| cursive text generator | Cursive grasse |  |
| strikethrough text | Texte barré |  |
| upside down text | Texte à l’envers |  |
| small caps text | Petites capitales |  |
| bubble text | Lettres entourées |  |
| fancy to plain text | Restaurer le texte standard |  |
| text redactor | Masquer des données personnelles |  |
| encrypt text | Chiffrer du texte (OpenPGP) |  |
| decrypt text | Déchiffrer du texte (OpenPGP) |  |

## Design

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| palette generator | Harmonies et nuancier |  |
| css shadow | Ombre de boîte CSS |  |
| border radius | Rayon des angles CSS |  |
| type scale | Échelle typographique |  |
| font pairing | Associer des polices |  |
| font inspector | Tester une police locale |  |
| svg tools | Inspecter la structure SVG | Inspection et optimisation dans deux outils. |
| svg optimizer | Optimiser un SVG |  |
| svg inspector | Inspecter la structure SVG |  |
| spacing calculator | Échelle d’espacement |  |
| text shadow generator | Ombre de texte CSS |  |
| glassmorphism generator | Verre dépoli CSS |  |
| neumorphism generator | Relief doux CSS |  |
| neo brutalism generator | Bloc néo-brutaliste CSS |  |
| css button generator | Bouton CSS |  |
| css blob generator | Forme organique CSS |  |
| css noise generator | Générer du bruit en CSS | CSS autonome. Utiliser Texture PNG vers CSS pour sa propre image. |
| responsive font calculator | Taille fluide avec clamp |  |
| aspect ratio | Ratio d’image |  |
| dpi calculator | Dimensions d’impression et DPI |  |

## Fichiers

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| zip create | Créer une archive ZIP |  |
| file type detector | Inspecter le type et la signature |  |
| file size analyzer | Poids des fichiers et répartition |  |
| batch rename | Renommer en lot et exporter en ZIP |  |
| duplicate files | Rechercher les fichiers identiques |  |
| file compare | Comparer deux fichiers |  |
| folder inspector | Inventaire d’un dossier |  |
| zip browser | Parcourir une archive ZIP |  |
| encrypt file | Chiffrer un fichier (OpenPGP) |  |
| decrypt file | Déchiffrer un fichier (OpenPGP) |  |

## Calculs et utilitaires

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| scientific calculator pro | Calculatrice graphique | Deux fonctions, lecture ponctuelle et export PNG ou CSV. |
| length converter | Convertir · Longueur |  |
| weight converter | Convertir · Masse |  |
| temperature converter | Convertir · Température |  |
| speed converter | Convertir · Vitesse |  |
| area converter | Convertir · Surface |  |
| volume converter | Convertir · Volume |  |
| bytes converter | Convertir · Stockage |  |
| percentage calculator | Calculer un pourcentage |  |
| percentage change | Variation en pourcentage |  |
| ratio calculator | Simplifier un rapport |  |
| cagr calculator | Taux de croissance annuel composé · CAGR |  |
| loan calculator | Mensualité de prêt à taux fixe · EMI |  |
| emi calculator | Mensualité de prêt à taux fixe · EMI |  |
| discount calculator | Remise sur un prix |  |
| tip calculator | Pourboire |  |
| time calculator | Durée entre deux horaires |  |
| date difference | Écart entre deux dates |  |
| timezone converter | Convertir un fuseau horaire |  |
| resolution calculator | Résolution et mégapixels |  |
| scientific calculator | Calculatrice scientifique |  |
| simple interest | Intérêts simples |  |
| sip calculator | Versements mensuels cumulés · SIP |  |
| inflation calculator | Évolution des prix avec inflation |  |
| savings goal | Objectif d’épargne sans intérêts |  |
| rule of 72 | Règle de 72 · durée approximative de doublement |  |
| unit price | Prix unitaire |  |
| vat calculator | TVA · HT et TTC |  |
| average calculator | Moyenne arithmétique |  |
| weighted average | Moyenne pondérée |  |
| prime checker | Vérifier si un nombre est premier |  |
| gcd lcm | PGCD et PPCM |  |
| factorial calculator | Factorielle |  |
| exponent calculator | Puissance |  |
| logarithm calculator | Logarithme |  |
| modulo calculator | Modulo euclidien |  |
| quadratic solver | Équation du second degré · ax² + bx + c = 0 |  |
| fraction calculator | Calcul de fractions |  |
| split bill | Partage d’une addition |  |
| proportion calculator | Proportion et règle de trois |  |
| mortgage calculator | Emprunt immobilier à taux fixe |  |
| world clock | Horloge mondiale |  |
| wifi qr | QR code Wi-Fi |  |
| vcard qr | QR code de contact · vCard |  |
| qr scanner | Lire un QR code |  |
| barcode generator | Code-barres · CODE128 |  |
| ean barcode | Code-barres · EAN13 | EAN-8 également disponible. |
| upc barcode | Code-barres · UPC |  |
| week number | Semaine ISO |  |
| iso 8601 formatter | Horodatage Unix et ISO 8601 |  |
| relative time | Temps relatif |  |
| countdown timer | Minuteur et chronomètre | Sélectionner Compte à rebours. |
| duration calculator | Additionner des durées |  |
| working days | Jours ouvrés du lundi au vendredi |  |
| add days | Ajouter ou retrancher des jours |  |
| random number | Entier aléatoire |  |
| random color | Couleur aléatoire |  |
| random name | Générer des noms fictifs |  |
| random picker | Tirage au sort |  |
| dice roller | Lancer des dés |  |
| roman numerals | Chiffres romains |  |
| number to words | Écrire un nombre en lettres |  |
| amount in words | Montant en lettres |  |
| stopwatch | Minuteur et chronomètre |  |
| timer | Minuteur et chronomètre |  |
| pomodoro timer | Minuteur et chronomètre | Sélectionner Pomodoro. |
| bmi calculator | Indice de masse corporelle · IMC |  |
| calorie calculator | Besoins énergétiques quotidiens estimés | Estimation indicative pour adultes. Voir aussi Énergie d’un repas par portion et Énergie des macronutriments. |
| age calculator | Âge à une date donnée |  |
| fuel cost calculator | Coût d’un trajet |  |
| electricity cost calculator | Coût de consommation électrique |  |
| pace calculator | Allure et vitesse de course |  |
| tone generator | Générateur de tonalité |  |
| noise generator | Générateur de bruit |  |
| metronome | Métronome |  |

## Entreprise

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| salary calculator | Salaire · horaire, mensuel et annuel |  |
| roi calculator | Retour sur investissement · ROI |  |
| freelance rate calculator | Tarif journalier indépendant |  |
| quote generator | Devis en PDF |  |
| bill generator | Note de restaurant en PDF | Modèle de note de restaurant. |
| expense report | Note de frais en PDF |  |
| packing slip | Bon de livraison en PDF |  |
| profit margin | Marge brute et taux de marque |  |
| markup calculator | Majoration du coût · taux de marge |  |
| break even calculator | Seuil de rentabilité |  |
| revenue calculator | Chiffre d’affaires |  |
| commission calculator | Commission |  |
| roas calculator | Retour publicitaire · ROAS |  |
| conversion rate | Taux de conversion |  |
| ctr calculator | Taux de clics · CTR |  |
| cpm calculator | Coût par mille impressions · CPM |  |
| cpc calculator | Coût par clic · CPC |  |
| invoice hours | Facturation horaire |  |
| purchase order | Bon de commande en PDF |  |
| proforma invoice | Facture pro forma en PDF |  |
| credit note | Avoir en PDF |  |

## Réseaux sociaux

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| social image resizer | Format personnalisé | Formats de plateformes prédéfinis également disponibles. |
| instagram post image | Publication Instagram |  |
| instagram story image | Story Instagram |  |
| x post image | Publication X |  |
| x header image | Bannière X |  |
| linkedin post image | Publication LinkedIn |  |
| linkedin banner image | Bannière LinkedIn |  |
| youtube thumbnail image | Miniature YouTube |  |
| youtube banner image | Bannière YouTube |  |
| profile picture maker | Photo de profil |  |
| social character counter | Longueur de publication |  |
| caption formatter | Mettre en forme une légende |  |
| line break formatter | Adapter les sauts de ligne |  |
| hashtag formatter | Préparer des hashtags |  |
| thread splitter | Découper en publications |  |

## Sécurité et métadonnées

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| passphrase generator | Générer une phrase de passe |  |
| exif viewer | Lire les métadonnées EXIF et GPS |  |
| exif remover | Nettoyer les métadonnées EXIF |  |
| jwt inspect | Décoder et inspecter un JWT | Lecture des champs sans validation de la signature. |
| random hex | Générer des octets aléatoires |  |
| random base64 | Générer des octets aléatoires |  |
| pin generator | Tirer un code PIN |  |

## Audio et vidéo

| Repère | Outil dans RustPDF Studio | Précisions |
| --- | --- | --- |
| audio inspector | Inspecter un son |  |
| audio waveform | Forme d’onde audio |  |
| video inspector | Inspecter une vidéo |  |
| video frames | Extraire les images d’une vidéo en ZIP |  |
| video thumbnails | Planche de miniatures vidéo |  |
| video to gif | Vidéo vers GIF animé |  |
| audio spectrogram | Spectrogramme audio |  |
| extract audio | Extraire Audio d'une Vidéo |  |
| audio volume | Régler le volume audio |  |
| audio fade | Fondus audio |  |
| video crop | Recadrer, Pivoter & Vitesse Vidéo |  |
| video compress | Compresser Vidéo (GPU) |  |
| video resize | Redimensionner Vidéo |  |
| mute video | Supprimer Audio d'une Vidéo |  |
| gif maker media | Créer un GIF animé |  |
| screen recorder | Capturer écran, caméra ou micro | Autorisation de capture requise. |
| webcam recorder | Capturer écran, caméra ou micro | Autorisation de la caméra requise. |
| voice recorder | Capturer écran, caméra ou micro | Autorisation du microphone requise. |
| audio speed | Vitesse et hauteur audio |  |
| audio tempo | Changer le tempo sans modifier la hauteur | Extraits de 90 secondes au maximum. |
| audio pitch | Transposer la hauteur à durée constante | Extraits de 90 secondes au maximum. |
| reverse audio | Inverser le son |  |
| normalize audio | Normaliser le niveau de crête |  |
| remove silence | Retirer les silences aux extrémités |  |
| stereo to mono | Mixer en mono |  |
| audio converter | Convertir Audio |  |
| audio joiner | Fusionner Audio |  |
| frequency sweep | Balayage de fréquence |  |
| binaural beats | Battements binauraux |  |
| dtmf generator | Tonalités DTMF |  |
| video rotate | Recadrer, Pivoter & Vitesse Vidéo |  |
| video speed | Recadrer, Pivoter & Vitesse Vidéo |  |
| video converter | Convertir Vidéo |  |
