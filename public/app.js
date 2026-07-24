async function fetchJSON(url, opts) {
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

const carriersEl = document.getElementById('carriers');
const shippersEl = document.getElementById('shippers');
const matchesEl = document.getElementById('matches');
const kOpen = document.getElementById('k-open');
const kDemand = document.getElementById('k-demand');
const kLocked = document.getElementById('k-locked');
const kMargin = document.getElementById('k-margin');

let carriers = [];
let shippers = [];
let locked = [];

document.getElementById('add-sample-carriers').addEventListener('click', () => {
  carriers.push({ id:'CR-2048', name:'Maersk', rate:1835, available_slots:14 });
  carriers.push({ id:'CR-2173', name:'Hapag-Lloyd', rate:1690, available_slots:22 });
  carriers.push({ id:'CR-2191', name:'CMA CGM', rate:1575, available_slots:9 });
  renderCarriers();
});
document.getElementById('add-sample-shippers').addEventListener('click', () => {
  shippers.push({ id:'SH-8812', name:'IKEA', boxes:8, origin:'Los Angeles, US', dest:'Yokohama, JP', max_rate:2240 });
  shippers.push({ id:'SH-8864', name:'Williams-Sonoma', boxes:12, origin:'Long Beach, US', dest:'Busan, KR', max_rate:2055 });
  renderShippers();
});

function renderCarriers() {
  carriersEl.innerHTML = '';
  carriers.forEach(c => {
    const el = document.createElement('div'); el.className='card';
    el.innerHTML = `<h4>${c.name} <small style="font-weight:400;color:#9fb4c4"> ${c.id}</small> <button class="lock" data-id="${c.id}">Edit</button></h4>
      <p>Rate: $${c.rate} / box • slots: ${c.available_slots}</p>`;
    carriersEl.appendChild(el);
  });
}
function renderShippers() {
  shippersEl.innerHTML = '';
  shippers.forEach(s => {
    const el = document.createElement('div'); el.className='card';
    el.innerHTML = `<h4>${s.name} <small style="font-weight:400;color:#9fb4c4"> ${s.id}</small></h4>
      <p>Boxes: ${s.boxes} • ${s.origin} → ${s.dest} • Max rate: $${s.max_rate}</p>`;
    shippersEl.appendChild(el);
  });
}

document.getElementById('btn-run').addEventListener('click', async () => {
  if (shippers.length === 0 || carriers.length === 0) return alert('Add sample carriers and shippers first (or add your own).');
  const shipperRequest = shippers[0]; // demo: single shipper
  try {
    const payload = { shipperRequest, carrierInventory: carriers };
    const res = await fetch('/api/match', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(payload) });
    const data = await res.json();
    if (!data.success) return alert('Match error: ' + (data.error || 'unknown'));
    renderMatches(data.matchCandidates, data.analysis, data.marketData);
    updateKPIs(data.matchCandidates);
  } catch (e) {
    alert('Error: ' + e.message);
  }
});

function renderMatches(matches, analysis, marketData) {
  matchesEl.innerHTML = '';
  matches.forEach(m => {
    const el = document.createElement('div'); el.className='card';
    el.innerHTML = `<h4>${m.carrier.name || m.carrierId} <small style="font-weight:400;color:#9fb4c4">${m.carrierId}</small>
      <button class="lock" data-id="${m.carrierId}">LOCK</button></h4>
      <p>Prob: ${m.probability}% • Expected gross: $${m.expectedGrossSpread} • Broker: $${m.brokerCut}</p>
      <div style="margin-top:8px"><button class="invoice" data-id="${m.carrierId}">Invoice</button>
      <button class="checkout" data-amount="${(m.expectedGrossSpread + m.brokerCut) * 100}">Create Checkout</button></div>`;
    matchesEl.appendChild(el);
  });

  matchesEl.querySelectorAll('button.lock').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.getAttribute('data-id');
    const match = matches.find(mm => mm.carrierId == id);
    locked.push(match);
    updateKPIs(matches);
    alert('Locked: ' + id);
  }));
  matchesEl.querySelectorAll('button.invoice').forEach(btn => btn.addEventListener('click', async () => {
    const id = btn.getAttribute('data-id');
    const match = matches.find(mm => mm.carrierId == id);
    const r = await fetch('/api/invoice', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ match })});
    const blob = await r.blob();
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank');
  }));
  matchesEl.querySelectorAll('button.checkout').forEach(btn => btn.addEventListener('click', async () => {
    const amountCents = parseInt(btn.getAttribute('data-amount') || '1000');
    const resp = await fetch('/api/create-checkout', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ amountCents }) });
    const d = await resp.json();
    if (d.url) window.location.href = d.url;
    else alert(JSON.stringify(d));
  }));
}

function updateKPIs(matches) {
  kOpen.textContent = carriers.length;
  kDemand.textContent = shippers.reduce((a,b)=>a+b.boxes,0);
  kLocked.textContent = locked.length;
  kMargin.textContent = locked.reduce((a,b)=>a + (b.brokerCut || 0),0);
}

// Settings modal
const modal = document.getElementById('settingsModal');
document.getElementById('btn-settings').addEventListener('click', async () => {
  const keys = await fetch('/api/keys').then(r=>r.json());
  document.getElementById('freightosKey').value = '';
  document.getElementById('anthropicKey').value = '';
  document.getElementById('stripeKey').value = '';
  modal.classList.remove('hidden');
});
document.getElementById('closeSettings').addEventListener('click', () => modal.classList.add('hidden'));
document.getElementById('saveSettings').addEventListener('click', async () => {
  const FREIGHTOS_API_KEY = document.getElementById('freightosKey').value.trim();
  const ANTHROPIC_API_KEY = document.getElementById('anthropicKey').value.trim();
  const STRIPE_SECRET_KEY = document.getElementById('stripeKey').value.trim();
  const res = await fetch('/api/settings', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ FREIGHTOS_API_KEY, ANTHROPIC_API_KEY, STRIPE_SECRET_KEY })});
  const d = await res.json();
  if (d.success) {
    alert('Saved keys locally to the demo server. For production, use environment variables.');
    modal.classList.add('hidden');
  } else alert(JSON.stringify(d));
});
