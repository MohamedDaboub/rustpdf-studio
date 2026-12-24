# Architecture Technique — RustPDF Studio

## 1. Stratégie de stockage (SQLite + Disque SHA-256)

Afin d'éviter la saturation mémoire et la croissance incontrôlée de `rustpdf_studio.db`, les fichiers binaires volumineux (images, PDF joints aux projets LaTeX) ne sont **jamais** stockés en `BLOB` dans SQLite :

1. Lors de l'ajout d'une pièce jointe (`project_add_asset`), le fichier est lu par flux (tampons de 64 Ko) pour calculer son empreinte `SHA-256`.
2. Le binaire est stocké une seule fois dans `<app_data_dir>/assets/<2_premiers_hex>/<sha256>`.
3. SQLite (`project_assets`) ne conserve que `(project_id, filename, mime_type, sha256, size_bytes)`.
4. Lors de la suppression d'un projet ou d'une pièce jointe, le compteur de références sur `sha256` est vérifié et le fichier disque est purgé lorsqu'il atteint zéro.

## 2. Ajouter un nouvel outil modulaire

1. **Backend Rust** :
   - Implémenter la logique métier dans `src-tauri/src/modules/<domaine>/`.
   - Exposer une commande asynchrone dans `src-tauri/src/commands/<domaine>.rs` validant systématiquement les entrées via `PathValidator`.
   - Enregistrer la commande dans `tauri::generate_handler!` (`src-tauri/src/lib.rs`) et déclarer la fiche descriptive dans `catalog_descriptors()` (`src-tauri/src/modules/mod.rs`).
2. **Frontend Svelte** :
   - Ajouter la méthode typée dans `src/services/tauri.ts`.
   - Créer la vue dans `src/modules/<domaine>/` et l'associer via un import dynamique `() => import(...)` dans `src/app/registry.ts`.

## 3. Sécurité & Isolation

- **Chemins** : rejet des séquences `..`, octets nuls, chemins non réguliers et fichiers dépassant `max_file_size_mb`.
- **Archives ZIP** : `safe_extract_zip` rejette tout chemin absolu, préfixe lecteur Windows (`C:\`), composante `..`, et applique un plafond sur le nombre d'entrées et la taille totale décompressée.
- **Processus externes** : appel direct via `Command::new(binary).arg(...)` sans interpréteur shell ; `LaTeX` s'exécute dans un `TempWorkspace` RAII isolé avec `-no-shell-escape` et `openin_any=p`.

## 4. Atelier local depuis la version 0.9.4

Le catalogue TypeScript de `src/modules/studio/catalog.ts` regroupe les actions locales. La palette de commandes l’interroge avec la même recherche que la page de l’atelier. Les formulaires génériques utilisent le contrat `Action` de `types.ts`. Un traitement reçoit le texte, les valeurs et les objets `File`, puis renvoie du texte, un `Blob` ou les deux. Les éditeurs spécialisés sont chargés à la demande dans `Studio.svelte`.

`Runner.svelte` limite la sélection à 256 Mio et l’import de texte à 8 Mio. Les outils peuvent appliquer des limites plus basses. Le tableur accepte jusqu’à 256 colonnes et 300 000 cellules à l’import. Les images traitées sur canevas sont limitées à 24 millions de pixels. Les URL temporaires d’aperçu sont révoquées après usage. Les favoris et les accès récents conservent uniquement les noms des actions. Les modules natifs ont leur propre historique SQLite.

En mode bureau, `exportResult` transmet les octets à `export_studio_result`. Rust propose le nom du fichier et ouvre le dialogue de destination. L’écriture se fait dans un fichier intermédiaire du même dossier. En prévisualisation web, l’export utilise un téléchargement local. Les opérations du registre Rust nécessitent Tauri.

Les bibliothèques et les workers sont intégrés au build Vite. Aucun service distant ne traite les fichiers de l’atelier. L’installation de dépendances, les téléchargements de moteurs et les contrôles de mise à jour sont distincts et peuvent utiliser Internet. L’aperçu Markdown/HTML est filtré puis rendu dans une iframe isolée. Les expressions régulières saisies sont exécutées dans un worker avec délai maximal.

La console JavaScript crée un worker et un interpréteur QuickJS en WebAssembly pour chaque exécution. Le code saisi est évalué dans l’interpréteur, sans fonction d’accès au système hôte. Une limite de 16 Mio et une échéance de 1,5 seconde sont appliquées par l’interpréteur. Le worker est terminé au bout de 5 secondes au maximum. La génération de code HTTP et la conversion de commandes cURL manipulent uniquement des chaînes de caractères.

Les clés RSA sont générées avec Web Crypto via la bibliothèque `jose`. La clé privée PKCS#8 est protégée par OpenPGP avant création du ZIP. Les exemples JWT utilisent une paire éphémère. Le décodage d’un JWT ne vaut pas vérification de signature. Chaque démonstration TOTP génère un nouveau secret.

### Traitement des scans et des montages

Installez les paquets avec pnpm avant de compiler le backend. Les modèles OCR compressés français, anglais et arabe sont intégrés via `include_bytes!` dans `src-tauri/src/ocr_engine.rs`. PDF.js rend chaque page dans un canevas borné. Tesseract produit une page avec texte invisible, intégrée au PDF par pdf-lib. La copie reprend le repère et la rotation de la page. Le redressement est une opération distincte, qui transforme les flux de page en conservant le contenu vectoriel.

Sur Windows x64, `src-tauri/resources/ocr-win-x64.zip` est compilé dans l’exécutable. L’archive contient Tesseract 5.4.0.20240606, les bibliothèques nécessaires, la police PDF et les fichiers LICENSE et AUTHORS de la distribution. Le script `scripts/package-ocr.ps1` permet de préparer une nouvelle archive à partir de cette distribution Windows. L’archive est déjà fournie pour les compilations ordinaires. Le script `scripts/verify-embedded-ocr.mjs` contrôle son empreinte, sa présence dans le binaire et celle de chaque modèle.

Le moteur est décompressé au premier usage dans un répertoire temporaire propre au processus, partagé entre les opérations et nettoyé à la fermeture normale. Le processus enfant utilise uniquement son dossier dans PATH et le sous-répertoire tessdata pour les langues. Un chemin Tesseract explicite dans les paramètres garde la priorité pour utiliser une installation personnalisée.

Le mode automatique lit chaque page avec les trois modèles, puis affine la reconnaissance si le texte permet de privilégier une langue. Il conserve la première lecture si la seconde fournit moins de 85 % de la longueur initiale. La sélection manuelle évite cette seconde passe.

Les projets de calques stockent `montage.json` et les images PNG dans une archive locale. `layerProject.ts` vérifie les dimensions et le contenu avant de remplacer le montage. Le pinceau de restauration utilise un worker local. Le client HTTP emploie une adresse IPv4 de bouclage fixe et interdit proxy et redirections. Il accepte les méthodes GET, HEAD et POST JSON. Les réponses affichées sont limitées à 2 Mo de texte UTF-8.

## 5. Compression

La commande `pdf_compress` valide les chemins et transmet le profil, le moteur, la cible éventuelle en octets et le jeton d’annulation à `compress_to_target`. Chaque essai lit la source originale. Le mode cible parcourt les profils sans perte, impression, équilibré, compact et minimal. Il compare les tailles réelles. Deux résultats de même taille conservent la priorité du premier. L’annulation est vérifiée entre les essais et avant la publication du fichier. Elle peut donc attendre la fin d’un traitement en cours.

Le moteur Rust vérifie le contenu et le dictionnaire avant de fusionner deux flux identiques. Il évite de rééchantillonner les images masquées. Les flux Flate sont recompressés sans modifier les octets de prédiction. Le traitement peut conserver l’original si aucun candidat ne réduit sa taille. Le rapport Ghostscript ne reprend pas les compteurs d’un essai Rust écarté.

Le test facultatif de mesure utilise un PDF indiqué par la variable `STUDIO_PDF` et demande Ghostscript. Ses sorties sont temporaires.

```powershell
cargo test --manifest-path src-tauri/Cargo.toml --lib measure_compression -- --ignored --nocapture
```

## Distribution des moteurs sous Windows x64

Le fichier `src-tauri/resources/engines.json` est compilé dans le programme. Il fixe les versions, les tailles des segments et le SHA-256 de chaque archive complète. Les segments de 80 Mio au maximum utilisent le préfixe de cette empreinte dans leur nom. La configuration Tauri Windows les place dans `engines` près du programme. Le mode développement lit directement les ressources du dépôt.

La détection vérifie la présence et les tailles sans lancer les exécutables. Lors de la première demande, `src-tauri/src/engines.rs` reconstitue l’archive dans un dossier temporaire, vérifie son empreinte avant décompression et partage le résultat entre les opérations de la session. FFmpeg et FFprobe utilisent le même dossier de bibliothèques. Le programme libère les dossiers lors de la sortie normale. Tesseract reste dans l’exécutable avec ses modèles.

Les scripts PowerShell `package-ffmpeg`, `package-gs`, `package-office`, `package-latex` et `package-tinytex` préparent les archives intermédiaires. Leurs prérequis concernent uniquement la reconstruction des dépendances. Utiliser Python 3.11 ou ultérieur pour `python scripts/prepare-engines.py` après toute modification des archives. Mettre à jour les numéros de version dans le script et examiner les licences des distributions avant de les publier.

Le test `cargo test --manifest-path src-tauri/Cargo.toml --lib offline_windows_engines -- --ignored` couvre la résolution des exécutables, la compilation LaTeX et la conversion de texte en PDF puis en PDF/A. Le script `scripts/verify-windows.ps1` vérifie le contenu des distributions après création du ZIP portable. La mise à jour portable valide les segments avant remplacement de l’exécutable et conserve les versions précédentes. Prévoir un dossier accessible en écriture et de la place pour les deux versions.
