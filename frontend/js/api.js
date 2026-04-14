/**
 * api.js — Frontend API client
 * All calls go to the Node.js backend (/api/*),
 * which forwards them to the C++ engine.
 * Falls back to demo mode if server is unreachable.
 */

const API_BASE = '/api';
let   API_MODE = 'connecting'; // 'live' | 'demo'

// ── Check if backend is reachable ───────────────────────────
async function checkBackend() {
    try {
        const r = await fetch(`${API_BASE}/accounts`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ exclude: '' }),
            signal: AbortSignal.timeout(1500)
        });
        if (r.ok) {
            API_MODE = 'live';
            console.log('[API] Connected to C++ backend via Node.js server.');
            return true;
        }
    } catch (_) {}
    API_MODE = 'demo';
    console.warn('[API] Backend unreachable. Running in demo mode.');
    return false;
}

// ── Generic fetch wrapper ────────────────────────────────────
async function apiCall(route, payload = {}) {
    if (API_MODE === 'demo') {
        return demoEngine(route, payload);
    }
    try {
        const r = await fetch(`${API_BASE}/${route}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(5000)
        });
        return await r.json();
    } catch (e) {
        console.error('[API] Request failed, falling back to demo:', e.message);
        API_MODE = 'demo';
        return demoEngine(route, payload);
    }
}

// ── Public API methods ───────────────────────────────────────
const ATM_API = {
    login:     (card, pin)                  => apiCall('login',     { card, pin }),
    balance:   (card)                       => apiCall('balance',   { card }),
    withdraw:  (card, amount)               => apiCall('withdraw',  { card, amount }),
    deposit:   (card, amount)               => apiCall('deposit',   { card, amount }),
    transfer:  (from, to, amount)           => apiCall('transfer',  { from, to, amount }),
    changePin: (card, oldPin, newPin)       => apiCall('changepin', { card, oldPin, newPin }),
    accounts:  (exclude)                    => apiCall('accounts',  { exclude }),
};

// ── Demo engine (mirrors C++ logic in JS) ────────────────────
const DEMO_DB = {
    '1234': { card:'1234', pin:'0000', name:'Alex Johnson',  balance:5420.00,  savings:12300.50, blocked:false, pinTries:0, transactions:[] },
    '5678': { card:'5678', pin:'1111', name:'Sam Rivera',    balance:2150.75,  savings:8900.00,  blocked:false, pinTries:0, transactions:[] },
    '9012': { card:'9012', pin:'2222', name:'Morgan Lee',    balance:9800.00,  savings:25000.00, blocked:false, pinTries:0, transactions:[] },
};

function demoNow() { return new Date().toLocaleTimeString('en-IN', {hour12:false}); }

function demoEngine(route, p) {
    const db = DEMO_DB;
    const ok  = (extra={}) => ({ status:'ok',    ...extra });
    const err = (message)  => ({ status:'error', message });

    if (route === 'login') {
        const acc = db[p.card];
        if (!acc) return err('Card not recognized.');
        if (acc.blocked) return err('Card is blocked. Contact your bank.');
        if (acc.pin !== p.pin) {
            acc.pinTries++;
            if (acc.pinTries >= 3) { acc.blocked = true; return err('Too many incorrect PINs. Card blocked.'); }
            return err(`Incorrect PIN. ${3 - acc.pinTries} attempt(s) remaining.`);
        }
        acc.pinTries = 0;
        return ok({ account: JSON.parse(JSON.stringify(acc)) });
    }
    if (route === 'balance') {
        const acc = db[p.card];
        if (!acc) return err('Account not found.');
        return ok({ account: JSON.parse(JSON.stringify(acc)) });
    }
    if (route === 'withdraw') {
        const acc = db[p.card];
        if (!acc) return err('Account not found.');
        const amt = parseFloat(p.amount);
        if (!amt || amt <= 0) return err('Invalid amount.');
        if (amt % 100 !== 0) return err('Amount must be in multiples of Rs.100.');
        if (amt > 50000) return err('Exceeds limit of Rs.50000.00.');
        if (amt > acc.balance) return err('Insufficient balance.');
        acc.balance -= amt;
        acc.transactions.unshift({ type:'Withdrawal', amount:-amt, balance:acc.balance, time:demoNow() });
        return ok({ account: JSON.parse(JSON.stringify(acc)), withdrawn: amt });
    }
    if (route === 'deposit') {
        const acc = db[p.card];
        if (!acc) return err('Account not found.');
        const amt = parseFloat(p.amount);
        if (!amt || amt <= 0) return err('Invalid amount.');
        if (amt > 200000) return err('Exceeds max deposit.');
        acc.balance += amt;
        acc.transactions.unshift({ type:'Deposit', amount:+amt, balance:acc.balance, time:demoNow() });
        return ok({ account: JSON.parse(JSON.stringify(acc)), deposited: amt });
    }
    if (route === 'transfer') {
        const from = db[p.from], to = db[p.to];
        if (!from) return err('Source account not found.');
        if (!to)   return err('Target account not found.');
        const amt = parseFloat(p.amount);
        if (!amt || amt <= 0) return err('Invalid amount.');
        if (amt > 100000) return err('Exceeds transfer limit.');
        if (amt > from.balance) return err('Insufficient balance.');
        from.balance -= amt;
        to.balance   += amt;
        from.transactions.unshift({ type:`Transfer Out to ${to.name}`,  amount:-amt, balance:from.balance, time:demoNow() });
        to.transactions.unshift(  { type:`Transfer In from ${from.name}`,amount:+amt, balance:to.balance,   time:demoNow() });
        return ok({ account: JSON.parse(JSON.stringify(from)), transferred: amt, toName: to.name });
    }
    if (route === 'changepin') {
        const acc = db[p.card];
        if (!acc) return err('Account not found.');
        if (acc.pin !== p.oldPin) return err('Current PIN is incorrect.');
        if (!/^\d{4}$/.test(p.newPin)) return err('New PIN must be exactly 4 digits.');
        if (p.newPin === p.oldPin) return err('New PIN cannot be same as old PIN.');
        acc.pin = p.newPin;
        return ok({ message:'PIN changed successfully.' });
    }
    if (route === 'accounts') {
        const list = Object.values(db)
            .filter(a => a.card !== p.exclude)
            .map(a => ({ card: a.card, name: a.name }));
        return ok({ accounts: list });
    }
    return err('Unknown route: ' + route);
}
