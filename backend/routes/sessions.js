const express = require('express');
const db = require('../db');
const { DATE, text, clean, wrap } = require('../utils/helpers');

const router = express.Router();

router.get('/', wrap(async (req, res) => {
  const [rows] = await db.query(
    'SELECT * FROM academic_sessions WHERE school_id = ? ORDER BY is_current DESC, start_date DESC, id DESC',
    [req.schoolId]
  );
  res.json(rows);
}));

router.post('/', wrap(async (req, res) => {
  const { name, start_date, end_date, is_current, status } = req.body;
  if (!text(name) || !DATE.test(start_date || '') || !DATE.test(end_date || '')) {
    return res.status(400).json({ message: 'Session का नाम, start date और end date ज़रूरी हैं' });
  }
  if (start_date >= end_date) {
    return res.status(400).json({ message: 'End date, start date के बाद की होनी चाहिए' });
  }
  if (is_current) {
    await db.query('UPDATE academic_sessions SET is_current = 0 WHERE school_id = ?', [req.schoolId]);
  }
  const [x] = await db.query(
    `INSERT INTO academic_sessions (school_id, name, start_date, end_date, is_current, status)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [req.schoolId, text(name), start_date, end_date, is_current ? 1 : 0, clean(status) || 'Active']
  );
  res.status(201).json({ id: x.insertId });
}));

router.put('/:id', wrap(async (req, res) => {
  const { name, start_date, end_date, is_current, status } = req.body;
  if (!text(name) || !DATE.test(start_date || '') || !DATE.test(end_date || '')) {
    return res.status(400).json({ message: 'Session का नाम, start date और end date ज़रूरी हैं' });
  }
  if (is_current) {
    await db.query('UPDATE academic_sessions SET is_current = 0 WHERE school_id = ?', [req.schoolId]);
  }
  await db.query(
    `UPDATE academic_sessions SET name = ?, start_date = ?, end_date = ?, is_current = ?, status = ?
     WHERE id = ? AND school_id = ?`,
    [text(name), start_date, end_date, is_current ? 1 : 0, clean(status) || 'Active', req.params.id, req.schoolId]
  );
  res.json({ message: 'Session अपडेट हो गया' });
}));

router.post('/:id/set-current', wrap(async (req, res) => {
  const [rows] = await db.query('SELECT id FROM academic_sessions WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  if (!rows[0]) return res.status(404).json({ message: 'Session नहीं मिला' });
  await db.query('UPDATE academic_sessions SET is_current = 0 WHERE school_id = ?', [req.schoolId]);
  await db.query("UPDATE academic_sessions SET is_current = 1, status = 'Active' WHERE id = ?", [req.params.id]);
  res.json({ message: 'वर्तमान Academic Session बदल दिया गया' });
}));

router.delete('/:id', wrap(async (req, res) => {
  const [rows] = await db.query('SELECT is_current FROM academic_sessions WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  if (rows[0]?.is_current) {
    return res.status(400).json({ message: 'वर्तमान सक्रिय session को हटाया नहीं जा सकता' });
  }
  await db.query('DELETE FROM academic_sessions WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Session हटा दिया गया' });
}));

router.get('/:id/enrollments', wrap(async (req, res) => {
  const cls = req.query.class || '';
  const [rows] = await db.query(
    `SELECT se.*, s.name, s.roll_no AS current_roll_no, s.admission_no, s.father_name
     FROM student_enrollments se
     JOIN students s ON s.id = se.student_id
     WHERE se.session_id = ? AND se.school_id = ? AND (? = '' OR se.class_name = ?)
     ORDER BY se.class_name, se.section, se.roll_no`,
    [req.params.id, req.schoolId, cls, cls]
  );
  res.json(rows);
}));

router.post('/:id/sync-students', wrap(async (req, res) => {
  const [sess] = await db.query('SELECT id FROM academic_sessions WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  if (!sess[0]) return res.status(404).json({ message: 'Session नहीं मिला' });
  const [students] = await db.query(
    "SELECT id, `class`, section, roll_no FROM students WHERE school_id = ? AND status = 'Active'",
    [req.schoolId]
  );
  let added = 0;
  for (const s of students) {
    const [r] = await db.query(
      `INSERT IGNORE INTO student_enrollments (school_id, student_id, session_id, class_name, section, roll_no, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Enrolled')`,
      [req.schoolId, s.id, req.params.id, s.class, s.section || 'A', s.roll_no]
    );
    if (r.affectedRows > 0) added++;
  }
  res.json({ message: `${added} students session में जोड़े गए`, added });
}));

router.post('/promote', wrap(async (req, res) => {
  const { student_ids, from_session_id, to_session_id, to_class, to_section, action, remarks } = req.body;
  if (!Array.isArray(student_ids) || !student_ids.length || !to_session_id || !text(to_class)) {
    return res.status(400).json({ message: 'Students, target session और target class ज़रूरी हैं' });
  }
  const act = ['Promoted', 'Detained', 'Section Change', 'Transferred'].includes(action) ? action : 'Promoted';
  const [targetSess] = await db.query('SELECT name FROM academic_sessions WHERE id = ?', [to_session_id]);
  const targetSessName = targetSess[0]?.name || '';
  const today = new Date().toISOString().slice(0, 10);

  for (const sid of student_ids) {
    const [[stu]] = await db.query('SELECT id, `class`, section, roll_no FROM students WHERE id = ?', [sid]);
    if (!stu) continue;
    const fromLabel = `${stu.class} ${stu.section || ''}`.trim();
    const toLabel = `${text(to_class)} ${clean(to_section) || 'A'}`.trim();

    if (from_session_id) {
      await db.query(
        'UPDATE student_enrollments SET status = ? WHERE student_id = ? AND session_id = ?',
        [act === 'Section Change' ? 'Enrolled' : act, sid, from_session_id]
      );
    }

    await db.query(
      `INSERT INTO student_enrollments (school_id, student_id, session_id, class_name, section, roll_no, status, remarks)
       VALUES (?, ?, ?, ?, ?, ?, 'Enrolled', ?)
       ON DUPLICATE KEY UPDATE class_name = VALUES(class_name), section = VALUES(section), status = 'Enrolled', remarks = VALUES(remarks)`,
      [req.schoolId, sid, to_session_id, text(to_class), clean(to_section) || 'A', stu.roll_no, clean(remarks)]
    );

    const newStuStatus = act === 'Transferred' ? 'Transferred' : 'Active';
    await db.query(
      'UPDATE students SET `class` = ?, section = ?, academic_year = ?, status = ? WHERE id = ?',
      [text(to_class), clean(to_section) || 'A', targetSessName || null, newStuStatus, sid]
    );

    await db.query(
      `INSERT INTO student_history (school_id, student_id, session_id, action_type, from_class, to_class, details, action_date, performed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.schoolId, sid, to_session_id, act, fromLabel, toLabel, clean(remarks) || `${act} to ${toLabel}`, today, req.user?.name || 'Admin']
    );
  }

  res.json({ message: `${student_ids.length} students का ${act} सफलतापूर्वक पूरा हुआ` });
}));

module.exports = router;
