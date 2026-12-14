const $ = (selector) => document.querySelector(selector);
let token = '';
let activeTab = 'overview';
async function api(url, options = {}) {
  const response = await fetch(url, { headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Hitilafu imetokea.');
  return data;
}
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function money(value) { return `TSh ${Number(value || 0).toLocaleString('en-US')}`; }
function table(headers, rows) { return `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${headers.length}">Hakuna taarifa bado.</td></tr>`}</tbody></table></div>`; }
function setContent(html) { $('#content').innerHTML = html; }
$('#loginBtn').addEventListener('click', login);
$('#password').addEventListener('keydown', (event) => { if (event.key === 'Enter') login(); });
async function login() {
  $('#loginMsg').textContent = '';
  try {
    const result = await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ username: $('#username').value.trim(), password: $('#password').value }) });
    token = result.token;
    $('#password').value = '';
    $('#login').classList.add('hidden');
    $('#dashboard').classList.remove('hidden');
    await render();
  } catch (error) { $('#loginMsg').textContent = error.message; }
}
$('#logout').addEventListener('click', () => { token = ''; $('#dashboard').classList.add('hidden'); $('#login').classList.remove('hidden'); });
$('#tabs').addEventListener('click', (event) => { const button = event.target.closest('[data-tab]'); if (button) { activeTab = button.dataset.tab; render(); } });
async function render() {
  document.querySelectorAll('#tabs button').forEach((button) => button.classList.toggle('active', button.dataset.tab === activeTab));
  setContent('<p>Inapakia taarifa…</p>');
  try {
    if (activeTab === 'overview') {
      const d = await api('/api/admin/summary');
      setContent(`<h2>Muhtasari wa biashara</h2><div class="admin-cards">${[['Wateja', d.customers], ['Malipo yanayosubiri', d.pendingPayments], ['Malipo yaliyothibitishwa leo', d.paidToday], ['Mapato yaliyothibitishwa leo', money(d.revenueToday)], ['Sessions zilizounganishwa', d.activeGrants]].map(([label, value]) => `<div class="admin-stat"><small>${label}</small><b>${value}</b></div>`).join('')}</div><p class="notice">Takwimu zinaonyesha rekodi zilizopo kwenye database. Router bado haijaunganishwa, hivyo hakuna session inayohesabiwa kuwa online.</p>`);
    } else if (activeTab === 'customers') {
      const d = await api('/api/admin/customers');
      setContent('<h2>Wateja waliosajiliwa</h2>' + table(['Namba', 'Jina', 'Tarehe ya kujiunga', 'Idadi ya maombi'], d.map((x) => `<tr><td>${esc(x.phone)}</td><td>${esc(x.name)}</td><td>${esc(x.created_at)}</td><td>${x.payments}</td></tr>`).join('')));
    } else if (activeTab === 'payments') {
      const d = await api('/api/admin/payments');
      setContent('<h2>Malipo</h2>' + table(['Reference', 'Mteja', 'Kifurushi', 'Kiasi', 'Njia', 'Hali', 'Tarehe', 'Kitendo'], d.map((x) => `<tr><td>${esc(x.reference)}</td><td>${esc(x.phone)}</td><td>${esc(x.package_name)}</td><td>${money(x.amount_tzs)}</td><td>${esc(x.method)}</td><td>${esc(x.status)}</td><td>${esc(x.created_at)}</td><td>${x.status === 'pending' ? `<button class="action" data-verify="${x.id}">Thibitisha</button>` : '—'}</td></tr>`).join('')) + '<p class="notice">Thibitisha malipo baada ya kuona muamala halisi kwenye akaunti ya biashara. Kwa sasa uthibitisho ni wa mmiliki; hakuna mobile-money API iliyounganishwa.</p>');
    } else if (activeTab === 'packages') {
      const d = await api('/api/admin/packages');
      setContent(`<h2>Vifurushi</h2>${table(['Jina', 'Dakika', 'Bei', 'Mbps', 'Vifaa', 'Hali', 'Kitendo'], d.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.minutes}</td><td>${money(x.price_tzs)}</td><td>${x.speed_mbps}</td><td>${x.devices}</td><td>${x.active ? 'Hai' : 'Imefichwa'}</td><td><button class="action" data-toggle-package="${x.id}" data-active="${x.active ? 1 : 0}">${x.active ? 'Ficha' : 'Washa'}</button></td></tr>`).join(''))}<hr><h3>Ongeza kifurushi</h3><div class="admin-form"><div><label for="pname">Jina</label><input id="pname" maxlength="80" placeholder="Mfano: Siku 1"></div><div><label for="pmin">Muda (dakika)</label><input id="pmin" type="number" min="1" value="1440"></div><div><label for="pprice">Bei (TSh)</label><input id="pprice" type="number" min="0"></div><div><label for="pspeed">Kasi (Mbps)</label><input id="pspeed" type="number" min="1" value="5"></div><div><label for="pdev">Vifaa</label><input id="pdev" type="number" min="1" value="1"></div><button id="addPackage">Hifadhi kifurushi</button></div>`);
    } else if (activeTab === 'vouchers') {
      const [d, packages] = await Promise.all([api('/api/admin/vouchers'), api('/api/admin/packages')]);
      setContent(`<h2>Vocha</h2><div class="admin-form"><div><label for="vpackage">Kifurushi</label><select id="vpackage">${packages.filter((p) => p.active).map((p) => `<option value="${p.id}">${esc(p.name)} — ${money(p.price_tzs)}</option>`).join('')}</select></div><div><label for="vcount">Idadi (1–500)</label><input id="vcount" type="number" min="1" max="500" value="10"></div><button id="generate">Tengeneza vocha</button></div><div id="newCodes"></div><hr>${table(['Code', 'Kifurushi', 'Hali', 'Mteja', 'Tarehe'], d.map((x) => `<tr><td>${esc(x.code)}</td><td>${esc(x.package_name)}</td><td>${esc(x.status)}</td><td>${esc(x.phone || '—')}</td><td>${esc(x.created_at)}</td></tr>`).join(''))}`);
    } else if (activeTab === 'feedback') {
      const d = await api('/api/admin/feedback');
      setContent('<h2>Maoni ya wateja</h2>' + table(['Namba', 'Nyota', 'Maoni', 'Tarehe'], d.map((x) => `<tr><td>${esc(x.phone)}</td><td>${'★'.repeat(x.rating)}</td><td>${esc(x.message)}</td><td>${esc(x.created_at)}</td></tr>`).join('')));
    } else if (activeTab === 'system') {
      const d = await api('/api/admin/system-status');
      setContent(`<h2>Hali ya maandalizi</h2><div class="admin-cards">${[['Backend', d.backend ? 'Inafanya kazi' : 'Haifanyi kazi'], ['Database', d.database ? 'Tayari' : 'Tatizo'], ['Router', d.routerConfigured ? 'Imewekwa' : 'Haijaunganishwa'], ['Malipo ya moja kwa moja', d.paymentConfigured ? 'Yamewekwa' : 'Hayajaunganishwa'], ['SMS', d.smsConfigured ? 'Imewekwa' : 'Haijaunganishwa']].map(([label, value]) => `<div class="admin-stat"><small>${label}</small><b class="status-value">${value}</b></div>`).join('')}</div><p class="notice">RouterOS v7.10 itasanidiwa baada ya kupata taarifa za WAN/LAN na Hotspot. Usifungue API ya router moja kwa moja kwenye internet.</p>`);
    }
  } catch (error) { setContent(`<p class="message error">${esc(error.message)}</p>`); }
}
$('#content').addEventListener('click', async (event) => {
  const verify = event.target.closest('[data-verify]');
  const toggle = event.target.closest('[data-toggle-package]');
  try {
    if (verify) { const result = await api(`/api/admin/payments/${verify.dataset.verify}/verify`, { method: 'POST' }); alert(result.message); render(); }
    if (toggle) { await api(`/api/admin/packages/${toggle.dataset.togglePackage}`, { method: 'PATCH', body: JSON.stringify({ active: toggle.dataset.active !== '1' }) }); render(); }
    if (event.target.id === 'addPackage') {
      await api('/api/admin/packages', { method: 'POST', body: JSON.stringify({ name: $('#pname').value, minutes: Number($('#pmin').value), priceTzs: Number($('#pprice').value), speedMbps: Number($('#pspeed').value), devices: Number($('#pdev').value) }) }); render();
    }
    if (event.target.id === 'generate') {
      const result = await api('/api/admin/vouchers', { method: 'POST', body: JSON.stringify({ packageId: Number($('#vpackage').value), count: Number($('#vcount').value) }) });
      $('#newCodes').innerHTML = `<p class="notice">Hifadhi codes hizi. Zitaonekana hapa mara hii tu.</p><pre class="code-output">${result.codes.map(esc).join('\n')}</pre>`;
    }
  } catch (error) { alert(error.message); }
});
