# RustPDF Studio 0.9.4

## Choisir une distribution Windows x64

- **Installateur MSI** — installe RustPDF Studio dans Windows et l’ajoute à la liste des applications.
- **Archive portable** — extrayez le ZIP en entier et gardez le dossier `engines` à côté du programme, puis ouvrez `rustpdf-studio.exe`. Cette édition utilise le dossier de données de l’application pour les préférences et l’historique.

Les deux éditions nécessitent un environnement WebView2 compatible. Elles utilisent le même identifiant d’application que la version précédente. Fermez l’ancienne version avant de lancer la nouvelle. Aucune publication en ligne n’est nécessaire pour les utiliser.

## Utiliser les moteurs hors ligne

Le ZIP et le MSI incluent FFmpeg et FFprobe pour les médias, Ghostscript pour les PDF, LibreOffice pour les documents et Tectonic pour LaTeX. Tesseract et les trois modèles OCR restent intégrés à l’exécutable.

Au premier traitement de chaque type, l’application vérifie et décompresse le moteur dans le dossier temporaire Windows. LibreOffice inclut les ressources de langue française, anglaise et arabe. Sa première ouverture peut prendre plusieurs minutes selon le disque. Prévoyez 3 Go libres pour les moteurs, en plus de la distribution, des documents et des fichiers de travail. La fermeture normale libère les dossiers des moteurs.

Dans **Paramètres**, laissez les chemins vides pour utiliser ces versions. Un chemin valide déjà enregistré reste prioritaire. Pour déplacer la version portable, copiez le dossier complet. Pour remplacer une ancienne édition portable, extrayez le nouveau ZIP dans un dossier vide.

Le mode automatique de LaTeX utilise Tectonic avec les ressources fournies et n'effectue aucun téléchargement. Certains projets exigent des polices ou des extensions supplémentaires, ou des programmes comme Biber et Inkscape. Pour changer de compilateur, choisissez pdfLaTeX ou XeLaTeX dans LaTeX Studio. Ces variantes utilisent la distribution locale TinyTeX. Les encodeurs vidéo matériels nécessitent un pilote compatible.

## Envoyer un PDF de moins de 2 Mo

Ouvrez **PDF → Compresser PDF**, ajoutez les documents et cochez **Viser une taille par fichier**. Choisissez **2 Mo**. Si le service impose une limite strictement inférieure, entrez par exemple **1,95** dans le champ de taille. Gardez le remplacement de l’original désactivé pour pouvoir vérifier les copies.

Le rapport indique si la cible est atteinte. Pour un lot, la cible s’applique séparément à chaque document. Pour un PDF réduit, le curseur avant/après compare la page sélectionnée dans l’aperçu. Vérifiez les petits caractères et les images avant de partager le résultat.

La limite et le bilan de compression utilisent des unités décimales (1 Mo = 1 000 000 octets). Près du seuil, fiez-vous à la mention **Cible atteinte** ou **Cible dépassée**, calculée sur la taille exacte avant arrondi.

| Profil | Usage conseillé | Images |
| --- | --- | --- |
| Sans perte | Conserver les détails | Aucun réencodage JPEG |
| Impression | Préparer un tirage | Résolution élevée |
| Équilibré | Diffuser un document | Compromis entre poids et lisibilité |
| Minimal | Réduire fortement le poids | Perte de détails possible |

Le mode cible essaie les profils dans cet ordre avec un palier compact supplémentaire avant Minimal. Un fichier contenant principalement du texte ou des images déjà optimisées peut très peu diminuer. Le mode sans perte conserve les données visuelles mais réécrit la structure du PDF. Il ne garantit pas une copie identique octet par octet.

## Préparer des scans pour la recherche

1. Utilisez **Redresser les scans PDF** sur les pages inclinées. L’outil détecte les lignes foncées sur fond clair jusqu’à environ 8° et ignore les pages annotées. Il réduit légèrement le contenu pour préserver les bords.
2. Lancez **Repérer les pages visuellement blanches** en mode analyse. Vérifiez la liste avant de demander une copie sans les pages détectées. Les inscriptions très pâles peuvent passer inaperçues.
3. Ouvrez **Rendre un PDF recherchable (OCR)** et sélectionnez les langues attendues. Les modèles français, anglais et arabe sont fournis. Sous Windows x64, Tesseract 5 et sa police `pdf.ttf` sont intégrés aux éditions MSI et portable. Le mode automatique démarre avec les trois langues. Décochez-le pour choisir vous-même les modèles. Chaque document est limité à 128 Mio. Par défaut, les pages contenant déjà du texte sont ignorées.
4. Enregistrez le PDF avec texte invisible ou exportez le TXT. Pour retrouver un passage, utilisez **Rechercher dans plusieurs PDF** avec les copies indexées. **Identifier les langues d’un PDF** estime la langue de chaque page à partir du texte disponible.

## Conserver et retoucher ses images

Dans **Éditeur de calques**, choisissez **Enregistrer le projet** pour garder les positions, l’ordre, la visibilité, les retouches et l’opacité. Utilisez **Ouvrir un projet** pour reprendre le travail. Le fichier `.calques.zip` contient aussi les calques masqués. Pour partager uniquement le rendu, exportez un PNG.

Dans **Effacer une zone par restauration**, peignez la partie à reconstruire. Choisissez **Texture locale** pour reproduire des motifs voisins ou **Lissage** pour un aplat ou un dégradé. Travaillez par petites zones. Vérifiez le résultat et annulez la dernière correction si nécessaire.

## Corriger une copie de PDF

**Modifier une ligne de texte PDF** permet de choisir une ligne sur la page ou de la retrouver dans la liste. Ajustez le texte, la taille et les couleurs, appliquez la correction puis exportez une copie. Les caractères non pris en charge par Helvetica et les lignes trop longues sont rendus en image.

**Restaurer une zone sur plusieurs pages PDF** permet de sélectionner un rectangle et de corriger la même zone sur les pages voulues. Vérifiez le résultat sur chaque mise en page. Les deux outils conservent le contenu initial sous la correction. Pour retirer des informations confidentielles, utilisez la censure dédiée et contrôlez le résultat.

## Autres parcours dans l’atelier

**Annoter une page.** Cherchez « Lire et présenter un PDF ». Choisissez un fichier puis utilisez **Analyser** pour rechercher du texte. Sélectionnez **Texte**, **Stylo** ou **Surligner** et intervenez directement sur la page. Exportez la copie annotée. Pour supprimer une information confidentielle, utilisez la censure dédiée et contrôlez le document obtenu.

**Préparer un tableau.** Ouvrez « Tableur CSV, TSV et JSON ». Importez un fichier avec en-têtes ou collez son contenu. Les cellules vides sont signalées. Triez les colonnes, retirez les doublons et filtrez les lignes avant d’exporter. Le filtre s’applique à l’ensemble du tableau, y compris les pages non visibles. L’export JSON représente les cellules par des chaînes de caractères.

**Réutiliser un outil.** Recherchez son nom avec **Ctrl + K**. Dans l’atelier, utilisez l’étoile pour le retrouver dans **Favoris**. Les noms des derniers outils ouverts restent dans **Récents** jusqu’à leur effacement ou leur remplacement par de nouveaux accès. L’atelier ne sauvegarde pas les travaux en cours quand vous changez d’écran.

**Retoucher une image.** Importez la photo de fond dans « Éditeur de calques », puis les autres images. Déplacez chaque élément et ajustez son échelle et son opacité. Le tampon de duplication permet une retouche manuelle. Le premier fichier définit le format de la composition. Le PNG exporté fusionne les calques.

**Comprendre le poids d’un PDF.** Lancez « Analyser le poids des flux PDF » avant de choisir un profil. Les images volumineuses peuvent bénéficier d’une réduction de résolution. Pour un document composé surtout de texte, commencez par le profil sans perte.

## Mesures de compression sur fichiers synthétiques

Le tableau indique les tailles en octets, pour une cible de 250 000 octets par document. Les mesures proviennent du moteur Rust local avec Ghostscript disponible en mode automatique.

| Document | Original | Sans perte | Résultat cible | Profil retenu |
| --- | ---: | ---: | ---: | --- |
| Texte répétitif, 12 pages | 56 426 | 6 401 | 6 401 | Rust, sans perte |
| Courte ligne de texte, 1 page | 1 341 | 896 | 896 | Rust, sans perte |
| Scan simulé de tableaux, 3 pages | 962 823 | 709 448 | 181 087 | Rust, minimal |
| Tableaux en images et titres en texte, 2 pages | 641 322 | 472 784 | 191 187 | Ghostscript, compact |
| Image bruitée partagée, 2 pages | 2 270 723 | 2 269 871 | 81 989 | Ghostscript, équilibré |

Pour les quatre premiers documents, les rendus PyMuPDF à la résolution par défaut sont identiques pixel par pixel avant et après le profil sans perte. La version ciblée garde le nombre de pages et les titres extractibles des documents avec texte. Ces contrôles ne mesurent pas la lisibilité des petits caractères après une compression avec perte. Le gain varie selon les fichiers. Sur une image bruitée, la réduction peut être forte avec perte et presque nulle sans perte.

## Vérifications et limites

- Sur Windows x64, les tests ont reconnu trois phrases en français, en anglais et en arabe avec le moteur embarqué. Une ligne arabe isolée en très grands caractères n’a pas été reconnue au premier essai. Si la sortie est vide, essayez une résolution plus faible et sélectionnez la langue manuellement.
- Les trois parcours OCR partagent le même moteur. Au premier usage, prévoyez environ 130 Mo d’espace temporaire pour les bibliothèques et modèles. Le dossier est nettoyé à la fermeture normale. Un chemin Tesseract déjà renseigné dans les paramètres reste prioritaire. Videz ce champ pour utiliser la version intégrée.
- La calculatrice graphique fournit une table de valeurs et un export PNG ou CSV. Les discontinuités très étroites peuvent être manquées. Le calcul de dépense au repos emploie la formule simplifiée de [Mifflin et collaborateurs](https://pubmed.ncbi.nlm.nih.gov/2305711/). Le facteur d’activité est saisi par l’utilisateur et le résultat reste indicatif.
- Le lecteur a été testé sur des PDF contenant du texte extractible. Les scans sans couche texte nécessitent une reconnaissance optique.
- Deux outils distincts retirent les annotations de filigrane et les blocs PDF explicitement balisés comme filigranes. Pour les marques non balisées ou fusionnées à une image, utilisez la restauration visuelle par zone.
- Le client HTTP contacte uniquement un service sur le même ordinateur. Un POST JSON peut modifier des données dans ce service.
- Dans **Protéger & Déverrouiller**, la commande **Changer le mot de passe** exige le mot de passe actuel. Enregistrez une copie et vérifiez son ouverture avec le nouveau mot de passe.
- L’éditeur accepte jusqu’à 24 calques et 48 mégapixels cumulés. Chaque image est limitée à 24 mégapixels.
- Les nouveaux réglages audio de tempo et de hauteur acceptent des fichiers mono ou stéréo de 90 secondes et 16 Mo au maximum. Des artefacts peuvent être audibles sur la musique.
- Les contrôles de capture utilisent des données audio et vidéo simulées. L’accès aux appareils et le partage d’écran dépendent des autorisations Windows et de WebView2.
- Les nouveaux outils sont principalement en français. Certaines conversions et les modèles PDF ont des limites de mise en page et de caractères. Les neuf modèles de documents d’entreprise utilisent une police latine.
- L’atelier n’atteint pas encore une couverture complète de toutes les fonctions envisagées. Consultez le [catalogue](ATELIER.md) et les [chantiers ouverts](ROADMAP.md).

Les fichiers sont traités localement. Le contrôle facultatif des mises à jour et l’installation de moteurs supplémentaires peuvent nécessiter une connexion.
