import test from 'node:test';
import assert from 'node:assert/strict';
import { copyTextToClipboard, type DocumentLike, type TextAreaLike } from '../src/utils/clipboard';

function createMockDocument(execResult: boolean | Error) {
  const appended: TextAreaLike[] = [];
  const removed: TextAreaLike[] = [];
  let focusRestored = false;
  let lastCommand: string | null = null;
  let selectedRange: [number, number] | null = null;

  const doc: DocumentLike = {
    activeElement: {
      focus: () => {
        focusRestored = true;
      },
    },
    body: {
      appendChild: (node) => {
        appended.push(node);
      },
      removeChild: (node) => {
        removed.push(node);
      },
    },
    createElement: () => ({
      value: '',
      style: {},
      setAttribute: () => {},
      focus: () => {},
      select: () => {},
      setSelectionRange: (start, end) => {
        selectedRange = [start, end];
      },
    }),
    execCommand: (command) => {
      lastCommand = command;
      if (execResult instanceof Error) throw execResult;
      return execResult;
    },
  };

  return {
    doc,
    appended,
    removed,
    getFocusRestored: () => focusRestored,
    getLastCommand: () => lastCommand,
    getSelectedRange: () => selectedRange,
  };
}

test('copies with navigator.clipboard when available', async () => {
  const calls: string[] = [];
  const mockDoc = createMockDocument(true);
  const result = await copyTextToClipboard('Commute summary', {
    clipboard: {
      writeText: async (text) => {
        calls.push(text);
      },
    },
    document: mockDoc.doc,
  });

  assert.deepEqual(result, { ok: true, method: 'clipboard' });
  assert.deepEqual(calls, ['Commute summary']);
  assert.equal(mockDoc.appended.length, 0);
});

test('falls back to textarea execCommand when clipboard.writeText rejects', async () => {
  const mockDoc = createMockDocument(true);
  const result = await copyTextToClipboard('Fallback text', {
    clipboard: {
      writeText: async () => {
        throw new Error('Permission denied');
      },
    },
    document: mockDoc.doc,
  });

  assert.deepEqual(result, { ok: true, method: 'execCommand' });
  assert.equal(mockDoc.getLastCommand(), 'copy');
  assert.equal(mockDoc.appended.length, 1);
  assert.equal(mockDoc.removed.length, 1);
  assert.equal(mockDoc.appended[0].value, 'Fallback text');
  assert.deepEqual(mockDoc.getSelectedRange(), [0, 'Fallback text'.length]);
  assert.equal(mockDoc.getFocusRestored(), true);
});

test('falls back to execCommand when clipboard API is unavailable', async () => {
  const mockDoc = createMockDocument(true);
  const result = await copyTextToClipboard('No clipboard API', {
    clipboard: null,
    document: mockDoc.doc,
  });

  assert.deepEqual(result, { ok: true, method: 'execCommand' });
  assert.equal(mockDoc.removed.length, 1);
});

test('cleans up textarea and returns failure when both clipboard and execCommand fail', async () => {
  const mockDocThrowing = createMockDocument(new Error('Blocked'));
  const resultThrown = await copyTextToClipboard('Fail me', {
    clipboard: {
      writeText: async () => {
        throw new Error('Denied');
      },
    },
    document: mockDocThrowing.doc,
  });

  assert.deepEqual(resultThrown, { ok: false, method: 'failed' });
  assert.equal(mockDocThrowing.removed.length, 1);
  assert.equal(mockDocThrowing.getFocusRestored(), true);

  const mockDocFalse = createMockDocument(false);
  const resultFalse = await copyTextToClipboard('Fail me', {
    clipboard: null,
    document: mockDocFalse.doc,
  });
  assert.deepEqual(resultFalse, { ok: false, method: 'failed' });
  assert.equal(mockDocFalse.removed.length, 1);
});
