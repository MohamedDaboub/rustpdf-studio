import { invoke, isTauri } from '@tauri-apps/api/core';
export async function exportResult(data: Blob, filename: string) {
  const name = filename
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-zA-Z0-9._ -]/g, '_');
  if (isTauri())
    return invoke<boolean>('export_studio_result', await data.arrayBuffer(), {
      headers: { 'x-filename': name },
    });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(data);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  return true;
}
