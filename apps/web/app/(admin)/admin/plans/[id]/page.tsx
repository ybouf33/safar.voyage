import { TripPage } from '@/components/admin/trip-page'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <TripPage id={(await params).id} />
}
