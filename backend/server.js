require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const db = require('./db');
const { ensureSchema } = require('./migrate');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/api', require('./api'));

app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// Multer / error handler
app.use((err, req, res, next) => {
  if (err) {
    return res.status(400).json({ message: err.message || 'Upload error' });
  }
  next();
});

const port = process.env.PORT || 5000;
ensureSchema()
  .then(() => {
    app.listen(port, () => console.log(`Server running on port ${port}`));
  })
  .catch((err) => {
    console.error('Failed to initialize schema:', err.message);
    app.listen(port, () => console.log(`Server running on port ${port} (schema check pending)`));
  });
