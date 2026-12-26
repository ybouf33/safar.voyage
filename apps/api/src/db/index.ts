import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import { env } from '../env.js'
import * as schema from './schema.js'

const url = new URL(env.DATABASE_URL)

export const pool = mysql.createPool({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: url.pathname.replace(/^\//, ''),
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  // Keep TIMESTAMP columns in UTC so drizzle's date mapping is timezone-safe.
  timezone: 'Z',
})

// MySQL compares TIMESTAMP columns in the session timezone, so pin it to UTC: a JS Date
// is sent as UTC wall time and would otherwise be read as local time (an hour off here).
pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'")
})

export const db = drizzle(pool, { schema, mode: 'default' })
