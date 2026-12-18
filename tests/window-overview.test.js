/**
 * "View all 25 windows" must show saved personal notes, not leftover
 * template/topic captions, when a window has a custom note.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { overviewCaption, overviewDiscoveryLabels } from '../lib/window-overview.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const studio = readFileSync(join(root, 'public/studio.js'), 'utf8');

test('overview caption prefers a saved personal note over the topic', () => {
  assert.equal(
    overviewCaption(3, { note: 'Rochester Cathedral at dusk.', category: 'Science and engineering' }),
    '3 Dec · Rochester Cathedral at dusk.'
  );
  assert.equal(
    overviewCaption(1, { note: '  classic cars for Paul  ', category: 'classic cars' }),
    '1 Dec · classic cars for Paul'
  );
  const long = 'A'.repeat(120);
  assert.equal(overviewCaption(5, { note: long, category: 'classic cars' }), '5 Dec · ' + 'A'.repeat(99) + '…');
});

test('overview caption falls back to the topic when there is no personal note', () => {
  assert.equal(overviewCaption(7, { note: '', category: 'Science and engineering' }), '7 Dec · Science and engineering');
  assert.equal(overviewCaption(12, { note: '   ', category: 'classic cars' }), '12 Dec · classic cars');
  assert.equal(overviewCaption(25, { note: '', category: '' }), '25 Dec · Christmas');
  assert.equal(overviewCaption(2, {}), '2 Dec · Christmas');
});

test('discovery labels are omitted when a personal note is saved', () => {
  const withNote = overviewDiscoveryLabels({
    note: 'A walk around Rochester Cathedral.',
    category: 'Science and engineering',
    media: { matchType: 'full', matched: ['science', 'engineering'] },
  });
  assert.deepEqual(withNote, { matchType: '', matched: '' });

  const withoutNote = overviewDiscoveryLabels({
    note: '',
    category: 'classic cars',
    media: { matchType: 'related', matched: ['cars', 'classic'] },
  });
  assert.equal(withoutNote.matchType, 'Related interest');
  assert.equal(withoutNote.matched, 'Matched: cars, classic');

  const festive = overviewDiscoveryLabels({
    note: null,
    media: { matchType: 'festive' },
  });
  assert.equal(festive.matchType, 'Christmas artwork');
  assert.equal(festive.matched, '');
});

test('studio match grid uses personal notes before template topics', () => {
  const display = studio.slice(studio.indexOf('function display(c)'), studio.indexOf('async function work(action)'));
  assert.match(display, /personalNote=String\(d\.note\|\|''\)\.trim\(\)/);
  assert.match(display, /snippet=personalNote\?\(personalNote\.length>100/);
  assert.match(display, /name\.textContent=\(i\+1\)\+' Dec · '\+snippet/);
  assert.ok(
    display.includes('if(!personalNote)'),
    'template match tags must only render when there is no personal note'
  );
  assert.ok(
    !/name\.textContent=\(i\+1\)\+' Dec · '\+d\.category/.test(display),
    'match tiles must not hard-code the topic as the caption'
  );
});
