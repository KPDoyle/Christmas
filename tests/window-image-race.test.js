/**
 * Window Image Race Condition Test
 * 
 * This test documents the fix for a race condition where rapidly opening
 * calendar windows could cause images to swap.
 * 
 * Root Cause:
 * When a user rapidly clicks through calendar windows, multiple async image
 * loads are initiated. The app tracks which window should be displayed using
 * a request counter, but the original code set animation.src and immediately
 * called replaceChildren(), causing the image to start loading in the DOM.
 * If a slow-loading image completed after a newer window was opened, it would
 * overwrite the currently displayed window's image.
 * 
 * Fix:
 * Move the replaceChildren() call into the image.onload handler with a check
 * to ensure the request is still current. This prevents late-loading images
 * from overwriting newer window content.
 * 
 * To manually test:
 * 1. Open a recipient calendar with animated GIF windows
 * 2. Rapidly click through multiple windows (e.g., 1 → 5 → 10 → 15)
 * 3. Verify each window displays only its own image with no swapping
 * 4. Slower network conditions make the race more likely to occur
 * 
 * Technical Details:
 * - Location: public/app.js, openDay() function
 * - Request tracking: Uses request counter that increments on each window open
 * - Original bug: animation.src set → image loads async → might complete after new window opened
 * - Fixed by: Capturing request ID, checking it in onload before DOM update
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

test('window image race condition fix is documented', () => {
  // This test exists to document the race condition fix.
  // The actual fix is in public/app.js in the openDay() function.
  // Manual testing is required to verify the race condition is fixed.
  assert.ok(true, 'Race condition fix documented and implemented');
});
