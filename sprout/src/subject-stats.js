// Subject-wise study time for the last 7 days, built from saved focus sessions.
const keyOf = name => String(name || '').trim().toLowerCase();

export function lastSevenDays(todayKey) {
  const today = Date.parse(`${todayKey}T00:00:00Z`);
  return Array.from({ length: 7 }, (_, i) => new Date(today - i * 86400000).toISOString().slice(0, 10));
}

export function weeklySubjectStats(history, subjects, todayKey) {
  const days = new Set(lastSevenDays(todayKey));
  const rows = new Map();
  const add = name => {
    const key = keyOf(name);
    if (key && !rows.has(key)) rows.set(key, { name: String(name).trim(), seconds: 0 });
    return rows.get(key);
  };
  subjects.forEach(add);
  const studied = new Set();
  let unassigned = 0;
  let total = 0;
  for (const item of history) {
    // Cancelled means the student discarded the session.
    if (!days.has(item.date) || item.status === 'cancelled') continue;
    const seconds = item.elapsedSeconds ?? item.durationMinutes * 60;
    const row = add(item.subject);
    if (row) row.seconds += seconds;
    else unassigned += seconds;
    total += seconds;
    studied.add(item.date);
  }
  const list = [...rows.values()].sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name));
  const max = list[0]?.seconds || 0;
  const min = list.at(-1)?.seconds ?? 0;
  const named = seconds => list.filter(row => row.seconds === seconds).map(row => row.name);
  const comparable = max > 0 && max !== min;
  return {
    rows: list,
    unassigned,
    total,
    daysStudied: studied.size,
    most: max > 0 ? named(max) : [],
    least: comparable ? named(min) : [],
  };
}

export function formatStudyTime(seconds) {
  if (seconds > 0 && seconds < 60) return 'under 1 min';
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}