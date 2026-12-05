// 竞品定价页与核心卖点去噪抓取 + 商业语义 Diff + 可选 Webhook 警报（Slack / Discord / 飞书）

function normalizeUrl(raw) {
  let u = String(raw || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  return u;
}

function stripNoise(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, '\n')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

export async function checkCompetitorPage(rawUrl, previousSnapshot = null, webhookUrl = '') {
  const url = normalizeUrl(rawUrl);
  if (!url) throw new Error('Please enter a competitor pricing or landing page URL.');

  const resp = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });
  if (!resp.ok) throw new Error(`Target URL returned HTTP ${resp.status}`);

  const html = await resp.text();
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim() : '';

  const h1Matches = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)]
    .map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, 5);

  const cleanText = stripNoise(html);

  // 提取所有价格点（如 $19, $49/mo, €29, £99）
  const priceMatches = cleanText.match(/(?:\$|€|£)\s?\d{1,5}(?:,\d{3})*(?:\.\d{1,2})?(?:\s?\/\s?(?:mo|month|yr|year|user|seat))?/gi) || [];
  const prices = [...new Set(priceMatches.map((p) => p.replace(/\s+/g, ' ').trim()))].slice(0, 25);

  // 提取促销/优惠关键词行
  const promoLines = cleanText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 6 && l.length < 140 && /(discount|off\b|free trial|promo|save \d+%|annual|enterprise|starter|pro plan)/i.test(l))
    .slice(0, 12);

  const snapshot = {
    url: resp.url,
    title,
    headlines: h1Matches,
    prices,
    promoLines,
    checkedAt: new Date().toISOString(),
  };

  // 与历史快照做去噪商业 Diff
  const changes = [];
  if (previousSnapshot) {
    const oldPrices = new Set(previousSnapshot.prices || []);
    const newPrices = new Set(prices);
    const addedPrices = prices.filter((p) => !oldPrices.has(p));
    const removedPrices = (previousSnapshot.prices || []).filter((p) => !newPrices.has(p));
    if (addedPrices.length) changes.push({ type: 'price_added', detail: `New price points detected: ${addedPrices.join(', ')}` });
    if (removedPrices.length) changes.push({ type: 'price_removed', detail: `Removed price points: ${removedPrices.join(', ')}` });
    if (previousSnapshot.title && previousSnapshot.title !== title) {
      changes.push({ type: 'title_changed', detail: `Page title changed from "${previousSnapshot.title}" to "${title}"` });
    }
    const oldHead = (previousSnapshot.headlines || []).join(' | ');
    const newHead = h1Matches.join(' | ');
    if (oldHead && oldHead !== newHead) {
      changes.push({ type: 'headline_changed', detail: `Headline changed to: "${newHead}"` });
    }
  }

  // 若配置了 Webhook 且检测到真实变动，自动推送通知
  let webhookSent = false;
  if (webhookUrl && changes.length > 0 && /^https?:\/\//i.test(webhookUrl)) {
    try {
      const msg = `[Competitor Sentinel] Changes detected on ${resp.url}:\n` + changes.map((c) => `- ${c.detail}`).join('\n');
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msg, content: msg }),
        signal: AbortSignal.timeout(8000),
      });
      webhookSent = true;
    } catch {
      webhookSent = false;
    }
  }

  return { snapshot, hasChanges: changes.length > 0, changes, webhookSent };
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const result = await checkCompetitorPage(body.url, body.previousSnapshot || null, body.webhookUrl || '');
    res.statusCode = 200;
    res.end(JSON.stringify(result));
  } catch (err) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: err.message }));
  }
}
