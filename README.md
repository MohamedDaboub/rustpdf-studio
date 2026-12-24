# RustPDF Studio 0.9.4.1

**RustPDF Studio** est une suite professionnelle de traitement local de documents et médias, construite avec **Rust**, **Tauri 2**, **Svelte 5 (TypeScript)** et **SQLite**.

## Nouveautés de la version 0.9.4

[Notes de version et guide de prise en main](docs/NOTES-0.9.4.md)

Le [guide de correspondance](docs/CORRESPONDANCES.md) associe chaque usage examiné au nom de l’outil local correspondant et signale les limites repérées.

Dans **Tous les outils**, dépliez une famille de l’**Atelier local** ou saisissez le nom d’un outil dans la recherche. Le raccourci **Ctrl + K** ouvre aussi la recherche depuis les autres écrans. Le [catalogue](docs/ATELIER.md) recense 508 entrées dans 12 familles, en plus des 46 fiches du registre natif. Certains écrans regroupent plusieurs opérations et certains usages se recoupent entre les deux registres.

Pour les scans, commencez par **Redresser les scans PDF**, puis **Rendre un PDF recherchable (OCR)**. Sélectionnez les langues et enregistrez la copie avant d’utiliser **Rechercher dans plusieurs PDF**. Les éditions Windows x64 embarquent Tesseract 5 avec les modèles français, anglais et arabe. La sélection automatique par page est activée par défaut. La reconnaissance d’images et la conversion de scans vers Word utilisent aussi le moteur intégré.

- **Documents** — lecture et annotation PDF sur la page, présentation, extraction de pièces jointes, livret, planches, champs de formulaire, édition Markdown et HTML avec aperçu.
- **Tableaux et texte** — tableur CSV, TSV et JSON avec tri, filtres et export, analyse de données, nettoyage, conversions et formatage de code.
- **Création** — montage modifiable par calques, restauration au pinceau, retouche au tampon, traitement d’images en lot, dessin pixel par pixel, palettes et visuels sociaux.
- **Médias** — analyse de vidéos, planches de miniatures, exports GIF ou ZIP, modification du tempo et de la hauteur audio, spectrogrammes et captures avec autorisation.
- **Développement** — éditeur JSON, comparaison Markdown, console JavaScript isolée, génération de code HTTP hors ligne et création d’exemples JWT. Le client HTTP dédié permet de contacter un service sur le même ordinateur.
- **Fichiers et utilitaires** — création et inspection ZIP, comparaison, calculatrices, modèles de documents, QR codes et chiffrement OpenPGP local.

L’atelier mémorise les noms des outils récents et favoris sur l’appareil. Pensez à exporter vos résultats avant de changer d’outil. Les libellés de ces nouveaux écrans sont principalement en français. La [feuille de route](docs/ROADMAP.md) précise les limites de cette version.

### Compresser un PDF

1. Dans **PDF → Compresser PDF**, choisissez un ou plusieurs documents. Pour un fichier unique, sélectionnez dans l’aperçu la page dont vous souhaitez comparer la lisibilité.
2. Choisissez **Sans perte** pour éviter de réencoder les images, **Faible** pour privilégier les détails, **Moyenne** pour partager un document ou **Forte** pour privilégier le poids. Les trois derniers profils peuvent dégrader les images.
3. Pour respecter une limite de pièce jointe, cochez **Viser une taille par fichier** et entrez une valeur en Mo décimaux. Le moteur repart de l’original à chaque essai et s’arrête au premier profil qui atteint la cible. Si la cible reste hors d’atteinte, il garde le résultat valide le plus léger, original compris.
4. Cliquez sur **Valider et exécuter**. Une copie est proposée par défaut. La case de remplacement modifie le fichier source. En lot, consultez le bilan par document et ouvrez le dossier depuis la ligne correspondante.

Le moteur Rust est intégré. Le réglage automatique compare également Ghostscript lorsque ce moteur est disponible et adapté au document. Pour conserver les formulaires, annotations, pièces jointes et balises détectées, le mode automatique privilégie Rust. La compression refuse les PDF détectés comme chiffrés ou signés numériquement. Le contrôle du nombre de pages ne remplace pas la relecture du résultat.

---

## Principes directeurs

1. **100 % local & hors ligne** : aucun fichier utilisateur n’est envoyé sur un serveur distant ; toutes les polices (`@fontsource`), icônes (`lucide-svelte`) et scripts (CodeMirror 6) sont embarqués localement.
2. **Démarrage rapide & chargement paresseux** : ni FFmpeg, ni Tesseract, ni LibreOffice, ni les moteurs LaTeX ne sont initialisés au démarrage. Les vues Svelte et les moteurs backend sont chargés à la demande.
3. **File de tâches asynchrone bornée** : exécution parallèle limitée (`max_concurrent_jobs`), progression réelle via événements Tauri et annulation coopérative.
4. **Sécurité intégrée** : validation des chemins (anti path-traversal), extraction ZIP durcie (anti ZIP-Slip et quotas), exécution de binaires externes sans shell, dossiers temporaires RAII nettoyés automatiquement.

---

## Architecture du projet

```text
rustpdf-studio/
├── src-tauri/
│   ├── capabilities/default.json    # Permissions Tauri 2 minimales
│   ├── Cargo.toml
│   └── src/
│       ├── main.rs / lib.rs         # Bootstrap léger
│       ├── commands/                # Commandes Tauri par domaine (pdf, image, media, office, latex, projects)
│       ├── config/                  # Paramètres persistés & diagnostic système
│       ├── database/                # SQLite WAL (rusqlite bundled)
│       ├── errors/                  # AppError structuré -> { code, message, hint, recoverable }
│       ├── jobs/                    # JobManager borné + CancelToken + événements Tauri
│       ├── modules/                 # Registre central paresseux & moteurs métier
│       ├── security/                # PathValidator & safe_extract_zip
│       ├── services/                # AppState partagé
│       └── storage/                 # TempWorkspace RAII & AssetStore SHA-256
├── src/
│   ├── app/registry.ts              # Registre de vues paresseuses (code-splitting Vite)
│   ├── components/                  # ToolCard, CommandPalette (Ctrl+K), FilePickerList, JobDrawer, ToastHost
│   ├── layouts/                     # AppShell, TopBar, Sidebar, StatusBar
│   ├── modules/                     # Atelier local (studio), Home, ToolsCatalog, PDF, Image, Media, Office, LaTeX Studio, Projects, Settings, History
│   ├── services/tauri.ts            # Client IPC typé
│   ├── stores/app.svelte.ts         # État réactif Svelte 5
│   └── styles/                      # Design system Darkroom Precision Studio (thèmes sombre & clair)
├── docs/ATELIER.md
├── docs/ARCHITECTURE.md
├── docs/ROADMAP.md
└── README.md
```

---

## Moteurs & Dépendances

### Intégrés nativement en Rust (0 moteur externe requis)
- **PDF** : `lopdf` + `hayro` + `image` + `flate2` + `sha2` (**Convertisseur Universel Tout ↔ PDF** : `PDF ↔ JPEG/PNG/WebP/TIFF/BMP/SVG`, `PDF ↔ DOCX/XLSX/PPTX/EPUB/HTML/RTF/JSON/Markdown/CSV/TXT`, fusion, division, extraction, réorganisation/rotation/rognage sur vignettes, **compression hybride** avec quatre profils et taille cible, flux `/ObjStm` PDF 1.5, jauge `% ÉCONOMISÉS` et enchaînement rapide, filigrane/numéros/tampons, chiffrement AES-128, censure physique, signature manuscrite SHA-256, métadonnées, **comparaison texte + visuelle de 2 PDF**).
- **Images** : `image` (compression, conversion PNG/JPEG/WebP/BMP/TIFF, fusion verticale/horizontale/grille avec miniatures et rotation, redimensionnement Lanczos3, recadrage, rotation/miroir, filtres, luminosité/contraste/saturation/netteté, détourage chromatique BFS local).
- **Fusion & Assemblage (`merge.studio`)** : organiseur visuel par glisser-déposer avec tri naturel `1→10`, noms/titres par page, rotation individuelle et **aperçu en direct de la 1ère page** avant export PDF, Collage/Fusion d'Images, PDF, Vidéo ou Audio.
- **Office natif** : `CSV ↔ PDF`, `Markdown/TXT/HTML/EPUB/RTF/JSON ↔ PDF`, `DOCX ↔ PDF`, `XLSX/ODS ↔ PDF` et `PPTX/ODP ↔ PDF` 100 % natifs Rust (sans LibreOffice).
- **Traitement par lots (14 modes)** : compression/optimisation vidéo GPU, suppression audio, amélioration vidéo, audio normalisé EBU R128, PDF (compression, filigrane, chiffrement AES-128, export texte), Images (conversion, redim/rotation, filtres, détourage) et Office → PDF.
- **Stockage & Dézippeur Économe SSD (`storage.zip_extract`)** : extraction de fichiers `.zip` volumineux par troncature progressive sur disque (libère l’espace au fur et à mesure, pic proche de la taille extraite seule) + suppression automatique finale de l’archive.
- **Comparateur Avant / Après & Bilan de Poids** : curseur interactif avant/après sur Images et extraits Vidéo, et affichage direct du delta de poids (`50.0 Mo → 20.0 Mo | -30.0 Mo`).
- **Mises à jour intégrées** : détection et installation de nouvelles versions **Stable** et **Nightly** via GitHub Releases.
- **Base de données** : SQLite 3 (`rusqlite` `bundled`, mode WAL) avec stockage dédupliqué SHA-256 des pièces jointes sur disque.

### Moteurs inclus sous Windows x64

Extrayez **tout** le ZIP portable et conservez `engines` à côté de `rustpdf-studio.exe`. Le MSI déploie ce dossier automatiquement. WebView2 reste nécessaire pour l’interface. Aucun téléchargement de moteur ne fait partie du traitement par défaut.

| Moteur | Utilisation |
| --- | --- |
| FFmpeg et FFprobe 9.1 | Encodage, lecture des métadonnées et traitement audio et vidéo |
| Ghostscript 10.07.1 | Compression et export PDF/A avec profil sRGB |
| LibreOffice 26.8.4 | Conversion bureautique avec un profil temporaire distinct |
| Tectonic 0.17.0 | Compilation hors ligne avec une sélection de ressources TeX Live |
| TinyTeX 2026.12.04 | pdfLaTeX et XeLaTeX avec prise en charge du français |
| Tesseract 5.4 | OCR français, anglais et arabe sur images et PDF |

Les chemins personnalisés valides restent prioritaires. Videz les champs pour réactiver les moteurs fournis. La détection automatique privilégie les moteurs intégrés. Les autres systèmes utilisent les moteurs externes disponibles. Les variantes pdfLaTeX et XeLaTeX sont fournies par TinyTeX sous Windows x64. [Détails et limites](docs/NOTES-0.9.4.md).

---

## Commandes de développement, tests et packaging

```powershell
# Installer les dépendances avant Cargo pour embarquer les modèles OCR
pnpm install --allow-build esbuild

# Vérifications frontend (TypeScript + Svelte)
pnpm check
pnpm build

# Tests de l’atelier avec Node.js 24
node --test scripts/documents.test.mjs scripts/transform.test.mjs scripts/development.test.mjs
node scripts/test-calculators.mjs

# Parcours Chromium après pnpm build. Installer Chromium Playwright
# ou définir CHROMIUM_PATH vers un exécutable local compatible.
node scripts/test-studio.mjs
node scripts/test-compression-ui.mjs
node scripts/test-editor.mjs
node scripts/test-visual.mjs
node scripts/test-transform-browser.mjs
node scripts/test-pdf-extras.mjs
node scripts/test-media-studio.mjs
node scripts/test-layers.mjs
node scripts/test-additions.mjs
node scripts/test-json-studio.mjs
node scripts/test-deskew.mjs
node scripts/test-retouch.mjs
node scripts/test-graph.mjs
node scripts/test-pdf-restore.mjs
node --test scripts/supplements.test.mjs
# Le test Windows x64 utilise le moteur du dépôt sans installation système
node scripts/test-ocr.mjs

# Tests Rust
cargo test --manifest-path src-tauri/Cargo.toml --lib

# Tests Windows x64 des moteurs intégrés et des 12 modèles (Python 3.11+)
cargo test --manifest-path src-tauri/Cargo.toml --lib offline_windows_engines -- --ignored
python -X utf8 scripts/test-offline-templates.py

# Lancer l'application en développement
pnpm tauri dev

# Compiler l'application Windows (release)
pnpm tauri build --bundles msi

# Créer le ZIP portable et comparer le contenu des deux distributions
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$bundle = 'src-tauri/target/release/bundle'
./scripts/package-portable.ps1
./scripts/verify-windows.ps1 | Set-Content -Encoding ascii "$bundle/SHA256SUMS-$version.txt"
```
