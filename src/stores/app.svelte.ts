import { isTauri } from '@tauri-apps/api/core';
import {
  api,
  formatBackendError,
  type AppSettings,
  type AppUpdateInfo,
  type DashboardSummary,
  type JobRecord,
  type SystemDiagnostics,
  type ToolModuleDescriptor,
} from '$lib/services/tauri';

export type NavSection =
  | 'home'
  | 'studio'
  | 'all-tools'
  | 'pdf'
  | 'video'
  | 'audio'
  | 'image'
  | 'office'
  | 'latex'
  | 'batch'
  | 'archive'
  | 'projects'
  | 'history'
  | 'system'
  | 'settings';

export interface ToastMessage {
  id: string;
  kind: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}

class AppStore {
  theme = $state<'dark' | 'light'>('dark');
  language = $state<'fr' | 'en' | 'ar'>('fr');
  textDirection = $state<'auto' | 'rtl' | 'ltr'>('auto');
  activeSection = $state<NavSection>('home');
  activeToolId = $state<string | null>(null);
  activeToolDescriptor = $state<ToolModuleDescriptor | null>(null);
  studioAction = $state('');
  studioQuery = $state('');
  searchQuery = $state('');
  commandPaletteOpen = $state(false);
  jobDrawerOpen = $state(false);
  sidebarCollapsed = $state(false);

  modules = $state<ToolModuleDescriptor[]>([]);
  dashboard = $state<DashboardSummary | null>(null);
  settings = $state<AppSettings | null>(null);
  diagnostics = $state<SystemDiagnostics | null>(null);
  updateInfo = $state<AppUpdateInfo | null>(null);
  jobs = $state<JobRecord[]>([]);
  toasts = $state<ToastMessage[]>([]);
  bootstrapped = $state(false);
  loadingTool = $state(false);
  pendingToolFiles = $state<string[] | null>(null);

  private unlistenJobs: (() => void) | null = null;

  async bootstrap() {
    if (this.bootstrapped) return;
    if (!isTauri()) {
      // The standalone web preview only offers the tools implemented in the webview.
      this.applyTheme(this.theme);
      this.bootstrapped = true;
      return;
    }
    try {
      const [settings, summary, historyJobs] = await Promise.all([
        api.getSettings(),
        api.getDashboardSummary(),
        api.listJobs(40),
      ]);
      this.settings = settings;
      this.applyTheme(settings.theme === 'light' ? 'light' : 'dark');
      this.applyTextDirection(settings.textDirection ?? 'auto', false);
      this.applyLanguage(settings.language);
      this.dashboard = summary;
      this.modules = summary.modules;
      this.jobs = historyJobs;
      this.unlistenJobs = await api.onJobUpdate((job) => {
        this.upsertJob(job);
      });
      this.bootstrapped = true;
      if (settings.autoCheckUpdates !== false) {
        void this.checkUpdates();
      }
    } catch (err) {
      this.notify('error', 'Initialisation partielle', formatBackendError(err));
    }
  }

  async checkUpdates(channelOverride?: string | null, repoOverride?: string | null) {
    try {
      const info = await api.checkAppUpdate(channelOverride, repoOverride);
      this.updateInfo = info;
      return info;
    } catch {
      return null;
    }
  }

  destroy() {
    if (this.unlistenJobs) {
      this.unlistenJobs();
      this.unlistenJobs = null;
    }
  }

  private syncDocumentDir() {
    const dir =
      this.textDirection === 'auto'
        ? this.language === 'ar'
          ? 'rtl'
          : 'ltr'
        : this.textDirection;
    document.documentElement.dir = dir;
    try {
      localStorage.setItem('rustpdf.dir', this.textDirection);
    } catch {
      // Ignore storage errors
    }
  }

  applyTheme(next: 'dark' | 'light') {
    this.theme = next;
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('rustpdf.theme', next);
    } catch {
      // Ignore storage errors
    }
  }

  applyLanguage(raw: string) {
    const next: 'fr' | 'en' | 'ar' = raw === 'en' ? 'en' : raw === 'ar' ? 'ar' : 'fr';
    this.language = next;
    document.documentElement.lang = next;
    try {
      localStorage.setItem('rustpdf.lang', next);
    } catch {
      // Ignore storage errors
    }
    this.syncDocumentDir();
  }

  applyTextDirection(raw: string, sync = true) {
    const next: 'auto' | 'rtl' | 'ltr' =
      raw === 'rtl' ? 'rtl' : raw === 'ltr' ? 'ltr' : 'auto';
    this.textDirection = next;
    if (sync) {
      this.syncDocumentDir();
    }
  }

  async updateAppearance(patch: {
    theme?: 'dark' | 'light';
    language?: 'fr' | 'en' | 'ar';
    textDirection?: 'auto' | 'rtl' | 'ltr';
  }) {
    if (patch.theme) this.applyTheme(patch.theme);
    if (patch.textDirection) this.applyTextDirection(patch.textDirection, false);
    if (patch.language) this.applyLanguage(patch.language);
    else this.syncDocumentDir();

    if (this.settings) {
      const merged: AppSettings = {
        ...this.settings,
        theme: this.theme,
        language: this.language,
        textDirection: this.textDirection,
      };
      this.settings = merged;
      try {
        const saved = await api.saveSettings(merged);
        this.settings = saved;
      } catch (err) {
        this.notify('error', 'Échec sauvegarde apparence', formatBackendError(err));
      }
    }
  }

  async toggleTheme() {
    const next = this.theme === 'dark' ? 'light' : 'dark';
    await this.updateAppearance({ theme: next });
  }

  openStudio(name = '', query = '') {
    this.navigate('studio');
    this.studioAction = name;
    this.studioQuery = query;
  }

  navigate(section: NavSection) {
    this.studioAction = '';
    this.studioQuery = '';
    if (this.activeToolId) {
      void this.closeTool();
    }
    this.activeSection = section;
  }

  async openTool(toolId: string) {
    if (toolId === 'projects.workspace') {
      this.navigate('projects');
      return;
    }
    this.loadingTool = true;
    try {
      const descriptor = await api.loadModule(toolId);
      this.activeToolId = descriptor.id;
      this.activeToolDescriptor = descriptor;
      this.modules = this.modules.map((m) => (m.id === descriptor.id ? descriptor : m));
    } catch (err) {
      this.notify('error', 'Impossible de charger le module', formatBackendError(err));
    } finally {
      this.loadingTool = false;
    }
  }

  async openToolWithFiles(toolId: string, filePaths: string[]) {
    this.pendingToolFiles = [...filePaths];
    await this.openTool(toolId);
  }

  consumePendingToolFiles(): string[] | null {
    const f = this.pendingToolFiles;
    this.pendingToolFiles = null;
    return f;
  }

  async closeTool() {
    const current = this.activeToolId;
    this.activeToolId = null;
    this.activeToolDescriptor = null;
    if (current) {
      try {
        await api.unloadModule(current);
        this.modules = this.modules.map((m) => (m.id === current ? { ...m, loaded: false } : m));
      } catch {
        // Non-blocking unload
      }
    }
  }

  async refreshDashboard() {
    try {
      const summary = await api.getDashboardSummary();
      this.dashboard = summary;
      this.modules = summary.modules;
    } catch (err) {
      this.notify('error', 'Rafraîchissement échoué', formatBackendError(err));
    }
  }

  async refreshDiagnostics() {
    try {
      this.diagnostics = await api.getDiagnostics();
    } catch (err) {
      this.notify('error', 'Diagnostic impossible', formatBackendError(err));
    }
  }

  async saveSettings(next: AppSettings) {
    const saved = await api.saveSettings(next);
    this.settings = saved;
    this.applyTheme(saved.theme === 'light' ? 'light' : 'dark');
    this.applyTextDirection(saved.textDirection ?? 'auto', false);
    this.applyLanguage(saved.language);
    await this.refreshDashboard();
    await this.refreshDiagnostics();
    this.notify('success', 'Paramètres enregistrés');
  }

  async cancelJob(jobId: string) {
    try {
      await api.cancelJob(jobId);
    } catch (err) {
      this.notify('error', 'Annulation impossible', formatBackendError(err));
    }
  }

  upsertJob(job: JobRecord) {
    const idx = this.jobs.findIndex((j) => j.id === job.id);
    if (idx >= 0) {
      this.jobs = [...this.jobs.slice(0, idx), job, ...this.jobs.slice(idx + 1)];
    } else {
      this.jobs = [job, ...this.jobs];
    }
  }

  notify(kind: ToastMessage['kind'], title: string, detail?: string) {
    const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random());
    this.toasts = [...this.toasts, { id, kind, title, detail }];
    setTimeout(() => {
      this.dismissToast(id);
    }, 5200);
  }

  dismissToast(id: string) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
  }
}

export const appStore = new AppStore();
