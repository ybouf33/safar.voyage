import { ResetPassword } from '@/components/auth/new-password'
import { asRole } from '@/components/dash/roles'

export default async function ResetPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ for?: string | string[] }> }) {
  const { token } = await params
  return <ResetPassword token={decodeURIComponent(token)} who={asRole((await searchParams).for)} />
}
