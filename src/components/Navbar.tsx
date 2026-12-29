/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Train, Settings2, User, Share2, Check, Bug } from 'lucide-react';
import { AnalysisResult } from '../types/commute';
import { nextWorkspaceTab } from '../utils/workspaceAccessibility';
import { copyTextToClipboard } from '../utils/clipboard';
import { formatDebugSnapshot } from '../utils/debugSnapshot';

interface NavbarProps {
  activeView: number;
  setActiveView: (view: number) => void;
  analysisResult: AnalysisResult | null;
  origin: string;
  destination: string;
  travelTime: string;
  weatherMode: string;
  bufferMinutes: number;
  modeFilter: string;
  advisoriesText: string;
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
  bufferMinutes,
  modeFilter,
  advisoriesText,
  onOpenSettings,
}) => {
  const [shareCopied, setShareCopied] = useState(false);
  const [debugCopied, setDebugCopied] = useState(false);

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, current: number) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const nextId = nextWorkspaceTab(current, event.key, views.length);
    if (nextId === null) return;
    event.preventDefault();
    setActiveView(nextId);
    document.getElementById(`workspace-tab-${nextId}`)?.focus();
  };

  const views = [
    { id: 1, label: 'Route Workbench' },
    { id: 2, label: 'Interactive Map' },
    { id: 3, label: 'Live Schedules' },
    { id: 4, label: 'Disruption Diff & Simulator' },
    { id: 5, label: 'Status Ping Studio' },
  ];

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

  const handleCopyDebugSnapshot = async () => {
    const snapshot = formatDebugSnapshot({
      origin,
      destination,
      travelTime,
      bufferMinutes,
      modeFilter,
      weatherMode,
      advisoriesText,
      result: analysisResult,
    });
    const res = await copyTextToClipboard(snapshot);
    if (res.ok) {
      setDebugCopied(true);
      window.setTimeout(() => setDebugCopied(false), 2500);
    }
  };

  const advisoryCount = analysisResult ? analysisResult.matchedCount : 1;
  const statusLabel = advisoryCount === 0 ? 'All Lines Active' : `All Lines Active | ${advisoryCount} Advisory`;

  return (
    <header className="sticky top-0 z-50 bg-[#111827]/90 backdrop-blur-xl border-b border-slate-800/80 text-slate-100 shadow-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Branding */}
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#6366f1] via-[#8b5cf6] to-[#ec4899] flex items-center justify-center text-white shadow-lg shadow-indigo-500/25">
            <Train className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-white font-sans">AURA COMMUTE INTELLIGENCE</h1>
              <span className="px-1.5 py-0.5 rounded bg-gradient-to-r from-purple-500 to-pink-500 text-white font-black text-[9px] tracking-wider">AΠ</span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium">Mumbai Commute Disruption Diff & Reroute Simulator</p>
          </div>
        </div>

        {/* Right-side status pills & controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-[#1f2937]/90 border border-slate-700 text-slate-300 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50" />
            <span className="text-emerald-400 font-bold">{statusLabel}</span>
            <span className="text-slate-500">|</span>
            <span className="text-slate-300 font-mono">{origin} → {destination} | {travelTime}</span>
          </div>

          <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-300">
            <User className="w-4 h-4 text-indigo-400" />
          </div>

          <button
            onClick={handleExportShare}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold text-xs shadow-lg shadow-indigo-500/20 transition-all flex items-center space-x-1.5"
            title="Copy shareable link with current route parameters"
          >
            {shareCopied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{shareCopied ? 'Link Copied!' : 'Export / Share'}</span>
          </button>

          <button
            onClick={handleCopyDebugSnapshot}
            className="px-3.5 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs transition-colors flex items-center space-x-1.5"
            title="Copy a JSON snapshot of the current planner state for a bug report (no keys, no personal data)"
          >
            {debugCopied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Bug className="w-3.5 h-3.5" />}
            <span>{debugCopied ? 'Copied!' : 'Copy Debug State'}</span>
          </button>

          <button
            onClick={onOpenSettings}
            aria-label="Configure backend API"
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-700/80 transition-all bg-[#1f2937]/50"
            title="API Settings"
          >
            <Settings2 className="w-4 h-4 text-indigo-400" />
          </button>
        </div>
      </div>

      {/* Primary Navigation Ribbon (5 Dedicated Views with whitespace-nowrap) */}
      <div className="bg-[#0b0f19]/80 border-t border-slate-800/80 px-4 sm:px-6 lg:px-8">
        <div role="tablist" aria-label="Workspace views" className="max-w-7xl mx-auto flex items-center space-x-2 overflow-x-auto py-2.5 scrollbar-none">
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
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all shrink-0 ${
                  isActive
                    ? 'bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 text-white shadow-lg shadow-purple-500/25 border border-purple-400/30'
                    : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200 border border-transparent'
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
