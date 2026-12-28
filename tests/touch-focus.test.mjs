import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/index.template.html', import.meta.url), 'utf8');
const handler = source.match(/function focusTouchedPort\([^\n]*\)\s*\{[\s\S]*?\n\s*}/)?.[0];

test('the editor focuses a pending touch connection without moving the page', () => {
  assert.ok(/onPendingConnectionChange:\s*focusTouchedPort\b/.test(source));
  assert.ok(handler);
  const change = runInNewContext('(' + handler + ')');
  const calls = [];
  const button = { focus(options) { calls.push(options.preventScroll); } };
  const canvas = { element: { querySelector(selector) {
    assert.equal(selector, 'button.nec-port[aria-pressed="true"]');
    return button;
  } } };
  const start = { nodeId: 'input', portId: 'out', direction: 'out' };
  change(start, { source: 'touch', canvas });
  assert.deepEqual(calls, [true]);

  // A second tap may cancel or finish a connection. Do not steal focus then.
  change(null, { source: 'touch', canvas });
  for (const source of ['keyboard', 'api', 'cancel', 'mouse']) {
    change(start, { source, canvas });
  }
  assert.deepEqual(calls, [true]);
  canvas.element.querySelector = () => null;
  change(start, { source: 'touch', canvas });
  assert.deepEqual(calls, [true]);
});
