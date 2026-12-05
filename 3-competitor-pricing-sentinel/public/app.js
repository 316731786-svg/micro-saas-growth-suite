let isPro = localStorage.getItem('sentinel_pro') === '1';
let watches = JSON.parse(localStorage.getItem('sentinel_watches') || '[]');

function saveWatches() {
  localStorage.setItem('sentinel_watches', JSON.stringify(watches));
}

function render() {
  if (isPro) {
    document.getElementById('planStatus').innerHTML = '<strong>PRO Active:</strong> Unlimited competitor tracking &amp; instant webhook alerts unlocked.';
  }
  const el = document.getElementById('watchList');
  if (!watches.length) {
    el.innerHTML = '<div class="card" style="color:#64748b;">No competitors tracked yet. Enter a pricing URL above and click "Check & Track".</div>';
    return;
  }
  el.innerHTML = watches
    .map(
      (w, idx) => `
      <div class="card">
        <div class="card-head">
          <div>
            <strong>${w.snapshot.title || w.snapshot.url}</strong>
            <div style="font-size:12px;color:#64748b;">${w.snapshot.url} • Checked: ${new Date(w.snapshot.checkedAt).toLocaleString()}</div>
          </div>
          <div style="display:flex;gap:8px;">
            <button onclick="recheck(${idx})" style="padding:8px 12px;font-size:12px;">Re-check Diff</button>
            <button onclick="removeWatch(${idx})" style="padding:8px 12px;font-size:12px;background:#334155;">Remove</button>
          </div>
        </div>
        ${w.changes?.length ? w.changes.map((c) => `<div class="change">⚠️ ${c.detail}</div>`).join('') : '<div style="font-size:12px;color:#34d399;margin-bottom:8px;">✓ Baseline captured / No price drift detected on latest check</div>'}
        <div style="margin-bottom:8px;">
          <div style="font-size:12px;color:#94a3b8;margin-bottom:4px;">Detected Price Points:</div>
          ${(w.snapshot.prices || []).length ? w.snapshot.prices.map((p) => `<span class="pill">${p}</span>`).join('') : '<span style="font-size:12px;color:#64748b;">No explicit currency numbers found on this page</span>'}
        </div>
        <div style="font-size:12px;color:#94a3b8;">Headlines: ${(w.snapshot.headlines || []).join(' | ') || '—'}</div>
      </div>`
    )
    .join('');
}

window.recheck = async (idx) => {
  const item = watches[idx];
  const resp = await fetch('/api/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: item.snapshot.url, previousSnapshot: item.snapshot, webhookUrl: item.webhookUrl || '' }),
  });
  const data = await resp.json();
  if (!resp.ok) return alert(data.error || 'Recheck failed');
  watches[idx] = { ...data, webhookUrl: item.webhookUrl || '' };
  saveWatches();
  render();
};

window.removeWatch = (idx) => {
  watches.splice(idx, 1);
  saveWatches();
  render();
};

document.getElementById('addBtn').addEventListener('click', async () => {
  if (!isPro && watches.length >= 1) {
    alert('Free plan allows tracking 1 competitor. Unlock Pro ($19/mo) for unlimited URLs.');
    return;
  }
  const btn = document.getElementById('addBtn');
  btn.disabled = true;
  btn.textContent = 'Checking...';
  try {
    const url = document.getElementById('urlInput').value.trim();
    const webhookUrl = isPro ? document.getElementById('webhookInput').value.trim() : '';
    const resp = await fetch('/api/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, webhookUrl }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || 'Check failed');
    watches.unshift({ ...data, webhookUrl });
    saveWatches();
    render();
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Check & Track';
  }
});

document.getElementById('unlockBtn').addEventListener('click', async () => {
  const key = document.getElementById('keyInput').value.trim();
  if (!key) return;
  const resp = await fetch('/api/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ licenseKey: key }),
  });
  const res = await resp.json();
  if (res.valid) {
    isPro = true;
    localStorage.setItem('sentinel_pro', '1');
    render();
  } else {
    alert(res.error || 'Invalid key.');
  }
});

render();
