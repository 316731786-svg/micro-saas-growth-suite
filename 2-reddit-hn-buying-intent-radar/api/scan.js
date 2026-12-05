// 100% 合规官方公开接口：实时抓取 Hacker News Algolia API + Reddit 公开搜索源的高意图热线索

const INTENT_SIGNALS = [
  { label: 'seeking_alternative', weight: 35, words: ['alternative to', 'alternatives to', 'replace ', 'replacing ', 'switch from', 'migrating from'] },
  { label: 'price_pain', weight: 30, words: ['too expensive', 'overpriced', 'pricing', 'cheaper', 'cost too much', 'price hike'] },
  { label: 'active_buying', weight: 35, words: ['looking for a tool', 'recommend a tool', 'willing to pay', 'would pay for', 'any recommendations', 'what tool do you use'] },
  { label: 'competitor_frustration', weight: 20, words: ['hate ', 'frustrated', 'annoying', 'broken', 'sucks', 'terrible support'] },
];

function scoreIntent(text) {
  const lower = String(text || '').toLowerCase();
  let score = 20;
  const matchedTags = [];
  for (const sig of INTENT_SIGNALS) {
    if (sig.words.some((w) => lower.includes(w))) {
      score += sig.weight;
      matchedTags.push(sig.label);
    }
  }
  return { intentScore: Math.min(100, score), intentTags: matchedTags.length ? matchedTags : ['keyword_match'] };
}

async function fetchHackerNews(keyword, limit = 20) {
  const queries = [`${keyword} alternative`, `${keyword} tool`];
  const results = [];
  const seen = new Set();

  for (const q of queries) {
    try {
      const url = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(q)}&tags=(story,ask_hn)&hitsPerPage=${limit}`;
      const resp = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!resp.ok) continue;
      const data = await resp.json();
      for (const h of data.hits || []) {
        if (seen.has(h.objectID)) continue;
        seen.add(h.objectID);
        const title = h.title || '';
        const text = `${title} ${h.story_text || ''}`;
        const { intentScore, intentTags } = scoreIntent(text);
        results.push({
          source: 'Hacker News',
          title,
          author: h.author || 'hn_user',
          points: h.points || 0,
          comments: h.num_comments || 0,
          intentScore,
          intentTags,
          url: `https://news.ycombinator.com/item?id=${h.objectID}`,
          createdAt: h.created_at || '',
        });
      }
    } catch {
      // 忽略单次查询超时，保障整体返回
    }
  }
  return results;
}

async function fetchRedditPublic(keyword, limit = 15) {
  const results = [];
  try {
    const q = `${keyword} (alternative OR "too expensive" OR "looking for" OR recommend)`;
    const url = `https://www.reddit.com/search.json?q=${encodeURIComponent(q)}&sort=new&limit=${limit}`;
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'BuyingIntentRadar/1.0 (Public Research Bot)' },
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return results;
    const data = await resp.json();
    for (const child of data?.data?.children || []) {
      const p = child.data || {};
      const title = p.title || '';
      const body = p.selftext || '';
      const { intentScore, intentTags } = scoreIntent(`${title} ${body}`);
      results.push({
        source: `Reddit (r/${p.subreddit || 'all'})`,
        title,
        author: p.author || '',
        points: p.score || 0,
        comments: p.num_comments || 0,
        intentScore,
        intentTags,
        url: `https://www.reddit.com${p.permalink || ''}`,
        createdAt: p.created_utc ? new Date(p.created_utc * 1000).toISOString() : '',
      });
    }
  } catch {
    // Reddit 云端可能偶发限流，静默降级为 HN 数据
  }
  return results;
}

export async function scanBuyingIntent(keyword) {
  const kw = String(keyword || '').trim();
  if (!kw) throw new Error('Please enter a competitor name or niche keyword (e.g. Zapier, Shopify, Notion).');

  const [hn, reddit] = await Promise.all([fetchHackerNews(kw, 15), fetchRedditPublic(kw, 15)]);
  const combined = [...hn, ...reddit].sort((a, b) => b.intentScore - a.intentScore || b.comments - a.comments);

  return {
    keyword: kw,
    totalLeads: combined.length,
    highIntentCount: combined.filter((x) => x.intentScore >= 55).length,
    leads: combined,
    scannedAt: new Date().toISOString(),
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
    const data = await scanBuyingIntent(body.keyword);
    res.statusCode = 200;
    res.end(JSON.stringify(data));
  } catch (err) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: err.message }));
  }
}
