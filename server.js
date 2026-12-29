/**
 * CaseDemo server — auth + inventory sync across devices
 *
 * Local:  npm start  →  http://localhost:3000
 * Deploy: set PORT (Railway/Render/Fly do this automatically)
 *
 * Users are saved to users.json (or DATA_DIR/users.json).
 * Same login/password works from any device that opens this server URL.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || ROOT;
const USERS_FILE = path.join(DATA_DIR, 'users.json');

try {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
} catch (e) {
  console.warn('Could not create DATA_DIR:', e.message);
}

function loadUsers() {
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveUsers(users) {
  const tmp = USERS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(users, null, 2), 'utf8');
  fs.renameSync(tmp, USERS_FILE);
}

function hashPass(pass, salt) {
  return crypto.createHash('sha256').update(String(pass) + salt).digest('hex');
}

function makeToken() {
  return crypto.randomBytes(24).toString('hex');
}

const tokens = Object.create(null);

// Recent drops feed (in-memory, last 50)
const dropFeed = [];
const MAX_FEED = 50;
function pushDrop(entry) {
  dropFeed.unshift(entry);
  if (dropFeed.length > MAX_FEED) dropFeed.length = MAX_FEED;
}


function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 2e6) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function getLoginFromAuth(req) {
  const h = req.headers.authorization || '';
  const token = h.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  return tokens[token] || null;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8',
};

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    });
    return res.end();
  }

  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = url.pathname;

  try {
    
    if (pathname === '/api/feed' && req.method === 'GET') {
      return json(res, 200, { items: dropFeed.slice(0, 30) });
    }

    if (pathname === '/api/feed' && req.method === 'POST') {
      const body = await parseBody(req);
      if (body && body.name) {
        pushDrop({
          user: String(body.user || 'player').slice(0, 24),
          name: String(body.name).slice(0, 120),
          short: String(body.short || body.name).slice(0, 80),
          price: Number(body.price) || 0,
          rarity: String(body.rarity || 'blue').slice(0, 16),
          caseName: String(body.caseName || '').slice(0, 60),
          ts: Date.now(),
        });
      }
      return json(res, 200, { ok: true });
    }

    if (pathname === '/api/status' && req.method === 'GET') {
      return json(res, 200, { ok: true, server: true, time: Date.now() });
    }

    if (pathname === '/api/register' && req.method === 'POST') {
      const body = await parseBody(req);
      const name = String(body.login || '').trim();
      const password = String(body.pass || '');
      if (name.length < 2 || password.length < 3) {
        return json(res, 400, { error: 'Логин (мин. 2) и пароль (мин. 3) обязательны' });
      }
      if (!/^[a-zA-Z0-9_\-.а-яА-ЯёЁ]+$/.test(name)) {
        return json(res, 400, { error: 'Логин: только буквы, цифры, _ - .' });
      }
      const users = loadUsers();
      if (users[name]) {
        return json(res, 400, { error: 'Логин уже занят' });
      }
      const salt = crypto.randomBytes(8).toString('hex');
      users[name] = {
        login: name,
        salt,
        passHash: hashPass(password, salt),
        balance: 1000,
        inventory: [],
        createdAt: Date.now(),
      };
      saveUsers(users);
      const token = makeToken();
      tokens[token] = name;
      console.log('[register]', name);
      return json(res, 200, {
        token,
        user: { login: name, balance: 1000, inventory: [] },
      });
    }

    if (pathname === '/api/login' && req.method === 'POST') {
      const body = await parseBody(req);
      const name = String(body.login || '').trim();
      const password = String(body.pass || '');
      const users = loadUsers();
      const u = users[name];
      if (!u || u.passHash !== hashPass(password, u.salt)) {
        return json(res, 401, { error: 'Неверный логин или пароль' });
      }
      const token = makeToken();
      tokens[token] = name;
      console.log('[login]', name);
      return json(res, 200, {
        token,
        user: {
          login: u.login,
          balance: u.balance,
          inventory: u.inventory || [],
        },
      });
    }

    if (pathname === '/api/me' && req.method === 'GET') {
      const login = getLoginFromAuth(req);
      if (!login) return json(res, 401, { error: 'not authorized' });
      const u = loadUsers()[login];
      if (!u) return json(res, 401, { error: 'user not found' });
      return json(res, 200, {
        user: {
          login: u.login,
          balance: u.balance,
          inventory: u.inventory || [],
        },
      });
    }

    if (pathname === '/api/sync' && req.method === 'POST') {
      const login = getLoginFromAuth(req);
      if (!login) return json(res, 401, { error: 'not authorized' });
      const body = await parseBody(req);
      const users = loadUsers();
      if (!users[login]) return json(res, 401, { error: 'user not found' });
      if (typeof body.balance === 'number' && body.balance >= 0 && body.balance < 1e12) {
        users[login].balance = Math.round(body.balance);
      }
      if (Array.isArray(body.inventory) && body.inventory.length < 5000) {
        users[login].inventory = body.inventory;
      }
      users[login].updatedAt = Date.now();
      saveUsers(users);
      return json(res, 200, { ok: true });
    }
  } catch (e) {
    console.error('[api error]', e.message);
    return json(res, 500, { error: 'Server error' });
  }

  let rel = pathname === '/' ? '/index.html' : pathname;
  if (rel.includes('..')) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  const filePath = path.join(ROOT, rel);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('Not found');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('  CaseDemo server running');
  console.log('  → http://localhost:' + PORT);
  console.log('  Users file: ' + USERS_FILE);
  console.log('  Open this URL from any device to share the same accounts.');
  console.log('');
});
