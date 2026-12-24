# Feuille de route (Roadmap) — RustPDF Studio

Cette feuille de route suit l’évolution modulaire de **RustPDF Studio** en priorisant la fiabilité locale, la sûreté mémoire, l’exécution hors ligne et la transparence des moteurs.

---

## v0.9.4 — Atelier local, compression PDF et moteurs Windows intégrés

[Guide de la version Windows](NOTES-0.9.4.md) · [Retrouver les 552 usages examinés](CORRESPONDANCES.md)

### Moteurs Windows x64 intégrés

- [x] Distribuer FFmpeg et FFprobe 9.1, Ghostscript 10.07.1, LibreOffice 26.8.4, Tectonic 0.17.0 et TinyTeX 2026.12.04 avec le MSI et le ZIP portable. Conserver Tesseract 5.4 et les modèles français, anglais et arabe dans l’exécutable.
- [x] Vérifier les archives par SHA-256 avant extraction, mutualiser chaque moteur pendant la session et libérer les dossiers à la fermeture normale.
- [x] Activer la compilation Tectonic sans téléchargement, indiquer les paquets inclus et préserver les chemins personnalisés.
- [x] Intégrer le profil sRGB à l’export PDF/A et contrôler la présence des métadonnées.
- [x] Compiler les 12 modèles avec Tectonic hors ligne et un article français avec pdfLaTeX et XeLaTeX. Utiliser EUR sur le modèle de facture pour éviter une dépendance à une police absente.
- [x] Tester les conversions DOCX, XLSX et PPTX avec le moteur allégé en contrôlant le texte et le nombre de pages des PDF.
- [ ] Valider le MSI sur une machine Windows vierge, mesurer le premier démarrage de LibreOffice sur disque lent et vérifier les exports avec veraPDF.
- [ ] Étendre les ressources TeX selon les projets rencontrés. Biber et Inkscape restent externes.
- [ ] Préparer les paquets macOS et Linux et vérifier les conditions de redistribution de chaque composant avant publication.

### Fonctions intégrées

- **Atelier local** — 508 entrées dans [12 familles](ATELIER.md), recherche par nom et usage, favoris, historique des 18 derniers outils et accès depuis la palette globale. Les 46 fiches natives restent disponibles. Le catalogue est produit à partir du code par `node scripts/studio-catalog.mjs`.
- **PDF numérisés** — redressement automatique des scans, repérage et retrait des pages visuellement blanches, OCR multipage avec couche de texte invisible et export TXT. Sur Windows x64, l’exécutable inclut Tesseract 5, sa police PDF et les modèles français, anglais et arabe. Les images, le PDF recherchable et le PDF vers Word utilisent le même moteur local.
- **Recherche documentaire** — détection statistique de la langue sur du texte ou par page PDF et recherche dans plusieurs documents avec export des extraits. Les requêtes ignorent la casse et les accents.
- **Protection et compression** — changement du mot de passe avec le mot de passe actuel, vérification du nombre de pages à la réouverture et correction du chargement des PDF protégés. Le bilan de compression et la cible utilisent tous deux des unités décimales.
- **Compression PDF** — quatre profils manuels et un mode avec objectif en octets. Jusqu’à cinq essais, dont un palier intermédiaire compact. Optimisation des flux Flate, retrait de l’enveloppe ASCII85 pour les images JPEG et Flate compatibles, déduplication avant rééchantillonnage et contrôle des dictionnaires de flux. Réouverture des résultats, contrôle du nombre de pages et écriture par fichier intermédiaire.
- **Bilan de compression** — comparaison avant/après de la page sélectionnée pour un seul PDF réduit. En lot, poids, moteur, respect de la limite et accès au dossier par fichier.
- **Lecture et édition PDF** — recherche dans le texte présent, zoom, présentation, capture PNG, texte sur la page, surlignage et stylo. Export d’une copie annotée. Champs de formulaire, imposition en livret, planches, pages paires ou impaires, marges et pièces jointes.
- **Éditeurs** — Markdown, HTML et CSS avec aperçu isolé, tableur CSV/TSV/JSON, dessin pixel par pixel. Les autres actions utilisent un formulaire commun avec import, aperçu, copie ou export selon le résultat.
- **Diagnostic PDF** — répartition du poids des flux, extraction des images JPEG intégrées, inventaire des annotations et comptage des mots par page. Deux outils retirent respectivement les annotations Watermark et les blocs Artifact explicitement marqués Watermark.
- **Images** — conversions, effets, montage modifiable au format `.calques.zip`, retouche au tampon et restauration des zones peintes au pinceau. Rotation, recadrage et compression par lot dans une archive ZIP.
- **Médias** — inspection, captures, miniatures vidéo, export de séquences GIF, ajustement du volume, du tempo et de la hauteur.
- **Développement** — éditeur JSON avec arborescence et recherche, comparaison Markdown avec sortie diff, console QuickJS isolée, client HTTP sur la machine locale, génération et conversion de requêtes sous forme de code, interprétation de User-Agent et exemples JWT.
- **Autres familles** — création de visuels, génération de documents et codes, calculs, texte, données, clés RSA et SSH, configuration TOTP de démonstration et gestion de fichiers.

### Compléments de la version 0.9.4

- **OCR automatique** — première lecture multilingue et seconde lecture ciblée si la page donne une indication suffisante. Le mode manuel permet de forcer une ou plusieurs langues.
- **Correction visuelle PDF** — sélection d’une ligne existante, texte, taille, couleur et fond personnalisés. Restauration d’une zone répétée sur les pages choisies, avec interpolation des bords, remplissage ou masque de couleur.
- **Restauration photo** — choix entre reconstruction par motifs et lissage. Réglage de la taille des motifs et de la distance de recherche, annulation et export PNG.
- **Calcul et design** — graphique de deux fonctions, tableau CSV et image PNG, textures de bruit CSS et conversion PNG vers CSS. Estimation de l’énergie par portion et de la dépense journalière avec un facteur d’activité ajustable.
- **JSON** — sélection par clés, indices positifs ou négatifs, jokers et descente récursive.

### Limites connues et suites à planifier

- Les entrées mesurent les écrans du catalogue. Certaines fonctions sont regroupées et les registres se recoupent. La parité outil par outil reste à vérifier. Les filigranes PDF sans balise ou fusionnés dans les pixels restent hors de portée du retrait automatique. Il faut sélectionner la zone à corriger. Les motifs complexes exigent des pixels voisins exploitables. Les corrections visuelles PDF recouvrent le contenu original et ne suppriment aucune donnée confidentielle.
- Le client HTTP cible uniquement un service sur `127.0.0.1`, sans proxy ni suivi des redirections. La console exécute du JavaScript synchrone sans accès au navigateur, à Tauri, au réseau ni aux fichiers.
- L’annotation ajoute une image transparente à la copie. Le texte d’origine reste disponible. L’outil de censure dédié reste nécessaire pour retirer des informations. Vérifier les pages très claires avant leur suppression. Les scans nécessitent un passage OCR avant recherche.
- La traduction anglaise et arabe de tous les nouveaux formulaires, les essais de capture sur périphériques réels et la validation systématique des codecs par plateforme restent à faire.
- L’OCR embarqué cible Windows x64. Les autres plateformes conservent le moteur système. Les textes courts ou mixtes gardent la reconnaissance multilingue lorsque le résultat est incertain. Une ligne arabe isolée en très grands caractères a produit un résultat vide lors des essais. Étendre les tests aux tailles extrêmes et aux écritures mixtes.
- Le sélecteur JSONPath ne gère pas les filtres ni les tranches. Les courbes échantillonnées peuvent omettre des discontinuités. Les JWT et le TOTP restent des exemples de développement.

### Prochaines validations

Les contrôles locaux couvrent le chargement du moteur embarqué sans le chemin du Tesseract système, l’OCR image, le PDF avec texte invisible et le PDF vers Word. Le scénario de trois pages vérifie le rendu de la copie et l’absence de double indexation lors d’un second passage.

- Compléter le [tableau de correspondance](CORRESPONDANCES.md) par des scénarios de validation pour les usages regroupés. Vérifier en priorité la fidélité des conversions bureautiques, les limites du calcul scientifique et les retouches sur fonds complexes.
- Étendre les [cinq essais de compression](NOTES-0.9.4.md) à des scans réels, aux profils colorimétriques et aux formulaires complexes. Mesurer la mémoire et le temps par profil.
- Ajouter des essais de bout en bout avec les boîtes de dialogue natives, dont le remplacement explicite, l’annulation et les noms de fichiers en double.
- Ajouter une vérification automatique de l’accessibilité clavier et des dispositions droite à gauche sur les nouveaux écrans.

---

## Historique et étapes prévues

## v0.1.0 — Socle complet & Suite multi-domaines *(Accompli)*
- **Fondation Tauri 2 + Svelte 5 + SQLite** : démarrage rapide sans chargement des moteurs lourds, registre de modules paresseux (`ModuleRegistry` + `import()` Vite), file de tâches bornée (`Semaphore` + `CancelToken`), thème sombre *Darkroom Precision Studio* & thème clair *Archival Paper*, palette globale `Ctrl+K`.
- **PDF natif Rust (`lopdf` + `hayro`)** : fusion, division/extraction, réorganisation/suppression/rotation/rognage, compression FlateDecode + purge d'objets, filigrane/numéros/tampons image, métadonnées, export texte/Markdown/HTML, extraction d'images, PDF → Images (`hayro`), Images → PDF.
- **Images (`image`)** : compression, conversion PNG/JPEG/WebP/BMP/TIFF, redimensionnement Lanczos3, recadrage, rotation/miroir, filtres, luminosité/contraste/saturation/netteté, collages en grille, détourage chromatique local, OCR Tesseract paresseux.
- **Projets & Sauvegardes** : CRUD SQLite WAL, sauvegarde automatique, historique des versions + restauration, pièces jointes dédupliquées sur disque par empreinte SHA-256.
- **Audio & Vidéo (`FFmpeg` / `FFprobe`)** : inspection codecs, conversion, découpe, fusion, normalisation `loudnorm`, compression CRF, extraction frames, GIF 2 passes avec palette.
- **Office** : `CSV ↔ PDF` et `Markdown/Texte → PDF` natifs Rust, `PDF → DOCX` multi-modes (OOXML texte natif, fidélité visuelle `hayro`, OCR Tesseract, LibreOffice Headless), `PDF → PDF/A-2b` via Ghostscript.
- **LaTeX Studio** : éditeur CodeMirror 6 (`stex`), 12 modèles complets, aperçu structuré live + aperçu PDF compilé, compilation isolée (`-no-shell-escape`, `openin_any=p`) via Tectonic/MiKTeX/TeX Live.
- **Sécurité & Packaging** : anti path-traversal, anti ZIP-Slip, permissions Tauri minimales, installateurs Windows `.msi` et NSIS `-setup.exe`.

---

## v0.2.0 — Ergonomie Visuelle & Flux Bureau *(Implémenté)*
- **Grille de vignettes PDF interactives** dans *Réorganiser, Pivoter & Rogner* : rendu paresseux des pages via `hayro` avec rotation visuelle en direct.
- **Ouverture directe dans l’Explorateur** (`reveal_in_explorer`) : bouton natif sécurisé (sans shell) depuis les résultats PDF et l’historique des tâches.
- **Traduction dynamique FR / EN** : prise en charge réelle du paramètre `language` sur la navigation, la barre d’état et le tableau de bord.
- **Routage unifié** : accès direct à *Mes Projets* depuis la palette `Ctrl+K` et le catalogue.

---

## v0.3.0 — Sécurité PDF, Aperçu avant validation & Médias illimités *(Accompli)*
- **Protection & Déverrouillage PDF (`pdf.security`)** : chiffrement AES-128 natif (`lopdf` `V4` / `Aes128CryptFilter`) par mot de passe utilisateur/propriétaire, et déverrouillage de PDF protégés.
- **Audio / Vidéo sans limite de taille** : levée du plafond de validation sur les commandes `FFmpeg` / `FFprobe` pour traiter des vidéos multi-Go, et prise en charge de `0 = illimité` dans *Paramètres > Performance*.
- **Aperçu estimé avant validation** : estimation en temps réel des dimensions, pages/frames et fourchette de poids de sortie avant exécution dans les ateliers PDF, Images, Médias et Office.
- **Remplacement direct sécurisé** : interrupteur booléen (`Remplacer le fichier d’origine directement`) écrivant d’abord dans un fichier temporaire validé avant de supprimer l’ancien fichier.

---

## v0.4.0 — Vidéo Ultra-Rapide, Traitement par Lots & Ergonomie Guidée *(Accompli)*
- **Compression Vidéo GPU / Multi-cœurs + Staging Zéro-Copie** : détection paresseuse des encodeurs matériels (`h264_nvenc`, `h264_amf`, `h264_qsv`) avec repli `libx264 -preset veryfast` / `ultrafast`, copie audio directe (`-c:a copy`), prise en charge `WebM VP9`, et `StagingFile` atomique dans le même dossier pour éviter toute double copie lente de gros fichiers.
- **Traitement par lots (`batch.queue`)** : file multi-fichiers unifiée pour compresser plusieurs PDF, images, vidéos ou pistes audio d'un coup avec rapport consolidé et remplacement direct optionnel.
- **Suivi en direct & Guides intégrés** : barre de progression temps réel (`ActiveJobProgress`) avec vitesse/Mo/annulation dans chaque atelier, permissions granulaires PDF AES-128 (`Impression` / `Copie`), guide d'accueil en 3 étapes, catalogue groupé par domaines et mode d'emploi détaillé par outil (`ToolGuideBanner`).

---

## v0.5.0 — Censure PDF réelle, Signature Manuscrite & Détourage Flood-Fill *(Accompli)*
- **Censure & Assainissement PDF (`pdf.redact`)** : réécriture directe des opérateurs de flux (`Tj` / `TJ` avec gestion du crénage) pour supprimer physiquement les chaînes sensibles + purge optionnelle des métadonnées, annotations (`/Annots`), formulaires et scripts (`/JS`, `/JavaScript`, `/OpenAction`, `/AA`).
- **Signature visuelle manuscrite (`pdf.sign`)** : pavé de tracé HTML5 temps réel, incrustation PNG + cartouche datée + empreinte d’intégrité SHA-256 du document source.
- **Détourage connecté par bords (`image.ocr`)** : algorithme BFS flood-fill depuis le périmètre pour préserver les zones claires internes du sujet.

---

## v0.6.0 — Studio Vidéo Multi-Vidéos Parallèle & Remplissage Groupé *(Accompli)*
- **Multi-vidéos simultané dans Studio Vidéo (`video_process_batch`)** : prise en charge de 1 à N vidéos en parallèle (`JoinSet` + `Semaphore` de 1 à 4 vidéos en même temps) pour **toutes** les opérations (Compression, Conversion, Découpe, GIF 2 passes, Extraction frames, Audio MP3, Résolution).
- **Remplissage synchronisé & personnalisation par vidéo** : option *« Tout remplir en même temps »* activée par défaut avec possibilité de personnaliser chaque vidéo (opération, plage début/durée, remplacement direct) et aperçu estimé agrégé.

---

## v0.7.0 — Cartes Séparées, Interfaces Ciblées & Accélération GPU NVENC/AMF/QSV *(Accompli)*
- **Catalogue entièrement séparé par action** : chaque outil Vidéo (7 cartes), Audio (4 cartes incluant *Effets Audio* volume/vitesse `atempo`/inversion `areverse`), Image (6 cartes), Office (4 cartes) et PDF (13 cartes) dispose de sa propre carte et ouvre un atelier épuré ne contenant que ses paramètres exacts + zone de dépôt moderne par glisser-déposer.
- **Accélération carte graphique complète (`media_gpu_info` + `-hwaccel auto`)** : détection et affichage en direct de la carte graphique (`NVIDIA RTX / NVENC H.264 & HEVC`, `AMD Radeon AMF`, `Intel QuickSync`), décodage matériel CUDA/QSV sur compression et redimensionnement, coupe vidéo instantanée sans perte (`-c copy`), et repli CPU automatique garanti.

---

## v0.7.1 — Anti-Alourdissement Vidéo, Test Réel 3s & Finition UI *(Accompli)*
- **Suppression du gonflement vidéo & zéro agrandissement involontaire** : lors d'une compression (`720p max`), une source plus petite (ex. `360p`) reste à sa résolution d'origine sans agrandissement, le CQ NVENC/AMF est calibré et un plafond `-maxrate` / `-bufsize` proportionnel au débit d'origine empêche la génération de fichiers plus lourds que l'original.
- **Protection remplacement & alerte d'alourdissement** : sécurité anti-alourdissement activée par défaut lorsque « Remplacer l'original » est coché (l'original est conservé intact si la sortie dépasse sa taille), et bannière de résultat avertissant explicitement si un fichier a grossi (`+X%`) ou rétréci (`-X%`).
- **Détail de rendu réel & Test 3 secondes (`video_preview_compress`)** : remplacement de l'estimation floue par l'affichage du débit source, du plafond bitrate FFmpeg et d'un bouton **« Tester un extrait réel (3s) »** mesurant le poids, la résolution et l'encodeur exacts sur 3 secondes avant validation.
- **Corrections visuelles & chemins Windows** : alignement propre des grilles `.opt-grid` (`align-items: end`), libellés `<select>` raccourcis sans troncature et suppression du préfixe `\\?\` (`clean_display_path`) dans les chemins affichés.

---

## v0.7.2 — Détection Terminal, Installateur Intégré, Traitements Étendus & Canal Nightly *(Accompli)*
- **Paramètres → Détection automatique Terminal (`where` / `which`)** : bouton dédiée qui interroge le terminal système et les répertoires standards pour localiser automatiquement FFmpeg, LibreOffice, Tectonic, MiKTeX, Tesseract et Ghostscript (ou indique explicitement leur absence), et pré-remplit leurs chemins personnalisés.
- **Diagnostic → Installation & Mises à jour directes des moteurs** : boutons **« Installer »** et **« Mettre à jour »** directement depuis l’application (`winget` / `scoop` / `cargo`), détection de versions/mises à jour disponibles (`winget list --upgrade-available`), et priorité absolue aux moteurs **100 % natifs Rust** (`csv_to_pdf`, `md_to_pdf`, `docx_to_pdf_native`, `pdf_to_docx`, `pdf.compare`, Suite PDF & Images) afin d’utiliser le strict minimum de dépendances externes.
- **Nouveaux traitements maximum** :
  - **Vidéo & Audio** : `video.merge` (fusion multi-vidéos flux direct / GPU unifié), `video.mute` (retrait audio instantané `-c:v copy -an`), `video.enhance` (désentrelacement `yadif`, débruitage + normalisation EBU R128), `video.subtitles` (extraction SRT/VTT), fondus `afade` et normalisation EBU R128 dans Effets Audio.
  - **PDF Natif Rust** : `pdf.compare` (comparaison texte + visuelle pixel par pixel page par page sans outil externe).
  - **Traitement par lots étendu (14 modes)** : Vidéo (Compression GPU, Mute, Améliorer, Extract Audio), Audio (Conversion + EBU R128), PDF (Compression, Filigrane/Numéros, Chiffrement AES-128, Export Texte), Images (Conversion, Redim/Rotation, Filtres photo, Détourage PNG), Office → PDF.
- **Mises à jour automatiques Stable & Nightly (`updater` + GitHub Actions)** : vérification des releases GitHub selon le canal choisi (*Stable* ou *Nightly*), notification dans la barre d’état, téléchargement et lancement direct de l’installateur depuis l’application, et workflows CI + Release + Nightly prêts sur GitHub (`MohamedDaboub/rustpdf-studio`).

---

## v0.8.0 — Compression Calibrée, Comparateur Visuel Avant/Après, Éditeur Vidéo & Dézippage Économe SSD *(Accompli)*
- **Compression Vidéo Avancée (`video.compress`)** : profils de compression rapides (*Léger* CRF 21, *Équilibré* CRF 26, *Fort* CRF 31 + audio AAC 96k, ou *Personnalisé*) et **Poids cible max en Mo** (`targetSizeMb`) calculant automatiquement `-b:v`, `-maxrate` et `-bufsize` FFmpeg pour respecter la taille voulue sans jamais sur-alourdir.
- **Éditeur Vidéo complet (`video.edit`)** : recadrage de ratio (`16:9`, `9:16` Vertical Shorts/Reels, `1:1` Carré, `4:3`), rotation (`0°`/`90°`/`180°`/`270°`), miroir horizontal/vertical et vitesse de lecture (`0.5×` à `2.0×` via `setpts` + `atempo`) accélérés GPU/CPU.
- **Affichage Delta & Comparateur Visuel Avant / Après (`SizeDeltaBanner` & `BeforeAfterSlider`)** :
  - Bannière directe de gain ou d'alerte (`50.0 Mo  ───►  20.0 Mo` · `-30.0 Mo (-60%)`) sur les ateliers Vidéo, Image, PDF Compress et Traitement par lots.
  - Curseur interactif glissant et vue côte à côte **Avant / Après** sur images réelles (via `image_preview_compare`) et sur extraits vidéo 3s (frames avant/après de `video_preview_compress`).
- **Dézippeur Économe SSD + Suppression Auto (`storage.zip_extract` — 100 % Natif Rust)** :
  - Conçu pour les volumes SSD à faible espace disponible : lecture du répertoire central, extraction en ordre décroissant de `header_start`, **troncature progressive du `.zip` sur disque (`File::set_len`)** au fil de la libération d'espace et suppression finale automatique de l'archive source, avec protection anti ZIP-Slip et anti-liens symboliques.

---

## v0.8.1 — Modes Prédéfinis Globaux, Page Matériel PC, Tous Encodeurs GPU/CPU, Instance Unique & Gestion MSI *(Accompli)*
- **Instance unique (`tauri-plugin-single-instance`)** : empêche le lancement en double de RustPDF Studio et focalise automatiquement la fenêtre existante.
- **Modes de compression prédéfinis en 1 clic (`PresetChips`) sur toutes les fonctions** :
  - **Vidéo (`video.compress`)** : *Équilibré*, *Discord/Web < 25 Mo*, *Ultra-Compact H.265*, *AV1 Nouvelle Génération*, *Mobile 480p*, *Archive HD*.
  - **Audio (`audio.convert`)** : *Équilibré MP3 192k*, *Voix/Podcast 96k*, *Opus 112k*, *MP3 320k*, *FLAC Sans perte*.
  - **Images (`image.*`)** : *WebP Ultra-Léger 72%*, *WebP Équilibré 85%*, *JPEG Universel 82%*, *Archive HD 94%*, *PNG Sans perte*.
  - **PDF (`pdf.compress`)** : 3 niveaux backends (`light`, `balanced`, `strong` avec purge métadonnées/vignettes) + presets dans **Traitement par lots**.
- **Tous les encodeurs GPU & CPU vidéo** : NVIDIA NVENC (`h264_nvenc`, `hevc_nvenc`, `av1_nvenc`), AMD AMF (`h264_amf`, `hevc_amf`, `av1_amf`), Intel QSV (`h264_qsv`, `hevc_qsv`, `av1_qsv`), Apple VideoToolbox, CPU (`libx264`, `libx265`, `libsvtav1`, `libvpx-vp9`) + presets de vitesse complets (`ultrafast` → `slow`).
- **Page dédiée « Système & Matériel PC » (`SystemView`)** : inventaire complet Processeur (cœurs/threads/fréquence/%), Carte(s) graphique(s) (VRAM, pilote, température, encodeurs actifs), Carte mère & BIOS, RAM & barrettes DIMM, Disques SSD/HDD avec alerte espace faible, et copie presse-papier.
- **Installation/Mise à niveau système des moteurs + Gestion MSI/EXE complète** : mise à jour système complète (`--force` + rafraîchissement du `PATH` Registre Windows + invalidation cache GPU), support `msiexec /i` lors des mises à jour MSI in-place, sélection `.msi` / `.exe`, et **désinstallation intégrée** (`msiexec /x {ProductCode}` ou NSIS).

---

## v0.8.1.1 — Télémétrie PC Live, Mise à jour Auto-Relance, Compression PDF Images Avancée, Purge Historique & Finition Rédactionnelle *(Accompli)*
- **Page « Système & Matériel PC » en temps réel (1,5s)** : actualisation automatique continue sans scintillement (télémétrie CPU %, RAM utilisée/libre, température GPU et disques via `System` persistant + cache CIM/WMI matériel statique) avec contrôle Marche/Pause en direct.
- **Mise à jour fluide en 1 clic avec installation automatique & relance (`updater`)** : détection 4 segments (`0.8.1.1`), téléchargement puis exécution automatique en mode passif (`msiexec /i ... /passive /norestart` sur MSI, `/S` sur NSIS) après fermeture propre de l’instance et redémarrage automatique de l’application mise à jour sans désinstallation manuelle préalable.
- **Compression PDF haute efficacité sur images embarquées (`compress_pdf_with_level`)** : décodage natif Rust des flux `/DCTDecode` et `/FlateDecode` (incluant prédicteurs PNG `10..=15` et préservation d'alignement `/SMask`), rééchantillonnage adaptatif et réencodage JPEG calibré par profil (`light`, `balanced`, `strong`) pour réduire massivement le poids des PDF riches en images (gains typiques de 50 % à 80 % sur documents scannés/illustrés).
- **Historique & Tâches modulaires (`HistoryView`)** : suppression unitaire, sélection multiple par cases à cocher, purge des tâches terminées/échouées, vidage complet de l’historique et gestion des fichiers récents SQLite.
- **Rédaction technique normalisée** : harmonisation professionnelle des descriptions et guides dans l’ensemble de l’application.

---

## v0.8.2 — Correctif Détection Hotfix, Suppression Builds Nightly & Fiabilisation Mise à jour *(Accompli)*
- **Détection des mises à jour mineures & correctifs** : comparaison sémantique 4 segments (`0.8.1 < 0.8.1.1 < 0.8.2`) et possibilité de réinstaller directement la dernière release publiée depuis Paramètres ou Matériel PC.
- **Suppression des builds Nightly automatiques** : retrait du déclencheur quotidien `schedule` et des pré-versions Nightly sur GitHub ; les releases sont uniquement publiées à la demande lors d'une nouvelle version.

---

## v0.8.3 — Mise à jour Automatique Native (`--finish-update`) & Vérification SHA-256 *(Accompli)*
- **Architecture inspirée de `craft-launcher`** : suppression du programme d’installation NSIS interactif (« *Already Installed / Uninstall before installing* ») au profit de deux paquets propres : **Windows Installer (`.msi`)** et **Archive Portable autonome (`-windows-x64-portable.zip`)** accompagnés d’un fichier **`SHA256SUMS.txt`**.
- **Assistant natif Rust de mise à jour (`try_run_update_helper`)** :
  - Lors d’une mise à jour, l’application télécharge l’artéfact officiel depuis GitHub Releases, vérifie son empreinte **SHA-256**, copie l’exécutable courant en assistant isolé, ferme l’instance active, applique la mise à jour (remplacement binaire atomique sur archive portable ou `msiexec` silencieux/passif avec préservation du contexte `ALLUSERS` sur MSI), puis relance automatiquement l’application mise à jour.

---

## v0.9.0 — Convertisseur Universel PDF Bidirectionnel (Tout ↔ PDF, 100 % Natif Rust) *(Accompli)*
- **Nouvel atelier unifié « Convertisseur Universel PDF (`pdf.convert`) »** : point d’entrée complet regroupant **17 cibles `PDF → Formats`** et **13 sources `Formats → PDF`** avec sélection visuelle par catégories, aperçu PDF en direct, choix DPI / format de page / moteur et remplacement direct optionnel.
- **Images & Vecteur (`hayro` + `image` + `lopdf`)** :
  - `PDF → JPEG, PNG, WebP, TIFF, BMP, SVG` à DPI configurables (96 à 300 DPI).
  - `JPEG, PNG, WebP, TIFF, BMP → PDF` avec transcodage sécurisé automatique vers XObject PDF.
- **Bureautique, Web, Ebook & Données 100 % natifs Rust (zéro LibreOffice requis)** :
  - `PDF → Excel (.xlsx)` avec détection intelligente des colonnes, `PDF → PowerPoint (.pptx)` 16:9 haute fidélité page par page, `PDF → Word (.docx)` (texte / visuel / OCR), `PDF → EPUB (.epub)`, `PDF → HTML / Markdown / TXT / JSON / RTF / CSV` et `PDF → PDF/A-2b`.
  - `Word (.docx/.doc/.odt)`, `Excel (.xlsx/.ods/.xls)`, `PowerPoint (.pptx/.odp/.ppt)`, `HTML (.html/.htm)`, `EPUB (.epub)`, `RTF (.rtf)`, `JSON/XML/Log`, `Markdown/TXT` et `CSV → PDF` avec encodage WinAnsi fidèle des accents français.
- **Compression & Audit PDF avancés (inspirés de `storytold/pdfcraft`)** :
  - **Optimiseur `pdf.compress` multi-niveaux (`Léger`, `Équilibré`, `Fort`, `Ultra Mobile`)** : mesure de la résolution réelle d’affichage (`cm ... Do`) par image, rééchantillonnage bicubique `Catmull-Rom`, détection auto niveaux de gris & compaction monochrome 1-bit FlateDecode, déduplication SHA-256 des images/polices identiques, purge des `/XObject` inutilisés et garde-fou strict anti-gonflement.
  - **Audit d’espace PDF (`pdf_audit_space`)** : graphique de répartition par catégorie (`Images`, `Polices`, `Contenu`, `Métadonnées`, `Annotations`) dans *Compresser PDF*.
  - **Audit de censures factices (`pdf_audit_redactions`)** : détection des rectangles opaques noirs/blancs ou marques `/Redact` posés au-dessus d’un texte resté extractible dans *Censure & Assainissement*.
- **Correctif fiabilité mise à jour automatique (`--finish-update`)** : suppression de `DETACHED_PROCESS`, CWD isolé dans `update-helper`, élévation UAC `ShellExecute` pour les MSI Per-Machine (`ALLUSERS=1`), journal `update-helper.log` et `msi-install.log`, et relance GUI garantie après installation.

---

## v0.9.3.3 — Persistance Langue/Thème Live, Sélecteur RTL/LTR & Contrastes Améliorés *(Accompli)*
- **Persistance immédiate Thème, Langue & Direction (`updateAppearance`)** : changer *Thème*, *Langue* (`FR` / `EN` / `AR`) ou *Direction d’affichage* (`Auto` / `LTR` / `RTL`) applique le changement instantanément **et** l’enregistre immédiatement dans SQLite + `localStorage` sans recharger les diagnostics ni perdre la sélection en changeant de page.
- **Sélecteur RTL / LTR explicite pour l’Arabe** : choix libre entre *Auto (RTL en Arabe)*, *Gauche → Droite (LTR)* et *Droite → Gauche (RTL)* ; `JobDrawer` utilise `inset-inline-end` pour s’adapter au sens d’affichage.
- **Thème clair affiné & i18n étendu** : palette claire à plus fort contraste (`tokens.css`), traduction de `JobDrawer` et `CommandPalette`, et optimisation du chargement de `SettingsView`.

---

## v0.9.5 — Workflows Automatisés & Dossiers Surveillés *(Pré-v1.0)*
- **Pipelines personnalisés** (ex. *Compresser PDF → Ajouter Filigrane → Protéger AES-128* en 1 clic).
- **Dossiers surveillés (Watch Folders)** : traitement automatique des fichiers déposés dans un dossier local.

## v0.9.6 — Sous-titres IA Hors-Ligne (Whisper local) & Timeline Vidéo *(Pré-v1.0)*
- Génération locale de sous-titres `.srt` / `.vtt` sans cloud via moteur Whisper quantifié optionnel.
- Éditeur visuel simple de coupe/chapitrage vidéo multi-segments avec prévisualisation image par image.

## v0.9.7 — Signature Cryptographique PAdES / X.509 & Édition AcroForm *(Pré-v1.0)*
- Support des certificats `.p12`/`.pfx` pour signature cryptographique vérifiable (PAdES).
- Création visuelle de champs AcroForm, édition avancée et annotations vectorielles modifiables. La 0.9.4 permet déjà le remplissage de champs courants et leur aplatissement.

## v0.9.8 — Optimisation Mémoire, Démarrage Instantané & Benchmarks *(Pré-v1.0)*
- Profils d’utilisation basse RAM pour PC anciens (2015–2017) et cache persistant des miniatures.
- Outil intégré de benchmark PDF / Vidéo / Compression pour comparer les moteurs GPU vs CPU.

---

## v0.9.3.2 — Taille & Désinstallation Moteurs, Drag Ghost Portail, Aperçu MP4, Drag&Drop Universel & i18n Étendu *(Accompli)*
- **Moteurs externes détectés (`SettingsView` + `config/mod.rs`)** : mesure de l’espace disque occupé en **Mo / Go** (compatible Scoop `apps/<pkg>/current`, Winget, dossiers `bin/`) et **désinstallation** (`scoop` / `winget` / `cargo`) avec confirmation **Oui / Non** et estimation de l’espace libéré.
- **Correctif badge flottant Drag & Drop (`VisualOrderOrganizer` + `FilePickerList`)** : montage en portail directement sur `document.body` (`transform: translate(-50%, -125%)`) pour éliminer le décalage causé par les animations `transform` parentes — le badge suit désormais la souris au pixel près.
- **Drag & Drop universel + Aperçu vidéo MP4** : glisser-déposer et réorganisation par clic maintenu sur **tous les outils** (incluant **MP3 / Audio** avec extensions étendues `wma`/`aiff`/`flv`/`wmv`/`ts`), et **vraies miniatures d’image vidéo** (`media_video_thumbnail` via FFmpeg pipe stdout) dans `VisualOrderOrganizer` et `MediaWorkbench`.
- **i18n FR / EN / AR (RTL) étendu** : dictionnaire enrichi (`100+` clés + `trCategory`) branché dans `Dashboard`, `ToolsCatalog`, `ToolCard`, `SettingsView`, `SystemView`, `FilePickerList`, `VisualOrderOrganizer`, `Sidebar`, `TopBar` et `StatusBar`.

---

## v0.9.3.1 — Compression PDF iLovePDF Réelle (fix `\\?\`), Drag&Drop Pointeur, Langue Live FR/EN/AR, LaTeX Install/Aperçus & Audio Pro *(Accompli)*
- **Correctif majeur Compression PDF (`64 Mo → ultra-léger`)** : suppression du préfixe Windows `\\?\` qui faisait échouer silencieusement Ghostscript (`/undefinedfilename`), ajout de `-dPassThroughJPEGImages=false`, seuils `-dColorImageDownsampleThreshold=1.0`, `-dColorImageFilter=/DCTEncode`, et profils calibrés (`extreme` 72 DPI Q38, `recommended` 120 DPI Q55, `low` 200 DPI Q80).
- **Changement de langue en direct FR / EN / AR (RTL)** : application instantanée dès la sélection dans *Paramètres* (`appStore.applyLanguage`) et traduction étendue dans *Catalogue*, *Accueil*, *Navigation* et *Paramètres*.
- **Dépôt GitHub aligné sur `MohamedDaboub/rustpdf-studio`**.
- **Réorganisation par glisser-déposer pointeur (`VisualOrderOrganizer`)** : clic maintenu → déplacement fluide de n’importe quelle carte vers n’importe quel index (compatible Tauri WebView2) avec indicateur flottant et surbrillance de la cible.
- **Bibliothèque LaTeX améliorée** : aperçus visuels SVG hors ligne du rendu de chaque famille de paquets + **installation et suppression** directe des paquets (`mpm` MiKTeX / `tlmgr` TeX Live) avec **boîte de confirmation Oui/Non et avertissement**.
- **Audio enrichi** : réduction de bruit (`afftdn`), clarté voix/podcast (`acompressor` + filtres), boost basses, suppression des silences (`silenceremove`) et mode Mono/Stéréo.
- **Moteurs externes détectés** : bouton *Mettre à jour* plus clair et bouton *Tout mettre à jour* dans *Paramètres*.

---

## v0.9.3 — Miniatures & Drag&Drop fiabilisés, FR/EN/AR (RTL), LaTeX Projets/Images & Bibliothèque (Mo) *(Accompli)*
- **Miniatures `VisualOrderOrganizer` corrigées & optimisées** : normalisation des chemins Windows (`\\?\` vs standard), chargement progressif par lots de 6, encodage JPEG q=80 (~5–10× plus léger et rapide sur 20+ photos) et tolérance aux images illisibles.
- **Glisser-déposer fiable** : réorganisation HTML5 (`dataTransfer`) compatible WebView2 + dépôt direct de fichiers depuis l’Explorateur Windows.
- **Traduction complète FR / EN / AR (RTL)** : support natif de l’Arabe (`dir="rtl"`, `border-inline-end`), Français et Anglais dans la navigation, la barre d’état, le tableau de bord et les paramètres.
- **Correction encodage FR & design Paramètres** : élimination complète des caractères mojibake (`Ã `, `Ã©`, etc.) dans `updater/mod.rs` et `commands/pdf.rs`, lecture/écriture UTF-8 sans BOM dans `scripts/hotfix.ps1`, et alignement parfait (`align-items: end`) dans *Performance, Sécurité & Sauvegardes*.
- **Dépôt GitHub migré vers `M-D-Dragon/rustpdf-studio`** partout dans le code, les paramètres par défaut, le remote `git` et les tests.
- **LaTeX Studio complet (façon Overleaf) & Bibliothèque de paquets (Mo)** :
  - Explorateur de projets LaTeX (`Mes Projets`), dossier **`images/`** par projet avec glisser-déposer, miniatures en direct, insertion 1-clic `\includegraphics[width=0.8\linewidth]{images/...}`, prévisualisation des images dans *Aperçu*, copie automatique dans `images/` à la compilation, et export du dossier complet (`main.tex` + `images/`).
  - Page **Bibliothèque LaTeX** (accessible dans *LaTeX Studio* et dans la section *LaTeX*) : 27 paquets essentiels classés par catégorie avec **poids en Mo/Ko**, statut `Installé` / `Catalogue` vérifié via `kpsewhich` / Tectonic, taille du cache local Tectonic et insertion `\usepackage{...}` en 1 clic.

---

## v0.9.2 — Correctif Compression PDF, Hero Accueil, Télémétrie PC Étendue & Mode Hotfix Rapide *(Accompli)*
- **Correctif `PdfWorkbench` ($effect `untrack`) & compression multi-PDF** : correction du ré-effacement réactif lors de la sélection d’un PDF dans *Compresser PDF* (le bouton *Valider et exécuter* s’active immédiatement et gère désormais 1 ou plusieurs PDF).
- **Hero Page d’Accueil rééquilibré** : barre de recherche pleine largeur non écrasée + rangée dédiée d’accès rapides.
- **Système & Matériel PC enrichi + Audit Compatibilité PC 2016+** : charge temps réel par thread CPU, caches L2/L3, fréquence max, Swap/mémoire virtuelle, format DIMM/SO-DIMM, Secure Boot / TPM / UEFI, batterie/secteur, charge & VRAM GPU en direct, taux d’affichage `Hz`, cartes réseau & trafic RX/TX, et bilan automatique de compatibilité (Windows 10/11 x64, CPU x86-64 SSE2 sans AVX2 requis, WebView2, repli CPU vidéo).
- **Mode Hotfix Rapide** : script `pnpm hotfix -- <version> [-FullMsi] [-Publish]`, workflow `.github/workflows/hotfix.yml` et support du **Patch Hotfix Rapide (`.zip`)** dans l’updater natif (avec élévation auto si installé dans `Program Files`).

---

## v0.9.1 — Compression PDF façon iLovePDF, Fusion & Assemblage Universel (1→10) *(Accompli)*
- **Compression PDF hybride façon iLovePDF (`compress_pdf_smart` + `save_pdf_modern`)** :
  - **3 profils clairs** : *Hyper-compression* (72 DPI + N&B 1-bit + purge totale), *Compression recommandée* par défaut (150 DPI + déduplication SHA-256 + flux `/ObjStm` PDF 1.5) et *Basse compression* (240 DPI haute fidélité).
  - **Moteur hybride sans gonflement** : combine l’optimiseur natif Rust (incluant décodage `DeviceCMYK` / `CalRGB` / `CalGray` et `/ObjStm`) avec Ghostscript (`-dPDFSETTINGS=/screen | /ebook | /printer`, sous-ensembles de polices et rééchantillonnage bicubique), puis sélectionne automatiquement le fichier valide le plus léger.
  - **Bilan circulaire `% ÉCONOMISÉS` & enchaînement rapide** : jauge SVG animée (*« Votre PDF est désormais XX% plus petit ! »*, poids Avant → Après, moteur retenu) et boutons **« Continuer avec ce PDF vers… »** (*Fusionner*, *Diviser*, *Filigrane*, *Protéger AES*, *Censurer*, *Convertir*).
- **Nouvel atelier « Fusion & Assemblage (`merge.studio`) »** : point unifié pour **Images → PDF**, **Fusion d’Images** (Verticale, Horizontale, Grille), **Fusion PDF**, **Fusion Vidéo** et **Fusion Audio** avec nom de fichier de sortie personnalisable.
- **Organiseur visuel interactif (`VisualOrderOrganizer`)** :
  - Miniatures haute netteté (`image_thumbnails` pour PNG/JPEG/WebP/TIFF/BMP et `pdf_preview_page` pour PDF), glisser-déposer direct, promotion en `Page 1` en 1 clic, rotation `+90°` par image et nom/titre personnalisé par page (`images_to_pdf_configured`).
  - **Tri naturel `1 → 10` (`Intl.Collator`)** automatique ou à la demande pour éviter le mélange `1, 10, 2`.
  - **Aperçu interactif de la 1ère Page** (et navigation Page 1..N) reproduisant en direct la feuille A4 / US Letter / Ajusté, les marges, les rotations, les titres et la disposition d’assemblage d’images avant exportation.

---

## v1.0.0 — Consolidation Multi-OS & Distribution *(Prévu)*
- **Tests E2E WebDriver Tauri** automatisés sur l’interface complète.
- **Packaging multi-plateforme** : `.dmg` (macOS Universal) et `.AppImage` / `.deb` (Linux) via CI reproductible.
- **Éditeur PDF interactif avancé** : annotations vectorielles, surlignage et édition de champs de formulaires AcroForm.
