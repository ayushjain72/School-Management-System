const express = require('express');
const db = require('../db');
const { DATE, todayStr, text, clean, wrap } = require('../utils/helpers');
const { requireRole } = require('../middleware/auth');

const router = express.Router();
const feeNetTotal = (r) => Number(r.amount) - Number(r.discount || 0) + Number(r.late_fine || 0);

/* ---------- Fee Structures ---------- */
router.get('/fee-structures', wrap(async (req, res) => {
  const cls = req.query.class_name || '';
  const [rows] = await db.query(
    `SELECT * FROM fee_structures
     WHERE school_id = ? AND (? = '' OR class_name = ?)
     ORDER BY class_name, fee_head`,
    [req.schoolId, cls, cls]
  );
  res.json(rows);
}));

router.post('/fee-structures', wrap(async (req, res) => {
  const b = req.body;
  if (!text(b.class_name) || !text(b.fee_head) || !text(b.title) || !(Number(b.amount) > 0)) {
    return res.status(400).json({ message: 'Class, Fee Head, Title और Amount ज़रूरी हैं' });
  }
  const [x] = await db.query(
    `INSERT INTO fee_structures (school_id, session_id, class_name, fee_head, title, frequency, amount, due_day, is_optional)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.schoolId,
      clean(b.session_id),
      text(b.class_name),
      text(b.fee_head),
      text(b.title),
      clean(b.frequency) || 'Monthly',
      Number(b.amount),
      Number(b.due_day || 10),
      b.is_optional ? 1 : 0,
    ]
  );
  res.status(201).json({ id: x.insertId });
}));

router.delete('/fee-structures/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM fee_structures WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Fee structure हटाई गई' });
}));

/* ---------- Bulk Generate Fees from Structure ---------- */
router.post('/fees/generate', wrap(async (req, res) => {
  const { class_name, structure_id, term, academic_year, due_date } = req.body;
  if (!text(class_name) || !structure_id) {
    return res.status(400).json({ message: 'Class और Fee Structure चुनें' });
  }
  const [[st]] = await db.query('SELECT * FROM fee_structures WHERE id = ? AND school_id = ?', [structure_id, req.schoolId]);
  if (!st) return res.status(404).json({ message: 'Fee structure नहीं मिली' });

  const [students] = await db.query(
    "SELECT id FROM students WHERE school_id = ? AND `class` = ? AND status = 'Active'",
    [req.schoolId, text(class_name)]
  );
  if (!students.length) return res.status(400).json({ message: `Class ${class_name} में कोई Active student नहीं है` });

  const title = term ? `${st.title} (${term})` : st.title;
  let created = 0;
  for (const s of students) {
    const [exists] = await db.query(
      'SELECT id FROM fees WHERE student_id = ? AND title = ? AND COALESCE(academic_year, "") = ?',
      [s.id, title, clean(academic_year) || '']
    );
    if (!exists.length) {
      await db.query(
        `INSERT INTO fees (school_id, student_id, title, category, academic_year, term, amount, due_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [req.schoolId, s.id, title, st.fee_head, clean(academic_year), clean(term), st.amount, clean(due_date)]
      );
      created++;
    }
  }
  res.json({ message: `${created} students के लिए fee generate हो गई`, created });
}));

/* ---------- Fees Collection & Payment Ledger ---------- */
router.get('/fees', wrap(async (req, res) => {
  const status = req.query.status || '';
  const category = req.query.category || '';
  const q = `%${req.query.search || ''}%`;
  const [rows] = await db.query(
    `SELECT f.*, s.name, s.roll_no, s.admission_no, s.\`class\`, s.section
     FROM fees f JOIN students s ON s.id = f.student_id
     WHERE f.school_id = ?
       AND (? = '' OR f.status = ?)
       AND (? = '' OR COALESCE(f.category, 'Tuition Fee') = ?)
       AND (s.name LIKE ? OR s.roll_no LIKE ? OR COALESCE(s.admission_no, '') LIKE ? OR f.title LIKE ?)
     ORDER BY f.id DESC`,
    [req.schoolId, status, status, category, category, q, q, q, q]
  );
  res.json(rows);
}));

router.get('/fees/:id', wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT f.*, s.name, s.roll_no, s.admission_no, s.\`class\`, s.section, s.guardian_name, s.father_name, s.phone
     FROM fees f JOIN students s ON s.id = f.student_id WHERE f.id = ? AND f.school_id = ?`,
    [req.params.id, req.schoolId]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Fee record नहीं मिला' });
  const [payments] = await db.query(
    'SELECT * FROM fee_payments WHERE fee_id = ? ORDER BY id DESC',
    [req.params.id]
  );
  res.json({ ...rows[0], payments });
}));

router.post('/fees', wrap(async (req, res) => {
  const { student_id, title, amount, due_date, category, academic_year, term, discount, late_fine, remarks } = req.body;
  if (!student_id || !text(title) || !(Number(amount) > 0)) {
    return res.status(400).json({ message: 'Student, fee का नाम और सही रकम ज़रूरी है' });
  }
  const disc = Number(discount || 0);
  const fine = Number(late_fine || 0);
  if (disc < 0 || fine < 0 || Number(amount) - disc + fine <= 0) {
    return res.status(400).json({ message: 'Discount और late fine सही लिखें' });
  }
  if (text(due_date) && !DATE.test(due_date)) return res.status(400).json({ message: 'आख़िरी तारीख सही नहीं है' });

  const [x] = await db.query(
    `INSERT INTO fees (school_id, student_id, title, category, academic_year, term, amount, discount, late_fine, due_date, remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.schoolId,
      student_id,
      text(title),
      clean(category) || 'Tuition Fee',
      clean(academic_year),
      clean(term),
      amount,
      disc,
      fine,
      clean(due_date),
      clean(remarks),
    ]
  );
  res.status(201).json({ id: x.insertId });
}));

router.post('/fees/:id/pay', wrap(async (req, res) => {
  const pay = Number(req.body.amount);
  if (!(pay > 0)) return res.status(400).json({ message: 'सही रकम लिखें' });
  const [rows] = await db.query(
    'SELECT id, student_id, amount, discount, late_fine, paid_amount FROM fees WHERE id = ? AND school_id = ?',
    [req.params.id, req.schoolId]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Fee record नहीं मिला' });
  const fee = rows[0];
  const total = feeNetTotal(fee);
  const balance = total - Number(fee.paid_amount);
  if (balance <= 0) return res.status(400).json({ message: 'यह fee पहले ही पूरी जमा हो चुकी है' });
  if (pay > balance + 0.001) return res.status(400).json({ message: `रकम बाकी राशि (₹${balance}) से ज़्यादा नहीं हो सकती` });

  const newPaid = Math.min(total, Number(fee.paid_amount) + pay);
  const status = newPaid >= total ? 'Paid' : 'Partial';
  const mode = clean(req.body.payment_mode) || 'Cash';
  const ref = clean(req.body.transaction_ref);
  const [[seqRow]] = await db.query('SELECT COALESCE(MAX(id), 0) + 1 AS n FROM fee_payments');
  const receiptNo = `RCPT-${String(seqRow.n).padStart(5, '0')}`;

  await db.query(
    `INSERT INTO fee_payments (school_id, fee_id, student_id, receipt_no, amount, payment_mode, transaction_ref, paid_date, collected_by, remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, ?)`,
    [req.schoolId, fee.id, fee.student_id, receiptNo, pay, mode, ref, req.user?.name || 'Admin', clean(req.body.remarks)]
  );

  await db.query(
    'UPDATE fees SET paid_amount = ?, status = ?, paid_date = CURDATE(), payment_mode = ?, transaction_ref = ?, receipt_no = ?, remarks = COALESCE(?, remarks) WHERE id = ?',
    [newPaid, status, mode, ref, receiptNo, clean(req.body.remarks), req.params.id]
  );

  res.json({ message: 'Payment दर्ज हो गई', status, receipt_no: receiptNo });
}));

router.delete('/fees/:id', requireRole('admin', 'principal', 'accountant'), wrap(async (req, res) => {
  await db.query('DELETE FROM fees WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'हटा दिया गया' });
}));

/* ---------- Expenses & Accounting ---------- */
router.get('/expenses', wrap(async (req, res) => {
  const cat = req.query.category || '';
  const month = req.query.month || '';
  const [rows] = await db.query(
    `SELECT * FROM expenses
     WHERE school_id = ?
       AND (? = '' OR category = ?)
       AND (? = '' OR DATE_FORMAT(expense_date, '%Y-%m') = ?)
     ORDER BY expense_date DESC, id DESC`,
    [req.schoolId, cat, cat, month, month]
  );
  res.json(rows);
}));

router.post('/expenses', wrap(async (req, res) => {
  const b = req.body;
  if (!text(b.category) || !text(b.title) || !(Number(b.amount) > 0) || !DATE.test(b.expense_date || '')) {
    return res.status(400).json({ message: 'Category, Title, Amount और Date ज़रूरी हैं' });
  }
  const [x] = await db.query(
    `INSERT INTO expenses (school_id, session_id, category, title, amount, expense_date, payment_mode, vendor, voucher_no, remarks, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.schoolId,
      clean(b.session_id),
      text(b.category),
      text(b.title),
      Number(b.amount),
      b.expense_date,
      clean(b.payment_mode) || 'Cash',
      clean(b.vendor),
      clean(b.voucher_no),
      clean(b.remarks),
      req.user?.name || 'Admin',
    ]
  );
  res.status(201).json({ id: x.insertId });
}));

router.delete('/expenses/:id', requireRole('admin', 'principal', 'accountant'), wrap(async (req, res) => {
  await db.query('DELETE FROM expenses WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Expense हटा दिया गया' });
}));

module.exports = router;
