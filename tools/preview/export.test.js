import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { formatExport } from './export.js';

test('formatExport preserves milestone flag', () => {
  const result = formatExport([
    {
      id: 'heart-milestone',
      name: 'Heart',
      description: 'A milestone board.',
      milestone: true,
      layout: [[null, 'red']],
      bench: [{ color: 'red', ammo: 1 }],
    },
  ]);

  assert.match(result, /milestone: true/);
});

test('formatExport escapes single quotes and backslashes in id, name, and description', () => {
  const result = formatExport([
    {
      id: "bob's-level\\1",
      name: "Bob's \\ Level",
      description: "Don't miss the '\\' turn!",
      layout: [['red']],
      bench: [{ color: 'red', ammo: 1 }],
    },
  ]);

  assert.match(result, /id: 'bob\\'s-level\\\\1'/);
  assert.match(result, /name: 'Bob\\'s \\\\ Level'/);
  assert.match(result, /description: 'Don\\'t miss the \\'\\\\\\' turn!'/);
});
