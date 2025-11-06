// db.js
require('dotenv').config();
const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host: '127.0.0.1',      // or 'localhost'
  user: 'root',           // your MySQL username
  password: 'root',
  database: 'reviews_db', // your database name
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4'
});

module.exports = pool;
