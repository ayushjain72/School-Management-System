const assert = require('node:assert/strict');
const test = require('node:test');
const jwt = require('jsonwebtoken');
const { authenticate, requireRole, isSupportedRole } = require('./auth');

const originalJwtSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = 'auth-middleware-test-secret';

test.after(() => {
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function makeRequest(payload) {
  return {
    headers: {
      authorization: `Bearer ${jwt.sign(payload, process.env.JWT_SECRET)}`,
    },
  };
}

test('only application roles are supported', () => {
  for (const role of ['admin', 'principal', 'teacher', 'accountant', 'staff', 'student', 'parent']) {
    assert.equal(isSupportedRole(role), true);
  }
  assert.equal(isSupportedRole(undefined), false);
  assert.equal(isSupportedRole('unknown'), false);
});

test('authenticate rejects tokens with missing or unknown roles', () => {
  for (const payload of [{ id: 1 }, { id: 1, role: 'unknown' }]) {
    const response = createResponse();
    let nextCalled = false;

    authenticate(makeRequest(payload), response, () => {
      nextCalled = true;
    });

    assert.equal(response.statusCode, 401);
    assert.equal(nextCalled, false);
  }
});

test('authenticate preserves a supported role from the token', () => {
  const req = makeRequest({ id: 1, role: 'principal' });
  let nextCalled = false;

  authenticate(req, createResponse(), () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.user.role, 'principal');
});

test('requireRole gives Admin access and does not infer a missing role', () => {
  let nextCalled = false;
  requireRole('principal')({ user: { role: 'admin' } }, createResponse(), () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);

  const response = createResponse();
  requireRole('principal')({}, response, () => {
    nextCalled = true;
  });
  assert.equal(response.statusCode, 401);
});
