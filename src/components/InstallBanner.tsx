import React, { useSyncExternalStore } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { dismissInstall, getInstallPrompt, promptInstall, subscribeInstallPrompt } from '../utils/installPrompt';

export const InstallBanner: React.FC = () => {
  const { t } = useI18n();
  const installEvent = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt, () => null);
  if (!installEvent) return null;

  return (
    <aside
      aria-label={t('install.title')}
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-sm z-30 rounded-2xl border border-white/10 bg-[#111827] p-4 shadow-2xl print:hidden"
    >
      <p className="text-sm font-bold text-white">{t('install.title')}</p>
      <p className="mt-1 text-xs text-slate-400">{t('install.description')}</p>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={dismissInstall} className="rounded-xl bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700">
          {t('install.dismiss')}
        </button>
        <button type="button" onClick={() => void promptInstall().catch(console.error)} className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700">
          {t('install.action')}
        </button>
      </div>
    </aside>
  );
};
