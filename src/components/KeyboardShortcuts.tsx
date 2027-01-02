import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';

export function KeyboardShortcuts({ dialogRef }: { dialogRef: React.RefObject<HTMLDialogElement | null> }) {
  const { t } = useI18n();
  const shortcuts = [
    ['1', t('navbar.tabs.workbench')],
    ['2', t('navbar.tabs.map')],
    ['3', t('navbar.tabs.schedules')],
    ['4', t('navbar.tabs.diff')],
    ['5', t('navbar.tabs.ping')],
    ['/', t('shortcuts.search')],
    ['S', t('planner.fields.swapTitle')],
    ['W', t('shortcuts.weather')],
    ['?', t('shortcuts.title')],
    ['Esc', t('shortcuts.close')],
  ];

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-keyshortcuts="?"
        onClick={() => dialogRef.current?.showModal()}
        className="flex items-center gap-2 rounded-lg px-2 py-2 text-slate-300 hover:bg-slate-800 focus-visible:outline-indigo-300"
      >
        <Keyboard aria-hidden="true" className="size-4" />
        {t('shortcuts.title')}
        <kbd className="rounded border border-slate-600 px-1.5">?</kbd>
      </button>
      {/* Native modal dialogs contain focus and restore it to the opener on close. */}
      <dialog
        ref={dialogRef}
        aria-labelledby="shortcuts-heading"
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onKeyDown={event => event.stopPropagation()}
        className="m-auto max-h-[90dvh] w-[min(24rem,92vw)] rounded-3xl border border-white/15 bg-slate-900/90 p-0 text-slate-100 shadow-2xl backdrop-blur-xl backdrop:bg-slate-950/65 backdrop:backdrop-blur-sm"
      >
        <div className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="shortcuts-heading" className="text-base font-bold">{t('shortcuts.title')}</h2>
            <button
              type="button"
              aria-label={t('shortcuts.close')}
              onClick={() => dialogRef.current?.close()}
              className="rounded-lg p-2 hover:bg-white/10 focus-visible:outline-indigo-300"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <dl className="divide-y divide-white/10">
            {shortcuts.map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-4 py-1.5 text-sm">
                <dt>{label}</dt>
                <dd><kbd className="inline-block min-w-7 rounded-md border border-indigo-300/25 bg-indigo-400/10 px-2 text-center font-mono text-indigo-200">{key}</kbd></dd>
              </div>
            ))}
          </dl>
        </div>
      </dialog>
    </>
  );
}
