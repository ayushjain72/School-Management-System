const assert = require('node:assert/strict');
const test = require('node:test');
const { authorizeApiRoute } = require('./authorization');

function response() {
  return {
    statusCode: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json() {},
  };
}

function request(role, method, path, extra = {}) {
  return {
    user: { role, linked_entity_id: extra.linkedEntityId },
    method,
    path,
    query: extra.query || {},
    body: extra.body || {},
  };
}

function makeDb({
  assigned = false,
  assignedSubject = false,
  examClass = '5A',
  studentClass = '5A',
  teacherExists = true,
} = {}) {
  return {
    async query(sql, params) {
      if (sql.includes('SELECT id FROM teachers')) return teacherExists && params[0] ? [[{ id: params[0] }]] : [[]];
      if (sql.includes('FROM class_subjects WHERE teacher_id')) return [assignedSubject ? [{ assigned: 1 }] : []];
      if (sql.includes('FROM classes WHERE class_name')) return [assigned ? [{ assigned: 1 }] : []];
      if (sql.includes('FROM exams WHERE id')) return [[{ class: examClass }]];
      if (sql.includes('FROM students WHERE `class`')) {
        return [params[1].filter((id) => String(id) === '21').map((id) => ({ id }))];
      }
      if (sql.includes('SELECT id, `class` FROM students')) {
        return [params[0].filter((id) => String(id) === '21').map((id) => ({ id, class: studentClass }))];
      }
      return [[]];
    },
  };
}

async function run(db, req) {
  const res = response();
  let nextCalled = false;
  await authorizeApiRoute(db)(req, res, () => {
    nextCalled = true;
  });
  return { res, nextCalled };
}

test('Admin bypasses route policies', async () => {
  const { nextCalled } = await run(makeDb(), request('admin', 'POST', '/fees/1/pay'));
  assert.equal(nextCalled, true);
});

test('accountants can read finance but cannot write or access operational routes', async () => {
  assert.equal((await run(makeDb(), request('accountant', 'GET', '/fees'))).nextCalled, true);
  assert.equal((await run(makeDb(), request('accountant', 'POST', '/fees'))).res.statusCode, 403);
  assert.equal((await run(makeDb(), request('accountant', 'POST', '/fees/1/pay'))).res.statusCode, 403);
});

test('principals cannot access finance, finance-bearing dashboard, school settings writes, or sensitive HR actions', async () => {
  assert.equal((await run(makeDb(), request('principal', 'GET', '/fees'))).res.statusCode, 403);
  assert.equal((await run(makeDb(), request('principal', 'GET', '/dashboard'))).res.statusCode, 403);
  assert.equal((await run(makeDb(), request('principal', 'PUT', '/school'))).res.statusCode, 403);
  assert.equal((await run(makeDb(), request('principal', 'POST', '/teachers/7/resign'))).res.statusCode, 403);
  assert.equal((await run(makeDb(), request('principal', 'DELETE', '/teachers/7'))).res.statusCode, 403);
  assert.equal((await run(makeDb(), request('principal', 'GET', '/classes'))).nextCalled, true);
});

test('staff are limited to linked own-profile and staff attendance/leave routes', async () => {
  assert.equal((await run(makeDb(), request('staff', 'GET', '/teachers/7', { linkedEntityId: 7 }))).nextCalled, true);
  assert.equal((await run(makeDb(), request('staff', 'GET', '/teachers/8', { linkedEntityId: 7 }))).res.statusCode, 403);
  assert.equal((await run(makeDb(), request('staff', 'GET', '/students'))).res.statusCode, 403);
  assert.equal((await run(makeDb(), request('staff', 'GET', '/attendance/leaves', { linkedEntityId: 7 }))).nextCalled, true);
  assert.equal((await run(makeDb(), request('staff', 'GET', '/attendance/staff'))).res.statusCode, 403);
});

test('students can only read their linked student record; parents receive no generic access', async () => {
  assert.equal((await run(makeDb(), request('student', 'GET', '/students/12', { linkedEntityId: 12 }))).nextCalled, true);
  assert.equal((await run(makeDb(), request('student', 'GET', '/students/13', { linkedEntityId: 12 }))).res.statusCode, 403);
  assert.equal((await run(makeDb(), request('student', 'GET', '/exams/report-card/12', { linkedEntityId: 12 }))).nextCalled, true);
  assert.equal((await run(makeDb(), request('student', 'GET', '/exams/report-card/13', { linkedEntityId: 12 }))).res.statusCode, 403);
  assert.equal((await run(makeDb(), request('parent', 'GET', '/students/12', { linkedEntityId: 12 }))).res.statusCode, 403);
});

test('teachers need a linked entity and an existing class assignment', async () => {
  assert.equal((await run(makeDb(), request('teacher', 'GET', '/subjects', {
    linkedEntityId: 3,
  }))).res.statusCode, 403);
  assert.equal((await run(makeDb({ assignedSubject: true }), request('teacher', 'GET', '/subjects', {
    linkedEntityId: 3,
  }))).nextCalled, true);
  assert.equal((await run(makeDb({ assigned: true }), request('teacher', 'GET', '/exams', {
    linkedEntityId: 3,
    query: { class: '5A' },
  }))).nextCalled, true);
  assert.equal((await run(makeDb(), request('teacher', 'GET', '/exams', {
    linkedEntityId: 3,
    query: { class: '5A' },
  }))).res.statusCode, 403);
  assert.equal((await run(makeDb({ assigned: true }), request('teacher', 'GET', '/exams', {
    query: { class: '5A' },
  }))).res.statusCode, 403);
  assert.equal((await run(makeDb({ assigned: true, teacherExists: false }), request('teacher', 'GET', '/exams', {
    linkedEntityId: 3,
    query: { class: '5A' },
  }))).res.statusCode, 403);
});

test('teacher exam marking is limited to assigned class students', async () => {
  const { nextCalled } = await run(makeDb({ assigned: true }), request('teacher', 'POST', '/exams/4/marks', {
    linkedEntityId: 3,
    body: { records: [{ student_id: 21, marks_obtained: 80 }] },
  }));
  assert.equal(nextCalled, true);
  const denied = await run(makeDb({ assigned: true }), request('teacher', 'POST', '/exams/4/marks', {
    linkedEntityId: 3,
    body: { records: [{ student_id: 999, marks_obtained: 80 }] },
  }));
  assert.equal(denied.res.statusCode, 403);
});

test('teacher attendance is class-scoped and rejects unassigned students', async () => {
  assert.equal((await run(makeDb({ assigned: true }), request('teacher', 'GET', '/attendance', {
    linkedEntityId: 3,
    query: { class: '5A' },
  }))).nextCalled, true);
  const { nextCalled } = await run(makeDb({ assigned: true }), request('teacher', 'POST', '/attendance', {
    linkedEntityId: 3,
    body: { records: [{ student_id: 21, status: 'Present' }] },
  }));
  assert.equal(nextCalled, true);
  const denied = await run(makeDb({ assigned: true }), request('teacher', 'POST', '/attendance', {
    linkedEntityId: 3,
    body: { records: [{ student_id: 999, status: 'Present' }] },
  }));
  assert.equal(denied.res.statusCode, 403);
});
