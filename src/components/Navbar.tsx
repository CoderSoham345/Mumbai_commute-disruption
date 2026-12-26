/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Train, Settings2 } from 'lucide-react';
import { AnalysisResult } from '../types/commute';
import { nextWorkspaceTab } from '../utils/workspaceAccessibility';
import { computeJourneyDirection } from '../utils/direction';

interface NavbarProps {
  activeView: number;
  setActiveView: (view: number) => void;
  analysisResult: AnalysisResult | null;
  origin: string;
  destination: string;
  travelTime: string;
  onOpenSettings: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  setActiveView,
  analysisResult,
  origin,
  destination,
  travelTime,
  onOpenSettings,
}) => {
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
    { id: 1, label: 'Route Workbench' },
    { id: 2, label: 'Interactive Map' },
    { id: 3, label: 'Live Schedules' },
    { id: 4, label: 'Disruption Diff & Simulator' },
    { id: 5, label: 'Status Ping Studio' },
  ];

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-xl border-b border-[#E2E8F0] text-[#0F172A] shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Branding */}
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#2563EB] to-[#7C3AED] flex items-center justify-center text-white shadow-md shadow-blue-500/20">
            <Train className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-base font-black tracking-tight text-[#0F172A]">AURA COMMUTE INTELLIGENCE</h1>
              <span className="px-2 py-0.5 rounded bg-[#7C3AED] text-white font-black text-[10px]">AI</span>
            </div>
            <p className="text-xs text-slate-500 font-medium">Mumbai Commute Disruption Diff & Reroute Simulator</p>
          </div>
        </div>

        {/* Right-side status pills */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold">
            <span>{origin} → {destination} · {journeyDirection.label} | {travelTime}</span>
          </div>

          {analysisResult && (
            <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-800 text-xs font-bold">
              <span>{analysisResult.matchedCount} Matched / {analysisResult.filteredCount} Filtered</span>
            </div>
          )}

          <div className="flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Engine: Local Analyzer</span>
          </div>

          <button
            onClick={onOpenSettings}
            aria-label="Configure backend API"
            className="p-2 rounded-xl text-slate-600 hover:bg-slate-100 border border-slate-200 transition-all bg-white"
            title="Configure Backend API"
          >
            <Settings2 className="w-4 h-4 text-[#2563EB]" />
          </button>
        </div>
      </div>

      {/* Primary Navigation Ribbon (5 Dedicated Views with whitespace-nowrap) */}
      <div className="bg-[#F8FAFC] border-t border-[#E2E8F0] px-4 sm:px-6 lg:px-8">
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
                    ? 'bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-white shadow-md shadow-blue-500/20'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {v.id}. {v.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
