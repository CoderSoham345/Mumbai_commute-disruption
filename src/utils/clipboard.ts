/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ClipboardLike {
  writeText?: (text: string) => Promise<void>;
}

export interface FocusableElement {
  focus?: () => void;
}

export interface TextAreaLike {
  value: string;
  style: Record<string, string>;
  setAttribute: (name: string, value: string) => void;
  focus: () => void;
  select: () => void;
  setSelectionRange?: (start: number, end: number) => void;
}

export interface DocumentLike {
  body: {
    appendChild: (node: TextAreaLike) => void;
    removeChild: (node: TextAreaLike) => void;
  } | null;
  activeElement?: FocusableElement | null;
  createElement: (tag: 'textarea') => TextAreaLike;
  execCommand?: (command: string) => boolean;
}

export interface CopyResult {
  ok: boolean;
  method: 'clipboard' | 'execCommand' | 'failed';
}

export interface CopyDependencies {
  clipboard?: ClipboardLike | null;
  document?: DocumentLike | null;
}

export const COPY_ERROR_MESSAGE = 'Could not copy to clipboard. Please copy the text manually.';

/**
 * Copies text using the async Clipboard API when available, falling back to a temporary
 * off-screen textarea + document.execCommand('copy') for HTTP or restricted WebViews.
 */
export async function copyTextToClipboard(text: string, deps: CopyDependencies = {}): Promise<CopyResult> {
  const clipboard =
    deps.clipboard !== undefined
      ? deps.clipboard
      : typeof navigator !== 'undefined'
        ? navigator.clipboard
        : undefined;

  if (clipboard && typeof clipboard.writeText === 'function') {
    try {
      await clipboard.writeText(text);
      return { ok: true, method: 'clipboard' };
    } catch {
      // Fall through to legacy execCommand fallback when Clipboard API is blocked or rejected.
    }
  }

  const doc =
    deps.document !== undefined
      ? deps.document
      : typeof document !== 'undefined'
        ? (document as unknown as DocumentLike)
        : undefined;

  if (doc && doc.body && typeof doc.execCommand === 'function') {
    let textarea: TextAreaLike | null = null;
    const previousFocus = doc.activeElement;
    try {
      textarea = doc.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      doc.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      if (typeof textarea.setSelectionRange === 'function') {
        textarea.setSelectionRange(0, text.length);
      }
      if (doc.execCommand('copy')) {
        return { ok: true, method: 'execCommand' };
      }
    } catch {
      // Ignore and return a structured failure below.
    } finally {
      if (textarea) {
        doc.body.removeChild(textarea);
      }
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    }
  }

  return { ok: false, method: 'failed' };
}
