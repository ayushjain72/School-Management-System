const express = require('express');
const db = require('../db');
const { EMAIL, PHONE, DATE, PINCODE, todayStr, text, clean, wrap } = require('../utils/helpers');
const { upload, withFolder } = require('../utils/upload');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

const STUDENT_FIELDS = [
  'roll_no', 'name', 'class', 'section', 'gender', 'dob', 'phone', 'guardian_name', 'address',
  'admission_no', 'registration_no', 'admission_date', 'academic_year', 'status', 'admission_status',
  'doc_status', 'blood_group', 'category', 'religion', 'nationality', 'aadhaar_no', 'father_name',
  'mother_name', 'guardian_relation', 'email', 'alt_phone', 'permanent_address', 'city', 'state',
  'pincode', 'previous_school', 'previous_class', 'tc_number', 'transport_mode', 'bus_route',
  'medical_notes', 'emergency_contact_name', 'emergency_contact_phone',
];

function validateStudent(b) {
  if (!text(b.roll_no) || !text(b.name) || !text(b.class)) return 'Roll no, नाम और class ज़रूरी हैं';
  if (text(b.roll_no).length > 20) return 'Roll no 20 अक्षर से छोटा रखें';
  if (text(b.name).length < 2 || text(b.name).length > 100) return 'नाम 2 से 100 अक्षर का होना चाहिए';
  if (text(b.phone) && !PHONE.test(text(b.phone))) return 'Phone 10 अंकों का होना चाहिए';
  if (text(b.alt_phone) && !PHONE.test(text(b.alt_phone))) return 'Alternate phone 10 अंकों का होना चाहिए';
  if (text(b.emergency_contact_phone) && !PHONE.test(text(b.emergency_contact_phone))) {
    return 'Emergency contact phone 10 अंकों का होना चाहिए';
  }
  if (text(b.email) && !EMAIL.test(text(b.email))) return 'Email सही नहीं है';
  if (text(b.dob) && (!DATE.test(b.dob) || b.dob > todayStr())) return 'जन्म तिथि सही नहीं है (भविष्य की नहीं हो सकती)';
  if (text(b.admission_date) && !DATE.test(b.admission_date)) return 'Admission की तारीख सही नहीं है';
  if (text(b.gender) && !['Male', 'Female', 'Other'].includes(b.gender)) return 'Gender सही नहीं है';
  if (text(b.status) && !['Active', 'Inactive', 'Transferred', 'Graduated'].includes(b.status)) {
    return 'Student status सही नहीं है';
  }
  if (text(b.pincode) && !PINCODE.test(text(b.pincode))) return 'Pincode सही नहीं है';
  if (text(b.aadhaar_no) && text(b.aadhaar_no).length > 20) return 'Aadhaar / ID 20 अक्षर से छोटा रखें';
  return null;
}

async function nextCodes(schoolId) {
  const year = new Date().getFullYear();
  const [[row]] = await db.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM students WHERE school_id = ?', [schoolId]);
  const seq = String(row.nextId).padStart(4, '0');
  return { admission_no: `ADM-${year}-${seq}`, registration_no: `REG-${year}-${seq}` };
}

router.get('/next-numbers', wrap(async (req, res) => {
  res.json(await nextCodes(req.schoolId));
}));

router.get('/', wrap(async (req, res) => {
  const q = `%${req.query.search || ''}%`;
  const searchCols = ['name', 'roll_no', 'class', 'admission_no', 'registration_no', 'father_name', 'phone'];
  const conditions = [
    'school_id = ?',
    `(${searchCols.map((c) => `COALESCE(\`${c}\`, '') LIKE ?`).join(' OR ')})`,
  ];
  const params = [req.schoolId, ...searchCols.map(() => q)];

  for (const col of ['class', 'section', 'status', 'admission_status', 'doc_status']) {
    if (req.query[col]) {
      conditions.push(`COALESCE(\`${col}\`, '') = ?`);
      params.push(req.query[col]);
    }
  }
  const [rows] = await db.query(`SELECT * FROM students WHERE ${conditions.join(' AND ')} ORDER BY id DESC`, params);
  res.json(rows);
}));

router.get('/:id', wrap(async (req, res) => {
  const [rows] = await db.query('SELECT * FROM students WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  if (!rows[0]) return res.status(404).json({ message: 'Student नहीं मिला' });
  const [documents] = await db.query('SELECT * FROM student_documents WHERE student_id = ? ORDER BY id DESC', [req.params.id]);
  const [history] = await db.query('SELECT * FROM student_history WHERE student_id = ? ORDER BY id DESC', [req.params.id]);
  const [enrollments] = await db.query(
    `SELECT se.*, ses.name AS session_name FROM student_enrollments se
     LEFT JOIN academic_sessions ses ON ses.id = se.session_id
     WHERE se.student_id = ? ORDER BY se.id DESC`,
    [req.params.id]
  );
  res.json({ ...rows[0], documents, history, enrollments });
}));

router.post('/', wrap(async (req, res) => {
  const msg = validateStudent(req.body);
  if (msg) return res.status(400).json({ message: msg });

  const body = { ...req.body };
  const auto = await nextCodes(req.schoolId);
  if (!text(body.admission_no)) body.admission_no = auto.admission_no;
  if (!text(body.registration_no)) body.registration_no = auto.registration_no;

  const [dup] = await db.query(
    'SELECT id FROM students WHERE school_id = ? AND (admission_no = ? OR registration_no = ?)',
    [req.schoolId, text(body.admission_no), text(body.registration_no)]
  );
  if (dup.length) {
    return res.status(400).json({ message: 'Admission No या Registration No पहले से मौजूद है' });
  }

  const defaults = {
    status: 'Active',
    admission_status: 'Enrolled',
    doc_status: 'Pending',
    nationality: 'Indian',
    transport_mode: 'None',
  };
  const cols = ['school_id', ...STUDENT_FIELDS].map((f) => `\`${f}\``).join(', ');
  const vals = [
    req.schoolId,
    ...STUDENT_FIELDS.map((f) => {
      const v = clean(body[f]);
      return v === null && f in defaults ? defaults[f] : v;
    }),
  ];
  const [x] = await db.query(
    `INSERT INTO students (${cols}) VALUES (${vals.map(() => '?').join(', ')})`,
    vals
  );

  // Create initial enrollment & history under current session
  const [[sess]] = await db.query('SELECT id FROM academic_sessions WHERE school_id = ? AND is_current = 1 LIMIT 1', [req.schoolId]);
  if (sess) {
    await db.query(
      `INSERT IGNORE INTO student_enrollments (school_id, student_id, session_id, class_name, section, roll_no, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Enrolled')`,
      [req.schoolId, x.insertId, sess.id, text(body.class), clean(body.section) || 'A', text(body.roll_no)]
    );
  }
  await db.query(
    `INSERT INTO student_history (school_id, student_id, session_id, action_type, to_class, details, action_date, performed_by)
     VALUES (?, ?, ?, 'Admission', ?, ?, ?, ?)`,
    [
      req.schoolId,
      x.insertId,
      sess?.id || null,
      `${text(body.class)} ${clean(body.section) || ''}`.trim(),
      `Admission No: ${body.admission_no}`,
      clean(body.admission_date) || todayStr(),
      req.user?.name || 'Admin',
    ]
  );

  res.status(201).json({ id: x.insertId, admission_no: body.admission_no, registration_no: body.registration_no });
}));

router.put('/:id', wrap(async (req, res) => {
  const msg = validateStudent(req.body);
  if (msg) return res.status(400).json({ message: msg });
  if (text(req.body.admission_no)) {
    const [dup] = await db.query(
      'SELECT id FROM students WHERE school_id = ? AND admission_no = ? AND id <> ?',
      [req.schoolId, text(req.body.admission_no), req.params.id]
    );
    if (dup.length) return res.status(400).json({ message: 'यह Admission No किसी दूसरे student के पास है' });
  }
  const defaults = { status: 'Active', admission_status: 'Enrolled', doc_status: 'Pending', nationality: 'Indian', transport_mode: 'None' };
  await db.query(
    `UPDATE students SET ${STUDENT_FIELDS.map((f) => `\`${f}\` = ?`).join(', ')} WHERE id = ? AND school_id = ?`,
    [
      ...STUDENT_FIELDS.map((f) => {
        const v = clean(req.body[f]);
        return v === null && f in defaults ? defaults[f] : v;
      }),
      req.params.id,
      req.schoolId,
    ]
  );
  res.json({ message: 'Student अपडेट हो गया' });
}));

router.post('/:id/status', requireRole('admin', 'principal'), wrap(async (req, res) => {
  const { admission_status, status, withdrawal_date, withdrawal_reason, notes } = req.body;
  const [[stu]] = await db.query('SELECT id, `class`, section FROM students WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  if (!stu) return res.status(404).json({ message: 'Student नहीं मिला' });

  const newAdm = admission_status || 'Enrolled';
  const newStuStatus = status || (newAdm === 'Transferred' ? 'Transferred' : newAdm === 'Withdrawn' || newAdm === 'Rejected' ? 'Inactive' : 'Active');

  await db.query(
    `UPDATE students SET admission_status = ?, status = ?, withdrawal_date = ?, withdrawal_reason = ?, approved_by = ?, approved_at = NOW()
     WHERE id = ?`,
    [newAdm, newStuStatus, clean(withdrawal_date), clean(withdrawal_reason), req.user?.name || 'Admin', req.params.id]
  );

  await db.query(
    `INSERT INTO student_history (school_id, student_id, action_type, from_class, details, action_date, performed_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [req.schoolId, req.params.id, newAdm, `${stu.class} ${stu.section || ''}`.trim(), clean(withdrawal_reason) || clean(notes) || `Status changed to ${newAdm}`, clean(withdrawal_date) || todayStr(), req.user?.name || 'Admin']
  );

  res.json({ message: `Status "${newAdm}" अपडेट हो गया` });
}));

router.post('/:id/photo', withFolder('students'), upload.single('photo'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Photo file चुनें' });
  const photoUrl = `/uploads/students/${req.file.filename}`;
  await db.query('UPDATE students SET photo_url = ? WHERE id = ? AND school_id = ?', [photoUrl, req.params.id, req.schoolId]);
  res.json({ photo_url: photoUrl });
}));

router.get('/:id/documents', wrap(async (req, res) => {
  const [rows] = await db.query('SELECT * FROM student_documents WHERE student_id = ? ORDER BY id DESC', [req.params.id]);
  res.json(rows);
}));

router.post('/:id/documents', withFolder('documents'), upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Document file चुनें' });
  const docType = text(req.body.doc_type) || 'Other';
  const filePath = `/uploads/documents/${req.file.filename}`;
  const [x] = await db.query(
    `INSERT INTO student_documents (school_id, student_id, doc_type, file_name, file_path, mime_type, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?)`,
    [req.schoolId, req.params.id, docType, req.file.originalname, filePath, req.file.mimetype, clean(req.body.notes)]
  );
  await db.query("UPDATE students SET doc_status = 'Partial' WHERE id = ? AND doc_status = 'Pending'", [req.params.id]);
  res.status(201).json({ id: x.insertId, file_path: filePath });
}));

router.patch('/:id/documents/:docId', requireRole('admin', 'principal'), wrap(async (req, res) => {
  const st = ['Pending', 'Verified', 'Rejected'].includes(req.body.status) ? req.body.status : 'Verified';
  await db.query('UPDATE student_documents SET status = ? WHERE id = ? AND student_id = ?', [st, req.params.docId, req.params.id]);
  const [docs] = await db.query('SELECT status FROM student_documents WHERE student_id = ?', [req.params.id]);
  const allVerified = docs.length > 0 && docs.every((d) => d.status === 'Verified');
  const anyUploaded = docs.length > 0;
  await db.query('UPDATE students SET doc_status = ? WHERE id = ?', [allVerified ? 'Verified' : anyUploaded ? 'Partial' : 'Pending', req.params.id]);
  res.json({ message: 'Document status अपडेट हो गया' });
}));

router.delete('/:id/documents/:docId', wrap(async (req, res) => {
  await db.query('DELETE FROM student_documents WHERE id = ? AND student_id = ?', [req.params.docId, req.params.id]);
  res.json({ message: 'Document हटाया गया' });
}));

router.delete('/:id', requireRole('admin', 'principal'), wrap(async (req, res) => {
  await db.query('DELETE FROM students WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'Student हटा दिया गया' });
}));

module.exports = router;
