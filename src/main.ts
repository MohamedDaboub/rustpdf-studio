import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/700.css';
import '@fontsource/bricolage-grotesque/800.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';

import '$lib/styles/tokens.css';
import '$lib/styles/global.css';

import { mount } from 'svelte';
import App from './App.svelte';

// CSP-safe pre-mount hydrate to prevent theme/language/direction flash on launch.
try {
  const savedTheme = localStorage.getItem('rustpdf.theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    document.documentElement.setAttribute('data-theme', savedTheme);
  }
  const savedLang = localStorage.getItem('rustpdf.lang');
  const lang = savedLang === 'en' ? 'en' : savedLang === 'ar' ? 'ar' : 'fr';
  document.documentElement.lang = lang;
  const savedDir = localStorage.getItem('rustpdf.dir');
  document.documentElement.dir =
    savedDir === 'rtl' ? 'rtl' : savedDir === 'ltr' ? 'ltr' : lang === 'ar' ? 'rtl' : 'ltr';
} catch {
  // Non-fatal storage fallback
}

mount(App, {
  target: document.getElementById('app')!,
});
