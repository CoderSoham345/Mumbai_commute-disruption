/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, ReactNode } from 'react';
import { XCircle } from 'lucide-react';

import { useI18n } from '../i18n/I18nContext';

function RecoveryText({ name }: { name: 'title' | 'unknown' | 'reset' }) {
  const { t } = useI18n();
  return <>{t(`recovery.${name}`)}</>;
}

interface Props {
  children: ReactNode;
  onReset?: () => void;
  resetKey?: string | number;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('AURA Uncaught error:', error, errorInfo);
  }

  public componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: undefined });
    }
  }

  public handleReset = () => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage?.clear();
        if (window.location?.search && window.history?.replaceState) {
          window.history.replaceState({}, '', window.location.pathname);
        }
      }
    } catch {
      // Ignore storage/history errors in restricted environments.
    }

    this.setState({ hasError: false, error: undefined });

    if (this.props.onReset) {
      this.props.onReset();
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="py-16 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[#111827]/90 backdrop-blur-xl border border-rose-500/30 rounded-3xl p-8 shadow-2xl text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto border border-rose-500/30">
              <XCircle className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-white tracking-tight"><RecoveryText name="title" /></h2>
            <p className="text-xs text-slate-400 font-mono bg-[#0b0f19] p-3 rounded-xl border border-slate-800 text-left overflow-x-auto">
              {this.state.error?.message || <RecoveryText name="unknown" />}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white font-bold text-xs shadow-lg transition-all cursor-pointer"
            >
              <RecoveryText name="reset" />
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
