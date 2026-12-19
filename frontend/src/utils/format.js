/** "just now", "5 min ago", "3 h ago", "2 d ago" */
export function formatRelative(iso, now = new Date()) {
  const diff = Math.max(0, (now - new Date(iso)) / 1000);
  if (diff < 45) return 'just now';
  if (diff < 3600) return `${Math.round(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
  return `${Math.round(diff / 86400)} d ago`;
}

/** Short timezone name of the user's browser, e.g. "IST". */
export function timeZoneName(date = new Date()) {
  const part = new Intl.DateTimeFormat([], { timeZoneName: 'short' })
    .formatToParts(date)
    .find((p) => p.type === 'timeZoneName');
  return part ? part.value : '';
}
