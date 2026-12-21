import { ResetForm } from '@/components/auth/forms'

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  return <ResetForm token={decodeURIComponent(token)} />
}
