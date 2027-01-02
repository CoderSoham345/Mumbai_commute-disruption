/** Keyboard shortcuts for the workspace. Keep this independent of React for tests. */
export type WorkspaceAction =
  | { type: 'view'; view: number }
  | { type: 'swap' | 'search' | 'weather' | 'help' };

type ShortcutEvent = Pick<KeyboardEvent,
  'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'repeat' | 'target'> &
  Partial<Pick<KeyboardEvent, 'defaultPrevented' | 'isComposing'>>;

export function isEditingTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const element = target as HTMLElement;
  const tag = element.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' ||
    element.isContentEditable === true ||
    Boolean(element.closest?.('[contenteditable]:not([contenteditable="false"]), [role="textbox"]'));
}

export function workspaceShortcut(event: ShortcutEvent): WorkspaceAction | null {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey ||
      event.repeat || isEditingTarget(event.target)) return null;
  const key = event.key.toLowerCase();
  // On many keyboards typing ? requires Shift.
  if (key === '?' && !event.altKey) return { type: 'help' };
  if (event.shiftKey) return null;
  // Preserve the existing Alt+1–4 and Alt+S bindings.
  if (/^[1-4]$/.test(key) || (key === '5' && !event.altKey)) return { type: 'view', view: Number(key) };
  if (key === 's') return { type: 'swap' };
  if (!event.altKey && key === '/') return { type: 'search' };
  if (!event.altKey && key === 'w') return { type: 'weather' };
  return null;
}


/** Roving focus navigation for the five workspace tabs. */
export function nextWorkspaceTab(current: number, key: string, total = 5): number | null {
  if (!Number.isInteger(current) || current < 1 || current > total) return null;
  switch (key) {
    case 'ArrowRight': return current === total ? 1 : current + 1;
    case 'ArrowLeft': return current === 1 ? total : current - 1;
    case 'Home': return 1;
    case 'End': return total;
    default: return null;
  }
}
