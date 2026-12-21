/**
 * Local password reset for development.
 *
 *   npm run reset-password -- <email> <new-password>
 *
 * Sets a new argon2id hash (minimum 10 characters) and signs the account out everywhere.
 */
import { eq } from 'drizzle-orm'
import { db, pool } from './index.js'
import { passwordResets, sessions, users } from './schema.js'
import { PASSWORD_MIN_LENGTH } from '@safar/shared'
import { hashPassword } from '../lib/password.js'

async function main() {
  const [emailArg, password] = process.argv.slice(2)
  if (!emailArg || !password) {
    console.error('Usage: npm run reset-password -- <email> <new-password>')
    process.exitCode = 1
    return
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    console.error(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
    process.exitCode = 1
    return
  }

  const email = emailArg.trim().toLowerCase()
  const found = await db.select().from(users).where(eq(users.email, email)).limit(1)
  const user = found[0]
  if (!user) {
    console.error(`No account with email ${email}.`)
    process.exitCode = 1
    return
  }

  const passwordHash = await hashPassword(password)
  await db.update(users).set({ passwordHash }).where(eq(users.id, user.id))
  await db.delete(sessions).where(eq(sessions.userId, user.id))
  await db.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.userId, user.id))
  console.log(`Password updated for ${email}. All sessions for this account were signed out.`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await pool.end()
  })
