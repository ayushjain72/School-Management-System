const express = require('express');
const db = require('../db');
const { DATE, todayStr, clean, wrap } = require('../utils/helpers');

const router = express.Router();
const VALID_STATUSES = ['Present', 'Absent', 'Late', 'Half Day', 'Leave'];

/* ---------- Student Attendance ---------- */
router.get('/', wrap(async (req, res) => {
  const date = req.query.date || todayStr();
  const cls = req.query.class || '';
  const sec = req.query.section || '';
  const [rows] = await db.query(
    `SELECT s.id, s.roll_no, s.name, s.\`class\`, s.section, a.status, a.remarks, a.source, a.updated_by
     FROM students s
     LEFT JOIN attendance a ON a.student_id = s.id AND a.date = ?
     WHERE s.school_id = ? AND s.status = 'Active'
       AND (? = '' OR s.\`class\` = ?)
       AND (? = '' OR COALESCE(s.section, '') = ?)
     ORDER BY s.\`class\`, s.section, s.roll_no`,
    [date, req.schoolId, cls, cls, sec, sec]
  );
  res.json(rows);
}));

router.post('/', wrap(async (req, res) => {
  const { date, records, source } = req.body;
  if (!date || !DATE.test(date) || !Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ message: 'सही तारीख और कम से कम एक student चाहिए' });
  }
  if (date > todayStr()) return res.status(400).json({ message: 'भविष्य की तारीख की attendance नहीं लग सकती' });
  if (records.some((r) => !r.student_id || !VALID_STATUSES.includes(r.status))) {
    return res.status(400).json({ message: 'Attendance का status सही नहीं है' });
  }
  const src = source || 'Manual';
  const actor = req.user?.name || 'Admin';
  const values = records.map((r) => [
    req.schoolId,
    r.student_id,
    date,
    r.status,
    clean(r.remarks),
    src,
    actor,
  ]);
  await db.query(
    `INSERT INTO attendance (school_id, student_id, date, status, remarks, source, updated_by)
     VALUES ? ON DUPLICATE KEY UPDATE
       status = VALUES(status),
       remarks = VALUES(remarks),
       source = VALUES(source),
       updated_by = VALUES(updated_by)`,
    [values]
  );
  res.json({ message: 'Attendance सेव हो गई' });
}));

router.get('/report', wrap(async (req, res) => {
  const month = req.query.month || todayStr().slice(0, 7);
  const cls = req.query.class || '';
  const sec = req.query.section || '';
  const [rows] = await db.query(
    `SELECT s.id, s.roll_no, s.name, s.\`class\`, s.section, s.phone,
            COALESCE(SUM(a.status = 'Present'), 0) AS present,
            COALESCE(SUM(a.status = 'Absent'), 0) AS absent,
            COALESCE(SUM(a.status = 'Late'), 0) AS late,
            COALESCE(SUM(a.status = 'Half Day'), 0) AS half_day,
            COALESCE(SUM(a.status = 'Leave'), 0) AS on_leave,
            COUNT(a.id) AS total
     FROM students s
     LEFT JOIN attendance a ON a.student_id = s.id AND DATE_FORMAT(a.date, '%Y-%m') = ?
     WHERE s.school_id = ? AND s.status = 'Active'
       AND (? = '' OR s.\`class\` = ?)
       AND (? = '' OR COALESCE(s.section, '') = ?)
     GROUP BY s.id
     ORDER BY s.\`class\`, s.section, s.roll_no`,
    [month, req.schoolId, cls, cls, sec, sec]
  );
  const enriched = rows.map((r) => {
    const weighted = Number(r.present) + Number(r.late) + Number(r.half_day) * 0.5;
    const pct = Number(r.total) ? Math.round((weighted / Number(r.total)) * 100) : null;
    return { ...r, percentage: pct, low_attendance: pct !== null && pct < 75 };
  });
  res.json(enriched);
}));

/* ---------- Staff Attendance ---------- */
router.get('/staff', wrap(async (req, res) => {
  const date = req.query.date || todayStr();
  const cat = req.query.category || '';
  const ownStaff = req.user?.role === 'staff' ? req.user.linked_entity_id : null;
  const [rows] = await db.query(
    `SELECT t.id, t.employee_id, t.name, t.category, t.designation, t.department,
            sa.status, sa.check_in, sa.check_out, sa.late_minutes, sa.early_leave_minutes, sa.source, sa.remarks
     FROM teachers t
     LEFT JOIN staff_attendance sa ON sa.teacher_id = t.id AND sa.date = ?
     WHERE t.school_id = ? AND t.status IN ('Active', 'On Leave')
       AND (? IS NULL OR t.id = ?)
       AND (? = '' OR COALESCE(t.category, 'Teacher') = ?)
     ORDER BY t.category, t.name`,
    [date, req.schoolId, ownStaff, ownStaff, cat, cat]
  );
  res.json(rows);
}));

router.post('/staff', wrap(async (req, res) => {
  const { date, records } = req.body;
  if (!date || !DATE.test(date) || !Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ message: 'सही तारीख और कम से कम एक staff record चाहिए' });
  }
  if (date > todayStr()) return res.status(400).json({ message: 'भविष्य की तारीख की attendance नहीं लग सकती' });
  if (records.some((r) => !r.teacher_id || !VALID_STATUSES.includes(r.status))) {
    return res.status(400).json({ message: 'Staff attendance status सही नहीं है' });
  }
  if (req.user?.role === 'staff' && records.some((r) => String(r.teacher_id) !== String(req.user.linked_entity_id))) {
    return res.status(403).json({ message: 'इस कार्य की अनुमति नहीं है (Insufficient permissions)' });
  }
  const values = records.map((r) => [
    req.schoolId,
    r.teacher_id,
    date,
    r.status,
    clean(r.check_in),
    clean(r.check_out),
    Number(r.late_minutes || 0),
    Number(r.early_leave_minutes || 0),
    r.source || 'Manual',
    clean(r.device_id),
    clean(r.remarks),
  ]);
  await db.query(
    `INSERT INTO staff_attendance (school_id, teacher_id, date, status, check_in, check_out, late_minutes, early_leave_minutes, source, device_id, remarks)
     VALUES ? ON DUPLICATE KEY UPDATE
       status = VALUES(status),
       check_in = VALUES(check_in),
       check_out = VALUES(check_out),
       late_minutes = VALUES(late_minutes),
       early_leave_minutes = VALUES(early_leave_minutes),
       source = VALUES(source),
       device_id = VALUES(device_id),
       remarks = VALUES(remarks)`,
    [values]
  );
  res.json({ message: 'Staff attendance सेव हो गई' });
}));

router.get('/staff/report', wrap(async (req, res) => {
  const month = req.query.month || todayStr().slice(0, 7);
  const [rows] = await db.query(
    `SELECT t.id, t.employee_id, t.name, t.category, t.department,
            COALESCE(SUM(sa.status = 'Present'), 0) AS present,
            COALESCE(SUM(sa.status = 'Absent'), 0) AS absent,
            COALESCE(SUM(sa.status = 'Late'), 0) AS late,
            COALESCE(SUM(sa.status = 'Half Day'), 0) AS half_day,
            COALESCE(SUM(sa.status = 'Leave'), 0) AS on_leave,
            COALESCE(SUM(sa.late_minutes), 0) AS total_late_minutes,
            COUNT(sa.id) AS total
     FROM teachers t
     LEFT JOIN staff_attendance sa ON sa.teacher_id = t.id AND DATE_FORMAT(sa.date, '%Y-%m') = ?
     WHERE t.school_id = ?
     GROUP BY t.id
     ORDER BY t.category, t.name`,
    [month, req.schoolId]
  );
  res.json(rows);
}));

/* ---------- Biometric Integration Endpoint (Future Ready) ---------- */
router.post('/biometric-hook', wrap(async (req, res) => {
  const { person_type, identifier, date, time, punch_type, device_id } = req.body;
  if (!person_type || !identifier || !DATE.test(date || '')) {
    return res.status(400).json({ message: 'person_type, identifier और date ज़रूरी हैं' });
  }
  if (person_type === 'Staff') {
    const [[t]] = await db.query('SELECT id FROM teachers WHERE employee_id = ? OR id = ?', [identifier, identifier]);
    if (!t) return res.status(404).json({ message: 'Staff नहीं मिला' });
    const col = punch_type === 'OUT' ? 'check_out' : 'check_in';
    await db.query(
      `INSERT INTO staff_attendance (school_id, teacher_id, date, status, ${col}, source, device_id)
       VALUES (?, ?, ?, 'Present', ?, 'Biometric', ?)
       ON DUPLICATE KEY UPDATE ${col} = VALUES(${col}), source = 'Biometric', device_id = VALUES(device_id)`,
      [req.schoolId, t.id, date, clean(time), clean(device_id) || 'BIO-01']
    );
    return res.json({ message: 'Biometric staff punch recorded' });
  }
  const [[s]] = await db.query('SELECT id FROM students WHERE admission_no = ? OR roll_no = ? OR id = ?', [identifier, identifier, identifier]);
  if (!s) return res.status(404).json({ message: 'Student नहीं मिला' });
  await db.query(
    `INSERT INTO attendance (school_id, student_id, date, status, source)
     VALUES (?, ?, ?, 'Present', 'Biometric')
     ON DUPLICATE KEY UPDATE status = 'Present', source = 'Biometric'`,
    [req.schoolId, s.id, date]
  );
  res.json({ message: 'Biometric student punch recorded' });
}));

/* ---------- Leave Requests ---------- */
router.get('/leaves', wrap(async (req, res) => {
  const [rows] = await db.query(
    `SELECT lr.*,
            CASE WHEN lr.person_type = 'Student'
                 THEN (SELECT CONCAT(name, ' (Roll ', roll_no, ', ', \`class\`, ')') FROM students WHERE id = lr.person_id)
                 ELSE (SELECT CONCAT(name, ' (', COALESCE(category, 'Staff'), ')') FROM teachers WHERE id = lr.person_id)
            END AS person_name
     FROM leave_requests lr
     WHERE lr.school_id = ?
       AND (? IS NULL OR (lr.person_type = 'Staff' AND lr.person_id = ?))
     ORDER BY lr.id DESC`,
    [req.schoolId, req.user?.role === 'staff' ? req.user.linked_entity_id : null, req.user?.role === 'staff' ? req.user.linked_entity_id : null]
  );
  res.json(rows);
}));

router.post('/leaves', wrap(async (req, res) => {
  const { person_type, person_id, from_date, to_date, reason } = req.body;
  if (!['Student', 'Staff'].includes(person_type) || !person_id || !DATE.test(from_date || '') || !DATE.test(to_date || '') || !reason) {
    return res.status(400).json({ message: 'सभी leave विवरण ज़रूरी हैं' });
  }
  if (req.user?.role === 'staff' && (person_type !== 'Staff' || String(person_id) !== String(req.user.linked_entity_id))) {
    return res.status(403).json({ message: 'इस कार्य की अनुमति नहीं है (Insufficient permissions)' });
  }
  const [x] = await db.query(
    'INSERT INTO leave_requests (school_id, person_type, person_id, from_date, to_date, reason) VALUES (?, ?, ?, ?, ?, ?)',
    [req.schoolId, person_type, person_id, from_date, to_date, reason.trim()]
  );
  res.status(201).json({ id: x.insertId });
}));

router.patch('/leaves/:id', wrap(async (req, res) => {
  const st = ['Pending', 'Approved', 'Rejected'].includes(req.body.status) ? req.body.status : 'Approved';
  await db.query('UPDATE leave_requests SET status = ?, approved_by = ? WHERE id = ? AND school_id = ?', [
    st,
    req.user?.name || 'Admin',
    req.params.id,
    req.schoolId,
  ]);
  res.json({ message: `Leave ${st} हो गई` });
}));

module.exports = router;
