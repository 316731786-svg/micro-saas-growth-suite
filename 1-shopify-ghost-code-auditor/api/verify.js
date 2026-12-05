// Gumroad License Key 免数据库实时校验接口（用于解锁完整清理清单）

const GUMROAD_PRODUCT_ID = process.env.GUMROAD_PRODUCT_ID || 'Vy_EB59ZMEeDYuuU1r4Vaw==';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
    return;
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const key = String(body.licenseKey || '').trim();
    if (!key) {
      res.statusCode = 400;
      res.end(JSON.stringify({ valid: false, error: 'License key is required.' }));
      return;
    }

    const resp = await fetch('https://api.gumroad.com/v2/licenses/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        product_id: GUMROAD_PRODUCT_ID,
        license_key: key,
        increment_uses_count: 'true',
      }),
    });
    const data = await resp.json();
    if (resp.ok && data.success && !data.purchase?.refunded) {
      res.statusCode = 200;
      res.end(JSON.stringify({ valid: true }));
      return;
    }
    res.statusCode = 400;
    res.end(JSON.stringify({ valid: false, error: data.message || 'Invalid license key.' }));
  } catch (err) {
    res.statusCode = 500;
    res.end(JSON.stringify({ valid: false, error: err.message }));
  }
}
