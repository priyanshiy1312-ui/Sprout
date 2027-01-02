// Optional AI-assisted study plan generation with strict constraint validation
// and a deterministic local fallback. No API keys or secrets live in client code.
import { calendar, localDateKey } from './recurrence.js';
import { deadlineInfo, taskPriority } from './prioritization.js';

export const MIN_AVAILABLE_HOURS = 0.5;
export const MAX_AVAILABLE_HOURS = 12;
export const MAX_GOALS_LENGTH = 1000;
export const DEFAULT_TIMEOUT_MS = 10_000;

const PRIORITIES = ['high', 'medium', 'low'];
const URGENCY_ORDER = ['overdue', 'today', 'soon', 'later'];

export const ENERGY_PROFILES = Object.freeze({
  low: {
    blockMinutes: 10,
    maxTasks: 3,
    maxShare: 0.75,
    label: 'Low',
    hint: 'Short, gentle steps with breathing room between tasks.',
  },
  okay: {
    blockMinutes: 25,
    maxTasks: 5,
    maxShare: 0.9,
    label: 'Okay',
    hint: 'Balanced 25-minute focus blocks ordered by priority and deadline.',
  },
  great: {
    blockMinutes: 35,
    maxTasks: 7,
    maxShare: 1.0,
    label: 'Great',
    hint: 'Full focus blocks prioritizing urgent deadlines and high-priority subjects.',
  },
});

const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 };
const URGENCY_BONUS = { overdue: 3, today: 2, soon: 1, later: 0 };

function cleanText(value, maxLen = 120) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function clampMinutes(value, fallback = 25) {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(180, Math.max(5, Math.round(num)));
}

export function validatePlanEndpoint(rawEndpoint) {
  const text = String(rawEndpoint ?? '').trim();
  if (!text) return null;
  if (text.startsWith('/') && !text.startsWith('//')) return text;
  try {
    const parsed = new URL(text);
    if (parsed.username || parsed.password) return null;
    if (parsed.protocol === 'https:') return parsed.href;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function validateRequirements(input, today) {
  const src = input && typeof input === 'object' ? input : {};
  const goals = cleanText(src.goals, MAX_GOALS_LENGTH);
  if (!goals) {
    return { value: null, field: 'goals', error: 'Describe your study goal to generate a plan.' };
  }

  const hoursRaw = String(src.availableHours ?? '').trim();
  const availableHours = Number(hoursRaw);
  if (!hoursRaw || !Number.isFinite(availableHours) || availableHours < MIN_AVAILABLE_HOURS || availableHours > MAX_AVAILABLE_HOURS) {
    return {
      value: null,
      field: 'availableHours',
      error: `Available time must be between ${MIN_AVAILABLE_HOURS} and ${MAX_AVAILABLE_HOURS} hours.`,
    };
  }

  const energy = Object.hasOwn(ENERGY_PROFILES, src.energy) ? src.energy : 'okay';

  const rawSubjects = Array.isArray(src.subjects) ? src.subjects : [];
  const subjects = [];
  for (const row of rawSubjects) {
    if (!row || typeof row !== 'object') continue;
    const name = cleanText(row.name, 60);
    if (!name) continue;
    const priority = PRIORITIES.includes(row.priority) ? row.priority : 'medium';
    const deadlineText = String(row.deadline ?? '').trim();
    if (deadlineText && !calendar(deadlineText)) {
      return {
        value: null,
        field: 'deadline',
        error: `Choose a valid deadline date for ${name} or leave it blank.`,
      };
    }
    subjects.push({ name, priority, deadline: deadlineText || null });
  }

  if (!subjects.length) {
    return {
      value: null,
      field: 'subject',
      error: 'Add at least one subject to include in your study plan.',
    };
  }

  const validToday = calendar(today) ? today : localDateKey(new Date());
  return {
    value: { goals, availableHours, energy, subjects, today: validToday },
    field: null,
    error: null,
  };
}

export function sortSubjectsByUrgency(subjects, today) {
  return subjects
    .map((subject, index) => {
      const info = deadlineInfo({ deadline: subject.deadline }, today);
      const priority = taskPriority(subject);
      return { ...subject, priority, ...info, index };
    })
    .sort((a, b) =>
      URGENCY_ORDER.indexOf(a.urgency) - URGENCY_ORDER.indexOf(b.urgency) ||
      PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority) ||
      (a.days === b.days ? 0 : a.days - b.days) ||
      a.index - b.index
    );
}

export function normalizePlanItems(rawItems, maxMinutes, { enforceBudget = true } = {}) {
  if (!Array.isArray(rawItems)) return [];
  const budget = Number.isFinite(maxMinutes) && maxMinutes > 0 ? Math.round(maxMinutes) : Infinity;
  const result = [];
  let used = 0;

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const t = cleanText(raw.t ?? raw.title, 120);
    if (!t) continue;
    const s = cleanText(raw.s ?? raw.subject, 60) || 'General';
    let m = clampMinutes(raw.m ?? raw.minutes, 25);
    const included = raw.included !== false;

    if (enforceBudget && included) {
      const remaining = budget - used;
      if (remaining < 5) break;
      if (m > remaining) m = remaining;
      used += m;
    }

    const tiny = cleanText(raw.tiny ?? raw.firstStep, 160) || `Start with just 10 minutes: ${t}`;
    const priority = PRIORITIES.includes(raw.priority) ? raw.priority : 'medium';
    const rawDeadline = String(raw.deadline ?? '').trim();
    const deadline = rawDeadline && calendar(rawDeadline) ? rawDeadline : null;
    const notes = cleanText(raw.notes, 300);

    result.push({
      t,
      s,
      m,
      tiny,
      priority,
      deadline,
      ...(notes ? { notes } : {}),
      included,
    });
  }

  return result;
}

function buildGoalLabel(subject, goals, energy) {
  const shortGoal = goals.length > 60 ? `${goals.slice(0, 57).trim()}...` : goals;
  if (energy === 'low') {
    if (subject.urgency === 'overdue' || subject.urgency === 'today') {
      return `Quick check-in: ${subject.name} essentials`;
    }
    return `Light review of ${subject.name}`;
  }
  if (subject.urgency === 'overdue') {
    return `Catch up on urgent ${subject.name} work`;
  }
  if (subject.urgency === 'today') {
    return `Finish today’s ${subject.name} priority`;
  }
  if (subject.urgency === 'soon') {
    return `Prepare ${subject.name} before deadline`;
  }
  if (subject.priority === 'high') {
    return `Focused ${subject.name} block: ${shortGoal}`;
  }
  return `Review and practice ${subject.name}`;
}

export function generateFallbackPlan(requirements, { reason = 'local' } = {}) {
  const profile = ENERGY_PROFILES[requirements.energy] || ENERGY_PROFILES.okay;
  const availableMinutes = Math.round(requirements.availableHours * 60);
  const usableBudget = Math.max(5, Math.floor(availableMinutes * profile.maxShare));
  const sorted = sortSubjectsByUrgency(requirements.subjects, requirements.today);

  const taskCap = Math.min(profile.maxTasks, Math.max(1, Math.floor(usableBudget / Math.min(profile.blockMinutes, 10))));
  const selected = [];
  for (let i = 0; i < taskCap; i += 1) {
    selected.push(sorted[i % sorted.length]);
  }

  const weights = selected.map(s => (PRIORITY_WEIGHT[s.priority] || 1) + (URGENCY_BONUS[s.urgency] || 0));
  const weightSum = weights.reduce((sum, w) => sum + w, 0) || 1;
  const rawMinutes = selected.map((_, i) => Math.max(5, Math.round((usableBudget * weights[i]) / weightSum / 5) * 5));

  // Ensure total scheduled minutes never exceed available budget
  let total = rawMinutes.reduce((sum, m) => sum + m, 0);
  let idx = rawMinutes.length - 1;
  while (total > usableBudget && idx >= 0) {
    const excess = total - usableBudget;
    const reducible = Math.max(0, rawMinutes[idx] - 5);
    const take = Math.min(excess, reducible);
    rawMinutes[idx] -= take;
    total -= take;
    idx -= 1;
  }

  const goalExcerpt = cleanText(requirements.goals, 80);
  const counts = new Map();
  const rawItems = selected.map((subject, i) => {
    const occurrence = (counts.get(subject.name) || 0) + 1;
    counts.set(subject.name, occurrence);
    const baseTitle = buildGoalLabel(subject, requirements.goals, requirements.energy);
    const title = occurrence > 1 ? `${baseTitle} (part ${occurrence})` : baseTitle;
    const stepMinutes = Math.min(10, rawMinutes[i]);
    const tiny = `Spend ${stepMinutes} min opening ${subject.name} notes and picking one step.`;
    const notes = `Goal: ${goalExcerpt}${subject.deadline ? ` · Target: ${subject.deadline}` : ''}`;
    return {
      t: title,
      s: subject.name,
      m: rawMinutes[i],
      tiny,
      priority: subject.priority,
      deadline: subject.deadline,
      notes,
      included: true,
    };
  });

  const items = normalizePlanItems(rawItems, availableMinutes, { enforceBudget: true });
  const totalMinutes = items.reduce((sum, item) => sum + (item.included ? item.m : 0), 0);

  const notices = {
    unconfigured: 'Generated with Sprout’s local planner (no AI service endpoint configured).',
    unavailable: 'AI service is currently unavailable. Generated a fallback plan using your goals, priorities, deadlines, and energy level.',
    timeout: 'AI service took too long to respond. Generated a fallback plan locally.',
    'invalid-response': 'AI service returned an unexpected format. Generated a fallback plan locally.',
    local: 'Generated with Sprout’s local smart planner.',
  };

  return {
    source: 'fallback',
    reason,
    notice: notices[reason] || notices.local,
    summary: `${profile.label}-energy plan: ${items.length} ${items.length === 1 ? 'task' : 'tasks'} (${totalMinutes} of ${availableMinutes} min). ${profile.hint}`,
    items,
    totalMinutes,
    availableMinutes,
  };
}

export async function generateStudyPlan(requirements, options = {}) {
  const envEndpoint = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_AI_PLANNER_ENDPOINT : '';
  const safeEndpoint = validatePlanEndpoint(options.endpoint ?? envEndpoint);
  const fetchFn = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
  const availableMinutes = Math.round(requirements.availableHours * 60);

  if (!safeEndpoint || !fetchFn) {
    return generateFallbackPlan(requirements, { reason: 'unconfigured' });
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const response = await fetchFn(safeEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        goals: requirements.goals,
        availableHours: requirements.availableHours,
        availableMinutes,
        energy: requirements.energy,
        today: requirements.today,
        subjects: sortSubjectsByUrgency(requirements.subjects, requirements.today).map(s => ({
          name: s.name,
          priority: s.priority,
          deadline: s.deadline,
        })),
      }),
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (!response || !response.ok) {
      return generateFallbackPlan(requirements, { reason: 'unavailable' });
    }

    const data = await response.json();
    const rawItems = Array.isArray(data?.items) ? data.items : Array.isArray(data?.tasks) ? data.tasks : null;
    if (!rawItems) {
      return generateFallbackPlan(requirements, { reason: 'invalid-response' });
    }

    const items = normalizePlanItems(rawItems, availableMinutes, { enforceBudget: true });
    if (!items.length) {
      return generateFallbackPlan(requirements, { reason: 'invalid-response' });
    }

    const totalMinutes = items.reduce((sum, item) => sum + (item.included ? item.m : 0), 0);
    const summary = cleanText(data.summary, 240) ||
      `AI-generated plan: ${items.length} ${items.length === 1 ? 'task' : 'tasks'} (${totalMinutes} of ${availableMinutes} min).`;

    return {
      source: 'ai',
      reason: 'ai',
      notice: 'Generated by the configured AI service. Review and edit any item before saving.',
      summary,
      items,
      totalMinutes,
      availableMinutes,
    };
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'timeout' : 'unavailable';
    return generateFallbackPlan(requirements, { reason });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function planItemsToTasks(items, idFactory = () => Date.now()) {
  const baseId = idFactory();
  const included = Array.isArray(items) ? items.filter(item => item && item.included !== false && cleanText(item.t, 120)) : [];
  return included.map((item, index) => {
    const t = cleanText(item.t, 120);
    const s = cleanText(item.s, 60) || 'General';
    const m = clampMinutes(item.m, 25);
    const tiny = cleanText(item.tiny, 160) || `Start with just 10 minutes: ${t}`;
    const priority = PRIORITIES.includes(item.priority) ? item.priority : 'medium';
    const deadline = item.deadline && calendar(item.deadline) ? item.deadline : null;
    const notes = cleanText(item.notes, 300);
    return {
      id: baseId + index,
      t,
      s,
      m,
      tiny,
      done: false,
      priority,
      deadline,
      ...(notes ? { notes } : {}),
    };
  });
}
