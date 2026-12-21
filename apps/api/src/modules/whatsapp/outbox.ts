import { and, asc, eq, lte } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { whatsappOutbox } from '../../db/schema.js'
import { sendWhatsappConfirmation, sendWhatsappMessage } from './openwa.js'

type OutboxKind = 'test' | 'partner' | 'client'

const IDLE_POLL_MS = 3_000
const MAX_ATTEMPTS = 8
// After a failure (WhatsApp not linked, phone offline) the message waits longer each time.
const retryDelay = (attempt: number) => Math.min(60_000 * attempt, 10 * 60_000)

/** Puts a message in line. It is sent by the single outbox worker, never right away. */
export async function enqueueWhatsapp(input: {
  toNumber: string
  message: string
  kind?: OutboxKind
  /** 'confirm' adds a Confirm / Decline poll; a partner's answer then accepts or declines their lines. */
  mode?: 'text' | 'confirm'
  planId?: string | null
  partnerId?: string | null
}): Promise<void> {
  const digits = input.toNumber.replace(/\D/g, '')
  if (digits.length < 8) return
  await db.insert(whatsappOutbox).values({
    toNumber: digits,
    message: input.message,
    kind: input.kind ?? 'partner',
    mode: input.mode ?? 'text',
    planId: input.planId ?? null,
    partnerId: input.partnerId ?? null,
  })
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
let running = false

/** Takes the oldest message that is due and marks it as being sent; null when none is due. */
async function claimNext() {
  const [next] = await db
    .select()
    .from(whatsappOutbox)
    .where(and(eq(whatsappOutbox.status, 'pending'), lte(whatsappOutbox.notBefore, new Date())))
    .orderBy(asc(whatsappOutbox.createdAt))
    .limit(1)
  if (!next) return null
  // Only one claim can win, even if a second API process ever runs the worker too.
  const [result] = await db
    .update(whatsappOutbox)
    .set({ status: 'sending', attempts: next.attempts + 1 })
    .where(and(eq(whatsappOutbox.id, next.id), eq(whatsappOutbox.status, 'pending')))
  return (result as { affectedRows?: number }).affectedRows ? { ...next, attempts: next.attempts + 1 } : null
}

async function sendOne(row: NonNullable<Awaited<ReturnType<typeof claimNext>>>) {
  try {
    // sendWhatsappMessage waits its turn in the shared 8–10 s gap with every other send.
    let externalId: string | null = null
    if (row.mode === 'confirm') {
      const sent = await sendWhatsappConfirmation({
        toNumber: row.toNumber,
        question: row.message,
        pollName: 'Confirmez-vous cette réservation ?',
        planId: row.planId,
        partnerId: row.partnerId,
      })
      externalId = sent.message.externalId ?? null
    } else {
      const sent = await sendWhatsappMessage({ toNumber: row.toNumber, message: row.message, kind: row.kind })
      externalId = sent.externalId ?? null
    }
    await db
      .update(whatsappOutbox)
      .set({ status: 'sent', sentAt: new Date(), externalId, error: null })
      .where(eq(whatsappOutbox.id, row.id))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'WhatsApp send failed.'
    const giveUp = row.attempts >= MAX_ATTEMPTS
    await db
      .update(whatsappOutbox)
      .set({
        status: giveUp ? 'failed' : 'pending',
        error: message,
        notBefore: new Date(Date.now() + retryDelay(row.attempts)),
      })
      .where(eq(whatsappOutbox.id, row.id))
  }
}

/**
 * The one worker: sends queued messages one after another, oldest first. Messages left
 * "sending" by a crash or restart go back in line, so nothing is lost or sent twice at once.
 */
export function startWhatsappOutbox(log: { error: (error: unknown) => void } = console): void {
  if (running) return
  running = true
  void (async () => {
    try {
      await db.update(whatsappOutbox).set({ status: 'pending' }).where(eq(whatsappOutbox.status, 'sending'))
    } catch (error) {
      log.error(error)
    }
    while (running) {
      try {
        const row = await claimNext()
        if (row) await sendOne(row)
        else await sleep(IDLE_POLL_MS)
      } catch (error) {
        log.error(error)
        await sleep(IDLE_POLL_MS)
      }
    }
  })()
}
