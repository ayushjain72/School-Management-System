function isFinanceRead(req) {
  const path = req.path;
  return req.method === 'GET' && (
    path === '/fee-structures' ||
    path === '/fees' ||
    /^\/fees\/\d+$/.test(path) ||
    path === '/expenses'
  );
}

function isStaffSelfProfile(req) {
  return /^\/teachers\/\d+$/.test(req.path) && ['GET', 'PUT'].includes(req.method);
}

function isStudentSelfRecord(req) {
  return req.method === 'GET' && /^\/students\/\d+(?:\/documents)?$/.test(req.path);
}

function isStudentSelfReportCard(req) {
  return req.method === 'GET' && /^\/exams\/report-card\/\d+$/.test(req.path);
}

function assignedClassQuery() {
  return `SELECT 1 AS assigned FROM classes WHERE class_name = ? AND class_teacher_id = ?
    UNION SELECT 1 AS assigned FROM sections WHERE class_name = ? AND class_teacher_id = ?
    UNION SELECT 1 AS assigned FROM class_subjects WHERE class_name = ? AND teacher_id = ?
    UNION SELECT 1 AS assigned FROM timetable WHERE \`class\` = ? AND teacher_id = ? LIMIT 1`;
}

async function teacherHasClass(db, teacherId, className) {
  if (!teacherId || !className) return false;
  const [rows] = await db.query(assignedClassQuery(), [
    className, teacherId,
    className, teacherId,
    className, teacherId,
    className, teacherId,
  ]);
  return rows.length > 0;
}

function authorizeApiRoute(db) {
  return async (req, res, next) => {
    const role = req.user?.role;
    const deny = () => res.status(403).json({ message: 'इस कार्य की अनुमति नहीं है (Insufficient permissions)' });

    if (role === 'admin') return next();

    if (role === 'principal') {
      if (
        /^\/(?:fee-structures|fees|expenses)(?:\/|$)/.test(req.path) ||
        req.path === '/dashboard' ||
        (req.path === '/school' && req.method !== 'GET') ||
        (
          /^\/teachers(?:\/|$)/.test(req.path) &&
          !(req.path === '/teachers' && req.method === 'GET')
        )
      ) return deny();
      return next();
    }

    if (role === 'accountant') {
      return isFinanceRead(req) ? next() : deny();
    }

    if (role === 'staff') {
      if (!req.user.linked_entity_id) return deny();
      const [teachers] = await db.query('SELECT id FROM teachers WHERE id = ?', [req.user.linked_entity_id]);
      if (!teachers[0]) return deny();
      if ((isStaffSelfProfile(req) &&
        String(req.path.split('/')[2]) === String(req.user.linked_entity_id)) || (
        req.path === '/attendance/staff' && ['GET', 'POST'].includes(req.method)
      ) || (
        req.path === '/attendance/leaves' && ['GET', 'POST'].includes(req.method)
      )) return next();
      return deny();
    }

    if (role === 'student') {
      if (
        (
          isStudentSelfRecord(req) &&
          String(req.path.split('/')[2]) === String(req.user.linked_entity_id)
        ) ||
        (
          isStudentSelfReportCard(req) &&
          String(req.path.split('/')[3]) === String(req.user.linked_entity_id)
        )
      ) return next();
      return deny();
    }

    if (role !== 'teacher') return deny();

    const teacherId = req.user.linked_entity_id;
    if (!teacherId) return deny();
    const [teachers] = await db.query('SELECT id FROM teachers WHERE id = ?', [teacherId]);
    if (!teachers[0]) return deny();

    if (req.method === 'GET' && req.path === '/subjects') {
      const [assignments] = await db.query(
        'SELECT 1 FROM class_subjects WHERE teacher_id = ? LIMIT 1',
        [teacherId]
      );
      return assignments.length ? next() : deny();
    }

    const classScoped = (
      req.method === 'GET' && (
        req.path === '/classes' ||
        req.path === '/sections' ||
        req.path === '/class-subjects' ||
        req.path === '/exams' ||
        req.path === '/timetable' ||
        req.path === '/attendance' ||
        req.path === '/attendance/report'
      )
    );
    if (classScoped) {
      const className = req.query.class_name || req.query.class;
      if (await teacherHasClass(db, teacherId, className)) return next();
      return deny();
    }

    const classPath = req.method === 'GET' && /^\/classes\/[^/]+\/students$/.test(req.path);
    if (classPath) {
      const className = req.path.split('/')[2];
      if (await teacherHasClass(db, teacherId, className)) return next();
      return deny();
    }

    const examPath = /^\/exams\/\d+\/marks$/.test(req.path) &&
      ['GET', 'POST'].includes(req.method);
    if (examPath) {
      const [rows] = await db.query('SELECT `class` FROM exams WHERE id = ?', [req.path.split('/')[2]]);
      if (!rows[0] || !(await teacherHasClass(db, teacherId, rows[0].class))) return deny();
      if (req.method === 'POST') {
        const records = req.body?.records;
        if (!Array.isArray(records) || records.length === 0 || records.some((record) => !record || !record.student_id)) {
          return deny();
        }
        const [students] = await db.query(
          'SELECT id FROM students WHERE `class` = ? AND id IN (?)',
          [rows[0].class, records.map((record) => record.student_id)]
        );
        if (students.length !== new Set(records.map((record) => String(record.student_id))).size) return deny();
      }
      return next();
    }

    if (req.method === 'GET' && /^\/exams\/report-card\/\d+$/.test(req.path)) {
      const studentId = req.path.split('/')[3];
      const [rows] = await db.query('SELECT `class` FROM students WHERE id = ?', [studentId]);
      if (rows[0] && await teacherHasClass(db, teacherId, rows[0].class)) return next();
      return deny();
    }

    if (req.method === 'POST' && req.path === '/attendance') {
      const records = req.body?.records;
      if (!Array.isArray(records) || records.length === 0 || records.some((record) => !record || !record.student_id)) {
        return deny();
      }
      const [students] = await db.query(
        'SELECT id, `class` FROM students WHERE id IN (?)',
        [records.map((record) => record.student_id)]
      );
      if (students.length !== new Set(records.map((record) => String(record.student_id))).size) return deny();
      for (const student of students) {
        if (!(await teacherHasClass(db, teacherId, student.class))) return deny();
      }
      return next();
    }

    return deny();
  };
}

module.exports = { authorizeApiRoute, teacherHasClass };
