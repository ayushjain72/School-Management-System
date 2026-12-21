const express = require('express');
const db = require('../db');
const { text, clean, wrap } = require('../utils/helpers');

const router = express.Router();

/* ---------- Classes ---------- */
function validateClass(b) {
  if (!text(b.class_name)) return 'Class नाम ज़रूरी है';
  if (text(b.class_name).length > 20) return 'Class नाम 20 अक्षर से छोटा रखें';
  if (b.capacity !== undefined && b.capacity !== '' && Number(b.capacity) <= 0) return 'Capacity 0 से ज़्यादा होनी चाहिए';
  if (b.tuition_fee !== undefined && b.tuition_fee !== '' && Number(b.tuition_fee) < 0) return 'Tuition fee सही नहीं है';
  return null;
}

router.get('/classes', wrap(async (req, res) => {
  const q = `%${req.query.search || ''}%`;
  const [rows] = await db.query(
    `SELECT c.*, t.name AS class_teacher_name,
            (SELECT COUNT(*) FROM students s
             WHERE s.\`class\` = c.class_name AND (COALESCE(c.section, '') = '' OR COALESCE(s.section, '') = COALESCE(c.section, ''))) AS student_count
     FROM classes c
     LEFT JOIN teachers t ON t.id = c.class_teacher_id
     WHERE c.school_id = ? AND (? = '' OR c.class_name = ?)
       AND (c.class_name LIKE ? OR COALESCE(c.section, '') LIKE ? OR COALESCE(c.subjects, '') LIKE ?)
     ORDER BY c.display_order ASC, c.class_name, c.section`,
    [req.schoolId, req.query.class_name || '', req.query.class_name || '', q, q, q]
  );
  res.json(rows);
}));

router.post('/classes', wrap(async (req, res) => {
  const msg = validateClass(req.body);
  if (msg) return res.status(400).json({ message: msg });
  const b = req.body;
  const [x] = await db.query(
    `INSERT INTO classes (school_id, class_name, section, class_teacher_id, room_no, capacity, subjects, tuition_fee, academic_year, display_order, academic_level)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.schoolId,
      text(b.class_name),
      clean(b.section) || 'A',
      clean(b.class_teacher_id),
      clean(b.room_no),
      clean(b.capacity) || 40,
      clean(b.subjects),
      clean(b.tuition_fee),
      clean(b.academic_year),
      Number(b.display_order || 0),
      clean(b.academic_level),
    ]
  );
  res.status(201).json({ id: x.insertId });
}));

router.put('/classes/:id', wrap(async (req, res) => {
  const msg = validateClass(req.body);
  if (msg) return res.status(400).json({ message: msg });
  const b = req.body;
  await db.query(
    `UPDATE classes SET class_name = ?, section = ?, class_teacher_id = ?, room_no = ?, capacity = ?, subjects = ?, tuition_fee = ?, academic_year = ?, display_order = ?, academic_level = ?
     WHERE id = ? AND school_id = ?`,
    [
      text(b.class_name),
      clean(b.section) || 'A',
      clean(b.class_teacher_id),
      clean(b.room_no),
      clean(b.capacity) || 40,
      clean(b.subjects),
      clean(b.tuition_fee),
      clean(b.academic_year),
      Number(b.display_order || 0),
      clean(b.academic_level),
      req.params.id,
      req.schoolId,
    ]
  );
  res.json({ message: 'Class अपडेट हो गई' });
}));

router.delete('/classes/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM classes WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Class हटा दी गई' });
}));

router.get('/classes/:className/students', wrap(async (req, res) => {
  const sec = req.query.section || '';
  const [rows] = await db.query(
    `SELECT id, roll_no, admission_no, name, \`class\`, section, gender, phone, father_name, status
     FROM students
     WHERE school_id = ? AND \`class\` = ? AND (? = '' OR COALESCE(section, '') = ?)
     ORDER BY section, roll_no`,
    [req.schoolId, req.params.className, sec, sec]
  );
  res.json(rows);
}));

/* ---------- Sections ---------- */
router.get('/sections', wrap(async (req, res) => {
  const cls = req.query.class_name || '';
  const [rows] = await db.query(
    `SELECT sec.*, t.name AS class_teacher_name,
            (SELECT COUNT(*) FROM students s WHERE s.\`class\` = sec.class_name AND COALESCE(s.section, '') = sec.name) AS student_count
     FROM sections sec
     LEFT JOIN teachers t ON t.id = sec.class_teacher_id
     WHERE sec.school_id = ? AND (? = '' OR sec.class_name = ?)
     ORDER BY sec.class_name, sec.name`,
    [req.schoolId, cls, cls]
  );
  res.json(rows);
}));

router.post('/sections', wrap(async (req, res) => {
  const b = req.body;
  if (!text(b.class_name) || !text(b.name)) {
    return res.status(400).json({ message: 'Class और Section नाम ज़रूरी हैं' });
  }
  const [x] = await db.query(
    'INSERT INTO sections (school_id, class_name, name, class_teacher_id, room_no, capacity) VALUES (?, ?, ?, ?, ?, ?)',
    [req.schoolId, text(b.class_name), text(b.name), clean(b.class_teacher_id), clean(b.room_no), clean(b.capacity) || 40]
  );
  res.status(201).json({ id: x.insertId });
}));

router.delete('/sections/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM sections WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Section हटाया गया' });
}));

/* ---------- Subjects & Class-Subject Assignments ---------- */
router.get('/subjects', wrap(async (req, res) => {
  if (req.user?.role === 'teacher') {
    const [rows] = await db.query(
      `SELECT DISTINCT sub.* FROM subjects sub
       JOIN class_subjects cs ON cs.subject_id = sub.id
       WHERE sub.school_id = ? AND cs.school_id = ? AND cs.teacher_id = ?
       ORDER BY sub.name`,
      [req.schoolId, req.schoolId, req.user.linked_entity_id]
    );
    return res.json(rows);
  }
  const [rows] = await db.query('SELECT * FROM subjects WHERE school_id = ? ORDER BY name', [req.schoolId]);
  res.json(rows);
}));

router.post('/subjects', wrap(async (req, res) => {
  const b = req.body;
  if (!text(b.name)) return res.status(400).json({ message: 'Subject नाम ज़रूरी है' });
  const [x] = await db.query(
    'INSERT INTO subjects (school_id, name, code, subject_type, description) VALUES (?, ?, ?, ?, ?)',
    [req.schoolId, text(b.name), clean(b.code), clean(b.subject_type) || 'Core', clean(b.description)]
  );
  res.status(201).json({ id: x.insertId });
}));

router.delete('/subjects/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM subjects WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Subject हटाया गया' });
}));

router.get('/class-subjects', wrap(async (req, res) => {
  const cls = req.query.class_name || '';
  const [rows] = await db.query(
    `SELECT cs.*, sub.name AS subject_name, sub.code AS subject_code, sub.subject_type, t.name AS teacher_name
     FROM class_subjects cs
     JOIN subjects sub ON sub.id = cs.subject_id
     LEFT JOIN teachers t ON t.id = cs.teacher_id
     WHERE cs.school_id = ? AND (? = '' OR cs.class_name = ?)
     ORDER BY cs.class_name, cs.section, sub.name`,
    [req.schoolId, cls, cls]
  );
  res.json(rows);
}));

router.post('/class-subjects', wrap(async (req, res) => {
  const b = req.body;
  if (!text(b.class_name) || !b.subject_id) {
    return res.status(400).json({ message: 'Class और Subject चुनें' });
  }
  const [x] = await db.query(
    `INSERT INTO class_subjects (school_id, session_id, class_name, section, subject_id, teacher_id, is_optional)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE teacher_id = VALUES(teacher_id), is_optional = VALUES(is_optional)`,
    [req.schoolId, clean(b.session_id), text(b.class_name), clean(b.section) || 'A', b.subject_id, clean(b.teacher_id), b.is_optional ? 1 : 0]
  );
  res.status(201).json({ id: x.insertId });
}));

router.delete('/class-subjects/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM class_subjects WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Subject assignment हटाया गया' });
}));

module.exports = router;
