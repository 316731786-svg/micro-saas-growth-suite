const urlInput = document.getElementById('urlInput');
const scanBtn = document.getElementById('scanBtn');
const errBox = document.getElementById('errBox');
const resultArea = document.getElementById('resultArea');
const scriptList = document.getElementById('scriptList');
const paywallBox = document.getElementById('paywallBox');
const paywallDesc = document.getElementById('paywallDesc');

let lastReport = null;
let isUnlocked = localStorage.getItem('shopify_auditor_pro') === '1';

function renderReport(report) {
  lastReport = report;
  resultArea.classList.remove('hidden');

  const scoreEl = document.getElementById('scoreVal');
  scoreEl.textContent = `${report.speedHealthScore}/100`;
  scoreEl.className = `card-val ${report.speedHealthScore >= 75 ? 'green' : report.speedHealthScore >= 45 ? 'amber' : 'red'}`;
  document.getElementById('countVal').textContent = report.totalThirdPartyScripts;
  document.getElementById('blockVal').textContent = report.renderBlockingCount;
  document.getElementById('delayVal').textContent = `+${(report.estimatedExtraLoadMs / 1000).toFixed(1)}s`;

  const visibleItems = isUnlocked ? report.findings : report.findings.slice(0, 2);
  scriptList.innerHTML = visibleItems
    .map(
      (f) => `
      <div class="item">
        <div class="item-top">
          <strong>${f.appName}</strong>
          <div>
            ${f.renderBlocking ? '<span class="tag tag-danger">Render Blocking</span>' : '<span class="tag">Async / Deferred</span>'}
            <span class="tag">~${f.estimatedImpactMs}ms</span>
          </div>
        </div>
        <div class="url">${f.src}</div>
        <div class="hint">${f.cleanupHint}</div>
      </div>`
    )
    .join('');

  const hiddenCount = report.findings.length - visibleItems.length;
  if (!isUnlocked && hiddenCount > 0) {
    paywallBox.classList.remove('hidden');
    paywallDesc.textContent = `${hiddenCount} more third-party scripts and exact theme.liquid cleanup steps are locked. Unlock forever for $29.`;
  } else {
    paywallBox.classList.add('hidden');
  }
}

scanBtn.addEventListener('click', async () => {
  errBox.classList.add('hidden');
  scanBtn.disabled = true;
  scanBtn.textContent = 'Scanning...';
  try {
    const resp = await fetch('/api/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: urlInput.value }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || 'Audit failed');
    renderReport(data);
  } catch (err) {
    errBox.textContent = err.message;
    errBox.classList.remove('hidden');
  } finally {
    scanBtn.disabled = false;
    scanBtn.textContent = 'Scan Store Free';
  }
});

document.getElementById('unlockBtn').addEventListener('click', async () => {
  const key = document.getElementById('licenseInput').value.trim();
  if (!key) return;
  const resp = await fetch('/api/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ licenseKey: key }),
  });
  const data = await resp.json();
  if (data.valid) {
    isUnlocked = true;
    localStorage.setItem('shopify_auditor_pro', '1');
    if (lastReport) renderReport(lastReport);
  } else {
    alert(data.error || 'Invalid license key.');
  }
});
