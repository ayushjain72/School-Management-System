const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.admin = decoded;
    req.user = {
      id: decoded.id,
      name: decoded.name || 'Admin',
      email: decoded.email,
      role: decoded.role || 'admin',
      school_id: decoded.school_id || 1,
    };
    req.schoolId = req.user.school_id;
    next();
  } catch {
    res.status(401).json({ message: 'पहले login करें' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    const role = req.user?.role || 'admin';
    if (role === 'admin' || roles.includes(role)) return next();
    return res.status(403).json({ message: 'इस कार्य की अनुमति नहीं है (Insufficient permissions)' });
  };
}

module.exports = { authenticate, requireRole };
