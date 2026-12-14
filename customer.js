const $ = (selector) => document.querySelector(selector);
let selectedPackage = null;
let packages = [];

// Chagua njia ya malipo na ihifadhi thamani kwenye hidden input.
document.querySelectorAll('[data-method]').forEach((button) => {
  button.addEventListener('click', () => {
    const methodInput = $('#method');
    if (!methodInput) return;
    methodInput.value = button.dataset.method;
    document.querySelectorAll('[data-method]').forEach((option) => {
      option.classList.toggle('active', option === button);
      option.setAttribute('aria-pressed', String(option === button));
    });
  });
});

async function api(url, options = {}) {
  const response = await fetch(url, { headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }, ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Hitilafu imetokea. Jaribu tena.');
  return data;
}
function showMessage(message, type = 'info') {
  const el = $('#message');
  el.hidden = false;
  el.className = `message ${type}`;
  el.textContent = message;
}
function durationLabel(minutes) {
  if (minutes % 10080 === 0) return `${minutes / 10080} wiki`;
  if (minutes % 1440 === 0) return `${minutes / 1440} siku`;
  if (minutes % 60 === 0) return `${minutes / 60} saa`;
  return `${minutes} dakika`;
}
function renderPackages() {
  const container = $('#packages');
  if (!packages.length) {
    container.innerHTML = '<p class="empty-state">Hakuna kifurushi kinachopatikana kwa sasa.</p>';
    return;
  }
  container.innerHTML = packages.map((item) => `
    <button type="button" class="package-card ${selectedPackage === item.id ? 'selected' : ''}" data-package="${item.id}" aria-pressed="${selectedPackage === item.id}">
      <span class="package-top"><span class="package-name">${escapeHtml(item.name)}</span><span class="package-check" aria-hidden="true">✓</span></span>
      <strong class="package-price">TSh ${Number(item.price_tzs).toLocaleString('en-US')}</strong>
      <span class="package-meta">${durationLabel(item.minutes)} · ${Number(item.speed_mbps)} Mbps</span>
      <span class="package-meta">${Number(item.devices)} ${Number(item.devices) === 1 ? 'kifaa' : 'vifaa'}</span>
    </button>`).join('');
  container.querySelectorAll('[data-package]').forEach((button) => button.addEventListener('click', () => {
    selectedPackage = Number(button.dataset.package);
    renderPackages();
  }));
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
async function loadPackages() {
  try {
    packages = await api('/api/packages');
    renderPackages();
  } catch (error) {
    $('#packages').innerHTML = `<p class="empty-state">${escapeHtml(error.message)} Hakikisha server imewashwa.</p>`;
  }
}
$('#buy').addEventListener('click', async () => {
  const button = $('#buy');
  try {
    if (!selectedPackage) throw new Error('Chagua kifurushi kwanza.');
    const phone = $('#phone').value.trim();
    if (!phone) throw new Error('Weka namba yako ya simu.');
    button.disabled = true;
    button.textContent = 'Inatuma ombi…';
    const result = await api('/api/payments/create', { method: 'POST', body: JSON.stringify({ phone, name: $('#name').value.trim(), packageId: selectedPackage, method: $('#method').value }) });
    if ($('#paymentRef')) $('#paymentRef').value = result.reference;
    showMessage(`Ombi limehifadhiwa. Reference: ${result.reference}. Kiasi: TSh ${Number(result.amountTzs).toLocaleString('en-US')}. Hali: inasubiri uthibitisho.`, 'success');
  } catch (error) {
    showMessage(error.message, 'error');
  } finally {
    button.disabled = false;
    button.innerHTML = 'Endelea na ombi la malipo <span aria-hidden="true">→</span>';
  }
});
$('#redeem').addEventListener('click', async () => {
  const button = $('#redeem');
  try {
    if (!$('#phone').value.trim()) throw new Error('Weka namba ya simu kwanza.');
    if (!$('#voucher').value.trim()) throw new Error('Weka namba ya vocha.');
    button.disabled = true;
    const result = await api('/api/vouchers/redeem', { method: 'POST', body: JSON.stringify({ phone: $('#phone').value.trim(), code: $('#voucher').value.trim() }) });
    showMessage(result.message, 'success');
  } catch (error) {
    showMessage(error.message, 'error');
  } finally { button.disabled = false; }
});
$('#sendFeedback').addEventListener('click', async () => {
  try {
    if (!$('#phone').value.trim()) throw new Error('Weka namba ya simu kwanza ili kutuma maoni.');
    await api('/api/feedback', { method: 'POST', body: JSON.stringify({ phone: $('#phone').value.trim(), rating: Number($('#rating').value), message: $('#feedback').value.trim() }) });
    showMessage('Asante! Maoni yako yamehifadhiwa.', 'success');
    $('#feedback').value = '';
  } catch (error) { showMessage(error.message, 'error'); }
});
const checkPaymentButton = $('#checkPayment');
if (checkPaymentButton) {
  checkPaymentButton.addEventListener('click', async () => {
    const output = $('#paymentStatus');
    try {
      const reference = $('#paymentRef')?.value.trim();
      if (!reference) throw new Error('Weka payment reference.');
      const result = await api(`/api/payments/${encodeURIComponent(reference)}`);
      if (output) output.textContent = `Hali: ${result.statusLabel}. Kifurushi: ${result.packageName}. ${result.message}`;
    } catch (error) {
      if (output) output.textContent = error.message;
      else showMessage(error.message, 'error');
    }
  });
}
$('#year').textContent = new Date().getFullYear();
loadPackages();
