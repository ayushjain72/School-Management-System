const { ensureSchema } = require('../migrate');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\d{10}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PINCODE = /^\d{4,10}$/;

const todayStr = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const text = (v) => String(v ?? '').trim();
const clean = (v) => {
  if (typeof v === 'string') v = v.trim();
  return v === undefined || v === '' ? null : v;
};

const wrap = (fn) => async (req, res) => {
  try {
    await ensureSchema();
    await fn(req, res);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ message: 'यह entry पहले से मौजूद है (Duplicate record)' });
    }
    if (e.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({ message: 'संदर्भित record नहीं मिला' });
    }
    console.error(e);
    res.status(500).json({ message: e.message });
  }
};

module.exports = { EMAIL, PHONE, DATE, PINCODE, todayStr, text, clean, wrap };
