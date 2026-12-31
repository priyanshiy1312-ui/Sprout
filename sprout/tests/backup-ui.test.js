import { expect, it, vi } from 'vitest';
import { createStudyBackup } from '../src/data-backup.js';
import html from '../index.html?raw';

it('validates before confirmation and keeps My tasks intact on cancellation or a failed write', async () => {
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {} }));
  vi.stubGlobal('scrollTo', vi.fn());
  const confirm = vi.fn(() => false);
  vi.stubGlobal('confirm', confirm);
  localStorage.setItem('sprout.v1', JSON.stringify({ tasks: [], name: 'Original', hist: [] }));
  history.replaceState(null, '', '#/plan');
  await import('../src/main.js');
  await vi.waitFor(() => expect(document.querySelector('#import-backup-file')).toBeTruthy());
  const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL() { return 'blob:test'; }
    static revokeObjectURL() {}
  });
  document.querySelector('[data-a="export-history"]').click();
  expect(download.mock.instances[0].download).toMatch(/^sprout-task-history-\d{4}-\d{2}-\d{2}\.csv$/);
  download.mockRestore();
  const saved = localStorage.getItem('sprout.v1');
  const input = document.querySelector('#import-backup-file');
  const upload = async text => {
    Object.defineProperty(input, 'files', { configurable: true, value: [{ text: async () => text }] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(localStorage.getItem('sprout.v1')).toBe(saved);
  };
  await upload('<img src=x>');
  expect(confirm).not.toHaveBeenCalled();
  expect(document.querySelector('#backup-feedback').textContent).toMatch(/rejected/i);
  const file = JSON.stringify(createStudyBackup({ name: 'Replacement', tasks: [{ id: 1, t: '<img id=unsafe>', s: 'Math', done: false, m: 25 }] }));
  await upload(file);
  expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/replace/i));
  confirm.mockReturnValue(true);
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  await upload(file);
  expect(document.querySelector('#backup-feedback').textContent).toMatch(/save/i);
  write.mockRestore();
  Object.defineProperty(input, 'files', { value: [{ text: async () => file }] });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await vi.waitFor(() => expect(document.querySelector('#main').textContent).toContain('<img id=unsafe>'));
  expect(document.querySelector('#unsafe')).toBeNull();
  expect(JSON.parse(localStorage.getItem('sprout.v1')).name).toBe('Replacement');
});
