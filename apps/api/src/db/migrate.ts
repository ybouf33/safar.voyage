import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/mysql2'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import { pool } from './index.js'

const db = drizzle(pool, { mode: 'default' })
const folder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'migrations')

await migrate(db, { migrationsFolder: folder })
await pool.end()
console.log('Migrations applied.')
