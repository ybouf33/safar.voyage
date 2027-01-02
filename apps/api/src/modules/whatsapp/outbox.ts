import { randomUUID } from 'node:crypto'
import { and, asc, eq, lte } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { events, planItems, whatsappOutbox } from '../../db/schema.js'
import { sendWhatsappConfirmation, sendWhatsappMessage, whatsappReady } from './openwa.js'
import { partnerLocale } from './words.js'

type OutboxKind = 'test' | 'partner' | 'client'

const IDLE_POLL_MS = 3_000
const MAX_ATTEMPTS = 8
// After a failure the message waits longer each time. Only real tries count: while no phone is linked
// the queue stands still, and everything leaves one by one once it is.
const retryDelay = (attempt: number) => Math.min(60_000 * attempt, 10 * 60_000)

/**
 * Puts a message in line. It is sent by the single outbox worker, never right away.
 * Returns its id, or null when there is no number to write to.
 */
export async function enqueueWhatsapp(input: {
  toNumber: string
  message: string
  /** The photo of a service: the message goes out as its caption. */
  imageUrl?: string | null
  kind?: OutboxKind
  /** 'confirm' is a booking request: his answer, by its links or typed in the chat, counts for his open lines. */
  mode?: 'text' | 'confirm'
  planId?: string | null
  partnerId?: string | null
}): Promise<string | null> {
  const digits = input.toNumber.replace(/\D/g, '')
  if (digits.length < 8) return null
  const id = randomUUID()
  await db.insert(whatsappOutbox).values({
    id,
    toNumber: digits,
    message: input.message,
    imageUrl: input.imageUrl ?? null,
    kind: input.kind ?? 'partner',
    mode: input.mode ?? 'text',
    planId: input.planId ?? null,
    partnerId: input.partnerId ?? null,
  })
  return id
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
  const result = await db
    .update(whatsappOutbox)
    .set({ status: 'sending', attempts: next.attempts + 1 })
    .where(and(eq(whatsappOutbox.id, next.id), eq(whatsappOutbox.status, 'pending')))
  // mysql2 answers with [ResultSetHeader, fields]: count the row we actually won.
  const won = (Array.isArray(result) ? result[0] : result) as { affectedRows?: number } | undefined
  return won?.affectedRows ? { ...next, attempts: next.attempts + 1 } : null
}

type OutboxRow = NonNullable<Awaited<ReturnType<typeof claimNext>>>

/** The lines of a trip this partner is still asked about. */
const openLines = (row: OutboxRow) => and(eq(planItems.planId, row.planId!), eq(planItems.partnerId, row.partnerId!), eq(planItems.status, 'sent'))

/** What became of a message to the traveller, on the trail of his trip. */
async function trail(row: OutboxRow, type: 'whatsapp_sent' | 'whatsapp_failed', payload: Record<string, unknown>) {
  if (row.kind === 'client' && row.planId) await db.insert(events).values({ planId: row.planId, type, payload: { outboxId: row.id, ...payload } })
}

/** It has left. Nothing here may throw into the send: the message would go out twice. */
async function afterSend(row: OutboxRow, isRequest: boolean, messageId: string | null) {
  // His 24 hours start when he is asked, not when the message was put in line.
  if (isRequest) await db.update(planItems).set({ sentAt: new Date() }).where(openLines(row))
  await trail(row, 'whatsapp_sent', { messageId })
}

async function sendOne(row: OutboxRow) {
  const isRequest = row.mode === 'confirm' && row.planId !== null && row.partnerId !== null
  if (isRequest) {
    // It may have waited long: a booking that was answered, cancelled or ran out is not asked for any more.
    const [open] = await db.select({ id: planItems.id }).from(planItems).where(openLines(row)).limit(1)
    if (!open) {
      await db.update(whatsappOutbox).set({ status: 'failed', error: 'Not sent: this booking no longer waits for an answer.' }).where(eq(whatsappOutbox.id, row.id))
      return
    }
  }
  try {
    // Every send waits its turn in the one line of the platform, with a pause of 5 to 8 seconds.
    let externalId: string | null = null
    if (row.mode === 'confirm') {
      const sent = await sendWhatsappConfirmation({
        toNumber: row.toNumber,
        question: row.message,
        imageUrl: row.imageUrl,
        locale: row.partnerId ? await partnerLocale(row.partnerId) : undefined,
        planId: row.planId,
        partnerId: row.partnerId,
      })
      externalId = sent.message.externalId ?? null
    } else {
      const sent = await sendWhatsappMessage({ toNumber: row.toNumber, message: row.message, kind: row.kind, imageUrl: row.imageUrl })
      externalId = sent.externalId ?? null
    }
    await db
      .update(whatsappOutbox)
      .set({ status: 'sent', sentAt: new Date(), externalId, error: null })
      .where(eq(whatsappOutbox.id, row.id))
    await afterSend(row, isRequest, externalId).catch((error) => console.error('WhatsApp trail failed', error))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'WhatsApp send failed.'
    // The connection went away under it: that was no try of this message.
    const cut = !whatsappReady()
    const giveUp = !cut && row.attempts >= MAX_ATTEMPTS
    await db
      .update(whatsappOutbox)
      .set({
        status: giveUp ? 'failed' : 'pending',
        error: message,
        ...(cut ? { attempts: row.attempts - 1 } : { notBefore: new Date(Date.now() + retryDelay(row.attempts)) }),
      })
      .where(eq(whatsappOutbox.id, row.id))
    if (giveUp) await trail(row, 'whatsapp_failed', { error: message })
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
    let quietSince = 0
    while (running) {
      try {
        const ready = whatsappReady()
        if (!ready && Date.now() - quietSince > 60_000) {
          quietSince = Date.now()
          console.log('[whatsapp-outbox] standing still: no linked line')
        }
        const row = ready ? await claimNext() : null
        if (row) await sendOne(row)
        else await sleep(IDLE_POLL_MS)
      } catch (error) {
        log.error(error)
        await sleep(IDLE_POLL_MS)
      }
    }
  })()
}
