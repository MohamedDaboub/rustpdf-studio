import { actions as extra } from './extras';
import type { Action } from './types';
import { actions as visual } from './visual';
import { actions as transform } from './transform';
import { actions as calculate } from './calculate';
import { actions as documents } from './documents';
import { actions as development } from './development';
import { actions as pdfExtras } from './pdfExtras';
import { actions as photos } from './photos';
import { actions as media } from './media';
import { actions as credentials } from './localKeys';
import { actions as additions } from './additions';
import { deskew } from './deskew';
import { actions as noise } from './cssNoise';
import { actions as supplements } from './supplements';

export const actions: Action[] = [
  ...documents,
  ...pdfExtras,
  {
    name: 'Restaurer une zone sur plusieurs pages PDF',
    family: 'PDF',
    hint: 'Retoucher les filigranes fusionnés, par zone et par couleur. Sans censure.',
    run: () => '',
  },
  {
    name: 'Calculatrice graphique',
    family: 'Utilitaires',
    hint: 'Tracer deux fonctions, lire les valeurs et exporter le graphique ou le tableau.',
    run: () => '',
  },
  ...noise,
  ...supplements,
  {
    name: 'Modifier une ligne de texte PDF',
    family: 'PDF',
    hint: 'Correction visuelle du texte sur la page, sans censure.',
    run: () => '',
  },
  ...additions,
  deskew,
  ...extra,
  ...transform,
  ...development,
  ...credentials,
  ...visual,
  ...photos,
  ...media,
  ...calculate,
];
const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
function containsWords(text: string, query: string) {
  if (!query.trim()) return true;
  const full = fold(text);
  return fold(query)
    .trim()
    .split(/\s+/)
    .every((word) => full.includes(word));
}
export function matches(item: Action, query: string) {
  return containsWords([item.name, item.family, item.hint].join(' '), query);
}
const keywords: Record<string, string> = {
  'pdf.compress': 'réduire poids taille cible alléger optimiser compression Mo Ko',
  'pdf.organize': 'supprimer page rotation réordonner recadrer rogner extraire',
  'pdf.security': 'changer modifier mot de passe protéger déverrouiller restrictions permissions',
  'pdf.convert': 'PDF vers Word DOCX Excel XLSX PowerPoint PPTX HTML Markdown texte',
  'pdf.to_images': 'PDF vers JPG JPEG PNG WebP BMP TIFF',
  'pdf.from_images': 'JPG JPEG PNG WebP BMP TIFF vers PDF',
  'image.convert': 'JPG JPEG PNG WebP BMP TIFF vers conversion',
  'image.resize': 'rotation recadrage rogner miroir retourner redimensionner',
  'image.remove_bg': 'supprimer enlever fond arrière-plan détourage',
  'video.edit': 'rotation recadrage vitesse vidéo',
  'audio.effects': 'son volume tempo hauteur piste audio',
  'batch.queue': 'lot images PDF vidéo audio bureau',
};
export function matchesNative(
  item: { id: string; name: string; description: string; category: string },
  query: string,
) {
  return containsWords(
    [item.name, item.id, item.category, item.description, keywords[item.id]].join(' '),
    query,
  );
}
