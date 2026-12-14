const bcrypt = require('bcryptjs');
const db = require('./db');

(async () => {
  const hash = await bcrypt.hash('admin123', 10);
  await db.query(
    'INSERT INTO admins (name, email, password) VALUES (?, ?, ?)',
    ['Admin', 'admin@school.com', hash]
  );
  console.log('Admin बन गया: admin@school.com / admin123');
  process.exit();
})();