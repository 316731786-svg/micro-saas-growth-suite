let currentData = null;
let isPro = localStorage.getItem('intent_radar_pro') === '1';

function render(data) {
  currentData = data;
  document.getElementById('resultBox').classList.remove('hidden');
  document.getElementById('summaryText').textContent = `Found ${data.totalLeads} threads (${data.highIntentCount} high-intent leads)`;

  const visible = isPro ? data.leads : data.leads.slice(0, 3);
  document.getElementById('leadList').innerHTML = visible
    .map(
      (l) => `
      <div class="lead">
        <div class="lead-top">
          <a href="${l.url}" target="_blank"><strong>${l.title}</strong></a>
          <span class="score">Intent ${l.intentScore}/100</span>
        </div>
        <div class="meta">
          <span>${l.source}</span>
          <span>Tags: ${l.intentTags.join(', ')}</span>
          <span>Points: ${l.points} | Comments: ${l.comments}</span>
        </div>
      </div>`
    )
    .join('');

  const hiddenCount = data.leads.length - visible.length;
  const pw = document.getElementById('paywall');
  if (!isPro && hiddenCount > 0) {
    pw.classList.remove('hidden');
    document.getElementById('paywallText').textContent = `${hiddenCount} additional warm buyer threads are locked. Unlock unlimited scans & CSV export.`;
  } else {
    pw.classList.add('hidden');
  }
}

document.getElementById('scanBtn').addEventListener('click', async () => {
  const btn = document.getElementById('scanBtn');
  btn.disabled = true;
  btn.textContent = 'Scanning...';
  try {
    const resp = await fetch('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyword: document.getElementById('kwInput').value }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || 'Scan failed');
    render(data);
  } catch (err) {
    alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Find Warm Leads';
  }
});

document.getElementById('csvBtn').addEventListener('click', () => {
  if (!isPro) {
    alert('CSV Export requires a Pro License Key.');
    return;
  }
  if (!currentData?.leads?.length) return;
  const header = 'Source,Title,IntentScore,Tags,Points,Comments,URL\n';
  const rows = currentData.leads
    .map((l) => `"${l.source}","${(l.title || '').replace(/"/g, '""')}",${l.intentScore},"${l.intentTags.join('|')}",${l.points},${l.comments},"${l.url}"`)
    .join('\n');
  const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `warm-leads-${currentData.keyword}.csv`;
  a.click();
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
    localStorage.setItem('intent_radar_pro', '1');
    if (currentData) render(currentData);
  } else {
    alert(res.error || 'Invalid key.');
  }
});
