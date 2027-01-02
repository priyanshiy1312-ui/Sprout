
export const MIN_ACTUAL_MINUTES = 1;
export const MAX_ACTUAL_MINUTES = 600;

export function normalizeActualMinutes(value) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(MAX_ACTUAL_MINUTES, Math.max(MIN_ACTUAL_MINUTES, n));
}

export function estimatedMinutes(task) {
  return Math.min(180, Math.max(5, Number.parseInt(task?.m, 10) || 25));
}

export function compareTaskTime(task) {
  const estimated = estimatedMinutes(task);
  const actual = normalizeActualMinutes(task?.actualM);
  if (actual == null) return null;
  return { estimated, actual, difference: actual - estimated };
}

export function formatDifference(diff) {
  if (diff === 0) return "on time";
  return diff > 0 ? `+${diff} min over` : `${Math.abs(diff)} min under`;
}

export function summarizeTimeUsage(tasks = []) {
  const compared = tasks.map(compareTaskTime).filter(Boolean);
  const totalEstimated = compared.reduce((sum, x) => sum + x.estimated, 0);
  const totalActual = compared.reduce((sum, x) => sum + x.actual, 0);
  return {
    count: compared.length,
    totalEstimated,
    totalActual,
    difference: totalActual - totalEstimated,
    averageDifference: compared.length
      ? Math.round((totalActual - totalEstimated) / compared.length)
      : 0,
  };
}