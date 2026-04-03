// ============================================================
//  QUANTITY MEASUREMENT — script.js
// ============================================================

const API_BASE_URL = 'http://localhost:5027/api';

// --- State ---
let currentToken = localStorage.getItem('token');
let currentUser  = localStorage.getItem('user');

const unitsMap = {
    length:      ['Inches', 'Feet', 'Yards', 'Centimeters'],
    weight:      ['Grams', 'Kilograms', 'Pound'],
    volume:      ['MilliLiter', 'Litre', 'Gallon'],
    temperature: ['Celsius', 'Fahrenheit', 'Kelvin']
};
const categoryIcons    = { length:'📏', weight:'⚖️', volume:'💧', temperature:'🌡️' };
const operationSymbols = { convert:'→', add:'+', subtract:'−', divide:'÷', compare:'=' };
const operationLabels  = { convert:'CONVERT', add:'ADD', subtract:'SUBTRACT', divide:'DIVIDE', compare:'COMPARE' };

// ============================================================
//  INIT
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
    populateUnits();
    syncCategoryIcon();
    syncOperationTag();
    toggleSecondValue();
    updateAuthUI();
});

// ============================================================
//  CALCULATOR CONTROLS
// ============================================================
document.getElementById('category').addEventListener('change', () => {
    populateUnits();
    syncCategoryIcon();
});
document.getElementById('operation').addEventListener('change', () => {
    syncOperationTag();
    toggleSecondValue();
});

function populateUnits() {
    const cat = document.getElementById('category').value;
    ['unit1','unit2','target-unit'].forEach(id => {
        const el = document.getElementById(id);
        el.innerHTML = unitsMap[cat].map(u => `<option value="${u}">${u}</option>`).join('');
    });
}

function syncCategoryIcon() {
    document.getElementById('cat-icon').textContent = categoryIcons[document.getElementById('category').value] || '📐';
}

function syncOperationTag() {
    const op = document.getElementById('operation').value;
    document.getElementById('op-tag').textContent = op.slice(0,3).toUpperCase();
}

function toggleSecondValue() {
    const op = document.getElementById('operation').value;
    document.getElementById('value2-group').classList.toggle('hidden', op === 'convert');
}

// ============================================================
//  CALCULATE
// ============================================================
document.getElementById('btn-calculate').addEventListener('click', async () => {
    const operation    = document.getElementById('operation').value;
    const rawCategory  = document.getElementById('category').value;
    const safeCategory = rawCategory[0].toUpperCase() + rawCategory.slice(1);
    const needsV2      = operation !== 'convert';

    // Validate
    const v1 = document.getElementById('value1').value.trim();
    if (!v1) { showToast('Enter a value in the first field', 'error'); return; }
    const v2 = document.getElementById('value2').value.trim();
    if (needsV2 && !v2) { showToast('Enter a value in the second field', 'error'); return; }

    const u1  = document.getElementById('unit1').value;
    const u2  = document.getElementById('unit2').value;
    const tgt = document.getElementById('target-unit').value;

    const payload = {
        Category:   safeCategory,
        Value1:     { Value: parseFloat(v1), Unit: u1 },
        TargetUnit: tgt
    };
    if (needsV2) payload.Value2 = { Value: parseFloat(v2), Unit: u2 };

    const headers = { 'Content-Type': 'application/json' };
    if (currentToken) headers['Authorization'] = `Bearer ${currentToken}`;

    // Loading
    const btn     = document.getElementById('btn-calculate');
    const btnText = document.getElementById('btn-text');
    btn.disabled  = true;
    btnText.textContent = 'Calculating…';

    try {
        const res  = await fetch(`${API_BASE_URL}/Measurement/${operation}`, {
            method: 'POST', headers, body: JSON.stringify(payload)
        });

        const raw = await res.text();
        let data;
        try { data = JSON.parse(raw); } catch(_) { data = raw; }

        console.log('[QM] raw:', raw, '| parsed:', data);

        if (!res.ok) {
            let msg = 'Calculation failed.';
            if (typeof data === 'string') msg = data;
            else if (data?.message) msg = data.message;
            else if (data?.title)   msg = data.title;
            if (data?.errors) msg += ' — ' + Object.values(data.errors)[0][0];
            throw new Error(msg);
        }

        // ---- Parse result (handles any response shape) ----
        let resultText = '';
        let unitText   = '';

        if (typeof data === 'number') {
            resultText = String(data);
        } else if (typeof data === 'string') {
            resultText = data;
        } else if (data !== null && typeof data === 'object') {
            if (data.areEqual !== undefined) {
                resultText = data.areEqual ? 'Equal' : 'Not Equal';
            } else if (data.value !== undefined && data.unit !== undefined) {
                resultText = String(data.value);
                unitText   = data.unit;
            } else if (data.value !== undefined) {
                resultText = String(data.value);
                unitText   = tgt;
            } else if (data.result !== undefined) {
                resultText = String(data.result);
            } else if (data.convertedValue !== undefined) {
                resultText = String(data.convertedValue);
                unitText   = tgt;
            } else if (data.output !== undefined) {
                resultText = String(data.output);
            } else {
                resultText = Object.entries(data).map(([k,v]) => `${k}: ${v}`).join(' · ');
            }
        } else {
            resultText = raw || 'Done';
        }

        if (!unitText && operation !== 'compare') unitText = tgt;

        // ---- Update result panel ----
        showResult({
            resultText, unitText, operation, rawCategory,
            v1, u1, v2, u2, tgt
        });

        if (currentToken) fetchHistory();

    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        btn.disabled        = false;
        btnText.textContent = 'Calculate';
    }
});

// ============================================================
//  SHOW RESULT (permanent panel update)
// ============================================================
function showResult({ resultText, unitText, operation, rawCategory, v1, u1, v2, u2, tgt }) {
    const display = document.getElementById('result-display');

    // Replace idle state with actual value
    display.innerHTML = `
        <div class="result-value-block">
            <div class="result-number">${resultText}</div>
            ${unitText ? `<div class="result-unit">${unitText}</div>` : ''}
        </div>`;
    display.classList.add('has-result');

    // Op chip in header
    const chip = document.getElementById('result-chip');
    chip.textContent = operationLabels[operation] || operation.toUpperCase();
    chip.classList.add('active');

    // Breakdown section
    const breakdown = document.getElementById('result-breakdown');
    breakdown.classList.remove('hidden');

    document.getElementById('bd-input').textContent = `${v1} ${u1}`;
    document.getElementById('bd-op').textContent    = operationLabels[operation] || operation;
    document.getElementById('bd-cat').textContent   = rawCategory[0].toUpperCase() + rawCategory.slice(1);
    document.getElementById('bd-unit').textContent  = tgt;

    const val2Row = document.getElementById('bd-val2-row');
    if (operation !== 'convert') {
        document.getElementById('bd-val2').textContent = `${v2} ${u2}`;
        val2Row.classList.remove('hidden');
    } else {
        val2Row.classList.add('hidden');
    }

    // Timestamp
    const tsEl = document.getElementById('result-timestamp');
    tsEl.classList.remove('hidden');
    document.getElementById('result-time').textContent =
        'Last calculated: ' + new Date().toLocaleTimeString();
}

// ============================================================
//  AUTH
// ============================================================
let isRegistering = false;

document.getElementById('btn-show-login').addEventListener('click',    () => openAuthModal('Login'));
document.getElementById('btn-show-register').addEventListener('click', () => openAuthModal('Register'));
document.getElementById('btn-close-auth').addEventListener('click',    () => {
    document.getElementById('auth-modal').classList.add('hidden');
});
document.getElementById('btn-unlock-history').addEventListener('click', () => {
    showToast('Sign in to unlock history', 'error');
    openAuthModal('Login');
});
document.getElementById('btn-logout').addEventListener('click', () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    currentToken = null; currentUser = null;
    updateAuthUI();
    showToast('Signed out successfully', 'success');
});

function openAuthModal(type) {
    document.getElementById('auth-modal').classList.remove('hidden');
    document.getElementById('auth-title').innerText  = type === 'Login' ? 'Welcome Back' : 'Create Account';
    document.getElementById('auth-submit').innerText = type === 'Login' ? 'Sign In' : 'Register';
    document.getElementById('auth-message').innerText = '';
    document.getElementById('username').value = '';
    document.getElementById('password').value = '';
    isRegistering = (type === 'Register');
}

document.getElementById('auth-submit').addEventListener('click', async () => {
    const endpoint = isRegistering ? '/auth/Register' : '/auth/Login';
    const payload  = {
        Username: document.getElementById('username').value.trim(),
        Password: document.getElementById('password').value
    };
    if (!payload.Username || !payload.Password) {
        document.getElementById('auth-message').innerText = 'Please fill in all fields.';
        return;
    }
    try {
        const res  = await fetch(`${API_BASE_URL}${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Authentication failed');

        if (isRegistering) {
            showToast('Registered! Please sign in.', 'success');
            openAuthModal('Login');
        } else {
            localStorage.setItem('token', data.token);
            localStorage.setItem('user',  data.user);
            currentToken = data.token; currentUser = data.user;
            document.getElementById('auth-modal').classList.add('hidden');
            updateAuthUI();
            showToast(`Welcome, ${currentUser}!`, 'success');
        }
    } catch (err) {
        document.getElementById('auth-message').innerText = err.message;
    }
});

function updateAuthUI() {
    const badge = document.getElementById('mode-badge');
    if (currentToken) {
        document.getElementById('btn-show-login').classList.add('hidden');
        document.getElementById('btn-show-register').classList.add('hidden');
        document.getElementById('btn-logout').classList.remove('hidden');
        document.getElementById('user-greeting').classList.remove('hidden');
        document.getElementById('user-greeting').innerText = `@${currentUser}`;
        badge.textContent = '● Active'; badge.className = 'badge-auth';
        document.getElementById('history-overlay').classList.add('hidden');
        document.getElementById('btn-refresh-history').classList.remove('hidden');
        fetchHistory();
    } else {
        document.getElementById('btn-show-login').classList.remove('hidden');
        document.getElementById('btn-show-register').classList.remove('hidden');
        document.getElementById('btn-logout').classList.add('hidden');
        document.getElementById('user-greeting').classList.add('hidden');
        badge.textContent = 'Guest'; badge.className = 'badge-guest';
        document.getElementById('history-overlay').classList.remove('hidden');
        document.getElementById('btn-refresh-history').classList.add('hidden');
        document.getElementById('history-body').innerHTML = '';
    }
}

// ============================================================
//  HISTORY
// ============================================================
document.getElementById('btn-refresh-history').addEventListener('click', fetchHistory);

async function fetchHistory() {
    if (!currentToken) return;
    try {
        const res = await fetch(`${API_BASE_URL}/Measurement/history`, {
            headers: { 'Authorization': `Bearer ${currentToken}` }
        });
        if (!res.ok) return;
        const data  = await res.json();
        const tbody = document.getElementById('history-body');
        tbody.innerHTML = '';

        if (!data.length) {
            tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:var(--text-3);padding:40px;font-family:var(--mono);font-size:0.8rem;">No calculations yet — make one above</td></tr>`;
            return;
        }
        data.forEach(item => {
            const d = new Date(item.timestamp).toLocaleString();
            tbody.innerHTML += `
                <tr>
                    <td class="op-cell">${item.operationType}</td>
                    <td>${item.inputDetails}</td>
                    <td class="res-cell">${item.result}</td>
                    <td class="time-cell">${d}</td>
                </tr>`;
        });
    } catch (e) { console.error('History error', e); }
}

// ============================================================
//  TOASTS
// ============================================================
function showToast(message, type = 'info') {
    const wrap  = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    const txt = document.createElement('span');
    txt.textContent = message;

    toast.appendChild(dot);
    toast.appendChild(txt);
    wrap.appendChild(toast);

    setTimeout(() => {
        toast.style.transition = 'opacity 0.3s, transform 0.3s';
        toast.style.opacity    = '0';
        toast.style.transform  = 'translateX(16px)';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}