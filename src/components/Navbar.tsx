/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import { Train, Settings2, User, Share2, Check, Megaphone } from 'lucide-react';
import { AnalysisResult, WeatherMode } from '../types/commute';
import { nextWorkspaceTab } from '../utils/workspaceAccessibility';
import { COPY_ERROR_MESSAGE, copyTextToClipboard } from '../utils/clipboard';
import { buildRouteShareUrl } from '../hooks/useRouteQuerySync';
import { computeJourneyDirection } from '../utils/direction';
import { useI18n } from '../i18n/I18nContext';
import { LanguageSwitcher } from './LanguageSwitcher';
import { CorridorHealthStrip } from './CorridorHealthStrip';
import type { MapCorridor } from '../utils/corridorFilter';
import type { CorridorHealthItem } from '../utils/corridorHealth';

interface NavbarProps {
  activeView: number;
  setActiveView: (view: number) => void;
  analysisResult: AnalysisResult | null;
  origin: string;
  destination: string;
  travelTime: string;
  weatherMode: WeatherMode;
  onOpenSettings: () => void;
  onOpenDraft: () => void;
  corridorHealth: readonly CorridorHealthItem[];
  onSelectCorridor: (corridor: MapCorridor) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  setActiveView,
  analysisResult,
  origin,
  destination,
  travelTime,
  weatherMode,
  onOpenSettings,
  onOpenDraft,
  corridorHealth,
  onSelectCorridor,
}) => {
  const { t } = useI18n();
  const [shareCopied, setShareCopied] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const toastTimeoutRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (toastTimeoutRef.current !== null) window.clearTimeout(toastTimeoutRef.current);
  }, []);

  const showToast = (message: string) => {
    setToastMessage(message);
    if (toastTimeoutRef.current !== null) window.clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = window.setTimeout(() => setToastMessage(''), 3000);
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, current: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const nextId = nextWorkspaceTab(current, event.key, views.length);
    if (nextId === null) return;
    event.preventDefault();
    setActiveView(nextId);
    document.getElementById(`workspace-tab-${nextId}`)?.focus();
  };

  const journeyDirection = computeJourneyDirection(origin, destination);

  const views = [
    { id: 1, label: t('navbar.tabs.workbench') },
    { id: 2, label: t('navbar.tabs.map') },
    { id: 3, label: t('navbar.tabs.schedules') },
    { id: 4, label: t('navbar.tabs.diff') },
    { id: 5, label: t('navbar.tabs.ping') },
  ];

  const handleExportShare = async () => {
    const url = buildRouteShareUrl(origin, destination, travelTime, weatherMode);
    const res = await copyTextToClipboard(url);
    if (res.ok) {
      setShareCopied(true);
      showToast('Route link copied!');
      window.setTimeout(() => setShareCopied(false), 2500);
    } else {
      setShareCopied(false);
      showToast(COPY_ERROR_MESSAGE);
    }
  };

  const advisoryCount = analysisResult ? analysisResult.matchedCount : 1;
  const statusLabel =
    advisoryCount === 0
      ? t('navbar.statusAllActive')
      : t(
          advisoryCount === 1 ? 'navbar.statusWithAdvisory' : 'navbar.statusWithAdvisories',
          { count: advisoryCount },
        );

  return (
    <header className="sticky top-0 z-50 bg-[#111827]/90 backdrop-blur-xl border-b border-slate-800/80 text-slate-100 shadow-2xl">
      {toastMessage && (
        <div role="status" aria-live="polite" className="fixed top-4 right-4 z-[60] rounded-xl border border-emerald-500/40 bg-emerald-950 px-4 py-3 text-sm font-semibold text-emerald-200 shadow-xl">
          {toastMessage}
        </div>
      )}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Branding */}
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#6366f1] via-[#8b5cf6] to-[#ec4899] flex items-center justify-center text-white shadow-lg shadow-indigo-500/25">
            <Train className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-white font-sans">{t('navbar.brandTitle')}</h1>
              <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-purple-500 to-pink-500 text-white font-black text-[9px] tracking-wider">AΠ</span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium">{t('navbar.brandSubtitle')}</p>
          </div>
        </div>

        {/* Right-side status pills & controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <LanguageSwitcher />

          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-[#1f2937]/90 border border-slate-700 text-slate-300 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50" />
            <span className="text-emerald-400 font-bold">{statusLabel}</span>
            <span className="text-slate-500">|</span>
            <span className="text-slate-300 font-mono">{origin} → {destination} · {journeyDirection.label} | {travelTime}</span>
          </div>

          <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300">
            <User className="w-4 h-4 text-indigo-400" />
          </div>

          <button
            onClick={handleExportShare}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs shadow-lg shadow-indigo-500/20 transition-all flex items-center space-x-1.5"
            title={t('navbar.exportShareTitle')}
          >
            {shareCopied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{shareCopied ? t('navbar.linkCopied') : t('navbar.exportShare')}</span>
          </button>

          <button
            onClick={onOpenDraft}
            aria-label="Draft a live update"
            className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700/80 transition-all flex items-center space-x-1.5"
            title="Turn a disruption into a ready-to-paste post"
          >
            <Megaphone className="w-3.5 h-3.5 text-amber-400" />
            <span>Draft Update</span>
          </button>

          <button
            onClick={onOpenSettings}
            aria-label={t('navbar.apiSettingsAria')}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-700/80 transition-all bg-[#1f2937]/50"
            title={t('navbar.apiSettingsTitle')}
          >
            <Settings2 className="w-4 h-4 text-indigo-400" />
          </button>
        </div>
      </div>

      {/* Primary Navigation Ribbon (5 Dedicated Views with whitespace-nowrap) */}
      <div className="bg-[#0b0f19]/80 border-t border-slate-800/80 px-4 sm:px-6 lg:px-8">
        <MotionConfig reducedMotion="user">
          <motion.div
            layoutScroll
            role="tablist"
            aria-label={t('navbar.workspaceViewsAria')}
            className="max-w-7xl mx-auto flex items-center space-x-2 overflow-x-auto overflow-y-hidden px-1 py-2.5 scrollbar-none"
          >
            {views.map((v) => {
              const isActive = activeView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  id={`workspace-tab-${v.id}`}
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`workspace-panel-${v.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onKeyDown={event => handleTabKeyDown(event, v.id)}
                  onClick={() => setActiveView(v.id)}
                  className={`relative px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors shrink-0 border border-transparent ${
                    isActive
                      ? 'text-white'
                      : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="workspace-tab-indicator"
                      aria-hidden="true"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 shadow-lg shadow-purple-500/25 border border-purple-400/30"
                    />
                  )}
                  <span className="relative z-10">{v.label}</span>
                </button>
              );
            })}
          </motion.div>
        </MotionConfig>
      </div>

      <CorridorHealthStrip health={corridorHealth} onSelectCorridor={onSelectCorridor} />
    </header>
  );
};
