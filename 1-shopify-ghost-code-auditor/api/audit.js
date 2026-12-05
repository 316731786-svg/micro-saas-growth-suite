// Shopify 店铺第三方脚本与残留僵尸代码真实扫描引擎（零外部依赖，兼容 Vercel Serverless 与本地运行）

const KNOWN_APPS = [
  { name: 'Klaviyo', match: ['klaviyo.com'], impactMs: 280, location: 'theme.liquid / App Embeds' },
  { name: 'Judge.me Reviews', match: ['judge.me'], impactMs: 220, location: 'theme.liquid & snippets/judgeme_*.liquid' },
  { name: 'Loox Reviews', match: ['loox.io'], impactMs: 260, location: 'theme.liquid / asyncLoad' },
  { name: 'Yotpo', match: ['yotpo.com'], impactMs: 390, location: 'theme.liquid / product-template.liquid' },
  { name: 'Privy Popups', match: ['privy.com'], impactMs: 310, location: 'theme.liquid / asyncLoad' },
  { name: 'PageFly Builder', match: ['pagefly.io'], impactMs: 350, location: 'snippets/pagefly-*.liquid' },
  { name: 'GemPages Builder', match: ['gempages.net'], impactMs: 340, location: 'layout/theme.gempages.liquid' },
  { name: 'Gorgias Chat', match: ['gorgias.chat'], impactMs: 420, location: 'theme.liquid / App Embeds' },
  { name: 'Tidio Chat', match: ['tidio.co'], impactMs: 380, location: 'theme.liquid / asyncLoad' },
  { name: 'Hotjar Analytics', match: ['hotjar.com'], impactMs: 290, location: 'theme.liquid <head>' },
  { name: 'Lucky Orange', match: ['luckyorange.com'], impactMs: 310, location: 'theme.liquid <head>' },
  { name: 'Smile.io Loyalty', match: ['smile.io'], impactMs: 260, location: 'App Embeds / asyncLoad' },
  { name: 'ReCharge Subscriptions', match: ['rechargeapps.com'], impactMs: 250, location: 'snippets/subscription-*.liquid' },
  { name: 'Omnisend', match: ['omnisend.com'], impactMs: 240, location: 'theme.liquid / asyncLoad' },
  { name: 'Meta / Facebook Pixel', match: ['connect.facebook.net'], impactMs: 230, location: 'Sales Channels -> Facebook & Instagram / theme.liquid' },
  { name: 'TikTok Pixel', match: ['analytics.tiktok.com'], impactMs: 240, location: 'Sales Channels -> TikTok / theme.liquid' },
  { name: 'Google Tag Manager', match: ['googletagmanager.com'], impactMs: 210, location: 'theme.liquid <head>' },
  { name: 'Klaviyo / Klaviyo Onsite', match: ['static.klaviyo.com'], impactMs: 270, location: 'theme.liquid' },
  { name: 'Clarity Heatmap', match: ['clarity.ms'], impactMs: 180, location: 'theme.liquid <head>' },
  { name: 'Intercom Chat', match: ['widget.intercom.io'], impactMs: 410, location: 'theme.liquid' },
  { name: 'Zendesk Widget', match: ['zdassets.com'], impactMs: 370, location: 'theme.liquid' },
];

function normalizeUrl(raw) {
  let u = String(raw || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  return u;
}

function classifyScript(src, isBlocking, sourceType) {
  const lower = src.toLowerCase();
  const known = KNOWN_APPS.find((app) => app.match.some((m) => lower.includes(m)));
  let host = '';
  try {
    host = new URL(src).hostname;
  } catch {
    host = src.slice(0, 40);
  }
  const impactMs = (known ? known.impactMs : 150) + (isBlocking ? 180 : 0);
  return {
    appName: known ? known.name : `Third-party Script (${host})`,
    host,
    src,
    sourceType,
    renderBlocking: isBlocking,
    estimatedImpactMs: impactMs,
    cleanupHint: known
      ? `Check ${known.location}. If this app is uninstalled, search your theme code for "${known.match[0]}" and remove the leftover snippet.`
      : `Search your Shopify theme files (theme.liquid / snippets/) for "${host}" and remove if the related app is no longer used.`,
  };
}

export async function auditShopifyStore(rawUrl) {
  const url = normalizeUrl(rawUrl);
  if (!url) throw new Error('Please enter a valid store URL.');

  const startedAt = Date.now();
  const resp = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });
  const ttfbMs = Date.now() - startedAt;

  if (!resp.ok) throw new Error(`Target store returned HTTP ${resp.status}`);

  const html = await resp.text();
  const htmlLower = html.toLowerCase();
  const finalUrl = resp.url;
  const storeHost = new URL(finalUrl).hostname.toLowerCase();

  const isShopify =
    htmlLower.includes('cdn.shopify.com') ||
    htmlLower.includes('shopify.theme') ||
    htmlLower.includes('myshopify.com');

  const findings = [];
  const seenSrc = new Set();

  // 1. 扫描显式 <script src="..."> 标签
  const scriptTagRegex = /<script\b([^>]*)>/gi;
  let match;
  while ((match = scriptTagRegex.exec(html)) !== null) {
    const attrs = match[1];
    const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (!srcMatch) continue;
    let src = srcMatch[1].trim();
    if (src.startsWith('//')) src = `https:${src}`;
    if (!src.startsWith('http')) continue;

    let scriptHost = '';
    try {
      scriptHost = new URL(src).hostname.toLowerCase();
    } catch {
      continue;
    }

    // 忽略店铺自身域名与 Shopify 官方核心 CDN
    if (scriptHost === storeHost || scriptHost.endsWith('cdn.shopify.com') || scriptHost === 'shop.app') {
      continue;
    }
    if (seenSrc.has(src)) continue;
    seenSrc.add(src);

    const hasAsyncOrDefer = /\b(async|defer)\b/i.test(attrs) || /\btype\s*=\s*["']module["']/i.test(attrs);
    findings.push(classifyScript(src, !hasAsyncOrDefer, 'theme_script_tag'));
  }

  // 2. 扫描 Shopify 特有的 asyncLoad 注入数组（卸载 App 后最常见的残留区）
  const asyncLoadMatch = html.match(/var\s+urls\s*=\s*\[([\s\S]*?)\];/i);
  if (asyncLoadMatch) {
    const urlMatches = asyncLoadMatch[1].match(/["'](https?:\\?\/\\?\/[^"']+)["']/gi) || [];
    for (const rawItem of urlMatches) {
      const cleaned = rawItem.slice(1, -1).replace(/\\\//g, '/');
      if (seenSrc.has(cleaned)) continue;
      seenSrc.add(cleaned);
      findings.push(classifyScript(cleaned, false, 'shopify_asyncLoad'));
    }
  }

  findings.sort((a, b) => b.estimatedImpactMs - a.estimatedImpactMs);

  const renderBlockingCount = findings.filter((f) => f.renderBlocking).length;
  const totalImpactMs = findings.reduce((acc, f) => acc + f.estimatedImpactMs, 0);
  const rawScore = 100 - findings.length * 4 - renderBlockingCount * 7 - Math.floor(ttfbMs / 400);
  const speedHealthScore = Math.max(12, Math.min(98, rawScore));

  return {
    storeUrl: finalUrl,
    storeHost,
    isShopify,
    ttfbMs,
    speedHealthScore,
    totalThirdPartyScripts: findings.length,
    renderBlockingCount,
    estimatedExtraLoadMs: totalImpactMs,
    findings,
    auditedAt: new Date().toISOString(),
  };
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
    const report = await auditShopifyStore(body.url);
    res.statusCode = 200;
    res.end(JSON.stringify(report));
  } catch (err) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: err.message || 'Audit failed' }));
  }
}
