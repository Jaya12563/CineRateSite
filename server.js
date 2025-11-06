// server.js
require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const path = require('path');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const pool = require('./db');

const app = express();
app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Simple session setup (in-memory) - OK for local dev only
app.use(session({
  secret: 'keyboard cat replace-me-with-secure-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 } // 1 day
}));

// serve static frontend
app.use(express.static(path.join(__dirname, 'public')));

/* --- Auth helpers --- */
function requireAuth(req, res, next) {
  if (req.session && req.session.userId) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

/* --- Auth endpoints --- */

// Register
app.post('/api/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

    // Basic validation
    if (username.length < 3) return res.status(400).json({ error: 'Username too short' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

    // Check existing
    const [exists] = await pool.query('SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1', [username, email || null]);
    if (exists.length) return res.status(400).json({ error: 'Username or email already taken' });

    const password_hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)', [username, email || null, password_hash]);
    const insertedId = result.insertId;

    // auto-login after register
    req.session.userId = insertedId;
    req.session.username = username;

    res.status(201).json({ id: insertedId, username });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Login
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

    const [rows] = await pool.query('SELECT id, username, password_hash FROM users WHERE username = ? LIMIT 1', [username]);
    if (!rows.length) return res.status(400).json({ error: 'Invalid credentials' });

    const user = rows[0];
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(400).json({ error: 'Invalid credentials' });

    // set session
    req.session.userId = user.id;
    req.session.username = user.username;

    res.json({ id: user.id, username: user.username });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Logout
app.post('/api/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: 'Failed to logout' });
    }
    res.json({ success: true });
  });
});

// Get current user
app.get('/api/me', (req, res) => {
  if (req.session && req.session.userId) {
    return res.json({ id: req.session.userId, username: req.session.username });
  }
  res.json(null);
});

/* --- Reviews endpoints --- */

// Get all reviews
// Protected: Get all reviews (only for logged-in users)
// Post a review (must be logged in)
app.post('/api/reviews', requireAuth, async (req, res) => {
  try {
    const { movie_name, rating, comment } = req.body;
    const userId = req.session.userId;

    if (!movie_name || !rating)
      return res.status(400).json({ error: 'Movie name and rating required' });

    const r = Number(rating);
    if (!Number.isInteger(r) || r < 1 || r > 5)
      return res.status(400).json({ error: 'Rating must be between 1 and 5' });

    const [result] = await pool.query(
      'INSERT INTO reviews (user_id, name, movie_name, rating, comment) VALUES (?, ?, ?, ?, ?)',
      [userId, req.session.username, movie_name.trim(), r, comment ? comment.trim() : null]
    );

    const insertedId = result.insertId;
    const [rows] = await pool.query('SELECT * FROM reviews WHERE id = ?', [insertedId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});



// Post a review (must be logged in)
app.get('/api/reviews', requireAuth, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT r.*, u.username
      FROM reviews r
      LEFT JOIN users u ON r.user_id = u.id
      ORDER BY r.created_at DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Database error' });
  }
});


const PORT = 3000;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
