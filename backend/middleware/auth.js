const jwt = require('jsonwebtoken');

const SUPPORTED_ROLES = new Set(['admin', 'principal', 'teacher', 'accountant', 'staff', 'student', 'parent']);

function isSupportedRole(role) {
  return typeof role === 'string' && SUPPORTED_ROLES.has(role);
}

function authenticate(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!isSupportedRole(decoded.role)) {
      return res.status(401).json({ message: 'पहले login करें' });
    }

    req.admin = decoded;
    req.user = {
      id: decoded.id,
      name: decoded.name || 'Admin',
      email: decoded.email,
      role: decoded.role,
      school_id: decoded.school_id || 1,
      linked_entity_id: decoded.linked_entity_id || null,
    };
    req.schoolId = req.user.school_id;
    next();
  } catch {
    res.status(401).json({ message: 'पहले login करें' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    const role = req.user?.role;
    if (!isSupportedRole(role)) {
      return res.status(401).json({ message: 'पहले login करें' });
    }
    if (role === 'admin' || roles.includes(role)) return next();
    return res.status(403).json({ message: 'इस कार्य की अनुमति नहीं है (Insufficient permissions)' });
  };
}

module.exports = { authenticate, requireRole, isSupportedRole };
