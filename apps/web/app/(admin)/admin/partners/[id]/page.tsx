import { PartnerPage } from '@/components/admin/partner-page'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PartnerPage id={(await params).id} />
}
