// Claude Board Feed — background worker.
//
// What it does, once a day:
//   1. Asks claude.ai (as you, in this browser) for the list of your chats and projects.
//   2. Keeps only id, title, type, project name and dates. Never chat contents or summaries.
//   3. Saves that list as feed.json in your private GitHub data repository.
//
// Safeguards:
//   - Read-only towards claude.ai: only GET requests, to three list addresses.
//   - At most one successful run per day, starting from 06:00 local time. The hourly alarm
//     only checks the date stored on this Mac; it makes no network request by itself.
//   - At most 3 tries a day if something fails, 2 hours apart.
//   - If claude.ai's answers stop looking as expected, it stops and asks for an update
//     instead of guessing. Press "Sync now" after updating to resume.
//   - Your claude.ai login never leaves the browser. The GitHub token is kept on this Mac only.

const RUN_AFTER_HOUR = 6;        // first daily run happens after 06:00 local time
const MAX_TRIES_PER_DAY = 3;
const RETRY_GAP = 2 * 3600e3;
const CHAT_WINDOW_DAYS = 90;     // chats older than this are left out of the list
const MAX_ITEMS = 400;

const get = () => chrome.storage.local.get(null);
const set = o => chrome.storage.local.set(o);
const localDate = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time

function setup() { chrome.alarms.create('tick', { periodInMinutes: 60, delayInMinutes: 1 }); }
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(() => { setup(); maybeDaily(); });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'tick') maybeDaily(); });

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg && msg.type === 'syncNow') { runSync('manual').then(reply); return true; }
});

async function maybeDaily() {
  const st = await get();
  if (!st.token || !st.repo || st.paused || st.state === 'needs-update') return;
  const today = localDate();
  if (st.lastOkDate === today) return;                               // already done today
  if (new Date().getHours() < RUN_AFTER_HOUR) return;
  if (st.triesDate === today && (st.tries || 0) >= MAX_TRIES_PER_DAY) return;
  if (st.retryAfter && Date.now() < st.retryAfter) return;
  await runSync('daily');
}

class FeedError extends Error { constructor(kind, msg) { super(msg); this.kind = kind; } }

async function runSync(reason) {
  const st = await get();
  if (!st.token || !st.repo) return finish({ state: 'setup', status: 'Add your data repository and GitHub token first.' });
  const today = localDate();
  const tries = st.triesDate === today ? (st.tries || 0) + 1 : 1;
  await set({ triesDate: today, tries, state: 'busy', status: 'Reading your Claude list…' });
  try {
    const items = await readClaude();
    await writeFeed(st, items);
    return finish({ state: 'ok', status: `Sent ${items.length} chats and projects.`, lastOk: Date.now(), lastOkDate: today, retryAfter: 0 });
  } catch (e) {
    if (e.kind === 'format') {
      return finish({ state: 'needs-update', status: 'claude.ai changed how it lists chats, so the extension stopped to be safe. It needs an update. (' + e.message + ')' });
    }
    return finish({
      state: 'error',
      status: e.message + (reason === 'daily' && tries < MAX_TRIES_PER_DAY ? ' Will try again in 2 hours.' : ''),
      retryAfter: Date.now() + RETRY_GAP,
    });
  }
}
async function finish(o) { await set({ ...o, lastAttempt: Date.now() }); return o; }

// ---------- claude.ai (read-only) ----------

async function cget(path) {
  let res;
  try {
    res = await fetch('https://claude.ai' + path, { credentials: 'include', headers: { accept: 'application/json' } });
  } catch {
    throw new FeedError('network', 'Could not reach claude.ai (offline?).');
  }
  if (res.status === 401 || res.status === 403) {
    const viaTab = await fetchInOpenTab(path);           // some browsers only send the login from a claude.ai tab
    if (viaTab !== undefined) return viaTab;
    throw new FeedError('login', 'claude.ai did not accept the request. Make sure you are logged in to claude.ai in this browser, or open a claude.ai tab, then press Sync now.');
  }
  if (!res.ok) throw new FeedError('http', `claude.ai answered ${res.status}.`);
  try { return await res.json(); } catch { throw new FeedError('format', 'answer was not JSON'); }
}

async function fetchInOpenTab(path) {
  const tabs = await chrome.tabs.query({ url: 'https://claude.ai/*' });
  if (!tabs.length) return undefined;
  try {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: tabs[0].id },
      func: async p => {
        const res = await fetch(p, { credentials: 'include', headers: { accept: 'application/json' } });
        return res.ok ? { ok: true, body: await res.json() } : { ok: false, status: res.status };
      },
      args: [path],
    });
    return r && r.result && r.result.ok ? r.result.body : undefined;
  } catch { return undefined; }
}

const isId = x => typeof x === 'string' && /^[0-9a-f-]{20,64}$/i.test(x);
const toTime = x => { const t = Date.parse(x); return Number.isFinite(t) ? t : 0; };
const clean = x => String(x == null ? '' : x).replace(/\s+/g, ' ').trim().slice(0, 120);
function asList(x, what) {
  if (Array.isArray(x)) return x;
  if (x && Array.isArray(x.data)) return x.data;
  throw new FeedError('format', `unexpected ${what} list`);
}

async function readClaude() {
  const orgs = asList(await cget('/api/organizations'), 'account').filter(o => o && isId(o.uuid));
  if (!orgs.length) throw new FeedError('format', 'no account found');
  const cutoff = Date.now() - CHAT_WINDOW_DAYS * 864e5;
  const out = [];
  let readable = 0;
  for (const org of orgs.slice(0, 3)) {
    let convs;
    try { convs = asList(await cget(`/api/organizations/${org.uuid}/chat_conversations?limit=200`), 'chat'); }
    catch (e) { if (e.kind === 'http' || e.kind === 'login') continue; throw e; } // e.g. an API-only account with no chats
    readable++;
    let projects = [];
    try { projects = asList(await cget(`/api/organizations/${org.uuid}/projects`), 'project'); }
    catch (e) { if (e.kind !== 'http') throw e; }

    const valid = convs.filter(c => c && isId(c.uuid) && toTime(c.updated_at));
    if (convs.length && valid.length < convs.length / 2) throw new FeedError('format', 'chat entries look different');

    const projName = new Map(), projLatest = new Map();
    for (const p of projects) if (p && isId(p.uuid)) projName.set(p.uuid, clean(p.name));
    for (const c of valid) {
      const t = toTime(c.updated_at);
      if (c.project_uuid) projLatest.set(c.project_uuid, Math.max(projLatest.get(c.project_uuid) || 0, t));
      if (t < cutoff) continue;
      out.push({
        cid: c.uuid, type: 'chat', title: clean(c.name),
        url: `https://claude.ai/chat/${c.uuid}`,
        project: projName.get(c.project_uuid) || '',
        created: toTime(c.created_at) || t, updated: t,
      });
    }
    for (const p of projects) {
      if (!p || !isId(p.uuid) || p.archived_at) continue;
      const t = Math.max(toTime(p.updated_at), projLatest.get(p.uuid) || 0);
      out.push({
        cid: p.uuid, type: 'project', title: clean(p.name),
        url: `https://claude.ai/project/${p.uuid}`,
        created: toTime(p.created_at) || t, updated: t,
      });
    }
  }
  if (!readable) throw new FeedError('login', 'No chat list could be read. Make sure you are logged in to claude.ai in this browser.');
  out.sort((a, b) => b.updated - a.updated);
  return out.slice(0, MAX_ITEMS);
}

// ---------- GitHub (your private data repository) ----------

async function writeFeed(st, items) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(st.repo)) throw new FeedError('setup', 'The data repository should look like owner/name.');
  const url = `https://api.github.com/repos/${st.repo}/contents/feed.json`;
  const headers = { Authorization: 'Bearer ' + st.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const explain = s =>
    s === 401 ? 'GitHub rejected the token (401).' :
    s === 403 ? 'The GitHub token lacks permission (403). It needs Contents: read and write on the data repository.' :
    s === 404 ? 'Data repository not found. Check its name and that the token can access it.' : `GitHub error ${s}.`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const cur = await fetch(url, { headers, cache: 'no-store' });
    if (!cur.ok && cur.status !== 404) throw new FeedError('github', explain(cur.status));
    const sha = cur.ok ? (await cur.json()).sha : undefined;
    const json = JSON.stringify({ v: 1, synced: Date.now(), items }, null, 1);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const res = await fetch(url, {
      method: 'PUT', headers,
      body: JSON.stringify({ message: 'Daily Claude list', content: btoa(bin), ...(sha ? { sha } : {}) }),
    });
    if (res.ok) return;
    if (res.status === 409 || res.status === 422) continue; // changed meanwhile; read again and retry once
    throw new FeedError('github', explain(res.status));
  }
  throw new FeedError('github', 'GitHub kept reporting a conflict.');
}
