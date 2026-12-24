// Run untrusted patterns outside the UI thread. The caller enforces a deadline.
self.onmessage = ({
  data: { mode, s, pattern, flags, replacement },
}: MessageEvent<{
  mode: string;
  s: string;
  pattern: string;
  flags: string;
  replacement: string;
}>) => {
  try {
    if (s.length > 500_000 || pattern.length > 4096) throw new Error('Texte ou motif trop long.');
    const re = new RegExp(pattern, flags);
    let result: string;
    if (mode === 'Séparer') result = s.split(re).join('\n');
    else if (mode === 'Remplacer') {
      if (replacement.length > 256 || /\$['\x60]/.test(replacement))
        throw new Error('Remplacement trop long ou non pris en charge.');
      result = s.replace(re, replacement);
    } else {
      const each = re.global ? s.matchAll(re) : [re.exec(s)];
      const list: string[] = [];
      for (const match of each) {
        if (!match) break;
        if (list.length >= 10000) throw new Error('Plus de 10 000 correspondances. Réduisez le texte.');
        list.push(
          mode === 'Extraire'
            ? match[0]
            : JSON.stringify({ position: match.index, valeur: match[0], groupes: match.slice(1) }),
        );
      }
      result = list.join('\n');
    }
    self.postMessage({ result });
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : String(e) });
  }
};
export {};
