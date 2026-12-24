// "2h 15m", "12m" or "under a minute". Used for "resets in ..." hints.
export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 60_000) return 'under a minute';

  const totalMinutes = Math.round(ms / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

// When the greeting is followed by a name ("Still up, Sajid"), it must not contain its own comma.
export function getGreeting(date: Date = new Date(), withName = false): string {
  const hour = date.getHours();
  if (hour < 5) return withName ? 'Still up' : 'Hello, night owl';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getFirstName(fullName?: string): string {
  const first = fullName?.trim().split(/\s+/)[0] ?? '';
  // Names typed in lowercase still look right in a greeting.
  return first.charAt(0).toUpperCase() + first.slice(1);
}
