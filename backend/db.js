const mysql = require('mysql2/promise');
require('dotenv').config();

const u = new URL(process.env.DATABASE_URL);

const pool = mysql.createPool({
  host: u.hostname,
  port: Number(u.port || 3306),
  user: decodeURIComponent(u.username),
  password: decodeURIComponent(u.password),
  database: u.pathname.slice(1),
  ssl: u.hostname === 'localhost' || u.hostname === '127.0.0.1'
  ? undefined
  : { rejectUnauthorized: false },
  waitForConnections: true,
  dateStrings: true,
  connectionLimit: 10,
  connectTimeout: 30000
});

module.exports = pool;