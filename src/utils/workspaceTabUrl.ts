/** Names used for the workspace tabs in `?tab=`, in the order of their ids (1-5). */
export const WORKSPACE_TABS = ['workbench', 'map', 'schedules', 'diff', 'ping'] as const;

export const DEFAULT_VIEW = 1;

/** Tab id for the `?tab=` value in a query string. Missing or invalid values open the workbench. */
export function viewFromSearch(search: string): number {
  const tab = new URLSearchParams(search).get('tab');
  const index = WORKSPACE_TABS.findIndex((name) => name === tab);
  return index === -1 ? DEFAULT_VIEW : index + 1;
}

/** Sets `tab` for the view, or removes it for the workbench so that existing links stay the same. */
export function setTabParam(params: URLSearchParams, view: number): void {
  const name = WORKSPACE_TABS[view - 1];
  if (!name || view === DEFAULT_VIEW) {
    params.delete('tab');
  } else {
    params.set('tab', name);
  }
}
