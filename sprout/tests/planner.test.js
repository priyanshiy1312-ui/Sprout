import { describe, expect, it } from 'vitest';
import {
  deleteTask,
  findDuplicateTasks,
  filterAndSortTasks,
  moveTask,
  parseTasks,
  plantStage,
  taskKey,
  toggleTask,
  visibleTasks
} from '../src/planner.js';
const tasks = Array.from({ length: 6 }, (_, index) => ({
  id: index + 1, s: 'Maths', t: 'Task ' + (index + 1),
  tiny: 'Step ' + (index + 1), done: false,
}));

describe('task management and energy adaptation', () => {
  it('parses bulk tasks, subjects, custom duration and tiny steps', () => {
    expect(parseTasks('Maths: Integrals | 30 | Do one example\nRead chapter', () => 100))
      .toEqual([
        { id: 100, s: 'Maths', t: 'Integrals', m: 30, tiny: 'Do one example', done: false },
        { id: 101, s: 'General', t: 'Read chapter', m: 25,
          tiny: 'Start with just 10 minutes: Read chapter', done: false },
      ]);
  });

  it('clamps minutes and ignores empty task names', () => {
    const result = parseTasks('Maths:   \nRead | 999\nReview | 1', () => 4);
    expect(result).toHaveLength(2);
    expect(result.map(task => task.m)).toEqual([180, 5]);
  });

  it('reorders tasks and leaves out-of-range moves unchanged', () => {
    const moved = moveTask(tasks, 2, -1);
    expect(moved.map(task => task.id)).toEqual([2, 1, 3, 4, 5, 6]);
    expect(moveTask(tasks, 1, -1)).toEqual(tasks);
    expect(moveTask(tasks, 6, 1)).toEqual(tasks);
    expect(tasks[0].id).toBe(1); // Original array is not mutated.
  });

  it('toggles completion, removes tasks and updates growth', () => {
    const changed = toggleTask(tasks.slice(0, 2), 1, true);
    expect(changed[0].done).toBe(true);
    expect(tasks[0].done).toBe(false);
    expect(plantStage(changed)).toBe(2);
    expect(plantStage([])).toBe(0);
    expect(plantStage(toggleTask([changed[0]], 1, true))).toBe(4);
    expect(deleteTask(changed, 1)).toEqual([changed[1]]);
  });

  it('shows only the first 2, 4 or all tasks based on energy', () => {
    expect(visibleTasks(tasks, 'low')).toHaveLength(2);
    expect(visibleTasks(tasks, 'okay')).toHaveLength(4);
    expect(visibleTasks(tasks, 'great')).toHaveLength(6);
    expect(visibleTasks(tasks, null)).toHaveLength(6);
    expect(visibleTasks(tasks, 'low').map(task => task.tiny)).toEqual(['Step 1', 'Step 2']);
  });

  it('detects duplicate tasks by normalized title and subject, including within a batch', () => {
    const existing = [
      { id: 1, s: 'Maths', t: 'Integrals' },
      { id: 2, s: 'Physics', t: 'Integrals' },
      { id: 3, s: 'General', t: 'Read chapter' },
    ];
    expect(findDuplicateTasks(existing, [{ s: ' maths ', t: '  Integrals ' }])).toHaveLength(1);
    expect(findDuplicateTasks(existing, [{ s: '', t: 'read   chapter' }])).toHaveLength(1);
    expect(findDuplicateTasks(existing, [{ s: 'History', t: 'Integrals' }])).toEqual([]);
    expect(findDuplicateTasks([], [
      { id: 4, s: 'Maths', t: 'Vectors' },
      { id: 5, s: 'maths', t: 'vectors' },
    ])).toEqual([{ id: 5, s: 'maths', t: 'vectors' }]);
    expect(findDuplicateTasks(existing, [{ s: 'Maths', t: 'Integrals' }], 1)).toEqual([]);
    expect(taskKey({ s: '  General  ', t: ' Read  chapter ' })).toBe(taskKey({ t: 'read chapter' }));
  });
});

describe('task search, filtering and sorting', () => {
  const sampleTasks = [
    { id: 1, s: 'Maths', t: 'Integration', m: 30, priority: 'high', done: false },
    { id: 2, s: 'Biology', t: 'Cell Structure', m: 15, priority: 'low', done: true },
    { id: 3, s: 'Maths', t: 'Algebra', m: 10, priority: 'medium', done: false },
    { id: 4, s: 'Physics', t: 'Mechanics', m: 45, priority: 'high', done: true },
    { id: 5, s: 'Biology', t: 'Genetics', m: 20, priority: 'medium', done: false },
  ];

  it('searches task titles without case sensitivity', () => {
    expect(
      filterAndSortTasks(sampleTasks, { search: 'CELL' }).map(t => t.id)
    ).toEqual([2]);
  });

  it('filters tasks by subject', () => {
    expect(
      filterAndSortTasks(sampleTasks, { subject: 'Maths' }).map(t => t.id)
    ).toEqual([1, 3]);
  });

  it('filters completed and pending tasks', () => {
    expect(
      filterAndSortTasks(sampleTasks, { status: 'completed' }).map(t => t.id)
    ).toEqual([2, 4]);

    expect(
      filterAndSortTasks(sampleTasks, { status: 'pending' }).map(t => t.id)
    ).toEqual([1, 3, 5]);
  });

  it('combines search, subject and completion filters', () => {
    expect(
      filterAndSortTasks(sampleTasks, {
        search: 'gen',
        subject: 'Biology',
        status: 'pending',
      }).map(t => t.id)
    ).toEqual([5]);
  });

  it('sorts by duration in ascending and descending order', () => {
    expect(
      filterAndSortTasks(sampleTasks, { sortDuration: 'asc' })
        .map(t => t.id)
    ).toEqual([3, 2, 5, 1, 4]);

    expect(
      filterAndSortTasks(sampleTasks, { sortDuration: 'desc' })
        .map(t => t.id)
    ).toEqual([4, 1, 5, 2, 3]);
  });

  it('sorts by priority in both directions', () => {
    expect(
      filterAndSortTasks(sampleTasks, { sortPriority: 'asc' })
        .map(t => t.id)
    ).toEqual([1, 4, 3, 5, 2]);

    expect(
      filterAndSortTasks(sampleTasks, { sortPriority: 'desc' })
        .map(t => t.id)
    ).toEqual([2, 3, 5, 1, 4]);
  });

  it('preserves original tasks and restores default order', () => {
    const originalIds = sampleTasks.map(t => t.id);

    const sorted = filterAndSortTasks(sampleTasks, {
      sortDuration: 'asc',
    });

    expect(sorted.map(t => t.id)).not.toEqual(originalIds);
    expect(sampleTasks.map(t => t.id)).toEqual(originalIds);

    expect(
      filterAndSortTasks(sampleTasks, { sortDuration: 'default' }).map(t => t.id)
    ).toEqual(originalIds);
  });

  it('supports duration and priority sorting independently', () => {
  const durationSorted = filterAndSortTasks(sampleTasks, {
    sortDuration: 'asc',
  });

  const prioritySorted = filterAndSortTasks(sampleTasks, {
    sortPriority: 'asc',
  });

  expect(durationSorted.map(t => t.id)).toEqual([3, 2, 5, 1, 4]);
  expect(prioritySorted.map(t => t.id)).toEqual([1, 4, 3, 5, 2]);
});

it('combines priority and duration sorting', () => {
  expect(
    filterAndSortTasks(sampleTasks, {
      sortPriority: 'asc',
      sortDuration: 'asc',
    }).map(t => t.id)
  ).toEqual([1, 4, 3, 5, 2]);
});
});
