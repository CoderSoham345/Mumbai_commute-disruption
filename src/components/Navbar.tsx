/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Train, Settings2, User, Share2, Check } from 'lucide-react';
import { AnalysisResult } from '../types/commute';
import { nextWorkspaceTab } from '../utils/workspaceAccessibility';
import { copyTextToClipboard } from '../utils/clipboard';

interface NavbarProps {
  activeView: number;
  setActiveView: (view: number) => void;
  analysisResult: AnalysisResult | null;
  origin: string;
  destination: string;
  travelTime: string;
  weatherMode: string;
  onOpenSettings: () => void;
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
}) => {
  const [shareCopied, setShareCopied] = useState(false);

  const views = [
    { id: 1, label: 'Route Workbench' },
    { id: 2, label: 'Interactive Map' },
    { id: 3, label: 'Live Schedules' },
    { id: 4, label: 'Disruption Diff & Simulator' },
    { id: 5, label: 'Status Ping Studio' },
  ];

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, current: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const nextId = nextWorkspaceTab(current, event.key, views.length);
    if (nextId === null) return;
    event.preventDefault();
    setActiveView(nextId);
    document.getElementById(`workspace-tab-${nextId}`)?.focus();
  };

  const handleExportShare = async () => {
    const params = new URLSearchParams({
      origin,
      dest: destination,
      time: travelTime,
      weather: weatherMode,
    });
    const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    const res = await copyTextToClipboard(url);
    if (res.ok) {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2500);
    }
  };

  const advisoryCount = analysisResult ? analysisResult.matchedCount : 1;
  const statusLabel = advisoryCount === 0 ? 'All Lines Active' : `All Lines Active | ${advisoryCount} Advisory`;
  const isLightFirstPage = activeView === 1;

  if (isLightFirstPage) {
    return (
      <header className="sticky top-0 z-50 bg-gradient-to-b from-white via-white/90 to-transparent pb-3">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center justify-between gap-6">
            {/* Minimal Bold Wordmark */}
            <button
              type="button"
              onClick={() => setActiveView(1)}
              className="text-base sm:text-lg font-extrabold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer"
            >
              AURA Commute
            </button>

            {/* Right-aligned Clean Uppercase Navigation Links + Minimal Actions */}
            <div className="flex items-center gap-6">
              <nav aria-label="Workspace views" className="hidden lg:flex items-center">
                <div role="tablist" aria-label="Workspace views" className="flex items-center space-x-6">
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
                        className={`text-[11px] font-bold tracking-[0.08em] uppercase whitespace-nowrap transition-colors cursor-pointer ${
                          isActive
                            ? 'text-[#3563E9]'
                            : 'text-[#1E293B] hover:text-[#3563E9]'
                        }`}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </nav>

              <div className="flex items-center gap-4 shrink-0">
                <button
                  type="button"
                  onClick={handleExportShare}
                  className="text-[11px] font-bold tracking-[0.08em] uppercase text-[#1E293B] hover:text-[#3563E9] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  title="Copy shareable link with current route parameters"
                >
                  {shareCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{shareCopied ? 'Copied' : 'Share'}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenSettings}
                  aria-label="Configure backend API"
                  className="p-1.5 text-[#1E293B] hover:text-[#3563E9] transition-colors cursor-pointer"
                  title="API Settings"
                >
                  <Settings2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Mobile/Tablet Horizontal Links (No Bottom Line) */}
          <div role="tablist" aria-label="Workspace views mobile" className="lg:hidden flex items-center space-x-5 overflow-x-auto pb-3 scrollbar-none">
            {views.map((v) => {
              const isActive = activeView === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`workspace-panel-${v.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onKeyDown={event => handleTabKeyDown(event, v.id)}
                  onClick={() => setActiveView(v.id)}
                  className={`text-[11px] font-bold tracking-[0.08em] uppercase whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                    isActive
                      ? 'text-[#3563E9]'
                      : 'text-[#1E293B] hover:text-[#3563E9]'
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-50 shadow-sm">
      {/* Executive Obsidian Corporate Masthead for Views 2-5 */}
      <div className="bg-[#050507] text-zinc-100 border-b border-zinc-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Corporate Branding */}
          <div className="flex items-center space-x-3.5">
            <div className="w-9 h-9 rounded-lg bg-[#1A1A1F] border border-zinc-700 flex items-center justify-center text-white shrink-0">
              <Train className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-sm sm:text-base font-bold tracking-tight text-white">AURA COMMUTE INTELLIGENCE</h1>
                <span className="px-1.5 py-0.5 rounded bg-[#1A1A1F] border border-zinc-700 text-zinc-300 font-semibold text-[10px] tracking-wider uppercase">
                  OPS SUITE
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 font-medium">Mumbai Commute Disruption Diff &amp; Reroute Simulator</p>
            </div>
          </div>

          {/* Right-side Telemetry & Corporate Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-md bg-[#141418] border border-zinc-800 text-zinc-200 text-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              <span className="text-emerald-300 font-semibold">{statusLabel}</span>
              <span className="text-zinc-600">|</span>
              <span className="text-zinc-300 font-mono text-[11px] tabular-nums">{origin} → {destination} · {travelTime}</span>
            </div>

            <div className="w-8 h-8 rounded-md bg-[#141418] border border-zinc-800 flex items-center justify-center text-zinc-300" title="Operator Profile">
              <User className="w-4 h-4 text-zinc-300" />
            </div>

            <button
              type="button"
              onClick={handleExportShare}
              className="px-3 py-1.5 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs border border-zinc-200 transition-colors flex items-center space-x-1.5 cursor-pointer"
              title="Copy shareable link with current route parameters"
            >
              {shareCopied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
              <span>{shareCopied ? 'Link Copied!' : 'Export / Share'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Configure backend API"
              className="p-1.5 rounded-md text-zinc-300 hover:bg-[#1E1E24] hover:text-white border border-zinc-800 transition-colors bg-[#141418] cursor-pointer"
              title="API Settings"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Light-Black Corporate Tab Navigation Bar */}
      <div className="bg-[#111114] border-b border-zinc-800 px-4 sm:px-6 lg:px-8">
        <div role="tablist" aria-label="Workspace views" className="max-w-7xl mx-auto flex items-center space-x-1 overflow-x-auto scrollbar-none">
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
                className={`px-4 py-3 text-xs font-semibold whitespace-nowrap transition-colors shrink-0 border-b-2 cursor-pointer ${
                  isActive
                    ? 'border-white text-white bg-[#1A1A1F]'
                    : 'border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-[#18181D]'
                }`}
              >
                {v.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
