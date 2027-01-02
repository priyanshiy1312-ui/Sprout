// Pure planner helpers shared by the application and the regression tests.
export const ENERGY = {
  low: { visible: 2, focusMinutes: 10 },
  okay: { visible: 4, focusMinutes: 25 },
  great: { visible: Infinity, focusMinutes: 25 },
};

export function visibleTasks(tasks, energy) {
  return tasks.slice(0, (ENERGY[energy] || ENERGY.great).visible);
}

export function plantStage(tasks) {
  if (tasks.length === 0) return 0;
  return Math.min(4, Math.round((tasks.filter(task => task.done).length / tasks.length) * 4));
}

export function parseTasks(text, idFactory = () => Date.now()) {
  return text.split('\n').map(line => line.trim()).filter(Boolean).map((line, index) => {
    const parts = line.split('|').map(value => value.trim());
    let title = parts[0], subject = 'General';
    const colon = title.indexOf(':');
    if (colon > 0 && colon <= 20) {
      subject = title.slice(0, colon).trim();
      title = title.slice(colon + 1).trim();
    }
    if (!title) return null;
    return {
      id: idFactory() + index,
      s: subject,
      t: title,
      m: Math.min(180, Math.max(5, parseInt(parts[1], 10) || 25)),
      tiny: parts[2] || 'Start with just 10 minutes: ' + title,
      done: false,
      
    };
  }).filter(Boolean);
}

export function moveTask(tasks, id, direction) {
  const next = [...tasks];
  const index = next.findIndex(task => task.id == id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function toggleTask(tasks, id, done) {
  return tasks.map(task => task.id == id ? { ...task, done } : task);
}

export function deleteTask(tasks, id) {
  return tasks.filter(task => task.id != id);
}

export function updateTaskActualTime(tasks, id, actualM) {
  return tasks.map(task => task.id == id ?{...task, actualM } : task);
}
const PRIORITY_ORDER = {
  high: 0,
  medium: 1,
  low: 2,
};

export function filterAndSortTasks(tasks, filters = {}) {
  const {
    search = '',
    subject = 'all',
    status = 'all',
    priorities = ['low', 'medium', 'high'],
    sortDuration = 'default',
    sortPriority = 'default'
  } = filters;

  const query = search.trim().toLowerCase();

  const result = tasks.filter(task => {
    const matchesSearch =
      !query || (task.t || '').toLowerCase().includes(query);

    const matchesSubject =
      subject === 'all' || task.s === subject;

    const matchesStatus =
      status === 'all' ||
      (status === 'completed' && task.done) ||
      (status === 'pending' && !task.done);

    const taskPriorityValue = (task.priority || 'medium').toLowerCase();
    const matchesPriority = priorities.includes(taskPriorityValue);

    return matchesSearch && matchesSubject && matchesStatus && matchesPriority;
  });

  return result.sort((a, b) => {
    if (sortPriority !== 'default') {
      const priorityA = PRIORITY_ORDER[(a.priority || 'medium').toLowerCase()] ?? 1;
      const priorityB = PRIORITY_ORDER[(b.priority || 'medium').toLowerCase()] ?? 1;

      const priorityDifference =
        sortPriority === 'asc'
          ? priorityA - priorityB
          : priorityB - priorityA;

      if (priorityDifference !== 0) return priorityDifference;
    }

    if (sortDuration === 'asc') {
      return (Number(a.m) || 25) - (Number(b.m) || 25);
    }

    if (sortDuration === 'desc') {
      return (Number(b.m) || 25) - (Number(a.m) || 25);
    }

    return 0;
  });
}

export function taskKey(task) {
  const clean = value =>
    String(value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

  const subject = clean(task?.s) || 'general';
  return subject + '\u0000' + clean(task?.t);
}

export function findDuplicateTasks(tasks, candidates, ignoreId = null) {
  const seen = new Set(
    tasks
      .filter(task => ignoreId == null || task.id != ignoreId)
      .map(taskKey)
  );

  return candidates.filter(task => {
    const key = taskKey(task);
    const duplicate = seen.has(key);
    seen.add(key);
    return duplicate;
  });
}
