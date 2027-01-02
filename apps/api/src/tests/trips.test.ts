import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fareOf, withTickets, dayTrips, ownStayIn, previewPlanSchema, stretchNights, tripJourneys, tripLegs } from '@safar/shared'
import { departuresOf } from '../modules/trains/oncf.js'

const trip = { city: 'Marrakech', cities: ['Marrakech', 'Essaouira'], cityNights: [4, 0], nights: 4, transportMode: 'driver' }

test('one bed for two cities: a day out and back, and a single stay', () => {
  assert.deepEqual(tripLegs(trip), [{ city: 'Marrakech', from: 0, nights: 4 }])
  assert.deepEqual(dayTrips(trip), [{ city: 'Essaouira', day: 1, base: 'Marrakech' }])
  assert.deepEqual(tripJourneys(trip), [
    { day: 1, from: 'Marrakech', to: 'Essaouira', mode: 'driver' },
    { day: 1, from: 'Essaouira', to: 'Marrakech', mode: 'driver' },
  ])
})

test('a stay in each city, or an older trip without nights, has no day trips', () => {
  assert.deepEqual(dayTrips({ ...trip, cityNights: [2, 2] }), [])
  assert.deepEqual(dayTrips({ ...trip, cityNights: null }), [])
})

test('a city without a night is a day trip from the one before it', () => {
  const three = { ...trip, cities: ['Marrakech', 'Agadir', 'Essaouira'], cityNights: [2, 3, 0], nights: 5 }
  assert.deepEqual(tripLegs(three), [{ city: 'Marrakech', from: 0, nights: 2 }, { city: 'Agadir', from: 2, nights: 3 }])
  assert.deepEqual(dayTrips(three), [{ city: 'Essaouira', day: 3, base: 'Agadir' }])
  // One night leaves no free day.
  assert.deepEqual(dayTrips({ ...three, cityNights: [4, 1, 0] }), [])
  assert.equal(ownStayIn({ ...three, cities: ['Marrakech', 'Essaouira', 'Agadir'], cityNights: [2, 0, 3], stayMode: 'booked', cityBooked: [null, null, 'My riad'] }, 'Agadir'), 'My riad')
})

test('more or fewer nights leave a city without a night as it is', () => {
  assert.deepEqual(stretchNights([2, 3, 0], 7), [2, 5, 0])
  assert.deepEqual(stretchNights([2, 3, 0], 2), [1, 1, 0])
  assert.equal(stretchNights([2, 3, 0], 1), null)
})

test('the first city needs a night, and the nights add up', () => {
  const ask = { ...trip, startDate: '2099-02-10', people: 2, level: 'comfort', budgetMode: 'auto' }
  const passes = (cityNights: number[]) => previewPlanSchema.safeParse({ ...ask, cities: ['Marrakech', 'Essaouira', 'Agadir'], cityNights }).success
  assert.ok(passes([2, 2, 0]) && passes([4, 0, 0]) && passes([1, 0, 3]))
  assert.ok(!passes([0, 2, 2]) && !passes([2, 0, 0]))
})

test('an ONCF answer becomes departures, and the one he picks stays on its day', () => {
  const path = (from: string, to: string, gammes: string[], prices: [number, boolean][]) => ({
    dateTimeDepart: `${from}:00+00:00`,
    dateTimeArrivee: `${to}:00+00:00`,
    listSegments: gammes.map((codeGamme) => ({ codeGamme })),
    listPrixFlexibilite: [{ prixFlexibilite: prices.map(([prix, sup]) => ({ prix, sup })) }],
  })
  const list = departuresOf(
    [
      path('2027-01-12T09:00', '2027-01-12T12:00', ['1000'], [[125, false]]),
      path('2027-01-12T06:36', '2027-01-12T09:30', ['58'], [[215, true], [145, false], [120, false]]),
      path('2027-01-12T14:35', '2027-01-13T06:00', ['58', '1000'], [[420, false]]),
      path('2027-01-11T22:00', '2027-01-12T01:00', ['58'], [[120, false]]),
      path('2027-01-12T20:00', '2027-01-12T23:00', ['58'], []),
    ],
    '2027-01-12',
  )
  assert.deepEqual(list.map((one) => [one.departs, one.by, one.priceMad, one.changes, one.minutes]), [['06:36', 'train', 120, 0, 174], ['09:00', 'coach', 125, 0, 180], ['14:35', 'both', 420, 1, 925]])
  const ticket = list[1]!
  const [road] = tripJourneys({ city: 'Marrakech', cities: ['Marrakech', 'Essaouira'], cityNights: [2, 2], nights: 4, transportMode: 'driver', journeys: [{ from: 'Marrakech', to: 'Essaouira', mode: 'bus', ticket }] })
  assert.equal(fareOf(road!)?.highMad, 125)
  assert.equal(withTickets([road!], '2027-01-10')[0]!.ticket?.departs, '09:00')
  assert.equal(withTickets([road!], '2027-01-11')[0]!.ticket, undefined)
})
