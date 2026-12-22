/**
 * Creates an admin account, or promotes an existing account to admin.
 *
 *   npm run create-admin -- <email> <password> [name]
 *
 * The password is chosen at the moment of creation and never written to the repo. Re-running it
 * for the same email sets a new password and signs every existing session out.
 */
import { eq } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { PASSWORD_MIN_LENGTH } from '@safar/shared'
import { db, pool } from './index.js'
import { sessions, users } from './schema.js'
import { hashPassword } from '../lib/password.js'

async function main() {
  const [emailArg, password, nameArg] = process.argv.slice(2)
  if (!emailArg || !password) {
    console.error('Usage: npm run create-admin -- <email> <password> [name]')
    process.exitCode = 1
    return
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    console.error(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
    process.exitCode = 1
    return
  }

  const email = emailArg.trim().toLowerCase()
  const name = (nameArg ?? 'Safar admin').trim()
  const passwordHash = await hashPassword(password)

  const found = await db.select().from(users).where(eq(users.email, email)).limit(1)
  const existing = found[0]

  if (existing) {
    await db.update(users).set({ role: 'admin', passwordHash, name, active: true }).where(eq(users.id, existing.id))
    await db.delete(sessions).where(eq(sessions.userId, existing.id))
    console.log(`Promoted ${email} to admin and set the new password. Every session was signed out.`)
    return
  }

  await db.insert(users).values({ id: randomUUID(), email, name, role: 'admin', passwordHash })
  console.log(`Created admin ${email}. Sign in at /login/admin with the password you just set.`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await pool.end()
  })
