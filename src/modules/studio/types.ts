export type Family =
  | 'Texte'
  | 'Données'
  | 'Développement'
  | 'Utilitaires'
  | 'Entreprise'
  | 'Sécurité'
  | 'Images'
  | 'Design'
  | 'Fichiers'
  | 'Réseaux sociaux'
  | 'Médias'
  | 'PDF';

export type Field = {
  label: string;
  value: string;
  type?: 'number' | 'color' | 'date' | 'time' | 'password' | 'text';
  choices?: string[];
};
export type Output = string | { text?: string; blob?: Blob; filename?: string };
export interface Action {
  name: string;
  family: Family;
  hint?: string;
  sample?: string;
  noText?: boolean;
  files?: string;
  multiple?: boolean;
  fields?: Field[];
  run: (source: string, values: string[], files: File[]) => Output | Promise<Output>;
}
export function field(label: string, value: string, type: Field['type'] = 'text'): Field {
  return { label, value, type };
}
export function select(label: string, ...choices: string[]): Field {
  return { label, choices, value: choices[0] };
}
