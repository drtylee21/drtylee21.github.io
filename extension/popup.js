const $ = id => document.getElementById(id);

async function show() {
  const st = await chrome.storage.local.get(null);
  $('repo').value = st.repo || 'drtylee21/claude-board-data';
  $('token').value = st.token || '';
  $('paused').checked = !!st.paused;
  $('dot').className = 'dot ' + (st.state || '');
  $('status').textContent = st.status || (st.token ? 'Waiting for the first daily run.' : 'Not set up yet.');
  $('last').textContent = st.lastOk ? 'Last sent ' + new Date(st.lastOk).toLocaleString() : '';
}

async function saveFields() {
  const repo = $('repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
  const st = await chrome.storage.local.get(['state']);
  const patch = { repo, token: $('token').value.trim(), paused: $('paused').checked };
  if (st.state === 'setup') Object.assign(patch, { state: '', status: 'Saved. Waiting for the first daily run.' });
  await chrome.storage.local.set(patch);
}

$('save').addEventListener('click', async () => { await saveFields(); show(); });
$('paused').addEventListener('change', async () => { await saveFields(); show(); });
$('now').addEventListener('click', async () => {
  await saveFields();
  $('dot').className = 'dot busy'; $('status').textContent = 'Syncing…';
  await chrome.runtime.sendMessage({ type: 'syncNow' });
  show();
});
chrome.storage.onChanged.addListener(show);
show();
