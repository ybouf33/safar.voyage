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

export const db = drizzle(pool, { schema, mode: 'default' })
