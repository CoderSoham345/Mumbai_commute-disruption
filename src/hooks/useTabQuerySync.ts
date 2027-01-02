import { useEffect } from 'react';
import { DEFAULT_VIEW, setTabParam, viewFromSearch } from '../utils/workspaceTabUrl';

export function getInitialView(): number {
  return typeof window === 'undefined' ? DEFAULT_VIEW : viewFromSearch(window.location.search);
}

/** Keeps `?tab=` and the open workspace tab in step, with a history entry for each tab change. */
export function useTabQuerySync(activeView: number, setActiveView: (view: number) => void): void {
  useEffect(() => {
    // The URL already has this tab on the first load and after Back or Forward.
    if (viewFromSearch(window.location.search) === activeView) return;
    const params = new URLSearchParams(window.location.search);
    setTabParam(params, activeView);
    const query = params.toString();
    window.history.pushState(
      null,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`
    );
  }, [activeView]);

  useEffect(() => {
    const onPopState = () => setActiveView(viewFromSearch(window.location.search));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [setActiveView]);
}
