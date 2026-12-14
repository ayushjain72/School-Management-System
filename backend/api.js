const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

const router = express.Router();

const wrap = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ message: 'यह entry पहले से मौजूद है (Roll no या email दोहराया गया)' });
    }
    if (e.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ message: 'Student नहीं मिला' });
    }
    console.error(e);
    res.status(500).json({ message: e.message });
  }
};
const clean = (v) => {
  if (typeof v === 'string') v = v.trim();
  return v === undefined || v === '' ? null : v;
};

/* ---------- Validation ---------- */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\d{10}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const todayStr = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const text = (v) => String(v ?? '').trim();

function validateStudent(b) {
  if (!text(b.roll_no) || !text(b.name) || !text(b.class)) return 'Roll no, नाम और class ज़रूरी हैं';
  if (text(b.roll_no).length > 20) return 'Roll no 20 अक्षर से छोटा रखें';
  if (text(b.name).length < 2 || text(b.name).length > 100) return 'नाम 2 से 100 अक्षर का होना चाहिए';
  if (text(b.phone) && !PHONE.test(text(b.phone))) return 'Phone 10 अंकों का होना चाहिए';
  if (text(b.dob) && (!DATE.test(b.dob) || b.dob > todayStr())) return 'जन्म तिथि सही नहीं है (भविष्य की नहीं हो सकती)';
  if (text(b.gender) && !['Male', 'Female', 'Other'].includes(b.gender)) return 'Gender सही नहीं है';
  return null;
}

function validateTeacher(b) {
  if (!text(b.name)) return 'नाम ज़रूरी है';
  if (text(b.name).length < 2 || text(b.name).length > 100) return 'नाम 2 से 100 अक्षर का होना चाहिए';
  if (text(b.email) && !EMAIL.test(text(b.email))) return 'Email सही नहीं है';
  if (text(b.phone) && !PHONE.test(text(b.phone))) return 'Phone 10 अंकों का होना चाहिए';
  if (text(b.joining_date) && !DATE.test(b.joining_date)) return 'Joining की तारीख सही नहीं है';
  return null;
}

/* ---------- बिना login वाले routes ---------- */
router.get('/health', wrap(async (req, res) => {
  await db.query('SELECT 1');
  res.json({ status: 'ok', database: 'connected' });
}));

router.post('/auth/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email और password ज़रूरी हैं' });
  if (!EMAIL.test(String(email).trim())) return res.status(400).json({ message: 'Email सही नहीं है' });
  const [rows] = await db.query('SELECT * FROM admins WHERE email = ?', [email]);
  const admin = rows[0];
  if (!admin || !(await bcrypt.compare(password, admin.password))) {
    return res.status(401).json({ message: 'Email या password गलत है' });
  }
  const token = jwt.sign({ id: admin.id, email: admin.email }, process.env.JWT_SECRET, { expiresIn: '1d' });
  res.json({ token, admin: { id: admin.id, name: admin.name, email: admin.email } });
}));

/* ---------- इसके बाद सब कुछ login माँगता है ---------- */
router.use((req, res, next) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: 'पहले login करें' });
  }
});

/* ---------- Students और Teachers: एक ही CRUD ढाँचा ---------- */
function crud(table, fields, searchCols, validate) {
  const r = express.Router();
  const cols = fields.map((f) => `\`${f}\``).join(', ');

  r.get('/', wrap(async (req, res) => {
    const q = `%${req.query.search || ''}%`;
    const where = searchCols.map((c) => `\`${c}\` LIKE ?`).join(' OR ');
    const [rows] = await db.query(`SELECT * FROM ${table} WHERE ${where} ORDER BY id DESC`, searchCols.map(() => q));
    res.json(rows);
  }));

  r.post('/', wrap(async (req, res) => {
    const msg = validate(req.body);
    if (msg) return res.status(400).json({ message: msg });
    const [x] = await db.query(
      `INSERT INTO ${table} (${cols}) VALUES (${fields.map(() => '?').join(', ')})`,
      fields.map((f) => clean(req.body[f]))
    );
    res.status(201).json({ id: x.insertId });
  }));

  r.put('/:id', wrap(async (req, res) => {
    const msg = validate(req.body);
    if (msg) return res.status(400).json({ message: msg });
    await db.query(
      `UPDATE ${table} SET ${fields.map((f) => `\`${f}\` = ?`).join(', ')} WHERE id = ?`,
      [...fields.map((f) => clean(req.body[f])), req.params.id]
    );
    res.json({ message: 'अपडेट हो गया' });
  }));

  r.delete('/:id', wrap(async (req, res) => {
    await db.query(`DELETE FROM ${table} WHERE id = ?`, [req.params.id]);
    res.json({ message: 'हटा दिया गया' });
  }));

  return r;
}

router.use('/students', crud(
  'students',
  ['roll_no', 'name', 'class', 'section', 'gender', 'dob', 'phone', 'guardian_name', 'address'],
  ['name', 'roll_no', 'class'],
  validateStudent
));

router.use('/teachers', crud(
  'teachers',
  ['name', 'email', 'phone', 'subject', 'qualification', 'joining_date'],
  ['name', 'email', 'subject'],
  validateTeacher
));

/* ---------- Attendance ---------- */
// किसी दिन की attendance (class देने पर सिर्फ़ उस class की)
router.get('/attendance', wrap(async (req, res) => {
  const date = req.query.date;
  const cls = req.query.class || '';
  const [rows] = await db.query(
    `SELECT s.id, s.roll_no, s.name, s.\`class\`, s.section, a.status
     FROM students s
     LEFT JOIN attendance a ON a.student_id = s.id AND a.date = ?
     WHERE (? = '' OR s.\`class\` = ?)
     ORDER BY s.\`class\`, s.roll_no`,
    [date, cls, cls]
  );
  res.json(rows);
}));

// attendance सेव करना (उसी दिन दोबारा सेव करने पर अपडेट हो जाती है)
router.post('/attendance', wrap(async (req, res) => {
  const { date, records } = req.body;
  if (!date || !DATE.test(date) || !Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ message: 'सही तारीख और कम से कम एक student चाहिए' });
  }
  if (date > todayStr()) return res.status(400).json({ message: 'भविष्य की तारीख की attendance नहीं लग सकती' });
  if (records.some((r) => !r.student_id || !['Present', 'Absent', 'Late'].includes(r.status))) {
    return res.status(400).json({ message: 'Attendance का status सही नहीं है' });
  }
  const values = records.map((r) => [r.student_id, date, r.status]);
  await db.query(
    'INSERT INTO attendance (student_id, date, status) VALUES ? ON DUPLICATE KEY UPDATE status = VALUES(status)',
    [values]
  );
  res.json({ message: 'Attendance सेव हो गई' });
}));

// महीने की report
router.get('/attendance/report', wrap(async (req, res) => {
  const month = req.query.month; // YYYY-MM
  const cls = req.query.class || '';
  const [rows] = await db.query(
    `SELECT s.id, s.roll_no, s.name, s.\`class\`,
            COALESCE(SUM(a.status = 'Present'), 0) AS present,
            COALESCE(SUM(a.status = 'Absent'), 0) AS absent,
            COALESCE(SUM(a.status = 'Late'), 0) AS late,
            COUNT(a.id) AS total
     FROM students s
     LEFT JOIN attendance a ON a.student_id = s.id AND DATE_FORMAT(a.date, '%Y-%m') = ?
     WHERE (? = '' OR s.\`class\` = ?)
     GROUP BY s.id
     ORDER BY s.\`class\`, s.roll_no`,
    [month, cls, cls]
  );
  res.json(rows);
}));

/* ---------- Fees ---------- */
router.get('/fees', wrap(async (req, res) => {
  const status = req.query.status || '';
  const q = `%${req.query.search || ''}%`;
  const [rows] = await db.query(
    `SELECT f.*, s.name, s.roll_no, s.\`class\`
     FROM fees f JOIN students s ON s.id = f.student_id
     WHERE (? = '' OR f.status = ?) AND (s.name LIKE ? OR s.roll_no LIKE ?)
     ORDER BY f.id DESC`,
    [status, status, q, q]
  );
  res.json(rows);
}));

router.get('/fees/:id', wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT f.*, s.name, s.roll_no, s.\`class\`, s.section, s.guardian_name
     FROM fees f JOIN students s ON s.id = f.student_id WHERE f.id = ?`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Fee record नहीं मिला' });
  res.json(rows[0]);
}));

router.post('/fees', wrap(async (req, res) => {
  const { student_id, title, amount, due_date } = req.body;
  if (!student_id || !text(title) || !(Number(amount) > 0)) {
    return res.status(400).json({ message: 'Student, fee का नाम और सही रकम ज़रूरी है' });
  }
  if (text(title).length > 100) return res.status(400).json({ message: 'Fee का नाम 100 अक्षर से छोटा रखें' });
  if (Number(amount) > 10000000) return res.status(400).json({ message: 'रकम बहुत बड़ी है' });
  if (text(due_date) && !DATE.test(due_date)) return res.status(400).json({ message: 'आख़िरी तारीख सही नहीं है' });
  const [x] = await db.query(
    'INSERT INTO fees (student_id, title, amount, due_date) VALUES (?, ?, ?, ?)',
    [student_id, text(title), amount, clean(due_date)]
  );
  res.status(201).json({ id: x.insertId });
}));

router.post('/fees/:id/pay', wrap(async (req, res) => {
  const pay = Number(req.body.amount);
  if (!(pay > 0)) return res.status(400).json({ message: 'सही रकम लिखें' });
  const [rows] = await db.query('SELECT amount, paid_amount FROM fees WHERE id = ?', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ message: 'Fee record नहीं मिला' });
  const total = Number(rows[0].amount);
  const balance = total - Number(rows[0].paid_amount);
  if (balance <= 0) return res.status(400).json({ message: 'यह fee पहले ही पूरी जमा हो चुकी है' });
  if (pay > balance + 0.001) return res.status(400).json({ message: `रकम बाकी राशि (₹${balance}) से ज़्यादा नहीं हो सकती` });
  const newPaid = Math.min(total, Number(rows[0].paid_amount) + pay);
  const status = newPaid >= total ? 'Paid' : 'Partial';
  await db.query(
    'UPDATE fees SET paid_amount = ?, status = ?, paid_date = CURDATE() WHERE id = ?',
    [newPaid, status, req.params.id]
  );
  res.json({ message: 'Payment दर्ज हो गई', status });
}));

router.delete('/fees/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM fees WHERE id = ?', [req.params.id]);
  res.json({ message: 'हटा दिया गया' });
}));

/* ---------- Dashboard ---------- */
router.get('/dashboard', wrap(async (req, res) => {
  const [[s]] = await db.query('SELECT COUNT(*) AS n FROM students');
  const [[t]] = await db.query('SELECT COUNT(*) AS n FROM teachers');
  const [[p]] = await db.query("SELECT COUNT(*) AS n FROM attendance WHERE date = CURDATE() AND status = 'Present'");
  const [[f]] = await db.query("SELECT COALESCE(SUM(amount - paid_amount), 0) AS n FROM fees WHERE status <> 'Paid'");
  res.json({ students: s.n, teachers: t.n, presentToday: p.n, feesPending: Number(f.n) });
}));

module.exports = router;
