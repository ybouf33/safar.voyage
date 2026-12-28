'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { ANSWER_TARGET_DISCLAIMER, cleanServiceTitle, type PlanResponse } from '@safar/shared'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate } from '@/components/landing/format'
import { useLanguage } from '@/components/landing/language'
import { planNote, useSt } from '@/components/landing/start-i18n'
import { apiFetch, apiPath } from '@/lib/api'

/** The product shows whole euros; cents belong to unit prices, not to a trip total. */
const EUROS: Record<string, string> = { en: 'en-GB', fr: 'fr-MA', ar: 'ar-MA', es: 'es-ES' }
const euros = (cents: number, locale: string) =>
  new Intl.NumberFormat(EUROS[locale] ?? 'en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100)

const PLAN_LABEL: Record<string, string> = {
  draft: 'To confirm',
  planned: 'To confirm',
  sent: 'Waiting for partners',
  partially_confirmed: 'Partly confirmed',
  confirmed: 'Confirmed',
  expired: 'Expired',
  cancelled: 'Cancelled',
}
const ITEM_LABEL: Record<string, string> = {
  proposed: 'To confirm',
  sent: 'Waiting for the partner',
  accepted: 'Confirmed',
  declined: 'Declined',
  expired: 'No answer',
}

export default function StatusPage() {
  const st = useSt()
  const { locale } = useLanguage()
  const params = useParams<{ token: string }>()
  const [data, setData] = useState<PlanResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const response = await apiFetch<PlanResponse>(apiPath(`/public/status/${params.token}`))
      setData(response)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the status.')
    }
  }, [params.token])

  useEffect(() => {
    void load()
  }, [load])

  if (error) {
    return (
      <Alert className="border-destructive text-destructive">
        <AlertDescription>{st(error)}</AlertDescription>
      </Alert>
    )
  }
  if (!data) return <p className="text-muted-foreground">{st('Loading status…')}</p>

  const { plan, items, totals } = data
  const pending = items.filter((item) => item.status === 'proposed' || item.status === 'sent')
  const confirmed = items.filter((item) => item.status === 'accepted').length

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{st('Trip status')}</h1>
        <p className="mt-2 text-muted-foreground">
          {plan.city} · {formatDate(plan.startDate, locale)} · {st('{n} nights', { n: plan.nights })} · {st('Travellers: {n}', { n: plan.people })}
        </p>
        <p className="mt-1 text-sm">{st('Plan status: {status}', { status: st(PLAN_LABEL[plan.status] ?? plan.status) })}</p>
      </div>

      {items.length > 0 && (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{st('Progress')}</CardTitle>
          <CardDescription>
            {st('Accepted: {done} of {all}. Still pending: {pending}.', { done: confirmed, all: items.length, pending: pending.length })}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-4 rounded-lg border p-3 text-sm">
              <span>{item.service ? cleanServiceTitle(item.service.title) : st('Catalogue item')}</span>
              <span className="font-medium">{st(item.status === 'sent' && item.offeredPriceCents !== null ? (item.offeredDayIndex !== null || item.offeredService ? 'Change proposed: accept or refuse' : 'New price: accept or refuse') : (ITEM_LABEL[item.status] ?? item.status))}</span>
            </div>
          ))}
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{st('Budget')}</CardTitle>
          <CardDescription>{st('Partner prices are shown as each partner confirms them.')}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <div className="flex justify-between"><span>{st('Total')}</span><span>{euros(totals.totalCents, locale)}</span></div>
          <div className="flex justify-between"><span>{st('Budget')}</span><span>{euros(totals.budgetCents, locale)}</span></div>
        </CardContent>
      </Card>

      {totals.messages.map((message) => (
        <Alert key={message}>
          <AlertDescription>{planNote(st, message)}</AlertDescription>
        </Alert>
      ))}

      <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">{st(ANSWER_TARGET_DISCLAIMER)}</p>
      <p className="text-xs text-muted-foreground">
        {st('This page is read-only and never shows the traveller’s contact details.')}
      </p>
    </div>
  )
}
