import { Suspense } from 'react'
import { MeTrip } from '@/components/dash/me/trip'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <Suspense>
      <MeTrip id={id} />
    </Suspense>
  )
}
