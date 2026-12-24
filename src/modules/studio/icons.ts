import {
  FileText,
  CodeXml,
  Table2,
  Image,
  CaseSensitive,
  FileArchive,
  Calculator,
  BriefcaseBusiness,
  Palette,
  AudioLines,
  AtSign,
  LockKeyhole,
} from 'lucide-svelte';
import type { Family } from './types';

export const familyIcons = {
  PDF: FileText,
  Texte: CaseSensitive,
  Données: Table2,
  Développement: CodeXml,
  Images: Image,
  Design: Palette,
  Fichiers: FileArchive,
  Utilitaires: Calculator,
  Entreprise: BriefcaseBusiness,
  Médias: AudioLines,
  'Réseaux sociaux': AtSign,
  Sécurité: LockKeyhole,
} satisfies Record<Family, typeof FileText>;
