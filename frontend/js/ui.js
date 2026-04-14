/**
 * ui.js — UI helpers: keypad builder, screen renderer, loader
 */

// ── Loader ───────────────────────────────────────────────────
function showLoader(msg = 'Processing...') {
    document.getElementById('loader-msg').textContent = msg;
    document.getElementById('loader').classList.remove('hidden');
}
function hideLoader() {
    document.getElementById('loader').classList.add('hidden');
}

// ── Clock ────────────────────────────────────────────────────
function updateClock() {
    const el = document.getElementById('clock');
    if (el) el.textContent = new Date().toLocaleTimeString('en-IN', {hour12:false});
}
setInterval(updateClock, 1000);

// ── Status ───────────────────────────────────────────────────
function setStatus(state) {
    const dot  = document.getElementById('status-dot');
    const text = document.getElementById('status-text');
    if (state === 'locked') {
        dot.style.cssText  = 'width:8px;height:8px;border-radius:50%;background:#ff4444;animation:none';
        text.textContent   = 'LOCKED';
    } else if (state === 'busy') {
        dot.style.cssText  = 'width:8px;height:8px;border-radius:50%;background:#ffaa00;animation:pulse 0.5s infinite';
        text.textContent   = 'PROCESSING';
    } else {
        dot.style.cssText  = 'width:8px;height:8px;border-radius:50%;background:#00e676;animation:pulse 2s infinite';
        text.textContent   = 'ONLINE';
    }
}

// ── Screen render ────────────────────────────────────────────
function renderScreen(html) {
    const el = document.getElementById('screen-content');
    el.classList.remove('slide-in');
    void el.offsetWidth;
    el.classList.add('slide-in');
    el.innerHTML = html;
}

function renderControls(html) {
    document.getElementById('controls').innerHTML = html;
}

// ── Format money ─────────────────────────────────────────────
function fmt(n) {
    return 'Rs.' + Number(n).toLocaleString('en-IN', {minimumFractionDigits:2, maximumFractionDigits:2});
}

// ── Flash key ────────────────────────────────────────────────
function flashKey(el) {
    el.classList.remove('kb-flash');
    void el.offsetWidth;
    el.classList.add('kb-flash');
}

// ── Numpad builder ───────────────────────────────────────────
function buildNumpad({ onDigit, onClear, onEnter, onCancel, isPinPad=false }) {
    const digits = [1,2,3,4,5,6,7,8,9].map(n =>
        `<button class="kb kb-num" onclick="flashKey(this);UI_CB.digit('${n}')">${n}</button>`
    ).join('');

    const bottom = `
        <button class="kb kb-clr" onclick="flashKey(this);UI_CB.clear()">&#9003;</button>
        <button class="kb kb-num" onclick="flashKey(this);UI_CB.digit('0')">0</button>
        <button class="kb kb-ok"  onclick="flashKey(this);UI_CB.enter()">OK</button>`;

    // Store callbacks globally so inline onclick can reach them
    window.UI_CB = { digit: onDigit, clear: onClear, enter: onEnter };

    return `
      <div class="keypad-section">
        <div class="numpad">${digits}${bottom}</div>
        ${onCancel ? `<div style="margin-top:8px;">
          <button class="menu-btn danger" style="width:100%" onclick="UI_CB.cancel()">
            <span class="icon">&#10005;</span> Cancel
          </button>
        </div>` : ''}
      </div>`;
    if (onCancel) window.UI_CB.cancel = onCancel;
}

// Re-attach cancel after building (template literal runs before assignment)
function buildNumpadFull({ onDigit, onClear, onEnter, onCancel }) {
    window.UI_CB = { digit: onDigit, clear: onClear, enter: onEnter, cancel: onCancel };
    const digits = [1,2,3,4,5,6,7,8,9].map(n =>
        `<button class="kb kb-num" onclick="flashKey(this);UI_CB.digit('${n}')">${n}</button>`
    ).join('');
    return `
      <div class="keypad-section">
        <div class="numpad">
          ${digits}
          <button class="kb kb-clr" onclick="flashKey(this);UI_CB.clear()">&#9003;</button>
          <button class="kb kb-num" onclick="flashKey(this);UI_CB.digit('0')">0</button>
          <button class="kb kb-ok"  onclick="flashKey(this);UI_CB.enter()">OK</button>
        </div>
        ${onCancel ? `<div style="margin-top:8px;">
          <button class="menu-btn danger" style="width:100%" onclick="UI_CB.cancel()">
            <span class="icon">&#10005;</span> Cancel
          </button>
        </div>` : ''}
      </div>`;
}

// ── PIN dots HTML ────────────────────────────────────────────
function pinDotsHtml(filled) {
    return [0,1,2,3].map(i =>
        `<div class="pin-dot ${i < filled ? 'filled' : ''}"></div>`
    ).join('');
}

// ── API mode badge ───────────────────────────────────────────
function apiBadge() {
    const mode = (typeof API_MODE !== 'undefined') ? API_MODE : 'demo';
    if (mode === 'live') return '<span class="api-badge live">C++ LIVE</span>';
    return '<span class="api-badge demo">DEMO MODE</span>';
}
