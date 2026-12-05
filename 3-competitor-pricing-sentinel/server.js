import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import checkHandler from './api/check.js';
import verifyHandler from './api/verify.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3003;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css' };

const server = http.createServer(async (req, res) => {
  if (req.url === '/api/check' || req.url === '/api/verify') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    req.body = raw;
    return req.url === '/api/check' ? checkHandler(req, res) : verifyHandler(req, res);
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

server.listen(PORT, () => console.log(`Competitor Pricing Sentinel running at http://localhost:${PORT}`));
