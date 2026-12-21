const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
const { EMAIL, DATE, text, clean, wrap } = require('./utils/helpers');
const { authenticate, isSupportedRole } = require('./middleware/auth');
const { authorizeApiRoute } = require('./middleware/authorization');

const router = express.Router();

/* ---------- Public Routes ---------- */
router.get('/health', wrap(async (req, res) => {
  await db.query('SELECT 1');
  res.json({ status: 'ok', database: 'connected' });
}));

router.post('/auth/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: 'Email और password ज़रूरी हैं' });
  if (!EMAIL.test(String(email).trim())) return res.status(400).json({ message: 'Email सही नहीं है' });

  // Check unified users table first, fallback to legacy admins table
  const [userRows] = await db.query("SELECT * FROM users WHERE email = ? AND status = 'Active'", [email.trim()]);
  let account = userRows[0];
  if (!account) {
    const [adminRows] = await db.query('SELECT * FROM admins WHERE email = ?', [email.trim()]);
    if (adminRows[0]) {
      account = { ...adminRows[0], role: 'admin', school_id: 1 };
    }
  }

  if (!account || !(await bcrypt.compare(password, account.password))) {
    return res.status(401).json({ message: 'Email या password गलत है' });
  }
  if (!isSupportedRole(account.role)) {
    return res.status(401).json({ message: 'Email या password गलत है' });
  }

  const token = jwt.sign(
    {
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role,
      school_id: account.school_id || 1,
      linked_entity_id: account.linked_entity_id || null,
    },
    process.env.JWT_SECRET,
    { expiresIn: '1d' }
  );
  res.json({
    token,
    admin: {
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role,
      school_id: account.school_id || 1,
    },
  });
}));

/* ---------- Protected Routes ---------- */
router.use(authenticate);
router.use(authorizeApiRoute(db));

router.get('/school', wrap(async (req, res) => {
  const [[school]] = await db.query('SELECT * FROM schools WHERE id = ?', [req.schoolId]);
  res.json(school || { id: 1, name: 'Green Valley Public School', code: 'SCH-001' });
}));

router.put('/school', wrap(async (req, res) => {
  const b = req.body;
  await db.query(
    'UPDATE schools SET name = ?, code = ?, address = ?, phone = ?, email = ?, principal_name = ? WHERE id = ?',
    [text(b.name) || 'School', clean(b.code), clean(b.address), clean(b.phone), clean(b.email), clean(b.principal_name), req.schoolId]
  );
  res.json({ message: 'School details अपडेट हो गई' });
}));

router.use('/dashboard', require('./routes/dashboard'));
router.use('/sessions', require('./routes/sessions'));
router.use('/', require('./routes/academics'));
router.use('/students', require('./routes/admissions'));
router.use('/teachers', require('./routes/staff'));
router.use('/attendance', require('./routes/attendance'));
router.use('/', require('./routes/finance'));

/* ---------- Exams & Results ---------- */
function validateExam(b) {
  if (!text(b.name) || !text(b.class) || !text(b.subject)) return 'Exam का नाम, class और subject ज़रूरी हैं';
  if (!(Number(b.max_marks) > 0)) return 'Max marks 0 से ज़्यादा होने चाहिए';
  if (Number(b.passing_marks) < 0 || Number(b.passing_marks) > Number(b.max_marks)) {
    return 'Passing marks 0 और max marks के बीच होने चाहिए';
  }
  if (text(b.exam_date) && !DATE.test(b.exam_date)) return 'Exam की तारीख सही नहीं है';
  return null;
}

router.get('/exams', wrap(async (req, res) => {
  const cls = req.query.class || '';
  const q = `%${req.query.search || ''}%`;
  const [rows] = await db.query(
    `SELECT e.*,
            (SELECT COUNT(*) FROM exam_marks em WHERE em.exam_id = e.id) AS graded_count
     FROM exams e
     WHERE e.school_id = ? AND (? = '' OR e.\`class\` = ?)
       AND (e.name LIKE ? OR e.subject LIKE ? OR e.\`class\` LIKE ?)
     ORDER BY COALESCE(e.exam_date, '9999-12-31') DESC, e.id DESC`,
    [req.schoolId, cls, cls, q, q, q]
  );
  res.json(rows);
}));

router.post('/exams', wrap(async (req, res) => {
  const msg = validateExam(req.body);
  if (msg) return res.status(400).json({ message: msg });
  const b = req.body;
  const [x] = await db.query(
    `INSERT INTO exams (school_id, name, exam_type, class, subject, exam_date, max_marks, passing_marks, academic_year, remarks)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.schoolId,
      text(b.name),
      clean(b.exam_type) || 'Term Exam',
      text(b.class),
      text(b.subject),
      clean(b.exam_date),
      Number(b.max_marks),
      Number(b.passing_marks ?? 33),
      clean(b.academic_year),
      clean(b.remarks),
    ]
  );
  res.status(201).json({ id: x.insertId });
}));

router.put('/exams/:id', wrap(async (req, res) => {
  const msg = validateExam(req.body);
  if (msg) return res.status(400).json({ message: msg });
  const b = req.body;
  await db.query(
    `UPDATE exams SET name = ?, exam_type = ?, class = ?, subject = ?, exam_date = ?, max_marks = ?, passing_marks = ?, academic_year = ?, remarks = ?
     WHERE id = ? AND school_id = ?`,
    [
      text(b.name),
      clean(b.exam_type) || 'Term Exam',
      text(b.class),
      text(b.subject),
      clean(b.exam_date),
      Number(b.max_marks),
      Number(b.passing_marks ?? 33),
      clean(b.academic_year),
      clean(b.remarks),
      req.params.id,
      req.schoolId,
    ]
  );
  res.json({ message: 'Exam अपडेट हो गया' });
}));

router.delete('/exams/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM exams WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Exam हटा दिया गया' });
}));

router.get('/exams/:id/marks', wrap(async (req, res) => {
  const [exams] = await db.query('SELECT * FROM exams WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  if (!exams[0]) return res.status(404).json({ message: 'Exam नहीं मिला' });
  const exam = exams[0];
  const [students] = await db.query(
    `SELECT s.id AS student_id, s.roll_no, s.name, s.\`class\`, s.section,
            em.marks_obtained, COALESCE(em.is_absent, 0) AS is_absent, em.remarks
     FROM students s
     LEFT JOIN exam_marks em ON em.student_id = s.id AND em.exam_id = ?
     WHERE s.school_id = ? AND s.\`class\` = ?
     ORDER BY s.roll_no`,
    [exam.id, req.schoolId, exam.class]
  );
  res.json({ exam, students });
}));

router.post('/exams/:id/marks', wrap(async (req, res) => {
  const [exams] = await db.query('SELECT * FROM exams WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  if (!exams[0]) return res.status(404).json({ message: 'Exam नहीं मिला' });
  const maxMarks = Number(exams[0].max_marks);
  const { records } = req.body;
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ message: 'कम से कम एक student के marks भेजें' });
  }
  for (const r of records) {
    if (!r.student_id) return res.status(400).json({ message: 'Student ID ज़रूरी है' });
    if (!r.is_absent && r.marks_obtained !== '' && r.marks_obtained !== null && r.marks_obtained !== undefined) {
      const m = Number(r.marks_obtained);
      if (isNaN(m) || m < 0 || m > maxMarks) {
        return res.status(400).json({ message: `Marks 0 से ${maxMarks} के बीच होने चाहिए` });
      }
    }
  }
  const values = records.map((r) => [
    exams[0].id,
    r.student_id,
    r.is_absent ? null : (r.marks_obtained === '' || r.marks_obtained === undefined ? null : r.marks_obtained),
    r.is_absent ? 1 : 0,
    clean(r.remarks),
  ]);
  await db.query(
    `INSERT INTO exam_marks (exam_id, student_id, marks_obtained, is_absent, remarks)
     VALUES ? ON DUPLICATE KEY UPDATE
       marks_obtained = VALUES(marks_obtained),
       is_absent = VALUES(is_absent),
       remarks = VALUES(remarks)`,
    [values]
  );
  res.json({ message: 'Marks सेव हो गए' });
}));

router.get('/exams/report-card/:studentId', wrap(async (req, res) => {
  const [students] = await db.query('SELECT * FROM students WHERE id = ? AND school_id = ?', [req.params.studentId, req.schoolId]);
  if (!students[0]) return res.status(404).json({ message: 'Student नहीं मिला' });
  const [results] = await db.query(
    `SELECT e.id AS exam_id, e.name, e.exam_type, e.subject, e.exam_date, e.max_marks, e.passing_marks,
            em.marks_obtained, em.is_absent, em.remarks
     FROM exam_marks em
     JOIN exams e ON e.id = em.exam_id
     WHERE em.student_id = ?
     ORDER BY e.exam_date DESC, e.id DESC`,
    [req.params.studentId]
  );
  res.json({ student: students[0], results });
}));

/* ---------- Timetable ---------- */
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function validateSlot(b) {
  if (!text(b.class) || !text(b.subject) || !DAYS.includes(b.day_of_week)) {
    return 'Class, दिन और subject ज़रूरी हैं';
  }
  if (!(Number(b.period_no) >= 1 && Number(b.period_no) <= 12)) {
    return 'Period संख्या 1 से 12 के बीच होनी चाहिए';
  }
  return null;
}

router.get('/timetable', wrap(async (req, res) => {
  const cls = req.query.class || '';
  const section = req.query.section || '';
  const teacherId = req.query.teacher_id || '';
  const [rows] = await db.query(
    `SELECT tt.*, t.name AS teacher_name
     FROM timetable tt
     LEFT JOIN teachers t ON t.id = tt.teacher_id
     WHERE tt.school_id = ?
       AND (? = '' OR tt.\`class\` = ?)
       AND (? = '' OR COALESCE(tt.section, '') = ?)
       AND (? = '' OR tt.teacher_id = ?)
     ORDER BY FIELD(tt.day_of_week, 'Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'), tt.period_no`,
    [req.schoolId, cls, cls, section, section, teacherId, teacherId]
  );
  res.json(rows);
}));

router.post('/timetable', wrap(async (req, res) => {
  const msg = validateSlot(req.body);
  if (msg) return res.status(400).json({ message: msg });
  const b = req.body;
  const [x] = await db.query(
    `INSERT INTO timetable (school_id, class, section, day_of_week, period_no, start_time, end_time, subject, teacher_id, room_no)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.schoolId,
      text(b.class),
      clean(b.section) || 'A',
      b.day_of_week,
      Number(b.period_no),
      clean(b.start_time),
      clean(b.end_time),
      text(b.subject),
      clean(b.teacher_id),
      clean(b.room_no),
    ]
  );
  res.status(201).json({ id: x.insertId });
}));

router.put('/timetable/:id', wrap(async (req, res) => {
  const msg = validateSlot(req.body);
  if (msg) return res.status(400).json({ message: msg });
  const b = req.body;
  await db.query(
    `UPDATE timetable SET class = ?, section = ?, day_of_week = ?, period_no = ?, start_time = ?, end_time = ?, subject = ?, teacher_id = ?, room_no = ?
     WHERE id = ? AND school_id = ?`,
    [
      text(b.class),
      clean(b.section) || 'A',
      b.day_of_week,
      Number(b.period_no),
      clean(b.start_time),
      clean(b.end_time),
      text(b.subject),
      clean(b.teacher_id),
      clean(b.room_no),
      req.params.id,
      req.schoolId,
    ]
  );
  res.json({ message: 'Timetable अपडेट हो गया' });
}));

router.delete('/timetable/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM timetable WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Period हटा दिया गया' });
}));

/* ---------- Notices & Announcements ---------- */
function validateNotice(b) {
  if (!text(b.title) || !text(b.description)) return 'Notice का शीर्षक और विवरण ज़रूरी है';
  if (text(b.title).length > 150) return 'शीर्षक 150 अक्षर से छोटा रखें';
  if (text(b.publish_date) && !DATE.test(b.publish_date)) return 'Publish date सही नहीं है';
  if (text(b.expiry_date) && !DATE.test(b.expiry_date)) return 'Expiry date सही नहीं है';
  return null;
}

router.get('/notices', wrap(async (req, res) => {
  const category = req.query.category || '';
  const audience = req.query.audience || '';
  const q = `%${req.query.search || ''}%`;
  const [rows] = await db.query(
    `SELECT * FROM notices
     WHERE school_id = ?
       AND (? = '' OR category = ?)
       AND (? = '' OR audience = ?)
       AND (title LIKE ? OR description LIKE ?)
     ORDER BY FIELD(priority, 'Urgent', 'Important', 'Normal'), COALESCE(publish_date, DATE(created_at)) DESC, id DESC`,
    [req.schoolId, category, category, audience, audience, q, q]
  );
  res.json(rows);
}));

router.post('/notices', wrap(async (req, res) => {
  const msg = validateNotice(req.body);
  if (msg) return res.status(400).json({ message: msg });
  const b = req.body;
  const [x] = await db.query(
    `INSERT INTO notices (school_id, title, category, audience, priority, publish_date, expiry_date, description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.schoolId,
      text(b.title),
      clean(b.category) || 'General',
      clean(b.audience) || 'All',
      clean(b.priority) || 'Normal',
      clean(b.publish_date) || new Date().toISOString().slice(0, 10),
      clean(b.expiry_date),
      text(b.description),
    ]
  );
  res.status(201).json({ id: x.insertId });
}));

router.put('/notices/:id', wrap(async (req, res) => {
  const msg = validateNotice(req.body);
  if (msg) return res.status(400).json({ message: msg });
  const b = req.body;
  await db.query(
    `UPDATE notices SET title = ?, category = ?, audience = ?, priority = ?, publish_date = ?, expiry_date = ?, description = ?
     WHERE id = ? AND school_id = ?`,
    [
      text(b.title),
      clean(b.category) || 'General',
      clean(b.audience) || 'All',
      clean(b.priority) || 'Normal',
      clean(b.publish_date) || new Date().toISOString().slice(0, 10),
      clean(b.expiry_date),
      text(b.description),
      req.params.id,
      req.schoolId,
    ]
  );
  res.json({ message: 'Notice अपडेट हो गया' });
}));

router.delete('/notices/:id', wrap(async (req, res) => {
  await db.query('DELETE FROM notices WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Notice हटा दिया गया' });
}));

module.exports = router;
