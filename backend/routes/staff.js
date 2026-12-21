const express = require('express');
const db = require('../db');
const { EMAIL, PHONE, DATE, PINCODE, todayStr, text, clean, wrap } = require('../utils/helpers');
const { upload, withFolder } = require('../utils/upload');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

const STAFF_FIELDS = [
  'name', 'email', 'phone', 'subject', 'qualification', 'joining_date',
  'employee_id', 'category', 'gender', 'dob', 'department', 'designation', 'specialization',
  'class_teacher_of', 'assigned_classes', 'assigned_subjects', 'experience_years', 'salary',
  'employment_type', 'status', 'alt_phone', 'emergency_contact', 'address', 'city', 'pincode',
  'bank_name', 'account_no', 'ifsc_code', 'pan_no', 'resignation_date', 'termination_reason',
];

const BANK_FIELDS = ['bank_name', 'account_no', 'ifsc_code', 'pan_no', 'salary'];
const SELF_PROFILE_FIELDS = ['name', 'phone', 'alt_phone', 'emergency_contact', 'address', 'city', 'pincode'];

function canViewRestricted(role) {
  return ['admin', 'accountant'].includes(role);
}

function sanitizeStaff(row, role) {
  if (canViewRestricted(role)) return row;
  const copy = { ...row };
  for (const f of BANK_FIELDS) delete copy[f];
  return copy;
}

function validateTeacher(b) {
  if (!text(b.name)) return 'नाम ज़रूरी है';
  if (text(b.name).length < 2 || text(b.name).length > 100) return 'नाम 2 से 100 अक्षर का होना चाहिए';
  if (text(b.email) && !EMAIL.test(text(b.email))) return 'Email सही नहीं है';
  if (text(b.phone) && !PHONE.test(text(b.phone))) return 'Phone 10 अंकों का होना चाहिए';
  if (text(b.alt_phone) && !PHONE.test(text(b.alt_phone))) return 'Alternate phone 10 अंकों का होना चाहिए';
  if (text(b.dob) && (!DATE.test(b.dob) || b.dob > todayStr())) return 'जन्म तिथि सही नहीं है';
  if (text(b.joining_date) && !DATE.test(b.joining_date)) return 'Joining की तारीख सही नहीं है';
  if (text(b.gender) && !['Male', 'Female', 'Other'].includes(b.gender)) return 'Gender सही नहीं है';
  if (text(b.employment_type) && !['Permanent', 'Contract', 'Part-Time'].includes(b.employment_type)) {
    return 'Employment type सही नहीं है';
  }
  if (text(b.status) && !['Active', 'On Leave', 'Resigned', 'Terminated'].includes(b.status)) return 'Status सही नहीं है';
  if (text(b.experience_years) && (Number(b.experience_years) < 0 || Number(b.experience_years) > 60)) {
    return 'Experience सही लिखें';
  }
  if (text(b.salary) && Number(b.salary) < 0) return 'Salary 0 या उससे ज़्यादा होनी चाहिए';
  if (text(b.pincode) && !PINCODE.test(text(b.pincode))) return 'Pincode सही नहीं है';
  return null;
}

async function nextEmpId(schoolId) {
  const year = new Date().getFullYear();
  const [[row]] = await db.query('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM teachers WHERE school_id = ?', [schoolId]);
  return `EMP-${year}-${String(row.nextId).padStart(3, '0')}`;
}

router.get('/next-id', wrap(async (req, res) => {
  res.json({ employee_id: await nextEmpId(req.schoolId) });
}));

router.get('/', wrap(async (req, res) => {
  const q = `%${req.query.search || ''}%`;
  const searchCols = ['name', 'email', 'subject', 'employee_id', 'department', 'category', 'designation'];
  const conditions = [
    'school_id = ?',
    `(${searchCols.map((c) => `COALESCE(\`${c}\`, '') LIKE ?`).join(' OR ')})`,
  ];
  const params = [req.schoolId, ...searchCols.map(() => q)];
  for (const col of ['status', 'employment_type', 'category']) {
    if (req.query[col]) {
      conditions.push(`COALESCE(\`${col}\`, '') = ?`);
      params.push(req.query[col]);
    }
  }
  const [rows] = await db.query(`SELECT * FROM teachers WHERE ${conditions.join(' AND ')} ORDER BY id DESC`, params);
  res.json(rows.map((r) => sanitizeStaff(r, req.user?.role)));
}));

router.get('/:id', wrap(async (req, res) => {
  const [rows] = await db.query('SELECT * FROM teachers WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  if (!rows[0]) return res.status(404).json({ message: 'Staff member नहीं मिला' });
  const [documents] = await db.query('SELECT * FROM staff_documents WHERE teacher_id = ? ORDER BY id DESC', [req.params.id]);
  const [subjectAssignments] = await db.query(
    `SELECT cs.class_name, cs.section, sub.name AS subject_name
     FROM class_subjects cs JOIN subjects sub ON sub.id = cs.subject_id
     WHERE cs.teacher_id = ?`,
    [req.params.id]
  );
  res.json({ ...sanitizeStaff(rows[0], req.user?.role), documents, subjectAssignments });
}));

router.post('/', wrap(async (req, res) => {
  const msg = validateTeacher(req.body);
  if (msg) return res.status(400).json({ message: msg });
  const body = { ...req.body };
  if (!text(body.employee_id)) body.employee_id = await nextEmpId(req.schoolId);

  const defaults = { category: 'Teacher', employment_type: 'Permanent', status: 'Active' };
  const cols = ['school_id', ...STAFF_FIELDS].map((f) => `\`${f}\``).join(', ');
  const vals = [
    req.schoolId,
    ...STAFF_FIELDS.map((f) => {
      const v = clean(body[f]);
      return v === null && f in defaults ? defaults[f] : v;
    }),
  ];
  const [x] = await db.query(`INSERT INTO teachers (${cols}) VALUES (${vals.map(() => '?').join(', ')})`, vals);
  res.status(201).json({ id: x.insertId, employee_id: body.employee_id });
}));

router.put('/:id', wrap(async (req, res) => {
  const msg = validateTeacher(req.body);
  if (msg) return res.status(400).json({ message: msg });
  const defaults = { category: 'Teacher', employment_type: 'Permanent', status: 'Active' };
  const allowedFields = canViewRestricted(req.user?.role)
    ? STAFF_FIELDS
    : req.user?.role === 'staff'
      ? SELF_PROFILE_FIELDS
      : STAFF_FIELDS.filter((f) => !BANK_FIELDS.includes(f));

  await db.query(
    `UPDATE teachers SET ${allowedFields.map((f) => `\`${f}\` = ?`).join(', ')} WHERE id = ? AND school_id = ?`,
    [
      ...allowedFields.map((f) => {
        const v = clean(req.body[f]);
        return v === null && f in defaults ? defaults[f] : v;
      }),
      req.params.id,
      req.schoolId,
    ]
  );
  res.json({ message: 'Staff रिकॉर्ड अपडेट हो गया' });
}));

router.post('/:id/resign', requireRole('admin', 'principal'), wrap(async (req, res) => {
  const { status, resignation_date, termination_reason } = req.body;
  const st = ['Resigned', 'Terminated', 'Active', 'On Leave'].includes(status) ? status : 'Resigned';
  await db.query(
    'UPDATE teachers SET status = ?, resignation_date = ?, termination_reason = ? WHERE id = ? AND school_id = ?',
    [st, clean(resignation_date) || todayStr(), clean(termination_reason), req.params.id, req.schoolId]
  );
  res.json({ message: `Employee status "${st}" सेव हो गया` });
}));

router.post('/:id/photo', withFolder('staff'), upload.single('photo'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Photo file चुनें' });
  const photoUrl = `/uploads/staff/${req.file.filename}`;
  await db.query('UPDATE teachers SET photo_url = ? WHERE id = ? AND school_id = ?', [photoUrl, req.params.id, req.schoolId]);
  res.json({ photo_url: photoUrl });
}));

router.post('/:id/documents', withFolder('staff-docs'), upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Document file चुनें' });
  const filePath = `/uploads/staff-docs/${req.file.filename}`;
  const [x] = await db.query(
    'INSERT INTO staff_documents (school_id, teacher_id, doc_type, file_name, file_path, mime_type) VALUES (?, ?, ?, ?, ?, ?)',
    [req.schoolId, req.params.id, text(req.body.doc_type) || 'Other', req.file.originalname, filePath, req.file.mimetype]
  );
  res.status(201).json({ id: x.insertId, file_path: filePath });
}));

router.delete('/:id/documents/:docId', wrap(async (req, res) => {
  await db.query('DELETE FROM staff_documents WHERE id = ? AND teacher_id = ?', [req.params.docId, req.params.id]);
  res.json({ message: 'Document हटाया गया' });
}));

router.delete('/:id', requireRole('admin', 'principal'), wrap(async (req, res) => {
  await db.query('DELETE FROM teachers WHERE id = ? AND school_id = ?', [req.params.id, req.schoolId]);
  res.json({ message: 'हटा दिया गया' });
}));

module.exports = router;
