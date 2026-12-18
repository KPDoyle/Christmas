/**
 * Custom window photo loading should not flash stock/topic art, and opened
 * door tiles should not swap to the three built-in Christmas paintings when a
 * personal photo is present.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = readFileSync(join(root, 'public/app.js'), 'utf8');
const css = readFileSync(join(root, 'public/style.css'), 'utf8');
const recipients = readFileSync(join(root, 'api/recipients.js'), 'utf8');

test('card API omits stock background and media when a window has an uploaded photo', () => {
  assert.match(recipients, /hasPhoto/);
  assert.match(recipients, /media:hasPhoto\?null:door\.media/);
  assert.match(recipients, /background:hasPhoto\?''/);
  assert.match(recipients, /filled/);
});

test('openDay reveals postcard art only after confirming there is no uploaded photo', () => {
  const openDay = app.slice(app.indexOf('async function openDay'), app.indexOf("el('popup').addEventListener"));
  assert.match(openDay, /removeAttribute\('style'\)/);
  assert.match(openDay, /card\.hasPhoto===false/);
  assert.ok(
    openDay.indexOf("el('photo').hidden=false") < openDay.indexOf("setProperty('--postcard-art'"),
    'uploaded photo must be shown before any postcard-art assignment in the no-photo fallback'
  );
  assert.ok(
    openDay.indexOf('if(r.ok)') < openDay.indexOf("setProperty('--postcard-art'"),
    'stock postcard art must only be set on the no-photo fallback path'
  );
});

test('opened doors with personal photos do not use the stock painting scenes', () => {
  assert.match(app, /function showOpened/);
  assert.match(app, /doorHasPersonalPhoto/);
  assert.match(app, /classList\.add\('personal'\)/);
  assert.match(app, /removeProperty\('--picture'\)/);
  assert.match(css, /\.street \.door\.opened\.personal/);
  assert.match(css, /\.street \.door\.opened\[style\*="--uploaded-photo"\]/);
  for (const scene of [
    'village-christmas-carollers',
    'victorian-christmas-by-the-fireside',
    'christmas-eve-in-london',
  ]) {
    assert.match(app, new RegExp(scene));
  }
});
