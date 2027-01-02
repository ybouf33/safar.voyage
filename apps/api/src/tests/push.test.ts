import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { pool } from '../db/index.js'
import { encryptPush, isPushService } from '../lib/web-push.js'
import { asNotification } from '../modules/plans/push.js'

after(() => pool.end())

test('a push message is encrypted as in the example of RFC 8291', () => {
  const sealed = encryptPush(
    'When I grow up, I want to be a watermelon',
    { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' },
    Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'),
    Buffer.from('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', 'base64url'),
  )
  assert.equal(
    sealed.toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  )
})

test('only the push services of browsers are ever called', () => {
  assert.ok(isPushService('https://fcm.googleapis.com/fcm/send/abc'))
  assert.ok(isPushService('https://web.push.apple.com/abc'))
  for (const bad of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://evilpush.apple.com.example.com/x', 'https://notpush.apple.com.evil/x', 'https://fcm.googleapis.com:8443/x', 'x']) assert.ok(!isPushService(bad), bad)
})

test('a WhatsApp message reads as a notification', () => {
  assert.deepEqual(asNotification('*Riad Demo* confirmed your booking\n• Room · €90\n\n1 of 3 bookings confirmed\nhttps://x.test/plan/abc'), { title: 'Riad Demo confirmed your booking', body: '• Room · €90\n1 of 3 bookings confirmed' })
})
