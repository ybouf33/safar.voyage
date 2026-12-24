import { ForgotPassword } from '@/components/auth/new-password'
import { asRole } from '@/components/dash/roles'

export default async function ForgotPage({ searchParams }: { searchParams: Promise<{ for?: string | string[] }> }) {
  return <ForgotPassword who={asRole((await searchParams).for)} />
}
