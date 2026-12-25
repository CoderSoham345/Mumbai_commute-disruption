import test from 'node:test';
import assert from 'node:assert/strict';
import { isEditingTarget, nextWorkspaceTab, workspaceShortcut } from '../src/utils/workspaceAccessibility';

const keyEvent = (key: string, extra: Record<string, unknown> = {}) => ({
  key, altKey: true, ctrlKey: false, metaKey: false,
  shiftKey: false, repeat: false, target: null, ...extra,
});

test('Alt+1 through Alt+4 navigate to matching workspace tabs', () => {
  for (let view = 1; view <= 4; view++) {
    assert.deepEqual(workspaceShortcut(keyEvent(String(view))), { type: 'view', view });
  }
  assert.equal(workspaceShortcut(keyEvent('5')), null);
});

test('Alt+S swaps stations and modifier variants do not trigger shortcuts', () => {
  assert.deepEqual(workspaceShortcut(keyEvent('S')), { type: 'swap' });
  for (const change of [
    { altKey: false }, { ctrlKey: true }, { metaKey: true },
    { shiftKey: true }, { repeat: true },
  ]) assert.equal(workspaceShortcut(keyEvent('s', change)), null);
});

test('shortcuts do not interfere with text inputs or editable content', () => {
  const targets = [
    { tagName: 'INPUT' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' },
    { tagName: 'DIV', isContentEditable: true },
    { tagName: 'SPAN', closest: () => ({ tagName: 'DIV' }) },
  ];
  for (const target of targets) {
    assert.equal(isEditingTarget(target as unknown as EventTarget), true);
    assert.equal(workspaceShortcut(keyEvent('s', { target }) as Parameters<typeof workspaceShortcut>[0]), null);
    assert.equal(workspaceShortcut(keyEvent('1', { target }) as Parameters<typeof workspaceShortcut>[0]), null);
  }
  assert.equal(isEditingTarget(null), false);
  assert.deepEqual(workspaceShortcut(keyEvent('s', { target: { tagName: 'BUTTON' } }) as Parameters<typeof workspaceShortcut>[0]), { type: 'swap' });
});


test('arrow keys, Home and End wrap through all five workspace tabs', () => {
  assert.equal(nextWorkspaceTab(1, 'ArrowRight'), 2);
  assert.equal(nextWorkspaceTab(5, 'ArrowRight'), 1);
  assert.equal(nextWorkspaceTab(1, 'ArrowLeft'), 5);
  assert.equal(nextWorkspaceTab(3, 'Home'), 1);
  assert.equal(nextWorkspaceTab(2, 'End'), 5);
  assert.equal(nextWorkspaceTab(4, 'Tab'), null);
  assert.equal(nextWorkspaceTab(0, 'ArrowRight'), null);
});
