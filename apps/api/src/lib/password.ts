import argon2 from 'argon2'
import { randomToken } from './crypto.js'

/** Passwords are hashed with argon2id. Hashes are never logged or returned. */
export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, { type: argon2.argon2id })
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password)
  } catch {
    // Malformed or legacy hash: treat as a failed sign-in rather than an error.
    return false
  }
}

let dummyHash: Promise<string> | null = null

/**
 * A real argon2id hash of a random string. Sign-in verifies against it when the email
 * is unknown so the response time does not reveal whether an account exists.
 */
export function getDummyHash(): Promise<string> {
  dummyHash ??= hashPassword(randomToken(16))
  return dummyHash
}
