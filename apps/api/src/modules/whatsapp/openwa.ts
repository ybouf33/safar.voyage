import path from 'node:path'
import fs from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { and, desc, eq, lt } from 'drizzle-orm'
import makeWASocket, {
  BufferJSON,
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
  type WAMessage,
  type WASocket,
} from '@whiskeysockets/baileys'
import { db } from '../../db/index.js'
import {
  whatsappConfirmations,
  whatsappOutbox,
  whatsappMessages,
  whatsappSessions,
  type WhatsappConfirmationRow,
  type WhatsappMessageRow,
  type WhatsappSessionRow,
} from '../../db/schema.js'
import { httpError } from '../../lib/http-error.js'
import { photoBytes } from '../../lib/service-photo.js'
import { allowPerHour } from '../../plugins/rate-limit.js'
import { sendingLine, type Lane } from './line.js'
import type { WaLocale } from './words.js'

export const DEFAULT_SESSION_KEY = 'safar-main'
const AUTH_DIR = path.resolve(process.cwd(), '.wa-auth', DEFAULT_SESSION_KEY)

/** Pending confirmations older than this are closed as expired. */
const CONFIRMATION_TTL_MS = 7 * 24 * 60 * 60 * 1000
const WATCHDOG_MS = 30_000
const MAX_BACKOFF_MS = 60_000

/** WhatsApp status codes for an outbound message, as the socket reports them. */
const ACK_NAMES: Record<number, string> = { 0: 'error', 1: 'pending', 2: 'server', 3: 'delivered', 4: 'read', 5: 'played' }

/** A receipt for something we sent: the only way to tell sent from delivered. */
async function recordAck(externalId: string, status: number): Promise<void> {
  const ack = ACK_NAMES[status]
  if (!ack) return
  const at = new Date()
  await db.update(whatsappOutbox).set({ ack, ackAt: at }).where(eq(whatsappOutbox.externalId, externalId))
  await db.update(whatsappMessages).set({ ack, ackAt: at }).where(eq(whatsappMessages.externalId, externalId))
  if (ack !== 'error') return
  const why = 'WhatsApp reported a send error for this message.'
  await db.update(whatsappOutbox).set({ status: 'failed', error: why }).where(and(eq(whatsappOutbox.externalId, externalId), eq(whatsappOutbox.status, 'sent')))
  await db.update(whatsappMessages).set({ status: 'failed', error: why }).where(and(eq(whatsappMessages.externalId, externalId), eq(whatsappMessages.status, 'sent')))
}


let activeSocket: WASocket | null = null
let isConnected = false
let connectingPromise: Promise<void> | null = null
let manualDisconnect = false
let reconnectTimer: NodeJS.Timeout | null = null
let reconnectAttempts = 0
let watchdog: NodeJS.Timeout | null = null

// Real-time event hub for SSE listeners in the Admin panel.
const whatsappEvents = new EventEmitter()
whatsappEvents.setMaxListeners(100)

// Cache contact display names and LID -> phone number mappings from Baileys.
const contactNames = new Map<string, string>()
const lidToPhone = new Map<string, string>()

type SessionStatus = WhatsappSessionRow['status']

export type WhatsappRealtimeEvent =
  | { type: 'message'; message: ReturnType<typeof serializeMessage> }
  | { type: 'status'; status: SessionStatus; phoneNumber: string | null; pushName: string | null; lastError: string | null }
  | { type: 'confirmation'; confirmation: ReturnType<typeof serializeConfirmation> }

export function subscribeWhatsappEvents(listener: (event: WhatsappRealtimeEvent) => void): () => void {
  whatsappEvents.on('update', listener)
  return () => {
    whatsappEvents.off('update', listener)
  }
}

function emitRealtime(event: WhatsappRealtimeEvent) {
  whatsappEvents.emit('update', event)
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

function toJid(phone: string): string {
  const clean = digitsOnly(phone)
  if (!clean || clean.length < 7) {
    throw httpError(400, 'BadRequest', 'Please enter a valid phone number with country code (e.g. +212600000000).')
  }
  return `${clean}@s.whatsapp.net`
}

/** Baileys v7 keeps a LID <-> phone mapping in its signal repository; the shape is not in the public types. */
type LidMapping = {
  getLIDForPN?: (pn: string) => Promise<string | null | undefined>
  getPNForLID?: (lid: string) => Promise<string | null | undefined>
}
function lidMapping(): LidMapping | null {
  const repo = (activeSocket as unknown as { signalRepository?: { lidMapping?: LidMapping } } | null)?.signalRepository
  return repo?.lidMapping ?? null
}

async function resolveContactPhone(remoteJid: string, remoteJidAlt?: string | null): Promise<string | null> {
  if (remoteJidAlt && remoteJidAlt.endsWith('@s.whatsapp.net')) {
    const d = digitsOnly(remoteJidAlt.split('@')[0] ?? '')
    if (d) {
      lidToPhone.set(remoteJid, d)
      return d
    }
  }
  if (remoteJid.endsWith('@s.whatsapp.net')) {
    return digitsOnly(remoteJid.split('@')[0] ?? '') || null
  }
  const mapped = lidToPhone.get(remoteJid)
  if (mapped) return mapped
  if (remoteJid.endsWith('@lid')) {
    try {
      const pn = await lidMapping()?.getPNForLID?.(remoteJid)
      const d = pn ? digitsOnly(pn.split('@')[0]?.split(':')[0] ?? '') : ''
      if (d) {
        lidToPhone.set(remoteJid, d)
        return d
      }
    } catch {
      // Mapping not available yet: fall through to the raw id.
    }
  }
  return digitsOnly(remoteJid.split('@')[0] ?? '') || null
}

/** True when the saved credentials belong to a paired (QR-scanned) device. */
function isPaired(): boolean {
  try {
    const raw = fs.readFileSync(path.join(AUTH_DIR, 'creds.json'), 'utf8')
    const creds = JSON.parse(raw) as { me?: { id?: string } }
    return Boolean(creds.me?.id)
  } catch {
    return false
  }
}

async function ensureSessionRow(): Promise<WhatsappSessionRow> {
  const existing = await db.select().from(whatsappSessions).where(eq(whatsappSessions.sessionKey, DEFAULT_SESSION_KEY)).limit(1)
  if (existing[0]) return existing[0]

  await db.insert(whatsappSessions).values({ sessionKey: DEFAULT_SESSION_KEY, status: 'disconnected' })
  const created = await db.select().from(whatsappSessions).where(eq(whatsappSessions.sessionKey, DEFAULT_SESSION_KEY)).limit(1)
  return created[0]!
}

/** Persists the session state and pushes it to every open admin tab. */
async function setSession(patch: Partial<typeof whatsappSessions.$inferInsert>) {
  try {
    await ensureSessionRow()
    await db.update(whatsappSessions).set(patch).where(eq(whatsappSessions.sessionKey, DEFAULT_SESSION_KEY))
    if (patch.status) {
      const row = await ensureSessionRow()
      emitRealtime({
        type: 'status',
        status: row.status,
        phoneNumber: row.phoneNumber,
        pushName: row.pushName,
        lastError: row.lastError,
      })
    }
  } catch {
    // A DB hiccup must never take the socket down.
  }
}

function serializeMessage(row: WhatsappMessageRow) {
  return {
    id: row.id,
    sessionKey: row.sessionKey,
    direction: row.direction,
    toNumber: row.toNumber,
    senderName: row.senderName,
    message: row.message,
    kind: row.kind,
    status: row.status,
    externalId: row.externalId,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
  }
}

function serializeConfirmation(row: WhatsappConfirmationRow) {
  return {
    id: row.id,
    toNumber: row.toNumber,
    question: row.question,
    status: row.status,
    replyText: row.replyText,
    replyName: row.replyName,
    answeredAt: row.answeredAt ? row.answeredAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }
}

async function insertMessage(values: Omit<typeof whatsappMessages.$inferInsert, 'id' | 'sessionKey'>) {
  const id = randomUUID()
  await db.insert(whatsappMessages).values({ id, sessionKey: DEFAULT_SESSION_KEY, ...values })
  const rows = await db.select().from(whatsappMessages).where(eq(whatsappMessages.id, id)).limit(1)
  return serializeMessage(rows[0]!)
}

function clearAuthDir() {
  try {
    fs.rmSync(AUTH_DIR, { recursive: true, force: true })
  } catch {
    // ignore cleanup errors
  }
}

// ---------------------------------------------------------------------------
// Staying linked: boot-time resume, backoff reconnects and a watchdog.
// ---------------------------------------------------------------------------

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
}

function scheduleReconnect(minDelayMs = 0) {
  if (manualDisconnect || reconnectTimer) return
  const backoff = Math.min(MAX_BACKOFF_MS, 1500 * 2 ** reconnectAttempts)
  reconnectAttempts += 1
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null
    if (!manualDisconnect && !activeSocket && !connectingPromise) {
      void connectWhatsapp({ auto: true }).catch(() => undefined)
    }
  }, Math.max(minDelayMs, backoff))
  reconnectTimer.unref?.()
}

/**
 * Called once when the API starts: resumes a paired session right away and keeps
 * checking every 30 s, so WhatsApp stays linked without anyone opening the admin
 * panel. Only an explicit "Disconnect" (which unpairs) stops it.
 */
export function startWhatsappKeepAlive(): void {
  if (watchdog) return
  if (isPaired()) void connectWhatsapp({ auto: true }).catch(() => undefined)
  watchdog = setInterval(() => {
    if (manualDisconnect || !isPaired()) return
    if (!activeSocket && !connectingPromise && !reconnectTimer) {
      void connectWhatsapp({ auto: true }).catch(() => undefined)
    }
  }, WATCHDOG_MS)
  watchdog.unref?.()
}

/** True while a message can leave: a phone is linked and its connection is open. */
export const whatsappReady = (): boolean => isConnected && Boolean(activeSocket)

export async function getWhatsappState() {
  let session = await ensureSessionRow()

  // Status says live but no socket exists (e.g. right after a restart): resume or reset.
  if (
    (session.status === 'connecting' || session.status === 'qr_ready' || session.status === 'connected') &&
    !activeSocket &&
    !connectingPromise
  ) {
    if (isPaired()) {
      void connectWhatsapp({ auto: true }).catch(() => undefined)
    } else if (!reconnectTimer) {
      await setSession({ status: 'disconnected', qrDataUrl: null })
      session = await ensureSessionRow()
    }
  }

  const [messages, confirmations] = await Promise.all([
    db
      .select()
      .from(whatsappMessages)
      .where(eq(whatsappMessages.sessionKey, DEFAULT_SESSION_KEY))
      .orderBy(desc(whatsappMessages.createdAt))
      .limit(100),
    db
      .select()
      .from(whatsappConfirmations)
      .where(eq(whatsappConfirmations.sessionKey, DEFAULT_SESSION_KEY))
      .orderBy(desc(whatsappConfirmations.createdAt))
      .limit(20),
  ])

  return {
    session: {
      id: session.id,
      sessionKey: session.sessionKey,
      status: session.status,
      phoneNumber: session.phoneNumber,
      pushName: session.pushName,
      qrDataUrl: session.qrDataUrl,
      lastError: session.lastError,
      connectedAt: session.connectedAt ? session.connectedAt.toISOString() : null,
      updatedAt: session.updatedAt.toISOString(),
      liveClientReady: isConnected && Boolean(activeSocket),
      autoReconnect: !manualDisconnect && isPaired(),
    },
    messages: messages.map(serializeMessage),
    confirmations: confirmations.map(serializeConfirmation),
  }
}

export async function connectWhatsapp(options: { auto?: boolean } = {}): Promise<void> {
  if (isConnected && activeSocket) return
  if (connectingPromise) return

  // A manual "Link" from the admin clears a previous manual disconnect; the
  // automatic paths never override it.
  if (!options.auto) manualDisconnect = false
  if (manualDisconnect) return
  clearReconnectTimer()
  fs.mkdirSync(AUTH_DIR, { recursive: true })

  await setSession({ status: 'connecting', qrDataUrl: null, lastError: null })

  const run = (async () => {
    try {
      const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR)
      let version: [number, number, number] | undefined
      try {
        version = (await fetchLatestBaileysVersion()).version
      } catch {
        // Use Baileys built-in default version if the lookup fails.
      }

      const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        browser: ['Safar', 'Chrome', '131.0.0'],
        syncFullHistory: false,
        markOnlineOnConnect: false,
        keepAliveIntervalMs: 20_000,
        connectTimeoutMs: 30_000,
        retryRequestDelayMs: 2_000,
        // Poll votes are encrypted with the poll's secret: hand Baileys the polls we sent.
        getMessage: async (key) => (key.id ? loadPoll(key.id)?.message ?? undefined : undefined),
      })

      activeSocket = sock
      sock.ev.on('creds.update', saveCreds)

      const recordContacts = (
        contacts: Array<{ id?: string; name?: string | null; notify?: string | null; phoneNumber?: string | null; lid?: string | null }>,
      ) => {
        for (const c of contacts) {
          const displayName = c.notify ?? c.name ?? null
          if (c.id && displayName) contactNames.set(c.id, displayName)
          if (c.lid && displayName) contactNames.set(c.lid, displayName)
          if (c.lid && c.id && c.id.endsWith('@s.whatsapp.net')) {
            const p = digitsOnly(c.id.split('@')[0] ?? '')
            if (p) lidToPhone.set(c.lid, p)
          }
          if (c.id && c.phoneNumber) {
            const p = digitsOnly(c.phoneNumber)
            if (p) lidToPhone.set(c.id, p)
          }
        }
      }
      sock.ev.on('contacts.upsert', (contacts) => recordContacts(contacts))
      sock.ev.on('contacts.update', (contacts) => recordContacts(contacts))

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update
        // Ignore late events from a socket that has already been replaced.
        if (activeSocket !== sock && connection !== 'close') return

        if (qr) {
          await setSession({ status: 'qr_ready', qrDataUrl: qr, lastError: null })
        }

        if (connection === 'open') {
          isConnected = true
          reconnectAttempts = 0
          const userId = sock.user?.id ?? ''
          const phoneDigits = digitsOnly(userId.split(':')[0] ?? userId.split('@')[0] ?? '')
          await setSession({
            status: 'connected',
            phoneNumber: phoneDigits ? `+${phoneDigits}` : null,
            pushName: sock.user?.name ?? null,
            qrDataUrl: null,
            lastError: null,
            connectedAt: new Date(),
          })
        }

        if (connection === 'close') {
          if (activeSocket === sock) {
            activeSocket = null
            isConnected = false
          } else {
            return
          }
          const statusCode = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode
          const loggedOut = statusCode === DisconnectReason.loggedOut

          if (manualDisconnect) return

          if (loggedOut) {
            // Unlinked from the phone: the saved pairing is dead, a new QR scan is required.
            clearAuthDir()
            await setSession({
              status: 'disconnected',
              phoneNumber: null,
              pushName: null,
              qrDataUrl: null,
              lastError: 'WhatsApp was unlinked from the phone. Link it again to reconnect.',
              connectedAt: null,
            })
            return
          }

          if (!isPaired()) {
            // QR expired before anyone scanned it: stop until an admin opens the link page again.
            await setSession({ status: 'disconnected', qrDataUrl: null, lastError: null })
            return
          }

          if (statusCode === DisconnectReason.connectionReplaced) {
            await setSession({
              status: 'connecting',
              lastError: 'This WhatsApp session was opened somewhere else. Retrying in one minute.',
            })
            scheduleReconnect(MAX_BACKOFF_MS)
            return
          }

          // Transient close (network drop, restart 515, timeout): reconnect with backoff.
          await setSession({ status: 'connecting', lastError: null })
          if (statusCode === DisconnectReason.restartRequired) reconnectAttempts = 0
          scheduleReconnect()
        }
      })

      sock.ev.on('messages.update', async (updates) => {
        for (const { key, update } of updates) {
          // Delivery receipt for one of ours (server ack, delivered, read, error).
          if (key.id && typeof update.status === 'number') {
            try {
              await recordAck(key.id, update.status)
            } catch {
              // A receipt we cannot store must not stop the listener.
            }
          }
          if (!update.pollUpdates?.length || !key.id) continue
          try {
            await handlePollVote(key.id, update.pollUpdates)
          } catch {
            // A vote we cannot read must not stop the listener.
          }
        }
      })

      sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify' && type !== 'append') return
        for (const msg of messages) {
          try {
            await handleInbound(msg)
          } catch {
            // Never let a single malformed inbound message stop the listener.
          }
        }
      })
    } catch (caught) {
      isConnected = false
      activeSocket = null
      const message = caught instanceof Error ? caught.message : 'Failed to start the WhatsApp socket.'
      await setSession({ status: isPaired() ? 'connecting' : 'error', qrDataUrl: null, lastError: message })
      if (isPaired()) scheduleReconnect()
    } finally {
      connectingPromise = null
    }
  })()

  connectingPromise = run
  void run.catch(() => undefined)
}

export async function disconnectWhatsapp(): Promise<void> {
  manualDisconnect = true
  clearReconnectTimer()
  isConnected = false
  const sock = activeSocket
  activeSocket = null
  connectingPromise = null

  if (sock) {
    try {
      await sock.logout()
    } catch {
      try {
        sock.end(undefined)
      } catch {
        // ignore
      }
    }
  }

  clearAuthDir()
  await setSession({
    status: 'disconnected',
    phoneNumber: null,
    pushName: null,
    qrDataUrl: null,
    lastError: null,
    connectedAt: null,
  })
}

// ---------------------------------------------------------------------------
// Inbound messages
// ---------------------------------------------------------------------------

function unwrapContent(msg: WAMessage) {
  const m = msg.message
  if (!m) return null
  return m.ephemeralMessage?.message ?? m.viewOnceMessage?.message ?? m.viewOnceMessageV2?.message ?? m.documentWithCaptionMessage?.message ?? m
}

async function handleInbound(msg: WAMessage) {
  if (msg.key.fromMe) return
  const content = unwrapContent(msg)
  if (!content) return
  const remoteJid = msg.key.remoteJid ?? ''
  if (!remoteJid || remoteJid.endsWith('@g.us') || remoteJid === 'status@broadcast' || remoteJid.endsWith('@newsletter')) return

  const text =
    content.conversation ??
    content.extendedTextMessage?.text ??
    content.imageMessage?.caption ??
    content.videoMessage?.caption ??
    content.documentMessage?.caption ??
    ''
  const body = text.trim()
  if (!body) return

  // Reconnects replay recent history ("append"): skip what is already stored.
  const externalId = msg.key.id ?? null
  if (externalId) {
    const seen = await db
      .select({ id: whatsappMessages.id })
      .from(whatsappMessages)
      .where(and(eq(whatsappMessages.externalId, externalId), eq(whatsappMessages.direction, 'inbound')))
      .limit(1)
    if (seen[0]) return
  }

  const remoteJidAlt = (msg.key as { remoteJidAlt?: string }).remoteJidAlt ?? null
  const fromDigits = await resolveContactPhone(remoteJid, remoteJidAlt)
  if (!fromDigits) return

  const senderName =
    msg.pushName ?? contactNames.get(remoteJid) ?? (remoteJidAlt ? contactNames.get(remoteJidAlt) : undefined) ?? null
  if (senderName) contactNames.set(remoteJid, senderName)

  const stored = await insertMessage({
    direction: 'inbound',
    toNumber: `+${fromDigits}`,
    senderName,
    message: body,
    kind: 'client',
    status: 'sent',
    externalId,
  })
  emitRealtime({ type: 'message', message: stored })

  const quotedId = content.extendedTextMessage?.contextInfo?.stanzaId ?? null
  await recordConfirmationAnswer({ fromDigits, remoteJid, remoteJidAlt, quotedId, body, senderName })
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

type MessageKind = 'test' | 'partner' | 'client'

// Every outgoing message of the whole platform takes its turn here: codes, trips, partner requests
// and admin tests, whoever they are for. One leaves at a time, with 5 to 8 seconds before the next.
// A number that fires bursts, or writes like a machine, gets banned by WhatsApp.
const spaced = sendingLine(4_000, 4_000)

const CAPTION_MAX = 1_000

/** `kept` is what the message log shows instead of the text, for a message with a secret in it. */
async function sendText(toNumber: string, message: string, kind: MessageKind, { lane, kept = message, image }: { lane?: Lane; kept?: string; image?: Buffer | null } = {}) {
  const jid = toJid(toNumber)
  const cleanNumber = `+${digitsOnly(toNumber)}`

  if (!activeSocket || !isConnected) {
    const errMsg = isPaired()
      ? 'WhatsApp is reconnecting. Try again in a few seconds.'
      : 'WhatsApp is not linked yet. Click "Link WhatsApp" and scan the QR code first.'
    await insertMessage({ direction: 'outbound', toNumber: cleanNumber, message: kept, kind, status: 'failed', error: errMsg })
    throw httpError(409, 'Conflict', errMsg)
  }

  try {
    const socket = activeSocket
    // WhatsApp cuts a long text under a photo: then the photo goes first, and the text after it.
    const apart = Boolean(image) && message.length > CAPTION_MAX
    if (image && apart) await spaced(() => socket.sendMessage(jid, { image, mimetype: 'image/jpeg' }), lane)
    const sent = await spaced(() => socket.sendMessage(jid, image && !apart ? { image, caption: message, mimetype: 'image/jpeg' } : { text: message }), lane)
    const stored = await insertMessage({
      direction: 'outbound',
      toNumber: cleanNumber,
      message: kept,
      kind,
      status: 'sent',
      externalId: sent?.key?.id ?? null,
    })
    emitRealtime({ type: 'message', message: stored })
    return { stored, jid, sentJid: sent?.key?.remoteJid ?? null }
  } catch (caught) {
    const errMsg = caught instanceof Error ? caught.message : 'Failed to send WhatsApp message.'
    await insertMessage({ direction: 'outbound', toNumber: cleanNumber, message: kept, kind, status: 'failed', error: errMsg })
    throw httpError(422, 'UnprocessableEntity', errMsg)
  }
}

export async function sendWhatsappMessage(input: { toNumber: string; message: string; kind?: MessageKind; imageUrl?: string | null }) {
  // Without its photo the message still goes out, as text.
  const image = input.imageUrl ? await photoBytes(input.imageUrl) : null
  const { stored } = await sendText(input.toNumber, input.message, input.kind ?? 'test', { image })
  return stored
}

/** Sends a one-time code, ahead of the other messages. The code itself is never kept in the log. */
export async function sendWhatsappCode(input: { toNumber: string; code: string; message: string }): Promise<void> {
  await sendText(input.toNumber, input.message, 'client', { lane: 'codes', kept: input.message.replaceAll(input.code, '••••••') })
}

// ---------------------------------------------------------------------------
// Confirmations: ask a yes/no question, record the answer typed in the chat.
// ---------------------------------------------------------------------------

export function confirmationPrompt(question: string): string {
  return `${question.trim()}\n\nReply *1* to confirm ✅\nReply *2* to decline ❌`
}

const CONFIRM_WORDS = new Set([
  '1', 'yes', 'y', 'yeah', 'yep', 'ok', 'okay', 'sure', 'confirm', 'confirmed', 'accept', 'accepted',
  'oui', 'confirme', 'confirmé', 'confirmer', "d'accord", 'daccord',
  'نعم', 'ايوه', 'أيوه', 'اه', 'أكيد', 'موافق', 'واخا', 'تأكيد',
  '✅', '👍', '✔', '☑',
])
const DECLINE_WORDS = new Set([
  '2', 'no', 'n', 'nope', 'decline', 'declined', 'refuse', 'reject', 'cancel',
  'non', 'refuser', 'refusé', 'annuler',
  'لا', 'رفض', 'الغاء', 'إلغاء',
  '❌', '👎', '✖',
])
const CHANGE_WORDS = new Set([
  '3', 'modify', 'change', 'edit',
  'modifier', 'changer',
  'modificar', 'cambiar',
  'تعديل', 'تغيير',
  '✏',
])

export type ConfirmationAnswer = 'confirmed' | 'declined' | 'change'

export function parseConfirmationAnswer(text: string): ConfirmationAnswer | null {
  const norm = text
    .toLowerCase()
    .replace(/[\u{1F3FB}-\u{1F3FF}\uFE0F\u200d]/gu, '')
    .replace(/[.!?,;:*_~"'()\[\]]+$/g, '')
    .replace(/^[*_~"'(\[]+/g, '')
    .trim()
  if (!norm) return null
  const candidates = [norm, norm.split(/\s+/)[0] ?? '']
  for (const candidate of candidates) {
    if (CONFIRM_WORDS.has(candidate)) return 'confirmed'
    if (DECLINE_WORDS.has(candidate)) return 'declined'
    if (CHANGE_WORDS.has(candidate)) return 'change'
  }
  return null
}

// ---- Tap-to-answer for a question of the team: a single-choice WhatsApp poll. A booking request has links instead. ----

const POLL: Record<WaLocale, { ask: string; yes: string; no: string; change: string }> = {
  en: { ask: 'Do you confirm this booking?', yes: '✅ Confirm', no: '❌ Decline', change: '✏️ Modify' },
  fr: { ask: 'Confirmez-vous cette réservation ?', yes: '✅ Confirmer', no: '❌ Refuser', change: '✏️ Modifier' },
  ar: { ask: 'هل تؤكد هذا الحجز؟', yes: '✅ تأكيد', no: '❌ رفض', change: '✏️ تعديل' },
  es: { ask: '¿Confirmas esta reserva?', yes: '✅ Confirmar', no: '❌ Rechazar', change: '✏️ Modificar' },
}
const POLL_FILE = path.resolve(process.cwd(), '.wa-auth', 'polls.json')
const POLL_NAME_MAX = 250

type StoredPoll = { message: WAMessage['message']; at: number }
let pollCache: Record<string, StoredPoll> | null = null

function polls(): Record<string, StoredPoll> {
  if (pollCache) return pollCache
  try {
    pollCache = JSON.parse(fs.readFileSync(POLL_FILE, 'utf8'), BufferJSON.reviver) as Record<string, StoredPoll>
  } catch {
    pollCache = {}
  }
  return pollCache
}

function savePoll(id: string, message: WAMessage['message']) {
  const all = polls()
  const cutoff = Date.now() - CONFIRMATION_TTL_MS * 2
  for (const [key, value] of Object.entries(all)) if (value.at < cutoff) delete all[key]
  all[id] = { message, at: Date.now() }
  try {
    fs.mkdirSync(path.dirname(POLL_FILE), { recursive: true })
    fs.writeFileSync(POLL_FILE, JSON.stringify(all, BufferJSON.replacer))
  } catch {
    // Kept in memory; votes still work until the API restarts.
  }
}

function loadPoll(id: string): StoredPoll | undefined {
  return polls()[id]
}

const optionHash = (name: string) => createHash('sha256').update(Buffer.from(name)).digest('hex')

/**
 * Sends the question as a poll. One too long for a poll goes as text first, then the poll under it.
 * Two boxes, one answer: the first one he ticks counts.
 */
async function sendConfirmationPoll(toNumber: string, question: string, locale: WaLocale) {
  const { ask, yes, no } = POLL[locale]
  const values = [yes, no]
  const jid = toJid(toNumber)
  const cleanNumber = `+${digitsOnly(toNumber)}`
  const promptText = `${question.trim()}\n\n${values.join(' / ')}`

  if (!activeSocket || !isConnected) {
    const errMsg = isPaired()
      ? 'WhatsApp is reconnecting. Try again in a few seconds.'
      : 'WhatsApp is not linked yet. Click "Link WhatsApp" and scan the QR code first.'
    await insertMessage({ direction: 'outbound', toNumber: cleanNumber, message: promptText, kind: 'test', status: 'failed', error: errMsg })
    throw httpError(409, 'Conflict', errMsg)
  }

  try {
    const short = question.trim().length <= POLL_NAME_MAX
    const socket = activeSocket
    if (!short) await spaced(() => socket.sendMessage(jid, { text: question.trim() }))
    const sent = await spaced(() => socket.sendMessage(jid, {
      poll: { name: short ? question.trim() : ask, values, selectableCount: 1 },
    }))
    const pollId = sent?.key?.id ?? null
    if (pollId && sent?.message) savePoll(pollId, sent.message)
    const stored = await insertMessage({
      direction: 'outbound',
      toNumber: cleanNumber,
      message: promptText,
      kind: 'test',
      status: 'sent',
      externalId: pollId,
    })
    emitRealtime({ type: 'message', message: stored })
    return { stored, jid, sentJid: sent?.key?.remoteJid ?? null }
  } catch (caught) {
    if (caught && typeof caught === 'object' && 'statusCode' in caught) throw caught
    const errMsg = caught instanceof Error ? caught.message : 'Failed to send the confirmation.'
    await insertMessage({ direction: 'outbound', toNumber: cleanNumber, message: promptText, kind: 'test', status: 'failed', error: errMsg })
    throw httpError(422, 'UnprocessableEntity', errMsg)
  }
}

type PollUpdate = {
  pollUpdateMessageKey?: { remoteJid?: string | null; participant?: string | null } | null
  vote?: { selectedOptions?: Uint8Array[] | null } | null
}

async function handlePollVote(pollId: string, updates: PollUpdate[]) {
  const latest = updates[updates.length - 1]
  const selected = latest?.vote?.selectedOptions ?? []
  if (!selected.length) return // vote withdrawn
  const hashes = selected.map((option) => Buffer.from(option).toString('hex'))
  // Whatever language the poll was sent in, also one with the third answer of before, and one from before a change of language.
  const chosen = Object.values(POLL).flatMap(({ yes, no, change }) => [{ name: yes, answer: 'confirmed' as const }, { name: no, answer: 'declined' as const }, { name: change, answer: 'change' as const }]).find(({ name }) => hashes.includes(optionHash(name)))
  if (!chosen) return

  const rows = await db
    .select()
    .from(whatsappConfirmations)
    .where(eq(whatsappConfirmations.externalId, pollId))
    .limit(1)
  const match = rows[0]
  if (!match) return
  if (match.status !== 'pending') {
    // WhatsApp lets him move the tick. The booking does not follow it, so he is told where it stands.
    if (match.status === chosen.answer || !match.planId || !match.partnerId || !allowPerHour(`late-answer:${match.id}`, 2)) return
    const { lateAnswer } = await import('../partner/notify.js')
    await sendText(match.toNumber, await lateAnswer(match.planId, match.partnerId), 'partner', { lane: 'codes' }).catch(() => undefined)
    return
  }

  const voterJid = latest?.pollUpdateMessageKey?.participant || latest?.pollUpdateMessageKey?.remoteJid || ''
  const voterName = (voterJid && contactNames.get(voterJid)) || null
  await applyConfirmationAnswer(match, chosen.answer, chosen.name, voterName)
}

export async function sendWhatsappConfirmation(input: {
  toNumber: string
  question: string
  locale?: WaLocale
  planId?: string | null
  partnerId?: string | null
  imageUrl?: string | null
}) {
  // A booking request carries its own links to answer, so it is a plain message: no vote under it.
  const image = input.planId && input.imageUrl ? await photoBytes(input.imageUrl) : null
  const { stored, jid, sentJid } = input.planId
    ? await sendText(input.toNumber, input.question.trim(), 'partner', { image })
    : await sendConfirmationPoll(input.toNumber, input.question, input.locale ?? 'en')

  let toLid: string | null = sentJid && sentJid.endsWith('@lid') ? sentJid : null
  if (!toLid) {
    try {
      const lid = await lidMapping()?.getLIDForPN?.(jid)
      if (lid) toLid = lid.split(':')[0]!.replace(/@.*$/, '') + '@lid'
    } catch {
      // Mapping is optional; phone and quoted-reply matching still work.
    }
  }

  const id = randomUUID()
  await db.insert(whatsappConfirmations).values({
    id,
    sessionKey: DEFAULT_SESSION_KEY,
    toNumber: stored.toNumber,
    toLid,
    question: input.question.trim(),
    planId: input.planId ?? null,
    partnerId: input.partnerId ?? null,
    status: 'pending',
    externalId: stored.externalId,
  })
  const rows = await db.select().from(whatsappConfirmations).where(eq(whatsappConfirmations.id, id)).limit(1)
  const confirmation = serializeConfirmation(rows[0]!)
  emitRealtime({ type: 'confirmation', confirmation })
  return { message: stored, confirmation }
}

async function recordConfirmationAnswer(input: {
  fromDigits: string
  remoteJid: string
  remoteJidAlt: string | null
  quotedId: string | null
  body: string
  senderName: string | null
}) {
  const answer = parseConfirmationAnswer(input.body)
  if (!answer) return

  // Close stale prompts first so an old question is never answered by accident.
  await db
    .update(whatsappConfirmations)
    .set({ status: 'expired' })
    .where(
      and(
        eq(whatsappConfirmations.status, 'pending'),
        lt(whatsappConfirmations.createdAt, new Date(Date.now() - CONFIRMATION_TTL_MS)),
      ),
    )

  const pending = await db
    .select()
    .from(whatsappConfirmations)
    .where(and(eq(whatsappConfirmations.sessionKey, DEFAULT_SESSION_KEY), eq(whatsappConfirmations.status, 'pending')))
    .orderBy(desc(whatsappConfirmations.createdAt))
    .limit(100)

  const altDigits = input.remoteJidAlt ? digitsOnly(input.remoteJidAlt.split('@')[0] ?? '') : ''
  const match =
    (input.quotedId ? pending.find((row) => row.externalId === input.quotedId) : undefined) ??
    pending.find(
      (row) =>
        digitsOnly(row.toNumber) === input.fromDigits ||
        (altDigits && digitsOnly(row.toNumber) === altDigits) ||
        (row.toLid && row.toLid === input.remoteJid),
    )
  if (!match) return
  await applyConfirmationAnswer(match, answer, input.body, input.senderName)
}

async function applyConfirmationAnswer(
  match: WhatsappConfirmationRow,
  answer: ConfirmationAnswer,
  replyText: string,
  replyName: string | null,
) {
  if (answer === 'change') {
    // His question stays open: he may still tap Confirm or Decline. A few taps are no reason to write each time.
    if (!match.planId || !match.partnerId || !allowPerHour(`change-link:${match.id}`, 3)) return
    const { changeInvitation } = await import('../partner/notify.js')
    // He is waiting with the chat open, so the link goes ahead of the news.
    await sendText(match.toNumber, await changeInvitation(match.planId, match.partnerId), 'partner', { lane: 'codes' }).catch(() => undefined)
    return
  }
  await db
    .update(whatsappConfirmations)
    .set({ status: answer, replyText: replyText.slice(0, 1000), replyName, answeredAt: new Date() })
    .where(eq(whatsappConfirmations.id, match.id))
  const rows = await db.select().from(whatsappConfirmations).where(eq(whatsappConfirmations.id, match.id)).limit(1)
  emitRealtime({ type: 'confirmation', confirmation: serializeConfirmation(rows[0]!) })

  // A partner's booking request: the answer accepts or declines their open lines of the trip.
  if (match.planId && match.partnerId) {
    // Loaded on use: the planner itself queues WhatsApp messages, so a static import would be circular.
    const { answerAsPartner } = await import('../plans/planner.js')
    const done = await answerAsPartner(match.planId, match.partnerId, answer).catch((error) => {
      console.error('Partner answer could not be saved', error)
      return null
    })
    // What he reads is what was saved, never more.
    const { answerReceipt } = await import('../partner/notify.js')
    const { text, open } = await answerReceipt(match.planId, match.partnerId, answer, done)
    if (open) await db.update(whatsappConfirmations).set({ status: 'pending', answeredAt: null }).where(eq(whatsappConfirmations.id, match.id))
    await sendText(match.toNumber, text, 'partner', { lane: 'codes' }).catch(() => undefined)
    return
  }

  // Close the loop in the chat so the person knows the answer was received.
  const ack = answer === 'confirmed' ? '✅ Confirmed, thank you!' : '❌ Declined, thank you.'
  await sendText(match.toNumber, ack, 'test').catch(() => undefined)
}
