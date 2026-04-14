/**
 * NexBank ATM — Node.js Backend Server
 * Bridges the REST API (HTTP) <-> C++ ATM Engine (subprocess via stdin/stdout)
 *
 * Run:  node server.js
 * Port: 3000
 */

const http     = require('http');
const path     = require('path');
const fs       = require('fs');
const { spawn } = require('child_process');

const PORT       = 3000;
const CPP_ENGINE = path.join(__dirname, 'cpp_engine', 'atm_engine');

// ─── Spawn the C++ engine as a persistent subprocess ────────
let engine;
let pendingResolvers = [];
let lineBuffer = '';

function startEngine() {
    engine = spawn(CPP_ENGINE, [], { stdio: ['pipe','pipe','pipe'] });

    engine.stdout.on('data', (chunk) => {
        lineBuffer += chunk.toString();
        const lines = lineBuffer.split('\n');
        lineBuffer = lines.pop(); // keep incomplete line
        for (const line of lines) {
            if (!line.trim()) continue;
            const resolver = pendingResolvers.shift();
            if (resolver) resolver(line.trim());
        }
    });

    engine.stderr.on('data', (d) => console.error('[C++ stderr]', d.toString()));

    engine.on('close', (code) => {
        console.warn(`[Engine] C++ process exited (${code}). Restarting...`);
        setTimeout(startEngine, 500);
    });

    console.log('[Engine] C++ ATM engine started.');
}

// Send one JSON command to C++ engine, get one JSON response
function queryEngine(obj) {
    return new Promise((resolve, reject) => {
        pendingResolvers.push(resolve);
        const line = JSON.stringify(obj) + '\n';
        engine.stdin.write(line, (err) => {
            if (err) reject(err);
        });
    });
}

// ─── Static file server (serves /frontend) ──────────────────
function serveStatic(req, res) {
    let filePath = req.url === '/' ? '/index.html' : req.url;
    filePath = path.join(__dirname, 'frontend', filePath);

    const ext = path.extname(filePath);
    const mime = {
        '.html': 'text/html',
        '.css':  'text/css',
        '.js':   'application/javascript',
        '.json': 'application/json',
        '.ico':  'image/x-icon',
    }[ext] || 'text/plain';

    fs.readFile(filePath, (err, data) => {
        if (err) {
            res.writeHead(404); res.end('Not found');
        } else {
            res.writeHead(200, { 'Content-Type': mime });
            res.end(data);
        }
    });
}

// ─── HTTP Server ─────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
    // CORS for local dev
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

    // ── API routes ────────────────────────────────────────
    if (req.url.startsWith('/api/')) {
        let body = '';
        req.on('data', c => body += c);
        req.on('end', async () => {
            let payload = {};
            try { payload = JSON.parse(body || '{}'); } catch(_) {}

            const route = req.url.slice(5); // strip /api/
            let engineCmd = null;

            switch (route) {
                case 'login':
                    engineCmd = { cmd:'login', card: payload.card, pin: payload.pin };
                    break;
                case 'balance':
                    engineCmd = { cmd:'balance', card: payload.card };
                    break;
                case 'withdraw':
                    engineCmd = { cmd:'withdraw', card: payload.card, amount: String(payload.amount) };
                    break;
                case 'deposit':
                    engineCmd = { cmd:'deposit', card: payload.card, amount: String(payload.amount) };
                    break;
                case 'transfer':
                    engineCmd = { cmd:'transfer', from: payload.from, to: payload.to, amount: String(payload.amount) };
                    break;
                case 'changepin':
                    engineCmd = { cmd:'changepin', card: payload.card, oldPin: payload.oldPin, newPin: payload.newPin };
                    break;
                case 'accounts':
                    engineCmd = { cmd:'accounts', exclude: payload.exclude };
                    break;
                default:
                    res.writeHead(404, {'Content-Type':'application/json'});
                    res.end(JSON.stringify({ status:'error', message:'Unknown API route' }));
                    return;
            }

            try {
                const result = await queryEngine(engineCmd);
                res.writeHead(200, {'Content-Type':'application/json'});
                res.end(result);
            } catch (e) {
                res.writeHead(500, {'Content-Type':'application/json'});
                res.end(JSON.stringify({ status:'error', message: e.message }));
            }
        });
        return;
    }

    // ── Static files ──────────────────────────────────────
    serveStatic(req, res);
});

startEngine();
server.listen(PORT, () => {
    console.log(`\n  NexBank ATM Server running at http://localhost:${PORT}`);
    console.log(`  C++ engine: ${CPP_ENGINE}`);
    console.log(`  Frontend:   http://localhost:${PORT}/\n`);
});
