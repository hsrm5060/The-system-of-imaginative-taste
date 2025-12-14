const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fetch = require('node-fetch');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'render_secret_key_2024';

// ==================== Self-Ping لمنع النوم ====================
const RENDER_URL = process.env.RENDER_EXTERNAL_URL || process.env.APP_URL;
const keepAwake = () => {
  if (RENDER_URL) {
    setInterval(async () => {
      try {
        await fetch(`${RENDER_URL}/health`);
        console.log('✅ Keep-alive ping sent');
      } catch (e) {
        console.log('⚠️ Keep-alive ping failed');
      }
    }, 14 * 60 * 1000); // كل 14 دقيقة
  }
};

// ==================== Database Setup ====================
const sqlite3 = require('better-sqlite3');
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = sqlite3(path.join(dataDir, 'database.sqlite'));
db.pragma('journal_mode = WAL');

// إنشاء الجداول
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT,
    password TEXT NOT NULL,
    name TEXT,
    role TEXT DEFAULT 'admin',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS drivers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    license_number TEXT,
    license_expiry DATE,
    status TEXT DEFAULT 'active',
    rating REAL DEFAULT 0,
    vehicle TEXT,
    join_date DATE,
    national_id TEXT,
    address TEXT,
    city TEXT,
    nationality TEXT,
    notes TEXT,
    avatar TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plate_number TEXT UNIQUE,
    brand TEXT,
    model TEXT,
    year INTEGER,
    color TEXT,
    type TEXT,
    status TEXT DEFAULT 'active',
    driver_id INTEGER,
    insurance_expiry DATE,
    license_expiry DATE,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    driver_id INTEGER,
    vehicle_id INTEGER,
    amount REAL NOT NULL,
    type TEXT,
    status TEXT DEFAULT 'pending',
    due_date DATE,
    paid_date DATE,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS debts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    driver_id INTEGER,
    vehicle_id INTEGER,
    title TEXT,
    total_amount REAL,
    paid_amount REAL DEFAULT 0,
    remaining_amount REAL,
    status TEXT DEFAULT 'active',
    due_date DATE,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    driver_id INTEGER,
    vehicle_id INTEGER,
    category TEXT,
    amount REAL,
    description TEXT,
    date DATE,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS maintenance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER,
    type TEXT,
    description TEXT,
    cost REAL,
    date DATE,
    next_date DATE,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS insurance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER,
    company TEXT,
    policy_number TEXT,
    type TEXT,
    start_date DATE,
    end_date DATE,
    amount REAL,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS licenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    driver_id INTEGER,
    vehicle_id INTEGER,
    type TEXT,
    category TEXT,
    license_number TEXT,
    issue_date DATE,
    expiry_date DATE,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    message TEXT,
    type TEXT,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  
  CREATE TABLE IF NOT EXISTS ownership (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    vehicle_id INTEGER,
    driver_id INTEGER,
    type TEXT,
    total_amount REAL,
    paid_amount REAL DEFAULT 0,
    monthly_payment REAL,
    start_date DATE,
    end_date DATE,
    status TEXT DEFAULT 'active',
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// إنشاء مستخدم افتراضي
const adminExists = db.prepare('SELECT id FROM users WHERE username = ?').get('2414239299');
if (!adminExists) {
  const hashedPassword = bcrypt.hashSync('Aa123456@', 10);
  db.prepare('INSERT INTO users (username, email, password, name, role) VALUES (?, ?, ?, ?, ?)').run('2414239299', 'admin@system.com', hashedPassword, 'مدير النظام', 'admin');
  console.log('✅ تم إنشاء المستخدم الافتراضي');
}

console.log('✅ قاعدة البيانات جاهزة');

// Helper function
const query = (sql, params = []) => {
  const stmt = db.prepare(sql);
  if (sql.trim().toUpperCase().startsWith('SELECT')) {
    return [stmt.all(...params)];
  }
  const result = stmt.run(...params);
  return [{ insertId: result.lastInsertRowid, affectedRows: result.changes }];
};

// ==================== Middleware ====================
app.use(cors({ origin: '*', credentials: true }));
app.use(express.json({ limit: '50mb' }));

const auth = (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ message: 'غير مصرح' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) {
    res.status(401).json({ message: 'توكن غير صالح' });
  }
};


// ==================== Health Check (لمنع النوم) ====================
app.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// ==================== Auth Routes ====================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const [users] = query('SELECT * FROM users WHERE username = ?', [username]);
    if (users.length === 0) return res.status(401).json({ message: 'بيانات خاطئة' });
    
    const user = users[0];
    if (!bcrypt.compareSync(password, user.password)) return res.status(401).json({ message: 'بيانات خاطئة' });
    
    const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, username: user.username, name: user.name, role: user.role } });
  } catch (e) { res.status(500).json({ message: 'خطأ في السيرفر' }); }
});

app.get('/api/auth/me', auth, (req, res) => {
  const [users] = query('SELECT id, username, name, role FROM users WHERE id = ?', [req.user.id]);
  res.json(users[0] || {});
});

// ==================== Drivers ====================
app.get('/api/drivers', auth, (req, res) => {
  const [data] = query('SELECT * FROM drivers ORDER BY created_at DESC');
  res.json({ data, pagination: { total: data.length } });
});

app.get('/api/drivers/:id', auth, (req, res) => {
  const [data] = query('SELECT * FROM drivers WHERE id = ?', [req.params.id]);
  data.length ? res.json(data[0]) : res.status(404).json({ message: 'غير موجود' });
});

app.post('/api/drivers', auth, (req, res) => {
  const { name, phone, email, license_number, license_expiry, status, vehicle, join_date, national_id, address, city, nationality, notes } = req.body;
  const [result] = query('INSERT INTO drivers (name, phone, email, license_number, license_expiry, status, vehicle, join_date, national_id, address, city, nationality, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [name, phone, email, license_number, license_expiry, status || 'active', vehicle, join_date, national_id, address, city, nationality, notes]);
  res.status(201).json({ id: result.insertId, message: 'تم الإضافة' });
});

app.put('/api/drivers/:id', auth, (req, res) => {
  const { name, phone, email, license_number, license_expiry, status, vehicle, join_date, national_id, address, city, nationality, notes } = req.body;
  query('UPDATE drivers SET name=?, phone=?, email=?, license_number=?, license_expiry=?, status=?, vehicle=?, join_date=?, national_id=?, address=?, city=?, nationality=?, notes=? WHERE id=?',
    [name, phone, email, license_number, license_expiry, status, vehicle, join_date, national_id, address, city, nationality, notes, req.params.id]);
  res.json({ message: 'تم التحديث' });
});

app.delete('/api/drivers/:id', auth, (req, res) => {
  query('DELETE FROM drivers WHERE id = ?', [req.params.id]);
  res.json({ message: 'تم الحذف' });
});

// ==================== Vehicles ====================
app.get('/api/vehicles', auth, (req, res) => {
  const [data] = query('SELECT * FROM vehicles ORDER BY created_at DESC');
  res.json({ data, pagination: { total: data.length } });
});

app.get('/api/vehicles/:id', auth, (req, res) => {
  const [data] = query('SELECT * FROM vehicles WHERE id = ?', [req.params.id]);
  data.length ? res.json(data[0]) : res.status(404).json({ message: 'غير موجود' });
});

app.post('/api/vehicles', auth, (req, res) => {
  const { plate_number, brand, model, year, color, type, status, driver_id, insurance_expiry, license_expiry, notes } = req.body;
  const [result] = query('INSERT INTO vehicles (plate_number, brand, model, year, color, type, status, driver_id, insurance_expiry, license_expiry, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [plate_number, brand, model, year, color, type, status || 'active', driver_id, insurance_expiry, license_expiry, notes]);
  res.status(201).json({ id: result.insertId, message: 'تم الإضافة' });
});

app.put('/api/vehicles/:id', auth, (req, res) => {
  const { plate_number, brand, model, year, color, type, status, driver_id, insurance_expiry, license_expiry, notes } = req.body;
  query('UPDATE vehicles SET plate_number=?, brand=?, model=?, year=?, color=?, type=?, status=?, driver_id=?, insurance_expiry=?, license_expiry=?, notes=? WHERE id=?',
    [plate_number, brand, model, year, color, type, status, driver_id, insurance_expiry, license_expiry, notes, req.params.id]);
  res.json({ message: 'تم التحديث' });
});

app.delete('/api/vehicles/:id', auth, (req, res) => {
  query('DELETE FROM vehicles WHERE id = ?', [req.params.id]);
  res.json({ message: 'تم الحذف' });
});

// ==================== Payments ====================
app.get('/api/payments', auth, (req, res) => { const [data] = query('SELECT * FROM payments ORDER BY created_at DESC'); res.json(data); });
app.post('/api/payments', auth, (req, res) => {
  const { driver_id, vehicle_id, amount, type, status, due_date, notes } = req.body;
  const [result] = query('INSERT INTO payments (driver_id, vehicle_id, amount, type, status, due_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)', [driver_id, vehicle_id, amount, type, status || 'pending', due_date, notes]);
  res.status(201).json({ id: result.insertId });
});
app.put('/api/payments/:id', auth, (req, res) => {
  const { amount, type, status, due_date, paid_date, notes } = req.body;
  query('UPDATE payments SET amount=?, type=?, status=?, due_date=?, paid_date=?, notes=? WHERE id=?', [amount, type, status, due_date, paid_date, notes, req.params.id]);
  res.json({ message: 'تم التحديث' });
});
app.delete('/api/payments/:id', auth, (req, res) => { query('DELETE FROM payments WHERE id = ?', [req.params.id]); res.json({ message: 'تم' }); });

// ==================== Debts ====================
app.get('/api/debts', auth, (req, res) => { const [data] = query('SELECT * FROM debts ORDER BY created_at DESC'); res.json(data); });
app.post('/api/debts', auth, (req, res) => {
  const { driver_id, vehicle_id, title, total_amount, due_date, notes } = req.body;
  const [result] = query('INSERT INTO debts (driver_id, vehicle_id, title, total_amount, remaining_amount, due_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)', [driver_id, vehicle_id, title, total_amount, total_amount, due_date, notes]);
  res.status(201).json({ id: result.insertId });
});
app.put('/api/debts/:id', auth, (req, res) => {
  const { title, total_amount, paid_amount, status, due_date, notes } = req.body;
  const remaining = total_amount - (paid_amount || 0);
  query('UPDATE debts SET title=?, total_amount=?, paid_amount=?, remaining_amount=?, status=?, due_date=?, notes=? WHERE id=?', [title, total_amount, paid_amount || 0, remaining, status, due_date, notes, req.params.id]);
  res.json({ message: 'تم التحديث' });
});
app.delete('/api/debts/:id', auth, (req, res) => { query('DELETE FROM debts WHERE id = ?', [req.params.id]); res.json({ message: 'تم' }); });

// ==================== Expenses ====================
app.get('/api/expenses', auth, (req, res) => { const [data] = query('SELECT * FROM expenses ORDER BY created_at DESC'); res.json(data); });
app.post('/api/expenses', auth, (req, res) => {
  const { driver_id, vehicle_id, category, amount, description, date, notes } = req.body;
  const [result] = query('INSERT INTO expenses (driver_id, vehicle_id, category, amount, description, date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)', [driver_id, vehicle_id, category, amount, description, date, notes]);
  res.status(201).json({ id: result.insertId });
});
app.delete('/api/expenses/:id', auth, (req, res) => { query('DELETE FROM expenses WHERE id = ?', [req.params.id]); res.json({ message: 'تم' }); });

// ==================== Maintenance ====================
app.get('/api/maintenance', auth, (req, res) => { const [data] = query('SELECT * FROM maintenance ORDER BY created_at DESC'); res.json(data); });
app.post('/api/maintenance', auth, (req, res) => {
  const { vehicle_id, type, description, cost, date, next_date, notes } = req.body;
  const [result] = query('INSERT INTO maintenance (vehicle_id, type, description, cost, date, next_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?)', [vehicle_id, type, description, cost, date, next_date, notes]);
  res.status(201).json({ id: result.insertId });
});
app.delete('/api/maintenance/:id', auth, (req, res) => { query('DELETE FROM maintenance WHERE id = ?', [req.params.id]); res.json({ message: 'تم' }); });

// ==================== Insurance ====================
app.get('/api/insurance', auth, (req, res) => { const [data] = query('SELECT * FROM insurance ORDER BY created_at DESC'); res.json(data); });
app.post('/api/insurance', auth, (req, res) => {
  const { vehicle_id, company, policy_number, type, start_date, end_date, amount, notes } = req.body;
  const [result] = query('INSERT INTO insurance (vehicle_id, company, policy_number, type, start_date, end_date, amount, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [vehicle_id, company, policy_number, type, start_date, end_date, amount, notes]);
  res.status(201).json({ id: result.insertId });
});
app.delete('/api/insurance/:id', auth, (req, res) => { query('DELETE FROM insurance WHERE id = ?', [req.params.id]); res.json({ message: 'تم' }); });

// ==================== Licenses ====================
app.get('/api/licenses', auth, (req, res) => { const [data] = query('SELECT * FROM licenses ORDER BY created_at DESC'); res.json(data); });
app.post('/api/licenses', auth, (req, res) => {
  const { driver_id, vehicle_id, type, category, license_number, issue_date, expiry_date, notes } = req.body;
  const [result] = query('INSERT INTO licenses (driver_id, vehicle_id, type, category, license_number, issue_date, expiry_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [driver_id, vehicle_id, type, category, license_number, issue_date, expiry_date, notes]);
  res.status(201).json({ id: result.insertId });
});
app.delete('/api/licenses/:id', auth, (req, res) => { query('DELETE FROM licenses WHERE id = ?', [req.params.id]); res.json({ message: 'تم' }); });

// ==================== Notifications ====================
app.get('/api/notifications', auth, (req, res) => { const [data] = query('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 50'); res.json(data); });
app.put('/api/notifications/:id/read', auth, (req, res) => { query('UPDATE notifications SET is_read = 1 WHERE id = ?', [req.params.id]); res.json({ message: 'تم' }); });
app.put('/api/notifications/mark-all-read', auth, (req, res) => { query('UPDATE notifications SET is_read = 1'); res.json({ message: 'تم' }); });

// ==================== Ownership ====================
app.get('/api/ownership', auth, (req, res) => { const [data] = query('SELECT * FROM ownership ORDER BY created_at DESC'); res.json(data); });
app.post('/api/ownership', auth, (req, res) => {
  const { vehicle_id, driver_id, type, total_amount, monthly_payment, start_date, end_date, notes } = req.body;
  const [result] = query('INSERT INTO ownership (vehicle_id, driver_id, type, total_amount, monthly_payment, start_date, end_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [vehicle_id, driver_id, type, total_amount, monthly_payment, start_date, end_date, notes]);
  res.status(201).json({ id: result.insertId });
});
app.delete('/api/ownership/:id', auth, (req, res) => { query('DELETE FROM ownership WHERE id = ?', [req.params.id]); res.json({ message: 'تم' }); });

// ==================== Home ====================
app.get('/', (req, res) => res.json({ 
  message: 'نظام إدارة السائقين API', 
  version: '2.0', 
  status: 'running',
  docs: {
    login: 'POST /api/auth/login',
    drivers: '/api/drivers',
    vehicles: '/api/vehicles'
  }
}));

app.use((req, res) => res.status(404).json({ message: 'غير موجود' }));

// ==================== Start ====================
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${PORT}`);
  keepAwake(); // تشغيل منع النوم
});
