/**
 * Caption and discovery labels for the owner "View all 25 windows" overview.
 * Personal notes take priority; topic/template text is only a fallback.
 * Keep in sync with the match-grid rendering in public/studio.js.
 */
export function overviewSnippet(text, max = 100) {
  const value = String(text || '').trim();
  if (value.length <= max) return value;
  return value.slice(0, max - 1).trimEnd() + '…';
}

export function overviewCaption(day, door) {
  const note = String(door?.note || '').trim();
  if (note) return day + ' Dec · ' + overviewSnippet(note);
  const topic = String(door?.category || '').trim() || 'Christmas';
  return day + ' Dec · ' + topic;
}

const matchTypeLabels = {
  full: 'Full interest match',
  related: 'Related interest',
  festive: 'Christmas artwork',
};

/**
 * Secondary discovery labels for a tile. When a personal note is saved,
 * omit topic match tags so template interests do not linger in the overview.
 */
export function overviewDiscoveryLabels(door) {
  const note = String(door?.note || '').trim();
  if (note) return { matchType: '', matched: '' };
  const matchType = matchTypeLabels[door?.media?.matchType] || '';
  const matched = door?.media?.matched?.length ? 'Matched: ' + door.media.matched.join(', ') : '';
  return { matchType, matched };
}
