// Optional account and cloud sync. Without configuration the app stays local-only.
import { createSync } from './sync.js';
import { getBrowserStorage, STORAGE_KEY } from './storage.js';

const TABLE = 'sprout_state';
const STATUS = {
  off: ['Sign in to sync', 'Sign in to study on more than one device. Sprout works without an account too.'],
  syncing: ['Syncing…', 'Syncing your progress…'],
  synced: ['Synced ✓', 'Your progress is up to date.'],
  waiting: ['Sync waiting', 'Changes from another device will appear once you finish what you are typing.'],
  offline: ['Offline', 'You are offline. Changes are saved here and will sync later.'],
  error: ['Sync error', 'Could not sync. Your changes are safe on this device and Sprout will retry.'],
  'other-account': ['Sync paused', 'This device holds another account’s data. What should happen to it?'],
};

// Vite drops the library from builds that have no project configured.
const loadSupabase = import.meta.env.VITE_SUPABASE_URL
  ? () => import('@supabase/supabase-js') : undefined;

export function supabaseRemote(client) {
  const table = async () => (await client).from(TABLE);
  return {
    async read(userId) {
      const { data, error } = await (await table())
        .select('data, version').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data;
    },
    async write(userId, data, version) {
      if (version === null) {
        const { error } = await (await table()).insert({ user_id: userId, data, version: 1 });
        if (error?.code === '23505') return false;
        if (error) throw error;
        return true;
      }
      // Matching on the old version stops one device overwriting another.
      const { data: rows, error } = await (await table()).update({ data, version: version + 1 })
        .eq('user_id', userId).eq('version', version).select('version');
      if (error) throw error;
      return rows.length > 0;
    },
  };
}

export function initCloudSync(host, {
  url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_ANON_KEY,
  load = loadSupabase,
} = {}) {
  if (!url || !key || !load) return { changed() {} };

  const $ = selector => document.querySelector(selector);
  const button = $('#account');
  const dialog = $('#account-dialog');
  const form = $('#account-form');
  const message = $('#account-message');
  let email = null;

  function render(status) {
    const [label, detail] = STATUS[status];
    button.textContent = label;
    $('#account-status').textContent = detail;
    form.hidden = Boolean(email);
    $('#account-signed').hidden = !email;
    $('#account-email-shown').textContent = email ? 'Signed in as ' + email : '';
    $('#account-choice').hidden = status !== 'other-account';
    $('#account-now').hidden = status === 'other-account';
  }

  let sync;
  const client = load().then(({ createClient }) => {
    const created = createClient(url, key, {
      auth: { flowType: 'pkce' },
      global: {
        // A request that never answers must not block later syncs.
        fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(15000) }),
      },
    });
    created.auth.onAuthStateChange((_event, session) => {
      email = session?.user.email ?? null;
      if (!session) render('off');
      sync.setUser(session?.user.id ?? null);
    });
    return created;
  });

  sync = createSync({
    ...host,
    storage: getBrowserStorage(),
    remote: supabaseRemote(client),
    onStatus: render,
    isOnline: () => navigator.onLine !== false,
    lock: navigator.locks && (run => navigator.locks.request('sprout-sync', run)),
  });

  button.hidden = false;
  render('off');
  client.catch(() => render('error'));

  const fail = error => {
    message.textContent = navigator.onLine === false
      ? 'You are offline. Try again when you are connected.' : error.message;
  };

  async function authenticate(create) {
    if (!form.reportValidity()) return;
    const credentials = { email: form.elements.email.value.trim(), password: form.elements.password.value };
    const controls = form.querySelectorAll('button');
    controls.forEach(control => { control.disabled = true; });
    message.textContent = '';
    try {
      const { auth } = await client;
      const { data, error } = create
        ? await auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin + location.pathname } })
        : await auth.signInWithPassword(credentials);
      if (error) throw error;
      form.reset();
      if (!data.session) message.textContent = 'Check your email to confirm your account, then sign in.';
    } catch (error) {
      fail(error);
    } finally {
      controls.forEach(control => { control.disabled = false; });
    }
  }

  button.addEventListener('click', () => { message.textContent = ''; dialog.showModal(); });
  $('#account-close').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', event => { event.preventDefault(); void authenticate(false); });
  $('#account-create').addEventListener('click', () => void authenticate(true));
  $('#account-now').addEventListener('click', () => void sync.syncNow());
  $('#account-add').addEventListener('click', () => void sync.chooseAccountData(true));
  $('#account-replace').addEventListener('click', () => void sync.chooseAccountData(false));
  $('#account-out').addEventListener('click', async () => {
    message.textContent = '';
    try {
      const { error } = await (await client).auth.signOut({ scope: 'local' });
      if (error) throw error;
    } catch (error) {
      fail(error);
    }
  });

  addEventListener('online', () => void sync.syncNow());
  addEventListener('offline', () => void sync.syncNow());
  addEventListener('storage', event => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    host.reload();
    sync.reloaded();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void sync.syncNow(); });
  // Picks up changes from other devices while this one stays open.
  setInterval(() => { if (!document.hidden) void sync.syncNow(); }, 60000);

  return sync;
}
