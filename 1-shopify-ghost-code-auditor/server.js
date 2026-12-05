import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import auditHandler from './api/audit.js';
import verifyHandler from './api/verify.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css' };

const server = http.createServer(async (req, res) => {
  if (req.url === '/api/audit' || req.url === '/api/verify') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    req.body = raw;
    return req.url === '/api/audit' ? auditHandler(req, res) : verifyHandler(req, res);
  }
  const rel = req.url === '/' ? 'index.html' : req.url.replace(/^\/+/, '');
  const filePath = path.join(__dirname, 'public', rel);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    res.setHeader('Content-Type', MIME[path.extname(filePath)] || 'application/octet-stream');
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.statusCode = 404;
    res.end('Not found');
  }
});

server.listen(PORT, () => console.log(`Shopify Ghost-Code Auditor running at http://localhost:${PORT}`));
