import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ArrowUp } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getInstallPrompt, subscribeInstallPrompt } from '../utils/installPrompt';

export function BackToTop({ toastVisible }: { toastVisible: boolean }) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  const installing = useSyncExternalStore(
    subscribeInstallPrompt,
    getInstallPrompt,
    () => null
  );

  useEffect(() => {
    const update = () => setVisible(window.scrollY > 400);

    update();
    window.addEventListener('scroll', update, { passive: true });

    return () => window.removeEventListener('scroll', update);
  }, []);

  if (!visible || installing) return null;

  function scrollToTop() {
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    document.querySelector('main')?.focus({ preventScroll: true });

    window.scrollTo({
      top: 0,
      behavior: reduced ? 'instant' : 'smooth'
    });
  }

  return (
    <button
      type="button"
      aria-label={t('app.backToTop')}
      onClick={scrollToTop}
      style={{
        bottom: `calc(${toastVisible ? 96 : 20}px + env(safe-area-inset-bottom, 0px))`
      }}
      className="fixed right-4 z-30 grid size-12 place-items-center rounded-full border border-white/20 bg-slate-900/85 text-slate-100 shadow-lg backdrop-blur-xl hover:bg-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-400 lg:hidden print:hidden"
    >
      <ArrowUp size={22} aria-hidden="true" />
    </button>
  );
}
