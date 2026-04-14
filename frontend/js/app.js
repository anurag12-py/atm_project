/**
 * app.js — ATM Application State Machine
 * Manages all screens and wires UI events to API calls.
 */

// ── App state ────────────────────────────────────────────────
const App = {
    screen:  'welcome',
    card:    '',
    account: null,
    pinBuf:  '',
    timeout: null,
};

// ── Session timeout (60s idle) ───────────────────────────────
function resetTimeout() {
    clearTimeout(App.timeout);
    if (App.screen !== 'welcome' && App.screen !== 'locked') {
        App.timeout = setTimeout(() => {
            showMsg('Session timed out. Please re-insert card.');
            setTimeout(goWelcome, 2000);
        }, 60000);
    }
}

// ── Navigation ───────────────────────────────────────────────
function goWelcome() {
    clearTimeout(App.timeout);
    App.screen = 'welcome'; App.card = ''; App.account = null; App.pinBuf = '';
    setStatus('online');
    screenWelcome();
}

function goMenu() { App.screen = 'menu'; screenMenu(); resetTimeout(); }

// ── SCREEN: Welcome ──────────────────────────────────────────
function screenWelcome() {
    renderScreen(`
      <div class="screen-title">WELCOME ${apiBadge()}</div>
      <div class="screen-msg">Enter your 4-digit card number to begin.</div>
      <div style="margin-top:14px;text-align:center">
        <div style="font-size:10px;color:#1a3a5a;letter-spacing:2px;margin-bottom:6px">DEMO ACCOUNTS</div>
        <div style="font-size:10px;color:#2a4a6a">Card 1234 &middot; PIN 0000 &middot; Alex Johnson</div>
        <div style="font-size:10px;color:#2a4a6a">Card 5678 &middot; PIN 1111 &middot; Sam Rivera</div>
        <div style="font-size:10px;color:#2a4a6a">Card 9012 &middot; PIN 2222 &middot; Morgan Lee</div>
      </div>
      <div style="text-align:center;margin-top:14px;font-size:10px;color:#1a3a5a" class="blink">&#9654; PRESS ANY KEY TO START</div>
    `);
    renderControls(`
      <div class="keypad-section"><div class="numpad">
        ${[1,2,3,4,5,6,7,8,9].map(n=>`<button class="kb kb-num" onclick="flashKey(this);screenEnterCard()">${n}</button>`).join('')}
        <button class="kb kb-clr" onclick="flashKey(this);screenEnterCard()">*</button>
        <button class="kb kb-num" onclick="flashKey(this);screenEnterCard()">0</button>
        <button class="kb kb-ok"  onclick="flashKey(this);screenEnterCard()">&#9654;</button>
      </div></div>
    `);
}

// ── SCREEN: Enter Card ───────────────────────────────────────
function screenEnterCard() {
    App.screen = 'enterCard';
    renderScreen(`
      <div class="screen-title">ENTER CARD NUMBER</div>
      <div class="screen-msg">Enter your 4-digit card number:</div>
      <input class="atm-input" id="card-field" maxlength="4" placeholder="_ _ _ _" autocomplete="off"
        style="margin-top:12px;font-size:20px;text-align:center;letter-spacing:8px"
        oninput="this.value=this.value.replace(/\\D/g,'').slice(0,4)" />
      <div id="card-err" class="screen-error"></div>
    `);
    renderControls(buildNumpadFull({
        onDigit: (d) => {
            const f = document.getElementById('card-field');
            if (f && f.value.length < 4) f.value += d;
        },
        onClear: () => {
            const f = document.getElementById('card-field');
            if (f) f.value = f.value.slice(0,-1);
        },
        onEnter: submitCard,
        onCancel: goWelcome,
    }));
    setTimeout(() => document.getElementById('card-field')?.focus(), 50);
    resetTimeout();
}

async function submitCard() {
    const card = document.getElementById('card-field')?.value || '';
    if (card.length !== 4) {
        document.getElementById('card-err').textContent = 'Please enter a 4-digit card number.';
        return;
    }
    App.card = card;
    screenEnterPin();
}

// ── SCREEN: Enter PIN ────────────────────────────────────────
function screenEnterPin() {
    App.screen = 'enterPin'; App.pinBuf = '';
    renderScreen(`
      <div class="screen-title">ENTER PIN</div>
      <div class="screen-msg">Card: &middot;&middot;&middot;&middot; ${App.card}<br>Enter your 4-digit PIN:</div>
      <div class="pin-dots" id="pin-dots">${pinDotsHtml(0)}</div>
      <div id="pin-err" class="screen-error"></div>
    `);
    renderControls(buildNumpadFull({
        onDigit: (d) => {
            if (App.pinBuf.length < 4) {
                App.pinBuf += d;
                document.getElementById('pin-dots').innerHTML = pinDotsHtml(App.pinBuf.length);
            }
        },
        onClear: () => {
            if (App.pinBuf.length) {
                App.pinBuf = App.pinBuf.slice(0,-1);
                document.getElementById('pin-dots').innerHTML = pinDotsHtml(App.pinBuf.length);
            }
        },
        onEnter: submitPin,
        onCancel: goWelcome,
    }));
    resetTimeout();
}

async function submitPin() {
    if (App.pinBuf.length < 4) {
        document.getElementById('pin-err').textContent = 'Please enter all 4 digits.';
        return;
    }
    showLoader('Verifying PIN...');
    setStatus('busy');
    const res = await ATM_API.login(App.card, App.pinBuf);
    hideLoader();
    if (res.status === 'ok') {
        App.account = res.account;
        setStatus('online');
        goMenu();
    } else {
        setStatus('online');
        App.pinBuf = '';
        document.getElementById('pin-dots').innerHTML = pinDotsHtml(0);
        document.getElementById('pin-err').textContent = res.message;
        if (res.message.includes('blocked')) {
            setStatus('locked');
            setTimeout(goWelcome, 3000);
        }
    }
}

// ── SCREEN: Main Menu ────────────────────────────────────────
function screenMenu() {
    renderScreen(`
      <div class="screen-title">MAIN MENU</div>
      <div class="screen-msg" style="font-size:11px">
        ${App.account.name} &nbsp;|&nbsp; &middot;&middot;&middot;&middot; ${App.card}
      </div>
    `);
    renderControls(`
      <div class="action-menu" style="margin-top:0.8rem">
        <button class="menu-btn" onclick="screenBalance()">      <span class="icon">&#9673;</span> Check Balance</button>
        <button class="menu-btn" onclick="screenWithdraw()">     <span class="icon">&#8593;</span> Withdraw Cash</button>
        <button class="menu-btn" onclick="screenDeposit()">      <span class="icon">&#8595;</span> Deposit Cash</button>
        <button class="menu-btn" onclick="screenTransfer()">     <span class="icon">&#8644;</span> Fund Transfer</button>
        <button class="menu-btn" onclick="screenStatement()">    <span class="icon">&#9776;</span> Mini Statement</button>
        <button class="menu-btn" onclick="screenChangePin()">    <span class="icon">&#9918;</span> Change PIN</button>
        <button class="menu-btn danger" onclick="doLogout()">    <span class="icon">&#10005;</span> Exit / Eject Card</button>
      </div>
    `);
    resetTimeout();
}

// ── SCREEN: Balance ──────────────────────────────────────────
async function screenBalance() {
    showLoader('Fetching balance...');
    const res = await ATM_API.balance(App.card);
    hideLoader();
    if (res.status !== 'ok') { showMsg(res.message); return; }
    App.account = res.account;
    renderScreen(`
      <div class="screen-title">ACCOUNT BALANCE</div>
      <div class="screen-label">CURRENT ACCOUNT</div>
      <div class="balance-amount">${fmt(App.account.balance)}</div>
      <hr class="receipt-divider">
      <div class="receipt-line">Savings Account <span>${fmt(App.account.savings)}</span></div>
      <div class="receipt-line" style="margin-top:4px">Total Net Worth
        <span style="color:#00e676">${fmt(App.account.balance + App.account.savings)}</span>
      </div>
    `);
    renderControls(`<div style="margin-top:1rem">
      <button class="menu-btn" style="width:100%" onclick="goMenu()"><span class="icon">&#8592;</span> Back to Menu</button>
    </div>`);
    resetTimeout();
}

// ── SCREEN: Withdraw ─────────────────────────────────────────
function screenWithdraw() {
    renderScreen(`
      <div class="screen-title">WITHDRAW CASH</div>
      <div class="screen-msg">Available: <span style="color:#00e676">${fmt(App.account.balance)}</span></div>
      <div class="quick-amounts">
        ${[500,1000,2000,5000,10000,20000].map(a =>
          `<button class="quick-btn" onclick="document.getElementById('amt').value=${a}">Rs.${a.toLocaleString('en-IN')}</button>`
        ).join('')}
      </div>
      <input class="atm-input" id="amt" type="number" min="100" step="100" placeholder="Custom amount" />
      <div id="w-err" class="screen-error"></div>
    `);
    renderControls(`<div style="margin-top:8px;display:flex;gap:7px">
      <button class="menu-btn" style="flex:1" onclick="goMenu()"><span class="icon">&#8592;</span> Back</button>
      <button class="kb kb-ok" style="flex:1;padding:10px 0;border-radius:8px" onclick="flashKey(this);doWithdraw()">WITHDRAW</button>
    </div>`);
    resetTimeout();
}

async function doWithdraw() {
    const amt = parseFloat(document.getElementById('amt')?.value || '0');
    const err = document.getElementById('w-err');
    if (!amt || amt <= 0) { err.textContent = 'Enter a valid amount.'; return; }
    showLoader('Processing withdrawal...');
    const res = await ATM_API.withdraw(App.card, amt);
    hideLoader();
    if (res.status !== 'ok') { err.textContent = res.message; return; }
    App.account = res.account;
    err.textContent = '';
    err.style.color = '#00e676';
    err.textContent = `&#10003; ${fmt(res.withdrawn)} dispensed. Balance: ${fmt(App.account.balance)}`;
    setTimeout(goMenu, 2200);
}

// ── SCREEN: Deposit ──────────────────────────────────────────
function screenDeposit() {
    renderScreen(`
      <div class="screen-title">DEPOSIT CASH</div>
      <div class="screen-msg">Current Balance: <span style="color:#00e676">${fmt(App.account.balance)}</span></div>
      <input class="atm-input" id="dep" type="number" min="100" placeholder="Amount in Rs." style="margin-top:10px" />
      <div id="d-err" class="screen-error"></div>
    `);
    renderControls(`<div style="margin-top:8px;display:flex;gap:7px">
      <button class="menu-btn" style="flex:1" onclick="goMenu()"><span class="icon">&#8592;</span> Back</button>
      <button class="kb kb-ok" style="flex:1;padding:10px 0;border-radius:8px" onclick="flashKey(this);doDeposit()">DEPOSIT</button>
    </div>`);
    resetTimeout();
}

async function doDeposit() {
    const amt = parseFloat(document.getElementById('dep')?.value || '0');
    const err = document.getElementById('d-err');
    if (!amt || amt <= 0) { err.textContent = 'Enter a valid amount.'; return; }
    showLoader('Processing deposit...');
    const res = await ATM_API.deposit(App.card, amt);
    hideLoader();
    if (res.status !== 'ok') { err.textContent = res.message; return; }
    App.account = res.account;
    err.style.color = '#00e676';
    err.textContent = `&#10003; ${fmt(res.deposited)} deposited. Balance: ${fmt(App.account.balance)}`;
    setTimeout(goMenu, 2200);
}

// ── SCREEN: Transfer ─────────────────────────────────────────
async function screenTransfer() {
    showLoader('Loading accounts...');
    const res = await ATM_API.accounts(App.card);
    hideLoader();
    if (res.status !== 'ok') { showMsg(res.message); return; }
    const others = res.accounts;
    renderScreen(`
      <div class="screen-title">FUND TRANSFER</div>
      <div class="screen-msg">Select target account:</div>
      <div class="action-menu" style="margin-top:8px">
        ${others.map(a =>
          `<button class="menu-btn" onclick="screenTransferAmt('${a.card}','${a.name}')">
            <span class="icon">&#9633;</span> &middot;&middot;&middot;&middot; ${a.card} &nbsp; ${a.name}
          </button>`
        ).join('')}
      </div>
    `);
    renderControls(`<div style="margin-top:8px">
      <button class="menu-btn" style="width:100%" onclick="goMenu()"><span class="icon">&#8592;</span> Back</button>
    </div>`);
    resetTimeout();
}

function screenTransferAmt(toCard, toName) {
    renderScreen(`
      <div class="screen-title">FUND TRANSFER</div>
      <div class="screen-msg">To: ${toName} (&middot;&middot;&middot;&middot; ${toCard})</div>
      <div class="screen-msg">Your Balance: <span style="color:#00e676">${fmt(App.account.balance)}</span></div>
      <input class="atm-input" id="tr-amt" type="number" min="1" placeholder="Enter amount" style="margin-top:10px" />
      <div id="tr-err" class="screen-error"></div>
    `);
    renderControls(`<div style="margin-top:8px;display:flex;gap:7px">
      <button class="menu-btn" style="flex:1" onclick="screenTransfer()"><span class="icon">&#8592;</span> Back</button>
      <button class="kb kb-ok" style="flex:1;padding:10px 0;border-radius:8px"
        onclick="flashKey(this);doTransfer('${toCard}','${toName}')">SEND</button>
    </div>`);
    resetTimeout();
}

async function doTransfer(toCard, toName) {
    const amt = parseFloat(document.getElementById('tr-amt')?.value || '0');
    const err = document.getElementById('tr-err');
    if (!amt || amt <= 0) { err.textContent = 'Enter a valid amount.'; return; }
    showLoader(`Sending to ${toName}...`);
    const res = await ATM_API.transfer(App.card, toCard, amt);
    hideLoader();
    if (res.status !== 'ok') { err.textContent = res.message; return; }
    App.account = res.account;
    err.style.color = '#00e676';
    err.textContent = `&#10003; ${fmt(res.transferred)} sent to ${res.toName}.`;
    setTimeout(goMenu, 2200);
}

// ── SCREEN: Mini Statement ────────────────────────────────────
async function screenStatement() {
    showLoader('Loading transactions...');
    const res = await ATM_API.balance(App.card);
    hideLoader();
    if (res.status !== 'ok') { showMsg(res.message); return; }
    App.account = res.account;
    const txns = (App.account.transactions || []).slice(0, 8);
    const rows = txns.length
        ? txns.map(t => `
            <div class="receipt-line">
              ${t.type}
              <span style="color:${t.amount < 0 ? '#ff6644' : '#00e676'}">
                ${t.amount < 0 ? '-' : '+'}${fmt(Math.abs(t.amount))}
              </span>
            </div>
            <div style="font-size:9px;color:#1a3a5a;margin-bottom:4px">${t.time} &nbsp; Bal: ${fmt(t.balance)}</div>
          `).join('')
        : '<div class="screen-msg" style="color:#1a3a5a">No transactions yet.</div>';

    renderScreen(`
      <div class="screen-title">MINI STATEMENT</div>
      <div class="receipt-line">&middot;&middot;&middot;&middot; ${App.card} <span>${App.account.name}</span></div>
      <hr class="receipt-divider">
      <div id="txn-log">${rows}</div>
      <hr class="receipt-divider">
      <div class="receipt-line">Balance <span style="color:#00e676">${fmt(App.account.balance)}</span></div>
    `);
    renderControls(`<div style="margin-top:8px">
      <button class="menu-btn" style="width:100%" onclick="goMenu()"><span class="icon">&#8592;</span> Back to Menu</button>
    </div>`);
    resetTimeout();
}

// ── SCREEN: Change PIN ────────────────────────────────────────
function screenChangePin() {
    renderScreen(`
      <div class="screen-title">CHANGE PIN</div>
      <div class="screen-msg">Current PIN:</div>
      <input class="atm-input" id="cp-old"  type="password" maxlength="4" placeholder="Enter current PIN" />
      <div class="screen-msg">New PIN:</div>
      <input class="atm-input" id="cp-new"  type="password" maxlength="4" placeholder="4 digits" />
      <div class="screen-msg">Confirm New PIN:</div>
      <input class="atm-input" id="cp-conf" type="password" maxlength="4" placeholder="Confirm" />
      <div id="cp-err" class="screen-error"></div>
    `);
    renderControls(`<div style="margin-top:8px;display:flex;gap:7px">
      <button class="menu-btn" style="flex:1" onclick="goMenu()"><span class="icon">&#8592;</span> Back</button>
      <button class="kb kb-ok" style="flex:1;padding:10px 0;border-radius:8px" onclick="flashKey(this);doChangePin()">CHANGE</button>
    </div>`);
    resetTimeout();
}

async function doChangePin() {
    const old  = document.getElementById('cp-old')?.value;
    const nw   = document.getElementById('cp-new')?.value;
    const conf = document.getElementById('cp-conf')?.value;
    const err  = document.getElementById('cp-err');
    if (nw !== conf) { err.textContent = 'New PINs do not match.'; return; }
    showLoader('Changing PIN...');
    const res = await ATM_API.changePin(App.card, old, nw);
    hideLoader();
    if (res.status !== 'ok') { err.textContent = res.message; return; }
    err.style.color = '#00e676';
    err.textContent = '&#10003; PIN changed successfully.';
    setTimeout(goMenu, 2000);
}

// ── Logout ────────────────────────────────────────────────────
function doLogout() {
    clearTimeout(App.timeout);
    renderScreen(`
      <div class="screen-title">GOODBYE</div>
      <div class="screen-msg">Thank you for using NexBank ATM.</div>
      <div class="screen-msg" style="color:#1a3a5a;margin-top:6px">Please take your card.</div>
      <div style="text-align:center;margin-top:18px;font-size:28px;color:#2a4a6a">&#128179;</div>
    `);
    renderControls('');
    setTimeout(goWelcome, 2200);
}

// ── Generic message screen ────────────────────────────────────
function showMsg(msg) {
    renderScreen(`
      <div class="screen-title">NOTICE</div>
      <div class="screen-msg" style="color:#ff7040">${msg}</div>
    `);
    renderControls(`<div style="margin-top:8px">
      <button class="menu-btn" style="width:100%" onclick="goMenu()"><span class="icon">&#8592;</span> Back</button>
    </div>`);
}

// ── Boot ──────────────────────────────────────────────────────
(async function boot() {
    await checkBackend();   // sets API_MODE
    updateClock();
    screenWelcome();        // render welcome with correct badge
})();
