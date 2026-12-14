require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const path = require('path');
const db = require('./db');
const { signAdmin, requireAdmin } = require('./auth');
const router = require('./router');

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || (process.env.JWT_SECRET.startsWith('CHANGE_') || process.env.JWT_SECRET.startsWith('REPLACE_'))) {
  throw new Error('Weka JWT_SECRET ya siri yenye angalau herufi 32 ndani ya .env kabla ya kuwasha server.');
}
const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map(x => x.trim()) : false }));
app.use(express.json({ limit: '20kb' }));
app.use('/api/', rateLimit({ windowMs: 15 * 60 * 1000, limit: 200, standardHeaders: true, legacyHeaders: false }));
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));

const q = (sql, ...args) => db.prepare(sql).all(...args);
const one = (sql, ...args) => db.prepare(sql).get(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
const cleanText = (value, max = 80) => String(value ?? '').trim().slice(0, max);
function phoneOk(value) { return /^(\+?255|0)[67]\d{8}$/.test(String(value || '').replace(/[\s-]/g, '')); }
function cleanPhone(value) {
  let number = String(value).replace(/[\s-]/g, '');
  if (number.startsWith('0')) number = '+255' + number.slice(1);
  else if (number.startsWith('255')) number = '+' + number;
  return number;
}
function ensureCustomer(phone, name = '') {
  const normalized = cleanPhone(phone);
  let customer = one('SELECT * FROM customers WHERE phone=?', normalized);
  if (!customer) {
    const result = run('INSERT INTO customers(phone,name) VALUES(?,?)', normalized, cleanText(name));
    customer = one('SELECT * FROM customers WHERE id=?', result.lastInsertRowid);
  } else if (name) {
    run('UPDATE customers SET name=? WHERE id=?', cleanText(name), customer.id);
    customer = one('SELECT * FROM customers WHERE id=?', customer.id);
  }
  run('UPDATE customers SET last_seen=CURRENT_TIMESTAMP WHERE id=?', customer.id);
  return customer;
}
function makeReference(prefix) { return `${prefix}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`; }
function statusLabel(status) {
  return ({ pending: 'Inasubiri malipo', paid_pending_activation: 'Malipo yamethibitishwa; activation inasubiri', paid: 'Imelipwa', failed: 'Imeshindikana', cancelled: 'Imefutwa' })[status] || status;
}

// Initial catalogue only: no fake customers, payments or sessions are generated.
if (!one('SELECT id FROM packages LIMIT 1')) {
  const insert = db.prepare('INSERT INTO packages(name,minutes,price_tzs,speed_mbps,devices) VALUES(?,?,?,?,?)');
  [500, 700, 1000, 1500, 5000, 10000].forEach(price => insert.run(`Siku 1 - TSh ${price.toLocaleString('en-US')}`, 1440, price, 5, 1));
}
if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD && !one('SELECT id FROM admins WHERE username=?', process.env.ADMIN_USERNAME)) {
  run('INSERT INTO admins(username,password_hash) VALUES(?,?)', cleanText(process.env.ADMIN_USERNAME, 60), bcrypt.hashSync(process.env.ADMIN_PASSWORD, 12));
}

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'TIKTECH WiFi Portal', time: new Date().toISOString() }));
app.get('/api/packages', (req, res) => res.json(q('SELECT id,name,minutes,price_tzs,speed_mbps,devices FROM packages WHERE active=1 ORDER BY price_tzs')));
app.post('/api/customers/register', (req, res) => {
  const { phone, name } = req.body || {};
  if (!phoneOk(phone)) return res.status(400).json({ error: 'Weka namba sahihi ya Tanzania, mfano 0712345678.' });
  const customer = ensureCustomer(phone, name);
  res.status(201).json({ customer: { id: customer.id, phone: customer.phone, name: customer.name } });
});
app.post('/api/payments/create', (req, res) => {
  const { phone, name, packageId, method } = req.body || {};
  if (!phoneOk(phone)) return res.status(400).json({ error: 'Namba ya simu si sahihi.' });
  const selectedPackage = one('SELECT * FROM packages WHERE id=? AND active=1', Number(packageId));
  if (!selectedPackage) return res.status(404).json({ error: 'Kifurushi hakipo au hakipatikani.' });
  const allowedMethods = ['M-Pesa', 'Mixx by Yas', 'Airtel Money', 'HaloPesa', 'Manual'];
  if (!allowedMethods.includes(method)) return res.status(400).json({ error: 'Chagua njia ya malipo iliyopo kwenye orodha.' });
  const customer = ensureCustomer(phone, name);
  const reference = makeReference('PAY');
  run('INSERT INTO payments(reference,customer_id,package_id,amount_tzs,method,payer_phone) VALUES(?,?,?,?,?,?)', reference, customer.id, selectedPackage.id, selectedPackage.price_tzs, method, cleanPhone(phone));
  res.status(201).json({ reference, amountTzs: selectedPackage.price_tzs, status: 'pending', message: 'Ombi limehifadhiwa. Malipo hayajathibitishwa bado; usitume PIN au OTP hapa.' });
});
app.get('/api/payments/:reference', (req, res) => {
  const payment = one('SELECT p.reference,p.status,p.amount_tzs,pk.name package_name FROM payments p JOIN packages pk ON pk.id=p.package_id WHERE p.reference=?', cleanText(req.params.reference, 40).toUpperCase());
  if (!payment) return res.status(404).json({ error: 'Payment reference haijapatikana.' });
  res.json({ reference: payment.reference, status: payment.status, statusLabel: statusLabel(payment.status), amountTzs: payment.amount_tzs, packageName: payment.package_name, message: payment.status === 'pending' ? 'Subiri uthibitisho wa malipo kutoka kwa mmiliki.' : payment.status === 'paid_pending_activation' ? 'Malipo yamehifadhiwa; huduma ya internet itaanza baada ya router kuunganishwa.' : payment.status === 'paid' ? 'Malipo yamethibitishwa.' : 'Wasiliana na msimamizi wa TIKTECH.' });
});
app.post('/api/vouchers/redeem', (req, res) => {
  const { phone, code } = req.body || {};
  if (!phoneOk(phone) || !code) return res.status(400).json({ error: 'Namba ya simu au vocha si sahihi.' });
  const voucherCode = cleanText(code, 40).toUpperCase();
  const voucher = one('SELECT v.*,p.minutes,p.name package_name FROM vouchers v JOIN packages p ON p.id=v.package_id WHERE v.code=?', voucherCode);
  if (!voucher) return res.status(404).json({ error: 'Vocha haipo.' });
  if (voucher.status !== 'unused') return res.status(409).json({ error: 'Vocha hii imeshatumika.' });
  const customer = ensureCustomer(phone);
  const starts = new Date();
  const expires = new Date(starts.getTime() + voucher.minutes * 60000);
  const transaction = db.transaction(() => {
    const changed = run("UPDATE vouchers SET status='used',customer_id=?,used_at=CURRENT_TIMESTAMP WHERE id=? AND status='unused'", customer.id, voucher.id);
    if (changed.changes !== 1) throw new Error('Voucher already redeemed');
    run("INSERT INTO access_grants(customer_id,package_id,starts_at,expires_at,router_status) VALUES(?,?,?,?, 'pending_router')", customer.id, voucher.package_id, starts.toISOString(), expires.toISOString());
  });
  try { transaction(); } catch { return res.status(409).json({ error: 'Vocha imeshatumika au haiwezi kutumika.' }); }
  res.json({ success: true, package: voucher.package_name, minutes: voucher.minutes, expiresAt: expires.toISOString(), message: 'Vocha imekubaliwa na muda umehifadhiwa. Internet itawashwa baada ya router kuunganishwa.' });
});
app.post('/api/feedback', (req, res) => {
  const { phone, rating, message } = req.body || {};
  if (!phoneOk(phone) || !Number.isInteger(Number(rating)) || Number(rating) < 1 || Number(rating) > 5) return res.status(400).json({ error: 'Taarifa za maoni si sahihi.' });
  const customer = ensureCustomer(phone);
  run('INSERT INTO feedback(customer_id,rating,message) VALUES(?,?,?)', customer.id, Number(rating), cleanText(message, 1000));
  res.status(201).json({ success: true });
});

app.post('/api/admin/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false }), (req, res) => {
  const { username, password } = req.body || {};
  const admin = one('SELECT * FROM admins WHERE username=?', cleanText(username, 60));
  if (!admin || !bcrypt.compareSync(String(password || ''), admin.password_hash)) return res.status(401).json({ error: 'Jina la mtumiaji au nenosiri si sahihi.' });
  res.json({ token: signAdmin(admin), username: admin.username });
});
app.use('/api/admin', requireAdmin);
app.get('/api/admin/summary', (req, res) => res.json({
  customers: one('SELECT COUNT(*) n FROM customers').n,
  pendingPayments: one("SELECT COUNT(*) n FROM payments WHERE status='pending'").n,
  paidToday: one("SELECT COUNT(*) n FROM payments WHERE status IN ('paid','paid_pending_activation') AND date(verified_at)=date('now')").n,
  revenueToday: one("SELECT COALESCE(SUM(amount_tzs),0) n FROM payments WHERE status IN ('paid','paid_pending_activation') AND date(verified_at)=date('now')").n,
  activeGrants: one("SELECT COUNT(*) n FROM access_grants WHERE expires_at>datetime('now') AND router_status='connected'").n
}));
app.get('/api/admin/system-status', (req, res) => res.json({
  backend: true,
  database: Boolean(one('SELECT 1 ok')),
  routerConfigured: process.env.ROUTER_DRIVER === 'mikrotik' && Boolean(process.env.MIKROTIK_HOST && process.env.MIKROTIK_USER && process.env.MIKROTIK_PASSWORD),
  paymentConfigured: process.env.PAYMENT_PROVIDER && process.env.PAYMENT_PROVIDER !== 'manual',
  smsConfigured: Boolean(process.env.SMS_PROVIDER && process.env.SMS_API_KEY)
}));
app.get('/api/admin/customers', (req, res) => res.json(q('SELECT c.id,c.phone,c.name,c.created_at,c.last_seen,COUNT(p.id) payments FROM customers c LEFT JOIN payments p ON p.customer_id=c.id GROUP BY c.id ORDER BY c.created_at DESC LIMIT 500')));
app.get('/api/admin/payments', (req, res) => res.json(q('SELECT p.*,c.phone,pk.name package_name FROM payments p JOIN customers c ON c.id=p.customer_id JOIN packages pk ON pk.id=p.package_id ORDER BY p.created_at DESC LIMIT 500')));
app.post('/api/admin/payments/:id/verify', (req, res) => {
  const payment = one("SELECT * FROM payments WHERE id=? AND status='pending'", Number(req.params.id));
  if (!payment) return res.status(404).json({ error: 'Malipo hayapo au yameshashughulikiwa.' });
  const selectedPackage = one('SELECT * FROM packages WHERE id=?', payment.package_id);
  if (!selectedPackage) return res.status(404).json({ error: 'Kifurushi cha malipo hakipo.' });
  const starts = new Date();
  const expires = new Date(starts.getTime() + selectedPackage.minutes * 60000);
  const transaction = db.transaction(() => {
    const changed = run("UPDATE payments SET status='paid_pending_activation',verified_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'", payment.id);
    if (changed.changes !== 1) throw new Error('Payment already handled');
    run("INSERT INTO access_grants(customer_id,package_id,payment_id,starts_at,expires_at,router_status) VALUES(?,?,?,?,?,'pending_router')", payment.customer_id, payment.package_id, payment.id, starts.toISOString(), expires.toISOString());
  });
  try { transaction(); } catch { return res.status(409).json({ error: 'Malipo hayawezi kuthibitishwa mara mbili.' }); }
  res.json({ success: true, status: 'paid_pending_activation', message: 'Malipo yamethibitishwa na kurekodiwa. Router bado haijaunganishwa, hivyo mteja hajapata internet.' });
});
app.get('/api/admin/packages', (req, res) => res.json(q('SELECT * FROM packages ORDER BY price_tzs,id')));
app.post('/api/admin/packages', (req, res) => {
  const { name, minutes, priceTzs, speedMbps = 5, devices = 1 } = req.body || {};
  if (!cleanText(name) || !Number.isInteger(Number(minutes)) || Number(minutes) < 1 || !Number.isInteger(Number(priceTzs)) || Number(priceTzs) < 0 || !Number.isInteger(Number(speedMbps)) || Number(speedMbps) < 1 || !Number.isInteger(Number(devices)) || Number(devices) < 1 || Number(devices) > 20) return res.status(400).json({ error: 'Jaza jina, muda, bei, kasi na idadi ya vifaa kwa usahihi.' });
  const result = run('INSERT INTO packages(name,minutes,price_tzs,speed_mbps,devices) VALUES(?,?,?,?,?)', cleanText(name), Number(minutes), Number(priceTzs), Number(speedMbps), Number(devices));
  res.status(201).json(one('SELECT * FROM packages WHERE id=?', result.lastInsertRowid));
});
app.patch('/api/admin/packages/:id', (req, res) => {
  const current = one('SELECT * FROM packages WHERE id=?', Number(req.params.id));
  if (!current) return res.status(404).json({ error: 'Kifurushi hakipo.' });
  const body = req.body || {};
  const name = body.name === undefined ? current.name : cleanText(body.name);
  const minutes = body.minutes === undefined ? current.minutes : Number(body.minutes);
  const price = body.priceTzs === undefined ? current.price_tzs : Number(body.priceTzs);
  const speed = body.speedMbps === undefined ? current.speed_mbps : Number(body.speedMbps);
  const devices = body.devices === undefined ? current.devices : Number(body.devices);
  const active = body.active === undefined ? current.active : (body.active ? 1 : 0);
  if (!name || !Number.isInteger(minutes) || minutes < 1 || !Number.isInteger(price) || price < 0 || !Number.isInteger(speed) || speed < 1 || !Number.isInteger(devices) || devices < 1 || devices > 20) return res.status(400).json({ error: 'Taarifa za kifurushi si sahihi.' });
  run('UPDATE packages SET name=?,minutes=?,price_tzs=?,speed_mbps=?,devices=?,active=? WHERE id=?', name, minutes, price, speed, devices, active, current.id);
  res.json(one('SELECT * FROM packages WHERE id=?', current.id));
});
app.post('/api/admin/vouchers', (req, res) => {
  const { packageId, count = 1 } = req.body || {};
  const selectedPackage = one('SELECT * FROM packages WHERE id=? AND active=1', Number(packageId));
  if (!selectedPackage || !Number.isInteger(Number(count)) || Number(count) < 1 || Number(count) > 500) return res.status(400).json({ error: 'Chagua kifurushi hai na idadi ya vocha 1 hadi 500.' });
  const codes = [];
  const insert = db.prepare('INSERT INTO vouchers(code,package_id) VALUES(?,?)');
  const transaction = db.transaction(() => {
    for (let i = 0; i < Number(count); i++) {
      const code = `TT-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      insert.run(code, selectedPackage.id);
      codes.push(code);
    }
  });
  transaction();
  res.status(201).json({ codes });
});
app.get('/api/admin/vouchers', (req, res) => res.json(q('SELECT v.*,p.name package_name,c.phone FROM vouchers v JOIN packages p ON p.id=v.package_id LEFT JOIN customers c ON c.id=v.customer_id ORDER BY v.created_at DESC LIMIT 500')));
app.get('/api/admin/feedback', (req, res) => res.json(q('SELECT f.*,c.phone FROM feedback f JOIN customers c ON c.id=f.customer_id ORDER BY f.created_at DESC LIMIT 500')));

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  res.status(err.status || 500).json({ error: err.type === 'entity.parse.failed' ? 'Taarifa zilizotumwa hazijasomeka.' : 'Hitilafu ya ndani ya mfumo.' });
});
const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`TIKTECH WiFi Portal running on :${port}`));
